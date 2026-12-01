/**
 * Creates the first Owner/Admin account on a new, empty production database.
 *   OWNER_NAME="..." OWNER_EMAIL="..." OWNER_PASSWORD="..." npm run create-owner        (dev, tsx)
 *   OWNER_NAME="..." OWNER_EMAIL="..." OWNER_PASSWORD="..." node dist/src/scripts/createOwner.js   (built)
 * Refuses to run if any user already exists. Further staff are added from Staff Management.
 */
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDB } from '../config/db';
import { syncDefaultRoles } from '../services/roleService';
import { User } from '../models';

async function main() {
  const name = process.env.OWNER_NAME?.trim();
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const password = process.env.OWNER_PASSWORD ?? '';
  if (!name || !email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('Set OWNER_NAME and a valid OWNER_EMAIL');
  if (password.length < 10) throw new Error('OWNER_PASSWORD must be at least 10 characters');
  await connectDB();
  await syncDefaultRoles();
  if ((await User.estimatedDocumentCount()) > 0) throw new Error('Users already exist. Add staff from Staff Management instead.');
  await User.create({ name, email, role: 'owner', title: 'Owner / Admin', active: true, passwordHash: await bcrypt.hash(password, 12) });
  console.log(`Owner account created for ${email}. Sign in and add your staff from Staff Management.`);
  await mongoose.disconnect();
}

main().catch(async (e) => {
  console.error(e.message ?? e);
  await mongoose.disconnect();
  process.exit(1);
});
