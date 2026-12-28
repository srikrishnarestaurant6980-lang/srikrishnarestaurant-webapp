import bcrypt from 'bcryptjs';
import { v2 as cloudinary } from 'cloudinary';
import jwt from 'jsonwebtoken';
import PDFDocument from 'pdfkit';
import { Admin, DailyOrderCounter, Food, Offer, Order, Redemption, SiteSettings } from './models.js';
import { addIndiaDays, indiaDayKey, indiaDayRange, indiaDayStart, indiaReportPeriods, isIndiaDayKey, orderCode } from './indiaDay.js';
import { offerEligible, rankEligibleOffers } from './offerRules.js';
const fail = (msg, status = 400) => Object.assign(new Error(msg), { status });
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const defaultSettings = { logo: '', headerPhone: '6374462276', footerPhone: '9843336980', footerEmail: 'srikrishnarestaurant6980@gmail.com', footerAddress: '', sliderImages: [], mobileSliderImages: [] };
async function reserveDailyOrderNumber(dayKey) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const counter = await DailyOrderCounter.findOneAndUpdate(
        { _id: dayKey },
        { $inc: { sequence: 1 } },
        { new: true, upsert: true }
      );
      return counter.sequence;
    } catch (error) {
      if (error.code !== 11000 || attempt === 2) throw error;
    }
  }
  throw new Error('Could not reserve the next daily order number');
}

function attachDailyNumbers(orders) {
  const latestByDay = new Map();
  return [...orders]
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((order) => {
      const dayKey = order.dayKey || indiaDayKey(order.createdAt);
      const latest = latestByDay.get(dayKey) || 0;
      const dailyNumber = Number.isSafeInteger(order.dailyNumber) && order.dailyNumber > 0
        ? order.dailyNumber
        : latest + 1;
      latestByDay.set(dayKey, Math.max(latest, dailyNumber));
      return { ...order, dayKey, dailyNumber };
    })
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

function orderDateRange(req) {
  const { start, end } = req.query;
  if (start || end) {
    if (!start || !end) throw fail('Choose both start and end dates');
    return { ...indiaDayRange(String(start), String(end)), startDay: String(start), endDay: String(end) };
  }
  const today = indiaDayKey();
  const startDay = req.admin.role === 'super_admin' ? today : addIndiaDays(today, -29);
  return { ...indiaDayRange(startDay, today), startDay, endDay: today };
}

async function summarizeOrders(range) {
  const [summary] = await Order.aggregate([
    { $match: { createdAt: { $gte: range.start, $lt: range.end } } },
    { $group: {
      _id: null,
      orders: { $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, 1, 0] } },
      cancelled: { $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0] } },
      sales: { $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, { $ifNull: ['$total', 0] }, 0] } }
    } }
  ]);
  return {
    startDay: range.startDay,
    endDay: range.endDay,
    orders: summary?.orders || 0,
    cancelled: summary?.cancelled || 0,
    sales: summary?.sales || 0,
    averageOrder: summary?.orders ? summary.sales / summary.orders : 0
  };
}

export const menu = async (_, res) => res.json(await Food.find().select('-master').sort('category name').lean());
export const adminFoods = async (_, res) => res.json(await Food.find().sort('category name').lean());
export const offers = async (_, res) => {
  const active = await Offer.find({ validUntil: { $gte: new Date() } })
    .populate({ path: 'freeFood', select: 'name', match: { available: true } }).lean();
  res.json(active.filter((offer) => offer.freeFood));
};
export const adminOffers = async (_, res) => res.json(await Offer.find().sort('validUntil name')
  .populate('freeFood', 'name available master').lean());

function offerExpiry(value) {
  const day = text(value, 10);
  if (!isIndiaDayKey(day)) throw fail('Choose a valid offer end date');
  return new Date(indiaDayStart(addIndiaDays(day, 1)).getTime() - 1);
}

