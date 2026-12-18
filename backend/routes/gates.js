import { Router } from 'express'
import { randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import db, { all, one, run } from '../database/db.js'
import { role } from '../middleware/auth.js'
import { id, vehicle, fail } from '../validation.js'
import { enter, leave, plate } from '../controllers/attendantController.js'
import { recordArrival } from '../controllers/parkingController.js'

const gates = Router()
const hash = (code) => createHash('sha256').update(code).digest('hex')
const signingKey = randomBytes(32)
const sign = (...parts) =>
  createHmac('sha256', signingKey).update(JSON.stringify(parts)).digest('base64url')
const directions = ['entry', 'exit']
const gateSpec = z.object({ parkingId: id, direction: z.enum(directions) }).strict()
const staff = (req, res, next) =>
  req.user?.role === 'admin' ? next() : role('attendant')(req, res, next)
const driver = role('driver')
const limit = rateLimit({
  windowMs: 60000,
  limit: 60,
  keyGenerator: (req) => String(req.user.id),
  message: { error: 'Too many requests. Wait a minute before trying again.' },
})

const eligible = ` FROM parking_locations p LEFT JOIN attendant_assignments a ON a.parking_id=p.id
 WHERE p.is_active=1 AND p.verification_status!='rejected' AND (?='admin' OR a.attendant_id=?)`
function site(user, parkingId) {
  const p = one('SELECT p.*' + eligible + ' AND p.id=?', user.role, user.id, parkingId)
  if (!p) fail(403, 'This gate is unavailable or unassigned.')
  return p
}
gates.get('/sites', staff, (req, res) => {
  const sites = all(
    `SELECT p.id,p.name,p.area,p.available_slots,
 (SELECT id FROM gate_codes WHERE parking_id=p.id AND direction='entry' AND expires>?) entry,
 (SELECT id FROM gate_codes WHERE parking_id=p.id AND direction='exit' AND expires>?) exit` +
      eligible +
      ' ORDER BY p.name',
    Date.now(),
    Date.now(),
    req.user.role,
    req.user.id,
  )
  res.json({ data: sites })
})
// Derive the same current QR on all displays without storing the clear token in SQLite.
function ticket(user, parkingId, direction, replace = false) {
  const token = (row) =>
    'parknear:v1:' + sign('scan', parkingId, direction, row.id, row.expires).slice(0, 32)
  if (!replace) {
    const row = one(
      `SELECT g.id,g.digest,g.expires FROM gate_codes g JOIN users u ON u.id=g.issuer
     WHERE parking_id=? AND direction=? AND expires>? AND u.enabled=1 AND
     (u.role='admin' OR (u.role='attendant' AND EXISTS
       (SELECT 1 FROM attendant_assignments a WHERE a.parking_id=g.parking_id AND a.attendant_id=u.id)))`,
      parkingId,
      direction,
      Date.now(),
    )
    if (row && hash(token(row)) === row.digest)
      return { id: row.id, expires: row.expires, code: token(row) }
  }
  const expires = Date.now() + 120000
  // The provisional digest never leaves this immediate transaction.
  const result = run(
    'INSERT OR REPLACE INTO gate_codes(digest,parking_id,direction,issuer,expires) VALUES(?,?,?,?,?)',
    randomBytes(32).toString('hex'),
    parkingId,
    direction,
    user.id,
    expires,
  )
  const row = { id: result.lastInsertRowid, expires }
  const code = token(row)
  run('UPDATE gate_codes SET digest=? WHERE id=?', hash(code), row.id)
  return { ...row, code }
}
gates.post('/issue', staff, limit, (req, res) => {
  const { parkingId, direction } = gateSpec.parse(req.body)
  const data = db
    .transaction(() => {
      site(req.user, parkingId)
      return ticket(req.user, parkingId, direction, true)
    })
    .immediate()
  res.status(201).json({ data })
})

// A display link references a staff session but never includes its cookie or digest.
// The signature authorizes one location and direction until logout, expiry or restart.
const screenSignature = (digest, parkingId, direction) => sign('display', digest, parkingId, direction)
gates.post('/board', staff, limit, (req, res) => {
  const data = db
    .transaction(() => {
      const session = one('SELECT rowid AS ref FROM auth_sessions WHERE digest=?', req.digest)
      if (!session) fail(401, 'Sign in again.')
      const rows = all(
        'SELECT p.id,p.name,p.area,p.available_slots,p.total_slots' +
          eligible +
          ' ORDER BY p.area,p.name',
        req.user.role,
        req.user.id,
      )
      return rows.map((p) => {
        const codes = {}
        for (const direction of directions) {
          codes[direction] = {
            ...ticket(req.user, p.id, direction),
            displayKey: session.ref + '.' + screenSignature(req.digest, p.id, direction),
          }
        }
        return { ...p, codes }
      })
    })
    .immediate()
  res.json({ data, now: Date.now() })
})

const displaySpec = gateSpec.extend({ key: z.string().regex(/^[1-9]\d{0,15}\.[\w-]{43}$/) })
const screenLimit = rateLimit({
  windowMs: 60000,
  limit: 480,
  message: { error: 'Too many display requests. Please wait.' },
})
gates.post('/screen', screenLimit, (req, res) => {
  const { parkingId, direction, key } = displaySpec.parse(req.body)
  const [ref, signature] = key.split('.')
  const data = db
    .transaction(() => {
      const owner = one(
        `SELECT u.id,u.role,s.digest FROM auth_sessions s JOIN users u ON u.id=s.user_id
     WHERE s.rowid=? AND s.expires>? AND u.enabled=1 AND u.role IN ('admin','attendant')`,
        id.parse(ref),
        Date.now(),
      )
      if (
        !owner ||
        !timingSafeEqual(
          Buffer.from(signature),
          Buffer.from(screenSignature(owner.digest, parkingId, direction)),
        )
      )
        fail(403, 'Display link expired. Open a new link from the QR dashboard.')
      const p = site(owner, parkingId)
      return {
        id: p.id,
        name: p.name,
        area: p.area,
        available_slots: p.available_slots,
        total_slots: p.total_slots,
        codes: { [direction]: ticket(owner, p.id, direction) },
      }
    })
    .immediate()
  res.json({ data, now: Date.now() })
})

const visits = `SELECT s.id,s.parking_id,p.name,s.vehicle_number,s.vehicle_type,s.status,s.check_in,s.check_out,v.hourly_rate,
 max(0,unixepoch(coalesce(s.check_out,CURRENT_TIMESTAMP))-unixepoch(s.check_in)) seconds
 FROM gate_visits v JOIN parking_sessions s ON s.id=v.session_id JOIN parking_locations p ON p.id=s.parking_id
 WHERE v.driver_id=?`
function receipt(row) {
  const hours = Math.max(1, Math.ceil(row.seconds / 3600))
  return { ...row, hours, amount: (hours * Math.round(row.hourly_rate * 100)) / 100 }
}
gates.get('/visits', driver, (req, res) => {
  res.json({ data: all(visits + ' ORDER BY s.id DESC LIMIT 100', req.user.id).map(receipt) })
})

const scan = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^parknear:v1:[a-zA-Z0-9_-]{32}$/, 'Scan a ParkNear gate QR.'),
  })
  .strict()
