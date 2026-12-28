
const router = require('express').Router();
const { pool } = require('../config/db');

const CATS = [
  'Oil/Alcohol',
  'Box/Packaging',
  'Bottles',
  'Stickers',
  'Amazon Stuff',
  'Travel'
];

const num = v => (v === '' || v == null ? NaN : Number(v));

const toBool = v =>
  v === true || v === 1 || v === '1' || v === 'true';

const wrap = fn => (req, res) =>
  fn(req, res).catch(e => {
    console.error(e);
    res.status(500).json({ message: 'Server error' });
  });

const check = b => {
  if (!CATS.includes(b.category)) {
    return 'Invalid category';
  }

  if (!(num(b.amount) > 0)) {
    return 'Amount must be greater than 0';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(b.expense_date || '')) {
    return 'Valid date required (YYYY-MM-DD)';
  }

  return null;
};

// GET EXPENSES
router.get('/', wrap(async (req, res) => {
  const w = [];
  const a = [];

  if (req.query.category) {
    w.push('category = ?');
    a.push(req.query.category);
  }

  if (req.query.from) {
    w.push('expense_date >= ?');
    a.push(req.query.from);
  }

  if (req.query.to) {
    w.push('expense_date <= ?');
    a.push(req.query.to);
  }

  if (req.query.search) {
    w.push('description LIKE ?');
    a.push(`%${req.query.search}%`);
  }

  const W = w.length ? 'WHERE ' + w.join(' AND ') : '';

  const [rows] = await pool.query(
    `SELECT * FROM expenses ${W}
     ORDER BY expense_date DESC, id DESC LIMIT 1000`,
    a
  );

  const [[t]] = await pool.query(
    `SELECT COALESCE(SUM(amount),0) AS total
     FROM expenses ${W}`,
    a
  );

  const [monthly] = await pool.query(`
    SELECT DATE_FORMAT(expense_date,'%Y-%m') AS month,
           SUM(amount) AS total
    FROM expenses
    GROUP BY month
    ORDER BY month DESC
    LIMIT 12
  `);

  res.json({
    total: t.total,
    monthly,
    expenses: rows
  });
}));

// ADD EXPENSE
router.post('/', wrap(async (req, res) => {
  const b = req.body;
  const e = check(b);

  if (e) {
    return res.status(400).json({ message: e });
  }

  const bankDeducted = toBool(b.bank_deducted) ? 1 : 0;

  const [r] = await pool.query(
    `INSERT INTO expenses
     (category, description, amount, expense_date, bank_deducted)
     VALUES (?, ?, ?, ?, ?)`,
    [
      b.category,
      b.description || null,
      num(b.amount),
      b.expense_date,
      bankDeducted
    ]
  );

  res.status(201).json({
    id: r.insertId,
    message: 'Expense added'
  });
}));

// EDIT EXPENSE
router.put('/:id', wrap(async (req, res) => {
  const b = req.body;
  const e = check(b);

  if (e) {
    return res.status(400).json({ message: e });
  }

  const [existing] = await pool.query(
    'SELECT id FROM expenses WHERE id = ?',
    [req.params.id]
  );

  if (!existing.length) {
    return res.status(404).json({ message: 'Expense not found' });
  }

  const bankDeducted = toBool(b.bank_deducted) ? 1 : 0;

  await pool.query(
    `UPDATE expenses
     SET category = ?,
         description = ?,
         amount = ?,
         expense_date = ?,
         bank_deducted = ?
     WHERE id = ?`,
    [
      b.category,
      b.description || null,
      num(b.amount),
      b.expense_date,
      bankDeducted,
      req.params.id
    ]
  );

  res.json({ message: 'Updated' });
}));

// DELETE EXPENSE
router.delete('/:id', wrap(async (req, res) => {
  const [r] = await pool.query(
    'DELETE FROM expenses WHERE id = ?',
    [req.params.id]
  );

  if (!r.affectedRows) {
    return res.status(404).json({ message: 'Expense not found' });
  }

  res.json({ message: 'Deleted' });
}));

module.exports = router;
