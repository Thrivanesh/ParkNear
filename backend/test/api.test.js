import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import Database from 'better-sqlite3'
import { execFileSync } from 'node:child_process'
import sharp from 'sharp'
import { fixture } from './fixture.js'
const vehicle = { parkingId: 1, vehicleType: 'Four Wheeler', vehicleNumber: 'MH 31 AB 1234' }
const register = {
  name: 'Driver Test',
  email: 'test@sample.test',
  password: randomBytes(18).toString('hex'),
  terms: true,
}
test('Operator simulation, mode guard and offline archive reset', async (t) => {
  const { env, setup, stop, call } = await fixture('demo', 5194)
  t.after(stop)
  const before = (await call('/stats')).data
  setup('simulate')
  assert.deepEqual((await call('/stats')).data, before)
  await stop()
  assert.throws(
    () =>
      execFileSync(process.execPath, ['database/db.js'], {
        env: { ...env, PARKNEAR_MODE: 'real' },
        stdio: 'pipe',
      }),
    /mismatch/,
  )
  const archived = setup('reset-demo', '--archive').match(/Archived to (.+\.bak)/)[1]
  const db = new Database(archived, { readonly: true })
  assert.equal(db.prepare('SELECT count(*) n FROM availability_logs').get().n, 6)
  db.close()
  setup()
  const fresh = new Database(env.DATABASE_PATH, { readonly: true })
  assert.equal(fresh.prepare('SELECT count(*) n FROM availability_logs').get().n, 0)
  assert.equal(fresh.prepare('SELECT count(*) n FROM parking_locations').get().n, 6)
  fresh.close()
})
const site = {
  name: 'Test Lane',
  area: 'Test Area',
  address: 'Test Road',
  latitude: 21.1,
  longitude: 79.1,
  total_slots: 2,
  available_slots: 2,
  price_per_hour: 10.5,
  vehicle_type: 'Car',
  hours: '',
  rules: '',
  side_lane: 1,
  is_active: 1,
  verification_status: 'pending',
  attendant_id: 1,
  evidence: '',
  reason: '',
}
test('Demo', async (t) => {
  const { call, login, stop, env, cookies, accounts } = await fixture('demo', 5191)
  t.after(stop)
  const db = new Database(env.DATABASE_PATH)
  t.after(() => db.close())
  await t.test('password boundaries, whitespace and required consent', async () => {
    for (const password of ['tiny', '          ', 'a'.repeat(73), 'अ'.repeat(25)]) {
      await call('/auth/register', 'POST', { ...register, password }, null, 400)
    }
    await call('/auth/register', 'POST', { ...register, terms: false }, null, 400)
    assert.equal(db.prepare('SELECT count(*) n FROM users WHERE email=?').get(register.email).n, 0)
  })
  await t.test('health, role enforcement and public registration', async () => {
    await call('/health')
    await call('/admin/users', 'GET', null, undefined, 401)
    await call('/auth/register', 'POST', { ...register, role: 'admin' }, null, 400)
    await call('/auth/register', 'POST', register, 'new', 201)
    assert.equal((await call('/auth/me', 'GET', null, 'new')).user.role, 'driver')
    assert.ok(
      db
        .prepare('SELECT password_hash FROM users WHERE email=?')
        .get(register.email)
        .password_hash.startsWith('$2'),
    )
    for (const role of ['admin', 'attendant', 'driver']) await login(role)
    await call('/admin/analytics', 'GET', null, 'driver', 403)
    await call('/attendant/dashboard', 'GET', null, 'admin', 403)
    const dashboard = await call('/attendant/dashboard', 'GET', null, 'attendant')
    assert.equal(dashboard.data.stats.availableSlots, 18)
    const users = (await call('/admin/users', 'GET', null, 'admin')).data
    assert.ok(
      !JSON.stringify(users).includes(register.name) && users.every((r) => !r.email && !r.password_hash),
    )
    await call('/auth/login', 'POST', { ...accounts.driver, password: 'incorrect' }, null, 401)
  })
  await t.test('all filters, distances, invalid inputs, photos', async () => {
    const search = async (q, code = 200) =>
      (await call('/parking?includeDemo=true&' + q, 'GET', null, null, code)).data
    const rows = await search('')
    assert.equal(new Set(rows.map((r) => r.image_url)).size, 6)
    assert.ok(
      rows.every((r) => r.image_type === 'representative' && r.image_source_url && r.image_license),
    )
    for (const [q, n] of Object.entries({
      'area=Sadar': 2,
      'vehicleType=Two+Wheeler': 4,
      'vehicleType=Four+Wheeler': 6,
      'availability=available': 5,
      'availability=full': 1,
      'verified=true': 0,
      'search=market': 1,
      'minPrice=30&maxPrice=40': 3,
    }))
      assert.equal((await search(q)).length, n, q)
    assert.equal(rows[0].available_slots, 31)
    assert.equal((await search('sort=price'))[0].price_per_hour, 25)
    assert.equal(
      (
        await call('/parking/search', 'POST', {
          includeDemo: 'true',
          sort: 'nearest',
          lat: 21.1458,
          lng: 79.0882,
        })
      ).data[0].distance,
      0,
    )
    for (const q of [
      'sort=nearest',
      'minPrice=10&maxPrice=5',
      'sort=wrong',
      'maxPrice=-1',
      'area[]=test',
    ])
      await search(q, 400)
    await call('/parking/0', 'GET', null, null, 400)
  })
  await t.test('assigned entries, duplicate, overflow, correction, exit and full block', async () => {
    const entry = (v, code) => call('/attendant/vehicle-entry', 'POST', v, 'attendant', code)
    const correct = (n, code = 204, reason = 'Gate check') =>
      call('/attendant/availability/1', 'PUT', { availableSlots: n, reason }, 'attendant', code)
    await entry({ ...vehicle, parkingId: 2 }, 403)
    await entry({ ...vehicle, vehicleNumber: 'no' }, 400)
    const s = (await entry(vehicle, 201)).data
    assert.equal((await call('/parking/1')).data.available_slots, 17)
    await entry({ ...vehicle, vehicleNumber: 'mh31ab1234' }, 409)
    await correct(42, 409)
    await correct(-1, 400)
    await correct(0, 400, '')
    await correct(0)
    await entry({ ...vehicle, vehicleNumber: 'MH31AA1111' }, 409)
    await call('/attendant/vehicle-exit/' + s.id, 'POST', {}, 'attendant')
    await call('/attendant/vehicle-exit/' + s.id, 'POST', {}, 'attendant', 409)
    assert.equal((await call('/parking/1')).data.available_slots, 1)
    assert.equal(
      (await call('/attendant/history?status=completed', 'GET', null, 'attendant')).data.length,
      1,
    )
    assert.equal(db.prepare('SELECT count(*) n FROM availability_logs').get().n, 3)
  })
  await t.test('reports, arrival timer, review, analytics, observations and CSV', async () => {
    await call('/driver/timer', 'POST', { action: 'start' }, 'driver', 204)
    await call('/driver/1/arrival', 'POST', {}, 'driver', 201)
    await call('/driver/1/report', 'POST', { reason: 'Parking is full' }, 'driver', 201)
    assert.equal((await call('/parking/1')).data.available_slots, 1)
    assert.equal((await call('/driver/history', 'GET', null, 'driver')).data.arrivals.length, 1)
    const report = (await call('/admin/reports', 'GET', null, 'admin')).data[0]
    await call('/admin/reports/' + report.id + '/review', 'POST', {}, 'admin', 204)
    for (const phase of ['before', 'after'])
      await call(
        '/admin/studies',
        'POST',
        {
          phase,
          area: 'Sadar',
          observed_on: '2025-05-01',
          main_road_count: 1,
          search_minutes: 2,
          utilization: 10,
          notes: 'Test only',
        },
        'admin',
        201,
      )
    const data = (await call('/admin/analytics', 'GET', null, 'admin')).data
    assert.equal(data.studies.length, 2)
    assert.equal(data.totals.arrivals, 1)
    assert.equal(data.totals.completed, 1)
    assert.ok(data.totals.averageSeconds >= 0)
    assert.ok((await call('/admin/analytics.csv', 'GET', null, 'admin')).includes('simulation'))
    await call(
      '/admin/parking',
      'POST',
      { ...site, verification_status: 'verified', evidence: 'Simulated evidence' },
      'admin',
      400,
    )
  })
  await t.test('stale warning, expiration, revoked cookies and rate limit', async () => {
    db.exec("UPDATE parking_locations SET updated_at=datetime('now','-40 minutes') WHERE id=1")
    assert.equal((await call('/parking/1')).data.stale, true)
    const old = cookies.driver
    await call('/auth/logout', 'POST', {}, 'driver', 204)
    cookies.driver = old
    await call('/driver/history', 'GET', null, 'driver', 401)
    db.exec('UPDATE auth_sessions SET expires=0')
    await call('/admin/users', 'GET', null, 'admin', 401)
    for (let i = 0; i < 4; i++) await call('/auth/login', 'POST', {}, null, 400)
    await call('/auth/login', 'POST', {}, null, 429)
  })
})
test('Production origin, secure cookies, revocation and Render URL fallback', async (t) => {
  const f = await fixture('demo', 5195)
  t.after(f.stop)
  await f.stop()
  const origin = 'https://parknear-test.invalid'
  Object.assign(f.env, {
    NODE_ENV: 'production',
    APP_ORIGIN: '',
    RENDER_EXTERNAL_URL: origin,
    SESSION_SECRET: randomBytes(32).toString('hex'),
  })
  await f.start()
  const login = (Origin) =>
    fetch(f.base + '/api/auth/login', {
      method: 'POST',
      headers: { Origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(f.accounts.driver),
    })
  assert.equal((await login('https://other.invalid')).status, 403)
  const response = await login(origin)
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('access-control-allow-origin'), origin)
  const setCookie = response.headers.get('set-cookie')
  assert.ok(
    setCookie.startsWith('__Host-parknear=') &&
      ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/'].every((v) => setCookie.includes(v)),
  )
  const Cookie = setCookie.split(';')[0]
  await f.stop()
  await f.start()
  const me = async () => (await fetch(f.base + '/api/auth/me', { headers: { Cookie } })).json()
  assert.equal((await me()).user.role, 'driver')
  assert.equal(
    (await fetch(f.base + '/api/auth/logout', { method: 'POST', headers: { Cookie, Origin: origin } }))
      .status,
    204,
  )
  assert.equal((await me()).user, null)
})
test('Real mode on an isolated test file', async (t) => {
  const { call, login, stop, start, env, base } = await fixture('real', 5192)
  t.after(stop)
  await login('admin')
  await login('attendant')
  await call('/auth/register', 'POST', register, 'driver', 201)
  const edit = (values, code) => call('/admin/parking/1', 'PUT', values, 'admin', code)
  let revision
  await t.test('pending restrictions, evidence, assignment and capacity locks', async () => {
    const created = (await call('/admin/parking', 'POST', site, 'admin', 201)).data
    assert.equal(created.image_type, 'unavailable')
    assert.equal((await call('/admin/analytics', 'GET', null, 'admin')).data.totals.available, 0)
    assert.equal((await call('/parking?includeDemo=true')).total, 0)
    await call('/parking/1', 'GET', null, null, 404)
    await call('/driver/1/arrival', 'POST', {}, 'driver', 409)
    await call('/attendant/vehicle-entry', 'POST', vehicle, 'attendant', 409)
    const approval = { ...site, verification_status: 'verified', revision: created.revision }
    await edit(approval, 400)
    const approved = (await edit({ ...approval, evidence: 'Test fixture only, permit 000' })).data
    assert.equal((await call('/parking?verified=true')).total, 1)
    await call('/driver/1/arrival', 'POST', {}, 'driver', 201)
    await call('/attendant/vehicle-entry', 'POST', vehicle, 'attendant', 201)
    await edit({ ...approval, revision: approved.revision }, 409)
    revision = (await call('/parking/1')).data.revision
    await edit({ ...approval, revision, is_active: 0, available_slots: 1 }, 409)
    await edit({ ...approval, revision }, 409)
  })
  await t.test(
    'upload signatures, size, replacement and persistence across process restart',
    async () => {
      const original = readFileSync(new URL('../../frontend/public/photos/1.webp', import.meta.url))
      async function upload(bytes, type, status, role = 'admin') {
        const form = new FormData()
        for (const [k, v] of Object.entries({
          image_type: 'actual',
          image_license: 'Test',
          image_attribution: 'Test',
          image_source_url: '',
          revision,
          confirmed: 'yes',
        }))
          form.set(k, v)
        form.set('photo', new Blob([bytes], { type: 'image/' + type }), 'test.' + type)
        const result = await call('/admin/parking/1/photo', 'POST', form, role, status)
        if (status === 200) revision = result.data.revision
        return result.data
      }
      await upload(original, 'webp', 403, 'driver')
      await upload(Buffer.from('fake'), 'png', 400)
      await upload(original, 'jpeg', 400)
      await upload(Buffer.alloc(5300000), 'png', 400)
      let url
      for (const type of ['png', 'jpeg', 'webp']) {
        const photo = await upload(await sharp(original).toFormat(type).toBuffer(), type, 200)
        assert.ok(photo.photo_verified_at)
        if (url) assert.equal((await fetch(base + url)).status, 404)
        url = photo.image_url
      }
      await stop()
      await start()
      assert.equal((await call('/parking/1')).data.image_url, url)
      assert.equal((await fetch(base + url)).headers.get('content-type'), 'image/webp')
      assert.equal((await fetch(base + '/api/photos/server.js')).status, 404)
      const db = new Database(env.DATABASE_PATH, { readonly: true })
      assert.deepEqual(db.pragma('foreign_key_check'), [])
      assert.equal(db.prepare('SELECT count(*) n FROM parking_sessions').get().n, 1)
      db.close()
    },
  )
})
