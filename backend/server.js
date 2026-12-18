import express, { Router } from 'express'
import cors from 'cors'
import helmet from 'helmet'
import multer from 'multer'
import path from 'node:path'
import { ZodError } from 'zod'
import { production, one, uploads, demo } from './database/db.js'
import gates from './routes/gates.js'
import { auth, role } from './middleware/auth.js'
import parkingRoutes from './routes/parkingRoutes.js'
import { driver, getStats, listAreas } from './controllers/parkingController.js'
import attendantRoutes from './routes/attendantRoutes.js'
import admin from './routes/admin.js'
const port = Number(process.env.PORT || 5000)
const origin =
  process.env.APP_ORIGIN || (production ? process.env.RENDER_EXTERNAL_URL : 'http://localhost:5173')
if (
  !origin ||
  !URL.canParse(origin) ||
  new URL(origin).origin !== origin ||
  (production && !origin.startsWith('https://'))
)
  throw Error('Specify a valid APP_ORIGIN without a trailing slash')
const app = express()
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)
app.use(
  helmet({
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    contentSecurityPolicy: {
      directives: {
        'img-src': ["'self'", 'data:', 'blob:', 'https://tile.openstreetmap.org'],
        'upgrade-insecure-requests': production ? [] : null,
      },
    },
    strictTransportSecurity: production ? undefined : false,
  }),
)
const allowed = new Set([origin])
if (!production) {
  for (const host of ['localhost', '127.0.0.1']) {
    allowed.add('http://' + host + ':' + port)
    allowed.add('http://' + host + ':5173')
  }
}
app.use(cors({ origin: [...allowed], credentials: true }))
app.use('/api', (req, res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin && !allowed.has(req.headers.origin))
    return res.status(403).json({ error: 'Invalid origin' })
  if (
    !['GET', 'HEAD'].includes(req.method) &&
    !req.headers.origin &&
    !req.headers.authorization &&
    req.headers.cookie
  )
    return res.status(403).json({ error: 'Origin required for cookie authentication' })
  next()
})
app.use(express.json({ limit: '24kb' }))
auth(app)
app.get('/api/health', (req, res) => {
  one('SELECT 1')
  res.json({ status: 'ok', service: 'ParkNear API' })
})
app.get('/api/photos/:file', (req, res) => {
  if (
    !/^[a-f0-9-]{36}\.webp$/.test(req.params.file) ||
    !one('SELECT 1 FROM parking_locations WHERE image_url=?', '/api/photos/' + req.params.file)
  )
    return res.sendStatus(404)
  res.sendFile(req.params.file, { root: uploads })
})
app.get('/api/areas', listAreas)
app.get('/api/stats', getStats)
app.use('/api/parking', parkingRoutes)
app.use('/api/admin', admin)
app.use('/api/attendant', attendantRoutes)
if (demo) app.use('/api/gates', gates)
const drivers = Router()
driver(drivers)
app.use('/api/driver', role('driver'), drivers)
app.use('/api', (req, res) => res.status(404).json({ error: 'Unknown API route' }))
const dist = path.resolve(import.meta.dirname, '../frontend/dist')
app.use(express.static(dist))
app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')))
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err)
  if (err instanceof ZodError) {
    const issue = err.issues[0]
    return res.status(400).json({ error: (issue.path.join('.') || 'Request') + ' — ' + issue.message })
  }
  if (err instanceof multer.MulterError)
    return res.status(400).json({ error: 'Upload one photo up to 5 MB with valid metadata' })
  if (!err.status) console.error(err.code || err.name)
  res
    .status(err.status || 500)
    .json({ error: err.publicMessage || (err.status ? 'Invalid request' : 'Unexpected server error') })
})
export const server = app.listen(port, production ? '0.0.0.0' : '127.0.0.1', () =>
  console.log('ParkNear listening on port', server.address().port),
)
server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error
  console.error(
    'Port ' +
      port +
      ' is already in use. Check the existing /api/health endpoint before starting a second ParkNear server.',
  )
  process.exitCode = 1
})
