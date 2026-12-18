import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { fixture } from './fixture.js'

test('Gate routes are absent on real installations', async (t) => {
  const { call, stop, login, inspectDatabase } = await fixture('real', 5197)
  t.after(stop)
  await login('admin')
  await call('/gates/issue', 'POST', { parkingId: 1, direction: 'entry' }, 'admin', 404)
  await call('/gates/board', 'POST', {}, 'admin', 404)
  await call('/gates/screen', 'POST', {}, null, 404)
  const db = inspectDatabase()
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE name LIKE 'gate_%'").get().n, 0)
  db.close()
})
test('Gate dashboard and individual screens share current codes with scoped display access', async (t) => {
  const { call, login, stop, inspectDatabase } = await fixture('demo', 5198)
  t.after(stop)
  const db = inspectDatabase()
  t.after(() => db.close())
  for (const role of ['driver', 'attendant', 'admin']) await login(role)
  const board = async (role) => (await call('/gates/board', 'POST', {}, role)).data
  await call('/gates/board', 'POST', {}, null, 401)
  await call('/gates/board', 'POST', {}, 'driver', 403)
  const all = await board('admin')
  assert.equal(all.length, 6)
  const codes = all.flatMap((p) => Object.values(p.codes).map((v) => v.code))
  assert.equal(new Set(codes).size, 12)
  const sites = await board('attendant')
  assert.deepEqual(
    sites.map((p) => p.id),
    [1],
  )
  const { entry, exit } = sites[0].codes
  assert.equal(entry.code, all.find((p) => p.id === 1).codes.entry.code)
  const body = { parkingId: 1, direction: 'entry', key: entry.displayKey }
  const display = async (overrides = {}, status = 200) =>
    (await call('/gates/screen', 'POST', { ...body, ...overrides }, null, status)).data
  await display({ parkingId: 2 }, 403)
  await display({ direction: 'exit' }, 403)
  await display({ key: 'invalid' }, 400)
  const row = await display()
  assert.equal(row.codes.entry.code, entry.code)
  assert.ok(!row.codes.exit && !row.codes.entry.displayKey)
  const session = (
    await call(
      '/gates/confirm',
      'POST',
      { code: entry.code, rate: 30, vehicleNumber: 'MH31QR0001', vehicleType: 'Four Wheeler' },
      'driver',
    )
  ).data.visit
  const next = await display()
  assert.notEqual(next.codes.entry.code, entry.code)
  assert.equal(next.available_slots, 17)
  const later = await board('admin')
  assert.deepEqual(
    later.flatMap((p) => Object.values(p.codes).map((v) => v.code)).filter((c) => codes.includes(c))
      .length,
    11,
  )
  await call('/gates/confirm', 'POST', { code: exit.code, sessionId: session.id }, 'driver')
  assert.equal((await display()).available_slots, 18)
  db.prepare('UPDATE gate_codes SET expires=0 WHERE id=?').run(next.codes.entry.id)
  assert.notEqual((await display()).codes.entry.code, next.codes.entry.code)
  db.exec('DELETE FROM attendant_assignments')
  await display({}, 403)
  db.exec('INSERT INTO attendant_assignments VALUES(1,1)')
  await call('/auth/logout', 'POST', null, 'attendant', 204)
  await display({}, 403)
})
test('QR parking', async (t) => {
  const { call, login, stop, inspectDatabase } = await fixture('demo', 5196)
  t.after(stop)
  const db = inspectDatabase()
  t.after(() => db.close())
  await login('driver')
  await login('attendant')
  await login('admin')
  await call(
    '/auth/register',
    'POST',
    {
      name: 'Second Driver',
      email: 'other@example.test',
      password: randomBytes(16).toString('hex'),
      terms: true,
    },
    'other',
    201,
  )
  const issue = async (direction = 'entry', parkingId = 1, role = 'attendant', status = 201) =>
    (await call('/gates/issue', 'POST', { parkingId, direction }, role, status)).data?.code
  const preview = (code, status = 200, role = 'driver') =>
    call('/gates/preview', 'POST', { code }, role, status)
  const confirm = (body, status = 200, role = 'driver') =>
    call('/gates/confirm', 'POST', body, role, status)
  const free = () => db.prepare('SELECT available_slots n FROM parking_locations WHERE id=1').get().n
  const car = { vehicleNumber: 'MH 31 ZX 1357', vehicleType: 'Four Wheeler', rate: 30 }
  await t.test('Permissions, assignment, replaced and expired codes', async () => {
    await call('/gates/sites', 'GET', null, null, 401)
    assert.equal((await call('/gates/sites', 'GET', null, 'attendant')).data.length, 1)
    assert.equal((await call('/gates/sites', 'GET', null, 'admin')).data.length, 6)
    await issue('entry', 1, 'driver', 403)
    await issue('entry', 2, 'attendant', 403)
    await preview('https://invalid.example/', 400)
    const old = await issue()
    const code = await issue()
    await preview(old, 409)
    await preview(code, 403, 'admin')
    await preview(code)
    db.exec('UPDATE gate_codes SET expires=0')
    await confirm({ code, ...car }, 409)
    const revoked = await issue()
    db.exec('DELETE FROM attendant_assignments')
    await preview(revoked, 403)
    db.exec('INSERT INTO attendant_assignments VALUES(1,1)')
    assert.equal(free(), 18)
  })
  let sessionId
  await t.test(
    'Entry consumes one token and one space, ends timer and rejects duplicate plate',
    async () => {
      const code = await issue()
      await call('/driver/timer', 'POST', { action: 'start' }, 'driver', 204)
      await confirm({ code, ...car, rate: 0 }, 409)
      await confirm({ code, ...car, vehicleNumber: 'oops' }, 400)
      const { data } = await confirm({ code, ...car })
      assert.equal(data.available, 17)
      sessionId = data.visit.id
      await confirm({ code, ...car }, 409)
      const next = await issue()
      await confirm({ code: next, ...car, vehicleNumber: 'MH31ZZ9876' }, 409)
      await confirm({ code: next, ...car, vehicleNumber: 'mh31-zx1357' }, 409, 'other')
      assert.equal(free(), 17)
      const history = (await call('/driver/history', 'GET', null, 'driver')).data
      assert.equal(history.timer, null)
      assert.equal(history.arrivals.length, 1)
      assert.equal((await call('/gates/visits', 'GET', null, 'other')).data.length, 0)
    },
  )
  await t.test('Exit checks driver, session and site, uses entry rate and rounds up time', async () => {
    const code = await issue('exit')
    await confirm({ code, sessionId }, 409, 'other')
    await confirm({ code, sessionId: sessionId + 1 }, 409)
    await preview(await issue('exit', 2, 'admin'), 409)
    db.exec(
      "UPDATE parking_sessions SET check_in=datetime('now','-3601 seconds'); UPDATE parking_locations SET price_per_hour=40 WHERE id=1",
    )
    const { data } = await confirm({ code, sessionId })
    assert.equal(data.visit.hours, 2)
    assert.equal(data.visit.amount, 60)
    assert.equal(data.visit.status, 'completed')
    await confirm({ code, sessionId }, 409)
    assert.equal(free(), 18)
    assert.equal(db.prepare('SELECT count(*) n FROM availability_logs').get().n, 2)
  })
  await t.test(
    'Competing scans for last space and manual attendant exit reconcile history',
    async () => {
      db.exec('UPDATE parking_locations SET available_slots=1,price_per_hour=30 WHERE id=1')
      const code = await issue()
      const results = await Promise.allSettled([
        confirm({ code, ...car }),
        confirm({ code, ...car, vehicleNumber: 'MH31AC8765' }, 200, 'other'),
      ])
      const winners = results.filter((r) => r.status === 'fulfilled')
      assert.equal(winners.length, 1)
      assert.match(results.find((r) => r.status === 'rejected').reason.message, /409/)
      assert.equal(free(), 0)
      const winner = results[0].status === 'fulfilled' ? 'driver' : 'other'
      await preview(await issue(), 409, winner === 'driver' ? 'other' : 'driver')
      await call('/attendant/vehicle-exit/' + winners[0].value.data.visit.id, 'POST', null, 'attendant')
      const visit = (await call('/gates/visits', 'GET', null, winner)).data[0]
      assert.equal(visit.status, 'completed')
      assert.equal(visit.amount, 30)
      assert.equal(free(), 1)
    },
  )
})
