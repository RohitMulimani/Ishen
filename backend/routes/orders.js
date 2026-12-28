
const router = require('express').Router();
const { pool, withTransaction } = require('../config/db');
const { COST_SQL, round2 } = require('../services/costing');

const num = v => (v === '' || v == null ? NaN : Number(v));
const fail = (status, message) => Object.assign(new Error(message), { status });

const wrap = fn => (req, res) => fn(req, res).catch(e => {
    console.error(e);
    res.status(e.status || 500).json({
        message: e.status ? e.message : 'Server error'
    });
});

const DEDUCT = ['Processing', 'Shipped', 'Delivered'];
const STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];


// Partner validation
async function getPartnerId(conn, value) {
    if (value === '' || value == null) return null;

    const id = Number(value);

    if (!Number.isInteger(id) || id <= 0) {
        throw fail(400, 'Invalid partner');
    }

    const [[partner]] = await conn.query(
        'SELECT id FROM partners WHERE id = ?',
        [id]
    );

    if (!partner) throw fail(400, 'Partner not found');

    return id;
}


// Stock management
async function syncStock(conn, orderId, status) {
    const [[o]] = await conn.query(
        'SELECT stock_deducted FROM orders WHERE id = ? FOR UPDATE',
        [orderId]
    );

    const [items] = await conn.query(
        'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
        [orderId]
    );

    if (DEDUCT.includes(status) && !o.stock_deducted) {
        for (const it of items) {
            const [[p]] = await conn.query(
                'SELECT name, stock_qty FROM products WHERE id = ? FOR UPDATE',
                [it.product_id]
            );

            if (!p) throw fail(400, 'Product not found');

            if (p.stock_qty < it.quantity) {
                throw fail(
                    400,
                    `Not enough stock for ${p.name} (have ${p.stock_qty}, need ${it.quantity})`
                );
            }

            await conn.query(
                'UPDATE products SET stock_qty = stock_qty - ? WHERE id = ?',
                [it.quantity, it.product_id]
            );
        }

        await conn.query(
            'UPDATE orders SET stock_deducted = 1 WHERE id = ?',
            [orderId]
        );

    } else if (!DEDUCT.includes(status) && o.stock_deducted) {
        for (const it of items) {
            await conn.query(
                'UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?',
                [it.quantity, it.product_id]
            );
        }

        await conn.query(
            'UPDATE orders SET stock_deducted = 0 WHERE id = ?',
            [orderId]
        );
    }
}


// Prepare order items and calculate partner credit
async function prepareItems(conn, items, partnerId) {
    let subtotal = 0;
    let cost = 0;

    const lines = [];

    for (const it of items) {
        const q = num(it.quantity);

        if (!Number.isInteger(q) || q <= 0) {
            throw fail(400, 'Quantity must be a whole number > 0');
        }

        const [[p]] = await conn.query(
            `SELECT p.*, ${COST_SQL} AS cost
             FROM products p WHERE p.id = ?`,
            [it.product_id]
        );

        if (!p) throw fail(400, 'Product not found');

        const price = it.unit_price != null && it.unit_price !== ''
            ? num(it.unit_price)
            : Number(p.selling_price);

        if (!(price >= 0)) {
            throw fail(400, 'Invalid selling price');
        }

        const uc = round2(p.cost);

        let wholesalePrice = null;
        let partnerCredit = 0;

        if (partnerId !== null) {
            if (p.wholesale_price == null) {
                throw fail(
                    400,
                    `Please set wholesale price for ${p.name} first`
                );
            }

            wholesalePrice = round2(Number(p.wholesale_price));

            partnerCredit = round2(
    Math.max(price - wholesalePrice, 0) * q
);
        }

        subtotal += price * q;
        cost += uc * q;

        lines.push({
            product_id: p.id,
            product_name: p.name,
            quantity: q,
            unit_price: price,
            unit_cost: uc,
            line_total: round2(price * q),
            wholesale_price_snapshot: wholesalePrice,
            partner_credit: partnerCredit
        });
    }

    return {
        subtotal: round2(subtotal),
        cost: round2(cost),
        lines
    };
}


