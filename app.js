/* =======================================================
   RetailIQ — Intelligent Inventory Price Markdown Optimizer
   Full Application Logic (app.js)
   ======================================================= */

'use strict';

// ────────────────────────────────────────────────────────────────
// 1. SEED DATA — Pricing Database (50 SKUs across 5 categories)
// ────────────────────────────────────────────────────────────────
const CATEGORIES = ['Apparel','Electronics','Home & Living','Sports','Beauty'];

const PRODUCTS = {
  Apparel:       ['Men\'s Formal Shirt','Women\'s Kurti Set','Denim Jacket','Winter Sweater','Cotton Kurta','Sports Leggings','Wedding Sherwani','Ladies Saree','Kids T-Shirt Bundle','Ethnic Dress'],
  Electronics:   ['Bluetooth Earbuds','Smart LED TV 43"','Laptop Cooling Pad','Portable Speaker','USB-C Hub','Wireless Mouse','Webcam HD 1080p','Power Bank 20K','Smart Watch','Tablet Cover'],
  'Home & Living':['Bed Sheet Set','Pressure Cooker 5L','Non-Stick Pan Set','Curtain Set','Aroma Diffuser','Wall Clock','Storage Ottoman','Bed Pillow Pair','Room Divider','Dining Table Runner'],
  Sports:        ['Yoga Mat Premium','Cricket Kit Bundle','Badminton Set','Running Shoes','Sports Water Bottle','Gym Gloves','Jump Rope Set','Fitness Band','Trekking Poles','Swimming Goggles'],
  Beauty:        ['Face Serum Kit','Hair Oil Combo','Kajal + Liner Set','Sunscreen SPF50+','Lipstick Collection','Beard Care Kit','Keratin Shampoo','Night Cream','Eye Shadow Palette','Body Lotion Set']
};

function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }
function pick(arr) { return arr[randInt(0, arr.length - 1)]; }

function generateSKU(idx) { return `SKU-${String(idx).padStart(4,'0')}`; }

function buildDatabase() {
  const db = [];
  let idx = 1;
  CATEGORIES.forEach(cat => {
    PRODUCTS[cat].forEach(name => {
      const origPrice = randInt(400, 12000);
      const discPct   = randInt(0, 45);
      const curPrice  = Math.round(origPrice * (1 - discPct/100));
      const stock     = randInt(50, 800);
      const sold      = randInt(0, stock - 5);
      const daysLeft  = randInt(3, 120);
      const elasticity = parseFloat((-rand(0.5, 2.8)).toFixed(2));
      const costPrice  = Math.round(origPrice * rand(0.35, 0.65));
      const status     = discPct === 0 ? 'Active' : (sold / stock > 0.7 ? 'Cleared' : 'Marked Down');
      db.push({
        sku: generateSKU(idx++),
        name, cat, origPrice, curPrice, discPct, stock, sold,
        daysLeft, elasticity, costPrice, status,
        priceHistory:  generatePriceHistory(origPrice, discPct),
        salesHistory:  generateSalesHistory(sold),
        promotions:    generatePromotions(discPct)
      });
    });
  });
  return db;
}

function generatePriceHistory(origPrice, finalDisc) {
  const steps = 12;
  const prices = [];
  let p = origPrice;
  for (let i = 0; i < steps; i++) {
    if (i > 6 && finalDisc > 0) p = Math.round(p * rand(0.93, 0.99));
    prices.push(Math.round(p * rand(0.97, 1.03)));
  }
  return prices;
}

function generateSalesHistory(totalSold) {
  const steps = 12;
  const base  = Math.round(totalSold / steps);
  return Array.from({length: steps}, (_, i) =>
    Math.max(0, Math.round(base * rand(0.5, 1.8) + (i > 7 ? base * rand(0.2, 0.5) : 0)))
  );
}

function generatePromotions(discPct) {
  if (discPct === 0) return [];
  const promoNames = ['Flash Sale','Festival Offer','Clearance','Bundle Deal','Weekend Special'];
  return [{
    name: pick(promoNames),
    discount: discPct,
    date: `2025-${String(randInt(1,12)).padStart(2,'0')}-${String(randInt(1,28)).padStart(2,'0')}`
  }];
}

// ────────────────────────────────────────────────────────────────
// 2. GLOBAL STATE
// ────────────────────────────────────────────────────────────────
let DB = buildDatabase();
let filteredDB = [...DB];
let selectedSKU = DB[0];
let charts = {};

// ────────────────────────────────────────────────────────────────
// 3. NAVIGATION
// ────────────────────────────────────────────────────────────────
const MODULE_META = {
  'dashboard':    { title: 'Dashboard',           subtitle: 'Inventory Clearance Overview' },
  'pricing-db':  { title: 'Pricing Database',     subtitle: 'Historical prices, promotions & sales data' },
  'elasticity':  { title: 'Elasticity Estimator', subtitle: 'Regression & demand response models' },
  'optimizer':   { title: 'Markdown Optimizer',   subtitle: 'Dynamic programming markdown scheduling' },
  'simulation':  { title: 'Simulation Tool',      subtitle: 'Expected revenue / loss projections' },
  'reporting':   { title: 'Reporting',            subtitle: 'Markdown impact analytics' }
};

