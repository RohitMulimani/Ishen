const $ = s => document.querySelector(s), view = $('#view');
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const today = () => new Date().toISOString().slice(0, 10);
const CATS = ['Perfume Oil','premix','Alcohol','Bottles','Stickers','Small-Bottles','Small-Stickers','Potli','Boxes','Other'];
const opts = (l, v) => l.map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}" ${String(a) === String(v) ? 'selected' : ''}>${esc(b)}</option>`; }).join('');
const fld = (n, l, v = '', t = 'text', x = '') => `<label>${l}<input name="${n}" type="${t}" value="${esc(v)}" ${x}></label>`;
const sel = (n, l, o, v) => `<label>${l}<select name="${n}">${opts(o, v)}</select></label>`;
const bdg = s => `<span class="bdg ${esc(s)}">${esc(s)}</span>`;
const form = f => Object.fromEntries(new FormData(f));
const table = (cols, rows) => rows.length ? `<div class="tw"><table><tr>${cols.map(c => `<th>${c[0]}</th>`).join('')}</tr>${rows.map(r => `<tr>${cols.map(c => `<td>${c[1](r)}</td>`).join('')}</tr>`).join('')}</table></div>` : '<p class="muted">Nothing here yet.</p>';
function toast(m, e) { const t = document.createElement('div'); t.className = 'toast' + (e ? ' err' : ''); t.textContent = m; $('#toasts').append(t); setTimeout(() => t.remove(), 3500); }

