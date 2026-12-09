'use strict';
// Sweet Crumbs - zero-dependency Node.js server (static files + JSON API)
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const NEWSLETTER_FILE = path.join(DATA_DIR, 'newsletter.json');

// ---- Catalogue (prices in PHP, taken from the wireflow) ----
const PRODUCTS = [
  { id: 'strawberry-cake', name: 'Strawberry Cake', description: 'Fresh cream, 6 inch', rating: 4.9, price: 620, category: 'Cakes', sale: true, image: '/images/strawberry-cake.jpg' },
  { id: 'ube-cream-roll', name: 'Ube Cream Roll', description: 'Soft and light', rating: 4.8, price: 380, category: 'Cakes', sale: true, image: '/images/ube-roll.jpg' },
  { id: 'croissant-box', name: 'Croissant Box', description: 'Buttery, flaky and fresh', rating: 4.9, price: 450, category: 'Pastries', sale: false, image: '/images/croissant-box.jpg' }
];
// ---- Accounts (passwords are stored only as salted scrypt hashes) ----
const hashPw = (pw, salt) => crypto.scryptSync(pw, salt, 32).toString('hex');
function makeUser(email, name, role, pw) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { email, name, role, salt, hash: hashPw(pw, salt) };
}
const USERS = [
  makeUser('admin@example.com', 'Admin', 'admin', 'admin123'),
  makeUser('user@example.com', 'Sweet Crumbs Customer', 'user', 'user123')
];
const publicUser = (u) => ({ email: u.email, name: u.name, role: u.role });
const sessions = new Map(); // token -> email
const attempts = new Map(); // ip -> { n, until }
const ORDER_STATUSES = ['Placed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];

function authUser(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const email = m && sessions.get(m[1]);
  return email ? USERS.find((u) => u.email === email) || null : null;
}

const PAYMENT_METHODS = ['Visa', 'Mastercard', 'Paypal', 'Gcash', 'COD'];

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
};

fs.mkdirSync(DATA_DIR, { recursive: true });
const readJson = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return []; } };
const writeJson = (f, d) => fs.writeFileSync(f, JSON.stringify(d, null, 2));

function send(res, status, body, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': type.startsWith('application/json') ? 'no-store' : 'public, max-age=3600' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 1e5) { reject(new Error('Too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}

function createOrder(b, user) {
  const errors = {};
  const name = String(b.fullName || '').trim();
  const address = String(b.address || '').trim();
  if (name.length < 2) errors.fullName = 'Please enter your full name';
  if (address.length < 5) errors.address = 'Please enter your street, barangay and city';
  if (!PAYMENT_METHODS.includes(b.payment)) errors.payment = 'Please choose a payment method';
  const items = [];
  for (const it of Array.isArray(b.items) ? b.items : []) {
    const p = PRODUCTS.find((x) => x.id === it.id);
    const qty = Math.floor(Number(it.qty));
    if (p && qty > 0 && qty <= 99) items.push({ id: p.id, name: p.name, qty, price: p.price, lineTotal: p.price * qty });
  }
  if (!items.length) errors.items = 'Your bag is empty';
  if (Object.keys(errors).length) return { errors };
  const orders = readJson(ORDERS_FILE);
  const order = {
    orderNo: 'SC-' + String(orders.length + 1).padStart(5, '0'),
    createdAt: new Date().toISOString(),
    userEmail: user.email, fullName: name, address, payment: b.payment, items,
    delivery: 0, total: items.reduce((s, i) => s + i.lineTotal, 0), status: 'Placed'
  };
  orders.push(order); writeJson(ORDERS_FILE, orders);
  return { order };
}