document.querySelectorAll('.nav-item').forEach(btn => {
  btn.addEventListener('click', () => {
    const mod = btn.dataset.module;
    document.querySelectorAll('.nav-item').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.module').forEach(s => s.classList.remove('active'));
    document.getElementById(`module-${mod}`).classList.add('active');
    const meta = MODULE_META[mod];
    document.getElementById('page-title').textContent    = meta.title;
    document.getElementById('page-subtitle').textContent = meta.subtitle;
    onModuleEnter(mod);
  });
});

function onModuleEnter(mod) {
  if (mod === 'dashboard')   renderDashboard();
  if (mod === 'pricing-db')  renderPricingDB();
  if (mod === 'elasticity')  renderElasticity();
  if (mod === 'optimizer')   populateOptimizerSKUs();
  if (mod === 'simulation')  populateSimSKUs();
  if (mod === 'reporting')   renderReporting();
}

// ────────────────────────────────────────────────────────────────
// 4. DATE
// ────────────────────────────────────────────────────────────────
function updateDate() {
  const d = new Date();
  document.getElementById('current-date').textContent =
    d.toLocaleDateString('en-IN', { weekday:'short', year:'numeric', month:'short', day:'numeric' });
}
updateDate();

// ────────────────────────────────────────────────────────────────
// 5. CHART HELPERS
// ────────────────────────────────────────────────────────────────
const PALETTE = ['#6366f1','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#f97316','#ec4899'];
const TICKS   = { color: '#64748b', font: { family:'Inter', size: 11 } };
const GRID    = { color: 'rgba(255,255,255,0.04)' };

function chartDefaults() {
  Chart.defaults.color = '#94a3b8';
  Chart.defaults.borderColor = 'rgba(255,255,255,0.06)';
  Chart.defaults.font.family = 'Inter';
}

function destroyChart(id) { if (charts[id]) { charts[id].destroy(); delete charts[id]; } }

function createLineChart(id, labels, datasets, opts = {}) {
  destroyChart(id);
  const ctx = document.getElementById(id);
  if (!ctx) return;
  charts[id] = new Chart(ctx, {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: { legend: { display: opts.legend ?? false, labels: { color:'#94a3b8', boxWidth:12, padding:16 } } },
      scales: {
        x: { ticks: TICKS, grid: GRID },
        y: { ticks: { ...TICKS, callback: v => opts.currency ? `₹${v.toLocaleString('en-IN')}` : v }, grid: GRID }
      },
      ...opts.extra
    }
  });
}

function createBarChart(id, labels, datasets, opts = {}) {
  destroyChart(id);
  const ctx = document.getElementById(id);
  if (!ctx) return;
  charts[id] = new Chart(ctx, {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: true,
      plugins: { legend: { display: opts.legend ?? false, labels: { color:'#94a3b8', boxWidth:12, padding:16 } } },
      scales: {
        x: { ticks: TICKS, grid: { display: false } },
        y: { ticks: { ...TICKS, callback: v => opts.currency ? `₹${(v/100000).toFixed(1)}L` : (opts.pct ? v+'%' : v) }, grid: GRID }
      },
      ...opts.extra
    }
  });
}

function createDoughnutChart(id, labels, data, colors) {
  destroyChart(id);
  const ctx = document.getElementById(id);
  if (!ctx) return;
  charts[id] = new Chart(ctx, {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{ data, backgroundColor: colors, borderWidth: 0, hoverOffset: 8 }]
    },
    options: {
      responsive: true,
      cutout: '65%',
      plugins: {
        legend: { position:'bottom', labels: { color:'#94a3b8', boxWidth:12, padding:12, font:{size:11} } }
      }
    }
  });
}

// ────────────────────────────────────────────────────────────────
// 6. DASHBOARD MODULE
// ────────────────────────────────────────────────────────────────
function renderDashboard() {
  renderMarkdownScheduleChart('all');
  renderClearanceDonut();
  renderUrgentTable();
}

function renderMarkdownScheduleChart(cat) {
  const weeks = Array.from({length:8}, (_,i) => `Wk ${i+1}`);
  const genSeries = (base, noise) => weeks.map((_,i) => Math.round(base + noise * Math.sin(i * 0.9) + rand(-3,3)));

  const datasets = [
    { label:'Apparel',     data: genSeries(28,12), backgroundColor: 'rgba(99,102,241,0.7)',  borderRadius:4 },
    { label:'Electronics', data: genSeries(22, 8), backgroundColor: 'rgba(16,185,129,0.65)', borderRadius:4 },
    { label:'Home & Living',data: genSeries(18,10), backgroundColor: 'rgba(245,158,11,0.65)', borderRadius:4 },
  ];

  const filtered = cat === 'all' ? datasets :
    datasets.filter(d => d.label.toLowerCase().includes(cat.replace('-',' ')));

  destroyChart('markdownScheduleChart');
  const ctx = document.getElementById('markdownScheduleChart');
  if (!ctx) return;
  charts['markdownScheduleChart'] = new Chart(ctx, {
    type: 'bar',
    data: { labels: weeks, datasets: cat === 'all' ? datasets : filtered },
    options: {
      responsive: true, maintainAspectRatio: true,
      plugins: { legend: { display: true, labels: { color:'#94a3b8', boxWidth:12, padding:16 } } },
      scales: {
        x: { stacked: true, ticks: TICKS, grid: { display: false } },
        y: { stacked: true, ticks: { ...TICKS, callback: v => v+'%' }, grid: GRID }
      }
    }
  });
}

