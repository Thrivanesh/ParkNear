import { z } from 'zod'
import db, { all, one, run, demo } from '../database/db.js'
import { id, str, vehicle, fail, reportReasons } from '../validation.js'
const staleMinutes = z.coerce
  .number()
  .positive()
  .parse(process.env.STALE_MINUTES || 30)
export function trust(row) {
  const stale = Date.now() - Date.parse(row.updated_at.replace(' ', 'T') + 'Z') > 60000 * staleMinutes
  return {
    ...row,
    demo,
    stale,
    source: demo ? 'Demo simulation' : row.source,
    confidence: stale ? 'Stale' : demo ? 'Simulated' : 'Recent staff count',
  }
}
const publicWhere = 'is_active=1 AND ' + (demo ? "verification_status!='rejected'" : 'is_verified=1')
const bool = z.enum(['true', 'false']).optional()
const price = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/)
  .transform(Number)
  .pipe(z.number().max(100000))
  .or(z.literal('').transform(() => undefined))
  .optional()
const filters = z
  .object({
    area: str(80, 0).optional(),
    search: str(140, 0).optional(),
    available: bool,
    includeDemo: bool,
    verified: bool,
    availability: z.enum(['available', 'full', 'all']).optional(),
    vehicleType: vehicle.or(z.literal('')).optional(),
    minPrice: price,
    maxPrice: price,
    sort: z.enum(['availability', 'price', 'nearest']).optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  })
  .strict()
function distance(p, f) {
  const rad = Math.PI / 180
  const a =
    Math.sin(((p.latitude - f.lat) * rad) / 2) ** 2 +
    Math.cos(p.latitude * rad) * Math.cos(f.lat * rad) * Math.sin(((p.longitude - f.lng) * rad) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(a)))
}
export function listParking(req, res) {
  const f = filters.parse(req.method === 'POST' ? req.body : req.query)
  if (f.maxPrice < f.minPrice) fail(400, 'Maximum price must be at least the minimum')
  const clauses = [publicWhere],
    params = []
  function add(sql, ...values) {
    clauses.push(sql)
    params.push(...values)
  }
  if (f.verified === 'true' || (demo && f.includeDemo !== 'true')) add('is_verified=1')
  if (f.area && f.area !== 'All Nagpur') add('area=? COLLATE NOCASE', f.area)
  if (f.available === 'true' || f.availability === 'available') add('available_slots>0')
  if (f.availability === 'full') add('available_slots=0')
  if (f.vehicleType) add('vehicle_type LIKE ?', f.vehicleType === 'Two Wheeler' ? '%Bike%' : '%Car%')
  if (f.minPrice !== undefined) add('price_per_hour>=?', f.minPrice)
  if (f.maxPrice !== undefined) add('price_per_hour<=?', f.maxPrice)
  if (f.search) add("instr(lower(name || ' ' || area || ' ' || address),lower(?))>0", f.search)
  const order = f.sort === 'price' ? 'price_per_hour, name' : 'available_slots DESC, area, name'
  const data = all(
    'SELECT * FROM parking_locations WHERE ' + clauses.join(' AND ') + ' ORDER BY ' + order,
    ...params,
  ).map(trust)
  if (f.sort === 'nearest') {
    if (f.lat === undefined || f.lng === undefined)
      fail(400, 'Allow location access for nearest sorting')
    for (const p of data) p.distance = distance(p, f)
    data.sort((a, b) => a.distance - b.distance)
  }
  res.json({ data, total: data.length, demo })
}
export function getParking(req, res) {
  const row = one(
    'SELECT * FROM parking_locations WHERE id=? AND ' + publicWhere,
    id.parse(req.params.id),
  )
  if (!row) fail(404, 'Parking location unavailable')
  res.json({ data: trust(row), demo })
}
export const getAvailability = getParking
export function listAreas(req, res) {
  res.json({
    data: all('SELECT DISTINCT area FROM parking_locations WHERE ' + publicWhere + ' ORDER BY area').map(
      (r) => r.area,
    ),
  })
}
export function getStats(req, res) {
  res.json({
    demo,
    data: one(
      'SELECT count(*) totalLocations,coalesce(sum(available_slots),0) availableSpaces,coalesce(sum(is_verified),0) verifiedLocations FROM parking_locations WHERE ' +
        publicWhere,
    ),
  })
}
const open = 'driver_id=? AND arrived_at IS NULL AND cancelled_at IS NULL'
export function recordArrival(driverId, parking, gate = false) {
  const recent = one(
    "SELECT id FROM search_sessions WHERE driver_id=? AND parking_id=? AND arrived_at>datetime('now','-1 minute')",
    driverId,
    parking,
  )
  if (recent && !gate) fail(409, 'Arrival already recorded')
  if (
    !run(
      'UPDATE search_sessions SET parking_id=?,arrived_at=CURRENT_TIMESTAMP WHERE ' + open,
      parking,
      driverId,
    ).changes &&
    !recent
  )
    run(
      'INSERT INTO search_sessions(driver_id,parking_id,arrived_at) VALUES (?,?,CURRENT_TIMESTAMP)',
      driverId,
      parking,
    )
}
export function driver(router) {
  router.get('/history', (req, res) =>
    res.json({
      data: {
        timer: one('SELECT started_at FROM search_sessions WHERE ' + open, req.user.id) || null,
        arrivals: all(
          'SELECT s.*,p.name,p.area FROM search_sessions s JOIN parking_locations p ON p.id=s.parking_id WHERE driver_id=? ORDER BY s.id DESC',
          req.user.id,
        ),
      },
    }),
  )
  router.post('/timer', (req, res) => {
    const { action } = z
      .object({ action: z.enum(['start', 'cancel']) })
      .strict()
      .parse(req.body)
    if (action === 'start')
      run(
        'INSERT OR IGNORE INTO search_sessions(driver_id,started_at) VALUES (?,CURRENT_TIMESTAMP)',
        req.user.id,
      )
    else run('UPDATE search_sessions SET cancelled_at=CURRENT_TIMESTAMP WHERE ' + open, req.user.id)
    res.sendStatus(204)
  })
  router.post('/:id/arrival', (req, res) => {
    const parking = id.parse(req.params.id)
    db.transaction(() => {
      if (!one('SELECT id FROM parking_locations WHERE id=? AND ' + publicWhere, parking))
        fail(409, 'Location is ineligible')
      recordArrival(req.user.id, parking)
    }).immediate()
    res.sendStatus(201)
  })
  router.post('/:id/report', (req, res) => {
    const { reason } = z
      .object({ reason: z.enum(reportReasons) })
      .strict()
      .parse(req.body)
    const parking = id.parse(req.params.id)
    if (!one('SELECT id FROM parking_locations WHERE id=? AND ' + publicWhere, parking))
      fail(404, 'Location unavailable')
    if (
      !run(
        'INSERT OR IGNORE INTO parking_reports(driver_id,parking_id,reason) VALUES(?,?,?)',
        req.user.id,
        parking,
        reason,
      ).changes
    )
      fail(409, 'Report already pending review')
    res.sendStatus(201)
  })
}
