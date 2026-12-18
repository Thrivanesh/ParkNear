// Read-only smoke test for the evaluation service. No credentials or writes.
import assert from 'node:assert/strict'
const site = new URL(process.argv[2] || 'http://127.0.0.1:5050')
const local = ['localhost', '127.0.0.1'].includes(site.hostname)
assert.ok(
  !site.username && !site.password && site.pathname === '/' && !site.search && !site.hash,
  'Supply only the site origin without credentials or a path',
)
assert.ok(
  site.protocol === 'https:' || (local && site.protocol === 'http:'),
  'Use HTTPS for hosted sites',
)
async function get(path, status = 200) {
  const url = new URL(path, site)
  assert.equal(url.origin, site.origin)
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(20000) })
  assert.equal(response.status, status, path + ' returned HTTP ' + response.status)
  return response
}
assert.equal((await (await get('/api/health')).json()).service, 'ParkNear API')
const session = await (await get('/api/auth/me')).json()
assert.equal(session.demo, true, 'Target must be the isolated demonstration service')
assert.equal(session.user, null)
for (const endpoint of [
  '/api/attendant/dashboard',
  '/api/admin/users',
  '/api/driver/history',
  '/api/gates/sites',
  '/api/gates/visits',
])
  await get(endpoint, 401)
const homepage = await (await get('/')).text()
assert.match(homepage, /<title>ParkNear/)
for (const route of [
  '/login',
  '/map',
  '/parking/1',
  '/admin/dashboard',
  '/admin/gates',
  '/attendant/gates',
  '/scan',
]) {
  assert.equal(await (await get(route)).text(), homepage, 'SPA fallback failed for ' + route)
}
const bundle = homepage.match(/src="(\/assets\/[^"]+\.js)"/)?.[1]
assert.ok(bundle, 'Production JavaScript bundle missing')
assert.match((await get(bundle)).headers.get('content-type'), /javascript/)
const { data } = await (await get('/api/parking?includeDemo=true')).json()
const samples = data.filter((p) => p.id <= 6)
assert.equal(samples.length, 6, 'Check the demo seed and visibility of the six original sites')
assert.equal(new Set(samples.map((p) => p.image_url)).size, 6)
for (const p of samples) {
  assert.equal(p.image_type, 'representative')
  assert.equal(p.is_verified, 0)
  const image = await get(p.image_url)
  assert.match(image.headers.get('content-type'), /^image\//)
  assert.ok((await image.arrayBuffer()).byteLength > 0)
}
console.log('PASS', site.origin, 'health, demo mode, role protection, SPA routes, bundle and six photos')
