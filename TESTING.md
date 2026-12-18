# ParkNear verification report

**17 December 2026 · Windows · Node.js 22.21.0 · Chrome 159 · Vite 6.4.6**

## Automated checks

| Check | Observed result |
| --- | --- |
| `npm.cmd run build --prefix frontend` | Passed. Vite transformed 1,699 modules. The main bundle was 458.35 kB, 145.48 kB gzip. |
| `npm.cmd test --prefix backend` | 10 passed, 0 failed, 0 skipped as counted by Node, including the two parent tests. Isolated demo and real-mode databases used synthetic data. |
| `npm.cmd test --prefix frontend` | Passed in headless Chrome against the built application. No uncaught browser errors were recorded. |

Backend checks covered the health endpoint, access control, driver-only registration, bcrypt storage, role login, invalid login, logout and replay, expiry, throttling, all filter classes, distance sorting and invalid queries. The suite tested unassigned entry, normalized duplicates, full parking, active-session capacity, invalid corrections, valid corrections, history, duplicate exits and log counts.

The driver tests covered timing, arrival history, report review and unchanged counts. Analytics, CSV, before/after observations, stale warnings, demo approval refusal, real-mode evidence checks, assignment, edit conflicts and blocked deactivation were exercised. Upload tests covered unauthorized access, invalid signatures, MIME mismatch, the size limit, JPEG, PNG and WebP decoding, replacement, attempts to fetch a non-photo filename and retrieval after process restart. The operator test checked mode mismatch and archived a disposable demo database before reseeding.

The Chrome workflow exercised anonymous route protection, HTTP cookie login, registration, logout, each dashboard, location denial and simulated coordinates, list and map selection, photo loading, arrival, reporting, staff entry, automatic driver refresh, exit and correction. It also exercised staff report review, admin map selection, location creation, unavailable-photo state, preview and upload, analytics and driver history. The final map run loaded 20 OSM tiles. Home grid checks passed at 1440, 820, 390 and 320 CSS pixels. Additional narrow viewport checks covered the map, attendant dashboard, admin editor and analytics.

## Additional local checks

- Inspected the original database read-only. Rehearsed migration on a copy and checked the migrated original. Six locations, 207 total spaces, 82 recorded free spaces, two existing count logs and the original attendant ID were preserved. SQLite integrity returned `ok` with zero foreign key violations. A private pre-migration backup sits alongside the database.
- Reviewed desktop and mobile Chrome screenshots and the map with a selected listing. The supplied demo records appeared stale before any simulated recount. Screenshots in `docs` use freshly initialized test data.
- Verified login and session reuse through the local Vite proxy to a temporary API. Tested the production environment on an isolated local port with an ephemeral test secret, secure cookie attributes, origin rejection, health and SPA route fallback. This did not test a public TLS endpoint.
- Opened the external OpenStreetMap directions URL for the first sample in a clean browser. It returned HTTP 200 with an empty origin and a populated destination. OSM identified the pin as Shaniwari, Mominpura, Nagpur. Its demo name is Sitabuldi Market Lane. The sample must not be relied on for navigation or legal permission.
- npm reported no known vulnerabilities after the dependency updates. The initial router version had advisories and was upgraded. Initial build and test issues with the font import and HTTP test helper were fixed before the passing runs.

## Outside the executed checks

No public GitHub push, Render deployment, hosted restart, provider disk restore, physical GPS trip, physical mobile-device test, Safari or Firefox run, load test, independent security review, municipal permission check or real field study was performed. The Chrome location tests used controlled permission and coordinate settings. No result here measures actual traffic impact.
