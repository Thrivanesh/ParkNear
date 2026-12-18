// Only the temporary hosted demo calls this entry point. Never open a configured database.
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

const env = process.env
if (env.NODE_ENV !== 'production' || env.PARKNEAR_MODE !== 'demo' || env.DATABASE_PATH)
  throw Error('Free demo requires production, demo mode and no DATABASE_PATH.')
const passwords = new Map()
for (const role of ['driver', 'attendant', 'admin']) {
  const key = 'DEMO_' + role.toUpperCase() + '_PASSWORD'
  const value = env[key]
  if (!value || value.trim() !== value || value.length < 16 || Buffer.byteLength(value) > 72)
    throw Error('Set ' + key + ' to a private password of at least 16 characters and at most 72 bytes.')
  passwords.set(role, value)
  delete env[key]
}
if (
  new Set([...passwords.values(), env.SESSION_SECRET]).size !== 4 ||
  !env.SESSION_SECRET ||
  env.SESSION_SECRET.length < 32
)
  throw Error(
    'Use three distinct demo passwords and a separate random SESSION_SECRET of at least 32 characters.',
  )
env.DATABASE_PATH = path.join(mkdtempSync(path.join(tmpdir(), 'parknear-free-')), 'demo.db')
env.PARKNEAR_TEMPORARY = '1'
const { default: db } = await import('./database/db.js')
const { populateDemo, setup } = await import('./database/fixtures.js')
db.transaction(() => {
  populateDemo((role, email, name, fixture) => setup(role, email, name, fixture, passwords.get(role)))
}).immediate()
passwords.clear()
await import('./server.js')
