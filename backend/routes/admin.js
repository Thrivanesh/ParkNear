import { Router } from 'express'
import { z } from 'zod'
import multer from 'multer'
import sharp from 'sharp'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { rateLimit } from 'express-rate-limit'
import db, { one, all, run, demo, uploads } from '../database/db.js'
import { role } from '../middleware/auth.js'
import { asyncRoute, fail, id, str, count } from '../validation.js'
import { tracked, logChange } from '../controllers/attendantController.js'
import { trust } from '../controllers/parkingController.js'
const router = Router()
router.use(role('admin'))
const parkingSql =
  'SELECT p.*,a.attendant_id FROM parking_locations p LEFT JOIN attendant_assignments a ON p.id=a.parking_id'
function find(parking) {
  const p = one(parkingSql + ' WHERE p.id=?', parking)
  if (!p) fail(404, 'Location unavailable')
  return p
}
router.get('/parking', (req, res) =>
  res.json({ data: all(parkingSql + ' ORDER BY p.id DESC').map(trust) }),
)
router.get('/parking/:id', (req, res) => {
  const p = find(id.parse(req.params.id))
  res.json({
    data: {
      ...trust(p),
      reviews: all(
        'SELECT status,evidence,created_at FROM parking_verifications WHERE parking_id=? ORDER BY id DESC',
        p.id,
      ),
      logs: all(
        'SELECT reason,previous_available_slots,new_available_slots,created_at FROM availability_logs WHERE parking_id=? ORDER BY id DESC LIMIT 20',
        p.id,
      ),
    },
  })
})
const bit = z.union([z.literal(0), z.literal(1)])
const fields = z
  .object({
    name: str(100, 2),
    address: str(250, 3),
    area: str(80, 2),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    total_slots: count.positive(),
    available_slots: count,
    price_per_hour: z.number().min(0).max(100000).multipleOf(0.01),
    vehicle_type: z.enum(['Car', 'Bike', 'Car & Bike']),
    hours: str(150, 0),
    rules: str(800, 0),
    side_lane: bit,
    is_active: bit,
    attendant_id: id.nullable(),
    verification_status: z.enum(['pending', 'verified', 'rejected']),
    evidence: str(1000, 0),
    revision: z.number().int().nonnegative().optional(),
    reason: str(250, 0),
  })
  .strict()
