const router = require('express').Router();
const { pool } = require('../config/db');
const KEYS = ['business_name', 'business_phone', 'business_address', 'invoice_footer'];
const wrap = fn => (req, res) => fn(req, res).catch(e => { console.error(e); res.status(500).json({ message: 'Server error' }); });

router.get('/', wrap(async (req, res) => {
  const [rows] = await pool.query('SELECT setting_key, setting_value FROM settings');
  res.json(Object.fromEntries(rows.map(r => [r.setting_key, r.setting_value])));
}));
router.put('/', wrap(async (req, res) => {
  const entries = Object.entries(req.body || {}).filter(([k]) => KEYS.includes(k));
  if (!entries.length) return res.status(400).json({ message: 'No valid settings supplied' });
  if (req.body.business_name !== undefined && !String(req.body.business_name).trim()) return res.status(400).json({ message: 'Business name cannot be empty' });
  for (const [k, v] of entries)
    await pool.query('INSERT INTO settings (setting_key, setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)', [k, String(v).slice(0, 255)]);
  res.json({ message: 'Settings saved' });
}));
module.exports = router;