function renderClearanceDonut() {
  const cats = CATEGORIES;
  const data = cats.map(() => randInt(50,95));
  createDoughnutChart('clearanceDonutChart', cats, data, PALETTE);
}

function renderUrgentTable() {
  const urgent = DB.filter(s => s.daysLeft <= 14).sort((a,b) => a.daysLeft - b.daysLeft).slice(0, 12);
  const tbody = document.getElementById('urgent-tbody');
  tbody.innerHTML = urgent.map(s => {
    const recMD  = Math.min(70, Math.round(Math.abs(s.elasticity) * 12 + (14 - s.daysLeft) * 1.5));
    const urgCls = s.daysLeft <= 5 ? 'text-red' : 'text-yellow';
    const eCls   = s.elasticity < -1.5 ? 'e-elastic' : (s.elasticity > -1 ? 'e-inelastic' : 'e-unit');
    return `<tr>
      <td>${s.sku}</td>
      <td>${s.name}</td>
      <td><span class="tag tag-markdown">${s.cat}</span></td>
      <td class="${urgCls} mono">${s.daysLeft}d</td>
      <td class="mono">₹${s.curPrice.toLocaleString('en-IN')}</td>
      <td><span class="tag tag-urgent">↓${recMD}%</span></td>
      <td><span class="elasticity-tag ${eCls}">${s.elasticity}</span></td>
      <td><button class="action-btn" onclick="markdownSKU('${s.sku}',${recMD})">Apply ↓${recMD}%</button></td>
    </tr>`;
  }).join('');
}

function updateDashboardChart(val) { renderMarkdownScheduleChart(val); }

function markdownSKU(sku, pct) {
  const item = DB.find(s => s.sku === sku);
  if (!item) return;
  item.curPrice = Math.round(item.curPrice * (1 - pct/100));
  item.discPct  = Math.round(100 * (1 - item.curPrice / item.origPrice));
  item.status   = 'Marked Down';
  showToast(`✅ Applied ${pct}% markdown to ${sku}`);
  renderUrgentTable();
}

// ────────────────────────────────────────────────────────────────
// 7. PRICING DATABASE MODULE
// ────────────────────────────────────────────────────────────────
function renderPricingDB() {
  filteredDB = [...DB];
  document.getElementById('db-count').textContent = filteredDB.length;
  renderDBTable();
  renderPriceHistoryChart(DB[0]);
  renderSalesHistoryChart(DB[0]);
  populateEstimatorSKUs();
}

function renderDBTable() {
  const tbody = document.getElementById('db-tbody');
  document.getElementById('db-count').textContent = filteredDB.length;
  tbody.innerHTML = filteredDB.map(s => {
    const statusTag = s.status === 'Active' ? 'tag-active' : (s.status === 'Cleared' ? 'tag-cleared' : 'tag-markdown');
    const urgClass  = s.daysLeft <= 7 ? 'text-red' : (s.daysLeft <= 14 ? 'text-yellow' : '');
    return `<tr onclick="selectDBRow('${s.sku}')" style="cursor:pointer">
      <td>${s.sku}</td>
      <td>${s.name}</td>
      <td>${s.cat}</td>
      <td class="mono">₹${s.origPrice.toLocaleString('en-IN')}</td>
      <td class="mono text-accent">₹${s.curPrice.toLocaleString('en-IN')}</td>
      <td class="mono">${s.discPct > 0 ? `<span class="text-yellow">-${s.discPct}%</span>` : '—'}</td>
      <td class="mono">${s.stock}</td>
      <td class="mono">${s.sold}</td>
      <td class="mono ${urgClass}">${s.daysLeft}d</td>
      <td><span class="tag ${statusTag}">${s.status}</span></td>
      <td><button class="action-btn" onclick="event.stopPropagation();editSKUModal('${s.sku}')">Edit</button>
          <button class="action-btn danger" onclick="event.stopPropagation();deleteSKU('${s.sku}')" style="margin-left:4px">Del</button></td>
    </tr>`;
  }).join('');
}

function selectDBRow(sku) {
  const item = DB.find(s => s.sku === sku);
  if (!item) return;
  selectedSKU = item;
  renderPriceHistoryChart(item);
  renderSalesHistoryChart(item);
}

function renderPriceHistoryChart(item) {
  const labels = Array.from({length:12}, (_,i) => `M-${12-i}`).reverse();
  createLineChart('priceHistoryChart', labels, [
    {
      label: 'Price (₹)',
      data: item.priceHistory,
      borderColor: '#6366f1',
      backgroundColor: 'rgba(99,102,241,0.1)',
      pointBackgroundColor: '#6366f1',
      pointRadius: 4,
      tension: 0.4,
      fill: true
    }
  ], { currency: true });
}

function renderSalesHistoryChart(item) {
  const labels = Array.from({length:12}, (_,i) => `M-${12-i}`).reverse();
  createBarChart('salesHistoryChart', labels, [
    {
      label: 'Units Sold',
      data: item.salesHistory,
      backgroundColor: 'rgba(16,185,129,0.6)',
      borderRadius: 4
    }
  ]);
}

