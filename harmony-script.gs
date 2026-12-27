/**
 * Harmony Cleaning — rewards & gifts backend (Google Apps Script web app)
 *
 * One script does everything:
 *   - "My Rewards" lookup by phone number (balance, cleanings, last cleaning)
 *   - Gift generator: budget calculation, three gift boxes, personal link
 *   - Opening a box, exchanging a service for Harmony Credits (1 credit = $1)
 *
 * All settings (percentages, min/max budget, service prices, manager passcode)
 * live in the spreadsheet tabs "Settings" and "Gift services". No code edits needed.
 *
 * FIRST TIME: open this script from the spreadsheet (Extensions > Apps Script),
 * paste it, choose the function "setup" and press Run. It creates every tab.
 * Then Deploy > New deployment > Web app (Execute as: Me, Access: Anyone).
 */

var TAB = {
  settings: 'Settings',
  services: 'Gift services',
  gifts: 'Gifts',
  clients: 'Clients',
  cleanings: 'Cleanings',
  credits: 'Credit log',
  bookings: 'Bookings'
};
var LBL = {
  referral: 'Referral reward (% of amount paid)',
  loyalty: 'Loyalty reward (% of the 5th regular cleaning)',
  welcome: 'Welcome gift ($)',
  min: 'Minimum budget ($)',
  max: 'Maximum budget ($)',
  step: 'Round down to nearest ($)',
  site: 'Website address',
  pass: 'Manager passcode',
  gallery: 'Gallery folder (Google Drive link)'
};
var GIFT_HEAD = ['Token', 'Created', 'Program', 'Client name', 'Client phone', 'Order amount ($)', 'Budget ($)',
  'Boxes (A / B / C, in the order shown to the client)', 'Status', 'Opened box', 'Result', 'Credits ($)',
  'Opened at', 'Exchanged at', 'Boxes (data, do not edit)'];

/* ------------------------------------------------------------------ */
/* Web app entry points                                                */
/* ------------------------------------------------------------------ */
function doGet(e) {
  var p = (e && e.parameter) || {};
  try {
    if (p.gallery) return out(galleryList());
    if (p.booking) return out(bookingPublic(p.booking));
    if (p.slug) return out(bookingBySlug(p.slug));
    if (p.t) return out(giftPublic(p.t));
    if (p.phone) return out(rewardsLookup(p.phone));
  } catch (err) { return out({ ok: false, error: 'server' }); }
  return out({ ok: false });
}

/* Website photo gallery: every picture in one Google Drive folder, sorted by file name.
   "01 Kitchen sink.jpg" is shown with the caption "Kitchen sink". Cached for 5 minutes. */
function galleryList() {
  var cache = CacheService.getScriptCache(), hit = cache.get('gallery');
  if (hit) { try { return JSON.parse(hit); } catch (x) {} }
  var raw = getSettings().gallery, m = raw.match(/[-\w]{25,}/);
  if (!m) return { ok: true, items: [] };
  var folder = DriveApp.getFolderById(m[0]);
  try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (x) {}
  var it = folder.getFiles(), list = [];
  while (it.hasNext()) {
    var f = it.next();
    if (String(f.getMimeType()).indexOf('image/') !== 0) continue;
    var base = f.getName().replace(/\.[^.]+$/, '');
    var title = base.replace(/^\s*\d+\s*[-_.)]*\s*/, '').replace(/_+/g, ' ').trim() || base;
    list.push({ sort: base.toLowerCase(), title: title, id: f.getId() });
  }
  list.sort(function (a, b) { return a.sort < b.sort ? -1 : a.sort > b.sort ? 1 : 0; });
  var res = { ok: true, items: list.slice(0, 40).map(function (x) { return { title: x.title, id: x.id }; }) };
  cache.put('gallery', JSON.stringify(res), 300);
  return res;
}

