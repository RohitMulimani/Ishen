const router = require('express').Router();
const { pool } = require('../config/db');
const { round2 } = require('../services/costing');
const num = v => (v === '' || v == null ? NaN : Number(v));
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ message: 'Server error' }); });
const OPERATING = "category NOT IN ('Raw Material','Packaging')";

function range(req, col) {
  const w = [`${col} IS NOT NULL`], a = [];
  if (req.query.from) { w.push(`${col} >= ?`); a.push(req.query.from); }
  if (req.query.to) { w.push(`${col} <= ?`); a.push(req.query.to); }
  return { W: w.join(' AND '), a };
}

// Overall: revenue, material cost, gross/net profit, margin, discounts, expenses by category
router.get('/summary', wrap(async (req, res) => {
  const r = range(req, 'order_date'), x = range(req, 'expense_date');
  const [[o]] = await pool.query(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_amount),0) AS revenue, COALESCE(SUM(total_cost),0) AS material_cost,
    COALESCE(SUM(profit),0) AS gross_profit, COALESCE(SUM(discount),0) AS discounts FROM orders WHERE order_status <> 'Cancelled' AND ${r.W}`, r.a);
  const [byCat] = await pool.query(`SELECT category, SUM(amount) AS total FROM expenses WHERE ${x.W} GROUP BY category`, x.a);
  const [[op]] = await pool.query(`SELECT COALESCE(SUM(amount),0) AS t FROM expenses WHERE ${OPERATING} AND ${x.W}`, x.a);
  res.json({ ...o, expenses_by_category: byCat, operating_expenses: op.t,
    gross_margin: o.revenue ? round2(o.gross_profit / o.revenue * 100) : 0,
    net_profit: round2(o.gross_profit - op.t), net_margin: o.revenue ? round2((o.gross_profit - op.t) / o.revenue * 100) : 0 });
}));

router.get('/products', wrap(async (req, res) => {
  const r = range(req, 'o.order_date');
  const [rows] = await pool.query(`SELECT i.product_id, i.product_name, SUM(i.quantity) AS qty_sold, SUM(i.line_total) AS revenue,
    SUM(i.quantity*i.unit_cost) AS cost, SUM(i.line_total - i.quantity*i.unit_cost) AS profit
    FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.order_status <> 'Cancelled' AND ${r.W}
    GROUP BY i.product_id, i.product_name ORDER BY profit DESC`, r.a);
  res.json(rows.map(p => ({ ...p, margin: p.revenue ? round2(p.profit / p.revenue * 100) : 0 })));
}));

router.get('/orders', wrap(async (req, res) => {
  const r = range(req, 'o.order_date');
  const [rows] = await pool.query(`SELECT o.id, o.order_no, o.order_date, c.name AS customer_name, o.subtotal, o.discount, o.total_amount, o.total_cost, o.profit,
    ROUND(o.profit / NULLIF(o.total_amount,0) * 100, 2) AS margin FROM orders o JOIN customers c ON c.id = o.customer_id
    WHERE o.order_status <> 'Cancelled' AND ${r.W} ORDER BY o.order_date DESC, o.id DESC LIMIT 1000`, r.a);
  res.json(rows);
}));

router.get('/monthly', wrap(async (req, res) => {
  const [s] = await pool.query(`SELECT DATE_FORMAT(order_date,'%Y-%m') AS month, COUNT(*) AS orders, SUM(total_amount) AS revenue, SUM(total_cost) AS material_cost,
    SUM(discount) AS discounts, SUM(profit) AS gross_profit FROM orders WHERE order_status <> 'Cancelled' GROUP BY month`);
  const [e] = await pool.query(`SELECT DATE_FORMAT(expense_date,'%Y-%m') AS month, SUM(CASE WHEN ${OPERATING} THEN amount ELSE 0 END) AS operating_expenses, SUM(amount) AS all_expenses FROM expenses GROUP BY month`);
  const m = {};
  for (const r of s) m[r.month] = { month: r.month, orders: r.orders, revenue: r.revenue, material_cost: r.material_cost, discounts: r.discounts, gross_profit: r.gross_profit, operating_expenses: 0, all_expenses: 0 };
  for (const r of e) m[r.month] = Object.assign(m[r.month] || { month: r.month, orders: 0, revenue: 0, material_cost: 0, discounts: 0, gross_profit: 0 }, { operating_expenses: r.operating_expenses, all_expenses: r.all_expenses });
  res.json(Object.values(m).sort((a, b) => b.month.localeCompare(a.month)).map(r => ({ ...r, net_profit: round2(r.gross_profit - r.operating_expenses) })));
}));

// What-if calculator: nothing is saved. Body: {size_ml, selling_price, bottles, lines:[{material_id?, name?, unit_cost?, quantity_per_bottle}]}
// If unit_cost is omitted for a line, the material's current price is used.
router.post('/calculate', wrap(async (req, res) => {
  const b = req.body, selling = num(b.selling_price), lines = Array.isArray(b.lines) ? b.lines : [];
  if (!lines.length) return res.status(400).json({ message: 'Add at least one material line' });
  if (!(selling >= 0)) return res.status(400).json({ message: 'Selling price is required' });
  const out = []; let perBottle = 0;
  for (const l of lines) {
    const q = num(l.quantity_per_bottle);
    if (!(q > 0)) return res.status(400).json({ message: 'Every line needs a quantity > 0' });
    let cost = num(l.unit_cost) / (num(l.price_per) > 0 ? num(l.price_per) : 1), name = l.name || 'Item', unit = l.unit || '';
    if (l.material_id) {
      const [[m]] = await pool.query('SELECT name, unit, unit_cost FROM materials WHERE id = ?', [l.material_id]);
      if (!m) return res.status(400).json({ message: 'Material not found' });
      name = m.name; unit = m.unit; if (!(cost >= 0)) cost = m.unit_cost;
    }
    if (!(cost >= 0)) return res.status(400).json({ message: `Price missing for ${name}` });
    const lc = round2(q * cost); perBottle += lc; out.push({ name, unit, quantity_per_bottle: q, unit_cost: cost, line_cost: lc });
  }
  perBottle = round2(perBottle);
  const scale = n => ({ bottles: n, total_cost: round2(perBottle * n), total_revenue: round2(selling * n), total_profit: round2((selling - perBottle) * n),
    materials_needed: out.map(l => ({ name: l.name, unit: l.unit, quantity: round2(l.quantity_per_bottle * n) })) });
  const bottles = Number.isInteger(num(b.bottles)) && num(b.bottles) > 0 ? num(b.bottles) : 1;
  res.json({ lines: out, cost_per_bottle: perBottle, profit_per_bottle: round2(selling - perBottle),
    margin: selling > 0 ? round2((selling - perBottle) / selling * 100) : 0, requested: scale(bottles), presets: [10, 50, 100, 500].map(scale) });
}));
module.exports = router;
