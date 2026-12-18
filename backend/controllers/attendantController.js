import { z } from 'zod'
import db, { one, run, all, demo } from '../database/db.js'
import { fail, vehicle, str, count, id } from '../validation.js'
import { trust } from './parkingController.js'
const assigned =
  ' FROM parking_locations p JOIN attendant_assignments a ON p.id=a.parking_id WHERE a.attendant_id=?'
const assignedList = (user) => all('SELECT p.*' + assigned + ' ORDER BY p.name', user.id).map(trust)
export function availability(req, res) {
  res.json({ data: assignedList(req.user) })
}
export function dashboard(req, res) {
  const locations = assignedList(req.user)
  const p = locations.find((site) => site.is_active) || null
  const stats = p && {
    totalSlots: p.total_slots,
    availableSlots: p.available_slots,
    occupiedSlots: p.total_slots - p.available_slots,
    occupancyPercentage: Math.round((100 * (p.total_slots - p.available_slots)) / p.total_slots) || 0,
    activeVehicles: tracked(p.id),
  }
  res.json({ data: { locations, attendant: req.user, location: p, stats } })
}
export const tracked = (parking) =>
  one("SELECT count(*) n FROM parking_sessions WHERE parking_id=? AND status='active'", parking).n
function location(parking, user) {
  const p = one('SELECT p.*' + assigned + ' AND p.id=?', user.id, parking)
  if (!p) fail(403, 'This location is not assigned to you')
  if (!p.is_active || (!demo && !p.is_verified) || p.verification_status === 'rejected')
    fail(409, 'Location is ineligible for operations')
  return p
}
export function logChange(p, available, user, reason) {
  if (available < 0 || available > p.total_slots - tracked(p.id))
    fail(409, 'Count conflicts with capacity or active vehicles')
  run(
    'UPDATE parking_locations SET available_slots=?,source=?,updated_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=?',
    available,
    demo
      ? 'Demo simulation'
      : user.role === 'admin'
        ? 'Authorized administrator'
        : 'Authorized attendant',
    p.id,
  )
  run(
    'INSERT INTO availability_logs(parking_id,previous_available_slots,new_available_slots,updated_by,reason) VALUES (?,?,?,?,?)',
    p.id,
    p.available_slots,
    available,
    user.id,
    reason,
  )
}
export function updateAvailability(req, res) {
  const { availableSlots, reason, revision } = z
    .object({
      availableSlots: count,
      reason: str(250, 4),
      revision: z.number().int().nonnegative().optional(),
    })
    .strict()
    .parse(req.body)
  db.transaction(() => {
    const p = location(id.parse(req.params.parkingId), req.user)
    if (revision !== undefined && revision !== p.revision)
      fail(409, 'Count changed. Refresh and check again.')
    logChange(p, availableSlots, req.user, reason)
  }).immediate()
  res.sendStatus(204)
}
export const plate = str(20)
  .transform((s) => s.toUpperCase().replace(/[ -]/g, ''))
  .pipe(
    z
      .string()
      .regex(
        /^(?:[A-Z]{2}\d{1,2}[A-Z]{1,3}\d{4}|\d{2}BH\d{4}[A-Z]{1,2})$/,
        'Use a registration like MH 31 AB 1234',
      ),
  )
export function vehicleEntry(req, res) {
  const { vehicleNumber, vehicleType, parkingId } = z
    .object({ vehicleNumber: plate, vehicleType: vehicle, parkingId: id })
    .strict()
    .parse(req.body)
  const data = db
    .transaction(() => {
      const p = location(parkingId, req.user)
      return enter(p, req.user, vehicleNumber, vehicleType)
    })
    .immediate()
  res.status(201).json({ data })
}
// Both callers check authorization and lock the database before reading the site.
export function enter(p, user, vehicleNumber, vehicleType) {
  if (!p.vehicle_type.includes(vehicleType === 'Two Wheeler' ? 'Bike' : 'Car'))
    fail(400, 'Vehicle type not supported here')
  if (!p.available_slots) fail(409, 'No parking spaces available')
  if (
    one(
      "SELECT id FROM parking_sessions WHERE upper(replace(replace(vehicle_number,' ',''),'-',''))=? AND status='active'",
      vehicleNumber,
    )
  )
    fail(409, 'Vehicle already has an active session')
  const result = run(
    'INSERT INTO parking_sessions(parking_id,vehicle_number,vehicle_type,check_in) VALUES(?,?,?,CURRENT_TIMESTAMP)',
    p.id,
    vehicleNumber,
    vehicleType,
  )
  logChange(p, p.available_slots - 1, user, user.role === 'driver' ? 'QR entry' : 'Vehicle entry')
  return one('SELECT * FROM parking_sessions WHERE id=?', result.lastInsertRowid)
}
export function vehicleExit(req, res) {
  const data = db
    .transaction(() => {
      const session = one(
        'SELECT s.* FROM parking_sessions s JOIN attendant_assignments a ON a.parking_id=s.parking_id WHERE s.id=? AND a.attendant_id=?',
        id.parse(req.params.sessionId),
        req.user.id,
      )
      if (!session) fail(404, 'Session unavailable')
      const p = location(session.parking_id, req.user)
      return leave(p, req.user, session)
    })
    .immediate()
  res.json({ data })
}
export function leave(p, user, session) {
  if (session.status !== 'active' || session.parking_id !== p.id) fail(409, 'Vehicle already exited')
  run(
    "UPDATE parking_sessions SET status='completed', check_out=CURRENT_TIMESTAMP WHERE id=?",
    session.id,
  )
  logChange(p, p.available_slots + 1, user, user.role === 'driver' ? 'QR exit' : 'Vehicle exit')
  return one('SELECT * FROM parking_sessions WHERE id=?', session.id)
}
function sessions(req, res, active) {
  const { status, search } = z
    .object({
      status: z.enum(['active', 'completed', 'all']).default('all'),
      search: str(32, 0).default(''),
    })
    .strict()
    .parse(req.query)
  const filter = active ? 'active' : status
  res.json({
    data: all(
      `SELECT s.*,p.name parking_name,p.area FROM parking_sessions s JOIN parking_locations p ON p.id=s.parking_id JOIN attendant_assignments a ON a.parking_id=p.id
 WHERE a.attendant_id=? AND (?='all' OR s.status=?) AND instr(s.vehicle_number,upper(?))>0 ORDER BY s.id DESC LIMIT ?`,
      req.user.id,
      filter,
      filter,
      search.replace(/[ -]/g, ''),
      active ? -1 : 200,
    ),
  })
}
export const activeVehicles = (req, res) => sessions(req, res, true)
export const history = (req, res) => sessions(req, res, false)