function doPost(e) {
  var b;
  try { b = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (x) { return out({ ok: false }); }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    switch (b.action) {
      case 'create':   return out(createGift(b));
      case 'list':     return out(listGifts(b));
      case 'open':     return out(openBox(b.t, b.box));
      case 'exchange': return out(exchangeGift(b.t));
      case 'client':       return out(clientLookup(b));
      case 'credit_adjust': return out(creditAdjust(b));
      case 'gift_set':     return out(giftSet(b));
      case 'booking_create':  return out(bookingCreate(b));
      case 'booking_confirm': return out(bookingConfirm(b));
    }
    return out({ ok: false });
  } catch (err) {
    return out({ ok: false, error: 'server' });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/* ------------------------------------------------------------------ */
/* Sheet helpers                                                       */
/* ------------------------------------------------------------------ */
function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }
function sheet(name) { return ss().getSheetByName(name); }

function table(name) {
  var sh = sheet(name);
  var v = sh.getDataRange().getValues();
  var head = v[0].map(function (h) { return h.toString().trim(); });
  return { sh: sh, head: head, rows: v.slice(1) };
}
function colIdx(head, name) { return head.indexOf(name); }

function digits(s) { var d = (s || '').toString().replace(/\D/g, ''); return d.length > 10 ? d.slice(-10) : d; }

function num(v, dflt) { var n = parseFloat((v == null ? '' : v).toString().replace(/[$,%\s]/g, '')); return isNaN(n) ? dflt : n; }

function getSettings() {
  var t = table(TAB.settings), m = {};
  t.rows.forEach(function (r) { m[r[0].toString().trim()] = r[1]; });
  return {
    referral: num(m[LBL.referral], 12),
    loyalty: num(m[LBL.loyalty], 15),
    welcome: num(m[LBL.welcome], 10),
    min: num(m[LBL.min], 10),
    max: num(m[LBL.max], 60),
    step: Math.max(1, num(m[LBL.step], 10)),
    site: (m[LBL.site] || 'https://harmonycleaningla.com').toString().replace(/\/+$/, ''),
    pass: (m[LBL.pass] || '').toString(),
    gallery: (m[LBL.gallery] || '').toString().trim()
  };
}

function getServices() {
  var t = table(TAB.services), list = [];
  t.rows.forEach(function (r) {
    var name = (r[0] || '').toString().trim();
    if (!name) return;
    var active = (r[3] || 'Yes').toString().trim().toLowerCase();
    if (active === 'no' || active === 'n' || active === 'false') return;
    var cost = num(r[1], 0);
    list.push({ name: name, cost: cost, credits: num(r[2], cost) });
  });
  return list;
}

/* first empty row in column B (phone) so new rows never land below pre-filled formulas */
function firstEmptyRow(sh, col, from) {
  var v = sh.getRange(1, col, Math.max(sh.getMaxRows(), 2), 1).getValues();
  for (var i = from - 1; i < v.length; i++) if (v[i][0] === '' || v[i][0] == null) return i + 1;
  return v.length + 1;
}

function addCredit(phone, amount, note) {
  var sh = sheet(TAB.credits);
  var r = firstEmptyRow(sh, 2, 2);
  sh.getRange(r, 1, 1, 4).setValues([[new Date(), phone, amount, note]]);
}

/* ------------------------------------------------------------------ */
/* Budget and boxes                                                    */
/* ------------------------------------------------------------------ */
function calcBudget(program, amount, S) {
  var b;
  if (program === 'welcome') b = S.welcome;
  else b = Math.round(amount * (program === 'referral' ? S.referral : S.loyalty)) / 100;
  b = Math.floor(b / S.step + 1e-9) * S.step;
  return Math.max(S.min, Math.min(S.max, b));
}

function subsetsUpTo(services, budget) {
  var res = [], n = services.length;
  for (var mask = 1; mask < (1 << n); mask++) {
    var items = [], cost = 0, cr = 0;
    for (var i = 0; i < n; i++) if (mask & (1 << i)) { items.push(services[i].name); cost += services[i].cost; cr += services[i].credits; }
    if (cost <= budget) res.push({ mask: mask, items: items, cost: cost, credits: cr });
  }
  res.sort(function (a, b) { return b.cost - a.cost; });
  return res;
}

function pickTop(list) {
  var top = list[0].cost, grp = list.filter(function (s) { return s.cost === top; });
  return grp[Math.floor(Math.random() * grp.length)];
}

function shuffle(a) {
  for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}

function makeBoxes(budget, services) {
  var list = subsetsUpTo(services, budget);
  if (list.length < 2) return null;
  var a = pickTop(list);
  var rest = list.filter(function (s) { return s.mask !== a.mask; });
  var b = pickTop(rest);
  var boxes = [
    { type: 'services', items: a.items, credits: a.credits },
    { type: 'services', items: b.items, credits: b.credits },
    { type: 'credits', credits: budget }
  ];
  return shuffle(boxes);
}

function boxText(b) { return b.type === 'credits' ? b.credits + ' Harmony Credits' : b.items.join(' + '); }

/* ------------------------------------------------------------------ */
/* Manager actions                                                     */
/* ------------------------------------------------------------------ */
var PASSFAIL = 'passfail';
function checkPass(pass, S) {
  var cache = CacheService.getScriptCache();
  var f = parseInt(cache.get(PASSFAIL) || '0', 10);
  if (f >= 10) return 'busy';
  if (!S.pass || (pass || '').toString() !== S.pass) { cache.put(PASSFAIL, String(f + 1), 900); return 'bad'; }
  return 'ok';
}

function createGift(b) {
  var S = getSettings();
  var pc = checkPass(b.pass, S);
  if (pc !== 'ok') return { ok: false, error: pc === 'busy' ? 'busy' : 'passcode' };
  var program = (b.program || '').toString();
  if (['referral', 'loyalty', 'welcome'].indexOf(program) < 0) return { ok: false, error: 'program' };
  var amount = num(b.amount, 0);
  if (program !== 'welcome' && !(amount > 0)) return { ok: false, error: 'amount' };
  var phone = digits(b.phone);
  if (phone.length !== 10) return { ok: false, error: 'phone' };
  var budget = calcBudget(program, amount, S);
  var boxes = makeBoxes(budget, getServices());
  if (!boxes) return { ok: false, error: 'services' };
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '').slice(0, 28);
  var sh = sheet(TAB.gifts);
  var letters = ['A', 'B', 'C'];
  var readable = boxes.map(function (x, i) { return letters[i] + ': ' + boxText(x); }).join('  |  ');
  var name = (b.name || '').toString().trim().slice(0, 40);
  sh.appendRow([token, new Date(), program, name, phone, program === 'welcome' ? '' : amount, budget, readable,
    'Ready', '', '', '', '', '', JSON.stringify(boxes)]);
  return {
    ok: true, token: token, budget: budget,
    boxes: boxes.map(boxText),
    link: S.site + '/my-gift.html?t=' + token
  };
}