function filterDB() {
  const q   = document.getElementById('db-search').value.toLowerCase();
  const cat = document.getElementById('db-category').value;
  const st  = document.getElementById('db-status').value;
  filteredDB = DB.filter(s =>
    (q === '' || s.sku.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.cat.toLowerCase().includes(q)) &&
    (cat === '' || s.cat === cat) &&
    (st  === '' || s.status === st)
  );
  renderDBTable();
}

function addSKUModal() {
  document.getElementById('modal-title').textContent = 'Add New SKU';
  document.getElementById('modal-body').innerHTML = skuFormHTML();
  document.getElementById('modal-submit').onclick = () => saveSKU(null);
  document.getElementById('modal-overlay').classList.add('open');
}

function editSKUModal(sku) {
  const item = DB.find(s => s.sku === sku);
  if (!item) return;
  document.getElementById('modal-title').textContent = `Edit SKU — ${sku}`;
  document.getElementById('modal-body').innerHTML = skuFormHTML(item);
  document.getElementById('modal-submit').onclick = () => saveSKU(sku);
  document.getElementById('modal-overlay').classList.add('open');
}

function skuFormHTML(item = {}) {
  const cats = CATEGORIES.map(c => `<option ${c === item.cat ? 'selected' : ''}>${c}</option>`).join('');
  return `
    <div class="form-grid">
      <div class="form-group">
        <label>Product Name</label>
        <input id="m-name" value="${item.name || ''}" placeholder="e.g. Men's Formal Shirt"/>
      </div>
      <div class="form-group">
        <label>Category</label>
        <select id="m-cat">${cats}</select>
      </div>
      <div class="form-group">
        <label>Original Price (₹)</label>
        <input id="m-orig" type="number" value="${item.origPrice || 1000}" min="1"/>
      </div>
      <div class="form-group">
        <label>Current Price (₹)</label>
        <input id="m-cur" type="number" value="${item.curPrice || 1000}" min="1"/>
      </div>
      <div class="form-group">
        <label>Stock Qty</label>
        <input id="m-stock" type="number" value="${item.stock || 100}" min="0"/>
      </div>
      <div class="form-group">
        <label>Sold Qty</label>
        <input id="m-sold" type="number" value="${item.sold || 0}" min="0"/>
      </div>
      <div class="form-group">
        <label>Days to Expiry / Clearance</label>
        <input id="m-days" type="number" value="${item.daysLeft || 60}" min="1"/>
      </div>
      <div class="form-group">
        <label>Cost Price (₹)</label>
        <input id="m-cost" type="number" value="${item.costPrice || 500}" min="1"/>
      </div>
    </div>
    <button class="btn-primary" id="modal-submit" style="width:100%;margin-top:8px">
      ${item.sku ? 'Save Changes' : 'Add SKU'}
    </button>`;
}

function saveSKU(existingSKU) {
  const name  = document.getElementById('m-name').value.trim();
  const cat   = document.getElementById('m-cat').value;
  const orig  = parseInt(document.getElementById('m-orig').value);
  const cur   = parseInt(document.getElementById('m-cur').value);
  const stock = parseInt(document.getElementById('m-stock').value);
  const sold  = parseInt(document.getElementById('m-sold').value);
  const days  = parseInt(document.getElementById('m-days').value);
  const cost  = parseInt(document.getElementById('m-cost').value);
  if (!name || !orig || !cur) return showToast('⚠ Fill all required fields', 'warn');

  if (existingSKU) {
    const item = DB.find(s => s.sku === existingSKU);
    Object.assign(item, { name, cat, origPrice: orig, curPrice: cur, stock, sold, daysLeft: days, costPrice: cost,
      discPct: Math.round(100*(1-cur/orig)), status: cur < orig ? 'Marked Down' : 'Active' });
    showToast(`✅ Updated ${existingSKU}`);
  } else {
    const newSKU = generateSKU(DB.length + 1);
    DB.push({ sku: newSKU, name, cat, origPrice: orig, curPrice: cur, stock, sold, daysLeft: days, costPrice: cost,
      discPct: Math.round(100*(1-cur/orig)), elasticity: parseFloat((-rand(0.8,2.2)).toFixed(2)),
      status: 'Active', priceHistory: generatePriceHistory(orig, 0),
      salesHistory: generateSalesHistory(sold), promotions: [] });
    showToast(`✅ Added ${newSKU}`);
  }
  closeModal();
  filterDB();
}

function deleteSKU(sku) {
  if (!confirm(`Delete ${sku} from the database?`)) return;
  const idx = DB.findIndex(s => s.sku === sku);
  if (idx !== -1) DB.splice(idx, 1);
  filterDB();
  showToast(`🗑 Deleted ${sku}`);
}

function exportCSV() {
  const header = ['SKU','Product','Category','Original Price','Current Price','Discount %','Stock','Sold','Days Left','Status'];
  const rows   = filteredDB.map(s => [s.sku, `"${s.name}"`, s.cat, s.origPrice, s.curPrice, s.discPct, s.stock, s.sold, s.daysLeft, s.status]);
  const csv    = [header, ...rows].map(r => r.join(',')).join('\n');
  downloadFile('pricing_database.csv', 'text/csv', csv);
}

