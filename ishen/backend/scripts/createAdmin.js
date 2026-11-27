// Run once:  npm run create-admin
require('dotenv').config();
const bcrypt = require('bcrypt');
const { pool } = require('../config/db');

(async () => {
  const username = process.env.ADMIN_USERNAME;
  const password = process.env.ADMIN_PASSWORD;
  if (!username || !password) { console.error('Set ADMIN_USERNAME and ADMIN_PASSWORD in .env'); process.exit(1); }
  const hash = await bcrypt.hash(password, 12);
  await pool.query(
    `INSERT INTO users (username, password_hash, role) VALUES (?, ?, 'admin')
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)`, [username, hash]);
  console.log('Admin "' + username + '" is ready. You can now log in.');
  process.exit(0);
})().catch(e => { console.error('Failed:', e.message); process.exit(1); });
