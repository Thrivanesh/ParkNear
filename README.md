# ParkNear — Smart Side-Lane Parking Finder

**Nagpur, Maharashtra** · [Start here](START_HERE.md) · [Submission](SUBMISSION.md) · [Video script](DEMO_SCRIPT.md) · [Test report](FINAL_TEST_REPORT.md) · [Development checklist](TASKS.md)

[Open the live ParkNear demo](https://parknear-demo.onrender.com) · Temporary data resets on sleep or restart.

Demo video URL — [Add after recording and publishing]

Drivers looking for parking near busy shopping streets may miss a nearby legal alternative. ParkNear lets people compare side lanes, see when staff last counted spaces and flag a problem. Attendants use an ordinary phone or computer. Administrators check site permissions and monitor usage. The aim is to shorten searches and reduce main-road parking. A field study is needed to measure either outcome.

> **Demo mode** uses six fictional examples covering Sitabuldi, Sadar and Dharampeth. Names, locations, capacity and prices are illustrative. Never use these pins as instructions to park. Counts do not guarantee a space. No municipal approval or real-world impact is claimed.

## Challenge quick start

In this workspace, open [the local demo](http://127.0.0.1:5050). If it is stopped, use `npm.cmd run demo --prefix backend` from the root with the frontend already built. For a new copy, follow the [clean installation instructions](START_HERE.md#1-run-the-isolated-demo). The launcher creates a dedicated SQLite file and a private `backend/private/demo-logins.txt`. It logs simulated recounts on startup and preserves previous parking activity. Keep this directory private. The regular development commands below use their own database.

## Screenshots

Captured from the local demo in Chrome using test data.

![Driver home with side-lane parking cards](docs/home-1440.png)

[Mobile home](docs/home-390.png) · [Map and results](docs/map.png) · [Sign in](docs/login.png) · [Attendant](docs/attendant.png) · [Admin analytics overview](docs/dashboard.png)

## Local evaluation

Use Node.js 22.21 or a compatible recent 22.x release with npm. Native SQLite needs a compatible prebuilt binary or a local C++ toolchain and Python for node-gyp. On Windows use `npm.cmd` in PowerShell. Start each terminal in the project root.

For development with hot reload, follow the two-terminal sequence below. If you have already set up regular development accounts, skip seed unless you intend to rotate their passwords.

**Terminal one** installs the backend, initializes or migrates SQLite, generates private demo credentials and starts the API. The simulated recount is optional.

```powershell
Set-Location backend
npm.cmd ci
npm.cmd run seed
npm.cmd run simulate
npm.cmd run dev
```

**Terminal two** starts the React application.

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Open [ParkNear](http://localhost:5173) and [API health](http://127.0.0.1:5000/api/health). If packages are already installed, skip the two `ci` commands. On subsequent starts use only `npm.cmd run dev` in each directory.

For a one-process local demo after installation and setup, run these from the root with other instances stopped.

```powershell
npm.cmd run build --prefix frontend
npm.cmd start --prefix backend
```

Open [the built app](http://127.0.0.1:5000). The production bundle is served by Express with client-side route fallback.

### Demo accounts and operator tools

`npm.cmd run seed` in `backend` prints a new random password per role to the operator's terminal. It rotates the three demo passwords and revokes their existing sessions every time. It initializes sample locations only on an empty database. Keep passwords out of screenshots, CI logs, shared documents and Git. Use fictional data, including for registration. To show simultaneous sessions, use separate browser profiles.

| Role | Demo login | First action |
| --- | --- | --- |
| Driver | `driver@parknear.test` | Search Sitabuldi, start timer, open map and details |
| Attendant | `attendant@parknear.in` | Record a fictional vehicle such as `MH 31 AB 1234` at Sitabuldi Market Lane |
| Admin | `admin@parknear.test` | Review reports, edit parking, inspect analytics |

- `npm.cmd run simulate` explicitly logs a simulated recount for active sample sites. It preserves each number. Old counts stay stale until updated. Demo sites can simulate arrivals and vehicle operations while pending. They cannot be verified or receive actual-photo labels.
- **Offline demo reset** — stop all servers and database clients. From `backend` run `node database/seed.js reset-demo --archive` followed by `npm.cmd run seed`. The first command archives the SQLite file with a timestamp. Prior photos remain on disk and only currently referenced uploads are served. Keep archives private. Never run this on a mounted database in use. For a hosted reset, provision a new dedicated demo database path and restart, leaving the original intact.
- **Staff provisioning** — with the target database environment set, run `npm.cmd run setup -- attendant EMAIL "Full Name"` or `npm.cmd run setup -- admin EMAIL "Full Name"` in `backend`, substituting a unique email and name. Transfer the generated password privately. The operator shell controls provisioning. Public registration only creates drivers. To assign a staff member, open Admin → Parking → Edit & review.
- Password reset by email is unavailable. No delivery service or reset-token system has been configured. No password recovery page is exposed.

## Features and architecture

Browser → React Router + Axios → Express → better-sqlite3. The hosted Free demo uses temporary storage. Vite proxies `/api` in development. Express serves the build, SPA fallback, API and validated photos from one origin in production. Leaflet fetches visible tiles from OpenStreetMap. Directions open externally. Inter is self-hosted. Styling uses Tailwind CSS, custom responsive styles and Lucide React.

| Area | Features |
| --- | --- |
| Drivers | `/`, `/search`, `/map`, `/parking/:id`, `/history`, `/profile`, `/about`, `/login`, `/register`. Filter by area, keyword, vehicle, price range, free spaces and verified status. Sort by price, recorded free spaces or straight-line distance. |
| Attendants | `/attendant/dashboard`, `/attendant/vehicles`, `/attendant/history`. Assigned locations, entries and exits, active registrations, recent searchable history and reasoned count corrections. |
| Virtual gate | [Set up the QR dashboard](START_HERE.md#set-up-the-qr-dashboard) at `/admin/gates/board` or `/attendant/gates/board`. Each location has individual entry and exit screens. Manual codes remain available at `/attendant/gates` and `/admin/gates`. Drivers use `/scan` or a phone camera on HTTPS. |
| Administrators | `/admin/dashboard`, `/admin/parking`, `/admin/parking/new`, `/admin/parking/edit/:id`, `/admin/attendants`, `/admin/users`, `/admin/reports` and `/admin/analytics`. Manage location identity, pin, hours, pricing, vehicles, photo metadata, activity, assignment and evidence. |
| Trust | Cards and details display the count, source, age and approval status. Data refreshes about every 12 seconds. Grey means stale, red full, orange at most 25% free and green above 25%. Staff review driver reports without automatic count changes. |
| Evaluation | Area occupancy and side-lane utilization use capacity-weighted current counts. Staff sessions show daily entries and busiest entry hours in IST. Update frequency comes from count logs. Successful arrivals are driver declarations. Average search seconds use completed timed arrivals only. CSV includes aggregates and mode. Field observations support separate before and after measurements with method notes. |

**Data integrity.** The database stores UTC timestamps and the UI displays Indian Standard Time. Vehicle mutations and associated logs run in immediate transactions. Normalized active registrations are unique across sites. Capacity corrections allow untracked occupied spaces while protecting tracked vehicles. A self-reported arrival leaves counts unchanged. A confirmed QR entry starts a vehicle session and records arrival. One attendant per site is supported, and an attendant may cover multiple sites.

**Gate simulation.** The demo database adds two tables on startup. Gate codes contain random tokens and expire after two minutes. SQLite stores only their hashes. Reissuing a code replaces the previous one for that site and direction. A preview leaves the code unspent. Confirmation consumes it in the same transaction as the parking change. Drivers can have one active QR visit and see their own last 100 visits. The entry rate applies to every started hour, with a one-hour minimum. Staff can still record an exit manually. QR images are processed in the browser. Anyone with a copy and a valid driver account could use an unspent entry code. The simulation cannot prove physical presence, control hardware or collect payments. Real mode disables the gate API and UI.

**Security.** bcryptjs hashes passwords with bcrypt at cost 12. The server stores HMAC digests of opaque random session tokens with an eight-hour lifetime. HttpOnly cookies use SameSite=Lax and production enables Secure and the host-only cookie prefix. Logout invalidates the session. Authentication is limited to 15 attempts per IP per 15 minutes in the single process. Production restricts origins and requires an HTTPS origin, absolute data path, explicit mode and session secret. Admin listings omit emails and phone numbers. Demo registration names are masked there. The role endpoints enforce permissions independently of the UI.

**Location privacy.** Geolocation is requested on demand. The UI keeps coordinates in memory and sends nearest-search coordinates in the request body. No user coordinates are stored in SQLite. Avoid logging request bodies. OSM receives tile requests for the viewed region. See the [tile policy](https://operations.osmfoundation.org/policies/tiles/) and [attribution](https://www.openstreetmap.org/copyright). Switch to an appropriate provider before high-volume use.

## Project layout and change inventory

```text
backend/
  server.js, local-demo.js, validation.js, .env.example, package*.json
  database/       db.js, schema.sql, gates.sql, samples.js, seed.js
  middleware/     auth.js
  controllers/    parkingController.js, attendantController.js
  routes/         parkingRoutes.js, attendantRoutes.js, admin.js, gates.js
  test/           fixture.js, api.test.js, gates.test.js
frontend/
  index.html, .env.example, package*.json, vite.config.js, tailwind.config.js
  public/         park.svg, photos/1.webp through 7.webp
  src/            main.jsx, App.jsx, Driver.jsx, ParkingMap.jsx, ui.jsx
                  AttendantApp.jsx, Admin.jsx, index.css, services/api.js
                  Gates.jsx, ScanInput.jsx, gates.css
  test/           browser.mjs
docs/             browser screenshots and render.yaml.example
scripts/          check-site.mjs
.gitignore, START_HERE.md, FINAL_TEST_REPORT.md, README.md, TASKS.md, TESTING.md, SUBMISSION.md, DEMO_SCRIPT.md
```

The existing PostCSS config remains in place. Database files, uploads, backups, dependencies, build outputs and local environment files are intentionally excluded from the repository.

## Configuration and migration

The samples in `backend/.env.example` and `frontend/.env.example` are optional for a local demo. Preserve existing private `.env` files. The old JWT secret is unused. Stop the Day 3 server before migration.

| Variable | Configuration |
| --- | --- |
| `PARKNEAR_MODE` | `demo` by default locally. Choose `real` only with a separate empty file and a separate deployment. Mode is checked on opening the database. |
| `DATABASE_PATH` | Default `./database/parknear.db` relative to backend. The upload directory is the same path plus `.uploads`. Set an absolute path on a mounted disk in production. |
| `APP_ORIGIN` | Public HTTPS origin without trailing slash. When omitted in production the server reads RENDER_EXTERNAL_URL. Local development permits localhost and 127.0.0.1 at the API port and 5173. |
| `SESSION_SECRET` | Generate a random secret of at least 32 bytes. The local fallback is random per process, so local restarts require login again. |
| `PORT`, `TRUST_PROXY` | Port 5000 locally. Set proxy trust to 1 only behind one trusted forwarding hop. |
| `NODE_ENV`, `STALE_MINUTES` | Use `production` when hosted. Default freshness window is 30 minutes. |
| `VITE_API_URL` | Keep `/api` for the Vite proxy and the single-origin production deployment. Never put secrets in Vite variables. |

`npm.cmd run migrate` in backend initializes the schema without creating accounts. Startup and seeding run the same versioned migration. The supplied Day 3 database gets an online SQLite backup before migration, a repaired location table without the three-area constraint and normalized assignments. The original demo login is disabled until reseeded. Legacy compatibility data remains private and unused. Databases containing unclassified legacy sites or users stop for operator review. Foreign keys and WAL are enabled. Back up the database and uploads together. Use SQLite's backup API or stop writers and take a consistent snapshot including WAL files. Restore into an isolated copy and check `PRAGMA integrity_check` and `PRAGMA foreign_key_check` before serving.

## API reference

All paths below are relative to `/api`. Use JSON for writes except photo uploads. Browser requests use the session cookie and the configured Origin. Collection results generally use `data`. Errors return an `error` message. Expect 400 for validation, 401 for sign-in, 403 for scope, 404 for unavailable records, 409 for state conflicts and 429 for throttling.

| Access | Method and path | Purpose |
| --- | --- | --- |
| Public | GET `/health`, `/stats`, `/areas`, `/parking/areas` | API health and public summaries |
| Public | GET `/parking`, POST `/parking/search` | Filters include `includeDemo=true`, `search`, `area`, `vehicleType` (Two Wheeler or Four Wheeler), `availability` (available, full, all), `minPrice`, `maxPrice`, `verified=true` and `sort` (availability, price, nearest). Supply `lat` and `lng` for nearest. Use POST JSON for position. |
| Public | GET `/parking/:id`, `/parking/:id/availability`, `/photos/:file` | Public details, counts and referenced uploads |
| Account | GET `/auth/me`, POST `/auth/register`, `/auth/login`, `/auth/logout` | Register with name, email, password, optional mobile and terms=true. Login uses email and password. Legacy `/attendant/login` also returns a bearer token. |
| Driver | GET `/driver/history`, POST `/driver/timer`, `/driver/:id/arrival`, `/driver/:id/report` | Timer action start or cancel. Report reason options come from `/auth/me`. |
| Demo staff | GET `/gates/sites`, POST `/gates/issue` | Send parkingId and direction (entry or exit). Attendants can issue codes only for eligible assigned sites. |
| Demo staff | POST `/gates/board` | Returns assigned sites with synchronized single-use codes and private, session-bound links for each display. |
| Demo display | POST `/gates/screen` | Requires a signed key scoped to one parkingId and direction. Links expire at staff logout, session expiry or server restart. |
| Demo driver | GET `/gates/visits`, POST `/gates/preview`, `/gates/confirm` | Preview a code. Confirm with the code and either vehicleNumber, vehicleType and rate for entry, or sessionId for exit. |
| Attendant | GET `/attendant/dashboard`, `/attendant/availability`, `/attendant/active-vehicles`, `/attendant/history` | Assignments, counts, sessions and history filtered by search and status |
| Attendant | POST `/attendant/vehicle-entry`, `/attendant/vehicle-exit/:sessionId`, PUT `/attendant/availability/:parkingId` | Entry takes parkingId, vehicleNumber, vehicleType. Correction takes availableSlots, reason and optional revision. |
| Admin | GET `/admin/parking` and `/admin/parking/:id`, POST `/admin/parking`, PUT `/admin/parking/:id` | Create and edit sites. Include current revision on edit. See `backend/routes/admin.js` for the validated fields and `backend/test/api.test.js` for requests. |
| Admin | POST `/admin/parking/:id/photo` | Multipart photo, image_type, image_source_url, image_attribution, image_license, confirmed=yes and revision |
| Admin | GET `/admin/users`, `/admin/attendants`, `/admin/reports`, POST `/admin/reports/:id/review` | Directory, assignments and staff review |
| Admin | GET `/admin/analytics` and `/admin/analytics.csv`, POST `/admin/studies` | Aggregates, CSV and field measurements |

## Photographs and verification

The six demo images are bundled under the [Unsplash License](https://unsplash.com/license). Sources and credits in sample order are [m](https://unsplash.com/photos/vMneecAwo34), [John Matychuk](https://unsplash.com/photos/yvfp5YHWGsc), [Raban Haaijk](https://unsplash.com/photos/wftNpcjCHT4), [Michael Fousert](https://unsplash.com/photos/CrU3lUW2jRk), [Nick Nice](https://unsplash.com/photos/I1GC6vQQ_S8) and [Iain](https://unsplash.com/photos/7MUeQwP0g9o). The decorative hero uses [Ivana Cajina](https://unsplash.com/photos/WPVtT0MEM00). None establishes a Nagpur location.

For a pilot, verify each address and pin in the field, inspect authorization and record its issuer and reference. Admin approval is a human decision. The application checks that evidence has been entered and keeps review history. Use only rights-cleared photographs. Choose actual only after checking the location match. Edited site identities downgrade an existing actual label. Uploads accept one JPEG, PNG or WebP up to 5 MB and 24 megapixels. Sharp checks the decoded format and re-encodes to WebP under a generated name. Old replacements are no longer served. Monitor disk usage and archive unused files.

## Build and tests

```powershell
npm.cmd run build --prefix frontend
npm.cmd test --prefix backend
npm.cmd test --prefix frontend
```

The browser suite requires installed Chrome or `CHROME_CHANNEL=msedge` and a fresh production build. Tests use disposable databases and ports 5191–5199. See [test evidence and limits](FINAL_TEST_REPORT.md).

## GitHub upload

The source is public at [Thrivanesh/ParkNear](https://github.com/Thrivanesh/ParkNear). See [the Git instructions](START_HERE.md#3-github-updates) for reviewing and publishing updates.

## Deployment

**Temporary demo** · [Review the Free deployment on Render](https://render.com/deploy?repo=https://github.com/Thrivanesh/ParkNear). The root [render.yaml](render.yaml) requests one Free web service. Follow the [temporary demo instructions](START_HERE.md#temporary-render-demo) to configure three private passwords. Each startup restores six sample locations and three demo users. New accounts, visits, reports and uploads disappear when the service sleeps or restarts.

**Persistent installation** · The [separate checklist](START_HERE.md#4-deployment-checklist-for-the-existing-paid-service) covers an existing paid service with persistent storage. The [paid example](docs/render.yaml.example) is inactive. Do not use it for the Free demo.

The hosting design uses one Node process and a single public HTTPS origin. Only files on the persistent disk survive replacement of an ephemeral application filesystem. See [Render storage](https://render.com/docs/disks) and [default environment variables](https://render.com/docs/environment-variables). Use `node scripts/check-site.mjs` to check the local demo. With an approved deployed target the script can accept its HTTPS origin. Verify browser interactions and storage across a hosting restart separately.

## Limitations and next steps

Counts depend on staff input. The demo coordinates can disagree with street names. Time-based analytics describe recorded activity, and peak hours measure entries. The staff history page shows the latest 200 matching sessions. Vehicle validation covers common Indian state and BH formats. This MVP has no mail recovery, payments or reservations. No field trial has been conducted. Future work includes a verified pilot, document-backed permit renewal workflows, retention controls and managed PostgreSQL plus object storage if multiple server instances become necessary.
