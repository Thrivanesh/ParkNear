// This entry point is for the local challenge run only. Hosted services use server.js.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import dotenv from 'dotenv'

const root = import.meta.dirname
dotenv.config({ path: path.join(root, '.env') })
if (process.env.NODE_ENV === 'production' || process.env.RENDER || process.env.PARKNEAR_MODE === 'real')
  throw Error('The local demo launcher is disabled on production and real installations.')
if (!existsSync(path.join(root, '../frontend/dist/index.html')))
  throw Error('Build the website first with npm run build --prefix frontend from the project root.')

const folder = path.join(root, 'private')
const passwords = path.join(folder, 'demo-logins.txt')
const database = path.join(folder, 'challenge.db')
mkdirSync(folder, { recursive: true, mode: 0o700 })
Object.assign(process.env, {
  DATABASE_PATH: database,
  PARKNEAR_MODE: 'demo',
  PORT: '5050',
  APP_ORIGIN: 'http://127.0.0.1:5050',
  TRUST_PROXY: '0',
  LOCAL_CHALLENGE: '1',
})
function setup(...args) {
  return execFileSync(process.execPath, ['database/seed.js', ...args], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  })
}
if (!existsSync(database) || !existsSync(passwords)) {
  writeFileSync(passwords, setup(), { mode: 0o600 })
}
// Recount only the sample sites in this isolated database. Never reset active sessions.
setup('simulate')
console.log('Local demo accounts are in', passwords)
console.log('Open http://127.0.0.1:5050/ and use a separate browser profile for each role.')
await import('./server.js')
