// Hosilbor serveri. Qo'shimcha paket kerak emas: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const os = require('os');

const PORT = Number(process.env.PORT) || 5173;
const PUB = path.join(__dirname, 'public');
const DATA = path.join(__dirname, 'data');
const UPLOADS = path.join(DATA, 'uploads');
const DB_FILE = path.join(DATA, 'db.json');
fs.mkdirSync(UPLOADS, { recursive: true });

const REG = ['Toshkent','Samarqand','Andijon',"Farg'ona",'Namangan','Buxoro','Xorazm','Qashqadaryo','Surxondaryo','Jizzax','Sirdaryo','Navoiy',"Qoraqalpog'iston"];
const CAT = ['Sabzavot','Meva','Poliz',"Ko'kat"];
const STEPS = ['Qabul qilindi','Tayyorlanmoqda',"Yo'lda",'Yetkazildi'];
const ACTIVE = ['Kutilmoqda', ...STEPS];
// buyurtma bekor bo'lsa, band qilingan kg e'longa qaytadi
const restore = r => { const i = db.items.find(i => i.id === r.item); if (i) i.qty += r.kg; };
const NAMES = { potato:'Kartoshka', tomato:'Pomidor', cucumber:'Bodring', carrot:'Sabzi', onion:'Piyoz', pepper:'Bolgar qalampiri', cabbage:'Karam', eggplant:'Baqlajon', garlic:'Sarimsoq', zucchini:'Qovoqcha', mushroom:"Qo'ziqorin", apple:'Olma', greenapple:'Yashil olma', redyellow:'Qizil-sariq olma', pear:'Nok', nectarine:'Nektarin', cherry:'Gilos', whitecherry:'Oq gilos', strawberry:'Qulupnay', raspberry:'Malina', plum:"Olxo'ri", grape:'Uzum', redgrape:'Qizil uzum', melon:'Qovun', orange:'Apelsin', kiwi:'Kivi', banana:'Banan', avocado:'Avokado', papaya:'Papayya' };

