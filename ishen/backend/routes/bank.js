
const router = require('express').Router();
const { pool } = require('../config/db');

const wrap = fn => (req, res) =>
  fn(req, res).catch(err => {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  });

// GET BANK BALANCE
router.get('/', wrap(async (req, res) => {
  const [[setting]] = await pool.query(`
    SELECT setting_value
    FROM settings
    WHERE setting_key = 'opening_bank_balance'
  `);

  const [[payments]] = await pool.query(`
    SELECT COALESCE(SUM(amount), 0) AS total_received
    FROM bank_order_payments
  `);

  const [[expenses]] = await pool.query(`
    SELECT COALESCE(SUM(amount), 0) AS total_expenses
    FROM expenses
    WHERE bank_deducted = 1
  `);

  const opening = Number(setting?.setting_value || 24017);
  const received = Number(payments.total_received || 0);
  const spent = Number(expenses.total_expenses || 0);

  res.json({
    opening_balance: opening,
    total_received: received,
    total_expenses: spent,
    current_balance: opening + received - spent
  });
}));

module.exports = router;