function listGifts(b) {
  var S = getSettings();
  var pc = checkPass(b.pass, S);
  if (pc !== 'ok') return { ok: false, error: pc === 'busy' ? 'busy' : 'passcode' };
  var t = table(TAB.gifts), c = {};
  t.head.forEach(function (h, i) { c[h] = i; });
  var rows = t.rows.filter(function (r) { return r[0]; }).slice(-15).reverse().map(function (r) {
    return {
      created: r[c['Created']] instanceof Date ? Utilities.formatDate(r[c['Created']], Session.getScriptTimeZone(), 'MMM d') : '',
      program: r[c['Program']], name: r[c['Client name']], budget: r[c['Budget ($)']],
      status: r[c['Status']], result: r[c['Result']]
    };
  });
  return { ok: true, rows: rows };
}

/* ------------------------------------------------------------------ */
/* Client actions (token = the personal link)                          */
/* ------------------------------------------------------------------ */
function findGift(token) {
  token = (token || '').toString().trim();
  if (!/^[A-Za-z0-9]{20,40}$/.test(token)) return null;
  var t = table(TAB.gifts), c = {};
  t.head.forEach(function (h, i) { c[h] = i; });
  for (var i = 0; i < t.rows.length; i++) {
    if (t.rows[i][c['Token']] === token) return { t: t, c: c, i: i, row: t.rows[i], rowNum: i + 2 };
  }
  return null;
}

function setCells(g, obj) {
  Object.keys(obj).forEach(function (k) {
    g.t.sh.getRange(g.rowNum, g.c[k] + 1).setValue(obj[k]);
    g.row[g.c[k]] = obj[k];
  });
}

function publicState(g) {
  var boxes = JSON.parse(g.row[g.c['Boxes (data, do not edit)']]);
  var status = g.row[g.c['Status']];
  var opened = g.row[g.c['Opened box']];
  var o = {
    ok: true, name: g.row[g.c['Client name']] || '', status: status,
    boxes: [0, 1, 2].map(function (i) { return opened === '' ? 'closed' : (opened === i + 1 ? 'open' : 'locked'); })
  };
  if (opened !== '') {
    var b = boxes[opened - 1];
    o.openedBox = opened;
    o.result = { type: b.type, text: boxText(b), credits: b.credits };
  }
  return o;
}