/* ---------- parol ---------- */
function hash(pass, salt = crypto.randomBytes(16).toString('hex')) {
  return salt + ':' + crypto.scryptSync(pass, salt, 32).toString('hex');
}
function check(pass, stored) {
  const a = Buffer.from(hash(pass, stored.split(':')[0]));
  const b = Buffer.from(stored);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/* ---------- baza (data/db.json) ---------- */
function seed() {
  const price = { potato:5000, tomato:9000, cucumber:8000, carrot:4000, onion:3500, pepper:14000, cabbage:3000, eggplant:7000, garlic:25000, zucchini:5000, mushroom:30000, apple:12000, greenapple:13000, redyellow:12500, pear:16000, nectarine:19000, cherry:35000, whitecherry:38000, strawberry:28000, raspberry:40000, plum:13000, grape:15000, redgrape:17000, melon:7000, orange:22000, kiwi:30000, banana:24000, avocado:60000, papaya:55000 };
  const veg = ['potato','tomato','cucumber','carrot','onion','pepper','cabbage','eggplant','garlic','zucchini','mushroom'];
  return {
    next: 100,
    users: [
      { id: 2, name: 'Akmal aka (namuna)', phone: '901111111', pass: hash('demo12345'), role: 'fermer', region: 'Samarqand', ok: true },
      { id: 3, name: 'Dilnoza (namuna)', phone: '905555555', pass: hash('demo12345'), role: 'xaridor', region: 'Toshkent', ok: true },
    ],
    items: Object.keys(price).map((k, n) => ({ id: n + 10, owner: 2, title: NAMES[k], key: k, img: '', cat: veg.includes(k) ? 'Sabzavot' : k === 'melon' ? 'Poliz' : 'Meva', price: price[k], qty: k === 'potato' ? 500 : 300, min: 10, region: 'Samarqand', desc: "Namuna e'lon: saralangan mahsulot." })),
    reqs: [], notes: [], logs: [], favs: {}, settings: { approval: false },
  };
}
let db;
if (fs.existsSync(DB_FILE)) db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
else db = seed();
function save() {
  fs.writeFileSync(DB_FILE + '.tmp', JSON.stringify(db));
  fs.renameSync(DB_FILE + '.tmp', DB_FILE);
}

/* ---------- admin paroli: birinchi ishga tushishda yaratiladi ---------- */
const ADMIN_FILE = path.join(DATA, 'admin-parol.txt');
if (!fs.existsSync(ADMIN_FILE)) fs.writeFileSync(ADMIN_FILE, crypto.randomBytes(9).toString('base64url') + '\n');
const ADMIN_PASS = fs.readFileSync(ADMIN_FILE, 'utf8').trim();
if (ADMIN_PASS.length < 8) { console.error("data/admin-parol.txt ichidagi parol kamida 8 belgi bo'lsin."); process.exit(1); }
const ADMIN = { id: 1, name: 'Admin', phone: '', role: 'admin', ok: true };
save();

/* ---------- sessiyalar va hozir saytdagilar ---------- */
const sessions = new Map(); // token -> userId
const online = new Map();   // visitorId -> {uid, page, seen, device}
const fails = new Map();    // ip -> {n, until}
const userById = id => id === 1 ? ADMIN : db.users.find(u => u.id === id);
const itemById = id => db.items.find(i => i.id === id);
const nameOf = (u, vid) => u ? u.name : 'Mehmon ' + vid.slice(0, 4);

function log(ctx, text, u = ctx.user) {
  db.logs.unshift({ at: Date.now(), uid: u ? u.id : 0, vid: ctx.vid, name: nameOf(u, ctx.vid), role: u ? u.role : 'mehmon', text });
  if (db.logs.length > 3000) db.logs.length = 3000;
}
const note = (to, text) => { db.notes.unshift({ to, text, read: false }); if (db.notes.length > 2000) db.notes.length = 2000; };

/* ---------- tekshiruvlar ---------- */
class Bad extends Error {}
const must = (cond, msg) => { if (!cond) throw new Bad(msg); };
const str = (v, max, msg) => { must(typeof v === 'string', msg); const t = v.trim(); must(t.length > 0 && t.length <= max, msg); return t; };
const opt = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const num = (v, min, max, msg) => { const n = Number(v); must(v !== '' && v !== null && Number.isInteger(n) && n >= min && n <= max, msg); return n; };
const digits = v => String(v || '').replace(/\D/g, '').replace(/^998(?=\d{9}$)/, '');
const need = (ctx, role) => { must(ctx.user, 'Avval tizimga kiring'); if (role) must(ctx.user.role === role, "Bu amalga ruxsat yo'q"); return ctx.user; };

function startSession(ctx, u) {
  if (ctx.token) sessions.delete(ctx.token);
  const t = crypto.randomBytes(24).toString('hex');
  sessions.set(t, u.id);
  ctx.cookies.push(`sid=${t}; HttpOnly; SameSite=Strict; Path=/; Max-Age=604800`);
  ctx.user = u;
}
function myReq(ctx, id, side) {
  const r = db.reqs.find(r => r.id === Number(id));
  must(r && ctx.user && r[side] === ctx.user.id, "So'rov topilmadi");
  return r;
}

/* ---------- amallar ---------- */
const actions = {
  login(ctx, b) {
    const f = fails.get(ctx.ip) || { n: 0, until: 0 };
    must(Date.now() >= f.until, "Juda ko'p urinish. 1 daqiqadan keyin qayta urining.");
    const login = String(b.phone || '').trim(), pass = String(b.pass || '').slice(0, 100);
    let u = null;
    if (login.toLowerCase() === 'admin') {
      if (check(pass, hash(ADMIN_PASS))) u = ADMIN;
    } else {
      const x = db.users.find(a => a.phone === digits(login));
      if (x && check(pass, x.pass)) u = x;
    }
    if (!u) {
      f.n++; if (f.n >= 5) { f.n = 0; f.until = Date.now() + 60000; }
      fails.set(ctx.ip, f);
      log(ctx, "Noto'g'ri parol bilan kirishga urindi", null); save();
      throw new Bad("Telefon yoki parol noto'g'ri");
    }
    must(!u.blocked, 'Bu akkaunt bloklangan');
    fails.delete(ctx.ip); startSession(ctx, u); log(ctx, 'Tizimga kirdi');
  },
  logout(ctx) {
    if (ctx.user) log(ctx, 'Tizimdan chiqdi');
    sessions.delete(ctx.token); ctx.user = null;
    ctx.cookies.push('sid=; Path=/; Max-Age=0');
  },
  register(ctx, b) {
    const phone = digits(b.phone);
    must(phone.length === 9, "Telefon 9 ta raqam bo'lishi kerak");
    must(!db.users.some(u => u.phone === phone), 'Bu raqam band');
    must(typeof b.pass === 'string' && b.pass.length >= 8 && b.pass.length <= 100, "Parol kamida 8 belgi bo'lsin");
    must(['fermer', 'xaridor'].includes(b.role), "Rol noto'g'ri");
    must(REG.includes(b.region), "Hudud noto'g'ri");
    must(db.users.length < 5000, "Ro'yxat to'lgan");
    const u = { id: db.next++, name: str(b.name, 50, 'Ismni yozing'), phone, pass: hash(b.pass), role: b.role, region: b.region, ok: b.role !== 'fermer' || !db.settings.approval, at: Date.now() };
    db.users.push(u); startSession(ctx, u); log(ctx, "Ro'yxatdan o'tdi");
    if (!u.ok) note(1, 'Yangi fermer tasdiq kutmoqda: ' + u.name);
  },
  add(ctx, b) {
    const u = need(ctx, 'fermer');
    must(CAT.includes(b.cat), "Tur noto'g'ri"); must(REG.includes(b.region), "Hudud noto'g'ri");
    const key = Object.hasOwn(NAMES, b.key) ? b.key : '';
    const item = { id: db.next++, owner: u.id, title: str(b.title, 40, 'Mahsulot nomini yozing'), cat: b.cat, key, img: '', price: num(b.price, 100, 1e8, "Narx noto'g'ri"), qty: num(b.qty, 1, 1e7, "Miqdor noto'g'ri"), min: num(b.min, 1, 1e7, "Eng kam buyurtma noto'g'ri"), region: b.region, desc: opt(b.desc, 300) };
    if (b.photo) {
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(String(b.photo));
      must(m && m[1].length < 700000, "Rasm yaroqsiz yoki juda katta");
      const file = crypto.randomBytes(12).toString('hex') + '.jpg';
      fs.writeFileSync(path.join(UPLOADS, file), Buffer.from(m[1], 'base64'));
      item.img = '/uploads/' + file;
    }
    must(item.img || item.key, 'Tayyor rasmni tanlang yoki rasm yuklang');
    must(item.min <= item.qty, "Eng kam buyurtma bor miqdordan katta bo'lmasin");
    item.at = Date.now();
    db.items.unshift(item); log(ctx, `${item.title} e'lonini joyladi: ${item.qty} kg, ${item.price} so'm/kg`);
  },
  update(ctx, b) {
    const u = need(ctx, 'fermer'), i = itemById(Number(b.id));
    must(i && i.owner === u.id, "E'lon topilmadi");
    i.price = num(b.price, 100, 1e8, "Narx noto'g'ri"); i.qty = num(b.qty, 0, 1e7, "Qoldiq noto'g'ri");
    log(ctx, `${i.title} e'lonini o'zgartirdi: ${i.price} so'm, ${i.qty} kg`);
  },
  del(ctx, b) {
    const u = need(ctx, 'fermer'), i = itemById(Number(b.id));
    must(i && i.owner === u.id, "E'lon topilmadi");
    db.items = db.items.filter(x => x !== i);
    db.reqs.filter(r => r.item === i.id && r.status === 'Kutilmoqda').forEach(r => { r.status = 'Rad etildi'; note(r.buyer, i.title + " e'loni o'chirildi"); });
    log(ctx, i.title + " e'lonini o'chirdi");
  },
  request(ctx, b) {
    const u = need(ctx, 'xaridor'), i = itemById(Number(b.id));
    must(i, "E'lon topilmadi");
    const owner = userById(i.owner);
    must(owner && owner.ok && !owner.blocked, "E'lon hozir faol emas");
    must(i.qty > 0, "Bu mahsulot sotib bo'lindi");
    const least = Math.min(i.min, i.qty);
    const kg = num(b.kg, least, i.qty, `Miqdor ${least} dan ${i.qty} kg gacha bo'lsin`);
    i.qty -= kg;
    db.reqs.unshift({ id: db.next++, item: i.id, title: i.title, buyer: u.id, farmer: i.owner, kg, sum: kg * i.price, delivery: b.delivery === 'pickup' ? "O'zim olib ketaman" : 'Yetkazib berish kerak', msg: opt(b.msg, 300), status: 'Kutilmoqda', stars: 0, chat: [], at: Date.now(), price: i.price });
    note(i.owner, `Yangi buyurtma: ${i.title}, ${kg} kg`); log(ctx, `${i.title}: ${kg} kg buyurtma berdi (${kg * i.price} so'm)`);
  },
  accept(ctx, b) {
    need(ctx, 'fermer'); const r = myReq(ctx, b.id, 'farmer');
    must(r.status === 'Kutilmoqda', "So'rov holati o'zgargan");
    r.status = STEPS[0];
    note(r.buyer, r.title + " bo'yicha so'rovingiz qabul qilindi"); log(ctx, r.title + " so'rovini qabul qildi");
  },
  reject(ctx, b) {
    need(ctx, 'fermer'); const r = myReq(ctx, b.id, 'farmer');
    must(r.status === 'Kutilmoqda', "So'rov holati o'zgargan");
    r.status = 'Rad etildi'; restore(r); note(r.buyer, r.title + " bo'yicha so'rovingiz rad etildi"); log(ctx, r.title + " so'rovini rad etdi");
  },
  cancel(ctx, b) {
    need(ctx, 'xaridor'); const r = myReq(ctx, b.id, 'buyer');
    must(r.status === 'Kutilmoqda', "So'rov holati o'zgargan");
    r.status = 'Bekor qilindi'; restore(r); note(r.farmer, r.title + " so'rovi bekor qilindi"); log(ctx, r.title + " so'rovini bekor qildi");
  },
  step(ctx, b) {
    need(ctx, 'fermer'); const r = myReq(ctx, b.id, 'farmer'), n = STEPS.indexOf(r.status);
    must(n >= 0 && n < STEPS.length - 1, "So'rov holati o'zgargan");
    r.status = STEPS[n + 1]; note(r.buyer, r.title + ': ' + r.status); log(ctx, r.title + ' buyurtmasi: ' + r.status);
  },
  chat(ctx, b) {
    const u = need(ctx), r = myReq(ctx, b.id, u.role === 'fermer' ? 'farmer' : 'buyer');
    const text = str(b.text, 200, 'Xabarni yozing');
    must(r.chat.length < 200, "Yozishma to'lgan");
    r.chat.push({ from: u.id, text });
    note(u.id === r.farmer ? r.buyer : r.farmer, `Yangi xabar (${r.title}): ${text}`);
    log(ctx, r.title + " bo'yicha xabar yozdi"); // xabar matni jurnalga yozilmaydi
  },
  star(ctx, b) {
    need(ctx, 'xaridor'); const r = myReq(ctx, b.id, 'buyer');
    must(STEPS.includes(r.status) && !r.stars, "Baho berib bo'lmaydi");
    r.stars = num(b.stars, 1, 5, "Baho noto'g'ri");
    note(r.farmer, `Sizga yangi baho: ${r.stars} yulduz`); log(ctx, `${r.title} uchun ${r.stars} yulduz baho berdi`);
  },
  fav(ctx, b) {
    const u = need(ctx, 'xaridor'), i = itemById(Number(b.id)); must(i, "E'lon topilmadi");
    const l = db.favs[u.id] || [], has = l.includes(i.id);
    db.favs[u.id] = has ? l.filter(x => x !== i.id) : [...l, i.id];
    log(ctx, i.title + (has ? ' sevimlilardan olindi' : " sevimlilarga qo'shildi"));
  },
  read(ctx) { const u = need(ctx); db.notes.forEach(n => { if (n.to === u.id) n.read = true; }); },
  setting(ctx, b) {
    need(ctx, 'admin'); db.settings.approval = !db.settings.approval;
    if (!db.settings.approval) db.users.forEach(u => { u.ok = true; });
    log(ctx, db.settings.approval ? "Fermerlarni qo'lda tasdiqlash yoqildi" : "Fermerlarni qo'lda tasdiqlash o'chirildi");
  },
  remove(ctx, b) {
    need(ctx, 'admin'); const i = itemById(Number(b.id)); must(i, "E'lon topilmadi");
    db.items = db.items.filter(x => x !== i);
    db.reqs.filter(r => r.item === i.id && r.status === 'Kutilmoqda').forEach(r => { r.status = 'Rad etildi'; note(r.buyer, i.title + " e'loni administrator tomonidan o'chirildi"); });
    note(i.owner, i.title + " e'loningiz administrator tomonidan o'chirildi");
    log(ctx, i.title + " e'lonini o'chirdi (admin)");
  },
  approve(ctx, b) {
    need(ctx, 'admin'); const u = db.users.find(u => u.id === Number(b.id)); must(u, 'Topilmadi');
    u.ok = true; note(u.id, "Akkauntingiz tasdiqlandi. E'lonlaringiz bozorda ko'rinadi."); log(ctx, u.name + ' tasdiqlandi');
  },
  deny(ctx, b) {
    need(ctx, 'admin'); const u = db.users.find(u => u.id === Number(b.id)); must(u && !u.ok, 'Topilmadi');
    db.users = db.users.filter(x => x !== u); db.items = db.items.filter(i => i.owner !== u.id);
    for (const [t, id] of sessions) if (id === u.id) sessions.delete(t);
    log(ctx, u.name + ' arizasi rad etildi');
  },
  block(ctx, b) {
    need(ctx, 'admin'); const u = db.users.find(u => u.id === Number(b.id)); must(u, 'Topilmadi');
    u.blocked = !u.blocked;
    if (u.blocked) for (const [t, id] of sessions) if (id === u.id) sessions.delete(t);
    log(ctx, u.name + (u.blocked ? ' bloklandi' : ' blokdan chiqarildi'));
  },
};

/* ---------- har kim faqat o'ziga tegishlisini ko'radi ---------- */
function stateFor(ctx) {
  const me = ctx.user, admin = me && me.role === 'admin';
  const reqs = !me ? [] : admin ? db.reqs : db.reqs.filter(r => r.buyer === me.id || r.farmer === me.id);
  const agreed = new Set();
  reqs.forEach(r => { if (STEPS.includes(r.status)) { agreed.add(r.buyer); agreed.add(r.farmer); } });
  const visibleOwner = id => { const u = userById(id); return u && u.ok && !u.blocked; };
  const users = db.users.map(u => ({ id: u.id, name: u.name, role: u.role, region: u.region, ok: u.ok, blocked: !!u.blocked, at: u.at || 0, phone: admin || (me && me.id === u.id) || agreed.has(u.id) ? u.phone : '' }));
  const ratings = {};
  db.reqs.forEach(r => { if (r.stars) (ratings[r.farmer] = ratings[r.farmer] || []).push(r.stars); });
  const out = {
    me: me ? me.id : null,
    users: me && me.role === 'admin' ? [ADMIN, ...users] : users,
    items: db.items.filter(i => admin || visibleOwner(i.owner) || (me && i.owner === me.id))
      .map(i => ({ ...i, sold: db.reqs.reduce((a, r) => a + (r.item === i.id && ACTIVE.includes(r.status) ? r.kg : 0), 0) })),
    reqs, ratings,
    notes: me ? db.notes.filter(n => n.to === me.id).slice(0, 50) : [],
    favs: me ? db.favs[me.id] || [] : [],
  };
  if (admin) {
    const now = Date.now();
    out.logs = db.logs.slice(0, 1000);
    out.settings = db.settings;
    out.online = [...online].filter(([, v]) => now - v.seen < 20000).map(([vid, v]) => {
      const u = userById(v.uid);
      return { vid: vid.slice(0, 4), name: nameOf(u, vid), role: u ? u.role : 'mehmon', page: v.page, detail: v.detail, device: v.device, since: v.since,
        last: (db.logs.find(l => l.vid === vid) || {}).text || '' };
    });
  }
  return out;
}

/* ---------- HTTP ---------- */
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg' };
function sendFile(res, root, rel) {
  const file = path.resolve(root, '.' + rel);
  if (!file.startsWith(root + path.sep)) { res.writeHead(404); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('Topilmadi'); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    res.end(buf);
  });
}
function context(req, res) {
  const jar = Object.fromEntries(String(req.headers.cookie || '').split(';').map(c => c.trim().split('=')));
  const cookies = [];
  let vid = /^[a-f0-9]{16}$/.test(jar.vid || '') ? jar.vid : '';
  const fresh = !vid;
  if (fresh) { vid = crypto.randomBytes(8).toString('hex'); cookies.push(`vid=${vid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000`); }
  let user = userById(sessions.get(jar.sid)) || null;
  if (user && user.blocked) user = null;
  return { vid, fresh, user, token: jar.sid, cookies, ip: req.socket.remoteAddress };
}
function device(ua = '') { return /iPad|Tablet/i.test(ua) ? 'planshet' : /Mobi|Android|iPhone/i.test(ua) ? 'telefon' : 'kompyuter'; }
function json(res, ctx, code, body) {
  if (ctx.cookies.length) res.setHeader('Set-Cookie', ctx.cookies);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

http.createServer((req, res) => {
  let url;
  try { url = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
  if (req.method === 'GET' && !url.pathname.startsWith('/api/')) {
    if (url.pathname.startsWith('/uploads/')) return sendFile(res, UPLOADS, url.pathname.slice('/uploads'.length));
    return sendFile(res, PUB, url.pathname === '/' ? '/index.html' : url.pathname);
  }
  let body = '', big = false;
  req.on('data', c => { body += c; if (body.length > 1e6) { big = true; req.destroy(); } });
  req.on('end', () => {
    if (big) return;
    const ctx = context(req, res);
    try {
      if (req.method !== 'POST' || !String(req.headers['content-type']).startsWith('application/json')) return json(res, ctx, 404, { error: 'Topilmadi' });
      const b = JSON.parse(body || '{}') || {};
      if (url.pathname === '/api/ping') {
        // sahifa har 3 soniyada shu yerga murojaat qiladi
        const page = opt(b.page, 80) || 'Bozor';
        const prev = online.get(ctx.vid);
        if (!ctx.fresh && (!ctx.user || ctx.user.role !== 'admin') && (!prev || prev.page !== page)) { log(ctx, 'Ochdi: ' + page); save(); }
        if (online.size > 1000) for (const [k, v] of online) if (Date.now() - v.seen > 60000) online.delete(k);
        online.set(ctx.vid, { uid: ctx.user ? ctx.user.id : 0, page, detail: opt(b.detail, 120), since: prev ? prev.since : Date.now(), seen: Date.now(), device: device(req.headers['user-agent']) });
        return json(res, ctx, 200, stateFor(ctx));
      }
      const name = url.pathname.replace('/api/', '');
      if (!Object.hasOwn(actions, name)) return json(res, ctx, 404, { error: 'Topilmadi' });
      actions[name](ctx, b);
      save();
      const prev = online.get(ctx.vid);
      if (prev) prev.uid = ctx.user ? ctx.user.id : 0;
      json(res, ctx, 200, stateFor(ctx));
    } catch (e) {
      if (!(e instanceof Bad) && !(e instanceof SyntaxError)) console.error(e);
      json(res, ctx, 400, { error: e instanceof Bad ? e.message : "So'rovda xato" });
    }
  });
}).on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`\n  ${PORT}-port band. Eski serverni to'xtating (o'sha terminalda Ctrl + C) va qayta urinib ko'ring.\n`);
  else console.error(e);
  process.exit(1);
}).listen(PORT, () => {
  console.log('\n  Hosilbor ishga tushdi');
  console.log('  Kompyuterda:  http://localhost:' + PORT);
  Object.values(os.networkInterfaces()).flat().filter(n => n && n.family === 'IPv4' && !n.internal)
    .forEach(n => console.log('  Telefonda (shu Wi-Fi):  http://' + n.address + ':' + PORT));
  console.log('\n  Admin login:  admin');
  console.log('  Admin parol:  ' + ADMIN_PASS + '   (data/admin-parol.txt)\n');
});
