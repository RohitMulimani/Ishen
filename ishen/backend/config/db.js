
<<<<<<< HEAD:ishen/backend/config/db.js
const fs = require('fs');
const path = require('path');

=======
>>>>>>> c2d96b0 (Add bank balance tracking):backend/config/db.js
const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT || 4000),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'ishen_db',

  ssl: {
<<<<<<< HEAD:ishen/backend/config/db.js
  ca: fs.readFileSync(
    path.join(__dirname, '../certs/tidb-ca.pem')
  ),
  minVersion: 'TLSv1.2'
},
=======
    minVersion: 'TLSv1.2'
  },

  waitForConnections: true,
  connectionLimit: 10,
  decimalNumbers: true
>>>>>>> c2d96b0 (Add bank balance tracking):backend/config/db.js
});

// Used for inventory, production and order operations (all-or-nothing)
async function withTransaction(fn) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { pool, withTransaction };