function giftPublic(token) {
  var g = findGift(token);
  return g ? publicState(g) : { ok: false };
}

function openBox(token, box) {
  var g = findGift(token);
  if (!g) return { ok: false };
  box = parseInt(box, 10);
  if (g.row[g.c['Status']] !== 'Ready') return publicState(g);      /* already opened: never a second gift */
  if ([1, 2, 3].indexOf(box) < 0) return { ok: false };
  var boxes = JSON.parse(g.row[g.c['Boxes (data, do not edit)']]);
  var b = boxes[box - 1], now = new Date();
  var upd = { 'Opened box': box, 'Result': boxText(b), 'Opened at': now };
  if (b.type === 'credits') {
    upd['Status'] = 'Credited'; upd['Credits ($)'] = b.credits;
    setCells(g, upd);
    addCredit(g.row[g.c['Client phone']], b.credits, 'Harmony gift (' + g.row[g.c['Program']] + ')');
  } else {
    upd['Status'] = 'Opened';
    setCells(g, upd);
  }
  return publicState(g);
}

function exchangeGift(token) {
  var g = findGift(token);
  if (!g) return { ok: false };
  if (g.row[g.c['Status']] !== 'Opened') return publicState(g);    /* already exchanged or credits box: nothing to do */
  var boxes = JSON.parse(g.row[g.c['Boxes (data, do not edit)']]);
  var b = boxes[g.row[g.c['Opened box']] - 1];
  if (b.type !== 'services') return publicState(g);
  setCells(g, { 'Status': 'Exchanged', 'Credits ($)': b.credits, 'Exchanged at': new Date() });
  addCredit(g.row[g.c['Client phone']], b.credits, 'Harmony gift exchanged (' + g.row[g.c['Program']] + ')');
  var s = publicState(g);
  s.exchanged = true;
  return s;
}

/* ------------------------------------------------------------------ */
/* "My Rewards" lookup                                                 */
/* ------------------------------------------------------------------ */
function rewardsLookup(phoneRaw) {
  var phone = digits(phoneRaw);
  var cache = CacheService.getScriptCache();
  var n = parseInt(cache.get('n') || '0', 10);
  if (n >= 30) return { ok: false, error: 'busy' };               /* brake against guessing numbers */
  cache.put('n', String(n + 1), 60);
  if (phone.length !== 10) return { ok: false };
  var gifts = giftsFor(phone), found = null;
  var sh = sheet(TAB.clients);
  var data = sh.getDataRange().getDisplayValues();
  var col = {};
  data[0].forEach(function (h, i) { col[h.toString().trim()] = i; });
  for (var r = 1; r < data.length; r++) {
    if (digits(data[r][col['Phone']]) === phone) {
      found = {
        ok: true,
        name: (data[r][col['First name']] || '').toString().trim(),
        credits: num(data[r][col['Credits ($)']], 0),
        cleanings: parseInt(data[r][col['Cleanings']] || '0', 10) || 0,
        last: (data[r][col['Last cleaning']] || '').toString(),
        gifts: gifts.list
      };
      break;
    }
  }
  if (!found) {
    /* new client with a gift or credits but no row in Clients yet: take the balance straight from the credit log */
    var cl = table(TAB.credits), sum = 0, any = false;
    cl.rows.forEach(function (x) { if (x[1] !== '' && digits(x[1]) === phone) { sum += num(x[2], 0); any = true; } });
    if (any || gifts.list.length) found = { ok: true, name: gifts.name, credits: sum, cleanings: 0, last: '', gifts: gifts.list };
  }
  return found || { ok: false };
}

/* gifts of this phone that are still unused: not opened yet, or opened (services) and not exchanged */
function giftsFor(phone) {
  var t = table(TAB.gifts), c = {}, list = [], name = '';
  t.head.forEach(function (h, i) { c[h] = i; });
  t.rows.forEach(function (r) {
    if (!r[c['Token']] || digits(r[c['Client phone']]) !== phone) return;
    var st = r[c['Status']];
    name = name || (r[c['Client name']] || '').toString();
    if (st !== 'Ready' && st !== 'Opened') return;
    var item = { token: r[c['Token']], state: st === 'Ready' ? 'unopened' : 'unused' };
    if (st === 'Opened') {
      item.text = r[c['Result']];
      try { item.credits = JSON.parse(r[c['Boxes (data, do not edit)']])[r[c['Opened box']] - 1].credits; } catch (e) {}
    }
    list.push(item);
  });
  return { list: list, name: name };
}



