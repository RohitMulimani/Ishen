const router = require('express').Router();
const { pool, withTransaction } = require('../config/db');
const { COST_SQL, withProfit } = require('../services/costing');
const num = v => (v === '' || v == null ? NaN : Number(v));
const fail = (status, message) => Object.assign(new Error(message), { status });
const wrap = fn => (req, res) => fn(req, res).catch(e => {
  console.error(e);
  if (e.status) return res.status(e.status).json({ message: e.message });
  if (e.code === 'ER_DUP_ENTRY') return res.status(409).json({ message: 'SKU already exists' });
  if (e.code === 'ER_ROW_IS_REFERENCED_2') return res.status(409).json({ message: 'Product has orders; mark it inactive instead' });
  res.status(500).json({ message: 'Server error' });
});

function validate(b) {
  if (!b.name || !String(b.name).trim()) return 'Name is required';
  if (!b.sku || !String(b.sku).trim()) return 'SKU is required';
  if (!(num(b.size_ml) > 0)) return 'Size (ml) must be greater than 0';
  if (!(num(b.selling_price) >= 0)) return 'Selling price is required';
  if (
  b.wholesale_price != null &&
  b.wholesale_price !== '' &&
  !(num(b.wholesale_price) >= 0)
) return 'Wholesale price must be 0 or greater';
  if (b.stock_qty != null && b.stock_qty !== '' && !(Number.isInteger(num(b.stock_qty)) && num(b.stock_qty) >= 0)) return 'Stock must be a whole number';
  const seen = new Set();
  for (const r of b.recipe || []) {
    if (!r.material_id || !(num(r.quantity_per_bottle) > 0)) return 'Each recipe line needs a material and quantity > 0';
    if (seen.has(+r.material_id)) return 'Duplicate material in recipe';
    seen.add(+r.material_id);
  }
  return null;
}

async function saveRecipe(conn, productId, recipe = []) {
  await conn.query('DELETE FROM product_recipes WHERE product_id = ?', [productId]);
  for (const r of recipe)
    await conn.query('INSERT INTO product_recipes (product_id, material_id, quantity_per_bottle) VALUES (?,?,?)', [productId, r.material_id, num(r.quantity_per_bottle)]);
}

router.get('/', wrap(async (req, res) => {
  const where = [], args = [];
  if (req.query.search) { where.push('(p.name LIKE ? OR p.sku LIKE ?)'); args.push(`%${req.query.search}%`, `%${req.query.search}%`); }
  if (req.query.active === '1') where.push('p.is_active = 1');
  const [rows] = await pool.query(`SELECT p.*, ${COST_SQL} AS manufacturing_cost FROM products p
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY p.name`, args);
  res.json(rows.map(withProfit));
}));

router.get('/:id', wrap(async (req, res) => {
  const [[p]] = await pool.query(`SELECT p.*, ${COST_SQL} AS manufacturing_cost FROM products p WHERE p.id = ?`, [req.params.id]);
  if (!p) return res.status(404).json({ message: 'Product not found' });
  const [recipe] = await pool.query(`SELECT r.material_id, r.quantity_per_bottle, m.name AS material_name, m.category, m.unit, m.unit_cost,
    ROUND(r.quantity_per_bottle*m.unit_cost,2) AS line_cost FROM product_recipes r JOIN materials m ON m.id=r.material_id WHERE r.product_id=?`, [p.id]);
  res.json({ ...withProfit(p), recipe });
}));

router.post('/', wrap(async (req, res) => {
  const b = req.body, err = validate(b);
  if (err) return res.status(400).json({ message: err });
  const id = await withTransaction(async conn => {
    const [r] = await conn.query(`
  INSERT INTO products
  (name,sku,size_ml,selling_price,wholesale_price,image_url,description,stock_qty,low_stock_level,is_active)
  VALUES (?,?,?,?,?,?,?,?,?,?)
`, [
  b.name.trim(),
  b.sku.trim(),
  num(b.size_ml),
  num(b.selling_price),
  b.wholesale_price === '' || b.wholesale_price == null
    ? null : num(b.wholesale_price),
  b.image_url || null,
  b.description || null,
  num(b.stock_qty) || 0,
  num(b.low_stock_level) || 5,
  b.is_active === false || b.is_active === 0 ? 0 : 1
]);
    await saveRecipe(conn, r.insertId, b.recipe);
    return r.insertId;
  });
  res.status(201).json({ id });
}));

router.put('/:id', wrap(async (req, res) => {
  const b = req.body, err = validate(b);
  if (err) return res.status(400).json({ message: err });
  await withTransaction(async conn => {
    const [r] = await conn.query(`
  UPDATE products SET
  name=?, sku=?, size_ml=?, selling_price=?, wholesale_price=?,
  image_url=?, description=?, stock_qty=?, low_stock_level=?, is_active=?
  WHERE id=?
`, [
  b.name.trim(),
  b.sku.trim(),
  num(b.size_ml),
  num(b.selling_price),
  b.wholesale_price === '' || b.wholesale_price == null
    ? null : num(b.wholesale_price),
  b.image_url || null,
  b.description || null,
  num(b.stock_qty) || 0,
  num(b.low_stock_level) || 5,
  b.is_active === false || b.is_active === 0 ? 0 : 1,
  req.params.id
]);
    if (!r.affectedRows) throw fail(404, 'Product not found');
    await saveRecipe(conn, req.params.id, b.recipe);
  });
  res.json({ message: 'Updated' });
}));

router.delete('/:id', wrap(async (req, res) => {
  const [r] = await pool.query('DELETE FROM products WHERE id = ?', [req.params.id]);
  if (!r.affectedRows) return res.status(404).json({ message: 'Product not found' });
  res.json({ message: 'Deleted' });
}));

// Add finished bottles to stock; optionally consume recipe materials
router.post('/:id/stock-in', wrap(async (req, res) => {
  const qty = num(req.body.quantity);
  if (!(Number.isInteger(qty) && qty > 0)) return res.status(400).json({ message: 'Quantity must be a whole number > 0' });
  await withTransaction(async conn => {
    const [[p]] = await conn.query('SELECT * FROM products WHERE id = ? FOR UPDATE', [req.params.id]);
    if (!p) throw fail(404, 'Product not found');
    if (req.body.deduct_materials) {
      const [lines] = await conn.query(`SELECT r.material_id, r.quantity_per_bottle, m.name, m.quantity, m.unit_cost FROM product_recipes r
        JOIN materials m ON m.id = r.material_id WHERE r.product_id = ? FOR UPDATE`, [p.id]);
      if (!lines.length) throw fail(400, 'Product has no recipe');
      for (const l of lines) {
        const need = l.quantity_per_bottle * qty;
        if (Number(l.quantity) < need) throw fail(400, `Not enough ${l.name}: need ${need}, have ${l.quantity}`);
      }
      for (const l of lines) {
        const need = l.quantity_per_bottle * qty, bal = Number(l.quantity) - need;
        await conn.query('UPDATE materials SET quantity = ? WHERE id = ?', [bal, l.material_id]);
        await conn.query(`INSERT INTO material_transactions (material_id,type,quantity,unit_price,balance_after,notes,tx_date) VALUES (?,?,?,?,?,?,CURDATE())`,
          [l.material_id, 'usage', -need, l.unit_cost, bal, `Used for ${qty} x ${p.name}`]);
      }
    }
    await conn.query('UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?', [qty, p.id]);
  });
  res.json({ message: 'Stock added' });
}));

module.exports = router;
