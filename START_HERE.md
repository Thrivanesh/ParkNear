# ParkNear · challenge runbook

Submission is due **19 December 2026 at 5 PM IST**. [Final test report](FINAL_TEST_REPORT.md) · [Recording script](DEMO_SCRIPT.md) · [Submission form](SUBMISSION.md)

## 1. Run the isolated demo

Open [ParkNear](http://127.0.0.1:5050) first. If the app is already running, skip startup. Otherwise use a PowerShell terminal in VS Code.

```powershell
Set-Location D:\ParkNear
npm.cmd run demo --prefix backend
```

For a **fresh source checkout or extracted ZIP**, enter the extracted project directory first. Use Node.js 22.21 or a compatible recent Node 22 release. Run these commands instead.

```powershell
npm.cmd ci --prefix backend
npm.cmd ci --prefix frontend
npm.cmd run build --prefix frontend
npm.cmd run demo --prefix backend
```

Leave that terminal running. After source changes, stop the demo with Ctrl+C, repeat the frontend build and start it again. For separate Vite and Express development terminals see [README](README.md#local-evaluation). They use a different database.

## 2. Sign in

Open `backend/private/demo-logins.txt` in VS Code, privately. Each line contains a role, login email and random password. This file is generated locally and excluded from Git and the ZIP. Keep it out of the video. The launcher uses `backend/private/challenge.db` with its own photos directory. It preserves sessions and counts across launches, and logs a simulated recount at startup. Restarting invalidates browser logins when using the default temporary signing secret. The regular development database is untouched.

| Role | Email | Destination |
| --- | --- | --- |
| Driver | `driver@parknear.test` | [Home](http://127.0.0.1:5050/) |
| Attendant | `attendant@parknear.in` | [Attendant dashboard](http://127.0.0.1:5050/attendant/dashboard) |
| Admin | `admin@parknear.test` | [Admin dashboard](http://127.0.0.1:5050/admin/dashboard) |

Use the [shared login](http://127.0.0.1:5050/login) in three different browser profiles. For example, use a regular Chrome window, a Chrome Incognito window and Edge. Ordinary tabs within one profile share cookies. Use test information only.

1. As driver, start the search timer, open Map and choose Sitabuldi Market Lane. Keep the photo popup visible.
2. As attendant, set the count to 11 using a reason such as “Simulated gate count”. Wait for the driver to show 11. Record a fictional car such as `MH 31 AB 1234`. Within about 12 seconds the driver should show 10 free and an orange price label. Exit the car to return to 11 and green. Active vehicles can constrain corrections.
3. Simulate arrival in driver details and submit a report. As admin, review the report, inspect the site, then open Analytics. The sample sites cannot receive official approval.
4. Run `node scripts/check-site.mjs` from a second terminal at the project root to check the local build. This check expects the original six sites active with distinct photos. If you want to test editing or rejection, create a seventh sample.

If the count ages past 30 minutes the label turns grey. A staff update refreshes the relevant site. An explicitly simulated recount runs on the next demo launch. The login file is for this local launcher only. The README's `seed` command is for the regular backend environment.

### Set up the QR dashboard

1. Sign in as admin and select **QR dashboard** (`/admin/gates/board`). It has entry and exit codes for six locations across Sitabuldi, Dharampeth and Sadar. Select an area to see its two locations. An attendant's dashboard (`/attendant/gates/board`) shows only assigned locations. Active eligible sites added later also appear.
2. At each site, choose **Open screen** for Entry, then separately for Exit. For a dedicated display, use **Copy screen link** and open that private link in a separate browser profile on the display. The display needs network access to the same ParkNear service. A localhost link works on the host computer only. Do not sign in as staff on a public screen.
3. Check the site name and direction on each display, then use the full-screen icon. Keep the staff session active. Signing out, session expiry or restarting the server disables the links. Reopen the dashboard and copy new links when necessary. Close unused pages to stop polling.
4. Drivers can scan the QR with a phone camera on the hosted HTTPS version, or choose **Scan gate QR** in ParkNear. Sign in as a driver when prompted and confirm the displayed location. Enter a fictional plate for entry. Use the same account and the matching exit screen when leaving. No hardware or payment is connected.

The code on each screen changes after use or two minutes. The screen link stays the same during that staff session. A full location still allows exits. Manual code generation replaces only the selected location and direction. Never share a staff display link as a driver QR.

### Try a manual gate code

1. In a regular window, sign in as attendant. Choose [Gate QR](http://127.0.0.1:5050/attendant/gates) and select Sitabuldi Market Lane. An admin can also use [Gate QR](http://127.0.0.1:5050/admin/gates) for any eligible demo site.
2. In an Incognito window, sign in as driver. Choose [Scan gate QR](http://127.0.0.1:5050/scan) from Home or My parking.
3. On the staff screen, choose **Entry QR**, then **Save PNG**. On the driver screen, choose the saved QR image. You can also copy and paste the code or use the camera with a second display.
4. Confirm the location, enter a fictional plate such as `MH 31 QR 1234`, choose the vehicle type and press **Enter and open gate**. The barrier animates after the server records the visit. Leave a driver map open in another tab to see the count change within about 12 seconds. Skip the separate manual entry and arrival actions for this vehicle.
5. Choose **Exit QR** for the same site. Scan the new code as the same driver and press **Exit and open gate**. Check **My parking** for the elapsed time and estimate. The demo uses the rate at entry for each started hour, minimum one hour. No payment or physical gate is connected.

Each QR works once and expires after two minutes. Generate another if needed. Keep images private and discard them after use. A phone cannot reach this PC through its own loopback address. A phone camera demo needs an accessible secure origin. The local PNG method works on one laptop.

## 3. GitHub updates

The public repository is [Thrivanesh/ParkNear](https://github.com/Thrivanesh/ParkNear). The original workspace tracks `origin/main`. Review these changes in the project root before publishing the QR demo.

```powershell
git status
git remote -v
git add README.md START_HERE.md FINAL_TEST_REPORT.md SUBMISSION.md DEMO_SCRIPT.md scripts/check-site.mjs
git add backend/controllers/attendantController.js backend/controllers/parkingController.js backend/database/db.js backend/database/gates.sql backend/routes/gates.js backend/server.js backend/test/gates.test.js
git add frontend/package.json frontend/package-lock.json frontend/src/App.jsx frontend/src/Driver.jsx frontend/src/ui.jsx frontend/src/Gates.jsx frontend/src/ScanInput.jsx frontend/src/gates.css frontend/test/browser.mjs
git diff --cached --name-only
git diff --cached --check
```

Review the staged files. Keep private data, databases, local logins, archives and secrets out of Git. Once ready, publish the changes.

```powershell
git commit -m "Add single-use QR parking simulation and tested driver entry and exit"
git push origin main
```

## Temporary Render demo

The [ParkNear demo](https://parknear-demo.onrender.com) is already deployed. Open that link to use it. The setup steps below describe initial provisioning only. To retest the existing service, run `node scripts/check-site.mjs https://parknear-demo.onrender.com`.

1. Open [the ParkNear deployment review](https://render.com/deploy?repo=https://github.com/Thrivanesh/ParkNear) in the intended Render workspace. Use the root `render.yaml`. Check for **one Free web service** named `parknear-demo` in Singapore. Leave existing services alone. Stop if the preview includes a charge, extra services or a disk. Check [shared usage limits](https://render.com/docs/free) because a workspace with billing enabled can incur overage fees.
2. Set `DEMO_DRIVER_PASSWORD`, `DEMO_ATTENDANT_PASSWORD` and `DEMO_ADMIN_PASSWORD` to three distinct, randomly generated values of 16–72 ASCII characters. In the challenge workspace these are in the ignored file `backend/private/render-free.env`. Copy only the value after each equals sign into its matching field. Other users should generate their own. Keep passwords out of Git, chat, screenshots and logs. Render generates a separate session secret.
3. Approve the reviewed deployment once. Render builds both packages and starts `node backend/free-demo.js`. Leave `DATABASE_PATH` unset. No shell or manual seed is needed. Auto-deploys are disabled.
4. When Render reports the service is live, run the check below with the public HTTPS address. Sign in using the emails in section 2 and the hosted passwords. Check the QR, photo, map and role flows before adding the public URL to the submission.

```powershell
$site = Read-Host "Public ParkNear HTTPS origin"
node scripts/check-site.mjs $site
```

The [Free service](https://render.com/docs/free) sleeps after 15 minutes without incoming traffic. Open the site before presenting and allow time for startup. Every restart restores the sample data and the three configured accounts. Other accounts, visits, photos and edits are temporary. Keep the local launcher available as a backup.

## 4. Deployment checklist for the existing paid service

These are deferred instructions. Confirm the repository, service name, service owner, disk mount path and backup first. **Do not import a new Blueprint, change the plan, add storage or overwrite an unrelated service.** The [configuration example](docs/render.yaml.example) is reference material only.

Use the existing Node web service for both the built React client and Express. This keeps the browser and API on the same HTTPS origin. Verify that the service already has a [persistent disk](https://render.com/docs/disks) and a single instance. If it lacks persistent storage or cannot run native Node modules, pause deployment. Review the provider’s [current charges](https://render.com/pricing) with the owner if the existing plan is unsuitable.

1. Back up any existing application database and uploads. In the designated service settings verify the Git source and branch. The commands below use the repository root as the working directory. Configure the existing service to use Node 22.x. Keep the existing service and disk.
2. Set build command `npm ci --prefix backend --omit=dev && npm ci --prefix frontend --include=dev && npm run build --prefix frontend`. Set start command `npm start --prefix backend`. Set the health check to `/api/health`.
3. In the service environment set `NODE_ENV=production`, `PARKNEAR_MODE=demo`, `VITE_API_URL=/api`, `STALE_MINUTES=30`. Use the provider's assigned `PORT`. Set `TRUST_PROXY=1` only behind one trusted forwarding hop. Generate a high-entropy `SESSION_SECRET` privately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"` and save it only in the service secret store. Keep it stable across restarts.
4. Set `DATABASE_PATH` to a dedicated absolute filename **under the confirmed existing mount**. If and only if the mount is `/var/data`, an example is `/var/data/parknear-demo.db`. The SQLite WAL and `parknear-demo.db.uploads` directory must be on the same disk. Never use the application checkout for production data.
5. For a [Render web service](https://render.com/docs/web-services) use its managed HTTPS endpoint. Omit `APP_ORIGIN` for its [default hostname](https://render.com/docs/environment-variables). For a custom hostname set `APP_ORIGIN` to the precise HTTPS origin without a trailing slash. Express handles React Router deep links. Vite and API paths stay relative.
6. Only after confirmation, deploy the approved commit to the existing service. Verify the service shell sees the expected mount and database path. For a fresh evaluation database only, use a **private shell** at the repository root and run `npm run seed --prefix backend`. Capture the demo passwords privately. Running seed again rotates all fixture passwords. Never add it to build or restart commands.
7. Run the read-only check below from a local terminal. Then open the HTTPS website in a browser. Check every role, deep links, photos, map tiles, uploads and entry/exit refresh. With operator permission restart the service and verify a test record and its uploaded photo persist. A passing automated check alone does not verify deployment.

```powershell
$site = Read-Host "Confirmed ParkNear HTTPS origin"
node scripts/check-site.mjs $site
```

## 5. Submit

Record the [English demo](DEMO_SCRIPT.md). Paste only confirmed, accessible repository, video and website links into [SUBMISSION.md](SUBMISSION.md). Open the links in a signed-out browser to verify judge access. Share evaluation accounts privately. Local software tests used simulated parking data. No field impact has been measured.
