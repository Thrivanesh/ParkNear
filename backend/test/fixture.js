import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import path from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import Database from 'better-sqlite3'
const cwd = path.resolve(import.meta.dirname, '..')
export async function fixture(mode, port) {
  const base = 'http://127.0.0.1:' + port
  const dir = path.join(cwd, '../.work')
  mkdirSync(dir, { recursive: true })
  const env = {
    ...process.env,
    PORT: String(port),
    APP_ORIGIN: base,
    NODE_ENV: 'test',
    TRUST_PROXY: '0',
    PARKNEAR_MODE: mode,
    STALE_MINUTES: '30',
    DATABASE_PATH: path.join(dir, 'fixture-' + randomBytes(8).toString('hex') + '.db'),
  }
  function setup(...args) {
    return execFileSync(process.execPath, ['database/seed.js', ...args], {
      env,
      cwd,
      encoding: 'utf8',
    }).trim()
  }
  const accounts = {}
  const raw =
    mode === 'demo'
      ? setup()
      : ['attendant', 'admin']
          .map((role) => setup(role, role + '@test.invalid', 'Test ' + role))
          .join('\n')
  for (const line of raw.split(/\r?\n/)) {
    const [role, email, password] = line.split(' ')
    accounts[role] = { email, password }
  }
  let child
  async function start() {
    child = spawn(process.execPath, ['server.js'], { cwd, env, stdio: ['ignore', 'pipe', 'inherit'] })
    await new Promise((resolve, reject) => {
      child.once('exit', () => reject(Error('Server stopped before ready')))
      child.stdout.once('data', resolve)
    })
  }
  async function stop() {
    if (child?.exitCode == null && !child.killed) {
      const done = once(child, 'exit')
      child.kill()
      await done
    }
  }
  const cookies = {}
  async function call(path, method = 'GET', body, role, expected = 200) {
    const form = body instanceof FormData
    const response = await fetch(base + '/api' + path, {
      method,
      headers: {
        Origin: base,
        ...(cookies[role] ? { Cookie: cookies[role] } : {}),
        ...(!form && body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body == null ? undefined : form ? body : JSON.stringify(body),
    })
    const result = response.headers.get('content-type')?.includes('application/json')
      ? await response.json()
      : await response.text()
    assert.equal(
      response.status,
      expected,
      method + ' ' + path + ' ' + response.status + ' ' + (result?.error || ''),
    )
    if (role && response.headers.has('set-cookie'))
      cookies[role] = response.headers.get('set-cookie').split(';')[0]
    return result
  }
  async function login(role) {
    const r = await call('/auth/login', 'POST', accounts[role], role)
    assert.equal(r.user.role, role)
    assert.ok(!r.user.password_hash)
    return r.user
  }
  await start()
  const inspectDatabase = () => new Database(env.DATABASE_PATH)
  return { base, accounts, call, login, start, stop, env, cookies, setup, inspectDatabase }
}
