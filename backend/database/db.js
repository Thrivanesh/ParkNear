import Database from 'better-sqlite3'
import dotenv from 'dotenv'
import fs from 'node:fs'
import path from 'node:path'
import { samples, setPhoto } from './samples.js'
const root = path.resolve(import.meta.dirname, '..')
dotenv.config({ path: path.join(root, '.env') })
export const production = process.env.NODE_ENV === 'production'
const mode = process.env.PARKNEAR_MODE || (production ? '' : 'demo')
if (!['demo', 'real'].includes(mode)) throw Error('Specify PARKNEAR_MODE=demo or real')
export const demo = mode === 'demo'
if (production && !path.isAbsolute(process.env.DATABASE_PATH || ''))
  throw Error('Configure an absolute persistent DATABASE_PATH')
export const file = path.resolve(root, process.env.DATABASE_PATH || './database/parknear.db')
export const uploads = file + '.uploads'
fs.mkdirSync(path.dirname(file), { recursive: true })
const db = new Database(file)
export const one = (sql, ...args) => db.prepare(sql).get(...args)
export const all = (sql, ...args) => db.prepare(sql).all(...args)
export const run = (sql, ...args) => db.prepare(sql).run(...args)
const version = db.pragma('user_version', { simple: true })
const exists = one("SELECT 1 FROM sqlite_master WHERE name='parking_locations'")
if (version === 0) {
  if (exists) {
    if (
      !demo ||
      all('SELECT name FROM parking_locations').some((p) => !samples.some((s) => s[0] === p.name)) ||
      one("SELECT id FROM users WHERE email!='attendant@parknear.in' OR role!='attendant'")
    )
      throw Error('Unclassified legacy data. Review before importing into a dedicated database.')
    await db.backup(file + '.before-v1-' + Date.now() + '.bak')
  }
  const schema = fs.readFileSync(path.join(import.meta.dirname, 'schema.sql'), 'utf8')
  db.pragma('foreign_keys = OFF')
  db.pragma('legacy_alter_table = ON')
  db.transaction(() => {
    if (exists) {
      db.exec(`ALTER TABLE parking_locations RENAME TO original_locations;
      ALTER TABLE users ADD COLUMN mobile TEXT;
      ALTER TABLE users ADD COLUMN enabled INTEGER NOT NULL DEFAULT 1;
      ALTER TABLE users ADD COLUMN fixture INTEGER NOT NULL DEFAULT 0;
      UPDATE users SET enabled=0,fixture=1;
      ALTER TABLE parking_sessions ADD COLUMN vehicle_type TEXT NOT NULL DEFAULT 'Unknown';
      ALTER TABLE availability_logs ADD COLUMN reason TEXT NOT NULL DEFAULT 'Legacy update';`)
    }
    db.exec(schema)
    run('INSERT INTO settings VALUES (?)', mode)
    if (exists) {
      const cols =
        'id,name,area,address,latitude,longitude,total_slots,available_slots,price_per_hour,vehicle_type,is_verified,verification_status,is_active,created_at,updated_at,image_url'
      db.exec(`INSERT INTO parking_locations (${cols}) SELECT ${cols} FROM original_locations;
       INSERT INTO attendant_assignments SELECT id,assigned_attendant_id FROM original_locations WHERE assigned_attendant_id IS NOT NULL;
       DROP TABLE original_locations;`)
      samples.forEach((_, i) => setPhoto(db, i))
      db.exec(schema)
    }
    if (db.pragma('foreign_key_check').length) throw Error('Migration integrity check failed')
    db.pragma('user_version = 1')
  }).immediate()
  db.pragma('legacy_alter_table = OFF')
} else if (version !== 1 || one('SELECT mode FROM settings').mode !== mode)
  throw Error('Database version or mode mismatch. Use a separate database.')
db.pragma('foreign_keys=ON')
if (demo) db.exec(fs.readFileSync(path.join(import.meta.dirname, 'gates.sql'), 'utf8'))
db.pragma('journal_mode=WAL')
export default db
