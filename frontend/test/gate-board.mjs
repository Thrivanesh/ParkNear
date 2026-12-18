import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import decode from 'jsqr'
import { createRequire } from 'node:module'
import { fixture } from '../../backend/test/fixture.js'
import { mkdirSync } from 'node:fs'
const sharp = createRequire(new URL('../../backend/package.json', import.meta.url))('sharp')
const { base, stop, accounts, inspectDatabase } = await fixture('demo', 5199)
const db = inspectDatabase()
const errors = []
let browser
mkdirSync('../.work/screens', { recursive: true })
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  async function page(width, height) {
    const page = await browser.newPage({ viewport: { width, height } })
    page.setDefaultTimeout(10000)
    page.on('pageerror', (e) => errors.push(e.message))
    return page
  }
  async function login(p, role) {
    await p.fill('[name=email]', accounts[role].email)
    await p.fill('[name=password]', accounts[role].password)
    await p.getByRole('button', { name: 'Log in', exact: true }).click()
  }
  async function fits(p) {
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  const board = await page(1440, 1080)
  await board.goto(base + '/login')
  await login(board, 'admin')
  await board.getByRole('link', { name: 'QR dashboard' }).click()
  await board.locator('.board-qr img').nth(11).waitFor()
  await board.screenshot({ path: '../.work/screens/qr-dashboard.png', fullPage: true })
  const images = await board
    .locator('.board-qr img')
    .evaluateAll((imgs) => imgs.map((i) => [Number(i.dataset.ticket), i.src]))
  assert.equal(images.length, 12)
  const decoded = new Map()
  for (const [id, src] of images) {
    const { data, info } = await sharp(Buffer.from(src.split(',')[1], 'base64'))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const code = decode(new Uint8ClampedArray(data), info.width, info.height)?.data
    assert.match(code, /^parknear:v1:/)
    decoded.set(id, code)
  }
  assert.equal(new Set(decoded.values()).size, 12)
  for (const area of ['Dharampeth', 'Sitabuldi', 'Sadar']) {
    await board.getByRole('button', { name: area, exact: true }).click()
    assert.equal(await board.locator('.board-site').count(), 2)
  }
  await board.getByRole('button', { name: 'All areas' }).click()
  await board.setViewportSize({ width: 320, height: 680 })
  await fits(board)
  const site = board.locator('[data-site="1"]')
  const links = await site.locator('.board-tile a').evaluateAll((a) => a.map((l) => l.href))
  const screens = []
  for (const [i, direction] of ['entry', 'exit'].entries()) {
    const p = await page(320, 480)
    screens.push(p)
    await p.goto(links[i])
    await p.locator('.board-qr img').waitFor()
    assert.equal(await p.locator('h1').innerText(), 'Sitabuldi Market Lane')
    assert.equal((await p.locator('.board-dir').textContent()).toLowerCase(), direction)
    assert.equal(await p.locator('header,footer,nav').count(), 0)
    for (const [width, height] of [
      [320, 480],
      [480, 320],
      [240, 320],
      [800, 480],
    ]) {
      await p.setViewportSize({ width, height })
      await fits(p)
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1),
        'scroll at ' + width + 'x' + height,
      )
    }
    await p.screenshot({ path: '../.work/screens/qr-' + direction + '.png' })
  }
  const ticket = async (p) => Number(await p.locator('.board-qr img').getAttribute('data-ticket'))
  const before = await ticket(screens[0])
  const exit = await ticket(screens[1])
  const driver = await page(360, 760)
  await driver.goto(base + '/scan#' + decoded.get(before))
  await driver.waitForURL(base + '/login')
  await login(driver, 'driver')
  await driver.getByText('Confirm entry').waitFor()
  assert.equal(driver.url(), base + '/scan')
  await driver.fill('[name=vehicleNumber]', 'MH 31 FE 9753')
  await driver.getByText('Enter and open gate').click()
  await driver.getByText('Entry recorded', { exact: true }).waitFor()
  await screens[0].waitForFunction(
    (old) => Number(document.querySelector('.board-qr img')?.dataset.ticket) > old,
    before,
  )
  assert.equal(await ticket(screens[1]), exit)
  await driver.getByText('Scan another QR').click()
  await driver.locator('summary').click()
  await driver.fill('[name=code]', base + '/scan#' + decoded.get(exit))
  await driver.getByText('Check code').click()
  await driver.getByText('Confirm exit').waitFor()
  await driver.getByText('Exit and open gate').click()
  await driver.getByText('Exit recorded', { exact: true }).waitFor()
  await screens[1].waitForFunction(
    (old) => Number(document.querySelector('.board-qr img')?.dataset.ticket) > old,
    exit,
  )
  const next = await ticket(screens[0])
  db.prepare('UPDATE gate_codes SET expires=0 WHERE id=?').run(next)
  await screens[0].waitForFunction(
    (old) => Number(document.querySelector('.board-qr img')?.dataset.ticket) > old,
    next,
  )
  assert.equal(
    db.prepare('SELECT available_slots FROM parking_locations WHERE id=1').get().available_slots,
    18,
  )
  await board.setViewportSize({ width: 1440, height: 1080 })
  await board.getByRole('button', { name: 'Log out', exact: true }).click()
  await screens[0].getByText(/Display unavailable/).waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'PASS 12 decoded QR codes, area filters, scoped screens, 4 display sizes, driver login return, entry/exit, renewal and logout',
  )
} finally {
  db.close()
  await browser?.close()
  await stop()
}
