/**
 * npm run migrate            apply pending migrations
 * npm run migrate -- --status list migrations and when each was applied
 * The server also applies pending migrations on startup, so this is mainly for checking.
 */
import { connectDB, disconnectDB } from '../config/db';
import { migrationStatus, runMigrations } from '../migrations';

async function main() {
  await connectDB();
  if (process.argv.includes('--status')) {
    for (const m of await migrationStatus()) console.log(`${m.appliedAt ? '✓' : '○'} ${m.id}  ${m.description}${m.appliedAt ? `  (${m.appliedAt.toISOString()})` : '  (pending)'}`);
  } else {
    const applied = await runMigrations(undefined, (m) => console.log(m));
    if (!applied.length) console.log('Database is up to date.');
  }
  await disconnectDB();
}
main().catch(async (e) => {
  console.error(e);
  await disconnectDB();
  process.exit(1);
});
