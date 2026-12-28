require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const { pool } = require('./config/db');
const requireAdmin = require('./middleware/auth');

if (!process.env.JWT_SECRET) { console.error('JWT_SECRET missing in .env'); process.exit(1); }

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Public routes
app.use('/api/auth', require('./routes/authRoutes'));
app.get('/api/health', async (req, res) => {
  try { await pool.query('SELECT 1'); res.json({ status: 'ok', database: 'connected' }); }
  catch (e) { res.status(500).json({ status: 'error', database: e.message }); }
});

// Every /api route registered below this line requires a valid admin JWT
app.use('/api', requireAdmin);
app.use('/api/materials', require('./routes/materials'));
app.use('/api/products', require('./routes/products'));
app.use('/api/partners', require('./routes/partners'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/expenses', require('./routes/expenses'));
app.use('/api/bank', require('./routes/bank'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/profit', require('./routes/profit'));

// Frontend is served by this same server: open http://localhost:5000
app.use(express.static(path.join(__dirname, '..', 'frontend')));

app.use((err, req, res, next) => { console.error(err); res.status(500).json({ message: 'Server error' }); });

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log('ISHEN server running on http://localhost:' + PORT));
