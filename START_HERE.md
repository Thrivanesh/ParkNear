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

## 3. Prepare GitHub after repository confirmation

**Publication is on hold.** No repository, hosted service or disk path is confirmed. Keep the commands below for the approved GitHub target. Confirm that the target is empty before the initial push. If it already has history, integrate that history first and avoid force pushes.

```powershell
if (-not (Test-Path .git)) { git init -b main }
if (-not (git config user.name)) { git config --local user.name (Read-Host "Git author name") }
if (-not (git config user.email)) { git config --local user.email (Read-Host "Git author email or GitHub no-reply address") }
git add .gitignore README.md START_HERE.md FINAL_TEST_REPORT.md TASKS.md TESTING.md SUBMISSION.md DEMO_SCRIPT.md backend frontend docs scripts
git diff --cached --name-only
git diff --cached --check
```

Review the list. Exclude private data, databases, local login files, archives and secrets. Only example environment files should be present. Once authorized, use the following commands for the first upload from this repository, which currently has no remote.

```powershell
git commit -m "Prepare ParkNear challenge release"
git branch -M main
git remote add origin (Read-Host "Confirmed GitHub repository HTTPS URL")
git remote -v
git push -u origin main
```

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