async function availableOfferFood(id) {
  const food = await Food.findById(text(id, 24));
  if (!food || !food.available) throw fail('Choose an available food for the offer');
  return food;
}
export async function settings(_, res) {
  const saved = await SiteSettings.findOne({ key: 'site' }).lean();
  const { logo, headerPhone, footerPhone, footerEmail, footerAddress, sliderImages, mobileSliderImages } = saved || {};
  res.json({
    logo: logo ?? defaultSettings.logo,
    headerPhone: headerPhone ?? defaultSettings.headerPhone,
    footerPhone: footerPhone ?? defaultSettings.footerPhone,
    footerEmail: footerEmail ?? defaultSettings.footerEmail,
    footerAddress: footerAddress ?? defaultSettings.footerAddress,
    sliderImages: sliderImages ?? defaultSettings.sliderImages,
    mobileSliderImages: mobileSliderImages ?? defaultSettings.mobileSliderImages
  });
}
export async function updateSettings(req, res) {
  const updates = {};
  for (const key of ['logo', 'headerPhone', 'footerPhone', 'footerEmail', 'footerAddress']) {
    if (req.body[key] !== undefined) updates[key] = text(req.body[key], key === 'logo' ? 2000 : 200);
  }
  if (updates.logo) {
    let url;
    try { url = new URL(updates.logo); } catch { throw fail('Logo must be a valid http(s) image URL'); }
    if (!['http:', 'https:'].includes(url.protocol)) throw fail('Logo must be a valid http(s) image URL');
  }
  for (const key of ['headerPhone', 'footerPhone']) {
    if (updates[key] && !/^[6-9]\d{9}$/.test(updates[key])) throw fail('Phone numbers must be 10 digits');
  }
  if (updates.footerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.footerEmail)) throw fail('Enter a valid footer email');
  for (const key of ['sliderImages', 'mobileSliderImages']) {
    if (req.body[key] === undefined) continue;
    if (!Array.isArray(req.body[key]) || req.body[key].length > 5) throw fail('Add up to 5 images for each slider size');
    updates[key] = req.body[key].map((value) => {
      const image = text(value, 2000);
      if (!image && key === 'mobileSliderImages') return '';
      let url;
      try { url = new URL(image); } catch { throw fail('Slider images must use valid http(s) URLs'); }
      if (!['http:', 'https:'].includes(url.protocol)) throw fail('Slider images must use valid http(s) URLs');
      return image;
    });
  }
  const saved = await SiteSettings.findOneAndUpdate(
    { key: 'site' },
    { $set: updates },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
  ).lean();
  const { logo, headerPhone, footerPhone, footerEmail, footerAddress, sliderImages, mobileSliderImages } = saved;
  res.json({ logo, headerPhone, footerPhone, footerEmail, footerAddress, sliderImages, mobileSliderImages });
}
export async function uploadImage(req, res) {
  if (!req.file) throw fail('Choose a valid image file');
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;
  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY) throw fail('Set CLOUDINARY_CLOUD_NAME and CLOUDINARY_API_KEY in server/.env', 503);
  if (!CLOUDINARY_API_SECRET) throw fail('Set CLOUDINARY_API_SECRET in server/.env', 503);
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true
  });
  let result;
  try {
    result = await new Promise((resolve, reject) => {
      cloudinary.uploader.upload_stream({ resource_type: 'image', folder: 'sri-krishna-restaurant' }, (error, uploaded) => {
        if (error) reject(error);
        else if (!uploaded?.secure_url) reject(new Error('Cloudinary did not return an image URL'));
        else resolve(uploaded);
      }).end(req.file.buffer);
    });
  } catch (error) {
    if (error?.message === 'api_secret mismatch') throw fail('Cloudinary rejected the API secret. Replace CLOUDINARY_API_SECRET in server/.env with the actual secret.', 502);
    if (error?.http_code) throw fail(`Cloudinary rejected the image upload (HTTP ${error.http_code}). Check the API credentials and image file.`, 502);
    throw error;
  }
  res.status(201).json({ url: result.secure_url });
}

