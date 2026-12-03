/**
 * Development / demo seed. Refuses to run in production.
 *   npm run seed            -> wipes the database and loads demo users + sample data
 */
import mongoose from 'mongoose';
import { env } from '../config/env';
import { connectDB } from '../config/db';
import { DEMO_USERS, DEMO_PASSWORD } from './lib/baseData';
import { seedDemoData } from './lib/demoSeed';

async function main() {
  if (env.isProd && !process.argv.includes('--allow-production')) {
    throw new Error('Refusing to seed demo data in production. Create real staff accounts from Staff Management instead.');
  }
  await connectDB();
  console.log(`Seeding ${mongoose.connection.name} …`);
  await mongoose.connection.dropDatabase();
  for (const m of Object.values(mongoose.models)) await m.syncIndexes();

  await seedDemoData((m) => console.log('   ' + m));

  console.log('\nDemo accounts (password for all: ' + DEMO_PASSWORD + ')');
  for (const u of DEMO_USERS) console.log(`   ${u.title.padEnd(26)} ${u.email}`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await mongoose.disconnect();
  process.exit(1);
});