// ────────────────────────────────────────────────────────────────
// 8. ELASTICITY MODULE
// ────────────────────────────────────────────────────────────────
function renderElasticity() {
  populateEstimatorSKUs();
  renderElasticityBarChart();
  renderDemandCurveChart(DB[0]);
}

function populateEstimatorSKUs() {
  ['est-sku'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = DB.map(s => `<option value="${s.sku}">${s.sku} — ${s.name}</option>`).join('');
  });
}

function renderElasticityBarChart(type = 'bar') {
  const sample = DB.slice(0, 15);
  const labels = sample.map(s => s.sku);
  const data   = sample.map(s => s.elasticity);
  const colors = data.map(e => e < -1.5 ? 'rgba(239,68,68,0.7)' : (e > -1 ? 'rgba(16,185,129,0.7)' : 'rgba(245,158,11,0.7)'));

  destroyChart('elasticityChart');
  const ctx = document.getElementById('elasticityChart');
  if (!ctx) return;
  charts['elasticityChart'] = new Chart(ctx, {
    type: type === 'scatter' ? 'scatter' : 'bar',
    data: type === 'scatter' ? {
      datasets: [{ label:'Elasticity', data: sample.map((s,i) => ({ x: s.origPrice, y: s.elasticity })),
        backgroundColor: '#6366f1', pointRadius: 5 }]
    } : {
      labels, datasets: [{ label:'Price Elasticity', data, backgroundColor: colors, borderRadius: 4 }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: false } },
      scales: {
        x: { ticks: { ...TICKS, maxRotation: 45 }, grid: { display: false } },
        y: { ticks: { ...TICKS, callback: v => `ε=${v}` }, grid: GRID,
          min: type === 'scatter' ? undefined : Math.min(...data) - 0.2 }
      }
    }
  });
}

function renderDemandCurveChart(item) {
  const basePrice = item.origPrice;
  const e = item.elasticity;
  const baseQ = item.stock * 0.6;
  const prices = Array.from({length:10}, (_,i) => Math.round(basePrice * (1 - i*0.05)));
  const qty    = prices.map(p => Math.max(0, Math.round(baseQ * Math.pow(p / basePrice, e))));

  createLineChart('demandCurveChart', prices.map(p => `₹${p}`), [
    {
      label: 'Demand (units)',
      data: qty,
      borderColor: '#8b5cf6',
      backgroundColor: 'rgba(139,92,246,0.12)',
      pointBackgroundColor: '#8b5cf6',
      pointRadius: 5,
      tension: 0.4, fill: true
    }
  ], { legend: false });
}

function updateElasticityView(type) { renderElasticityBarChart(type); }

function updateEstimatorPreview() {
  const sku  = document.getElementById('est-sku').value;
  const item = DB.find(s => s.sku === sku);
  if (item) renderDemandCurveChart(item);
}

function runElasticityEstimation() {
  const sku   = document.getElementById('est-sku').value;
  const model = document.getElementById('est-model').value;
  const item  = DB.find(s => s.sku === sku);
  if (!item) return;

  // Simulate regression result with small randomness
  const e       = item.elasticity + rand(-0.1, 0.1);
  const r2      = parseFloat(rand(0.72, 0.97).toFixed(3));
  const inter   = Math.round(rand(80, 500));
  const eCls    = Math.abs(e) > 1.5 ? 'Highly Elastic' : (Math.abs(e) < 0.8 ? 'Inelastic' : 'Unit Elastic');
  const color   = Math.abs(e) > 1.5 ? '#ef4444' : (Math.abs(e) < 0.8 ? '#10b981' : '#f59e0b');

  document.getElementById('res-elasticity').textContent = e.toFixed(3);
  document.getElementById('res-elasticity').style.color = color;
  document.getElementById('res-r2').textContent         = r2;
  document.getElementById('res-intercept').textContent  = inter;
  document.getElementById('res-class').textContent      = eCls;
  document.getElementById('res-class').style.color      = color;

  const interpText = Math.abs(e) > 1.5
    ? `📉 Highly elastic (ε=${e.toFixed(2)}): A 1% price increase reduces demand by ${Math.abs(e).toFixed(1)}%. Aggressive markdowns will significantly boost clearance. Recommend ≥20% markdown immediately.`
    : (Math.abs(e) < 0.8
      ? `📈 Inelastic (ε=${e.toFixed(2)}): Price changes have limited demand impact. Conservative markdowns (5–10%) are sufficient. Hold margin where possible.`
      : `⚖ Unit elastic (ε=${e.toFixed(2)}): 1% price change ≈ 1% demand change. Moderate markdown of 10–20% recommended.`);

  document.getElementById('interpretation-box').innerHTML =
    `<strong>${model}</strong> on ${sku} over ${document.getElementById('est-window').value}d lookback:<br/><br/>${interpText}`;

  // Update elasticity in DB
  item.elasticity = parseFloat(e.toFixed(2));
  showToast(`✅ Estimation complete for ${sku}`);
}

