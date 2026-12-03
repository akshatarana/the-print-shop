# Google Drive storage

The app stores files on a private server disk by default. To store them in the business's own Google Drive:

1. Sign in to https://console.cloud.google.com with the **business** Google account and create a project, for example "Print Shop App".
2. Go to **APIs & Services → Library** and enable the **Google Drive API**.
3. Go to **OAuth consent screen**. Choose External (or Internal on Workspace), fill in the app name, and add your account as a test user. Then publish the app so its tokens don't expire after 7 days.
4. Go to **Credentials → Create credentials → OAuth client ID**. Choose type **Desktop app**, and note the client ID and secret.
5. On any computer with the code, run:
   ```bash
   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google-auth --prefix server
   ```
   Open the printed URL, approve as the business account, and copy the `GOOGLE_REFRESH_TOKEN` it prints.
6. In the server environment (for example, Render → Environment), set `STORAGE_DRIVER=gdrive` plus `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and `GOOGLE_REFRESH_TOKEN`, then redeploy.

The app creates `The Print Shop/Jobs/PS-2026-0001/{Artwork, References, Design Approvals, Production, Quality Check, Delivery, …}` in that Drive. It uses the narrow `drive.file` scope, so it can only see folders and files it created itself. Files are never shared publicly. Staff download them through the app, which checks permissions on every request.

**Notes**
- The credentials stay on the server only. They are never sent to the browser.
- If the Drive credentials are missing, the server falls back to local storage and logs a warning. **Settings → Storage** shows which driver is active.
- Files uploaded before the switch stay on local storage and keep working. Each file record remembers its provider.