async function api(p, o = {}) {
  const r = await fetch('/api' + p, { method: o.method || 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + localStorage.getItem('token') }, body: o.body ? JSON.stringify(o.body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401 && /Authentication|expired|Invalid or/.test(d.message || '')) { logout(); throw new Error(d.message || 'Please sign in'); }
  if (!r.ok) throw new Error(d.message || 'Request failed');
  return d;
}
function modal(title, html, onSubmit, btn = 'Save') {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<form class="box"><h3>${title}</h3>${html}<div class="row"><button type="button" class="btn ghost" data-x>Close</button>${onSubmit ? `<button class="btn">${btn}</button>` : ''}</div></form>`;
  document.body.append(m); const f = m.firstChild;
  m.querySelector('[data-x]').onclick = () => m.remove();
  f.onsubmit = async e => { e.preventDefault(); if (!onSubmit) return; try { await onSubmit(f); m.remove(); } catch (x) { toast(x.message, 1); } };
  return f;
}
const ask = async (msg, fn) => { if (confirm(msg)) try { await fn(); } catch (e) { toast(e.message, 1); } };
const dlg = (...a) => modal(...a);

/* ---------- auth & routing ---------- */
<<<<<<< HEAD:ishen/frontend/js/app.js
const PAGES = { dashboard: 'Dashboard', inventory: 'Inventory', products: 'Products', orders: 'Orders',partners: 'Partners', calculator: 'Profit Calculator', expenses: 'Expenses' };
=======
const PAGES = { dashboard: 'Dashboard', inventory: 'Inventory', products: 'Products', orders: 'Orders',partners: 'Partners', calculator: 'Profit Calculator', expenses: 'Expenses', bank: 'Bank Balance'};
>>>>>>> c2d96b0 (Add bank balance tracking):frontend/js/app.js
$('#nav').innerHTML = Object.entries(PAGES).map(([k, v]) => `<a href="#${k}" data-p="${k}">${v}</a>`).join('');
function logout() { localStorage.removeItem('token'); $('#app').hidden = true; $('#login').hidden = false; }
$('#out').onclick = logout; $('#burger').onclick = () => $('#side').classList.toggle('open');
$('#lf').onsubmit = async e => {
  e.preventDefault(); $('#le').textContent = '';
  try { const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form(e.target)) }); const d = await r.json(); if (!r.ok) throw new Error(d.message); localStorage.setItem('token', d.token); localStorage.setItem('user', d.user.username); start(); }
  catch (x) { $('#le').textContent = x.message; }
};
async function go() {
  const p = PAGES[location.hash.slice(1)] ? location.hash.slice(1) : 'dashboard';
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('on', a.dataset.p === p)); $('#side').classList.remove('open');
  view.innerHTML = '<p class="muted">Loading…</p>';
  try { await pages[p](); } catch (e) { view.innerHTML = `<p class="err">${esc(e.message)}</p>`; }
}
function start() { if (!localStorage.getItem('token')) return; $('#login').hidden = true; $('#app').hidden = false; $('#who').textContent = 'Signed in as ' + localStorage.getItem('user'); go(); }
window.onhashchange = () => localStorage.getItem('token') && go();


/* ---------- dashboard ---------- */
const pages = {};

pages.dashboard = async () => {
  const d = await api('/dashboard');
  const partnerData = await api('/partners');

  const c = [
    ['Products', d.total_products],
    ['Orders', d.total_orders],
    ['Pending Orders', d.pending_orders],
    ['Revenue', inr(d.total_revenue)],
    ['Expenses', inr(d.total_expenses)],
    ['Gross Profit', inr(d.gross_profit)],
    ['Net Profit', inr(d.net_profit)],
    ['Inventory Value', inr(d.inventory_value)]
  ];

  const low = [
    ...d.low_stock.materials.map(m => `${esc(m.name)}: ${m.quantity} ${esc(m.unit)}`),
    ...d.low_stock.products.map(p => `${esc(p.name)}: ${p.stock_qty} bottles`)
  ];

  view.innerHTML = `
    <div class="head"><h2>Dashboard</h2></div>
    <div class="cards">
      ${c.map(x => `<div class="card"><small>${x[0]}</small><b>${x[1]}</b></div>`).join('')}
    </div>

    <div class="grid">
      
<div class="card">
  <h4>Monthly Sales & Profit</h4>
  <div style="position:relative; height:300px; width:100%;">
    <canvas id="ch"></canvas>
  </div>
</div>

      </div>

      <div class="card">
        <h4>Low Stock Alerts</h4>
        ${low.length ? low.map(l => `<p>⚠ ${l}</p>`).join('') : '<p class="muted">All stock levels are fine.</p>'}

        <h4>Best Sellers</h4>
        ${d.best_sellers.map(b => `<p>${esc(b.product_name)} — ${b.qty} sold</p>`).join('') || '<p class="muted">No sales yet.</p>'}
      </div>
    </div>

    <h4>Partner Credits</h4>

<div class="cards">
  ${partnerData.map(p => `
    <div class="card">
      <small>${esc(p.name)}</small>
      <b>${inr(p.total_credit)}</b>
      <small>
        ${Number(p.total_bottles || 0)} bottles sold
      </small>
    </div>
  `).join('') || '<p class="muted">No partners added yet.</p>'}
</div>

    <h4>Recent Orders</h4>
    ${table([
      ['Order', r => esc(r.order_no)],
      ['Customer', r => esc(r.customer_name)],
      ['Total', r => inr(r.total_amount)],
      ['Profit', r => inr(r.profit)],
      ['Status', r => bdg(r.order_status)]
    ], d.recent_orders)}
  `;

 
if (window.Chart) {
  new Chart($('#ch'), {
    type: 'bar',
    data: {
      labels: d.monthly_sales.map(m => m.month),
      datasets: [
        {
          label: 'Sales',
          data: d.monthly_sales.map(m => m.sales),
          backgroundColor: '#c9a24a'
        },
        {
          label: 'Gross Profit',
          data: d.monthly_sales.map(m => m.profit),
          backgroundColor: '#6fcf97'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          labels: { color: '#ccc' }
        }
      },
      scales: {
        x: {
          ticks: { color: '#999' }
        },
        y: {
          beginAtZero: true,
          ticks: { color: '#999' }
        }
      }
    }
  });
}
}

/* ---------- partners ---------- */

pages.partners = async () => {
  view.innerHTML = `
    <div class="head">
      <h2>Partners</h2>
      <button class="btn" id="addPartner">+ Add Partner</button>
    </div>
    <div id="partnerList"></div>
  `;

  let partners = [];

  const load = async () => {
    partners = await api('/partners');

    $('#partnerList').innerHTML = partners.length
      ? `<div class="cards">
          ${partners.map(p => `
            <div class="card">
              <h3>${esc(p.name)}</h3>
              <div class="grid">
                <div>
                  <small>Total Orders</small>
                  <b>${Number(p.total_orders || 0)}</b>
                </div>
                <div>
                  <small>Total Bottles Sold</small>
                  <b>${Number(p.total_bottles || 0)}</b>
                </div>
                <div>
                  <small>Total Sales</small>
                  <b>${inr(p.total_sales)}</b>
                </div>
                <div>
                  <small>Total Credit Earned</small>
                  <b>${inr(p.total_credit)}</b>
                </div>
              </div>
            </div>
          `).join('')}
        </div>`
      : '<p class="muted">No partners added yet.</p>';
  };

  $('#addPartner').onclick = () => {
    dlg(
      'Add Partner',
      fld('name', 'Partner Name', '', 'text', 'required maxlength="150"'),
      async f => {
        const d = form(f);
        await api('/partners', {
          method: 'POST',
          body: { name: d.name }
        });
        toast('Partner added successfully');
        load();
      }
    );
  };

  await load();
};

/* ---------- inventory ---------- */
pages.inventory = async () => {
  view.innerHTML = `<div class="head"><h2>Inventory</h2><div><button class="btn ghost" id="ph">Purchase History</button> <button class="btn" id="add">+ Add Material</button></div></div>
  <div class="filters"><input id="q" placeholder="Search…"><select id="cat"><option value="">All categories</option>${opts(CATS)}</select><label class="chk"><input type="checkbox" id="low"> Low stock only</label></div><div id="tbl"></div>`;
  let rows = [];
  const priceFields = (m = {}) => { const per = m.unit === 'ml' ? 100 : 1; return `<div class="two">${fld('price', 'Price (₹)', m.unit_cost != null ? +(m.unit_cost * per).toFixed(4) : '', 'number', 'step="0.0001" min="0" required')}${fld('per', 'for how many units? (100 = per 100ml)', per, 'number', 'min="1" step="any" required')}</div>`; };
  const unitCost = f => { const d = form(f); return +d.price / +d.per; };
  const matForm = m => { const f = dlg(m ? 'Edit Material' : 'Add Material', `${fld('name', 'Name', m?.name, 'text', 'required')}<div class="two">${sel('category', 'Category', CATS, m?.category)}${fld('unit', 'Unit (ml / pcs)', m?.unit || 'pcs', 'text', 'required')}</div>${priceFields(m || {})}<div class="two">${fld('supplier', 'Supplier', m?.supplier)}${fld('low_stock_level', 'Low stock level', m?.low_stock_level ?? 0, 'number', 'min="0" step="any"')}</div>`, async f => { const d = form(f); await api('/materials' + (m ? '/' + m.id : ''), { method: m ? 'PUT' : 'POST', body: { ...d, unit_cost: unitCost(f) } }); toast('Saved'); load(); }); };
  const act = {
    edit: matForm,
    del: m => ask(`Delete ${m.name}?`, async () => { await api('/materials/' + m.id, { method: 'DELETE' }); toast('Deleted'); load(); }),
    buy: m => dlg('Purchase: ' + m.name, `${fld('quantity', `Quantity (${m.unit})`, '', 'number', 'min="0.001" step="any" required')}${priceFields(m)}<div class="two">${fld('supplier', 'Supplier', m.supplier)}${fld('purchase_date', 'Date', today(), 'date', 'required')}</div>${fld('notes', 'Notes')}`, async f => { const d = form(f); await api(`/materials/${m.id}/purchase`, { method: 'POST', body: { quantity: d.quantity, unit_price: d.price, price_per: d.per, supplier: d.supplier, purchase_date: d.purchase_date, notes: d.notes } }); toast('Purchase recorded'); load(); }),
    price: m => dlg('Update price: ' + m.name, priceFields(m), async f => { const d = form(f); await api(`/materials/${m.id}/price`, { method: 'POST', body: { unit_price: d.price, price_per: d.per } }); toast('Price updated'); load(); }),
    adj: m => dlg('Adjust stock: ' + m.name, `${sel('type', 'Action', [['add', 'Add stock'], ['reduce', 'Reduce stock'], ['adjustment', 'Set to counted quantity']])}${fld('quantity', `Quantity (${m.unit})`, '', 'number', 'min="0" step="any" required')}${fld('notes', 'Reason')}`, async f => { await api(`/materials/${m.id}/adjust`, { method: 'POST', body: form(f) }); toast('Stock updated'); load(); }),
    hist: async m => { const h = await api(`/materials/${m.id}/history`); dlg('History: ' + m.name, table([['Date', r => String(r.tx_date).slice(0, 10)], ['Type', r => r.type], ['Qty', r => r.quantity], ['Price', r => r.unit_price != null ? inr(r.unit_price) : '-'], ['Balance', r => r.balance_after], ['Note', r => esc(r.notes)]], h)); }
  };
  const load = async () => {
    rows = await api('/materials?' + new URLSearchParams({ search: $('#q').value, category: $('#cat').value, low: $('#low').checked ? 1 : 0 }));
    $('#tbl').innerHTML = table([['Material', r => `${esc(r.name)}<br><small>${r.category}</small>`],['Stock', r => `${r.quantity} ${esc(r.unit)} ${r.is_low ? bdg('Low') : ''}`],['Current price', r => `${inr(r.unit_cost)}/${esc(r.unit)}${r.unit === 'ml' ? `<br><small>${inr(r.unit_cost * 100)} per 100ml</small>` : ''}`], ['Stock value', r => inr(r.stock_value)], ['Supplier', r => esc(r.supplier)],
    ['', r => `<div class="acts">${[['buy', 'Purchase'], ['price', 'Price'], ['adj', 'Adjust'], ['hist', 'History'], ['edit', 'Edit']].map(a => `<button class="btn sm ghost" data-a="${a[0]}" data-id="${r.id}">${a[1]}</button>`).join('')}<button class="btn sm danger" data-a="del" data-id="${r.id}">Delete</button></div>`]], rows);
  };
  $('#tbl').onclick = e => { const b = e.target.closest('[data-a]'); if (b) act[b.dataset.a](rows.find(r => r.id == b.dataset.id)); };
  $('#add').onclick = () => matForm(); $('#q').oninput = load; $('#cat').onchange = load; $('#low').onchange = load;
  $('#ph').onclick = async () => dlg('Purchase History', table([['Date', r => String(r.tx_date).slice(0, 10)], ['Material', r => esc(r.material_name)], ['Qty', r => `${r.quantity} ${esc(r.unit)}`], ['Price/unit', r => inr(r.unit_price)], ['Total', r => inr(r.total_cost)], ['Supplier', r => esc(r.supplier)]], await api('/materials/purchases')));
  load();
};

/* ---------- products ---------- */
pages.products = async () => {
  const mats = await api('/materials');
  view.innerHTML = `<div class="head"><h2>Products</h2><button class="btn" id="add">+ Add Product</button></div><div class="filters"><input id="q" placeholder="Search name or SKU…"></div><div id="tbl"></div>`;
  let rows = [];
  const recRow = (l = {}) => `<div class="rl" style="grid-template-columns:2fr 1fr auto"><select>${mats.map(m => `<option value="${m.id}" ${m.id == l.material_id ? 'selected' : ''}>${esc(m.name)} (${m.unit})</option>`).join('')}</select><input type="number" step="any" min="0.001" placeholder="Qty per bottle" value="${l.quantity_per_bottle ?? ''}"><button type="button" class="btn sm danger" data-rm>✕</button></div>`;
  const pform = async p => {
    const full = p ? await api('/products/' + p.id) : { recipe: [], is_active: 1 };
    const f = dlg(p ? 'Edit Product' : 'Add Product', `${fld('name', 'Perfume name', full.name, 'text', 'required')}<div class="two">${fld('sku', 'SKU', full.sku, 'text', 'required')}${fld('size_ml', 'Size (ml)', full.size_ml, 'number', 'step="any" min="1" required')}${fld('selling_price', 'Selling price (₹)', full.selling_price, 'number', 'step="0.01" min="0" required')}${fld('wholesale_price', 'Wholesale price (₹)', full.wholesale_price ?? '', 'number', 'step="0.01" min="0"')}${fld('stock_qty', 'Stock (bottles)', full.stock_qty ?? 0, 'number', 'min="0" step="1"')}${fld('low_stock_level', 'Low stock level', full.low_stock_level ?? 5, 'number', 'min="0"')}${sel('is_active', 'Status', [[1, 'Active'], [0, 'Inactive']], full.is_active)}</div>${fld('image_url', 'Image URL (optional)', full.image_url)}${fld('description', 'Description', full.description)}
      <h4 style="margin-top:1rem">Recipe (materials used per bottle)</h4><small>Add oil, alcohol, bottle+cap+sticker, box etc. Cost uses today's material prices.</small><div id="rec">${(full.recipe.length ? full.recipe : [{}]).map(recRow).join('')}</div><button type="button" class="btn sm ghost" id="addr">+ Add material</button>`,
      async f => { const d = form(f); const recipe = [...f.querySelectorAll('#rec .rl')].map(r => ({ material_id: r.querySelector('select').value, quantity_per_bottle: r.querySelector('input').value })); await api('/products' + (p ? '/' + p.id : ''), { method: p ? 'PUT' : 'POST', body: { ...d, recipe } }); toast('Saved'); load(); });
    f.querySelector('#addr').onclick = () => f.querySelector('#rec').insertAdjacentHTML('beforeend', recRow());
    f.onclick = e => { if (e.target.dataset.rm !== undefined) e.target.closest('.rl').remove(); };
  };
  const act = {
    edit: pform,
    view: async p => { const d = await api('/products/' + p.id); dlg(esc(d.name) + ' — ' + esc(d.sku), `${table([['Material', r => esc(r.material_name)], ['Qty/bottle', r => `${r.quantity_per_bottle} ${esc(r.unit)}`], ['Price', r => inr(r.unit_cost) + '/' + esc(r.unit)], ['Cost', r => inr(r.line_cost)]], d.recipe)}<p>Manufacturing cost: <b>${inr(d.manufacturing_cost)}</b> · Selling: <b>${inr(d.selling_price)}</b> · Profit: <b>${inr(d.profit_per_bottle)}</b> (${d.profit_margin}%)</p><p>${esc(d.description)}</p>${d.image_url ? `<img src="${esc(d.image_url)}" style="max-width:100%;border-radius:8px" alt="">` : ''}`); },
    stock: p => dlg('Add stock: ' + p.name, `${fld('quantity', 'Bottles made', '', 'number', 'min="1" step="1" required')}<label class="chk"><input type="checkbox" name="deduct_materials" checked> Deduct recipe materials from inventory</label>`, async f => { const d = form(f); await api(`/products/${p.id}/stock-in`, { method: 'POST', body: { quantity: d.quantity, deduct_materials: !!d.deduct_materials } }); toast('Stock added'); load(); }),
    del: p => ask(`Delete ${p.name}?`, async () => { await api('/products/' + p.id, { method: 'DELETE' }); toast('Deleted'); load(); })
  };
  const load = async () => {
    rows = await api('/products?search=' + encodeURIComponent($('#q').value));
    $('#tbl').innerHTML = table([['Product', r => `${esc(r.name)}<br><small>${esc(r.sku)} · ${r.size_ml}ml</small>`], ['Price', r => inr(r.selling_price)],['Wholesale Price', r => r.wholesale_price == null ? '—' : inr(r.wholesale_price)], ['Cost', r => inr(r.manufacturing_cost)], ['Profit/bottle', r => `${inr(r.profit_per_bottle)}<br><small>${r.profit_margin}%</small>`], ['Stock', r => `${r.stock_qty} ${r.stock_qty <= r.low_stock_level ? bdg('Low') : ''}`], ['Status', r => r.is_active ? 'Active' : 'Inactive'], ['', r => `<div class="acts">${[['view', 'View'], ['stock', 'Add Stock'], ['edit', 'Edit']].map(a => `<button class="btn sm ghost" data-a="${a[0]}" data-id="${r.id}">${a[1]}</button>`).join('')}<button class="btn sm danger" data-a="del" data-id="${r.id}">Delete</button></div>`]], rows);
  };
  $('#tbl').onclick = e => { const b = e.target.closest('[data-a]'); if (b) act[b.dataset.a](rows.find(r => r.id == b.dataset.id)); };
  $('#add').onclick = () => pform(); $('#q').oninput = load; load();
};