// GET all orders
router.get('/', wrap(async (req, res) => {
    const where = [];
    const args = [];

    if (req.query.status) {
        where.push('o.order_status = ?');
        args.push(req.query.status);
    }

    if (req.query.payment) {
        where.push('o.payment_status = ?');
        args.push(req.query.payment);
    }

    if (req.query.search) {
        where.push(
            '(o.order_no LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)'
        );
        args.push(...Array(3).fill(`%${req.query.search}%`));
    }

    if (req.query.from) {
        where.push('o.order_date >= ?');
        args.push(req.query.from);
    }

    if (req.query.to) {
        where.push('o.order_date <= ?');
        args.push(req.query.to);
    }

    const [rows] = await pool.query(`
        SELECT o.*, c.name AS customer_name, c.phone,
               p.name AS partner_name
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        LEFT JOIN partners p ON p.id = o.partner_id
        ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
        ORDER BY o.order_date DESC, o.id DESC
        LIMIT 500
    `, args);

    res.json(rows);
}));


// GET one complete order
router.get('/:id', wrap(async (req, res) => {
    const [[o]] = await pool.query(`
        SELECT o.*, c.name AS customer_name,
               c.phone, c.address, p.name AS partner_name
        FROM orders o
        JOIN customers c ON c.id = o.customer_id
        LEFT JOIN partners p ON p.id = o.partner_id
        WHERE o.id = ?
    `, [req.params.id]);

    if (!o) throw fail(404, 'Order not found');

    const [items] = await pool.query(
        'SELECT * FROM order_items WHERE order_id = ?',
        [o.id]
    );

    const [s] = await pool.query(
        'SELECT setting_key, setting_value FROM settings'
    );

    res.json({
        ...o,
        items,
        settings: Object.fromEntries(
            s.map(r => [r.setting_key, r.setting_value])
        )
    });
}));


