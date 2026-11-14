-- ISHEN schema v2.  If you ran the earlier version, first run:  DROP DATABASE ishen_db;
CREATE DATABASE IF NOT EXISTS ishen_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ishen_db;

CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('admin') NOT NULL DEFAULT 'admin',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(60) PRIMARY KEY,
  setting_value VARCHAR(255) NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- unit_cost = CURRENT price per unit (ml / pcs). Changing it never touches old orders.
CREATE TABLE IF NOT EXISTS materials (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  category ENUM('Perfume Oil','premix','Alcohol','Bottles','Stickers','Small-Bottles','Small-Stickers','Potli','Boxes','Other') NOT NULL,
  unit VARCHAR(10) NOT NULL DEFAULT 'pcs',
  quantity DECIMAL(12,3) NOT NULL DEFAULT 0,
  unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0,
  supplier VARCHAR(120),
  low_stock_level DECIMAL(12,3) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_mat_cat (category), INDEX idx_mat_name (name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS material_transactions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  material_id INT NOT NULL,
  type ENUM('purchase','add','reduce','adjustment','usage') NOT NULL,
  quantity DECIMAL(12,3) NOT NULL,            -- signed
  unit_price DECIMAL(12,4) NULL,
  total_cost DECIMAL(12,2) NULL,
  supplier VARCHAR(120),
  balance_after DECIMAL(12,3) NOT NULL,
  notes VARCHAR(255),
  tx_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE CASCADE,
  INDEX idx_tx_mat (material_id, tx_date), INDEX idx_tx_type (type)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  sku VARCHAR(40) NOT NULL UNIQUE,
  size_ml DECIMAL(8,2) NOT NULL,
  selling_price DECIMAL(10,2) NOT NULL,
  image_url VARCHAR(500),
  description TEXT,
  stock_qty INT NOT NULL DEFAULT 0,
  low_stock_level INT NOT NULL DEFAULT 5,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_prod_name (name)
) ENGINE=InnoDB;

-- Formulation: how much of each material one bottle uses (oil ml, alcohol ml, bottle, cap, sticker, box...)
CREATE TABLE IF NOT EXISTS product_recipes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  product_id INT NOT NULL,
  material_id INT NOT NULL,
  quantity_per_bottle DECIMAL(10,3) NOT NULL,
  UNIQUE KEY uq_recipe (product_id, material_id),
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
  FOREIGN KEY (material_id) REFERENCES materials(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  phone VARCHAR(20) NOT NULL UNIQUE,
  address TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_no VARCHAR(40) NOT NULL UNIQUE,
  customer_id INT NOT NULL,
  order_date DATE NOT NULL,
  subtotal DECIMAL(12,2) NOT NULL,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(12,2) NOT NULL,
  total_cost DECIMAL(12,2) NOT NULL,           -- snapshot at order time
  profit DECIMAL(12,2) NOT NULL,
  payment_status ENUM('Unpaid','Partial','Paid') NOT NULL DEFAULT 'Unpaid',
  amount_paid DECIMAL(12,2) NOT NULL DEFAULT 0,
  order_status ENUM('Pending','Processing','Shipped','Delivered','Cancelled') NOT NULL DEFAULT 'Pending',
  stock_deducted TINYINT(1) NOT NULL DEFAULT 0, -- prevents duplicate deduction
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  INDEX idx_order_date (order_date), INDEX idx_order_status (order_status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NOT NULL,
  product_name VARCHAR(120) NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  unit_cost DECIMAL(10,2) NOT NULL,            -- cost snapshot, never recalculated
  line_total DECIMAL(12,2) NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expenses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  category ENUM('Raw Material','Packaging','Shipping','Marketing','Miscellaneous') NOT NULL,
  description VARCHAR(255),
  amount DECIMAL(12,2) NOT NULL,
  expense_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_exp_date (expense_date)
) ENGINE=InnoDB;

-- ---------- Starter data (edit prices in the app) ----------
INSERT INTO settings (setting_key, setting_value) VALUES
 ('business_name','ISHEN'),('business_phone',''),('business_address',''),('invoice_footer','Thank you for choosing ISHEN');

INSERT INTO materials (name, category, unit, quantity, unit_cost, supplier, low_stock_level) VALUES
 ('Perfume Oil - Premium','Perfume Oil','ml',1000,1.0000,'Kannauj Attar House',200),
 ('Perfumer Alcohol','Alcohol','ml',5000,0.3000,'Local supplier',1000),
 ('Bottle + Cap + Sticker','Bottles','pcs',300,45.0000,'Mumbai Packaging Co',50),
 ('Gift Box','Boxes','pcs',300,22.0000,'Mumbai Packaging Co',50);

INSERT INTO products (name, sku, size_ml, selling_price, stock_qty) VALUES
 ('ISHEN Noir 50ml','ISH-NOIR-50',50,899,0),
 ('ISHEN Bloom 30ml','ISH-BLOOM-30',30,599,0);

INSERT INTO product_recipes (product_id, material_id, quantity_per_bottle) VALUES
 (1,1,10),(1,2,40),(1,3,1),(1,4,1),
 (2,1,6),(2,2,24),(2,3,1),(2,4,1);
-- Oil is stored PER ML (Rs 100 per 100ml = Rs 1.00/ml).
-- Noir 50ml cost = 10x1.00 + 40x0.30 + 45 + 22 = Rs 89.00 -> sells 899 -> profit Rs 810 (90.1%)