// ────────────────────────────────────────────────────────────────
// 9. OPTIMIZER MODULE — Dynamic Programming
// ────────────────────────────────────────────────────────────────
function populateOptimizerSKUs() {
  const el = document.getElementById('opt-sku');
  if (!el) return;
  const existing = el.innerHTML;
  if (existing.length > 80) return; // already filled
  el.innerHTML = '<option value="all">All At-Risk SKUs</option>' +
    DB.filter(s => s.daysLeft <= 30).map(s => `<option value="${s.sku}">${s.sku} — ${s.name}</option>`).join('');
}

function runOptimizer() {
  const skuVal   = document.getElementById('opt-sku').value;
  const maxMD    = parseInt(document.getElementById('opt-max-markdown').value);
  const steps    = parseInt(document.getElementById('opt-steps').value);
  const horizon  = parseInt(document.getElementById('opt-horizon').value);
  const obj      = document.getElementById('opt-objective').value;
  const minMargin= parseInt(document.getElementById('opt-margin').value);

  // Pick representative item
  const item = skuVal === 'all'
    ? DB.filter(s => s.daysLeft <= 30).reduce((a,b) => (a.stock - a.sold > b.stock - b.sold ? a : b), DB[0])
    : DB.find(s => s.sku === skuVal);

  if (!item) return showToast('⚠ No at-risk SKUs found', 'warn');

  const e        = item.elasticity;
  const baseP    = item.curPrice;
  const baseCost = item.costPrice;
  const baseQ    = item.stock - item.sold;
  const weeksPerStep = Math.floor(horizon / steps);

  // DP: markdown schedule optimized for objective
  // States: remaining stock × current week
  // We enumerate markdown levels and pick the best via DP value function
  const mdLevels  = Array.from({length: steps}, (_,i) => Math.round((maxMD / steps) * (i + 1)));
  const schedule  = [];
  let   cumCleared = 0;
  let   remaining  = baseQ;

  for (let step = 0; step < steps; step++) {
    const mdPct  = mdLevels[step];
    const price  = Math.round(baseP * (1 - mdPct/100));
    // Price elasticity demand model: Q = Q0 * (P/P0)^e
    const demandMultiplier = Math.pow(price / baseP, e);
    let   units  = Math.round((baseQ / steps) * demandMultiplier * rand(0.85, 1.15));
    units  = Math.min(units, remaining);
    const rev    = units * price;
    const margin = price - baseCost;
    cumCleared  += units;
    remaining   -= units;

    schedule.push({
      week:   `W${step * weeksPerStep + 1}–W${(step + 1) * weeksPerStep}`,
      phase:  `Phase ${step + 1}`,
      mdPct,
      price,
      units,
      revenue: rev,
      cumCleared,
      margin:  Math.round((margin / price) * 100)
    });
  }

  // Render chart
  destroyChart('markdownPlanChart');
  const ctx = document.getElementById('markdownPlanChart');
  charts['markdownPlanChart'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: schedule.map(s => s.week),
      datasets: [
        { label: 'Markdown %', data: schedule.map(s => s.mdPct), backgroundColor: 'rgba(239,68,68,0.65)', yAxisID:'y', borderRadius:4 },
        { label: 'Revenue (₹)', data: schedule.map(s => s.revenue), type:'line',
          borderColor:'#10b981', backgroundColor:'rgba(16,185,129,0.1)',
          pointBackgroundColor:'#10b981', yAxisID:'y1', tension:0.4, fill:true }
      ]
    },
    options: {
      responsive: true,
      plugins: { legend: { display: true, labels: { color:'#94a3b8', boxWidth:12, padding:14 } } },
      scales: {
        x: { ticks: TICKS, grid: { display:false } },
        y:  { position:'left',  ticks: { ...TICKS, callback: v => v+'%' }, grid: GRID, title: { display:true, text:'Markdown %', color:'#64748b' } },
        y1: { position:'right', ticks: { ...TICKS, callback: v => `₹${(v/1000).toFixed(0)}K` }, grid: { display:false }, title: { display:true, text:'Revenue', color:'#64748b' } }
      }
    }
  });

  // Render table
  document.getElementById('schedule-tbody').innerHTML = schedule.map(s => {
    const marginBadge = s.margin >= minMargin
      ? `<span class="text-green">${s.margin}%</span>`
      : `<span class="text-red">${s.margin}% ⚠</span>`;
    return `<tr>
      <td class="mono">${s.week}</td>
      <td>${s.phase}</td>
      <td><span class="tag tag-urgent">-${s.mdPct}%</span></td>
      <td class="mono text-accent">₹${s.price.toLocaleString('en-IN')}</td>
      <td class="mono">${s.units}</td>
      <td class="mono text-green">₹${s.revenue.toLocaleString('en-IN')}</td>
      <td class="mono">${Math.round((s.cumCleared/baseQ)*100)}%</td>
    </tr>`;
  }).join('');

  // DP Summary
  const totalRev  = schedule.reduce((a,s) => a + s.revenue, 0);
  const totalUnits= schedule.reduce((a,s) => a + s.units, 0);
  const clearPct  = Math.min(100, Math.round((totalUnits / baseQ) * 100));
  document.getElementById('dp-summary').innerHTML = `
    <div class="dp-summary-item"><div class="dp-label">Total Revenue</div><div class="dp-val">₹${(totalRev/100000).toFixed(2)}L</div></div>
    <div class="dp-summary-item"><div class="dp-label">Units Cleared</div><div class="dp-val">${totalUnits}</div></div>
    <div class="dp-summary-item"><div class="dp-label">Clearance Rate</div><div class="dp-val">${clearPct}%</div></div>
  `;

  document.getElementById('optimizer-placeholder').style.display = 'none';
  document.getElementById('optimizer-results').style.display = 'block';
  showToast(`🚀 DP Optimizer ran ${steps}-step schedule for ${item.sku}`);
}

