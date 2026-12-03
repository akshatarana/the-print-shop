# Environment variables

All configuration comes from environment variables. Nothing secret is ever committed or sent to the browser. Locally they live in `server/.env` (copy `server/.env.example`). On Render they are set under the service's **Environment** tab.

## Server

| Variable | Required | Example / default | What it does |
|---|---|---|---|
| `NODE_ENV` | yes in production | `production` | Turns on production safety checks. The seed script refuses to run when this is `production`. |
| `PORT` | no | `4000` | Port the API listens on. Render sets this itself. |
| `CLIENT_ORIGIN` | yes | `https://the-print-shop.onrender.com` | The app's public address, used for CORS. Comma-separate several. |
| `MONGODB_URI` | yes | `mongodb+srv://USER:PASS@cluster.mongodb.net/printshop` | Database connection. Must be a replica set (Atlas always is) because jobs, payments and imports use transactions. **Secret.** |
| `JWT_SECRET` | yes | 64+ random characters | Signs session cookies. At least 32 characters in production or the server won't start. Changing it signs everyone out. **Secret.** |
| `JWT_EXPIRES_IN` | no | `12h` | How long a sign-in lasts. |
| `COOKIE_SECURE` | yes in production | `true` | Sends the session cookie over HTTPS only. Use `false` only for local development over http. |
| `STORAGE_DRIVER` | no | `local` | `local` (private folder on the server) or `gdrive` (the business's Google Drive). |
| `LOCAL_STORAGE_DIR` | no | `./storage` | Folder for uploads when `STORAGE_DRIVER=local`. On Render's free plan this disk is wiped on every deploy. |
| `MAX_UPLOAD_MB` | no | `25` | Largest file staff can upload (artwork, photos, evidence). |
| `GOOGLE_CLIENT_ID` | for Drive | | OAuth client from the business's Google Cloud project. See `GOOGLE_DRIVE.md`. **Secret.** |
| `GOOGLE_CLIENT_SECRET` | for Drive | | As above. **Secret.** |
| `GOOGLE_REFRESH_TOKEN` | for Drive | | Created once with `npm run google-auth`. **Secret.** |
| `GOOGLE_DRIVE_ROOT_FOLDER_ID` | no | | Use an existing Drive folder as "The Print Shop". If empty, the folder is created. |
| `JOB_NUMBER_PREFIX` | no | `PS` | Job numbers look like `PS-2026-0001`. Don't change it after go-live. |
| `DEMO_SEED_IF_EMPTY` | preview only | `true` | Loads demo staff, jobs and products into an empty database. **Remove for real use.** |

## Client (build time)

These are read when the React app is built, so a change needs a redeploy. They must never hold secrets: anything starting with `VITE_` ends up in the browser.

| Variable | Default | What it does |
|---|---|---|
| `VITE_API_URL` | `/api` | API address. Leave unset when the API serves the app (the normal setup). |
| `VITE_SHOW_DEMO_LOGINS` | unset | `true` shows one-click demo sign-ins on the login page. **Remove for real use.** |

## One-off scripts

| Variable | Used by | What it does |
|---|---|---|
| `OWNER_NAME`, `OWNER_EMAIL`, `OWNER_PASSWORD` | `npm run create-owner` | Creates the first owner account on an empty production database. |
| `BACKUP_DIR`, `RETENTION_DAYS` | `scripts/backup.sh` | Where manual backups go and how many days to keep them. |

## GitHub repository secrets

| Secret | Used by |
|---|---|
| `MONGODB_URI` | Nightly backup workflow |
| `BACKUP_PASSPHRASE` | Nightly backup workflow (encrypts each backup). Keep a copy in the owner's password manager. |

## Rotating a secret

- **Database password:** change it in Atlas (Database Access → Edit → Edit password), then update `MONGODB_URI` on Render and in the GitHub secret. Render redeploys automatically.
- **JWT_SECRET:** set a new random value on Render. Everyone has to sign in again.
- **Google refresh token:** revoke access at https://myaccount.google.com/permissions, run `npm run google-auth` again and update the variable.
