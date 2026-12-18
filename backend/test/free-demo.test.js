import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const cwd = path.resolve(import.meta.dirname, '..')
const origin = 'https://temporary.parknear.invalid'
const temp = path.resolve(cwd, '../.work/temp-host')
mkdirSync(temp, { recursive: true })
const roles = ['driver', 'attendant', 'admin']
const key = (role) => 'DEMO_' + role.toUpperCase() + '_PASSWORD'
const env = {
  ...process.env,
  NODE_ENV: 'production',
  PARKNEAR_MODE: 'demo',
  DATABASE_PATH: '',
  TRUST_PROXY: '1',
  APP_ORIGIN: '',
  RENDER_EXTERNAL_URL: origin,
  PORT: '0',
  SESSION_SECRET: randomBytes(32).toString('hex'),
  TMPDIR: temp,
  TMP: temp,
  TEMP: temp,
}
for (const role of roles) env[key(role)] = randomBytes(20).toString('hex')

test('Temporary runner rejects real mode, persistent paths, missing and reused passwords', () => {
  for (const changes of [
    { PARKNEAR_MODE: 'real' },
    { DATABASE_PATH: path.join(temp, 'protected.db') },
    { DEMO_ADMIN_PASSWORD: '' },
    { DEMO_ADMIN_PASSWORD: env.DEMO_DRIVER_PASSWORD },
  ]) {
    const result = spawnSync(process.execPath, ['free-demo.js'], {
      env: { ...env, ...changes },
      cwd,
      timeout: 5000,
      windowsHide: true,
    })
    assert.equal(result.status, 1)
    assert.match(
      result.stderr.toString(),
      /Free demo requires|Set DEMO_ADMIN_PASSWORD|Use three distinct/,
    )
  }
})

test('Two temporary boots restore demo accounts and samples without retaining a visit or logging secrets', async () => {
  const cookies = {}
  for (let boot = 0; boot < 2; boot++) {
    // Keep production cookie and origin behavior while testing only on loopback.
    const launch =
      "const http=require('node:http');const listen=http.Server.prototype.listen;http.Server.prototype.listen=function(port,host,ready){return listen.call(this,port,'127.0.0.1',ready)};import('./free-demo.js')"
    const child = spawn(process.execPath, ['-e', launch], {
      cwd,
      env,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    let log = ''
    child.stdout.on('data', (x) => (log += x))
    child.stderr.on('data', (x) => (log += x))
    try {
      await Promise.race([
        once(child.stdout, 'data'),
        once(child, 'exit').then(() => {
          throw Error('Demo failed to start')
        }),
      ])
      const base = 'http://127.0.0.1:' + log.match(/listening on port (\d+)/)[1]
      async function call(role, route, body, expected = 200) {
        const r = await fetch(base + '/api/' + route, {
          method: body ? 'POST' : 'GET',
          headers: { Origin: origin, 'Content-Type': 'application/json', Cookie: cookies[role] || '' },
          body: JSON.stringify(body),
        })
        assert.equal(r.status, expected, route)
        if (route === 'auth/login') {
          const set = r.headers.get('set-cookie')
          assert.ok(set.startsWith('__Host-parknear=') && set.includes('Secure'))
          cookies[role] = set.split(';')[0]
        }
        return r.json()
      }
      const me = await call('driver', 'auth/me')
      assert.equal(me.temporary, true)
      assert.equal(me.user, null)
      for (const role of roles) {
        const email = role + '@parknear.' + (role === 'attendant' ? 'in' : 'test')
        assert.equal(
          (await call(role, 'auth/login', { email, password: env[key(role)] })).user.role,
          role,
        )
      }
      const sites = (await call('admin', 'gates/sites')).data
      assert.equal(sites.length, 6)
      assert.equal(sites.find((s) => s.id === 1).available_slots, 18)
      assert.equal((await call('driver', 'gates/visits')).data.length, 0)
      const { code } = (
        await call('attendant', 'gates/issue', { parkingId: 1, direction: 'entry' }, 201)
      ).data
      const visit = await call('driver', 'gates/confirm', {
        code,
        vehicleNumber: 'MH31QR1234',
        vehicleType: 'Four Wheeler',
        rate: 30,
      })
      assert.equal(visit.data.available, 17)
    } finally {
      if (child.exitCode === null) {
        const done = once(child, 'exit')
        child.kill()
        await done
      }
      for (const secret of [env.SESSION_SECRET, ...roles.map((role) => env[key(role)])])
        assert.ok(!log.includes(secret))
    }
  }
})