/* ---------- invoice ---------- */

async function downloadInvoice(id) {
  const o = await api('/orders/' + id);

  const items = o.items.map(i => `
    <tr>
      <td>${i.product_name}</td>
      <td>${i.quantity}</td>
      <td>₹${Number(i.unit_price).toFixed(2)}</td>
      <td>₹${Number(i.line_total).toFixed(2)}</td>
    </tr>
  `).join('');

  const html = `
  <html>
  <head>
    <title>ISHEN Invoice - ${o.order_no}</title>
    <style>
      body { font-family: Arial; padding: 35px; color: #222; }
      h1 { color: #b89635; letter-spacing: 5px; }
      table { width: 100%; border-collapse: collapse; margin-top: 30px; }
      th, td { border: 1px solid #ddd; padding: 12px; text-align: left; }
      th { background: #f5f0df; }
      .total { text-align: right; margin-top: 30px; }
      @media print { button { display:none; } }
    </style>
  </head>
  <body>
    <h1>ISHEN</h1>
    <h3>INVOICE</h3>
    <p><b>Invoice:</b> ${o.order_no}</p>
    <p><b>Date:</b> ${String(o.order_date).slice(0,10)}</p>
    <p><b>Customer:</b> ${o.customer_name}</p>
    <table>
      <thead>
        <tr><th>Product</th><th>Qty</th><th>Price</th><th>Total</th></tr>
      </thead>
      <tbody>${items}</tbody>
    </table>
    <div class="total">
      <h3>Subtotal: ₹${Number(o.subtotal).toFixed(2)}</h3>
      <h3>Discount: ₹${Number(o.discount).toFixed(2)}</h3>
      <h2>Grand Total: ₹${Number(o.total_amount).toFixed(2)}</h2>
    </div>
    <button onclick="window.print()">Download / Save PDF</button>
  </body>
  </html>`;

  const w = window.open('', '_blank');
  w.document.write(html);
  w.document.close();
  w.onload = () => w.print();
}



