// Live manufacturing cost per bottle = sum(recipe qty x CURRENT material price).
// Orders copy this number into order_items.unit_cost, so old orders never change.
const COST_SQL = `(SELECT COALESCE(SUM(r.quantity_per_bottle * m.unit_cost),0)
  FROM product_recipes r JOIN materials m ON m.id = r.material_id WHERE r.product_id = p.id)`;

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function withProfit(p) {
  const cost = round2(p.manufacturing_cost);
  const profit = round2(p.selling_price - cost);
  return { ...p, manufacturing_cost: cost, profit_per_bottle: profit,
    profit_margin: p.selling_price > 0 ? round2(profit / p.selling_price * 100) : 0 };
}

module.exports = { COST_SQL, round2, withProfit };
