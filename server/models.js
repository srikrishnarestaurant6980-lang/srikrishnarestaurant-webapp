import mongoose from 'mongoose';
const { Schema, model } = mongoose;
const t = { timestamps: true };
const req = (type) => ({ type, required: true });
export const Admin = model('Admin', new Schema({
  user: { ...req(String), unique: true },
  hash: req(String),
  role: { type: String, enum: ['super_admin', 'rice_master', 'juice_master'], default: 'super_admin' }
}, t));
export const SiteSettings = model('SiteSettings', new Schema({
  key: { ...req(String), unique: true },
  logo: { type: String, default: '' },
  headerPhone: { type: String, default: '6374462276' },
  footerPhone: { type: String, default: '9843336980' },
  footerEmail: { type: String, default: 'srikrishnarestaurant6980@gmail.com' },
  footerAddress: { type: String, default: '' },
  sliderImages: { type: [String], default: [] },
  mobileSliderImages: { type: [String], default: [] }
}, t));
export const Food = model('Food', new Schema({
  name: req(String),
  description: String,
  price: { ...req(Number), min: 1 },
  category: req(String),
  image: String,
  master: { type: String, enum: ['rice_master', 'juice_master'] },
  available: { type: Boolean, default: true }
}, t));
export const Offer = model('Offer', new Schema({ name: req(String), freeFood: { ...req(Schema.Types.ObjectId), ref: 'Food' },
  requiredOrders: { ...req(Number), min: 1 }, minAmount: { ...req(Number), min: 0 }, validUntil: req(Date) }, t));
const item = { _id: false, name: String, price: Number, qty: Number, free: Boolean, offerName: String, master: String };
export const Order = model('Order', new Schema({ orderId: { ...req(String), unique: true }, customer: req(String),
  phone: { ...req(String), index: true }, address: String, table: String, dayKey: String, dailyNumber: Number, items: [item], total: Number,
  status: { type: String, default: 'Completed', enum: ['New','Pending','Preparing','Ready','Served','Completed','Cancelled'] } }, t));
export const DailyOrderCounter = model('DailyOrderCounter', new Schema({
  _id: { type: String },
  sequence: { type: Number, min: 0 }
}, { versionKey: false }));
const legacyRedemption = new Schema({ offer: Schema.Types.ObjectId, phone: String, orderId: String }, t);
legacyRedemption.index({ offer: 1, phone: 1 }, { unique: true });
export const LegacyRedemption = model('OfferRedemption', legacyRedemption);
const dailyRedemption = new Schema({
  offer: { ...req(Schema.Types.ObjectId), ref: 'Offer' },
  phone: req(String),
  dayKey: req(String),
  orderId: req(String)
}, t);
dailyRedemption.index({ phone: 1, dayKey: 1 }, { unique: true });
export const Redemption = model('OfferDailyRedemption', dailyRedemption);
