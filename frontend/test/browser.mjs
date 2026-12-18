import { chromium } from 'playwright-core'
import { fixture } from '../../backend/test/fixture.js'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
const { base, accounts, stop, inspectDatabase } = await fixture('demo', 5193)
const db = inspectDatabase()
let browser
const errors = []
mkdirSync('../.work/screens', { recursive: true })
try {
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  async function open(context) {
    const profile = context || (await browser.newContext({ viewport: { width: 1440, height: 1080 } }))
    const page = await profile.newPage()
    page.setDefaultTimeout(8000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text())
    })
    page.on('dialog', (dialog) => dialog.accept())
    return page
  }
  async function visit(page, path) {
    await page.goto(base + path, { waitUntil: 'domcontentloaded' })
    await page.locator('main').waitFor()
  }
  async function shot(page, name) {
    await page.waitForTimeout(450)
    await page.screenshot({ path: '../.work/screens/' + name + '.png' })
  }
  async function fits(page) {
    await page.waitForTimeout(200)
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      page.url() + ' overflow',
    )
  }
  const button = (page, name) => page.getByRole('button', { name, exact: true })
  async function login(page, role) {
    await visit(page, '/login')
    await page.fill('[name=email]', accounts[role].email)
    await page.fill('[name=password]', accounts[role].password)
    await button(page, 'Log in').click()
    await page.waitForURL(base + (role === 'driver' ? '/' : '/' + role + '/dashboard'))
  }
  const d = await open()
  await visit(d, '/admin/dashboard')
  await d.waitForURL(base + '/login')
  await shot(d, 'login')
  await visit(d, '/search')
  await d.context().grantPermissions([], { origin: base })
  await button(d, 'My location').click()
  await d.getByText(/Location unavailable/).waitFor()
  await visit(d, '/register')
  await d.fill('[name=name]', 'Test User')
  await d.fill('[name=email]', 'browser@test.invalid')
  const password = randomBytes(16).toString('hex')
  await d.fill('[name=password]', password)
  await d.fill('[name=confirm]', 'wrong-password')
  await d.check('[name=terms]')
  await button(d, 'Create account').click()
  await d.getByText('Passwords must match.').waitFor()
  for (const name of ['password', 'confirm']) await d.fill('[name=' + name + ']', password)
  await d.check('[name=terms]')
  await button(d, 'Create account').click()
  await d.waitForURL(base + '/')
  await button(d, 'Log out').click()
  await d.waitForURL(base + '/login')
  accounts.registered = { email: 'browser@test.invalid', password }
  await d.fill('[name=email]', accounts.registered.email)
  await d.fill('[name=password]', password)
  await button(d, 'Log in').click()
  await d.waitForURL(base + '/')
  await visit(d, '/profile')
  await d.getByText('Test User').waitFor()
  db.prepare('UPDATE auth_sessions SET expires=?').run(Date.now() + 2400)
  await d.reload()
  await d.getByText('Test User').waitFor()
  await d.waitForURL(base + '/login')
  console.log('Password confirmation, new driver login and idle profile expiry OK')
  console.log('Protected route, registration and logout OK')
  await login(d, 'driver')
  await d.locator('.parking-card').first().waitFor()
  for (const [width, n] of [
    [1440, 3],
    [820, 2],
    [390, 1],
    [320, 1],
  ]) {
    await d.setViewportSize({ width, height: 1080 })
    await fits(d)
    assert.equal(
      await d
        .locator('.cards')
        .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length),
      n,
    )
    if (width === 1440 || width === 390) await shot(d, 'home-' + width)
  }
  await d.setViewportSize({ width: 1440, height: 1080 })
  await d.evaluate(async () =>
    Promise.all(
      [...document.querySelectorAll('.photo img')].map((i) => {
        i.loading = 'eager'
        return i.decode()
      }),
    ),
  )
  assert.equal(await d.locator('.rep').count(), 6)
  await d.context().grantPermissions(['geolocation'], { origin: base })
  await d.context().setGeolocation({ latitude: 21.1458, longitude: 79.0882 })
  await button(d, 'Use current location').click()
  await d.getByText('0.00 km straight-line').waitFor()
  await button(d, 'Start search timer').click()
  await button(d, 'Cancel search timer').waitFor()
  await d.selectOption('select[aria-label=Area]', 'Sadar')
  await d.locator('#spot-5').waitFor()
  await button(d, 'Clear filters').click()
  await d.locator('#spot-1').waitFor()
  await button(d, 'Map').click()
  await d.locator('.pin').first().waitFor()
  const sites = db
    .prepare('SELECT id,name,image_url,latitude,longitude FROM parking_locations ORDER BY id')
    .all()
  assert.equal(sites.length, 6)
  assert.equal(await d.locator('.pin').count(), 6)
  for (const site of sites) {
    await d.locator('#spot-' + site.id + ' h3').click()
    const picture = d.locator('.popup img[src="' + site.image_url + '"]')
    await picture.waitFor()
    await picture.evaluate((img) => img.decode())
    await d.locator('.popup .rep').waitFor()
    await d.locator('.leaflet-popup-close-button').click()
    await picture.waitFor({ state: 'detached' })
  }
  await d.locator('#spot-1 h3').click()
  await d.locator('.chosen').waitFor()
  await d.locator('.popup').waitFor()
  await d.locator('.leaflet-popup-close-button').click()
  await d.locator('.popup').waitFor({ state: 'detached' })
  await d.locator('[title="Sadar Residency Lane"] .pin').click()
  await d.locator('#spot-5.selected').waitFor()
  await d.waitForTimeout(900)
  await d.evaluate(() => window.scrollTo(0, 0))
  console.log('OSM tiles rendered', await d.locator('.leaflet-tile-loaded').count())
  await shot(d, 'map')
  await d.setViewportSize({ width: 390, height: 900 })
  await fits(d)
  await shot(d, 'map-mobile')
  await d.locator('.leaflet-popup-close-button').click()
  await d.locator('.popup').waitFor({ state: 'detached' })
  for (const width of [320, 390]) {
    await d.setViewportSize({ width, height: 900 })
    await fits(d)
    const collision = await d.locator('.pin').evaluateAll((pins) => {
      const boxes = pins.map((pin) => pin.getBoundingClientRect())
      return boxes.some((a, i) =>
        boxes
          .slice(i + 1)
          .some((b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top),
      )
    })
    assert.equal(collision, false, 'Price labels overlap at ' + width)
  }
  await button(d, 'Menu').click()
  await d.locator('nav a[href="/history"]').waitFor()
  await button(d, 'Menu').click()
  await button(d, 'More filters').click()
  await d.getByLabel('Maximum hourly price').fill('30')
  await d.locator('.pin').nth(1).waitFor()
  assert.equal(await d.locator('.pin').count(), 2)
  await d.selectOption('[aria-label=Availability]', 'full')
  await d.getByText('No matches').waitFor()
  await d.selectOption('[aria-label=Availability]', 'available')
  await d.getByLabel('Parking name').fill('market')
  await d.locator('#spot-3').waitFor({ state: 'detached' })
  await d.locator('#spot-1').waitFor()
  await button(d, 'List').click()
  await d.locator('.cards #spot-1').waitFor()
  assert.equal(await d.locator('.cards article').count(), 1)
  await fits(d)
  await button(d, 'Map').click()
  await d.locator('.pin').waitFor()
  await d.locator('.pin').click()
  await d.locator('#spot-1.selected').waitFor()
  await d.locator('.popup img').waitFor()
  await d.locator('.leaflet-popup-close-button').click()
  await d.locator('.popup').waitFor({ state: 'detached' })
  await d.locator('#spot-1 h3').click()
  await d.locator('.popup').waitFor()
  console.log('All six marker photos, mobile filters and map/list switching OK')
  await d.setViewportSize({ width: 1440, height: 1080 })
  await d.locator('#spot-1 a').click()
  await d.getByText('Simulate arrival').waitFor()
  assert.match(await d.locator('a[href*="directions"]').getAttribute('href'), /21.1458%2C79.0882/)
  await button(d, 'Simulate arrival').click()
  await button(d, 'Arrival recorded').waitFor()
  await button(d, 'Report incorrect availability').click()
  await button(d, 'Send report').click()
  await d.getByText(/Sent to staff/).waitFor()
  console.log(
    'Responsive cards, photos, simulated geolocation, map selection, direction URL, report and arrival OK',
  )
  const att = await open()
  await login(att, 'attendant')
  // Cross the 25% threshold with one transaction to test the marker colour change as well.
  await att.fill('[name=availableSlots]', '11')
  await att.fill('[name=reason]', 'Demo count for threshold check')
  await button(att, 'Save correction').click()
  await att.getByText('Count updated and logged.').waitFor()
  const mapPage = await open(d.context())
  await visit(mapPage, '/map')
  await mapPage.locator('#spot-1 h3').click()
  const marker = mapPage.locator('[title="Sitabuldi Market Lane"]')
  await marker.locator('.open[data-free="11"]').waitFor()
  const checkCount = async (n, tone) => {
    const text = n + '/42'
    const opts = { timeout: 22000 }
    await Promise.all([
      d.getByText(text, { exact: true }).waitFor(opts),
      mapPage.locator('#spot-1').getByText(text, { exact: true }).waitFor(opts),
      mapPage
        .locator('.popup')
        .getByText(new RegExp(text + ' free'))
        .waitFor(opts),
      marker.locator('.' + tone + '[data-free="' + n + '"]').waitFor(opts),
    ])
    assert.equal(
      db.prepare('SELECT available_slots FROM parking_locations WHERE id=1').get().available_slots,
      n,
    )
    assert.match(await mapPage.locator('#spot-1 .trust').innerText(), /Demo simulation[\s\S]*IST/)
  }
  await att.fill('[name=vehicleNumber]', 'MH 31 AB 1234')
  await button(att, 'Record vehicle entry').click()
  await button(att, 'Exit vehicle').waitFor()
  await checkCount(10, 'low')
  assert.equal(db.prepare("SELECT count(*) n FROM parking_sessions WHERE status='active'").get().n, 1)
  await shot(att, 'attendant')
  await button(att, 'Exit vehicle').click()
  await att.getByText('Exit recorded.').waitFor()
  await checkCount(11, 'open')
  assert.equal(
    db
      .prepare(
        "SELECT count(*) n FROM parking_sessions WHERE status='completed' AND check_out IS NOT NULL",
      )
      .get().n,
    1,
  )
  console.log('Driver card, marker, popup, detail and DB all followed 11 -> 10 -> 11 without reload')
  await att.fill('[name=reason]', 'Fresh count')
  await button(att, 'Save correction').click()
  await att.getByText('Count updated and logged.').waitFor()
  await att.setViewportSize({ width: 390, height: 880 })
  await fits(att)
  console.log('Attendant entry, driver auto refresh, exit and correction OK')
  const scan = await open(d.context())
  await scan.setViewportSize({ width: 360, height: 820 })
  await visit(scan, '/')
  await scan.getByRole('link', { name: 'Scan gate QR' }).click()
  await att.getByRole('link', { name: 'Gate QR' }).click()
  await button(att, 'Entry QR').click()
  await att.locator('.gate-code').waitFor()
  await fits(att)
  await shot(att, 'gate-qr')
  const download = att.waitForEvent('download')
  await att.getByText('Save PNG').click()
  const png = await download
  await button(scan, 'Start camera').click()
  await scan.getByText(/Camera unavailable/).waitFor()
  await scan.setInputFiles('input[type=file]', await png.path())
  await scan.getByText('Confirm entry').waitFor()
  await scan.fill('[name=vehicleNumber]', 'MH 31 CD 5678')
  await fits(scan)
  await button(scan, 'Enter and open gate').click()
  await scan.getByText('Entry recorded', { exact: true }).waitFor()
  await scan.waitForTimeout(1300)
  await shot(scan, 'gate-open')
  await fits(scan)
  await checkCount(10, 'low')
  await att.getByText(/Code used/).waitFor()
  await visit(att, '/attendant/dashboard')
  await button(att, 'Exit vehicle').waitFor()
  await att.getByRole('link', { name: 'Gate QR' }).click()
  await button(att, 'Exit QR').click()
  const image = await att.locator('.gate-code').getAttribute('src')
  await button(scan, 'Scan another QR').click()
  // Feed the displayed QR through a real MediaStream without a physical camera.
  await scan.evaluate(async (src) => {
    const img = new Image()
    img.src = src
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 580
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = canvas.captureStream(15)
      window.testTrack = stream.getVideoTracks()[0]
      canvas.getContext('2d').drawImage(img, 0, 0)
      return stream
    }
  }, image)
  await button(scan, 'Start camera').click()
  await scan.getByText('Confirm exit').waitFor()
  assert.equal(await scan.evaluate(() => window.testTrack.readyState), 'ended')
  await button(scan, 'Exit and open gate').click()
  await scan.getByText('Exit recorded', { exact: true }).waitFor()
  await scan.getByText(/₹30.00 estimated/).waitFor()
  await checkCount(11, 'open')
  await scan.getByText('View my parking').click()
  await scan.getByText(/MH31CD5678/).waitFor()
  await scan.getByText('Completed', { exact: true }).waitFor()
  await fits(scan)
  await scan.close()
  await mapPage.close()
  console.log(
    'QR PNG, camera denial, simulated camera stream, staff dashboard, map, receipt and history OK',
  )
  const admin = await open()
  await login(admin, 'admin')
  await admin.getByText('Occupancy by area').waitFor()
  await shot(admin, 'dashboard')
  await visit(admin, '/admin/reports')
  await button(admin, 'Mark reviewed').click()
  await admin.getByText(/Counts unchanged/).waitFor()
  await visit(admin, '/admin/parking/new')
  for (const [k, v] of Object.entries({
    name: 'Demo Extension',
    area: 'Test Area',
    address: 'Test Road',
    total_slots: '10',
    available_slots: '7',
    price_per_hour: '25',
  }))
    await admin.fill('[name=' + k + ']', v)
  await admin.locator('.mapbox').click({ position: { x: 120, y: 145 } })
  await button(admin, 'Create location').click()
  await admin.locator('.placeholder').waitFor()
  await admin.setInputFiles('[name=photo]', 'public/photos/2.webp')
  await admin.locator('.preview').waitFor()
  await admin.fill('[name=image_attribution]', 'John Matychuk')
  await admin.fill('[name=image_license]', 'Unsplash License')
  await admin.check('[name=confirmed]')
  await button(admin, 'Upload photo').click()
  await admin.locator('img[src^="/api/photos/"]').waitFor()
  await admin.locator('img[src^="/api/photos/"]').evaluate((img) => img.decode())
  await admin.fill('[name=total_slots]', '15')
  await admin.fill('[name=available_slots]', '12')
  await admin.fill('[name=price_per_hour]', '27.50')
  await admin.fill('[name=reason]', 'Demo capacity update')
  await admin.selectOption('[name=attendant_id]', { index: 1 })
  assert.equal(
    await admin
      .locator('[name=verification_status] option')
      .filter({ hasText: 'verified' })
      .isDisabled(),
    true,
  )
  await admin.selectOption('[name=verification_status]', 'rejected')
  await button(admin, 'Save changes').click()
  await admin.getByText('Demo capacity update', { exact: false }).waitFor()
  const added = db
    .prepare(
      'SELECT p.*,a.attendant_id FROM parking_locations p JOIN attendant_assignments a ON p.id=a.parking_id WHERE name=?',
    )
    .get('Demo Extension')
  assert.equal(added.verification_status, 'rejected')
  assert.equal(added.total_slots, 15)
  assert.equal(added.price_per_hour, 27.5)
  assert.equal(added.attendant_id, 1)
  const publicResult = await d.request.get(base + '/api/parking?includeDemo=true&search=Extension')
  assert.equal((await publicResult.json()).total, 0)
  await admin.selectOption('[name=verification_status]', 'pending')
  const saved = admin.waitForResponse(
    (r) => r.request().method() === 'PUT' && r.url().endsWith('/parking/7'),
  )
  await button(admin, 'Save changes').click()
  assert.equal((await saved).status(), 200)
  assert.equal(db.prepare('SELECT is_verified FROM parking_locations WHERE id=7').get().is_verified, 0)
  await admin.setViewportSize({ width: 375, height: 870 })
  await fits(admin)
  await visit(admin, '/admin/analytics')
  await admin.getByText('Daily sessions').waitFor()
  const free = db
    .prepare('SELECT sum(available_slots) total FROM parking_locations WHERE is_active=1')
    .get().total
  assert.equal(
    await admin.locator('.stats>div').filter({ hasText: 'Available' }).locator('strong').innerText(),
    String(free),
  )
  await fits(admin)
  for (const site of sites) {
    await visit(d, '/parking/' + site.id)
    const img = d.locator('.details section > .photo img')
    await img.waitFor()
    await img.evaluate((pic) => pic.decode())
    assert.equal(await img.getAttribute('src'), site.image_url)
    await d.locator('.details section > .photo .rep').waitFor()
    const link = new URL(await d.locator('a[href*="directions"]').getAttribute('href'))
    assert.equal(link.searchParams.get('to'), site.latitude + ',' + site.longitude)
  }
  console.log('All six details photos and destination coordinates OK')
  await visit(d, '/history')
  await d.getByText('Sitabuldi Market Lane').first().waitFor()
  await admin.getByRole('link', { name: 'Gate QR' }).click()
  await admin.selectOption('main select', '1')
  await button(admin, 'Entry QR').click()
  await admin.locator('.gate-code').waitFor()
  await admin.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined })
  })
  await button(admin, 'Copy code').click()
  const code = await admin.getByLabel('Code to copy').inputValue()
  await d.getByRole('link', { name: 'Scan gate QR' }).click()
  await d.getByText('Paste a gate code').click()
  await d.getByLabel('Gate code', { exact: true }).fill(code)
  await button(d, 'Check code').click()
  await d.getByText('Confirm entry').waitFor()
  assert.equal(db.prepare("SELECT count(*) n FROM parking_sessions WHERE status='active'").get().n, 0)
  console.log('Admin QR, manual paste fallback and read-only preview OK')
  await visit(d, '/admin/users')
  await d.waitForURL(base + '/')
  assert.deepEqual(errors, [])
  console.log(
    'Report review, admin creation, map picking, photo fallback, preview, upload, analytics, history and RBAC OK',
  )
} finally {
  db.close()
  await browser?.close()
  await stop()
}