function save(req, res) {
  const { attendant_id, evidence, revision, reason, ...p } = fields.parse(req.body)
  const result = db
    .transaction(() => {
      const old = req.params.id ? find(id.parse(req.params.id)) : null
      if (old && old.revision !== revision)
        fail(409, 'Record changed. Reload and review the latest counts.')
      const active = old ? tracked(old.id) : 0
      if (p.available_slots > p.total_slots - active)
        fail(409, 'Available count exceeds capacity after active vehicles')
      if (
        attendant_id &&
        !one("SELECT id FROM users WHERE role='attendant' AND enabled=1 AND id=?", attendant_id)
      )
        fail(400, 'Choose an active attendant')
      const moved =
        old && ['name', 'address', 'area', 'latitude', 'longitude'].some((key) => p[key] !== old[key])
      const review = !old || moved || p.verification_status !== old.verification_status || !!evidence
      const verified = p.verification_status === 'verified'
      if (verified && demo) fail(400, 'Demo sites cannot be verified')
      if (verified && review && evidence.length < 12)
        fail(400, 'Record the issuing authority and authorization reference before approval')
      if (
        active &&
        (!p.is_active ||
          !attendant_id ||
          moved ||
          p.verification_status === 'rejected' ||
          (!verified && !demo) ||
          old.vehicle_type !== p.vehicle_type)
      )
        fail(409, 'Complete active sessions before changing site eligibility, identity or vehicle types')
      const correction =
        old && (p.available_slots !== old.available_slots || p.total_slots !== old.total_slots)
      if (correction && reason.length < 4)
        fail(400, 'Provide a reason for the capacity or count correction')
      p.is_verified = Number(verified)
      const keys = Object.keys(p)
      let key = old?.id
      if (old) {
        run(
          'UPDATE parking_locations SET ' +
            keys.map((k) => k + '=?').join(',') +
            ',revision=revision+1 WHERE id=?',
          ...Object.values(p),
          key,
        )
        if (moved && old.image_type === 'actual')
          run(
            "UPDATE parking_locations SET image_type='representative',photo_verified_at=NULL WHERE id=?",
            key,
          )
      } else
        key = run(
          'INSERT INTO parking_locations(' +
            keys.join(',') +
            ') VALUES(' +
            keys.map(() => '?').join(',') +
            ')',
          ...Object.values(p),
        ).lastInsertRowid
      if (correction || !old)
        logChange(
          { ...p, id: key, available_slots: old?.available_slots || 0 },
          p.available_slots,
          req.user,
          old ? reason : 'Initial count',
        )
      if (attendant_id)
        run(
          'INSERT INTO attendant_assignments VALUES (?,?) ON CONFLICT(parking_id) DO UPDATE SET attendant_id=excluded.attendant_id',
          key,
          attendant_id,
        )
      else run('DELETE FROM attendant_assignments WHERE parking_id=?', key)
      if (review)
        run(
          'INSERT INTO parking_verifications(parking_id,reviewer_id,status,evidence) VALUES (?,?,?,?)',
          key,
          req.user.id,
          p.verification_status,
          evidence,
        )
      return find(key)
    })
    .immediate()
  res.status(req.params.id ? 200 : 201).json({ data: result })
}
router.post('/parking', save)
router.put('/parking/:id', save)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 1, fileSize: 5 * 1024 * 1024, fields: 7, fieldSize: 1024 },
})
router.post(
  '/parking/:id/photo',
  rateLimit({ windowMs: 60000, limit: 12, message: { error: 'Please wait before uploading again' } }),
  upload.single('photo'),
  asyncRoute(async (req, res) => {
    const p = find(id.parse(req.params.id))
    const meta = z
      .object({
        image_type: z.enum(['actual', 'representative']),
        image_source_url: z
          .string()
          .url()
          .max(500)
          .regex(/^https:\/\//)
          .or(z.literal('')),
        image_license: str(120),
        image_attribution: str(120),
        confirmed: z.literal('yes'),
        revision: z.string().regex(/^\d+$/),
      })
      .strict()
      .parse(req.body)
    const actual = meta.image_type === 'actual'
    if (demo && actual) fail(400, 'Only representative photos in demo mode')
    if (!req.file) fail(400, 'Select a photo')
    let output
    try {
      const pic = sharp(req.file.buffer, { limitInputPixels: 24000000, failOn: 'warning' })
      const info = await pic.metadata()
      if (
        !['jpeg', 'png', 'webp'].includes(info.format) ||
        req.file.mimetype !== 'image/' + info.format ||
        info.pages > 1
      )
        throw Error()
      output = await pic
        .rotate()
        .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 84 })
        .toBuffer()
    } catch {
      fail(400, 'Select a valid single JPEG, PNG or WebP up to 24 megapixels')
    }
    const filename = randomUUID() + '.webp'
    fs.mkdirSync(uploads, { recursive: true })
    const dest = path.join(uploads, filename)
    fs.writeFileSync(dest, output, { flag: 'wx' })
    try {
      if (
        !run(
          `UPDATE parking_locations SET image_url=?,image_type=?,image_source_url=?,image_license=?,image_attribution=?,photo_verified_at=CASE WHEN ? THEN CURRENT_TIMESTAMP END,revision=revision+1 WHERE id=? AND revision=?`,
          '/api/photos/' + filename,
          meta.image_type,
          meta.image_source_url,
          meta.image_license,
          meta.image_attribution,
          Number(actual),
          p.id,
          Number(meta.revision),
        ).changes
      )
        fail(409, 'Location changed. Refresh and confirm the photo again.')
    } catch (error) {
      fs.unlinkSync(dest)
      throw error
    }
    res.json({ data: find(p.id) })
  }),
)
router.get('/users', (req, res) =>
  res.json({
    data: all(
      "SELECT id,role,created_at,enabled,CASE WHEN fixture=1 OR ?=0 THEN name ELSE 'Private account' END name FROM users ORDER BY id DESC",
      Number(demo),
    ),
  }),
)
router.get('/attendants', (req, res) =>
  res.json({
    data: all(
      "SELECT id,name,(SELECT group_concat(p.name,', ') FROM parking_locations p JOIN attendant_assignments a ON a.parking_id=p.id WHERE a.attendant_id=u.id) locations FROM users u WHERE role='attendant' AND enabled=1",
    ),
  }),
)
router.get('/reports', (req, res) =>
  res.json({
    data: all(
      'SELECT r.id,p.name,r.reason,r.created_at,r.reviewed_at FROM parking_reports r JOIN parking_locations p ON r.parking_id=p.id ORDER BY r.reviewed_at IS NULL DESC,r.id DESC',
    ),
  }),
)
router.post('/reports/:id/review', (req, res) => {
  if (
    !run(
      'UPDATE parking_reports SET reviewed_at=CURRENT_TIMESTAMP,reviewed_by=? WHERE id=? AND reviewed_at IS NULL',
      req.user.id,
      id.parse(req.params.id),
    ).changes
  )
    fail(409, 'Report unavailable or already reviewed')
  res.sendStatus(204)
})
router.post('/studies', (req, res) => {
  const v = z
    .object({
      area: str(80, 2),
      observed_on: z.iso.date(),
      phase: z.enum(['before', 'after']),
      main_road_count: count,
      search_minutes: z.number().min(0).max(1440),
      utilization: z.number().min(0).max(100),
      notes: str(500, 4),
    })
    .strict()
    .parse(req.body)
  if (v.observed_on > new Date(Date.now() + 19800000).toISOString().slice(0, 10))
    fail(400, 'Observation date cannot be in the future')
  run(
    'INSERT INTO field_study_measurements(area,observed_on,phase,main_road_count,search_minutes,utilization,notes,recorded_by) VALUES(?,?,?,?,?,?,?,?)',
    v.area,
    v.observed_on,
    v.phase,
    v.main_road_count,
    v.search_minutes,
    v.utilization,
    v.notes,
    req.user.id,
  )
  res.sendStatus(201)
})
function analytics() {
  // Keep totals for the review queue, but count spaces only at published sites.
  const published = demo
    ? "is_active=1 AND verification_status!='rejected'"
    : 'is_active=1 AND is_verified=1'
  return {
    totals:
      one(`SELECT count(*) locations,total(is_verified) verified,total(verification_status='pending') pending,
  total(available_slots) FILTER (WHERE ${published}) available,
  total(total_slots-available_slots) FILTER (WHERE ${published}) occupied,
  (SELECT count(*) FROM parking_sessions WHERE status='active') active,
  (SELECT count(*) FROM parking_sessions WHERE status='completed') completed,
  (SELECT count(*) FROM parking_reports WHERE reviewed_at IS NULL) pendingReports,
  (SELECT count(*) FROM parking_reports) reports,
  (SELECT count(arrived_at) FROM search_sessions) arrivals,
  (SELECT round(avg(unixepoch(arrived_at)-unixepoch(started_at)),1) FROM search_sessions) averageSeconds,
  (SELECT count(*) FROM availability_logs WHERE created_at>=datetime('now','-24 hours')) updates24h
  FROM parking_locations`),
    areas:
      all(`SELECT area,sum(total_slots) capacity,sum(available_slots) available,sum(total_slots-available_slots) occupied,
   round(100.0*sum(total_slots-available_slots)/sum(total_slots),1) occupancy,
   round(100.0*sum(side_lane*(total_slots-available_slots))/sum(side_lane*total_slots),1) laneUtilization
   FROM parking_locations WHERE ${published} GROUP BY area`),
    days: all(
      "SELECT date(check_in,'+330 minutes') day,count(*) sessions FROM parking_sessions GROUP BY day ORDER BY day DESC LIMIT 30",
    ),
    hours: all(
      "SELECT strftime('%H:00',check_in,'+330 minutes') hour,count(*) sessions FROM parking_sessions GROUP BY hour ORDER BY sessions DESC,hour",
    ),
    updates: all(
      "SELECT date(created_at,'+330 minutes') day,count(*) updates FROM availability_logs GROUP BY day ORDER BY day DESC LIMIT 30",
    ),
    reports: all('SELECT reason,count(*) reports FROM parking_reports GROUP BY reason'),
    studies: all(
      'SELECT area,observed_on,phase,main_road_count,search_minutes,utilization,notes FROM field_study_measurements ORDER BY id DESC',
    ),
  }
}
router.get('/analytics', (req, res) => res.json({ data: analytics() }))
router.get('/analytics.csv', (req, res) => {
  const { totals, areas, days, hours, updates, reports } = analytics()
  const rows = [['mode', 'group', 'label', 'metric', 'value']]
  for (const [group, items] of Object.entries({
    totals: [{ period: 'overall', ...totals }],
    areas,
    days,
    hours,
    updates,
    reports,
  }))
    for (const item of items) {
      const [[, label], ...metrics] = Object.entries(item)
      for (const [metric, value] of metrics)
        rows.push([demo ? 'simulation' : 'real', group, label, metric, value ?? ''])
    }
  const escape = (v) =>
    '"' +
    String(v)
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"'
  res
    .attachment('parknear.csv')
    .type('text/csv')
    .send(rows.map((row) => row.map(escape).join(',')).join('\r\n'))
})
export default router
