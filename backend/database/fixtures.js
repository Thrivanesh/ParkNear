import db, { demo, one, run } from './db.js'
import bcrypt from 'bcryptjs'
import { samples, setPhoto } from './samples.js'

export function setup(role, email, name, fixture, password) {
  const hash = bcrypt.hashSync(password, 12)
  let user = one('SELECT id,role,fixture FROM users WHERE email=? COLLATE NOCASE', email)
  if (user) {
    if (!fixture || !user.fixture || role !== user.role) throw Error('Email already in use')
    run('UPDATE users SET password_hash=?,enabled=1 WHERE id=?', hash, user.id)
    run('DELETE FROM auth_sessions WHERE user_id=?', user.id)
  } else {
    user = {
      id: run(
        'INSERT INTO users(name,email,password_hash,role,fixture) VALUES (?,?,?,?,?)',
        name,
        email,
        hash,
        role,
        fixture,
      ).lastInsertRowid,
    }
  }
  return user.id
}

export function populateDemo(createUser) {
  if (!demo) throw Error('Sample data disabled in real mode')

  const fresh = !one('SELECT id FROM parking_locations')
  const attendant = createUser('attendant', 'attendant@parknear.in', 'Nagpur Parking Attendant', 1)
  createUser('driver', 'driver@parknear.test', 'Demo Driver', 1)
  createUser('admin', 'admin@parknear.test', 'Demo Admin', 1)
  if (fresh) {
    samples.forEach((row, i) => {
      run(
        'INSERT INTO parking_locations(name,area,address,latitude,longitude,total_slots,available_slots,price_per_hour,vehicle_type) VALUES(?,?,?,?,?,?,?,?,?)',
        ...row.slice(0, 9),
      )
      setPhoto(db, i)
    })
    run('INSERT INTO attendant_assignments VALUES(1,?)', attendant)
  }
}
