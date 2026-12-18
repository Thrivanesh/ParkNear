import { Router } from 'express'
import { randomBytes, createHash } from 'node:crypto'
import { rateLimit } from 'express-rate-limit'
import { z } from 'zod'
import db, { all, one, run } from '../database/db.js'
import { role } from '../middleware/auth.js'
import { id, vehicle, fail } from '../validation.js'
import { enter, leave, plate } from '../controllers/attendantController.js'
import { recordArrival } from '../controllers/parkingController.js'

const gates = Router()
const hash = (code) => createHash('sha256').update(code).digest('hex')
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
gates.post('/issue', staff, limit, (req, res) => {
  const { parkingId, direction } = z
    .object({ parkingId: id, direction: z.enum(['entry', 'exit']) })
    .strict()
    .parse(req.body)
  const data = db
    .transaction(() => {
      site(req.user, parkingId)
      const code = 'parknear:v1:' + randomBytes(24).toString('base64url')
      const expires = Date.now() + 120000
      // Replacement invalidates every previous copy for this gate and direction.
      run(
        'DELETE FROM gate_codes WHERE expires<=? OR (parking_id=? AND direction=?)',
        Date.now(),
        parkingId,
        direction,
      )
      const result = run(
        'INSERT INTO gate_codes(digest,parking_id,direction,issuer,expires) VALUES(?,?,?,?,?)',
        hash(code),
        parkingId,
        direction,
        req.user.id,
        expires,
      )
      return { code, expires, id: result.lastInsertRowid }
    })
    .immediate()
  res.status(201).json({ data })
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
