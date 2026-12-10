const router = require('express').Router();
const { pool } = require('../config/db');
// Net profit uses only operating expenses: Raw Material/Packaging purchases are already
// inside each order's cost snapshot, so counting them again would double-count.
const OPERATING = "category NOT IN ('Raw Material','Packaging')";

router.get('/', async (req, res) => {
  try {
    const [[p]] = await pool.query('SELECT COUNT(*) AS c FROM products');
    const [[o]] = await pool.query(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_amount),0) AS revenue, COALESCE(SUM(total_cost),0) AS cost,
      COALESCE(SUM(profit),0) AS gross_profit, SUM(order_status='Pending') AS pending FROM orders WHERE order_status <> 'Cancelled'`);
    const [[e]] = await pool.query(`SELECT COALESCE(SUM(amount),0) AS total, COALESCE(SUM(CASE WHEN ${OPERATING} THEN amount END),0) AS operating FROM expenses`);
    const [lowMaterials] = await pool.query('SELECT id, name, category, unit, quantity, low_stock_level FROM materials WHERE quantity <= low_stock_level ORDER BY name');
    const [lowProducts] = await pool.query('SELECT id, name, sku, stock_qty, low_stock_level FROM products WHERE is_active = 1 AND stock_qty <= low_stock_level ORDER BY name');
    const [[inv]] = await pool.query('SELECT COALESCE(SUM(quantity*unit_cost),0) AS v FROM materials');
    const [recent] = await pool.query(`SELECT o.id, o.order_no, o.order_date, o.total_amount, o.profit, o.order_status, o.payment_status, c.name AS customer_name
      FROM orders o JOIN customers c ON c.id = o.customer_id ORDER BY o.id DESC LIMIT 6`);
    const [monthly] = await pool.query(`SELECT DATE_FORMAT(order_date,'%Y-%m') AS month, SUM(total_amount) AS sales, SUM(profit) AS profit, COUNT(*) AS orders
  FROM orders
  WHERE order_status <> 'Cancelled'
  AND order_date >= STR_TO_DATE(
    DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 11 MONTH), '%Y-%m-01'),
    '%Y-%m-%d'
  )
  GROUP BY month ORDER BY month`);
    const [best] = await pool.query(`SELECT i.product_name, SUM(i.quantity) AS qty, SUM(i.line_total) AS revenue FROM order_items i
      JOIN orders o ON o.id = i.order_id WHERE o.order_status <> 'Cancelled' GROUP BY i.product_id, i.product_name ORDER BY qty DESC LIMIT 5`);
    res.json({
      total_products: p.c, total_orders: o.orders, pending_orders: Number(o.pending) || 0,
      total_revenue: o.revenue, total_material_cost: o.cost, gross_profit: o.gross_profit,
      total_expenses: e.total, operating_expenses: e.operating, net_profit: Math.round((o.gross_profit - e.operating) * 100) / 100,
      inventory_value: inv.v, low_stock: { materials: lowMaterials, products: lowProducts },
      recent_orders: recent, monthly_sales: monthly, best_sellers: best
    });
  } catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
});
module.exports = router;
