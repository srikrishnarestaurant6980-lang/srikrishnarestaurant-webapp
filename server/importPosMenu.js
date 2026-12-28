import 'dotenv/config';
import { existsSync } from 'node:fs';
import mongoose from 'mongoose';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Food } from './models.js';
import { FALLBACK_POS_MENU } from './fallbackPosMenu.js';

const { MONGO_URI } = process.env;
if (!MONGO_URI) throw new Error('Set MONGO_URI in server/.env');
const LEGACY_NAMES = { 'Plain Omelette': ['Omelette'] };
const definedFields = (food) => Object.fromEntries(Object.entries(food).filter(([, value]) => value !== undefined));

const serverDir = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(serverDir, '..', 'client', 'public');
const missingImages = FALLBACK_POS_MENU.filter((food) => (
  food.image && !existsSync(resolve(publicDir, decodeURIComponent(food.image.slice('/'.length))))
));
if (missingImages.length) {
  throw new Error(`Missing menu images: ${missingImages.map((food) => food.image).join(', ')}`);
}

await mongoose.connect(MONGO_URI);
try {
  for (const food of FALLBACK_POS_MENU.filter(({ name }) => LEGACY_NAMES[name])) {
    const names = [food.name, ...LEGACY_NAMES[food.name]];
    const matches = await Food.find({ name: { $in: names } }).sort('createdAt').lean();
    if (!matches.length) continue;
    const primary = matches.find(({ name }) => name === food.name) || matches[0];
    await Food.updateOne({ _id: primary._id }, { $set: definedFields(food) });
    const duplicateIds = matches.filter(({ _id }) => String(_id) !== String(primary._id)).map(({ _id }) => _id);
    if (duplicateIds.length) await Food.deleteMany({ _id: { $in: duplicateIds } });
  }
  const result = await Food.bulkWrite(FALLBACK_POS_MENU.map((food) => ({
    updateOne: {
      filter: { name: food.name },
      update: {
        $set: definedFields(food),
        $setOnInsert: { available: true }
      },
      upsert: true
    }
  })));
  const unassigned = await Food.updateMany(
    { master: { $in: [null, ''] } },
    { $set: { master: 'juice_master' } }
  );
  console.log(`Menu import complete: ${result.upsertedCount} added, ${result.modifiedCount} updated, ${unassigned.modifiedCount} unassigned foods assigned to Juice Master.`);
} finally {
  await mongoose.disconnect();
}
