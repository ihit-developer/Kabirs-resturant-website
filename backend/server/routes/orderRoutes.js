const express = require('express');
const router  = express.Router();
const Order   = require('../models/Order');
const { sendOrderConfirmationEmail, sendStatusUpdateEmail, sendDailySalesReport } = require('../config/email');
const { addClient, removeClient, notifyNewOrder } = require('../config/notifyStream');

// GET /api/orders/stream — instant push notifications to admin panel
router.get('/stream', (req, res) => {
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
  res.flushHeaders();
  res.write('event: connected\ndata: {}\n\n');
  addClient(res);
  req.on('close', () => removeClient(res));
});

// POST /api/orders — place order
router.post('/', async (req, res) => {
  try {
    const { customerName, phone, email, address, items, total, paymentMethod, orderType, tableNumber, pickupTime } = req.body;
    if (!customerName || !phone || !items?.length || !total)
      return res.status(400).json({ message: 'Missing required order fields' });

    const type = orderType || 'delivery';
    let effectiveAddress = '';
    if (type === 'delivery') {
      effectiveAddress = address || '';
      if (!effectiveAddress) return res.status(400).json({ message: 'Delivery address is required' });
    } else if (type === 'takeaway') {
      effectiveAddress = pickupTime ? `Takeaway — Pickup at ${pickupTime}` : 'Takeaway';
    } else if (type === 'dine-in') {
      effectiveAddress = tableNumber ? `Dine-In — Table ${tableNumber}` : 'Dine-In';
    }

    const order = new Order({
      customerName, phone, email: email||'', address: effectiveAddress,
      items, total,
      paymentMethod: paymentMethod||'cod',
      orderType: type,
      tableNumber: tableNumber||'',
      pickupTime: pickupTime||'',
    });
    await order.save();
    sendOrderConfirmationEmail(order).catch(e => console.error('Email error:', e.message));
    notifyNewOrder(order);
    res.status(201).json({ message: 'Order placed successfully', order });
  } catch (err) { res.status(400).json({ message: err.message }); }
});

// GET /api/orders
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    const orders = await Order.find(filter).sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/orders/stats
router.get('/stats', async (req, res) => {
  try {
    const statuses = ['pending','confirmed','preparing','out-for-delivery','delivered','cancelled'];
    const counts = await Promise.all(statuses.map(s => Order.countDocuments({ status: s })));
    const stats = {};
    statuses.forEach((s, i) => { stats[s] = counts[i]; });
    stats.total = counts.reduce((a, b) => a + b, 0);

    const rev = await Order.aggregate([
      { $match: { status: 'delivered' } },
      { $group: { _id: null, total: { $sum: '$total' } } }
    ]);
    stats.revenue = rev[0]?.total || 0;

    const sevenDaysAgo = new Date(); sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 6); sevenDaysAgo.setHours(0,0,0,0);
    const weeklyRev = await Order.aggregate([
      { $match: { status: 'delivered', createdAt: { $gte: sevenDaysAgo } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, revenue: { $sum: '$total' }, orders: { $sum: 1 } } },
      { $sort: { _id: 1 } }
    ]);
    stats.weeklyChart = weeklyRev;

    const topItems = await Order.aggregate([
      { $unwind: '$items' },
      { $group: { _id: '$items.name', totalQty: { $sum: '$items.qty' }, totalRevenue: { $sum: { $multiply: ['$items.price','$items.qty'] } } } },
      { $sort: { totalQty: -1 } },
      { $limit: 10 }
    ]);
    stats.topItems = topItems;

    res.json(stats);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/orders/daily-report
router.get('/daily-report', async (req, res) => {
  try {
    const start = new Date(); start.setHours(0,0,0,0);
    const end   = new Date(); end.setHours(23,59,59,999);
    const orders    = await Order.find({ createdAt: { $gte: start, $lte: end } });
    const delivered = orders.filter(o => o.status === 'delivered');
    const cancelled = orders.filter(o => o.status === 'cancelled');
    const revenue   = delivered.reduce((sum, o) => sum + o.total, 0);
    const itemMap   = {};
    delivered.forEach(o => o.items.forEach(i => { itemMap[i.name] = (itemMap[i.name]||0) + i.qty; }));
    const topItems  = Object.entries(itemMap).sort((a,b) => b[1]-a[1]).slice(0,5);
    await sendDailySalesReport({ total: orders.length, delivered: delivered.length, cancelled: cancelled.length, revenue, topItems });
    res.json({ message: 'Daily report sent', stats: { total: orders.length, delivered: delivered.length, revenue } });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// GET /api/orders/track/:id — customer tracking page
router.get('/track/:id', async (req, res) => {
  try {
    const raw = String(req.params.id || '').trim().toLowerCase();
    const fields = 'customerName status items total createdAt estimatedTime estimatedSetAt kitchenNotes paymentMethod orderType';
    let order = null;
    if (/^[0-9a-f]{24}$/.test(raw)) {
      order = await Order.findById(raw).select(fields);
    } else if (/^[0-9a-f]{1,24}$/.test(raw)) {
      order = await Order.findOne({
        $expr: { $eq: [{ $substrCP: [{ $toString: '$_id' }, 24 - raw.length, raw.length] }, raw] }
      }).select(fields);
    }
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(order);
  } catch (err) { res.status(500).json({ message: 'Invalid order ID' }); }
});

// GET /api/orders/:id
router.get('/:id', async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(order);
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// PUT /api/orders/:id/status
router.put('/:id/status', async (req, res) => {
  try {
    const { status, estimatedTime } = req.body;
    const update = { status };
    if (estimatedTime) { update.estimatedTime = estimatedTime; update.estimatedSetAt = new Date(); }
    const order = await Order.findByIdAndUpdate(req.params.id, update, { new: true, runValidators: true });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    sendStatusUpdateEmail(order).catch(e => console.error('Email error:', e.message));
    res.json(order);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

// PUT /api/orders/:id/kitchen-notes
router.put('/:id/kitchen-notes', async (req, res) => {
  try {
    const order = await Order.findByIdAndUpdate(req.params.id, { kitchenNotes: req.body.kitchenNotes }, { new: true });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(order);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

// PUT /api/orders/:id — edit order details
router.put('/:id', async (req, res) => {
  try {
    const { customerName, phone, email, address, notes } = req.body;
    const order = await Order.findByIdAndUpdate(req.params.id, { customerName, phone, email, address, notes }, { new: true });
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json(order);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

// DELETE /api/orders/:id
router.delete('/:id', async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ message: 'Order not found' });
    res.json({ message: 'Order deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;