/* ---------- orders ---------- */
const ST = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
pages.orders = async () => {
  view.innerHTML = `<div class="head"><h2>Orders</h2><button class="btn" id="add">+ New Order</button></div><div class="filters"><input id="q" placeholder="Order, name or phone…"><select id="st"><option value="">All statuses</option>${opts(ST)}</select><select id="pay"><option value="">All payments</option>${opts(['Paid', 'Unpaid', 'Partial'])}</select></div><div id="tbl"></div>`;
  let rows = [];
  const itemRow = prods => `<div class="rl" style="grid-template-columns:3fr 1fr 1fr auto"><select class="p">${prods.map(p => `<option value="${p.id}" data-price="${p.selling_price}">${esc(p.name)} (${p.stock_qty} in stock)</option>`).join('')}</select><input class="q" type="number" min="1" step="1" value="1"><input class="u" type="number" step="0.01" min="0" value="${prods[0]?.selling_price ?? ''}"><button type="button" class="btn sm danger" data-rm>✕</button></div>`;
  const newOrder = async () => {
    const prods = (await api('/products?active=1'));
    if (!prods.length) return toast('Add an active product first', 1);
    const partners = await api('/partners');
   
const f = dlg('New Order', `
  <div class="order-form">

    <div class="order-customer">
      ${fld('customer_name', 'Customer name', '', 'text', 'required')}
    </div>

    ${sel(
  'partner_id',
  'Partner',
  [['', 'No Partner'], ...partners.map(p => [p.id, p.name])],
  ''
)}

    <h4>Items</h4>
    <div id="items">${itemRow(prods)}</div>

    <button type="button" class="btn sm ghost" id="addi">
      + Add item
    </button>

    <div class="two order-meta">
      ${fld('order_date', 'Order date', today(), 'date', 'required')}
      ${sel('payment_status', 'Payment', ['Unpaid', 'Paid', 'Partial'])}
    </div>

    <div class="two order-meta">
      ${fld('amount_paid', 'Amount paid (if partial)', 0, 'number', 'min="0" step="0.01"')}
      ${sel('order_status', 'Order status', ST)}
    </div>


<div class="field">
  <label>Discount (₹)</label>
  <input name="discount" type="number" min="0" step="0.01" value="0">
</div>


    <div class="order-notes">
      ${fld('notes', 'Notes')}
    </div>

  </div>
`,
async f => {
  const d = form(f);
  const items = [...f.querySelectorAll('#items .rl')].map(r => ({
    product_id: r.querySelector('.p').value,
    quantity: r.querySelector('.q').value,
    unit_price: r.querySelector('.u').value
  }));

  await api('/orders', {
    method: 'POST',
    body: { ...d, items }
  });

  toast('Order created');
  load();
});

    f.querySelector('#addi').onclick = () => f.querySelector('#items').insertAdjacentHTML('beforeend', itemRow(prods));
    f.addEventListener('change', e => { if (e.target.classList.contains('p')) e.target.closest('.rl').querySelector('.u').value = e.target.selectedOptions[0].dataset.price; });
    f.addEventListener('click', e => { if (e.target.dataset.rm !== undefined) e.target.closest('.rl').remove(); });
  };
  const invoice = async o => {
  const data = await api(`/orders/${o.id}/invoice`);
  window.open(data.url, '_blank');
};
  
const act = {
  inv: invoice,

  pay: o => dlg('Payment: ' + o.order_no,
    `${sel('payment_status', 'Status', ['Unpaid', 'Partial', 'Paid'], o.payment_status)}${fld('amount_paid', 'Amount paid (for Partial)', o.amount_paid, 'number', 'min="0" step="0.01"')}`,
    async f => {
      await api(`/orders/${o.id}/payment`, { method: 'PUT', body: form(f) });
      toast('Payment updated');
      load();
    }
  ),

  
edit: async o => {
  const d = await api(`/orders/${o.id}`);
  const partners = await api('/partners');

  dlg('Edit Order: ' + o.order_no, `
    ${fld('customer_name', 'Customer name', d.customer_name, 'text', 'required')}
    ${sel(
  'partner_id',
  'Partner',
  [['', 'No Partner'], ...partners.map(p => [p.id, p.name])],
  d.partner_id ?? ''
)}
    ${fld('discount', 'Discount (₹)', d.discount, 'number', 'min="0" step="0.01"')}
    ${sel('payment_status', 'Payment status', ['Unpaid', 'Partial', 'Paid'], d.payment_status)}
    ${fld('amount_paid', 'Amount paid (₹)', d.amount_paid, 'number', 'min="0" step="0.01"')}
    ${sel('order_status', 'Order status', ST, d.order_status)}
    ${fld('notes', 'Notes', d.notes || '')}
  `, async f => {
    const formData = form(f);

    await api(`/orders/${o.id}`, {
      method: 'PUT',
      body: {
        ...formData,
        items: d.items.map(it => ({
          product_id: it.product_id,
          quantity: it.quantity,
          unit_price: it.unit_price
        }))
      }
    });

    toast('Order updated successfully');
    load();
  });
},


  del: async o => {
    if (!confirm(`Delete order ${o.order_no}?`)) return;
    try {
      await api(`/orders/${o.id}`, { method: 'DELETE' });
      toast('Order deleted');
      load();
    } catch (e) {
      toast(e.message, 1);
    }
  }
};

function formatOrderDate(value) {
  if (!value) return '';
  return new Date(value).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Kolkata'
  });
}

  const load = async () => {
    rows = await api('/orders?' + new URLSearchParams({ search: $('#q').value, status: $('#st').value, payment: $('#pay').value }));
    $('#tbl').innerHTML = table([['Order', r => `${esc(r.order_no)}<br><small>${formatOrderDate(r.order_date)}</small>`], ['Customer', r => `${esc(r.customer_name)}<br><small>${esc(r.phone)}</small>`], ['Total', r => inr(r.total_amount)], ['Profit', r => inr(r.profit)], ['Payment', r => bdg(r.payment_status)], ['Status', r => `<select data-st="${r.id}">${opts(ST, r.order_status)}</select>`], ['', r => `<div class="acts"><button class="btn sm ghost" data-a="inv" data-id="${r.id}">Invoice</button><button class="btn sm ghost" data-a="pay" data-id="${r.id}">Payment</button><button class="btn sm ghost" data-a="edit" data-id="${r.id}">Edit</button>

<button class="btn sm danger" data-a="del" data-id="${r.id}">Delete</button></div>`]], rows);
  };
  
