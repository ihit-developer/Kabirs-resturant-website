const express = require('express');
const router  = express.Router();
const Reservation = require('../models/Reservation');

// GET /api/reservations
router.get('/', async (req, res) => {
  try {
    const filter = {};
    if (req.query.branch) filter.branch = req.query.branch;
    if (req.query.date)   filter.date   = req.query.date;
    if (req.query.status) filter.status = req.query.status;
    res.json(await Reservation.find(filter).sort({ date: 1, time: 1 }));
  } catch (err) { res.status(500).json({ message: err.message }); }
});

// POST /api/reservations — customer books
router.post('/', async (req, res) => {
  try {
    const r = new Reservation(req.body);
    await r.save();
    res.status(201).json({ message: 'Reservation confirmed', reservation: r });
  } catch (err) { res.status(400).json({ message: err.message }); }
});

// PUT /api/reservations/:id — admin confirms/cancels
router.put('/:id', async (req, res) => {
  try {
    const r = await Reservation.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!r) return res.status(404).json({ message: 'Not found' });
    res.json(r);
  } catch (err) { res.status(400).json({ message: err.message }); }
});

// DELETE /api/reservations/:id
router.delete('/:id', async (req, res) => {
  try {
    await Reservation.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) { res.status(500).json({ message: err.message }); }
});

module.exports = router;