export async function createOrder(req, res) {
  const customer = text(req.body.customer, 60), phone = text(req.body.phone, 10);
  if (!customer || !/^[6-9]\d{9}$/.test(phone)) throw fail('Enter your name and a 10-digit mobile number');
  const cart = Array.isArray(req.body.items) ? req.body.items.slice(0, 50) : [];
  const qty = new Map();
  for (const i of cart) {
    const n = Number(i?.qty);
    if (!Number.isInteger(n) || n < 1 || n > 50) throw fail('Invalid quantity');
    qty.set(text(i.id, 24), n);
  }
  const foods = await Food.find({ _id: { $in: [...qty.keys()] }, available: true });
  if (!qty.size || foods.length !== qty.size) throw fail('Some items are no longer available. Update your cart.');
  const items = foods.map((f) => ({ name: f.name, price: f.price, qty: qty.get(f.id), master: f.master }));
  const total = items.reduce((s, i) => s + i.price * i.qty, 0);
  const dayKey = indiaDayKey();
  const dailyNumber = await reserveDailyOrderNumber(dayKey);
  const orderId = orderCode(dayKey, dailyNumber);
  if (!(await Redemption.exists({ phone, dayKey }))) {
    const eligible = [];
    for (const o of await Offer.find({ validUntil: { $gte: new Date() } }).populate('freeFood')) {
      const done = await Order.countDocuments({ phone, status: { $ne: 'Cancelled' }, total: { $gte: o.minAmount } });
      if (offerEligible(o, { total, qualifyingBookings: done })) eligible.push(o);
    }
    const selected = rankEligibleOffers(eligible)[0];
    if (selected) {
      try {
        await Redemption.create({ offer: selected._id, phone, dayKey, orderId });
        items.push({ name: selected.freeFood.name, price: 0, qty: 1, free: true, offerName: selected.name, master: selected.freeFood.master });
      } catch (e) { if (e.code !== 11000) throw e; }
    }
  }
  let order;
  try {
    order = await Order.create({ orderId, dayKey, dailyNumber, customer, phone, items, total, table: text(req.body.table, 20), address: text(req.body.address), status: 'Completed' });
  } catch (e) {
    await Redemption.deleteMany({ orderId });
    throw e;
  }
  const io = req.app.get('io');
  for (const master of ['rice_master', 'juice_master']) {
    const assignedItems = order.items.filter((item) => item.master === master);
    if (!assignedItems.length) continue;
    io.to(master).emit('order', {
      _id: order.id,
      orderId: order.orderId,
      customer: order.customer,
      table: order.table,
      items: assignedItems.map(({ name, price, qty, free, offerName }) => ({ name, price, qty, free, offerName })),
      total: assignedItems.reduce((sum, item) => sum + item.price * item.qty, 0),
      status: order.status,
      createdAt: order.createdAt
    });
  }
  const response = order.toObject();
  response.items = response.items.map(({ master, ...item }) => item);
  io.to('super_admin').emit('admin-order', response);
  io.to('super_admin').emit('summary-change', { orders: 1, total: order.total });
  const whatsappTargets = new Map();
  const numbers = { rice_master: '918584923512', juice_master: '919707501799', restaurant: '919843336980' };
  for (const item of order.items) {
    const target = item.master || 'restaurant';
    const targetItems = whatsappTargets.get(target) || [];
    targetItems.push(item);
    whatsappTargets.set(target, targetItems);
  }
  const targets = [...whatsappTargets].map(([target, targetItems]) => {
    const itemsText = targetItems.map((item) => `${item.name} x ${item.qty}${item.free ? ' (FREE)' : ''}`).join('\n');
    const subtotal = targetItems.reduce((sum, item) => sum + item.price * item.qty, 0);
    const message = [
      'New order - Sri Krishna Restaurant',
      `Order ID: ${order.orderId}`,
      `Customer: ${order.customer}`,
      `Mobile: ${order.phone}`,
      order.table ? `Table: ${order.table}` : '',
      order.address ? `Address: ${order.address}` : '',
      'Items:',
      itemsText,
      `Total: Rs. ${subtotal}`
    ].filter(Boolean).join('\n');
    return { url: `https://wa.me/${numbers[target]}?text=${encodeURIComponent(message)}` };
  });
  res.status(201).json({ ...response, whatsappTargets: targets });
}

