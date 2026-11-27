
const router = require('express').Router();
const { pool } = require('../config/db');

// GET: All partners with their individual statistics
router.get('/', async (req, res) => {
    try {
        const [partners] = await pool.query(`
            SELECT
                p.id,
                p.name,
                p.created_at,

                COUNT(DISTINCT CASE
                    WHEN o.order_status <> 'Cancelled' THEN o.id
                END) AS total_orders,

                COALESCE(SUM(CASE
                    WHEN o.order_status <> 'Cancelled'
                    THEN oi.quantity ELSE 0
                END), 0) AS total_bottles,

                COALESCE(SUM(CASE
                    WHEN o.order_status <> 'Cancelled'
                    THEN oi.line_total ELSE 0
                END), 0) AS total_sales,

                COALESCE(SUM(CASE
                    WHEN o.order_status <> 'Cancelled'
                    THEN oi.partner_credit ELSE 0
                END), 0) AS total_credit

            FROM partners p
            LEFT JOIN orders o ON o.partner_id = p.id
            LEFT JOIN order_items oi ON oi.order_id = o.id
            GROUP BY p.id, p.name, p.created_at
            ORDER BY p.created_at DESC
        `);

        res.json(partners);

    } catch (error) {
        console.error('GET PARTNERS ERROR:', error);
        res.status(500).json({
            message: 'Failed to fetch partners'
        });
    }
});


// POST: Add new partner
router.post('/', async (req, res) => {
    try {
        const name = String(req.body.name || '').trim();

        if (!name) {
            return res.status(400).json({
                message: 'Partner name is required'
            });
        }

        if (name.length > 150) {
            return res.status(400).json({
                message: 'Partner name is too long'
            });
        }

        const [result] = await pool.query(
            'INSERT INTO partners (name) VALUES (?)',
            [name]
        );

        res.status(201).json({
            message: 'Partner added successfully',
            id: result.insertId,
            name
        });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                message: 'This partner already exists'
            });
        }

        console.error('ADD PARTNER ERROR:', error);

        res.status(500).json({
            message: 'Failed to add partner'
        });
    }
});

module.exports = router;
