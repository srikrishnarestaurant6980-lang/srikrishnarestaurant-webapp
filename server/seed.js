import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { Admin, Food } from './models.js';
import { FALLBACK_POS_MENU } from './fallbackPosMenu.js';
const {
  MONGO_URI,
  ADMIN_USER,
  ADMIN_PASSWORD,
  RICE_MASTER_USER,
  RICE_MASTER_PASSWORD,
  JUICE_MASTER_USER,
  JUICE_MASTER_PASSWORD
} = process.env;
if (!ADMIN_USER || !ADMIN_PASSWORD) throw new Error('Set ADMIN_USER and ADMIN_PASSWORD');
const accounts = [
  { user: ADMIN_USER, password: ADMIN_PASSWORD, role: 'super_admin' },
  { user: RICE_MASTER_USER, password: RICE_MASTER_PASSWORD, role: 'rice_master' },
  { user: JUICE_MASTER_USER, password: JUICE_MASTER_PASSWORD, role: 'juice_master' }
];
for (const account of accounts.slice(1)) {
  if (Boolean(account.user) !== Boolean(account.password)) {
    throw new Error(`Set both username and password for ${account.role}`);
  }
}
const configuredUsers = accounts.filter(({ user }) => user).map(({ user }) => user.trim().toLowerCase());
if (new Set(configuredUsers).size !== configuredUsers.length) throw new Error('Each admin role must use a different username');
await mongoose.connect(MONGO_URI);
for (const account of accounts.filter(({ user }) => user)) {
  await Admin.updateOne(
    { user: account.user },
    { hash: await bcrypt.hash(account.password, 12), role: account.role },
    { upsert: true }
  );
}
if (!(await Food.countDocuments())) await Food.insertMany(FALLBACK_POS_MENU);
await mongoose.disconnect();
console.log('Seeded');