export async function bill(req, res) {
  const o = await Order.findOne({ orderId: text(req.params.orderId, 30) });
  if (!o) throw fail('Bill not found', 404);
  res.attachment(`${o.orderId}.pdf`);
  const d = new PDFDocument({ size: 'A4', margin: 48, bufferPages: true });
  d.pipe(res);
  const pageWidth = d.page.width;
  const contentWidth = pageWidth - 96;
  const left = 48;
  const right = left + contentWidth;
  const money = (value) => `Rs. ${Number(value || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
  const date = o.createdAt.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

  d.rect(0, 0, pageWidth, 150).fill('#A93212');
  d.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(21).text('SRI KRISHNA RESTAURANT', left, 34, { width: 310 });
  d.font('Helvetica').fontSize(10).fillColor('#FFE8DC').text('Authentic South Indian Cuisine', left, 64);
  d.font('Helvetica-Bold').fontSize(17).fillColor('#FFFFFF').text('ORDER BILL', right - 135, 38, { width: 135, align: 'right' });
  d.font('Helvetica').fontSize(9).fillColor('#FFE8DC').text('ORDER RECEIPT', right - 135, 63, { width: 135, align: 'right' });
  d.roundedRect(left, 101, contentWidth, 32, 6).fill('#FFFFFF');
  d.font('Helvetica-Bold').fontSize(10).fillColor('#72230D').text(`Order ${o.orderId}`, left + 12, 112, { width: 210 });
  d.font('Helvetica').fontSize(9).fillColor('#72230D').text(date, left + 220, 112, { width: contentWidth - 232, align: 'right' });

  let y = 174;
  d.font('Helvetica-Bold').fontSize(9).fillColor('#777777').text('BILLED TO', left, y);
  d.font('Helvetica-Bold').fontSize(13).fillColor('#20243A').text(o.customer, left, y + 15, { width: 250 });
  d.font('Helvetica').fontSize(10).fillColor('#4B5563').text(`Mobile  ${o.phone}`, left, y + 35, { width: 250 });
  if (o.table) d.text(`Table  ${o.table}`, left, y + 51, { width: 250 });
  let addressBlockHeight = 0;
  if (o.address) {
    const addressY = y + (o.table ? 67 : 51);
    const addressText = `Address  ${o.address}`;
    addressBlockHeight = d.heightOfString(addressText, { width: contentWidth });
    d.text(addressText, left, addressY, { width: contentWidth });
  }
  y += o.address ? Math.max(94, (o.table ? 67 : 51) + addressBlockHeight + 20) : (o.table ? 78 : 62);

  const columns = { name: 0, qty: 290, rate: 345, amount: contentWidth };
  const nameWidth = columns.qty - 12;
  const drawTableHeader = () => {
    d.roundedRect(left, y, contentWidth, 30, 5).fill('#F2F4F7');
    d.font('Helvetica-Bold').fontSize(9).fillColor('#50586B')
      .text('ITEM', left + 10, y + 10, { width: nameWidth })
      .text('QTY', left + columns.qty, y + 10, { width: 40, align: 'right' })
      .text('RATE', left + columns.rate, y + 10, { width: 65, align: 'right' })
      .text('AMOUNT', left + columns.rate + 75, y + 10, { width: contentWidth - columns.rate - 85, align: 'right' });
    y += 36;
  };
  drawTableHeader();
  for (const item of o.items) {
    d.font('Helvetica').fontSize(10);
    const itemHeight = d.heightOfString(item.name, { width: nameWidth });
    const note = item.free ? `Complimentary · ${item.offerName || 'Offer reward'}` : '';
    const noteHeight = note ? d.heightOfString(note, { width: nameWidth, font: 'Helvetica', fontSize: 8 }) + 3 : 0;
    const rowHeight = Math.max(30, itemHeight + noteHeight + 12);
    if (y + rowHeight > d.page.height - 90) {
      d.addPage({ size: 'A4', margin: 48 });
      y = 48;
      drawTableHeader();
    }
    d.font('Helvetica').fontSize(10).fillColor('#20243A').text(item.name, left + 10, y + 7, { width: nameWidth });
    if (note) d.font('Helvetica').fontSize(8).fillColor('#21804A').text(note, left + 10, y + 8 + itemHeight, { width: nameWidth });
    d.font('Helvetica').fontSize(10).fillColor('#4B5563')
      .text(String(item.qty), left + columns.qty, y + 8, { width: 40, align: 'right' })
      .text(money(item.price), left + columns.rate, y + 8, { width: 65, align: 'right' })
      .text(money(item.price * item.qty), left + columns.rate + 75, y + 8, { width: contentWidth - columns.rate - 85, align: 'right' });
    y += rowHeight;
    d.moveTo(left, y).lineTo(right, y).lineWidth(0.6).strokeColor('#E5E7EB').stroke();
  }
  y += 18;
  if (y + 100 > d.page.height - 48) { d.addPage({ size: 'A4', margin: 48 }); y = 54; }
  d.font('Helvetica').fontSize(10).fillColor('#6B7280').text('Payment method', left + 240, y, { width: 130 });
  d.font('Helvetica-Bold').fontSize(10).fillColor('#20243A').text('Cash at restaurant', left + 370, y, { width: contentWidth - 370, align: 'right' });
  d.roundedRect(left + 230, y + 19, contentWidth - 230, 55, 8).fill('#FFF3EB');
  d.font('Helvetica-Bold').fontSize(10).fillColor('#8E3217').text('TOTAL DUE', left + 245, y + 29, { width: 130 });
  d.font('Helvetica-Bold').fontSize(18).fillColor('#A93212').text(money(o.total), left + 365, y + 26, { width: contentWidth - 380, align: 'right' });
  d.font('Helvetica').fontSize(8).fillColor('#8A8F9C').text('Thank you for ordering with Sri Krishna Restaurant.', left, d.page.height - 48, { width: contentWidth, align: 'center' });
  d.end();
}

export async function login(req, res) {
  const a = await Admin.findOne({ user: text(req.body.user) });
  if (!a || !(await bcrypt.compare(String(req.body.password ?? ''), a.hash))) throw fail('Wrong username or password', 401);
  const role = a.role === 'admin' ? 'super_admin' : a.role;
  if (!['super_admin', 'rice_master', 'juice_master'].includes(role)) throw fail('This account has no valid dashboard role', 403);
  res.json({
    token: jwt.sign({ id: a.id, role }, process.env.JWT_SECRET, { expiresIn: '12h' }),
    role
  });
}
export const orders = async (req, res) => {
  const role = req.admin.role;
  const range = orderDateRange(req);
  const filter = { createdAt: { $gte: range.start, $lt: range.end } };
  const records = attachDailyNumbers(await Order.find(filter).sort({ createdAt: 1, _id: 1 }).lean());
  if (role === 'super_admin') {
    res.json(records.map((order) => ({
      ...order,
      items: order.items.map(({ master, ...item }) => item)
    })));
    return;
  }
  res.json(records.filter((order) => order.items.some((item) => item.master === role)).map((order) => {
    const items = order.items
      .filter((item) => item.master === role)
      .map(({ name, price, qty, free, offerName }) => ({ name, price, qty, free, offerName }));
    return {
      _id: order._id,
      orderId: order.orderId,
      dayKey: order.dayKey,
      dailyNumber: order.dailyNumber,
      customer: order.customer,
      table: order.table,
      items,
      total: items.reduce((sum, item) => sum + item.price * item.qty, 0),
      status: order.status,
      createdAt: order.createdAt
    };
  }));
};

export async function orderReports(_, res) {
  const periods = indiaReportPeriods();
  const todayRange = indiaDayRange(periods.today.startDay, periods.today.endDay);
  const weekRange = indiaDayRange(periods.week.startDay, periods.week.endDay);
  const monthRange = indiaDayRange(periods.month.startDay, periods.month.endDay);
  const [today, week, month, dayRows, topFoods] = await Promise.all([
    summarizeOrders({ ...todayRange, ...periods.today }),
    summarizeOrders({ ...weekRange, ...periods.week }),
    summarizeOrders({ ...monthRange, ...periods.month }),
    Order.aggregate([
      { $match: { createdAt: { $gte: weekRange.start, $lt: weekRange.end } } },
      { $addFields: { dayKey: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: 'Asia/Kolkata' } } } },
      { $group: {
        _id: '$dayKey',
        orders: { $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'Cancelled'] }, 1, 0] } },
        sales: { $sum: { $cond: [{ $ne: ['$status', 'Cancelled'] }, { $ifNull: ['$total', 0] }, 0] } }
      } }
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: monthRange.start, $lt: monthRange.end }, status: { $ne: 'Cancelled' } } },
      { $unwind: '$items' },
      { $match: { 'items.free': { $ne: true } } },
      { $group: {
        _id: '$items.name',
        qty: { $sum: '$items.qty' },
        sales: { $sum: { $multiply: [{ $ifNull: ['$items.price', 0] }, { $ifNull: ['$items.qty', 0] }] } }
      } },
      { $sort: { qty: -1, sales: -1, _id: 1 } },
      { $limit: 5 }
    ])
  ]);
  const byDay = new Map(dayRows.map((row) => [row._id, row]));
  const weeklyTrend = Array.from({ length: 7 }, (_, index) => {
    const dayKey = addIndiaDays(periods.week.startDay, index);
    const day = byDay.get(dayKey);
    return { dayKey, orders: day?.orders || 0, cancelled: day?.cancelled || 0, sales: day?.sales || 0 };
  });
  res.json({ today, week, month, weeklyTrend, topFoods: topFoods.map((food) => ({ name: food._id, qty: food.qty, sales: food.sales })) });
}

export async function removeOrdersInRange(req, res) {
  const { start, end } = req.query;
  if (!start || !end) throw fail('Choose both start and end dates');
  const range = indiaDayRange(String(start), String(end));
  const matching = await Order.find({ createdAt: { $gte: range.start, $lt: range.end } }).select('_id orderId total status').lean();
  if (!matching.length) {
    res.json({ deleted: 0 });
    return;
  }
  const ids = matching.map((order) => order._id);
  const orderIds = matching.map((order) => order.orderId);
  const result = await Order.deleteMany({ _id: { $in: ids } });
  await Redemption.deleteMany({ orderId: { $in: orderIds } });
  const counted = matching.filter((order) => order.status !== 'Cancelled');
  req.app.get('io').to('super_admin').emit('summary-change', {
    orders: -counted.length,
    total: -counted.reduce((sum, order) => sum + Number(order.total || 0), 0)
  });
  req.app.get('io').to('super_admin').emit('admin-orders-removed', { ids: ids.map(String) });
  res.json({ deleted: result.deletedCount || 0 });
}
export async function editOrder(req, res) {
  const o = await Order.findById(req.params.id);
  if (!o) throw fail('Order not found', 404);
  if (req.body.customer !== undefined) {
    const customer = text(req.body.customer, 60);
    if (!customer) throw fail('Customer name is required');
    o.customer = customer;
  }
  if (req.body.phone !== undefined) {
    const phone = text(req.body.phone, 10);
    if (!/^[6-9]\d{9}$/.test(phone)) throw fail('Enter a valid 10-digit mobile number');
    o.phone = phone;
  }
  await o.save();
  res.json(o);
}
export async function removeOrder(req, res) {
  const order = await Order.findByIdAndDelete(req.params.id);
  if (!order) throw fail('Order not found', 404);
  await Redemption.deleteMany({ orderId: order.orderId });
  req.app.get('io').to('super_admin').emit('summary-change', {
    orders: order.status === 'Cancelled' ? 0 : -1,
    total: order.status === 'Cancelled' ? 0 : -Number(order.total || 0)
  });
  req.app.get('io').to('super_admin').emit('admin-orders-removed', { ids: [String(order._id)] });
  res.sendStatus(204);
}
const foodFields = (b) => Object.fromEntries(['name','description','price','category','image','master','available'].filter((k) => b[k] !== undefined).map((k) => [k, b[k]]));
export const addFood = async (req, res) => {
  if (!['rice_master', 'juice_master'].includes(req.body.master)) throw fail('Choose Rice Master or Juice Master for this food');
  res.status(201).json(await Food.create(foodFields(req.body)));
};
export const editFood = async (req, res) => res.json(await Food.findByIdAndUpdate(req.params.id, foodFields(req.body), { new: true, runValidators: true }));
export const removeFood = async (req, res) => { await Food.findByIdAndDelete(req.params.id); res.sendStatus(204); };
export const addOffer = async (req, res) => {
  const { name, freeFood, requiredOrders, minAmount, validUntil } = req.body;
  const offerName = text(name, 100);
  const required = Number(requiredOrders);
  const minimum = Number(minAmount);
  if (!offerName) throw fail('Enter an offer name');
  if (!Number.isInteger(required) || required < 1) throw fail('Qualifying bookings must be a whole number above zero');
  if (!Number.isFinite(minimum) || minimum < 0) throw fail('Enter a valid minimum order amount');
  await availableOfferFood(freeFood);
  const offer = await Offer.create({ name: offerName, freeFood: text(freeFood, 24), requiredOrders: required, minAmount: minimum, validUntil: offerExpiry(validUntil) });
  res.status(201).json(await Offer.findById(offer._id).populate('freeFood', 'name available master').lean());
};
export async function editOffer(req, res) {
  const current = await Offer.findById(req.params.id);
  if (!current) throw fail('Offer not found', 404);
  const updates = {};
  if (req.body.name !== undefined) {
    updates.name = text(req.body.name, 100);
    if (!updates.name) throw fail('Enter an offer name');
  }
  if (req.body.freeFood !== undefined) {
    await availableOfferFood(req.body.freeFood);
    updates.freeFood = text(req.body.freeFood, 24);
  }
  if (req.body.requiredOrders !== undefined) {
    updates.requiredOrders = Number(req.body.requiredOrders);
    if (!Number.isInteger(updates.requiredOrders) || updates.requiredOrders < 1) throw fail('Qualifying bookings must be a whole number above zero');
  }
  if (req.body.minAmount !== undefined) {
    updates.minAmount = Number(req.body.minAmount);
    if (!Number.isFinite(updates.minAmount) || updates.minAmount < 0) throw fail('Enter a valid minimum order amount');
  }
  if (req.body.validUntil !== undefined) updates.validUntil = offerExpiry(req.body.validUntil);
  const offer = await Offer.findByIdAndUpdate(req.params.id, updates, { new: true, runValidators: true })
    .populate('freeFood', 'name available master').lean();
  res.json(offer);
}
export const removeOffer = async (req, res) => { await Offer.findByIdAndDelete(req.params.id); res.sendStatus(204); };
