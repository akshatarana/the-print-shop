import mongoose from 'mongoose';
import { connectDB } from '../src/config/db';
import { createApp } from '../src/app';
import { seedBaseData } from '../src/scripts/lib/baseData';
import { loginAll } from '../src/scripts/lib/lifecycle';

export async function freshEnv() {
  if (mongoose.connection.readyState !== 1) await connectDB();
  if (!/_test/.test(mongoose.connection.name)) throw new Error('Refusing to run tests against a non-test database');
  await mongoose.connection.dropDatabase();
  for (const m of Object.values(mongoose.models)) await m.syncIndexes();
  const base = await seedBaseData();
  const app = createApp({ logRequests: false });
  const { s, ids } = await loginAll(app);
  return { app, s, ids, customers: base.customers };
}