/* ------------------------------------------------------------------ */
/* Manager: find a client by phone, adjust credits, close gifts        */
/* ------------------------------------------------------------------ */
function fmtDate(d) {
  return d instanceof Date ? Utilities.formatDate(d, Session.getScriptTimeZone(), 'MMM d, yyyy') : (d || '').toString();
}

function clientLookup(b) {
  var S = getSettings();
  var pc = checkPass(b.pass, S);
  if (pc !== 'ok') return { ok: false, error: pc === 'busy' ? 'busy' : 'passcode' };
  var phone = digits(b.phone);
  if (phone.length !== 10) return { ok: false, error: 'phone' };
  var credits = 0, log = [], cleans = [], name = '';
  table(TAB.credits).rows.forEach(function (r) {
    if (r[1] === '' || digits(r[1]) !== phone) return;
    credits += num(r[2], 0);
    log.push({ date: fmtDate(r[0]), amount: num(r[2], 0), note: (r[3] || '').toString() });
  });
  table(TAB.cleanings).rows.forEach(function (r) {
    if (r[1] === '' || digits(r[1]) !== phone) return;
    cleans.push({ date: fmtDate(r[0]), service: (r[2] || '').toString(), amount: num(r[3], 0) });
  });
  table(TAB.clients).rows.forEach(function (r) {
    if (!name && r[0] !== '' && digits(r[0]) === phone) name = (r[1] || '').toString();
  });
  var t = table(TAB.gifts), c = {}, gifts = [];
  t.head.forEach(function (h, i) { c[h] = i; });
  t.rows.forEach(function (r) {
    if (!r[c['Token']] || digits(r[c['Client phone']]) !== phone) return;
    name = name || (r[c['Client name']] || '').toString();
    gifts.push({
      token: r[c['Token']], created: fmtDate(r[c['Created']]), program: r[c['Program']],
      status: r[c['Status']], result: (r[c['Result']] || '').toString(), budget: r[c['Budget ($)']]
    });
  });
  return {
    ok: true, phone: phone, name: name, credits: credits, cleanings: cleans.length,
    cleans: cleans.slice(-5).reverse(), log: log.slice(-15).reverse(), gifts: gifts.reverse(),
    found: !!(log.length || cleans.length || gifts.length || name)
  };
}

function creditAdjust(b) {
  var S = getSettings();
  var pc = checkPass(b.pass, S);
  if (pc !== 'ok') return { ok: false, error: pc === 'busy' ? 'busy' : 'passcode' };
  var phone = digits(b.phone);
  if (phone.length !== 10) return { ok: false, error: 'phone' };
  var amount = num(b.amount, 0);
  if (!amount || Math.abs(amount) > 1000) return { ok: false, error: 'amount' };
  var note = (b.note || '').toString().trim().slice(0, 80) || (amount > 0 ? 'Added by manager' : 'Used (manager)');
  addCredit(phone, amount, note);
  return { ok: true };
}

