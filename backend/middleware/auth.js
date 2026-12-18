import { randomBytes, createHmac } from 'node:crypto'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { rateLimit } from 'express-rate-limit'
import { one, run, production, demo } from '../database/db.js'
import { fail, str, asyncRoute, reportReasons } from '../validation.js'
const secret = process.env.SESSION_SECRET || (production ? '' : randomBytes(32).toString('hex'))
if (secret.length < 32) throw Error('Set a random SESSION_SECRET of 32 bytes or more')
const digest = (token) => createHmac('sha256', secret).update(token).digest('hex')
const cookie = production
  ? '__Host-parknear'
  : process.env.LOCAL_CHALLENGE === '1'
    ? 'parknear_demo'
    : 'parknear'
const options = { secure: production, httpOnly: true, sameSite: 'lax', path: '/' }
const ttl = 8 * 3600 * 1000
export const role = (required) => (req, res, next) => {
  if (!req.user) fail(401, 'Sign in to continue')
  if (req.user.role !== required) fail(403, 'Access denied')
  next()
}
const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email().max(254),
    password: z
      .string()
      .min(1)
      .max(72)
      .refine((v) => Buffer.byteLength(v) <= 72, 'Password exceeds 72 bytes'),
  })
  .strict()
const driverSchema = loginSchema.extend({
  name: str(80, 2),
  mobile: z
    .string()
    .regex(/^(?:\+91)?[6-9]\d{9}$/, 'Enter an Indian mobile number')
    .or(z.literal(''))
    .optional(),
  terms: z.literal(true),
})
function start(user, res, legacy = false) {
  const token = randomBytes(32).toString('hex')
  run('DELETE FROM auth_sessions WHERE expires<=?', Date.now())
  run('INSERT INTO auth_sessions VALUES (?,?,?)', digest(token), user.id, Date.now() + ttl)
  res.cookie(cookie, token, { ...options, maxAge: ttl })
  res.json({
    user: one('SELECT id,name,email,role,mobile FROM users WHERE id=?', user.id),
    expiresInMs: ttl,
    ...(legacy ? { token } : {}),
  })
}
export function auth(app) {
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store')
    const token =
      req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1] ||
      req.headers.cookie
        ?.split('; ')
        .find((c) => c.startsWith(cookie + '='))
        ?.split('=')[1]
    if (token) {
      req.digest = digest(token)
      const session = one(
        'SELECT id,name,email,role,mobile,expires FROM users JOIN auth_sessions ON user_id=users.id WHERE digest=? AND expires>? AND enabled=1',
        req.digest,
        Date.now(),
      )
      if (session) {
        const { expires, ...user } = session
        req.user = user
        req.expiresInMs = Math.max(0, expires - Date.now())
      }
    }
    next()
  })
  const limit = rateLimit({
    windowMs: 15 * 60000,
    limit: 15,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Try again in 15 minutes.' },
  })
  app.get('/api/auth/me', (req, res) =>
    res.json({
      user: req.user || null,
      expiresInMs: req.expiresInMs,
      demo,
      temporary: demo && process.env.PARKNEAR_TEMPORARY === '1',
      reportReasons,
    }),
  )
  app.post(
    '/api/auth/register',
    limit,
    asyncRoute(async (req, res) => {
      const { name, email, mobile, password } = driverSchema.parse(req.body)
      if (password.length < 10 || password.trim().length < 10)
        fail(400, 'Use at least 10 password characters')
      if (['driver@parknear.test', 'attendant@parknear.in', 'admin@parknear.test'].includes(email))
        fail(409, 'Email is reserved')
      const hash = await bcrypt.hash(password, 12)
      const result = run(
        "INSERT OR IGNORE INTO users(name,email,mobile,password_hash,role) VALUES (?,?,?,?,'driver')",
        name,
        email,
        mobile || null,
        hash,
      )
      if (!result.changes) fail(409, 'That email is already registered')
      start({ id: result.lastInsertRowid }, res.status(201))
    }),
  )
  const dummy = bcrypt.hashSync(randomBytes(20).toString('hex'), 12)
  app.post(
    ['/api/auth/login', '/api/attendant/login'],
    limit,
    asyncRoute(async (req, res) => {
      const { email, password } = loginSchema.parse(req.body)
      const user = one(
        'SELECT id,password_hash,role FROM users WHERE email=? COLLATE NOCASE AND enabled=1',
        email,
      )
      const legacy = req.path === '/api/attendant/login'
      const ok = await bcrypt.compare(password, user?.password_hash || dummy)
      if (!ok || !user || (legacy && user.role !== 'attendant'))
        fail(401, 'Email or password is incorrect')
      start(user, res, legacy)
    }),
  )
  app.post('/api/auth/logout', (req, res) => {
    if (req.digest) run('DELETE FROM auth_sessions WHERE digest=?', req.digest)
    res.clearCookie(cookie, options).sendStatus(204)
  })
}