$('#tbl').onclick = e => {
  const b = e.target.closest('[data-a]');
  if (!b) return;

  const r = rows.find(r => r.id == b.dataset.id);
  if (!r) return;

  if (b.dataset.a === 'inv') {
    downloadInvoice(r.id);
    return;
  }

  if (act[b.dataset.a]) act[b.dataset.a](r);
};

  $('#tbl').onchange = async e => { if (!e.target.dataset.st) return; try { await api(`/orders/${e.target.dataset.st}/status`, { method: 'PUT', body: { order_status: e.target.value } }); toast('Status updated'); } catch (x) { toast(x.message, 1); } load(); };
  $('#add').onclick = newOrder;['#q', '#st', '#pay'].forEach(s => $(s).oninput = load); load();
  $('#add').onclick = newOrder;
['#q', '#st', '#pay'].forEach(s => $(s).oninput = load);
load();
};

/* ---------- profit calculator & reports ---------- */
pages.calculator = async () => {
  const mats = await api('/materials');
  const first = c => mats.find(m => m.category === c);
  const defaults = [
  [first('Perfume Oil'), 10],
  [first('premix'), 10],
  [first('Alcohol'), 40],
  [first('Bottles'), 1],
  [first('Stickers'), 1],
  [first('Small-Bottles'), 1],
  [first('Small-Stickers'), 1],
  [first('Potli'), 1],
  [first('Boxes'), 1],
  [first('Other'), 1]
].filter(d => d[0]);

const per = m => m.unit === 'ml' ? 100 : 1;
  const line = (m, q) => { m = m || mats[0]; return `<div class="rl" style="grid-template-columns:2fr 1fr 1fr 1fr auto"><select class="m">${mats.map(x => `<option value="${x.id}" ${x.id === m.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select><input class="q" type="number" step="any" min="0" placeholder="Qty/bottle" value="${q ?? ''}"><input class="pr" type="number" step="any" min="0" placeholder="Price ₹" value="${+(m.unit_cost * per(m)).toFixed(4)}"><input class="pe" type="number" step="any" min="1" value="${per(m)}" title="price is for this many units"><button type="button" class="btn sm danger" data-rm>✕</button></div>`; };
  view.innerHTML = `<div class="head"><h2>Profit Calculator</h2></div><div class="card"><div class="two">${fld('selling', 'Selling price per bottle (₹)', 899, 'number', 'step="0.01" min="0" id="sp"')}${fld('bottles', 'Number of bottles', 100, 'number', 'min="1" step="1" id="nb"')}</div>
  <small>Each row: material · quantity per bottle · price · price is for N units (oil: 100 = price per 100ml). Change anything and press Calculate. Nothing is saved.</small><div id="lines">${defaults.map(d => line(d[0], d[1])).join('') || line()}</div><button class="btn sm ghost" id="addl">+ Add row</button> <button class="btn" id="calc">Calculate</button></div><div id="res"></div>
  <div class="head" style="margin-top:1.5rem"><h2>Profit Reports</h2><div class="filters"><input type="date" id="from"><input type="date" id="to"><button class="btn" id="rep">Load</button></div></div><div id="rep-out"></div>`;
  const L = $('#lines');
  L.onchange = e => { if (e.target.classList.contains('m')) { const m = mats.find(x => x.id == e.target.value), r = e.target.closest('.rl'); r.querySelector('.pr').value = +(m.unit_cost * per(m)).toFixed(4); r.querySelector('.pe').value = per(m); } };
  L.onclick = e => { if (e.target.dataset.rm !== undefined) e.target.closest('.rl').remove(); };
  $('#addl').onclick = () => L.insertAdjacentHTML('beforeend', line());
  $('#calc').onclick = async () => {
    try {
      const lines = [...L.querySelectorAll('.rl')].map(r => ({ material_id: r.querySelector('.m').value, quantity_per_bottle: r.querySelector('.q').value, unit_cost: r.querySelector('.pr').value, price_per: r.querySelector('.pe').value }));
      const d = await api('/profit/calculate', { method: 'POST', body: { selling_price: $('#sp').value, bottles: $('#nb').value, lines } });
      $('#res').innerHTML = `<div class="cards" style="margin-top:1rem">${[['Cost per bottle', inr(d.cost_per_bottle)], ['Profit per bottle', inr(d.profit_per_bottle)], ['Margin', d.margin + '%'], [`Cost for ${d.requested.bottles}`, inr(d.requested.total_cost)], ['Selling value', inr(d.requested.total_revenue)], ['Expected profit', inr(d.requested.total_profit)]].map(c => `<div class="card"><small>${c[0]}</small><b>${c[1]}</b></div>`).join('')}</div>
      <h4>Materials needed for ${d.requested.bottles} bottles</h4>${table([['Material', r => esc(r.name)], ['Quantity', r => `${r.quantity} ${esc(r.unit)}`]], d.requested.materials_needed)}<h4 style="margin-top:1rem">Quick cost table</h4>${table([['Bottles', r => r.bottles], ['Total cost', r => inr(r.total_cost)], ['Selling value', r => inr(r.total_revenue)], ['Profit', r => inr(r.total_profit)]], d.presets)}`;
    } catch (x) { toast(x.message, 1); }
  };
  const rep = async () => {
    const q = new URLSearchParams({ from: $('#from').value, to: $('#to').value }).toString();
    const [s, m, p] = await Promise.all([api('/profit/summary?' + q), api('/profit/monthly'), api('/profit/products?' + q)]);
    $('#rep-out').innerHTML = `<div class="cards">${[['Revenue', inr(s.revenue)], ['Material cost', inr(s.material_cost)], ['Discounts given', inr(s.discounts)], ['Gross profit', inr(s.gross_profit)], ['Gross margin', s.gross_margin + '%'], ['Operating expenses', inr(s.operating_expenses)], ['Net profit', inr(s.net_profit)]].map(c => `<div class="card"><small>${c[0]}</small><b>${c[1]}</b></div>`).join('')}</div><h4>Monthly profit</h4>${table([['Month', r => r.month], ['Orders', r => r.orders], ['Revenue', r => inr(r.revenue)], ['Material cost', r => inr(r.material_cost)], ['Gross', r => inr(r.gross_profit)], ['Expenses', r => inr(r.operating_expenses)], ['Net', r => inr(r.net_profit)]], m)}<h4 style="margin-top:1rem">Product-wise profit</h4>${table([['Product', r => esc(r.product_name)], ['Sold', r => r.qty_sold], ['Revenue', r => inr(r.revenue)], ['Cost', r => inr(r.cost)], ['Profit', r => inr(r.profit)], ['Margin', r => r.margin + '%']], p)}`;
  };
  $('#rep').onclick = () => rep().catch(x => toast(x.message, 1)); rep().catch(() => { });
};


/* ---------- expenses ---------- */

const ECATS = [
  'Oil/Alcohol',
  'Box/Packaging',
  'Bottles',
  'Stickers',
  'Amazon Stuff',
  'Travel'
];

pages.expenses = async () => {
  view.innerHTML = `
    <div class="head">
      <h2>Expenses</h2>
      <button class="btn" id="add">+ Add Expense</button>
    </div>
    <div class="filters">
      <input id="q" placeholder="Search…">
      <select id="cat">
        <option value="">All categories</option>
        ${opts(ECATS)}
      </select>
      <input type="date" id="from">
      <input type="date" id="to">
    </div>
    <div id="tot" class="card" style="margin-bottom:.8rem"></div>
    <div id="tbl"></div>
  `;

  let rows = [];

  const eform = e => dlg(
    e ? 'Edit Expense' : 'Add Expense',
    `${sel('category', 'Category', ECATS, e?.category)}
     ${fld('amount', 'Amount (₹)', e?.amount, 'number', 'min="0.01" step="0.01" required')}
     ${fld('expense_date', 'Date', e ? String(e.expense_date).slice(0, 10) : today(), 'date', 'required')}
     ${fld('description', 'Description', e?.description)}
     <label style="display:flex;align-items:center;gap:8px;margin-top:12px">
       <input type="checkbox" name="bank_deducted"
         ${Number(e?.bank_deducted) === 1 ? 'checked' : ''}>
       Deduct from Bank Balance
     </label>`,
    async f => {
      const data = form(f);
      data.bank_deducted =
        f.elements.namedItem('bank_deducted').checked ? 1 : 0;

      await api('/expenses' + (e ? '/' + e.id : ''), {
        method: e ? 'PUT' : 'POST',
        body: data
      });

      toast('Saved');
      await load();
    }
  );

  const load = async () => {
    const d = await api('/expenses?' + new URLSearchParams({
      search: $('#q').value,
      category: $('#cat').value,
      from: $('#from').value,
      to: $('#to').value
    }));

    rows = d.expenses;

    $('#tot').innerHTML =
      `<small>Total (filtered)</small><b>${inr(d.total)}</b>`;

    $('#tbl').innerHTML = table([
      ['Date', r => String(r.expense_date).slice(0, 10)],
      ['Category', r => r.category],
      ['Description', r => esc(r.description)],
      ['Amount', r => inr(r.amount)],
      ['Bank Deduction', r =>
        Number(r.bank_deducted) === 1 ? 'Yes' : 'No'
      ],
      ['', r => `
        <div class="acts">
          <button class="btn sm ghost" data-a="e" data-id="${r.id}">Edit</button>
          <button class="btn sm danger" data-a="d" data-id="${r.id}">Delete</button>
        </div>
      `]
    ], rows);
  };

  $('#tbl').onclick = e => {
    const b = e.target.closest('[data-a]');
    if (!b) return;

    const r = rows.find(x => x.id == b.dataset.id);

    if (b.dataset.a === 'e') {
      eform(r);
    } else {
      ask('Delete this expense?', async () => {
        await api('/expenses/' + r.id, { method: 'DELETE' });
        toast('Deleted');
        await load();
      });
    }
  };

  $('#add').onclick = () => eform();

  ['#q', '#cat', '#from', '#to'].forEach(s => {
    $(s).oninput = load;
  });

  await load();
};


/* ---------- bank balance ---------- */


pages.bank = async () => {
  const d = await api('/bank');

  view.innerHTML = `
    <div class="head">
      <h2>Bank Balance</h2>
    </div>

    <div class="cards">
      <div class="card">
        <small>Current Bank Balance</small>
        <b style="color:#6fcf97">${inr(d.current_balance)}</b>
      </div>

      <div class="card">
        <small>Starting Balance</small>
        <b>${inr(d.opening_balance)}</b>
      </div>

      <div class="card">
        <small>New Order Payments</small>
        <b style="color:#6fcf97">${inr(d.total_received)}</b>
      </div>

      <div class="card">
        <small>Bank Expenses</small>
        <b style="color:#e57373">${inr(d.total_expenses)}</b>
      </div>
    </div>

    <div class="card" style="margin-top:1rem">
      <h3>Balance Calculation</h3>
      <p>Starting Balance: ${inr(d.opening_balance)}</p>
      <p>New Payments: + ${inr(d.total_received)}</p>
      <p>Bank Expenses: - ${inr(d.total_expenses)}</p>
      <hr>
      <h3>Current Balance: ${inr(d.current_balance)}</h3>
    </div>
  `;
};



start();