/* status: "Used" (the client used the prize) or "Removed" (cancel it). Both disappear from the client's page; the row stays in the Gifts tab. */
function giftSet(b) {
  var S = getSettings();
  var pc = checkPass(b.pass, S);
  if (pc !== 'ok') return { ok: false, error: pc === 'busy' ? 'busy' : 'passcode' };
  var st = (b.status || '').toString();
  if (st !== 'Used' && st !== 'Removed') return { ok: false, error: 'status' };
  var g = findGift(b.token);
  if (!g) return { ok: false, error: 'notfound' };
  var cur = g.row[g.c['Status']];
  if (cur !== 'Ready' && cur !== 'Opened') return { ok: false, error: 'state' };
  setCells(g, { 'Status': st });
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Short one-time booking confirmation links                           */
/* The manager calculator creates a booking and gets a short code;     */
/* the client opens harmonycleaningla.com/confirm?b=CODE and confirms. */
/* A code works once, and expires after BOOK_DAYS days.                */
/* ------------------------------------------------------------------ */
var BOOK_HEAD = ['Code', 'Created', 'Status', 'Client name (manager)', 'Service', 'Date', 'Time', 'Price ($)',
  'Confirmed at', 'Confirmed by (name)', 'Confirmed phone', 'Confirmed address', 'Booking data (do not edit)',
  'Link name', 'Client estimate: date', 'Client estimate: time'];
var BOOK_DAYS = 30;
var BOOK_KEYS = ['service', 'date', 'time', 'address', 'beds', 'baths', 'size', 'price', 'reg', 'disc', 'from', 'addons', 'client', 'style', 'pct'];

function bookingSheet() {
  var sh = sheet(TAB.bookings);
  if (!sh) {
    sh = ss().insertSheet(TAB.bookings);
    var r = sh.getRange(1, 1, 1, BOOK_HEAD.length);
    r.setValues([BOOK_HEAD]);
    try { r.setFontWeight('bold').setBackground('#2A2826').setFontColor('#FFFFFF'); sh.setFrozenRows(1); sh.setColumnWidths(1, BOOK_HEAD.length, 150); } catch (e) {}
  }
  /* older sheets: add the new columns on the right */
  try {
    var have = sh.getRange(1, 1, 1, BOOK_HEAD.length).getValues()[0];
    for (var c = 13; c < BOOK_HEAD.length; c++) {
      if (!have[c]) sh.getRange(1, c + 1).setValue(BOOK_HEAD[c]).setFontWeight('bold').setBackground('#2A2826').setFontColor('#FFFFFF');
    }
  } catch (e) {}
  return sh;
}

/* Short readable link name: "olga-4245550123" (name + phone) or "olga-482913" (random digits when no phone). */
var TRANSLIT = { 'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'zh','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'c','ч':'ch','ш':'sh','щ':'sch','ъ':'','ы':'y','ь':'','э':'e','ю':'yu','я':'ya' };
function slugName(n) {
  var f = (n || '').toString().trim().toLowerCase().split(/\s+/)[0] || '', o = '';
  for (var i = 0; i < f.length; i++) { var ch = f.charAt(i); o += TRANSLIT[ch] != null ? TRANSLIT[ch] : ch; }
  o = o.normalize ? o.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : o;
  o = o.replace(/[^a-z]/g, '').slice(0, 16);
  return o || 'quote';
}
function makeSlug(name, phone, given) {
  var g = (given || '').toString().toLowerCase().trim();
  if (/^[a-z]{1,16}-\d{4,10}$/.test(g)) return g;
  var ph = digits(phone);
  if (ph.length >= 10) return slugName(name) + '-' + ph.slice(-10);
  var r = '';
  for (var i = 0; i < 6; i++) r += Math.floor(Math.random() * 10);
  return slugName(name) + '-' + r;
}

function newBookingCode(existing) {
  var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (var tries = 0; tries < 20; tries++) {
    var u = Utilities.getUuid().replace(/-/g, ''), c = '';
    for (var i = 0; i < 8; i++) c += A.charAt(parseInt(u.substr(i * 2, 2), 16) % 32);
    if (!existing[c]) return c;
  }
  return null;
}

function cleanBooking(d) {
  var o = {};
  BOOK_KEYS.forEach(function (k) {
    var v = d && d[k] != null ? d[k].toString() : '';
    if (v) o[k] = v.slice(0, k === 'addons' ? 700 : 200);
  });
  return o;
}

function bookingCreate(b) {
  var S = getSettings();
  var pc = checkPass(b.pass, S);
  if (pc !== 'ok') return { ok: false, error: pc === 'busy' ? 'busy' : 'passcode' };
  var d = cleanBooking(b.data);
  if (!d.service || !d.price) return { ok: false, error: 'data' };
  var sh = bookingSheet(), t = table(TAB.bookings), ex = {};
  t.rows.forEach(function (r) { if (r[0]) ex[r[0].toString()] = 1; });
  var code = newBookingCode(ex);
  if (!code) return { ok: false, error: 'server' };
  var slug = makeSlug(d.client, b.phone, b.slug);
  sh.appendRow([code, new Date(), 'Pending', d.client || '', d.service, d.date || '', d.time || '', d.price,
    '', '', '', '', JSON.stringify(d), slug, '', '']);
  return { ok: true, code: code, slug: slug, link: S.site + '/' + slug };
}

function findBooking(code) {
  code = (code || '').toString().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 8) return null;
  var sh = sheet(TAB.bookings);
  if (!sh) return null;
  var t = table(TAB.bookings);
  for (var i = 0; i < t.rows.length; i++) {
    if ((t.rows[i][0] || '').toString() === code) return { t: t, i: i, row: t.rows[i], rowNum: i + 2, code: code };
  }
  return null;
}