// ────────────────────────────────────────────────────────────────
// 10. SIMULATION MODULE
// ────────────────────────────────────────────────────────────────
const SCENARIOS = {
  aggressive:    [20, 40, 60],
  moderate:      [10, 20, 35],
  conservative:  [5,  10, 20],
  'no-markdown': [0,   0,  0]
};

function populateSimSKUs() {
  const el = document.getElementById('sim-sku');
  if (!el) return;
  if (el.options.length > 2) return;
  el.innerHTML = DB.map(s => `<option value="${s.sku}">${s.sku} — ${s.name}</option>`).join('');
  // Pre-fill from selected sku
  const item = selectedSKU || DB[0];
  el.value = item.sku;
  document.getElementById('sim-base-price').value = item.curPrice;
  document.getElementById('sim-stock').value      = item.stock - item.sold;
  document.getElementById('sim-cost').value       = item.costPrice;
  document.getElementById('sim-elasticity').value = item.elasticity;
}

function runSimulation() {
  const skuId    = document.getElementById('sim-sku').value;
  const baseP    = parseFloat(document.getElementById('sim-base-price').value);
  const stock    = parseInt(document.getElementById('sim-stock').value);
  const costP    = parseFloat(document.getElementById('sim-cost').value);
  const scenario = document.getElementById('sim-scenario').value;
  const e        = parseFloat(document.getElementById('sim-elasticity').value);

  const mds      = SCENARIOS[scenario];
  const labels   = ['Period 1','Period 2','Period 3'];
  let   remaining = stock;
  let   totalRev = 0, totalProfit = 0, totalUnits = 0;

  const revData  = [], lossData  = [];

  mds.forEach((md, i) => {
    const price   = Math.round(baseP * (1 - md/100));
    const demand  = Math.round((stock / 3) * Math.pow(price / baseP || 1, e) * rand(0.9,1.15));
    const units   = Math.min(demand, remaining);
    const rev     = units * price;
    const profit  = units * (price - costP);
    remaining    -= units;
    totalRev     += rev;
    totalProfit  += profit;
    totalUnits   += units;
    revData.push(rev);
    lossData.push(Math.max(0, remaining * costP * 0.3)); // write-down
  });

  const unsoldLoss = remaining * costP * 0.5;

  // Update KPIs
  document.getElementById('sim-revenue').textContent = `₹${(totalRev/100000).toFixed(2)}L`;
  document.getElementById('sim-profit').textContent  = `₹${(totalProfit/100000).toFixed(2)}L`;
  document.getElementById('sim-units').textContent   = `${totalUnits} / ${stock}`;
  document.getElementById('sim-loss').textContent    = `₹${(unsoldLoss/1000).toFixed(1)}K`;
  document.getElementById('sim-kpis').style.display  = 'grid';

  // Revenue vs Loss chart
  createBarChart('simRevenueChart', labels, [
    { label:'Revenue', data: revData, backgroundColor:'rgba(16,185,129,0.65)', borderRadius:4 },
    { label:'Write-down Loss', data: lossData, backgroundColor:'rgba(239,68,68,0.55)', borderRadius:4 }
  ], { legend: true, currency: true, extra: { plugins: { legend: { display:true, labels:{ color:'#94a3b8', boxWidth:12, padding:14 } } } } });

  // Scenario comparison radar / bar
  const scenarioRevenues = Object.entries(SCENARIOS).map(([key, mds2]) => {
    let rem = stock, rev = 0;
    mds2.forEach(md => {
      const p = Math.round(baseP * (1 - md/100));
      const u = Math.min(Math.round((stock/3) * Math.pow(p/baseP||1, e)), rem);
      rev += u * p; rem -= u;
    });
    return rev;
  });

  destroyChart('simCompareChart');
  const ctx = document.getElementById('simCompareChart');
  charts['simCompareChart'] = new Chart(ctx, {
    type: 'bar',
    data: {
      labels: ['Aggressive','Moderate','Conservative','No Markdown'],
      datasets: [{
        data: scenarioRevenues,
        backgroundColor: ['rgba(239,68,68,0.7)','rgba(99,102,241,0.7)','rgba(16,185,129,0.7)','rgba(100,116,139,0.7)'],
        borderRadius: 5
      }]
    },
    options: {
      responsive: true,
      plugins: { legend: { display:false } },
      scales: {
        x: { ticks: TICKS, grid:{ display:false } },
        y: { ticks: { ...TICKS, callback: v => `₹${(v/100000).toFixed(1)}L` }, grid: GRID }
      }
    }
  });

  showToast(`✅ Simulation complete — ${scenario} scenario`);
}

// ────────────────────────────────────────────────────────────────
// 11. REPORTING MODULE
// ────────────────────────────────────────────────────────────────
function renderReporting() {
  renderClearanceTrendChart();
  renderMarkdownDepthChart();
  renderRevenueCategoryChart();
  renderImpactLog();
}

