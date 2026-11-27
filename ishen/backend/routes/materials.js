const router = require('express').Router();
const { pool, withTransaction } = require('../config/db');
const CATS = ['Perfume Oil','premix','Alcohol','Bottles','Stickers','Small-Bottles','Small-Stickers','Potli','Boxes','Other'];
const today = () => new Date().toISOString().slice(0, 10);
const num = v => (v === '' || v == null ? NaN : Number(v));

function validate(b) {
  if (!b.name || !String(b.name).trim()) return 'Name is required';
  if (!CATS.includes(b.category)) return 'Invalid category';
  if (!b.unit || !String(b.unit).trim()) return 'Unit is required';
  if (!(num(b.unit_cost) >= 0)) return 'Unit cost must be 0 or more';
  if (b.low_stock_level != null && b.low_stock_level !== '' && !(num(b.low_stock_level) >= 0)) return 'Low stock level invalid';
  return null;
}
const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e);
  if (e.status) return res.status(e.status).json({ message: e.message });
  if (e.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'In use by a product recipe; remove it from recipes first' });
  res.status(500).json({ message: 'Server error' });
});
const fail = (status, message) => Object.assign(new Error(message), { status });

router.get('/', wrap(async (req, res) => {
  const { category, search, low } = req.query;
  const where = [], args = [];
  if (category) { where.push('category = ?'); args.push(category); }
  if (search) { where.push('(name LIKE ? OR supplier LIKE ?)'); args.push(`%${search}%`, `%${search}%`); }
  if (low === '1') where.push('quantity <= low_stock_level');
  const [rows] = await pool.query(`SELECT *, (quantity <= low_stock_level) AS is_low, ROUND(quantity*unit_cost,2) AS stock_value
    FROM materials ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY category, name`, args);
  res.json(rows);
}));

router.get('/purchases', wrap(async (req, res) => {
  const [rows] = await pool.query(`SELECT t.*, m.name AS material_name, m.unit FROM material_transactions t
    JOIN materials m ON m.id = t.material_id WHERE t.type = 'purchase' ORDER BY t.tx_date DESC, t.id DESC LIMIT 500`);
  res.json(rows);
}));

router.get('/:id/history', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT * FROM material_transactions WHERE material_id = ? ORDER BY id DESC LIMIT 500', [req.params.id]);
  res.json(rows);
}));

router.post('/', wrap(async (req, res) => {
  const b = req.body, err = validate(b);
  if (err) return res.status(400).json({ message: err });
  const [r] = await pool.query(`INSERT INTO materials (name, category, unit, unit_cost, supplier, low_stock_level) VALUES (?,?,?,?,?,?)`,
    [b.name.trim(), b.category, b.unit.trim(), num(b.unit_cost), b.supplier || null, num(b.low_stock_level) || 0]);
  res.status(201).json({ id: r.insertId });
}));

router.put('/:id', wrap(async (req, res) => {
  const b = req.body, err = validate(b);
  if (err) return res.status(400).json({ message: err });
  const [r] = await pool.query(`UPDATE materials SET name=?, category=?, unit=?, unit_cost=?, supplier=?, low_stock_level=? WHERE id=?`,
    [b.name.trim(), b.category, b.unit.trim(), num(b.unit_cost), b.supplier || null, num(b.low_stock_level) || 0, req.params.id]);
  if (!r.affectedRows) return res.status(404).json({ message: 'Material not found' });
  res.json({ message: 'Updated' });
}));

router.delete('/:id', wrap(async (req, res) => {
  const [r] = await pool.query('DELETE FROM materials WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return res.status(404).json({ message: 'Material not found' });
  res.json({ message: 'Deleted' });
}));

// Purchase: adds stock AND sets the new current price (old price stays in transaction history)
router.post('/:id/purchase', wrap(async (req, res) => {
  const per = num(req.body.price_per) > 0 ? num(req.body.price_per) : 1; // e.g. 100 = price is for 100 ml
  const qty = num(req.body.quantity), price = num(req.body.unit_price) / per;
  if (!(qty > 0)) return res.status(400).json({ message: 'Quantity must be greater than 0' });
  if (!(price >= 0)) return res.status(400).json({ message: 'Purchase price is required' });
  await withTransaction(async conn => {
    const [[m]] = await conn.query('SELECT * FROM materials WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!m) throw fail(404, 'Material not found');
    const bal = Number(m.quantity) + qty, supplier = req.body.supplier || m.supplier;
    await conn.query('UPDATE materials SET quantity=?, unit_cost=?, supplier=? WHERE id=?', [bal, price, supplier, m.id]);
    await conn.query(`INSERT INTO material_transactions (material_id,type,quantity,unit_price,total_cost,supplier,balance_after,notes,tx_date)
      VALUES (?,?,?,?,?,?,?,?,?)`, [m.id, 'purchase', qty, price, Math.round(qty * price * 100) / 100, supplier, bal, req.body.notes || null, req.body.purchase_date || today()]);
  });
  res.status(201).json({ message: 'Purchase recorded' });
}));

// Add / reduce / adjustment (adjustment = set stock to counted quantity)
router.post('/:id/adjust', wrap(async (req, res) => {
  const type = req.body.type, qty = num(req.body.quantity);
  if (!['add', 'reduce', 'adjustment'].includes(type)) return res.status(400).json({ message: 'Invalid type' });
  if (!(qty >= 0) || (type !== 'adjustment' && qty === 0)) return res.status(400).json({ message: 'Enter a valid quantity' });
  await withTransaction(async conn => {
    const [[m]] = await conn.query('SELECT * FROM materials WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!m) throw fail(404, 'Material not found');
    const cur = Number(m.quantity);
    const bal = type === 'add' ? cur + qty : type === 'reduce' ? cur - qty : qty;
    if (bal < 0) throw fail(400, 'Cannot reduce below zero');
    await conn.query('UPDATE materials SET quantity=? WHERE id=?', [bal, m.id]);
    await conn.query(`INSERT INTO material_transactions (material_id,type,quantity,balance_after,notes,tx_date) VALUES (?,?,?,?,?,?)`,
      [m.id, type, bal - cur, bal, req.body.notes || null, today()]);
  });
  res.json({ message: 'Stock updated' });
}));

// Change the current price only (no stock change). e.g. {unit_price: 95, price_per: 100} = Rs 95 per 100 ml.
// Old price stays in history; existing orders keep their own cost snapshot.
router.post('/:id/price', wrap(async (req, res) => {
  const per = num(req.body.price_per) > 0 ? num(req.body.price_per) : 1;
  const price = num(req.body.unit_price) / per;
  if (!(price >= 0)) return res.status(400).json({ message: 'Enter a valid price' });
  await withTransaction(async conn => {
    const [[m]] = await conn.query('SELECT * FROM materials WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!m) throw fail(404, 'Material not found');
    await conn.query('UPDATE materials SET unit_cost = ? WHERE id = ?', [price, m.id]);
    await conn.query(`INSERT INTO material_transactions (material_id,type,quantity,unit_price,balance_after,notes,tx_date)
      VALUES (?,?,?,?,?,?,?)`, [m.id, 'adjustment', 0, price, m.quantity, `Price changed from ${m.unit_cost} to ${price} per ${m.unit}`, today()]);
  });
  res.json({ message: 'Price updated' });
}));

module.exports = router;