async function handleApi(req, res, url) {
  try {
    const user = authUser(req);

    // ---- Auth ----
    if (req.method === 'POST' && url.pathname === '/api/login') {
      const ip = req.socket.remoteAddress || 'x';
      const a = attempts.get(ip) || { n: 0, until: 0 };
      if (a.until > Date.now()) return send(res, 429, { error: 'Too many attempts. Try again in a minute.' });
      const b = await readBody(req);
      const email = String(b.email || '').trim().toLowerCase();
      const u = USERS.find((x) => x.email === email);
      const given = Buffer.from(hashPw(String(b.password || ''), u ? u.salt : 'none'), 'hex');
      const ok = u && crypto.timingSafeEqual(given, Buffer.from(u.hash, 'hex'));
      if (!ok) {
        a.n += 1; if (a.n >= 8) { a.n = 0; a.until = Date.now() + 60000; }
        attempts.set(ip, a);
        return send(res, 401, { error: 'Incorrect e-mail or password' });
      }
      attempts.delete(ip);
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, u.email);
      return send(res, 200, { token, user: publicUser(u) });
    }
    if (req.method === 'GET' && url.pathname === '/api/me') return user ? send(res, 200, { user: publicUser(user) }) : send(res, 401, { error: 'Not signed in' });
    if (req.method === 'POST' && url.pathname === '/api/logout') {
      const m = /^Bearer (.+)$/.exec(req.headers.authorization || ''); if (m) sessions.delete(m[1]);
      return send(res, 200, { ok: true });
    }

    // ---- Public catalogue ----
    if (req.method === 'GET' && url.pathname === '/api/products') return send(res, 200, { products: PRODUCTS, paymentMethods: PAYMENT_METHODS });

    // ---- Orders ----
    if (req.method === 'GET' && url.pathname === '/api/orders') {
      if (!user) return send(res, 401, { error: 'Please log in' });
      const all = readJson(ORDERS_FILE);
      return send(res, 200, { orders: (user.role === 'admin' ? all : all.filter((o) => o.userEmail === user.email)).slice().reverse() });
    }
    if (req.method === 'GET' && url.pathname.startsWith('/api/orders/')) {
      // Public tracking by order number: only non-personal fields are returned
      const o = readJson(ORDERS_FILE).find((x) => x.orderNo === decodeURIComponent(url.pathname.split('/').pop()).toUpperCase());
      return o ? send(res, 200, { order: { orderNo: o.orderNo, status: o.status, items: o.items, total: o.total } }) : send(res, 404, { error: 'Order not found' });
    }
    if (req.method === 'POST' && url.pathname === '/api/orders') {
      if (!user) return send(res, 401, { error: 'Please log in to place an order' });
      const r = createOrder(await readBody(req), user);
      return r.errors ? send(res, 400, { errors: r.errors }) : send(res, 201, { order: r.order });
    }
    if (req.method === 'PATCH' && url.pathname.startsWith('/api/orders/')) {
      if (!user || user.role !== 'admin') return send(res, 403, { error: 'Admins only' });
      const status = String((await readBody(req)).status || '');
      if (!ORDER_STATUSES.includes(status)) return send(res, 400, { error: 'Invalid status' });
      const orders = readJson(ORDERS_FILE);
      const o = orders.find((x) => x.orderNo === decodeURIComponent(url.pathname.split('/').pop()).toUpperCase());
      if (!o) return send(res, 404, { error: 'Order not found' });
      o.status = status; writeJson(ORDERS_FILE, orders);
      return send(res, 200, { order: o });
    }
    if (req.method === 'GET' && url.pathname === '/api/admin/summary') {
      if (!user || user.role !== 'admin') return send(res, 403, { error: 'Admins only' });
      const orders = readJson(ORDERS_FILE);
      return send(res, 200, {
        orders: orders.length,
        revenue: orders.filter((o) => o.status !== 'Cancelled').reduce((t, o) => t + o.total, 0),
        pending: orders.filter((o) => ['Placed', 'Preparing', 'Out for delivery'].includes(o.status)).length,
        subscribers: readJson(NEWSLETTER_FILE).length,
        statuses: ORDER_STATUSES
      });
    }
    if (req.method === 'POST' && url.pathname === '/api/newsletter') {
      const email = String((await readBody(req)).email || '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return send(res, 400, { error: 'Please enter a valid e-mail' });
      const list = readJson(NEWSLETTER_FILE);
      if (!list.includes(email)) { list.push(email); writeJson(NEWSLETTER_FILE, list); }
      return send(res, 201, { ok: true });
    }
    return send(res, 404, { error: 'Not found' });
  } catch (e) { return send(res, 400, { error: e.message }); }
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) return handleApi(req, res, url);
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, data, MIME[path.extname(file).toLowerCase()] || 'application/octet-stream');
  });
}).listen(PORT, () => console.log(`Sweet Crumbs running at http://localhost:${PORT}`));
