/* TerangaResto — MODE DÉMONSTRATION (prévisualisation uniquement).
   Chargé par assets/js/chargeur.js seulement si :
     - l'adresse est une prévisualisation Vercel de ce projet (jamais terangaresto.com, ses
       sous-domaines, un domaine personnalisé ou l'alias de production), et
     - la démonstration a été demandée par ?demo=vitrine | gestionnaire | admin.
   Toutes les requêtes vers Supabase sont interceptées dans le navigateur et servies par une
   base fictive locale : aucune requête n'atteint Supabase, aucune donnée réelle n'est lue ni
   écrite, aucun paiement, e-mail ou message WhatsApp n'est envoyé. ?demo=off quitte le mode. */
(function () {
  'use strict';
  var MODE = (function () { try { return sessionStorage.getItem('tr_demo') || ''; } catch (e) { return ''; } })();
  if (!MODE) return;
  var DB_KEY = 'tr_demo_db_v1', SB_KEY = 'sb-nkbvzfdnhsyyjrwwtjfc-auth-token';
  var BANNER = 'MODE DÉMONSTRATION — DONNÉES FICTIVES — AUCUNE COMMANDE NI TRANSACTION RÉELLE.';
  var realFetch = window.fetch.bind(window);
  var RealWebSocket = window.WebSocket;
  var DAY = 864e5, now = Date.now();
  var iso = function (d) { return new Date(now + d * DAY).toISOString(); };
  var uid = function () { return 'demo-' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  /* ---------- Images fictives (SVG, aucune ressource externe) ---------- */
  function svg(body, w, h) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + ' ' + h + '">' + body + '</svg>'); }
  function dish(emoji, c1, c2) { return svg('<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect width="600" height="450" fill="url(#g)"/><circle cx="300" cy="235" r="150" fill="#fff" opacity=".9"/><text x="300" y="285" font-size="150" text-anchor="middle">' + emoji + '</text>', 600, 450); }
  var LOGO = svg('<rect width="256" height="256" rx="56" fill="#1F6B45"/><circle cx="128" cy="128" r="86" fill="#E8871E"/><text x="128" y="152" font-family="Georgia,serif" font-size="78" font-weight="700" fill="#fff" text-anchor="middle">CF</text>', 256, 256);
  var COVER = svg('<defs><linearGradient id="c" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2B1810"/><stop offset=".55" stop-color="#8A3B12"/><stop offset="1" stop-color="#E8871E"/></linearGradient></defs><rect width="1600" height="620" fill="url(#c)"/><g opacity=".18" fill="#fff"><circle cx="220" cy="140" r="90"/><circle cx="1350" cy="480" r="140"/><circle cx="980" cy="120" r="60"/></g><text x="800" y="360" font-size="190" text-anchor="middle">🍲 🥘 🍹</text>', 1600, 620);

  /* ---------- Données fictives ---------- */
  var DEMO_USER_ID = '00000000-0000-4000-8000-00000000d3m0'.replace('d3m0', 'de00');
  var RID = '00000000-0000-4000-8000-0000000000a1';
  function seed() {
    var restaurant = {
      id: RID, owner_id: DEMO_USER_ID, created: true, name: 'Chez Fatou (démo)', slug: 'chez-fatou-demo', type: 'Restaurant sénégalais',
      logo_data_url: LOGO, cover_data_url: COVER, primary_color: '#E8871E', secondary_color: '#1F6B45', text_color: '#2B1810',
      address: 'Rue fictive 12, Plateau', city: 'Dakar', phone: '+221 70 000 00 00',
      hours: [0, 1, 2, 3, 4, 5, 6].map(function (i) { return { open: true, from: i < 5 ? '11:00' : '12:00', to: i < 5 ? '22:30' : '23:30' }; }),
      delivery: { enabled: true, fee: 1000, min: 2000, zones: [{ id: 'z1', name: 'Plateau', fee: 1000 }, { id: 'z2', name: 'Médina', fee: 1500 }, { id: 'z3', name: 'Almadies', fee: 2500 }], modes: { own: { enabled: true, allowCashOnDelivery: true }, express: { enabled: true, fee: 1500 } } },
      social: { whatsapp: { enabled: true, value: '+221 70 000 00 00' }, instagram: { enabled: true, value: 'https://instagram.com/' }, tiktok: { enabled: false, value: '' }, facebook: { enabled: true, value: 'https://facebook.com/' }, galleryPhotos: [] },
      payment_toggles: { cash: true, wave: true, wave_link: '', orange_money: true, orange_money_link: '', on_delivery: true, card: false },
      show_map: false, maps_link: '', notifications_enabled: true, plan: 'pro', is_published: true, subscription_status: 'active', billing_cycle: 'monthly',
      trial_ends_at: iso(-50), current_period_end: iso(18), last_renewed_at: iso(-12), created_at: iso(-60),
      hero_title: 'La teranga dans votre assiette', hero_subtitle: 'Thieboudienne, yassa, mafé et jus locaux — préparés chaque jour.',
      order_notification_email: 'commandes@exemple.invalid', order_notification_email_verified: true, order_notification_email_pending: '', order_notification_channel: 'whatsapp'
    };
    var cats = [['plats', 'Plats du jour', 0], ['grillades', 'Grillades', 1], ['desserts', 'Desserts', 2], ['boissons', 'Boissons', 3]].map(function (c, i) { return { id: 100 + i, restaurant_id: RID, key: c[0], label: c[1], sort_order: c[2], visible_on_home: true, created_at: iso(-55) }; });
    var P = [
      ['Thieboudienne', 'plats', 3500, '🍛', '#F7B267', '#F4845F', [{ name: 'Portion normale', price: 3500 }, { name: 'Grande portion', price: 4500 }], 25],
      ['Yassa poulet', 'plats', 3000, '🍗', '#F9C74F', '#F8961E', [], 20],
      ['Mafé bœuf', 'plats', 3500, '🥘', '#E9C46A', '#D08C60', [], 18],
      ['Dibi agneau', 'grillades', 5000, '🍖', '#E76F51', '#9C3D2A', [{ name: '250 g', price: 5000 }, { name: '500 g', price: 9000 }], 12],
      ['Brochettes de poisson', 'grillades', 4000, '🐟', '#90BE6D', '#43AA8B', [], 4],
      ['Thiakry', 'desserts', 1500, '🍮', '#FFE5B4', '#F4A261', [], 30],
      ['Beignets sucrés', 'desserts', 1000, '🍩', '#FFD6A5', '#E09F3E', [], 0],
      ['Bissap', 'boissons', 1000, '🍹', '#B5179E', '#7209B7', [{ name: '33 cl', price: 1000 }, { name: '1 L', price: 2500 }], 40],
      ['Bouye (pain de singe)', 'boissons', 1000, '🥛', '#F1FAEE', '#A8DADC', [], 22],
      ['Café Touba', 'boissons', 500, '☕', '#B08968', '#7F5539', [], 50]
    ];
    var products = P.map(function (p, i) { return { id: '00000000-0000-4000-8000-0000000001' + (10 + i), restaurant_id: RID, cat: p[1], name: p[0], desc: 'Recette maison fictive pour la démonstration.', price: p[2], prep: 15, active: true, available: p[7] > 0, photo: dish(p[3], p[4], p[5]), variants: p[6], variants_required: p[6].length > 0, stock: p[7], threshold: 5, created_at: iso(-50 + i), gallery_photos: [] }; });
    var names = ['Awa N.', 'Moussa D.', 'Khady S.', 'Ibrahima F.', 'Mariama B.', 'Ousmane K.', 'Ndeye G.', 'Cheikh T.', 'Aminata L.', 'Pape M.', 'Fatou C.', 'Abdou W.'];
    var statuses = ['new', 'new', 'preparing', 'ready', 'delivering', 'completed', 'completed', 'completed', 'completed', 'cancelled', 'completed', 'completed'];
    var orders = names.map(function (n, i) {
      var p1 = products[i % products.length], p2 = products[(i + 7) % products.length], qty = 1 + (i % 3);
      var delivery = i % 3 === 0, sub = p1.price * qty + p2.price, fee = delivery ? 1000 : 0;
      return { id: '00000000-0000-4000-8000-0000000002' + (10 + i), restaurant_id: RID, num: String(1001 + i), client: n, phone: '+221 70 000 00 ' + String(10 + i), type: delivery ? 'Livraison' : (i % 3 === 1 ? 'Sur place' : 'À emporter'), table: i % 3 === 1 ? String(2 + i % 6) : '', items: [{ name: p1.name, qty: qty, price: p1.price }, { name: p2.name, qty: 1, price: p2.price }], subtotal: sub, delivery_fee: fee, total: sub + fee, pay: ['cash', 'wave', 'orange_money'][i % 3], pay_status: statuses[i] === 'completed' ? 'paid' : 'pending', status: statuses[i], created_at: iso(-(i * 0.9) - 0.02), notes: i % 4 === 0 ? 'Sans piment' : '', address: delivery ? 'Adresse fictive ' + (i + 1) : '', delivery_zone: delivery ? 'Plateau' : '', delivery_mode: delivery ? 'own' : '', email_notify_token: 'demo-token-' + i };
    });
    var others = [['Le Baobab (démo)', 'le-baobab-demo', 'starter', 'active'], ['Saveurs de Ziguinchor (démo)', 'saveurs-ziguinchor-demo', 'free', 'trialing'], ['Dibiterie du Port (démo)', 'dibiterie-port-demo', 'pro', 'expired'], ['Café Teranga (démo)', 'cafe-teranga-demo', 'free', 'active'], ['La Calebasse (démo)', 'la-calebasse-demo', 'starter', 'pending_payment']].map(function (o, i) {
      var r = clone(restaurant); r.id = '00000000-0000-4000-8000-0000000000b' + i; r.owner_id = '00000000-0000-4000-8000-00000000f00' + i; r.name = o[0]; r.slug = o[1]; r.plan = o[2]; r.subscription_status = o[3]; r.created_at = iso(-5 - i * 7); r.logo_data_url = null; r.cover_data_url = null; r.order_notification_channel = i % 2 ? 'email' : 'whatsapp'; return r;
    });
    return {
      restaurants: [restaurant].concat(others), categories: cats, products: products, orders: orders,
      reviews: [{ id: 'r1', restaurant_id: RID, order_id: null, client: 'Awa N.', rating: 5, comment: 'Thieboudienne excellent, livraison rapide !', created_at: iso(-2), is_published: true }, { id: 'r2', restaurant_id: RID, order_id: null, client: 'Moussa D.', rating: 4, comment: 'Très bon yassa, je recommande.', created_at: iso(-6), is_published: true }, { id: 'r3', restaurant_id: RID, order_id: null, client: 'Khady S.', rating: 3, comment: 'Bon mais un peu d’attente.', created_at: iso(-9), is_published: false }],
      staff: [{ id: 's1', restaurant_id: RID, user_id: null, name: 'Aïssatou (démo)', email: 'caisse@exemple.invalid', role: 'Caissier', permissions: ['orders', 'pos'], status: 'Actif', code: null, invited_at: iso(-20), expires_at: null }, { id: 's2', restaurant_id: RID, user_id: null, name: 'Lamine (démo)', email: 'cuisine@exemple.invalid', role: 'Cuisine', permissions: ['orders'], status: 'Invité', code: 'DEMO42', invited_at: iso(-1), expires_at: iso(6) }],
      payments: [{ id: 'pay1', restaurant_id: RID, ref_command: 'DEMO-0001', amount: 8000, billing_cycle: 'monthly', status: 'confirmed', created_at: iso(-12), confirmed_at: iso(-12), plan: 'pro' }, { id: 'pay2', restaurant_id: RID, ref_command: 'DEMO-0002', amount: 8000, billing_cycle: 'monthly', status: 'confirmed', created_at: iso(-42), confirmed_at: iso(-42), plan: 'pro' }],
      restaurant_order_whatsapp_recipients: [{ id: 'w1', restaurant_id: RID, phone: '+221700000000', position: 1, is_active: true, created_at: iso(-30), updated_at: iso(-30) }],
      order_notification_deliveries: [], demo_notifications: [], seq: 1100
    };
  }
  var db;
  function load() { try { var s = localStorage.getItem(DB_KEY); if (s) return JSON.parse(s); } catch (e) { } return seed(); }
  function save() { try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) { } }
  db = load(); save();

  /* ---------- Session fictive (gestionnaire / admin) ---------- */
  var user = { id: DEMO_USER_ID, aud: 'authenticated', role: 'authenticated', email: 'demo@terangaresto.invalid', email_confirmed_at: iso(-60), phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: 'Restaurateur démo' }, identities: [], created_at: iso(-60), updated_at: iso(-1) };
  function b64u(o) { return btoa(unescape(encodeURIComponent(JSON.stringify(o)))).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_'); }
  function session() { var exp = Math.floor(Date.now() / 1000) + 3600; return { access_token: b64u({ alg: 'HS256', typ: 'JWT' }) + '.' + b64u({ sub: DEMO_USER_ID, role: 'authenticated', aud: 'authenticated', exp: exp, email: user.email, demo: true }) + '.demo', token_type: 'bearer', expires_in: 3600, expires_at: exp, refresh_token: 'demo-refresh', user: user }; }
  try {
    if (MODE === 'gestionnaire' || MODE === 'admin') { if (!localStorage.getItem(SB_KEY)) localStorage.setItem(SB_KEY, JSON.stringify(session())); localStorage.setItem('tg_returning_user', '1'); localStorage.setItem('tg_last_restaurant_' + DEMO_USER_ID, RID); }
    if (MODE === 'vitrine') localStorage.removeItem(SB_KEY);
  } catch (e) { }

  /* ---------- Bandeau ---------- */
  function banner() {
    if (document.getElementById('trDemoBanner')) return;
    var b = document.createElement('div'); b.id = 'trDemoBanner'; b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:50%;bottom:10px;transform:translateX(-50%);z-index:2147483647;max-width:calc(100vw - 20px);background:#B42318;color:#fff;font:700 11.5px/1.35 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;letter-spacing:.02em;padding:7px 12px;border-radius:999px;box-shadow:0 6px 18px rgba(0,0,0,.25);text-align:center;pointer-events:none;opacity:.95';
    b.textContent = BANNER; document.body.appendChild(b);
  }
  function toastDemo(msg) {
    var t = document.createElement('div'); t.style.cssText = 'position:fixed;right:12px;top:12px;z-index:2147483647;max-width:340px;background:#101827;color:#fff;font:600 12.5px/1.4 system-ui,sans-serif;padding:10px 14px;border-radius:12px;box-shadow:0 10px 24px rgba(0,0,0,.25)';
    t.textContent = msg; (document.body || document.documentElement).appendChild(t); setTimeout(function () { t.remove(); }, 6000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', banner); else banner();
  try { console.info('[TerangaResto] ' + BANNER + ' (mode : ' + MODE + ')'); } catch (e) { }

  /* ---------- Émulation PostgREST ---------- */
  function col(row, key) {
    var m = key.match(/^([a-z_]+)->>?(.+)$/);
    if (m) { var v = row[m[1]]; return v && typeof v === 'object' ? v[m[2]] : undefined; }
    return row[key];
  }
  function test(row, key, expr) {
    if (key === 'or' || key === 'and') return true;
    var neg = false; if (expr.indexOf('not.') === 0) { neg = true; expr = expr.slice(4); }
    var i = expr.indexOf('.'), op = expr.slice(0, i), raw = expr.slice(i + 1), v = col(row, key), r;
    var sv = v === null || v === undefined ? null : (typeof v === 'object' ? JSON.stringify(v) : String(v));
    switch (op) {
      case 'eq': r = sv === raw; break; case 'neq': r = sv !== raw; break;
      case 'gt': r = Number(v) > Number(raw) || (sv !== null && sv > raw && isNaN(Number(raw))); break;
      case 'gte': r = Number(v) >= Number(raw) || (sv !== null && sv >= raw && isNaN(Number(raw))); break;
      case 'lt': r = Number(v) < Number(raw) || (sv !== null && sv < raw && isNaN(Number(raw))); break;
      case 'lte': r = Number(v) <= Number(raw) || (sv !== null && sv <= raw && isNaN(Number(raw))); break;
      case 'is': r = raw === 'null' ? v === null || v === undefined : String(v) === raw; break;
      case 'in': r = raw.replace(/^\(|\)$/g, '').split(',').map(function (s) { return s.replace(/^"|"$/g, ''); }).indexOf(sv) >= 0; break;
      case 'like': case 'ilike': var re = new RegExp('^' + raw.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/%/g, '.*') + '$', op === 'ilike' ? 'i' : ''); r = sv !== null && re.test(sv); break;
      case 'cs': r = false; break;
      default: r = true;
    }
    return neg ? !r : r;
  }
  function project(row, select) {
    if (!select || select === '*') return clone(row);
    var out = {}, parts = select.split(/,(?![^(]*\))/);
    parts.forEach(function (p) {
      p = p.trim(); if (!p) return; if (p === '*') { Object.assign(out, clone(row)); return; }
      if (p.indexOf('(') >= 0) return; // relations imbriquées : non émulées
      var alias = null, m = p.match(/^([A-Za-z_][\w]*):(.+)$/); if (m) { alias = m[1]; p = m[2]; }
      p = p.replace(/::\w+$/, '').replace(/^"|"$/g, '');
      var name = alias || (p.indexOf('->') >= 0 ? p.split(/->>?/).pop() : p);
      out[name] = clone(col(row, p) === undefined ? null : col(row, p));
    });
    return out;
  }
  function respond(status, body, headers) { return new Response(body === undefined ? null : (typeof body === 'string' ? body : JSON.stringify(body)), { status: status, headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}) }); }
  function rest(url, method, headers, bodyText) {
    var table = url.pathname.split('/')[3], q = url.searchParams, rows = (db[table] = db[table] || []);
    var accept = headers.get('accept') || '', prefer = headers.get('prefer') || '';
    var filters = []; q.forEach(function (v, k) { if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].indexOf(k) < 0) filters.push([k, v]); });
    var match = function (r) { return filters.every(function (f) { return test(r, f[0], f[1]); }); };
    var result, status = 200;
    if (method === 'GET' || method === 'HEAD') {
      result = rows.filter(match);
      var order = q.get('order'); if (order) order.split(',').reverse().forEach(function (o) { var s = o.split('.'), k = s[0], desc = s.indexOf('desc') > 0; result.sort(function (a, b) { var x = col(a, k), y = col(b, k); if (x === y) return 0; if (x === null || x === undefined) return 1; if (y === null || y === undefined) return -1; return (x > y ? 1 : -1) * (desc ? -1 : 1); }); });
      var total = result.length, off = Number(q.get('offset') || 0), lim = q.get('limit') ? Number(q.get('limit')) : Infinity;
      var range = headers.get('range'); if (range) { var rm = range.match(/(\d+)-(\d+)/); if (rm) { off = Number(rm[1]); lim = Number(rm[2]) - off + 1; } }
      result = result.slice(off, off + lim).map(function (r) { return project(r, q.get('select')); });
      var cr = (result.length ? off + '-' + (off + result.length - 1) : '*') + '/' + total;
      if (method === 'HEAD') return respond(200, undefined, { 'Content-Range': cr });
      if (accept.indexOf('vnd.pgrst.object') >= 0) { if (result.length !== 1) return respond(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned', details: 'Results contain ' + result.length + ' rows' }); return respond(200, result[0], { 'Content-Range': cr }); }
      return respond(200, result, { 'Content-Range': cr });
    }
    var payload = bodyText ? JSON.parse(bodyText) : null, changed = [];
    if (method === 'POST') {
      (Array.isArray(payload) ? payload : [payload]).forEach(function (p) {
        var row = Object.assign({ id: uid(), created_at: new Date().toISOString() }, p);
        if (table === 'order_notification_deliveries' && rows.some(function (r) { return r.order_id === row.order_id && r.recipient_id === row.recipient_id; })) { status = 409; return; }
        var ex = prefer.indexOf('merge-duplicates') >= 0 ? rows.find(function (r) { return r.id === row.id; }) : null;
        if (ex) Object.assign(ex, p), changed.push(ex); else rows.push(row), changed.push(row);
      });
      if (status === 409) return respond(409, { code: '23505', message: 'duplicate key value violates unique constraint (démonstration)' });
      status = 201;
    } else if (method === 'PATCH') { rows.filter(match).forEach(function (r) { Object.assign(r, payload); changed.push(r); }); }
    else if (method === 'DELETE') { changed = rows.filter(match); db[table] = rows.filter(function (r) { return !match(r); }); }
    save(); emitChanges(table, method, changed);
    if (prefer.indexOf('return=representation') < 0) return respond(method === 'POST' ? 201 : 204, undefined);
    var out = changed.map(function (r) { return project(r, q.get('select')); });
    if (accept.indexOf('vnd.pgrst.object') >= 0) return out.length === 1 ? respond(status, out[0]) : respond(406, { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' });
    return respond(status, out);
  }

  /* ---------- RPC ---------- */
  function rpc(name, args) {
    var r = db.restaurants.find(function (x) { return x.id === (args && args.p_restaurant_id); });
    switch (name) {
      case 'save_public_order_idem':
      case 'save_public_order': {
        var o = Object.assign({}, args.p_order || {});
        var row = { id: uid(), restaurant_id: args.p_restaurant_id, num: String(++db.seq), client: o.client || 'Client démo', phone: o.phone || '', type: o.type || '', table: o.table || '', items: o.items || [], subtotal: Number(o.subtotal || 0), delivery_fee: Number(o.deliveryFee || o.delivery_fee || 0), total: Number(o.total || 0), pay: o.pay || 'cash', pay_status: 'pending', status: 'new', created_at: new Date().toISOString(), notes: o.notes || '', address: o.address || '', delivery_zone: o.deliveryZone || o.delivery_zone || '', delivery_mode: o.deliveryMode || o.delivery_mode || '', email_notify_token: 'demo-' + uid() };
        db.orders.push(row); save(); emitChanges('orders', 'POST', [row]);
        return row;
      }
      case 'track_order': return db.orders.filter(function (x) { return x.restaurant_id === args.p_restaurant_id && String(x.num) === String(args.p_num); }).map(function (x) { return { id: x.id, num: x.num, status: x.status, pay_status: x.pay_status, total: x.total, type: x.type, created_at: x.created_at, address: x.address, delivery_zone: x.delivery_zone }; });
      case 'is_slug_available': return !db.restaurants.some(function (x) { return x.slug === String(args.p_slug || ''); });
      case 'sync_my_subscription_expiry': return db.restaurants.find(function (x) { return x.owner_id === DEMO_USER_ID; }) || null;
      case 'create_my_restaurant': return null;
      default: return null;
    }
  }

  /* ---------- Fonctions Edge (toutes simulées) ---------- */
  function adminApi(action, args) {
    var R = db.restaurants, count = function (f) { return R.filter(f).length; };
    var plans = { free: count(function (r) { return r.plan === 'free'; }), starter: count(function (r) { return r.plan === 'starter'; }), premium: count(function (r) { return r.plan === 'pro' || r.plan === 'premium'; }) };
    var subs = {}; ['active', 'trialing', 'expired', 'pending_payment', 'cancelled'].forEach(function (s) { subs[s] = count(function (r) { return r.subscription_status === s; }); });
    var conf = db.payments.filter(function (p) { return p.status === 'confirmed'; });
    var trend = []; for (var d = 13; d >= 0; d--) { var day = new Date(now - d * DAY).toISOString().slice(0, 10); trend.push({ day: day, signups: count(function (r) { return String(r.created_at).slice(0, 10) === day; }) }); }
    var page = Number(args.page || 1), size = Number(args.page_size || 20);
    var withOwner = function (r) { return Object.assign({}, r, { owner_email: 'proprietaire-' + r.slug + '@exemple.invalid', custom_domain: null, domain_status: 'default', custom_domain_status: 'default', whatsapp_phones: db.restaurant_order_whatsapp_recipients.filter(function (w) { return w.restaurant_id === r.id && w.is_active; }).map(function (w) { return w.phone; }), channel_status: r.order_notification_channel === 'whatsapp' ? (r.id === RID ? 'configured' : 'missing_recipient') : 'configured', logo_data_url: undefined, cover_data_url: undefined }); };
    var list = function (rows) { var s = String(args.search || '').toLowerCase(); rows = rows.filter(function (r) { return (!s || (r.name + ' ' + r.slug).toLowerCase().indexOf(s) >= 0) && (!args.plan || r.plan === args.plan || (args.plan === 'pro' && r.plan === 'premium')) && (!args.status || r.subscription_status === args.status); }); return { rows: rows.slice((page - 1) * size, page * size).map(withOwner), total: rows.length, page: page, page_size: size }; };
    switch (action) {
      case 'session': {
        var m = (typeof initializeAdminConsole === 'function' ? String(initializeAdminConsole) : '').match(/\['([^']+)'/);
        return { administrator: true, email: m ? m[1] : 'admin@exemple.invalid', demo: true };
      }
      case 'users_count': return { count: R.length + 2, last_updated_at: new Date().toISOString() };
      case 'overview': return { restaurants: { total: R.length }, plans: plans, subscriptions: subs, registrations: { period: count(function (r) { return new Date(r.created_at).getTime() > now - 30 * DAY; }) }, renewals: { restaurants_with_last_renewal_date_in_period: count(function (r) { return r.last_renewed_at; }) }, payments: { confirmed: conf.length, confirmed_amount: conf.reduce(function (a, p) { return a + p.amount; }, 0), failed: 0, other_status: db.payments.length - conf.length }, domains: { configured: 0, active: 0, non_active_or_unknown: 0 }, channels: { email: count(function (r) { return r.order_notification_channel === 'email'; }), whatsapp: count(function (r) { return r.order_notification_channel === 'whatsapp'; }), unknown: 0 }, trend: trend };
      case 'restaurants': case 'subscriptions': case 'domains': case 'channels': return list(R.slice());
      case 'restaurant_detail': { var r = R.find(function (x) { return x.id === args.restaurant_id; }) || R[0]; return { restaurant: withOwner(r), product_count: db.products.filter(function (p) { return p.restaurant_id === r.id; }).length, staff_count: db.staff.filter(function (s) { return s.restaurant_id === r.id; }).length, payment_count: db.payments.filter(function (p) { return p.restaurant_id === r.id; }).length, whatsapp_phones: withOwner(r).whatsapp_phones }; }
      case 'payments': return { rows: db.payments.map(function (p) { return Object.assign({ restaurant_name: (R.find(function (r) { return r.id === p.restaurant_id; }) || {}).name }, p); }), total: db.payments.length, page: 1, page_size: size, period: { start: iso(-30), end: iso(0) } };
      case 'order_analytics': { var os = db.orders, ok = os.filter(function (o) { return o.status !== 'cancelled'; }), rev = ok.reduce(function (a, o) { return a + Number(o.total); }, 0); var daily = []; for (var i = 13; i >= 0; i--) { var dd = new Date(now - i * DAY).toISOString().slice(0, 10); daily.push({ day: dd, orders: os.filter(function (o) { return String(o.created_at).slice(0, 10) === dd; }).length }); } return { total_orders: os.length, eligible_orders: ok.length, order_revenue: rev, confirmed_amount: os.filter(function (o) { return o.pay_status === 'paid'; }).reduce(function (a, o) { return a + Number(o.total); }, 0), average_basket: ok.length ? Math.round(rev / ok.length) : null, daily: daily }; }
      case 'audit_log': return { rows: [{ created_at: iso(-0.1), actor_email: 'admin@exemple.invalid', action: 'overview', target_type: 'Plateforme', target_id: '', result: 'confirmed' }], total: 1, page: 1, page_size: 20 };
      case 'gmail_status': return { connected: false, demo: true };
      case 'email_template_get': return { persisted: false, updated_at: null };
      case 'notifications': return { rows: db.demo_notifications.slice().reverse(), total: db.demo_notifications.length, page: 1, page_size: 20 };
      case 'reminders_list': case 'campaigns_list': case 'campaign_recipients': return { rows: [], total: 0, page: 1, page_size: 20 };
      case 'reminder_summary': case 'campaign_quota_status': return {};
      default: throw { demo: true, message: 'Action « ' + action + ' » désactivée en mode démonstration.' };
    }
  }
  /* Programme ambassadeurs (console d'administration) : lecture seule, données fictives.
     Toute action d'écriture (bonus, correction, retrait, suspension, suppression) est refusée. */
  function ambassadorApi(action, body) {
    if (MODE !== 'admin' || action.indexOf('admin_') !== 0) return { ok: false, code: 'DEMO_DISABLED', message: 'Programme ambassadeurs : action désactivée en mode démonstration.' };
    var profils = [
      { id: 'demo-amb-1', full_name: 'Awa Diop (démo)', email: 'awa@exemple.invalid', code: 'AWA-DEMO', status: 'active', social_display_name: '', avatar_url: '' },
      { id: 'demo-amb-2', full_name: 'Moussa Ndiaye (démo)', email: 'moussa@exemple.invalid', code: 'MOUSSA-DEMO', status: 'active', social_display_name: '', avatar_url: '' }];
    var solde = function (i) { return { total_commissions: i ? 4500 : 12000, available_balance: i ? 4500 : 9000, pending_withdrawals: 0 }; };
    var mois = [-2, -1, 0].map(function (m) { var d = new Date(); d.setDate(1); d.setMonth(d.getMonth() + m); return { month_start: d.toISOString().slice(0, 10), amount: [3000, 6000, 7500][m + 2] }; });
    switch (action) {
      case 'admin_overview': return { ok: true, result: { total_profiles: 2, active_profiles: 2, referrals: 3, commissions: 16500, pending_withdrawals: 0, paid: 3000, monthly_commissions: mois } };
      case 'admin_list': return { ok: true, result: { rows: profils.map(function (p, i) { return { profile: p, balance: solde(i), referral_count: i ? 1 : 2 }; }), total: 2 } };
      case 'admin_withdrawals': return { ok: true, result: { rows: [], total: 0 } };
      case 'admin_detail': { var i = Math.max(0, profils.findIndex(function (p) { return p.id === body.ambassador_id; }));
        return { ok: true, result: { profile: Object.assign({ history_visible: true }, profils[i]), balance: solde(i), referrals: [], referrals_count: i ? 1 : 2, withdrawals: [], withdrawals_count: 0, ledger: [], ledger_count: 0 } }; }
      default: return { ok: false, code: 'DEMO_DISABLED', message: 'Action d’administration désactivée en mode démonstration : aucune donnée n’est modifiée.' };
    }
  }

  function edge(name, body) {
    switch (name) {
      case 'admin-console-api':
        if (MODE !== 'admin') return { ok: false, code: 'ADMIN_FORBIDDEN', message: 'Administration non disponible dans ce mode de démonstration.' };
        try { return { ok: true, result: adminApi(String(body.action || ''), body) }; } catch (e) { return { ok: false, code: 'DEMO_DISABLED', message: e.message || String(e) }; }
      case 'send-order-whatsapp-notification': {
        var rid = body.restaurant_id, rec = db.restaurant_order_whatsapp_recipients.filter(function (w) { return w.restaurant_id === rid && w.is_active; });
        if (body.action === 'ensure_default') return { ok: true, recipients: rec };
        var o = db.orders.find(function (x) { return x.id === body.order_id && x.restaurant_id === rid && x.email_notify_token === body.token; });
        if (!o) return { error: 'Commande introuvable ou jeton invalide (démonstration).' };
        rec.forEach(function (w) { db.demo_notifications.push({ created_at: new Date().toISOString(), channel: 'whatsapp', to: w.phone, order_num: o.num, status: 'simulated' }); });
        save(); setTimeout(function () { toastDemo('WhatsApp simulé : commande #' + o.num + ' envoyée au numéro du restaurant (' + (rec.map(function (w) { return w.phone; }).join(', ') || 'aucun numéro') + '). Aucun message réel.'); }, 400);
        return { ok: true, simulated: true, results: rec.map(function (w) { return { phone: w.phone, ok: true, simulated: true }; }) };
      }
      case 'send-order-email': case 'manage-order-email':
        db.demo_notifications.push({ created_at: new Date().toISOString(), channel: 'email', to: 'adresse du restaurant', status: 'simulated' }); save();
        return { ok: true, simulated: true };
      case 'ambassador-api': return ambassadorApi(String(body.action || ''), body);
      case 'paytech-checkout': return { error: 'Paiement désactivé en mode démonstration : aucune transaction n’est créée.' };
      case 'ai-agency': return { reply: 'Mode démonstration : l’assistant IA ne contacte aucun service.', message: 'Mode démonstration.' };
      default: return { error: 'Fonction « ' + name + ' » désactivée en mode démonstration.' };
    }
  }

  /* ---------- Auth (GoTrue) ---------- */
  function auth(url, method, headers, bodyText) {
    var p = url.pathname.replace(/^\/auth\/v1/, ''), bearer = (headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    var isDemoToken = bearer.split('.').length === 3 && bearer.slice(-5) === '.demo';
    if (p === '/user' && method === 'GET') return isDemoToken ? respond(200, user) : respond(401, { code: 401, msg: 'Session de démonstration absente.' });
    if (p === '/user' && method === 'PUT') return respond(200, user);
    if (p === '/token') {
      if (MODE === 'vitrine') return respond(400, { error: 'invalid_grant', error_description: 'Connexion désactivée dans la vitrine de démonstration. Ouvrez le gestionnaire de démonstration.' });
      return respond(200, session());
    }
    if (p === '/logout') return respond(204, undefined);
    if (p === '/settings') return respond(200, { external: { email: true }, disable_signup: true });
    return respond(400, { code: 400, msg: 'Création de compte, OTP et réinitialisation désactivées en mode démonstration.' });
  }

  /* ---------- Interception réseau ---------- */
  function isSupabase(u) { return /\.supabase\.co$/i.test(u.hostname) || /\.supabase\.in$/i.test(u.hostname); }
  window.fetch = function (input, init) {
    var req = input instanceof Request ? input : null;
    var u; try { u = new URL(req ? req.url : String(input), location.href); } catch (e) { return realFetch(input, init); }
    if (!isSupabase(u)) return realFetch(input, init);
    var method = String((init && init.method) || (req && req.method) || 'GET').toUpperCase();
    var headers = new Headers((init && init.headers) || (req && req.headers) || {});
    var bodyP = init && init.body !== undefined && init.body !== null ? Promise.resolve(typeof init.body === 'string' ? init.body : (init.body instanceof FormData ? '' : String(init.body))) : (req ? req.clone().text() : Promise.resolve(''));
    return bodyP.then(function (bodyText) {
      var path = u.pathname;
      return new Promise(function (resolve) { setTimeout(resolve, 60 + Math.random() * 90); }).then(function () {
        if (method === 'OPTIONS') return respond(200, '');
        if (path.indexOf('/rest/v1/rpc/') === 0) return respond(200, rpc(path.split('/').pop(), bodyText ? JSON.parse(bodyText) : {}));
        if (path.indexOf('/rest/v1/') === 0) return rest(u, method, headers, bodyText);
        if (path.indexOf('/auth/v1/') === 0) return auth(u, method, headers, bodyText);
        if (path.indexOf('/functions/v1/') === 0) { var b = {}; try { b = bodyText ? JSON.parse(bodyText) : {}; } catch (e) { } return respond(200, edge(path.split('/')[3], b)); }
        if (path.indexOf('/storage/v1/object/') === 0) return method === 'GET' ? new Response(LOGO, { status: 200 }) : respond(200, { Key: 'demo/' + uid() });
        return respond(404, { message: 'Ressource simulée inexistante (démonstration).' });
      });
    });
  };

  /* ---------- Realtime simulé (WebSocket Phoenix, protocole 1.0 et 2.0) ---------- */
  var sockets = [];
  function FakeSocket(url) {
    var self = this; this.url = url; this.readyState = 0; this.binaryType = 'arraybuffer'; this.protocol = ''; this.extensions = ''; this.bufferedAmount = 0;
    this._v2 = /vsn=2/.test(url); this._listeners = {}; this._joins = {};
    sockets.push(this);
    setTimeout(function () { self.readyState = 1; self._fire('open', {}); }, 30);
  }
  FakeSocket.CONNECTING = 0; FakeSocket.OPEN = 1; FakeSocket.CLOSING = 2; FakeSocket.CLOSED = 3;
  FakeSocket.prototype.addEventListener = function (t, f) { (this._listeners[t] = this._listeners[t] || []).push(f); };
  FakeSocket.prototype.removeEventListener = function (t, f) { this._listeners[t] = (this._listeners[t] || []).filter(function (x) { return x !== f; }); };
  FakeSocket.prototype._fire = function (t, ev) { if (typeof this['on' + t] === 'function') this['on' + t](ev); (this._listeners[t] || []).forEach(function (f) { f(ev); }); };
  FakeSocket.prototype._push = function (joinRef, ref, topic, event, payload) {
    var data = this._v2 ? JSON.stringify([joinRef, ref, topic, event, payload]) : JSON.stringify({ join_ref: joinRef, ref: ref, topic: topic, event: event, payload: payload });
    var self = this; setTimeout(function () { if (self.readyState === 1) self._fire('message', { data: data }); }, 10);
  };
  FakeSocket.prototype.send = function (raw) {
    var m; try { m = JSON.parse(raw); } catch (e) { return; }
    var joinRef, ref, topic, event, payload;
    if (Array.isArray(m)) { joinRef = m[0]; ref = m[1]; topic = m[2]; event = m[3]; payload = m[4]; } else { joinRef = m.join_ref; ref = m.ref; topic = m.topic; event = m.event; payload = m.payload; }
    if (event === 'phx_join') {
      var pc = ((payload && payload.config && payload.config.postgres_changes) || []).map(function (c, i) { return Object.assign({}, c, { id: 9000 + i }); });
      this._joins[topic] = { joinRef: joinRef, changes: pc };
      this._push(joinRef, ref, topic, 'phx_reply', { status: 'ok', response: { postgres_changes: pc } });
      var self = this; setTimeout(function () { self._push(joinRef, null, topic, 'system', { status: 'ok', message: 'Subscribed to PostgreSQL (démonstration)', extension: 'postgres_changes', channel: topic.replace(/^realtime:/, '') }); }, 40);
    } else if (event === 'phx_leave') { delete this._joins[topic]; this._push(joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} }); }
    else if (ref !== null && ref !== undefined) this._push(joinRef, ref, topic, 'phx_reply', { status: 'ok', response: {} });
  };
  FakeSocket.prototype.close = function () { this.readyState = 3; this._fire('close', { code: 1000, reason: 'demo', wasClean: true }); };
  function emitChanges(table, method, rows) {
    var type = method === 'POST' ? 'INSERT' : method === 'PATCH' ? 'UPDATE' : method === 'DELETE' ? 'DELETE' : null; if (!type || !rows.length) return;
    sockets.forEach(function (s) {
      Object.keys(s._joins).forEach(function (topic) {
        var j = s._joins[topic];
        rows.forEach(function (row) {
          var ids = j.changes.filter(function (c) { if (c.table !== table) return false; if (c.event !== '*' && c.event !== type) return false; if (!c.filter) return true; var f = c.filter.match(/^(\w+)=eq\.(.+)$/); return !f || String(row[f[1]]) === f[2]; }).map(function (c) { return c.id; });
          if (ids.length) s._push(j.joinRef, null, topic, 'postgres_changes', { ids: ids, data: { schema: 'public', table: table, commit_timestamp: new Date().toISOString(), eventType: type, type: type, new: type === 'DELETE' ? {} : row, old: type === 'DELETE' ? { id: row.id } : {}, columns: [], errors: null } });
        });
      });
    });
  }
  // Autre onglet de démonstration (ex. vitrine -> gestionnaire) : nouvelles commandes propagées
  window.addEventListener('storage', function (e) {
    if (e.key !== DB_KEY || !e.newValue) return;
    var before = {}; (db.orders || []).forEach(function (o) { before[o.id] = JSON.stringify(o); });
    db = JSON.parse(e.newValue);
    var ins = [], upd = []; db.orders.forEach(function (o) { if (!before[o.id]) ins.push(o); else if (before[o.id] !== JSON.stringify(o)) upd.push(o); });
    emitChanges('orders', 'POST', ins); emitChanges('orders', 'PATCH', upd);
  });
  window.WebSocket = function (url, protocols) { return /supabase\.(co|in)\//i.test(String(url)) ? new FakeSocket(String(url)) : new RealWebSocket(url, protocols); };
  ['CONNECTING', 'OPEN', 'CLOSING', 'CLOSED'].forEach(function (k) { window.WebSocket[k] = RealWebSocket[k]; });
  window.WebSocket.prototype = RealWebSocket.prototype;

  window.__TR_DEMO = { mode: MODE, reset: function () { db = seed(); save(); location.reload(); }, data: function () { return db; } };
})();
