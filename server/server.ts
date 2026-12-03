import { env } from './src/config/env';
import { connectDB } from './src/config/db';
import { createApp } from './src/app';
import { syncDefaultRoles } from './src/services/roleService';
import { runMigrations } from './src/migrations';
import { startScheduler } from './src/services/scheduler';
import { logger } from './src/utils/logger';
import { User } from './src/models';
import { seedDemoData } from './src/scripts/lib/demoSeed';
import { seedDemoProducts } from './src/scripts/lib/demoProducts';

async function main() {
  await connectDB();
  await runMigrations();
  await syncDefaultRoles();
  // Hosted demo/preview only: load demo staff + sample jobs when the database has no users yet.
  // Never set DEMO_SEED_IF_EMPTY on the real business deployment.
  if (process.env.DEMO_SEED_IF_EMPTY === 'true' && (await User.estimatedDocumentCount()) === 0) {
    logger.info('Empty database and DEMO_SEED_IF_EMPTY=true: loading demo data');
    await seedDemoData((m) => logger.info(m));
  } else if (process.env.DEMO_SEED_IF_EMPTY === 'true') {
    // Preview databases seeded before the catalogue existed get the demo products too.
    await seedDemoProducts((m) => logger.info(m));
  }
  const app = createApp();
  app.listen(env.port, () => logger.info(`The Print Shop API listening on :${env.port}`, { storage: env.storageDriver }));
  startScheduler();
}

main().catch((e) => {
  logger.error('Failed to start', { err: e?.stack ?? String(e) });
  process.exit(1);
});