// CREATE ORDER
router.post('/', wrap(async (req, res) => {
    const b = req.body;

    if (!b.customer_name || !String(b.customer_name).trim()) {
        throw fail(400, 'Customer name is required');
    }

    if (!Array.isArray(b.items) || !b.items.length) {
        throw fail(400, 'Add at least one product');
    }

    const discount = num(b.discount) || 0;
    const status = b.order_status || 'Pending';
    const pay = b.payment_status || 'Unpaid';

    if (!STATUSES.includes(status)) {
        throw fail(400, 'Invalid order status');
    }

    if (!['Paid', 'Unpaid', 'Partial'].includes(pay)) {
        throw fail(400, 'Invalid payment status');
    }

    const id = await withTransaction(async conn => {
        const partnerId = await getPartnerId(conn, b.partner_id);

        const prepared = await prepareItems(
            conn,
            b.items,
            partnerId
        );

        const { subtotal, cost, lines } = prepared;

        if (discount < 0 || discount > subtotal) {
            throw fail(400, 'Discount cannot exceed subtotal');
        }

        const total = round2(subtotal - discount);

        const paid = pay === 'Paid'
            ? total
            : pay === 'Unpaid'
                ? 0
                : num(b.amount_paid);

        if (!(paid >= 0) || paid > total) {
            throw fail(400, 'Invalid amount paid');
        }

        const phone = String(b.customer_phone || '').trim() || null;
        let customerId;

        if (phone) {
            const [result] = await conn.query(`
                INSERT INTO customers (name, phone, address)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE
                id = LAST_INSERT_ID(id),
                name = VALUES(name),
                address = COALESCE(VALUES(address), address)
            `, [
                b.customer_name.trim(),
                phone,
                b.customer_address || null
            ]);

            customerId = result.insertId;

        } else {
            const [result] = await conn.query(`
                INSERT INTO customers (name, phone, address)
                VALUES (?, NULL, ?)
            `, [
                b.customer_name.trim(),
                b.customer_address || null
            ]);

            customerId = result.insertId;
        }

        const [r] = await conn.query(`
            INSERT INTO orders (
                order_no, customer_id, partner_id, order_date,
                subtotal, discount, total_amount,
                total_cost, profit, payment_status,
                amount_paid, order_status, notes
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)
        `, [
            'TMP-' + Date.now(),
            customerId,
            partnerId,
            b.order_date || new Date().toISOString().slice(0, 10),
            subtotal,
            discount,
            total,
            cost,
            round2(total - cost),
            pay,
            paid,
            b.notes || null
        ]);

        const orderId = r.insertId;

        // Save payment in Bank Balance tracker
await conn.query(`
    INSERT INTO bank_order_payments (order_id, amount)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE amount = VALUES(amount)
`, [orderId, round2(paid)]);

        await conn.query(
            'UPDATE orders SET order_no = ? WHERE id = ?',
            [
                `ISH-${new Date().getFullYear()}-${String(orderId).padStart(5, '0')}`,
                orderId
            ]
        );

        for (const l of lines) {
            await conn.query(`
                INSERT INTO order_items (
                    order_id, product_id, product_name,
                    quantity, unit_price, unit_cost, line_total,
                    wholesale_price_snapshot, partner_credit
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                orderId,
                l.product_id,
                l.product_name,
                l.quantity,
                l.unit_price,
                l.unit_cost,
                l.line_total,
                l.wholesale_price_snapshot,
                l.partner_credit
            ]);
        }

        if (status !== 'Pending') {
            await syncStock(conn, orderId, status);

            await conn.query(
                'UPDATE orders SET order_status = ? WHERE id = ?',
                [status, orderId]
            );
        }

        return orderId;
    });

    res.status(201).json({ id });
}));


// UPDATE ORDER STATUS
router.put('/:id/status', wrap(async (req, res) => {
    const status = req.body.order_status;

    if (!STATUSES.includes(status)) {
        throw fail(400, 'Invalid order status');
    }

    await withTransaction(async conn => {
        const [[o]] = await conn.query(
            'SELECT id FROM orders WHERE id = ? FOR UPDATE',
            [req.params.id]
        );

        if (!o) throw fail(404, 'Order not found');

        await syncStock(conn, o.id, status);

        await conn.query(
            'UPDATE orders SET order_status = ? WHERE id = ?',
            [status, o.id]
        );
    });

    res.json({ message: 'Status updated' });
}));



// UPDATE PAYMENT
router.put('/:id/payment', wrap(async (req, res) => {
    await withTransaction(async conn => {
        const [[o]] = await conn.query(
            'SELECT total_amount FROM orders WHERE id = ? FOR UPDATE',
            [req.params.id]
        );

        if (!o) throw fail(404, 'Order not found');

        const st = req.body.payment_status;

        if (!['Paid', 'Unpaid', 'Partial'].includes(st)) {
            throw fail(400, 'Invalid payment status');
        }

        const paid = st === 'Paid'
            ? Number(o.total_amount)
            : st === 'Unpaid'
                ? 0
                : num(req.body.amount_paid);

        if (!(paid >= 0) || paid > Number(o.total_amount)) {
            throw fail(400, 'Invalid amount paid');
        }

        await conn.query(
            'UPDATE orders SET payment_status = ?, amount_paid = ? WHERE id = ?',
            [st, paid, req.params.id]
        );

        await conn.query(`
            INSERT INTO bank_order_payments (order_id, amount)
            VALUES (?, ?)
            ON DUPLICATE KEY UPDATE amount = VALUES(amount)
        `, [req.params.id, round2(paid)]);
    });

    res.json({ message: 'Payment updated' });
}));


// EDIT ORDER
router.put('/:id', wrap(async (req, res) => {
    const b = req.body;
    const id = req.params.id;

    if (!b.customer_name || !String(b.customer_name).trim()) {
        throw fail(400, 'Customer name is required');
    }

    if (!Array.isArray(b.items) || !b.items.length) {
        throw fail(400, 'Add at least one product');
    }

    const status = b.order_status || 'Pending';
    const pay = b.payment_status || 'Unpaid';
    const discount = num(b.discount) || 0;

    if (!STATUSES.includes(status)) {
        throw fail(400, 'Invalid order status');
    }

    if (!['Paid', 'Unpaid', 'Partial'].includes(pay)) {
        throw fail(400, 'Invalid payment status');
    }

    await withTransaction(async conn => {
        const [[o]] = await conn.query(
            'SELECT * FROM orders WHERE id = ? FOR UPDATE',
            [id]
        );

        if (!o) throw fail(404, 'Order not found');

        const partnerId = await getPartnerId(conn, b.partner_id);

        // Restore previous stock before replacing items
        if (o.stock_deducted) {
            const [oldItems] = await conn.query(
                'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
                [id]
            );

            for (const it of oldItems) {
                await conn.query(
                    'UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?',
                    [it.quantity, it.product_id]
                );
            }

            await conn.query(
                'UPDATE orders SET stock_deducted = 0 WHERE id = ?',
                [id]
            );
        }

        const prepared = await prepareItems(
            conn,
            b.items,
            partnerId
        );

        const { subtotal, cost, lines } = prepared;

        if (discount < 0 || discount > subtotal) {
            throw fail(400, 'Invalid discount');
        }

        const total = round2(subtotal - discount);

        const paid = pay === 'Paid'
            ? total
            : pay === 'Unpaid'
                ? 0
                : num(b.amount_paid);

        if (!(paid >= 0) || paid > total) {
            throw fail(400, 'Invalid amount paid');
        }

        await conn.query(
            'UPDATE customers SET name = ? WHERE id = ?',
            [b.customer_name.trim(), o.customer_id]
        );

        // Replace old items and their old credit
        await conn.query(
            'DELETE FROM order_items WHERE order_id = ?',
            [id]
        );

        for (const l of lines) {
            await conn.query(`
                INSERT INTO order_items (
                    order_id, product_id, product_name,
                    quantity, unit_price, unit_cost, line_total,
                    wholesale_price_snapshot, partner_credit
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `, [
                id,
                l.product_id,
                l.product_name,
                l.quantity,
                l.unit_price,
                l.unit_cost,
                l.line_total,
                l.wholesale_price_snapshot,
                l.partner_credit
            ]);
        }

        await conn.query(`
            UPDATE orders SET
                partner_id = ?,
                subtotal = ?,
                discount = ?,
                total_amount = ?,
                total_cost = ?,
                profit = ?,
                payment_status = ?,
                amount_paid = ?,
                order_status = ?,
                notes = ?
            WHERE id = ?
        `, [
            partnerId,
            subtotal,
            discount,
            total,
            cost,
            round2(total - cost),
            pay,
            paid,
            status,
            b.notes || null,
            id
        ]);

        await syncStock(conn, id, status);
        // Update Bank Balance payment record
await conn.query(`
    INSERT INTO bank_order_payments (order_id, amount)
    VALUES (?, ?)
    ON DUPLICATE KEY UPDATE amount = VALUES(amount)
`, [id, round2(paid)]);
    });

    res.json({ message: 'Order updated successfully' });
}));


// DELETE ORDER
router.delete('/:id', wrap(async (req, res) => {
    await withTransaction(async conn => {
        const [[o]] = await conn.query(
            'SELECT id, stock_deducted FROM orders WHERE id = ? FOR UPDATE',
            [req.params.id]
        );

        if (!o) throw fail(404, 'Order not found');

        if (o.stock_deducted) {
            const [items] = await conn.query(
                'SELECT product_id, quantity FROM order_items WHERE order_id = ?',
                [o.id]
            );

            for (const it of items) {
                await conn.query(
                    'UPDATE products SET stock_qty = stock_qty + ? WHERE id = ?',
                    [it.quantity, it.product_id]
                );
            }
        }

        // Deleting items removes their partner credit automatically
        await conn.query(
            'DELETE FROM order_items WHERE order_id = ?',
            [o.id]
        );

        await conn.query(
            'DELETE FROM orders WHERE id = ?',
            [o.id]
        );
    });

    res.json({ message: 'Order deleted successfully' });
}));


module.exports = router;
