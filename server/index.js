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
import { DailyOrderCounter, Food, LegacyRedemption, Order, Redemption } from './models.js';
import { addIndiaDays, indiaDayKey, indiaDayStart, isIndiaDayKey } from './indiaDay.js';
const { MONGO_URI, JWT_SECRET, CLIENT_ORIGIN, PORT = 5000 } = process.env;
if (!MONGO_URI || !JWT_SECRET) throw new Error('Set MONGO_URI and JWT_SECRET in .env');
const ADMIN_ROLES = ['super_admin', 'rice_master', 'juice_master'];
const clientDist = resolve(dirname(fileURLToPath(import.meta.url)), '../client/dist');
const app = express(), server = http.createServer(app);
app.set('trust proxy', 1);
const io = new Server(server, { cors: { origin: CLIENT_ORIGIN } });
const verify = (token) => {
  const claims = jwt.verify(token, JWT_SECRET);
  const role = claims.role === 'admin' ? 'super_admin' : claims.role;
  if (!ADMIN_ROLES.includes(role)) throw new Error('Invalid admin role');
  return { ...claims, role };
};
io.use((socket, next) => {
  try {
    socket.data.adminRole = verify(socket.handshake.auth.token).role;
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});
io.on('connection', (socket) => socket.join(socket.data.adminRole));
app.set('io', io);
app.use(cors({ origin: CLIENT_ORIGIN }), express.json({ limit: '50kb' }));
const h = (fn) => (req, res, next) => fn(req, res).catch(next);
const limit = (max) => rateLimit({ windowMs: 15 * 60 * 1000, max });
const auth = (req, res, next) => {
  try {
    req.admin = verify(req.headers.authorization?.slice(7));
    next();
  } catch {
    res.status(401).json({ message: 'Please log in again' });
  }
};
const allowRoles = (...roles) => (req, res, next) => {
  if (roles.includes(req.admin.role)) return next();
  res.status(403).json({ message: 'You do not have permission to access this resource' });
};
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
app.get('/api/menu', h(c.menu));
app.get('/api/offers', h(c.offers));
app.get('/api/settings', h(c.settings));
app.post('/api/orders', limit(20), h(c.createOrder));
app.get('/api/orders/:orderId/bill', auth, allowRoles('super_admin'), h(c.bill));
app.post('/api/admin/login', loginLimit, h(c.login));
const a = express.Router();
a.get('/summary', allowRoles('super_admin'), h(c.orderReports));
a.get('/reports', allowRoles('super_admin'), h(c.orderReports));
a.get('/orders', allowRoles('super_admin', 'rice_master', 'juice_master'), h(c.orders));
a.delete('/orders', allowRoles('super_admin'), h(c.removeOrdersInRange));
a.patch('/orders/:id', allowRoles('super_admin'), h(c.editOrder));
a.delete('/orders/:id', allowRoles('super_admin'), h(c.removeOrder));
a.get('/foods', allowRoles('super_admin'), h(c.adminFoods));
a.post('/foods', allowRoles('super_admin'), h(c.addFood));
a.patch('/foods/:id', allowRoles('super_admin'), h(c.editFood));
a.delete('/foods/:id', allowRoles('super_admin'), h(c.removeFood));
a.get('/offers', allowRoles('super_admin'), h(c.adminOffers));
a.post('/offers', allowRoles('super_admin'), h(c.addOffer));
a.patch('/offers/:id', allowRoles('super_admin'), h(c.editOffer));
a.delete('/offers/:id', allowRoles('super_admin'), h(c.removeOffer));
a.patch('/settings', allowRoles('super_admin'), h(c.updateSettings));
a.post('/images', allowRoles('super_admin'), imageUpload.single('image'), h(c.uploadImage));
app.use('/api/admin', auth, a);
app.use(express.static(clientDist));
app.get(/^(?!\/api).*/, (_, res) => res.sendFile('index.html', { root: clientDist }));
app.use((e, _, res, __) => {
  const status = e.status || (e instanceof multer.MulterError ? (e.code === 'LIMIT_FILE_SIZE' ? 413 : 400) : (['ValidationError','CastError'].includes(e.name) ? 400 : 500));
  if (status === 500) console.error(e);
  res.status(status).json({ message: status === 500 ? 'Server error' : e.message });
});
await mongoose.connect(MONGO_URI);
const legacyFoods = await Food.updateMany(
  { master: { $in: [null, ''] } },
  { $set: { master: 'juice_master' } }
);
if (legacyFoods.modifiedCount) console.log(`Assigned ${legacyFoods.modifiedCount} unassigned foods to Juice Master.`);
const today = indiaDayKey();
const dayStart = indiaDayStart(today);
const tomorrow = indiaDayStart(addIndiaDays(today, 1));
const storedSequences = await Order.aggregate([
  { $match: { dayKey: { $type: 'string' }, dailyNumber: { $type: 'number' } } },
  { $group: { _id: '$dayKey', sequence: { $max: '$dailyNumber' } } }
]);
const sequenceByDay = new Map(storedSequences.map(({ _id, sequence }) => [_id, sequence]));
let orderNumberUpdates = [];
for await (const order of Order.find({ $or: [{ dayKey: { $exists: false } }, { dailyNumber: { $exists: false } }] })
  .sort({ createdAt: 1, _id: 1 }).select('_id createdAt dayKey dailyNumber').lean().cursor()) {
  const dayKey = isIndiaDayKey(order.dayKey) ? order.dayKey : indiaDayKey(order.createdAt);
  const dailyNumber = Number.isSafeInteger(order.dailyNumber) && order.dailyNumber > 0
    ? order.dailyNumber
    : (sequenceByDay.get(dayKey) || 0) + 1;
  sequenceByDay.set(dayKey, Math.max(sequenceByDay.get(dayKey) || 0, dailyNumber));
  orderNumberUpdates.push({ updateOne: { filter: { _id: order._id }, update: { $set: { dayKey, dailyNumber } } } });
  if (orderNumberUpdates.length >= 500) {
    await Order.bulkWrite(orderNumberUpdates, { ordered: false });
    orderNumberUpdates = [];
  }
}
if (orderNumberUpdates.length) await Order.bulkWrite(orderNumberUpdates, { ordered: false });
await DailyOrderCounter.updateOne({ _id: today }, { $max: { sequence: sequenceByDay.get(today) || 0 } }, { upsert: true });
await Redemption.init();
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