/* newest booking with this link name; the page itself reports used/expired */
function bookingBySlug(slug) {
  slug = (slug || '').toString().toLowerCase().trim();
  if (!/^[a-z]{1,16}-\d{4,10}$/.test(slug)) return { ok: false, error: 'notfound' };
  if (!sheet(TAB.bookings)) return { ok: false, error: 'notfound' };
  var t = table(TAB.bookings);
  for (var i = t.rows.length - 1; i >= 0; i--) {
    if ((t.rows[i][13] || '').toString() === slug && t.rows[i][0]) return { ok: true, code: t.rows[i][0].toString() };
  }
  return { ok: false, error: 'notfound' };
}

function bookingStatus(f) {
  var st = (f.row[2] || '').toString();
  if (st === 'Confirmed') return 'used';
  var created = f.row[1];
  if (created instanceof Date && (new Date() - created) > BOOK_DAYS * 86400000) return 'expired';
  return 'ok';
}

function bookingPublic(code) {
  var f = findBooking(code);
  if (!f) return { ok: false, error: 'notfound' };
  var st = bookingStatus(f);
  var d = {};
  try { d = JSON.parse(f.row[12] || '{}'); } catch (e) {}
  if (st !== 'ok') return { ok: false, error: st, style: d.style || '' };
  return { ok: true, code: f.code, data: d };
}

