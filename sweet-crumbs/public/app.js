'use strict';
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const peso = (n) => '₱' + Number(n).toLocaleString('en-PH');

  const state = {
    products: [],
    // Default bag matches the wireflow checkout: Strawberry Cake x1 + Croissant Box x1 = ₱1,070
    cart: { 'strawberry-cake': 1, 'croissant-box': 1 },
    cat: 'Cakes',
    fav: new Set(),
    pay: 'Gcash',
    screen: 'splash'
  };
  try { const s = JSON.parse(localStorage.getItem('sc-cart')); if (s && typeof s === 'object') state.cart = s; } catch {}
  // ---------- Auth ----------
  const auth = { token: null, user: null };
  try { auth.token = localStorage.getItem('sc-token'); } catch {}
  async function api(url, opts = {}) {
    const headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (auth.token) headers.Authorization = 'Bearer ' + auth.token;
    const r = await fetch(url, Object.assign({}, opts, { headers }));
    let j = {}; try { j = await r.json(); } catch {}
    return { ok: r.ok, status: r.status, data: j };
  }
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function setAuth(token, user) {
    auth.token = token; auth.user = user;
    try { token ? localStorage.setItem('sc-token', token) : localStorage.removeItem('sc-token'); } catch {}
    $('#nav-orders').hidden = !user;
    $('#nav-admin').hidden = !(user && user.role === 'admin');
    $('#drawer-who').textContent = user ? `${user.name} (${user.role}) - ${user.email}` : 'Browsing as guest';
    $('#btn-auth').textContent = user ? 'Log out' : 'Log in';
  }
  setAuth(auth.token, null);
  let afterLogin = 'home';

  const saveCart = () => { try { localStorage.setItem('sc-cart', JSON.stringify(state.cart)); } catch {} };

  // ---------- Navigation ----------
  function show(name) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    $('#screen-' + name).classList.add('active');
    state.screen = name;
    if (name === 'checkout') renderSummary();
    if (name === 'orders') loadMyOrders();
    if (name === 'admin') loadAdmin();
    if (name === 'login') { $('#e-login').textContent = ''; }
    const sc = $('#screen-' + name + ' .scroll'); if (sc) sc.scrollTop = 0;
  }
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (!g) return;
    e.preventDefault(); const t = g.dataset.go;
    if (t === 'login') afterLogin = 'home';
    show(t);
  });

  // 1 | Splash auto-redirects after about 3 sec
  (function splash() {
    const bar = $('#loader-bar'); let p = 0;
    const t = setInterval(() => { p = Math.min(100, p + 100 / 30); bar.style.width = p + '%'; if (p >= 100) clearInterval(t); }, 100);
    setTimeout(() => show(auth.user ? 'home' : 'landing'), 3000);
  })();

  // ---------- Toast / modal ----------
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 1800); }
  function modal(html) { $('#modal-card').innerHTML = html; $('#modal').classList.add('open'); }
  function closeModal() { $('#modal').classList.remove('open'); }
  $('#modal').addEventListener('click', (e) => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });

  // ---------- Cart ----------
  const cartCount = () => Object.values(state.cart).reduce((a, b) => a + b, 0);
  function updateBadge() {
    const b = $('#bag-count'); const n = cartCount();
    b.textContent = n; b.hidden = n === 0;
  }
  function addToCart(id) {
    state.cart[id] = Math.min(99, (state.cart[id] || 0) + 1);
    saveCart(); updateBadge();
    const bag = $('#btn-bag'); bag.classList.remove('bump'); void bag.offsetWidth; bag.classList.add('bump');
    const p = state.products.find((x) => x.id === id); toast((p ? p.name : 'Item') + ' added to bag');
  }
  function total() { return Object.entries(state.cart).reduce((s, [id, q]) => { const p = state.products.find((x) => x.id === id); return s + (p ? p.price * q : 0); }, 0); }

  // ---------- Rendering ----------
  const starsFor = (r) => { const full = Math.round(r); return '★'.repeat(full) + '☆'.repeat(5 - full); };
  const ICON = {
    bag: '<svg viewBox="0 0 24 24"><path d="M5 7h14l-1 13H6L5 7zM9 7V6a3 3 0 0 1 6 0v1"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6"/><path d="M20 20l-4-4"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 12v7h14v-7"/></svg>',
    heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/></svg>'
  };

  function productCard(p) {
    return `<article class="pcard" data-id="${p.id}">
      <div class="img-card">
        ${p.sale ? '<span class="sale">Sale</span>' : ''}
        <img src="${p.image}" alt="${p.name}" loading="lazy">
        <div class="actions">
          <button data-act="bag" aria-label="Add to bag">${ICON.bag}</button>
          <button data-act="view" aria-label="View details">${ICON.search}</button>
          <button data-act="share" aria-label="Share">${ICON.share}</button>
          <button data-act="fav" class="${state.fav.has(p.id) ? 'fav' : ''}" aria-label="Favorite">${ICON.heart}</button>
        </div>
      </div>
      <div class="pname">${p.name}</div>
      <div class="pdesc">${p.description}</div>
      <div class="stars">${starsFor(p.rating)}<em>${p.rating.toFixed(1)}</em></div>
      <div class="price">${peso(p.price)}</div>
    </article>`;
  }

  function renderList() {
    const items = state.products.filter((p) => p.category === state.cat);
    $('#product-list').innerHTML = items.length ? items.map(productCard).join('') : `<p class="empty">No ${state.cat.toLowerCase()} yet. Fresh batches coming soon!</p>`;
    $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.cat === state.cat));
  }

  function renderFeatured() {
    const p = state.products.find((x) => x.id === 'croissant-box'); if (!p) return;
    $('#featured-box').innerHTML = `<div class="pname">${p.name}</div><div class="pdesc">${p.description}</div>`;
  }

  function renderSummary() {
    const rows = Object.entries(state.cart).filter(([, q]) => q > 0).map(([id, q]) => {
      const p = state.products.find((x) => x.id === id); if (!p) return '';
      return `<div class="srow"><span class="qty-sp">${p.name} x${q}
        <span class="qty"><button data-q="-1" data-id="${id}" aria-label="Decrease">−</button><button data-q="1" data-id="${id}" aria-label="Increase">+</button></span></span>
        <b>${peso(p.price * q)}</b></div>`;
    }).join('');
    $('#summary').innerHTML = rows || '<p class="empty-bag">Your bag is empty.</p>';
    $('#total').textContent = peso(total());
    $$('#pay-chips button').forEach((b) => b.classList.toggle('on', b.dataset.pay === state.pay));
  }

  // ---------- Events ----------
  $('#product-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-act]'); if (!btn) return;
    const id = btn.closest('.pcard').dataset.id; const p = state.products.find((x) => x.id === id);
    const act = btn.dataset.act;
    if (act === 'bag') addToCart(id);
    else if (act === 'fav') { state.fav.has(id) ? state.fav.delete(id) : state.fav.add(id); btn.classList.toggle('fav'); toast(state.fav.has(id) ? 'Saved to favorites' : 'Removed from favorites'); }
    else if (act === 'share') {
      const data = { title: 'Sweet Crumbs', text: `${p.name} - ${peso(p.price)} at Sweet Crumbs`, url: location.href };
      if (navigator.share) navigator.share(data).catch(() => {}); else if (navigator.clipboard) navigator.clipboard.writeText(`${data.text} ${data.url}`).then(() => toast('Link copied')).catch(() => toast('Sharing not supported'));
    } else if (act === 'view') {
      modal(`<h3>${p.name}</h3><p>${p.description}</p><p class="stars" style="color:var(--orange)">${starsFor(p.rating)} ${p.rating.toFixed(1)}</p><p class="price">${peso(p.price)}</p>
        <button class="btn btn-primary" id="m-add">Add to bag</button>`);
      $('#m-add').onclick = () => { addToCart(id); closeModal(); };
    }
  });

  $('#tabs').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.cat = b.dataset.cat; renderList(); });
  $$('[data-goto-cat]').forEach((a) => a.addEventListener('click', () => { state.cat = a.dataset.gotoCat; renderList(); $('#best').scrollIntoView({ behavior: 'smooth' }); }));

  // Any Buy Now opens Checkout (B) ; bag icon opens Checkout (B)
  $$('[data-buy]').forEach((b) => b.addEventListener('click', () => show('checkout')));
  $('#btn-bag').addEventListener('click', () => show('checkout'));
  // Continue shopping returns to Product / Dashboard (C)
  $('#btn-continue').addEventListener('click', () => show('home'));
  $('#btn-back').addEventListener('click', () => show('home'));

  $('#hero-more').addEventListener('click', (e) => { e.preventDefault(); $('#best').scrollIntoView({ behavior: 'smooth' }); });
  $('#feat-more').addEventListener('click', (e) => { e.preventDefault(); state.cat = 'Pastries'; renderList(); $('#best').scrollIntoView({ behavior: 'smooth' }); });

  // Hero carousel dots
  const track = $('#hero-track');
  track.addEventListener('scroll', () => {
    const i = Math.round(track.scrollLeft / track.clientWidth);
    $$('#hero-dots i').forEach((d, k) => d.classList.toggle('on', k === i));
  }, { passive: true });
  $$('#hero-dots i').forEach((d, k) => d.addEventListener('click', () => track.scrollTo({ left: k * track.clientWidth, behavior: 'smooth' })));

  // Drawer
  const drawer = $('#drawer');
  const openDrawer = (o) => { drawer.classList.toggle('open', o); drawer.setAttribute('aria-hidden', String(!o)); };
  $('#btn-menu').addEventListener('click', () => openDrawer(true));
  $('#drawer-dim').addEventListener('click', () => openDrawer(false));
  drawer.addEventListener('click', (e) => {
    const a = e.target.closest('[data-nav]'); if (!a) return; openDrawer(false);
    const t = a.dataset.nav;
    if (t === 'best' || t === 'featured') { show('home'); $('#' + t).scrollIntoView({ behavior: 'smooth' }); }
    else if (t === 'bag') show('checkout'); else if (t === 'track') trackOrder();
    else if (t === 'orders' || t === 'admin') show(t);
  });

  // Checkout: qty, payment, place order
  $('#summary').addEventListener('click', (e) => {
    const b = e.target.closest('[data-q]'); if (!b) return;
    const id = b.dataset.id; const q = (state.cart[id] || 0) + Number(b.dataset.q);
    if (q <= 0) delete state.cart[id]; else state.cart[id] = Math.min(99, q);
    saveCart(); updateBadge(); renderSummary();
  });
  $('#pay-chips').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; state.pay = b.dataset.pay; $('#e-pay').textContent = ''; renderSummary(); });

  function clearErr() { ['name', 'address', 'pay'].forEach((k) => ($('#e-' + k).textContent = '')); $('#f-name').classList.remove('bad'); $('#f-address').classList.remove('bad'); }
  $('#btn-place').addEventListener('click', async () => {
    clearErr();
    if (!auth.user) { afterLogin = 'checkout'; toast('Please log in to place your order'); show('login'); return; }
    const body = { fullName: $('#f-name').value, address: $('#f-address').value, payment: state.pay,
      items: Object.entries(state.cart).map(([id, qty]) => ({ id, qty })) };
    const btn = $('#btn-place'); btn.disabled = true; btn.textContent = 'Placing...';
    try {
      const res = await api('/api/orders', { method: 'POST', body: JSON.stringify(body) });
      const r = res, j = res.data;
      if (res.status === 401) { setAuth(null, null); afterLogin = 'checkout'; toast('Session expired. Please log in again.'); show('login'); }
      else if (!r.ok) {
        const e = j.errors || {};
        if (e.fullName) { $('#e-name').textContent = e.fullName; $('#f-name').classList.add('bad'); }
        if (e.address) { $('#e-address').textContent = e.address; $('#f-address').classList.add('bad'); }
        if (e.payment) $('#e-pay').textContent = e.payment;
        if (e.items) toast(e.items);
      } else {
        const o = j.order;
        state.cart = {}; saveCart(); updateBadge(); renderSummary();
        $('#f-name').value = ''; $('#f-address').value = '';
        modal(`<h3>Order placed!</h3><p>Order no. <b>${o.orderNo}</b></p>
          <div class="ord">${o.items.map((i) => `<div class="srow"><span>${i.name} x${i.qty}</span><b>${peso(i.lineTotal)}</b></div>`).join('')}
          <div class="srow"><span>Delivery</span><b>Free</b></div>
          <div class="srow"><span>Total Price</span><b>${peso(o.total)}</b></div>
          <p>Payment: ${o.payment}</p></div>
          <button class="btn btn-primary" id="m-done">Continue shopping</button>`);
        $('#m-done').onclick = () => { closeModal(); show('home'); };
      }
    } catch { toast('Network error. Please try again.'); }
    btn.disabled = false; btn.textContent = 'Place Order';
  });

  // Track your order
  function trackOrder() {
    modal(`<h3>Track your order</h3><p>Enter your order number</p>
      <input id="t-no" placeholder="e.g. SC-00001" autocapitalize="characters">
      <div id="t-out"></div>
      <button class="btn btn-primary" id="t-go">Track</button>`);
    $('#t-go').onclick = async () => {
      const no = $('#t-no').value.trim(); if (!no) return;
      const r = await fetch('/api/orders/' + encodeURIComponent(no)); const j = await r.json();
      $('#t-out').innerHTML = r.ok
        ? `<div class="ord"><b>${esc(j.order.orderNo)}</b> - ${esc(j.order.status)}<br>${j.order.items.map((i) => i.name + ' x' + i.qty).join(', ')}<br>Total: ${peso(j.order.total)}</div>`
        : '<p style="color:var(--crimson)">Order not found.</p>';
    };
  }
  $('#foot-track').addEventListener('click', trackOrder);
  $('#row-track').addEventListener('click', trackOrder);
  $$('[data-help]').forEach((a) => a.addEventListener('click', () => toast('Our helpdesk is always here to help')));

  // Newsletter
  $('#news-form').addEventListener('submit', async (e) => {
    e.preventDefault(); const m = $('#news-msg');
    const r = await fetch('/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: $('#news-email').value }) });
    const j = await r.json(); m.className = r.ok ? 'ok' : ''; m.textContent = r.ok ? "You're subscribed!" : j.error;
    if (r.ok) $('#news-email').value = '';
  });

  // ---------- Login / logout ----------
  $('#pw-toggle').addEventListener('click', () => { const i = $('#l-pass'); const h = i.type === 'password'; i.type = h ? 'text' : 'password'; $('#pw-toggle').textContent = h ? 'Hide' : 'Show'; });
  $$('[data-demo]').forEach((b) => b.addEventListener('click', () => { const [e, p] = b.dataset.demo.split('|'); $('#l-email').value = e; $('#l-pass').value = p; $('#e-login').textContent = ''; }));
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#e-login'); err.textContent = '';
    const email = $('#l-email').value.trim(), password = $('#l-pass').value;
    if (!email || !password) { err.textContent = 'Please enter your e-mail and password'; return; }
    const btn = $('#btn-login'); btn.disabled = true; btn.textContent = 'Logging in...';
    try {
      const r = await api('/api/login', { method: 'POST', body: JSON.stringify({ email, password }) });
      if (!r.ok) { err.textContent = r.data.error || 'Login failed'; }
      else {
        setAuth(r.data.token, r.data.user); $('#l-pass').value = '';
        toast('Welcome, ' + r.data.user.name);
        show(afterLogin === 'checkout' ? 'checkout' : (r.data.user.role === 'admin' ? 'admin' : 'home'));
        afterLogin = 'home';
      }
    } catch { err.textContent = 'Network error. Please try again.'; }
    btn.disabled = false; btn.textContent = 'Log in';
  });
  $('#btn-auth').addEventListener('click', async () => {
    openDrawer(false);
    if (auth.user) { await api('/api/logout', { method: 'POST' }).catch(() => {}); setAuth(null, null); toast('Logged out'); show('landing'); }
    else { afterLogin = 'home'; show('login'); }
  });

  // ---------- My orders (user) ----------
  const orderCard = (o, admin) => `<div class="o-card" data-no="${esc(o.orderNo)}">
    <div class="o-head"><b>${esc(o.orderNo)}</b><span class="st ${esc(o.status.replace(/\s/g, ''))}">${esc(o.status)}</span></div>
    ${o.items.map((i) => `<div class="srow"><span>${esc(i.name)} x${i.qty}</span><b>${peso(i.lineTotal)}</b></div>`).join('')}
    <div class="srow"><span>Total</span><b>${peso(o.total)}</b></div>
    <div class="o-meta">${new Date(o.createdAt).toLocaleString('en-PH')} - ${esc(o.payment)}${admin ? `<br>${esc(o.fullName)} - ${esc(o.address)}<br>${esc(o.userEmail || '')}` : ''}</div>
    ${admin ? `<select data-status aria-label="Order status">${ORDER_STATUSES.map((s) => `<option${s === o.status ? ' selected' : ''}>${s}</option>`).join('')}</select>` : ''}
  </div>`;
  const ORDER_STATUSES = ['Placed', 'Preparing', 'Out for delivery', 'Delivered', 'Cancelled'];

  async function loadMyOrders() {
    const box = $('#my-orders');
    if (!auth.user) { box.innerHTML = '<p class="o-empty">Please log in to see your orders.</p>'; return; }
    box.innerHTML = '<p class="o-empty">Loading...</p>';
    const r = await api('/api/orders');
    if (!r.ok) { box.innerHTML = '<p class="o-empty">Could not load your orders.</p>'; return; }
    box.innerHTML = r.data.orders.length ? r.data.orders.map((o) => orderCard(o, false)).join('') : '<p class="o-empty">No orders yet. Your first treat is waiting!</p>';
  }

  // ---------- Admin dashboard ----------
  async function loadAdmin() {
    if (!auth.user || auth.user.role !== 'admin') { show('home'); return; }
    const [sum, ord] = await Promise.all([api('/api/admin/summary'), api('/api/orders')]);
    if (!sum.ok || !ord.ok) { toast('Could not load dashboard'); return; }
    const d = sum.data;
    $('#admin-stats').innerHTML = [['Orders', d.orders], ['Revenue', peso(d.revenue)], ['In progress', d.pending], ['Subscribers', d.subscribers]]
      .map(([k, v]) => `<div class="stat"><small>${k}</small><b>${v}</b></div>`).join('');
    $('#admin-orders').innerHTML = ord.data.orders.length ? ord.data.orders.map((o) => orderCard(o, true)).join('') : '<p class="o-empty">No orders yet.</p>';
  }
  $('#admin-orders').addEventListener('change', async (e) => {
    const sel = e.target.closest('[data-status]'); if (!sel) return;
    const no = sel.closest('.o-card').dataset.no;
    const r = await api('/api/orders/' + encodeURIComponent(no), { method: 'PATCH', body: JSON.stringify({ status: sel.value }) });
    if (r.ok) { toast(no + ' marked ' + sel.value); loadAdmin(); } else toast(r.data.error || 'Update failed');
  });

  // ---------- Landing favorites ----------
  function renderLandingFav() {
    $('#landing-fav').innerHTML = state.products.map((p) => `<article class="l-card" data-go="home"><img src="${p.image}" alt="${esc(p.name)}" loading="lazy"><div><b>${esc(p.name)}</b><small>${esc(p.description)}</small><div class="price">${peso(p.price)}</div></div></article>`).join('');
  }

  // ---------- Boot ----------
  fetch('/api/products').then((r) => r.json()).then((d) => {
    state.products = d.products;
    // drop stale cart ids
    Object.keys(state.cart).forEach((id) => { if (!state.products.find((p) => p.id === id)) delete state.cart[id]; });
    renderList(); renderFeatured(); renderLandingFav(); updateBadge();
  }).catch(() => toast('Could not load products'));
  // Restore a saved session
  if (auth.token) api('/api/me').then((r) => { if (r.ok) setAuth(auth.token, r.data.user); else setAuth(null, null); }).catch(() => {});
})();
