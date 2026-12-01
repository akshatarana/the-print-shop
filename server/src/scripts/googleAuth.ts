/**
 * One-time helper to get a Google Drive refresh token for the business's own Google account.
 *   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google-auth
 * Opens a local listener on http://localhost:53682, prints a sign-in URL, and prints the
 * refresh token after consent. Put it in GOOGLE_REFRESH_TOKEN (server env only, never the client).
 */
import http from 'http';
import { OAuth2Client } from 'google-auth-library';

const PORT = 53682;
const REDIRECT = `http://localhost:${PORT}/oauth2callback`;
// drive.file: the app can only see files and folders it created itself (least privilege).
const SCOPES = ['https://www.googleapis.com/auth/drive.file'];

const clientId = process.env.GOOGLE_CLIENT_ID;
const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
if (!clientId || !clientSecret) {
  console.error('Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET first (see docs/GOOGLE_DRIVE.md).');
  process.exit(1);
}
const client = new OAuth2Client(clientId, clientSecret, REDIRECT);
const url = client.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: SCOPES });

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url ?? '/', REDIRECT);
  if (u.pathname !== '/oauth2callback') { res.writeHead(404).end(); return; }
  const code = u.searchParams.get('code');
  if (!code) { res.writeHead(400).end('Missing code'); return; }
  try {
    const { tokens } = await client.getToken(code);
    res.end('Done. You can close this tab and return to the terminal.');
    if (!tokens.refresh_token) console.error('\nNo refresh token returned. Remove the app at https://myaccount.google.com/permissions and run again.');
    else console.log(`\nGOOGLE_REFRESH_TOKEN=${tokens.refresh_token}\n\nStore this only in the server environment (e.g. Render env vars).`);
  } catch (e: any) {
    res.writeHead(500).end('Token exchange failed');
    console.error('Token exchange failed:', e.message);
  } finally {
    server.close();
  }
});
server.listen(PORT, () => console.log(`Open this URL, signed in as the business Google account:\n\n${url}\n`));
