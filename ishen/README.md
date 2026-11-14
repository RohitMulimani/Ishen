# ISHEN Perfume Business Manager
Node.js + Express + MySQL backend, vanilla HTML/CSS/JS frontend (served by the same server).

## 1. Install
- Node.js LTS (nodejs.org) and MySQL Server + Workbench.

## 2. Database
Open `database/database.sql` in MySQL Workbench and run it (lightning icon).
Starting over later? Run `DROP DATABASE ishen_db;` first, then the file again.

## 3. Configure
In `backend/`, copy `.env.example` to `.env` and fill in:
`DB_PASSWORD` (your MySQL password), `JWT_SECRET` (any long random text), `ADMIN_USERNAME`, `ADMIN_PASSWORD`.

## 4. Run (VS Code: Terminal > New Terminal)
```
cd backend
npm install
npm run create-admin
npm start
```
Open **http://localhost:5000** and sign in with the admin username/password from `.env`.
Check the database link at http://localhost:5000/api/health.

## Using it
- **Inventory**: Purchase = add stock + set new price. Price = change price only. Oil can be entered per 100ml.
- **Products**: each product has a recipe (materials per bottle). Cost = recipe x current material prices.
- **Add Stock** on a product adds finished bottles and (optionally) deducts recipe materials.
- **Orders**: cost is copied into each order when created, so later price changes never alter old profit.
  Stock is deducted once when status becomes Processing/Shipped/Delivered, and restored if set back to Pending/Cancelled.
- **Profit Calculator**: what-if tool plus profit reports. Net profit subtracts operating expenses only
  (Shipping, Marketing, Miscellaneous); Raw Material/Packaging are already inside order costs.

## Troubleshooting
- `ER_ACCESS_DENIED_ERROR`: wrong DB_PASSWORD in .env.
- `ER_BAD_DB_ERROR`: run database.sql first.
- `EADDRINUSE`: change PORT in .env.
- bcrypt install fails: `npm uninstall bcrypt`, `npm install bcryptjs`, then change `require('bcrypt')` to `require('bcryptjs')` in `controllers/authController.js` and `scripts/createAdmin.js`.
- Charts blank: the page loads Chart.js from the internet; check your connection.
- "Invalid or expired token": sign in again (tokens last 8 hours).
