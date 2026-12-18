# ParkNear final test report

**18 December 2026 · Windows · Node.js 22.21.0 · Vite 6.4.6 · Chrome**

The local challenge build passed the final automated runs. **No public deployment was attempted.** Publication is on hold until the repository, existing paid service and persistent disk are confirmed.

## Results

| Check | Result | Evidence |
| --- | --- | --- |
| Fresh installation | Passed | Installed backend production dependencies and frontend build dependencies from lockfiles in a clean directory. Native SQLite 3.49.2 and Sharp 0.35.6 loaded. npm reported zero known vulnerabilities for both installs. It warned that the transitive prebuild-install package is deprecated. |
| Production build | Passed | 1,699 modules transformed. Main JavaScript 461.48 kB, 146.43 kB gzip. CSS 37.24 kB, 12.50 kB gzip. |
| Node integration suite | **12 passed, 0 failed, 0 skipped** | Node counts parent tests as well as subtests. Each environment used an isolated database. |
| Chrome end-to-end workflow | Passed | All final assertions passed. No uncaught page exceptions or browser console errors were captured. |
| Local release smoke check | Passed | HTTP 5050 health, public demo flag, denial of protected routes without a session, production bundle, deep-link fallback and six images. |
| Actual local demo logins | Passed | All three generated local credentials authenticated. Each accessed its protected API and logged out. No passwords were included in the report. |

## Workflow verified

**Authentication.** Created a new driver, signed out, signed back in and exercised expiration on an idle Profile page using a shortened test session. Checked password mismatch, short and whitespace-only values, 72-byte limits, consent, role injection rejection, wrong passwords, rate limiting and session replay after logout. Verified dashboard redirects and staff API permissions. Tested the production configuration locally with a synthetic Render URL, origin rejection, secure cookie flags and session persistence across a server restart.

**Map and images.** Chrome loaded OSM tiles and six price markers. Bidirectional card and marker selection, reopening after dismissal, text, area, vehicle, price, availability, verified-only and nearest filtering were covered across the browser and API tests. Browser geolocation tested denial and an injected position. Destination URLs matched each stored coordinate. The previous external directions check resolved the first demo pin to Shaniwari, Mominpura, despite its fictional Sitabuldi name. No street-level validation or real driving test was performed.

The six distinct WebP files were inspected visually and decoded on cards, in popups and on details pages. Each has a representative label, credit, licence and source. Site-specific permissioned photographs were unavailable. Admin tests covered unavailable photos, preview, JPEG, PNG and WebP, mismatched content, invalid files, oversize rejection, staff-only upload, replacement and retrieval after restart.

**Concurrent parking workflow.** Driver details and map tabs stayed open while an attendant in a separate browser profile recorded a vehicle. The controlled count started at 11 of 42. It fell to 10 on entry and rose to 11 on exit. The database, driver card, detail, open popup and marker state agreed without a manual reload. The marker moved from green to orange and back. Checked the simulation source, IST timestamp, active record and completed check-out. API tests rejected duplicate registrations, duplicate exits, unassigned entry, full-site entry, negative counts, corrections without a reason and corrections exceeding capacity after tracked sessions.

**Administration.** Created a test site with a map-selected point, uploaded a photo, assigned an attendant, edited capacity and price, rejected the site, verified exclusion from public search and restored pending status. The fictional sites remained unverified. A disposable real-mode fixture separately tested evidence requirements and restrictions on pending sites. Compared the available-space statistic to SQLite. Tested reports, review, arrival timer, field measurements and aggregate CSV. No community report changed an authoritative count.

**Responsive behavior.** Checked cards at 1440, 820, 390 and 320 CSS pixels. Tested mobile navigation, map/list switching, marker collision checks at 320 and 390, collapsed filters, narrow attendant and admin pages and image fallback. [Screenshots](docs/) use test data.

## Issues fixed during QA

- Repeated map refresh could reset the view when sort order changed. Pin layout now accommodates nearby prices and resizes with the container.
- Fixed stale selection after closing popups, oversized photos in detail-page popups and a mobile filter panel that pushed the map down.
- Added idle expiration and checks on browser focus. Manual attendant refresh also updates the session list. Admin counts now exclude unpublished sites from available-space totals.
- An early browser run saw two popups during Leaflet's fade-out. Another used a single-page Playwright profile for a second tab. The suite now waits for removal and creates explicit browser contexts. Both failures were resolved before the passing run.

## Reproduce locally

From the project root, install dependencies as described in [START_HERE.md](START_HERE.md). Use ports 5191–5195 for automated tests. The last check requires the local launcher on 5050.

```powershell
npm.cmd run build --prefix frontend
npm.cmd test --prefix backend
npm.cmd test --prefix frontend
node scripts/check-site.mjs
```

## Outstanding checks

Hosted HTTPS, a provider restart, persistent disk recovery and public judge access remain untested. Physical iOS and Android devices, live GPS trips, Safari, Firefox, sustained load, independent security review, municipal authorization and field impact measurement are outside these local test results. No traffic-reduction or real-world utilization improvement is claimed.
