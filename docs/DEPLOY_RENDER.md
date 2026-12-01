# Hosted preview: Render + MongoDB Atlas

This puts the app on a public HTTPS address so it can be tried from any device. One Render web service runs the API and serves the React app. The database is MongoDB Atlas. Every account here belongs to the business, which keeps full ownership.

## 1. MongoDB Atlas (database)

1. Sign up at https://www.mongodb.com/cloud/atlas/register.
2. Create a free **M0** cluster. Pick the region closest to Render's (for example, Frankfurt). M0 is a replica set, so transactions work.
3. Go to **Database Access** and add a database user with a strong password, with the role "Read and write to any database".
4. Go to **Network Access** and add `0.0.0.0/0`. Render's free plan has no fixed outbound IP. Tighten this later on a paid plan.
5. Go to **Connect → Drivers** and copy the connection string. Insert the password, and add a database name before the `?`:
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/printshop?retryWrites=true&w=majority`

## 2. Render (app hosting)

1. Sign up at https://render.com with the GitHub account that owns this repository.
2. Go to **New → Blueprint** and pick this repository. Render reads `render.yaml`.
3. When asked for `MONGODB_URI`, paste the Atlas string from step 1.5. `JWT_SECRET` is generated automatically.
4. Click **Apply**. The first build takes about 5 minutes. When it's live, open the `https://the-print-shop-xxxx.onrender.com` address.

On first start, the database is empty. `DEMO_SEED_IF_EMPTY=true` makes the server load the demo staff and sample jobs, and the sign-in page shows one-click demo logins.

## Preview limitations (free plan)

- The service sleeps after 15 minutes without visits. The next visit takes about a minute to wake it.
- Uploaded files are stored on the service's temporary disk and are lost on every redeploy or restart. The database records stay. For real use, either connect Google Drive (`STORAGE_DRIVER=gdrive`, see `docs/GOOGLE_DRIVE.md`) or move to a paid plan and attach a persistent disk.
- To reset the demo, drop the Atlas database. The next start seeds it again.

## Going live for real staff

1. Remove `DEMO_SEED_IF_EMPTY` and `VITE_SHOW_DEMO_LOGINS` from the service's environment.
2. Point `MONGODB_URI` at a fresh database.
3. Create the owner account with `npm run create-owner` (see the README), and the remaining staff from **Staff Management**.
4. Use a paid plan, a custom domain, and Google Drive storage.