function bookingConfirm(b) {
  var f = findBooking(b.code);
  if (!f) return { ok: false, error: 'notfound' };
  var st = bookingStatus(f);
  if (st !== 'ok') return { ok: false, error: st };
  var d = {};
  try { d = JSON.parse(f.row[12] || '{}'); } catch (e) {}
  var name = (b.name || '').toString().trim().slice(0, 80);
  var phone = (b.phone || '').toString().trim().slice(0, 30);
  var addr = d.address || (b.address || '').toString().trim().slice(0, 200);
  if (!name) return { ok: false, error: 'name' };
  if (digits(phone).length < 10) return { ok: false, error: 'phone' };
  if (addr.length < 5) return { ok: false, error: 'address' };
  var sh = bookingSheet();
  sh.getRange(f.rowNum, 3).setValue('Confirmed');
  sh.getRange(f.rowNum, 9, 1, 4).setValues([[new Date(), name, phone, addr]]);
  var pd = d.date ? '' : (b.pref_date || '').toString().trim().slice(0, 12);
  var pt = d.time ? '' : (b.pref_time || '').toString().trim().slice(0, 40);
  if (pd || pt) sh.getRange(f.rowNum, 15, 1, 2).setValues([[pd, pt]]);
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* One-time setup: creates every tab that does not exist yet           */
/* ------------------------------------------------------------------ */
function setup() {
  var book = ss(), N = 300;
  var KEY = function (x) { return 'RIGHT(SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(SUBSTITUTE(' + x + ',\" \",\"\"),\"(\",\"\"),\")\",\"\"),\"-\",\"\"),\"+\",\"\"),10)'; };
  function ensure(name) { var s = book.getSheetByName(name); if (s) return null; return book.insertSheet(name); }
  function header(s, cols) {
    var r = s.getRange(1, 1, 1, cols.length);
    r.setValues([cols]).setFontWeight('bold').setBackground('#2A2826').setFontColor('#FFFFFF').setWrap(true);
    s.setFrozenRows(1);
  }

  var s = ensure(TAB.clients);
  if (s) {
    header(s, ['Phone', 'First name', 'Email', 'Cleanings', 'Credits ($)', 'Last cleaning', 'Next reminder', 'Remind?', 'Notes', 'Search key (auto)']);
    s.getRange('M1').setValue(21); s.getRange('N1').setValue('days until reminder');
    var f = [];
    for (var r = 2; r <= N + 1; r++) f.push([
      '=IF($A' + r + '="","",COUNTIF(Cleanings!$E$2:$E$2000,$J' + r + '))',
      '=IF($A' + r + '="","",SUMIF(\'Credit log\'!$E$2:$E$2000,$J' + r + ',\'Credit log\'!$C$2:$C$2000))',
      '=IF($A' + r + '="","",IF($D' + r + '=0,"",MAXIFS(Cleanings!$A$2:$A$2000,Cleanings!$E$2:$E$2000,$J' + r + ')))',
      '=IF($F' + r + '="","",$F' + r + '+$M$1)',
      '=IF($G' + r + '="","",IF(TODAY()>=$G' + r + ',"REMIND",""))']);
    s.getRange(2, 4, N, 5).setFormulas(f);
    var k = []; for (r = 2; r <= N + 1; r++) k.push(['=IF($A' + r + '="","",' + KEY('$A' + r) + ')']);
    s.getRange(2, 10, N, 1).setFormulas(k);
    s.getRange(2, 1, N, 1).setNumberFormat('@');
    s.getRange(2, 5, N, 1).setNumberFormat('$#,##0.00');
    s.getRange(2, 6, N, 2).setNumberFormat('mmm d, yyyy');
    s.setColumnWidths(1, 10, 130);
  }
  [[TAB.cleanings, ['Date', 'Client phone (any format)', 'Service', 'Amount paid ($)', 'Search key (auto)']],
   [TAB.credits, ['Date', 'Client phone (any format)', 'Amount (+ earned / - used)', 'Note', 'Search key (auto)']]].forEach(function (d) {
    var sh = ensure(d[0]);
    if (!sh) return;
    header(sh, d[1]);
    var k2 = []; for (var rr = 2; rr <= 2000; rr++) k2.push(['=IF($B' + rr + '="","",' + KEY('$B' + rr) + ')']);
    sh.getRange(2, 5, 1999, 1).setFormulas(k2);
    sh.getRange(2, 1, 1999, 1).setNumberFormat('mmm d, yyyy');
    sh.getRange(2, 2, 1999, 1).setNumberFormat('@');
    sh.setColumnWidths(1, 5, 170);
  });

  s = ensure(TAB.settings);
  if (s) {
    header(s, ['Setting (do not rename)', 'Value', 'Notes']);
    var pass = Math.random().toString(36).slice(2, 6).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    s.getRange(2, 1, 9, 3).setValues([
      [LBL.referral, 12, 'Share of what the referred client actually paid'],
      [LBL.loyalty, 15, 'Share of the price of every 5th regular cleaning'],
      [LBL.welcome, 10, 'Fixed amount for a new client with a promo code'],
      [LBL.min, 10, 'Smallest gift budget'],
      [LBL.max, 60, 'Largest gift budget'],
      [LBL.step, 10, 'Budget is always rounded DOWN to this step'],
      [LBL.site, 'https://harmonycleaningla.com', 'Used to build gift links'],
      [LBL.pass, pass, 'Needed on the gift generator page. Change it any time.'],
      [LBL.gallery, '', 'Paste the link of the Google Drive folder with the website photos (Real homes, real results)']]);
    s.setColumnWidth(1, 330); s.setColumnWidth(2, 260); s.setColumnWidth(3, 380);
    s.getRange('B2:B10').setFontColor('#0000FF').setBackground('#FFF9DB');
  }
  s = ensure(TAB.services);
  if (s) {
    header(s, ['Service', 'Internal cost ($)', 'Exchange for (Harmony Credits)', 'Active (Yes/No)']);
    s.getRange(2, 1, 4, 4).setValues([
      ['Microwave Cleaning', 10, '', 'Yes'], ['Air Fryer Cleaning', 10, '', 'Yes'],
      ['Oven Cleaning', 20, '', 'Yes'], ['Refrigerator Cleaning', 20, '', 'Yes']]);
    for (var q = 2; q <= 5; q++) s.getRange(q, 3).setFormula('=B' + q);
    s.getRange('F1').setValue('Internal costs are never shown to clients. Add more services in new rows. "Exchange for" defaults to the internal cost; overwrite it to change.');
    s.setColumnWidths(1, 4, 220);
    s.getRange('A2:D50').setFontColor('#0000FF');
  }
  s = ensure(TAB.gifts);
  if (s) { header(s, GIFT_HEAD); s.setColumnWidths(1, GIFT_HEAD.length, 160); s.setColumnWidth(8, 420); }

  var first = book.getSheetByName('Sheet1');
  if (first && book.getSheets().length > 1 && first.getLastRow() <= 1 && first.getLastColumn() <= 1) book.deleteSheet(first);
  var pw = getSettings().pass;
  try { SpreadsheetApp.getUi().alert('Setup finished.\n\nYour manager passcode is: ' + pw + '\n(You can change it in the Settings tab.)'); } catch (e) {}
  return 'ok';
}