const entry = scan.extend({ vehicleNumber: plate, vehicleType: vehicle, rate: z.number().nonnegative() })
const exit = scan.extend({ sessionId: id })
function check(code, user) {
  const gate = one(
    `SELECT g.*,u.role FROM gate_codes g JOIN users u ON g.issuer=u.id
 WHERE digest=? AND expires>? AND enabled=1 AND role IN ('attendant','admin')`,
    hash(code),
    Date.now(),
  )
  if (!gate) fail(409, 'Code expired, replaced or already used. Ask staff for a fresh QR.')
  const p = site({ id: gate.issuer, role: gate.role }, gate.parking_id)
  const active = one(visits + " AND s.status='active'", user.id)
  if (gate.direction === 'entry') {
    if (active) fail(409, 'Exit your current QR parking session first.')
    if (!p.available_slots) fail(409, 'No parking spaces available')
  } else if (active?.parking_id !== p.id)
    fail(409, 'You have no active QR parking session at this location.')
  return { gate, p, active }
}
gates.post('/preview', driver, limit, (req, res) => {
  const { code } = scan.parse(req.body)
  const { gate, p, active } = check(code, req.user)
  res.json({
    data: {
      direction: gate.direction,
      expires: gate.expires,
      name: p.name,
      area: p.area,
      rate: p.price_per_hour,
      types: p.vehicle_type,
      visit: active && receipt(active),
    },
  })
})
gates.post('/confirm', driver, limit, (req, res) => {
  const user = req.user
  const data = db
    .transaction(() => {
      const { code } = scan.parse({ code: req.body?.code })
      const { gate, p, active } = check(code, user)
      let session
      if (gate.direction === 'entry') {
        const { vehicleNumber, vehicleType, rate } = entry.parse(req.body)
        if (rate !== p.price_per_hour) fail(409, 'Rate changed. Scan again to check the new price.')
        session = enter(p, user, vehicleNumber, vehicleType)
        run(
          'INSERT INTO gate_visits(session_id,driver_id,hourly_rate) VALUES (?,?,?)',
          session.id,
          user.id,
          p.price_per_hour,
        )
        recordArrival(user.id, p.id, true)
      } else {
        const { sessionId } = exit.parse(req.body)
        if (active.id !== sessionId) fail(409, 'Session changed. Scan again.')
        session = leave(p, user, active)
      }
      // A failure rolls back the visit, availability log, arrival and code consumption together.
      run('DELETE FROM gate_codes WHERE id=?', gate.id)
      const visit = receipt(one(visits + ' AND s.id=?', user.id, session.id))
      return {
        direction: gate.direction,
        visit,
        available: one('SELECT available_slots FROM parking_locations WHERE id=?', p.id).available_slots,
      }
    })
    .immediate()
  res.json({ data })
})
export default gates