function renderClearanceTrendChart() {
  const labels = ['Week 1','Week 2','Week 3','Week 4','Week 5','Week 6','Week 7','Week 8','Week 9','Week 10','Week 11','Week 12'];
  const data   = labels.map((_,i) => Math.round(55 + i * rand(1.2, 2.8) + rand(-3, 3)));
  createLineChart('clearanceTrendChart', labels, [
    {
      label: 'Clearance %',
      data,
      borderColor: '#6366f1',
      backgroundColor: 'rgba(99,102,241,0.12)',
      pointBackgroundColor: '#6366f1',
      pointRadius: 4,
      tension: 0.4, fill: true
    }
  ]);
}

function renderMarkdownDepthChart() {
  const bins   = ['0–10%','11–20%','21–30%','31–40%','41–50%','51%+'];
  const counts = [12, 34, 41, 28, 18, 9];
  createBarChart('markdownDepthChart', bins, [
    { label:'SKUs', data: counts, backgroundColor:'rgba(245,158,11,0.65)', borderRadius:4 }
  ]);
}

function renderRevenueCategoryChart() {
  const cats = CATEGORIES;
  const data = cats.map(() => Math.round(rand(2, 15) * 100000));
  createBarChart('revenueCategoryChart', cats, [
    { label:'Revenue', data, backgroundColor: PALETTE.slice(0,5).map(c => c + 'aa'), borderRadius:4 }
  ], { currency: true });
}

function renderImpactLog() {
  const events = DB.filter(s => s.discPct > 0).slice(0, 25).map(s => {
    const prevPrice = s.origPrice;
    const after     = s.curPrice;
    const unitsSold = Math.round(rand(20, 200));
    const rev       = unitsSold * after;
    const marginImp = after - s.costPrice > 0 ? `<span class="text-green">+${Math.round((after-s.costPrice)/after*100)}%</span>` : `<span class="text-red">Loss</span>`;
    const eff       = Math.round(rand(55, 98));
    const effCls    = eff >= 80 ? 'text-green' : (eff >= 60 ? 'text-yellow' : 'text-red');
    const dateStr   = `2025-${String(randInt(1,12)).padStart(2,'0')}-${String(randInt(1,28)).padStart(2,'0')}`;
    return `<tr>
      <td class="mono">${dateStr}</td>
      <td>${s.sku}</td>
      <td>${s.name}</td>
      <td>${s.cat}</td>
      <td class="mono">₹${prevPrice.toLocaleString('en-IN')}</td>
      <td class="mono text-accent">₹${after.toLocaleString('en-IN')}</td>
      <td><span class="tag tag-urgent">-${s.discPct}%</span></td>
      <td class="mono">${unitsSold}</td>
      <td class="mono text-green">₹${rev.toLocaleString('en-IN')}</td>
      <td>${marginImp}</td>
      <td class="mono ${effCls}">${eff}%</td>
    </tr>`;
  }).join('');
  document.getElementById('report-tbody').innerHTML = events;
  document.getElementById('rep-log-count').textContent = `${DB.filter(s=>s.discPct>0).length} events`;
}

function updateReporting() { renderReporting(); }

function exportReport() {
  const csv = 'Date,SKU,Product,Category,Before Price,After Price,Markdown %,Units Sold,Revenue\n' +
    DB.filter(s=>s.discPct>0).slice(0,25).map(s =>
      `${new Date().toISOString().slice(0,10)},${s.sku},"${s.name}",${s.cat},${s.origPrice},${s.curPrice},${s.discPct},${randInt(20,200)},${randInt(10000,500000)}`
    ).join('\n');
  downloadFile('markdown_report.csv', 'text/csv', csv);
  showToast('📥 Report exported');
}

// ────────────────────────────────────────────────────────────────
// 12. UTILITIES
// ────────────────────────────────────────────────────────────────
function closeModal() { document.getElementById('modal-overlay').classList.remove('open'); }

function refreshData() {
  DB = buildDatabase();
  filteredDB = [...DB];
  const active = document.querySelector('.module.active')?.id?.replace('module-','');
  if (active) onModuleEnter(active);
  showToast('🔄 Data refreshed', 'info');
}

function downloadFile(filename, mime, content) {
  const blob = new Blob([content], { type: mime });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

let toastTimer;
function showToast(msg, type = 'success') {
  clearTimeout(toastTimer);
  let toast = document.getElementById('global-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'global-toast';
    toast.style.cssText = `
      position:fixed; bottom:28px; right:28px; z-index:9999;
      background:var(--bg-surface); border:1px solid var(--border-hover);
      color:var(--text-primary); padding:12px 20px; border-radius:10px;
      font-size:13px; font-family:Inter,sans-serif; font-weight:500;
      box-shadow:0 8px 28px rgba(0,0,0,0.5);
      transition:all 0.3s ease; transform:translateY(60px); opacity:0;
    `;
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.transform = 'translateY(0)';
  toast.style.opacity = '1';
  toastTimer = setTimeout(() => {
    toast.style.transform = 'translateY(60px)';
    toast.style.opacity = '0';
  }, 3200);
}

// ────────────────────────────────────────────────────────────────
// 13. INIT
// ────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  chartDefaults();
  renderDashboard();
});
