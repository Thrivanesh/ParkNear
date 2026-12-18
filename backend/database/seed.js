import db, { demo, file, one, run } from './db.js'
import { randomBytes } from 'node:crypto'
import { renameSync } from 'node:fs'
import { z } from 'zod'
import { samples } from './samples.js'
import { setup, populateDemo } from './fixtures.js'

const [command, email, name] = process.argv.slice(2)
if (command === 'simulate') {
  if (!demo) throw Error('Simulation disabled in real mode')
  db.transaction(() => {
    const admin = one("SELECT id FROM users WHERE fixture=1 AND role='admin' AND enabled=1")
    if (!admin) throw Error('Run npm run seed first')
    for (const [name] of samples) {
      const p = one(
        'SELECT id,available_slots FROM parking_locations WHERE name=? AND is_active=1',
        name,
      )
      if (!p) continue
      run(
        "UPDATE parking_locations SET source='Demo simulation',revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE id=?",
        p.id,
      )
      run(
        'INSERT INTO availability_logs(parking_id,previous_available_slots,new_available_slots,updated_by,reason) VALUES(?,?,?,?,?)',
        p.id,
        p.available_slots,
        p.available_slots,
        admin.id,
        'Simulated recount by demo operator',
      )
    }
  }).immediate()
  console.log('Simulated recount logged for active sample sites. Counts preserved.')
  db.close()
  process.exit()
}
if (command === 'reset-demo') {
  if (!demo || email !== '--archive')
    throw Error('Only available offline with reset-demo --archive in demo mode')
  if (db.pragma('wal_checkpoint(TRUNCATE)')[0].busy) throw Error('Database in use')
  db.close()
  const archive = file + '.archive-' + Date.now() + '.bak'
  renameSync(file, archive)
  console.log('Archived to', archive, 'Run npm run seed to initialize a new demo.')
  process.exit()
}
const credentials = []
function createUser(role, email, name, fixture) {
  const password = randomBytes(18).toString('base64url')
  const userId = setup(role, email, name, fixture, password)
  credentials.push({ role, email, password })
  return userId
}
db.transaction(() => {
  if (command) {
    createUser(
      z.enum(['admin', 'attendant']).parse(command),
      z.string().email().max(254).parse(email).toLowerCase(),
      z.string().trim().min(2).max(80).parse(name),
      0,
    )
    return
  }
  populateDemo(createUser)
}).immediate()
for (const user of credentials) console.log(user.role, user.email, user.password)
db.close()
