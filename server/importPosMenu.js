import 'dotenv/config';
import { existsSync } from 'node:fs';
import mongoose from 'mongoose';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Food } from './models.js';
import { FALLBACK_POS_MENU } from './fallbackPosMenu.js';

const { MONGO_URI } = process.env;
if (!MONGO_URI) throw new Error('Set MONGO_URI in server/.env');

const serverDir = dirname(fileURLToPath(import.meta.url));
const publicDir = resolve(serverDir, '..', 'client', 'public');
const missingImages = FALLBACK_POS_MENU.filter((food) => (
  !existsSync(resolve(publicDir, decodeURIComponent(food.image.slice('/'.length))))
));
if (missingImages.length) {
  throw new Error(`Missing menu images: ${missingImages.map((food) => food.image).join(', ')}`);
}

await mongoose.connect(MONGO_URI);
try {
  const result = await Food.bulkWrite(FALLBACK_POS_MENU.map((food) => ({
    updateOne: {
      filter: { name: food.name },
      update: {
        $set: food,
        $setOnInsert: { available: true }
      },
      upsert: true
    }
  })));
  console.log(`Menu import complete: ${result.upsertedCount} added, ${result.modifiedCount} updated.`);
} finally {
  await mongoose.disconnect();
}
