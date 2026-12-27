import 'dotenv/config';
import http from 'http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { Server } from 'socket.io';
import * as c from './controllers.js';
import { LegacyRedemption, Redemption } from './models.js';
import { indiaDayKey, indiaDayStart } from './indiaDay.js';
const { MONGO_URI, JWT_SECRET, CLIENT_ORIGIN, PORT = 5000 } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error('Set MONGO_URI and JWT_SECRET in .env');
const clientDist = resolve(dirname(fileURLToPath(import.meta.url)), '../client/dist');
const app = express(), server = http.createServer(app);
const io = new Server(server, { cors: { origin: CLIENT_ORIGIN } });
const verify = (t) => jwt.verify(t, JWT_SECRET).role === 'admin';
io.use((s, next) => { try { verify(s.handshake.auth.token); next(); } catch { next(new Error('unauthorized')); } });
io.on('connection', (s) => s.join('admins'));
app.set('io', io);
app.use(cors({ origin: CLIENT_ORIGIN }), express.json({ limit: '50kb' }));
const h = (fn) => (req, res, next) => fn(req, res).catch(next);
const limit = (max) => rateLimit({ windowMs: 15 * 60 * 1000, max });
const loginLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  handler: (_, res) => res.status(429).json({ message: 'Too many login attempts. Please try again later.' })
});
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_, file, next) => next(null, /^image\/(jpeg|png|webp|gif|avif)$/.test(file.mimetype))
});
const auth = (req, res, next) => { try { if (verify(req.headers.authorization?.slice(7))) return next(); } catch {} res.status(401).json({ message: 'Please log in again' }); };
app.get('/api/menu', h(c.menu));
app.get('/api/offers', h(c.offers));
app.get('/api/settings', h(c.settings));
app.post('/api/orders', limit(20), h(c.createOrder));
app.get('/api/orders/:orderId/bill', h(c.bill));
app.post('/api/admin/login', loginLimit, h(c.login));
const a = express.Router();
a.get('/orders', h(c.orders)); a.patch('/orders/:id', h(c.editOrder)); a.delete('/orders/:id', h(c.removeOrder));
a.post('/foods', h(c.addFood)); a.patch('/foods/:id', h(c.editFood)); a.delete('/foods/:id', h(c.removeFood));
a.post('/offers', h(c.addOffer)); a.patch('/offers/:id', h(c.editOffer)); a.delete('/offers/:id', h(c.removeOffer));
a.patch('/settings', h(c.updateSettings));
a.post('/images', imageUpload.single('image'), h(c.uploadImage));
app.use('/api/admin', auth, a);
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (_, res) => res.sendFile('index.html', { root: clientDist }));
app.use((e, _, res, __) => {
  const status = e.status || (e instanceof multer.MulterError ? (e.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : (['ValidationError','CastError'].includes(e.name) ? 400 : 500));
  if (status === 500) console.error(e);
  res.status(status).json({ message: status === 500 ? 'Server error' : e.message });
});
await mongoose.connect(MONGO_URI);
await Redemption.init();
const today = indiaDayKey();
const dayStart = indiaDayStart(today);
const tomorrow = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
for await (const oldRedemption of LegacyRedemption.find({ createdAt: { $gte: dayStart, $lt: tomorrow } }).sort('createdAt').lean().cursor()) {
  if (!oldRedemption.phone || !oldRedemption.createdAt) continue;
  try {
    await Redemption.updateOne(
      { phone: oldRedemption.phone, dayKey: today },
      { $setOnInsert: { offer: oldRedemption.offer, orderId: oldRedemption.orderId } },
      { upsert: true }
    );
  } catch (error) { if (error.code !== 11000) throw error; }
}
server.listen(PORT, () => console.log(`Running on ${PORT}`));
