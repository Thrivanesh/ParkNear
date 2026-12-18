# ParkNear final test report

**18 December 2026 · Windows · Node.js 22.21.0 · Vite 6.4.6 · Chrome**

The [live demo](https://parknear-demo.onrender.com) passed public HTTPS and Chrome checks on the Render deployment of [commit 7199f80](https://github.com/Thrivanesh/ParkNear/commit/7199f80d0a685f279455d80ed3a4a9bdcb4e5a38). The detailed workflow and data mutation tests below used isolated local fixtures.

## Hosted checks

- Verified the public API health, demo flag, signed-out access denial on five protected endpoints, frontend bundle, seven deep links and six distinct representative photos.
- In three separate Chrome contexts, all three demo accounts signed in, reached their intended pages, received secure HttpOnly session cookies and logged out. No browser errors were captured.
- The driver map showed six markers and loaded map tiles and a popup photograph. The QR scanner opened in a secure browser context. The attendant could select one assigned site and the admin could select all six sites. No vehicle records were changed during the hosted checks.

## Results

| Check | Result | Evidence |
| --- | --- | --- |
| Installation | Passed | The earlier clean install loaded SQLite 3.49.2 and Sharp 0.35.6. The QR update installed qrcode and jsqr in the frontend and updated its lockfile. |
| Production build | Passed | 1,757 modules transformed. Main JavaScript 486.89 kB, 154.36 kB gzip. CSS 43.36 kB, 14.11 kB gzip. QR libraries load separately. |
| Node integration suite | **21 passed, 0 failed, 0 skipped** | Node counts parent tests as well as subtests. Each environment used an isolated database. |
| Gate display access | Passed locally | The admin saw twelve independent codes. One assigned attendant saw two. Modified display links failed for other directions and locations. Removing an assignment or ending the staff session disabled the display link. |
| Temporary launcher | Passed locally | Two independent starts with test secrets restored all three logins, six sites and initial counts. A QR visit and login session from the first run did not survive. The launcher rejected real mode, configured database paths, missing passwords and duplicate passwords. |
| Chrome end-to-end workflow | Passed | All final assertions passed. No uncaught page exceptions or browser console errors were captured. |
| Local release smoke check | Passed | HTTP 5050 health, public demo flag, denial of protected routes without a session, production bundle, deep-link fallback and six images. |
| Actual local demo logins | Passed | All three generated local credentials authenticated. Each accessed its protected API and logged out. No passwords were included in the report. |

## Workflow verified

**Location displays.** Chrome decoded all 12 dashboard images and filtered all three areas. Entry and exit screens were opened in separate browser contexts with no staff login. The displays fit 240 × 320, 320 × 480, 480 × 320 and 800 × 480 CSS pixels. A driver followed a simulated scan link through login, confirmed entry, used the matching exit link and restored capacity. The test checked replacement after use, forced expiry and logout. Physical camera and display hardware still need on-site testing.

**Authentication.** Created a new driver, signed out, signed back in and exercised expiration on an idle Profile page using a shortened test session. Checked password mismatch, short and whitespace-only values, 72-byte limits, consent, role injection rejection, wrong passwords, rate limiting and session replay after logout. Verified dashboard redirects and staff API permissions. Tested the production configuration locally with a synthetic Render URL, origin rejection, secure cookie flags and session persistence across a server restart.

**Map and images.** Chrome loaded OSM tiles and six price markers. Bidirectional card and marker selection, reopening after dismissal, text, area, vehicle, price, availability, verified-only and nearest filtering were covered across the browser and API tests. Browser geolocation tested denial and an injected position. Destination URLs matched each stored coordinate. The previous external directions check resolved the first demo pin to Shaniwari, Mominpura, despite its fictional Sitabuldi name. No street-level validation or real driving test was performed.

The six distinct WebP files were inspected visually and decoded on cards, in popups and on details pages. Each has a representative label, credit, licence and source. Site-specific permissioned photographs were unavailable. Admin tests covered unavailable photos, preview, JPEG, PNG and WebP, mismatched content, invalid files, oversize rejection, staff-only upload, replacement and retrieval after restart.

**Concurrent parking workflow.** Driver details and map tabs stayed open while an attendant in a separate browser profile recorded a vehicle. The controlled count started at 11 of 42. It fell to 10 on entry and rose to 11 on exit. The database, driver card, detail, open popup and marker state agreed without a manual reload. The marker moved from green to orange and back. Checked the simulation source, IST timestamp, active record and completed check-out. API tests rejected duplicate registrations, duplicate exits, unassigned entry, full-site entry, negative counts, corrections without a reason and corrections exceeding capacity after tracked sessions.

**Virtual gate.** On a 360-pixel driver screen, Chrome handled denied camera access, decoded a PNG from the attendant display, created the visit and opened the animated barrier. A simulated camera stream supplied the exit QR. The scanner stopped the camera track after decoding. Free spaces moved from 11 to 10 and back to 11 across SQLite, details, card, popup and map marker. History showed a completed visit and a ₹30 estimate. An admin-issued code also reached preview via the manual copy and paste fallback without starting a visit.

API checks covered replacement, expiry, replay, a revoked assignment, driver isolation, wrong site or session, conflicting plates, a changed rate, last-space contention, a manual exit and the absence of gate endpoints and tables in real mode. A 3,601-second visit at ₹30 per started hour produced a ₹60 estimate after the site's rate changed. Physical cameras, gate hardware and payments were outside the test.

**Administration.** Created a test site with a map-selected point, uploaded a photo, assigned an attendant, edited capacity and price, rejected the site, verified exclusion from public search and restored pending status. The fictional sites remained unverified. A disposable real-mode fixture separately tested evidence requirements and restrictions on pending sites. Compared the available-space statistic to SQLite. Tested reports, review, arrival timer, field measurements and aggregate CSV. No community report changed an authoritative count.

**Responsive behavior.** Checked cards at 1440, 820, 390 and 320 CSS pixels. Tested mobile navigation, map/list switching, marker collision checks at 320 and 390, collapsed filters, narrow attendant and admin pages and image fallback. [Screenshots](docs/) use test data.

## Issues fixed during QA

- Repeated map refresh could reset the view when sort order changed. Pin layout now accommodates nearby prices and resizes with the container.
- Fixed stale selection after closing popups, oversized photos in detail-page popups and a mobile filter panel that pushed the map down.
- Added idle expiration and checks on browser focus. Manual attendant refresh also updates the session list. Admin counts now exclude unpublished sites from available-space totals.
- An early browser run saw two popups during Leaflet's fade-out. Another used a single-page Playwright profile for a second tab. The suite now waits for removal and creates explicit browser contexts. Both failures were resolved before the passing run.

## Reproduce locally

From the project root, install dependencies as described in [START_HERE.md](START_HERE.md). Use ports 5191–5199 for automated tests. The last check requires the local launcher on 5050.

```powershell
npm.cmd run build --prefix frontend
npm.cmd test --prefix backend
npm.cmd test --prefix frontend
node scripts/check-site.mjs
```

## Outstanding checks

The hosted service uses temporary storage. Provider sleep and restart behavior, physical iOS and Android devices, live GPS trips, Safari, Firefox, sustained load, independent security review, municipal authorization and field impact measurement remain untested. No traffic-reduction or real-world utilization improvement is claimed.
