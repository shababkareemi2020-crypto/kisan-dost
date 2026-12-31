// Kisan Dost - shared frontend logic (v1.1)
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const page = location.pathname.split('/').pop() || '01_splash.html';
const token = () => localStorage.getItem('kd_token');
const user = () => { try { return JSON.parse(localStorage.getItem('kd_user')) || {}; } catch (e) { return {}; } };
const getLang = () => localStorage.getItem('kd_lang') || 'en';
const setLang = (l) => localStorage.setItem('kd_lang', l === 'ur' ? 'ur' : 'en');
const logout = () => { localStorage.removeItem('kd_token'); localStorage.removeItem('kd_user'); location.href = '02_login.html'; };

// Register PWA Service Worker (works on https:// and localhost)
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// ================= SMART AUTO-DETECTING STANDALONE ENGINE =================
// On a real Express/MySQL server (localhost:5002 or Render HTTPS), uses real backend APIs.
// Inside a standalone Android APK (Capacitor without a server URL, or /api returning HTML),
// seamlessly switches to on-device storage + live Wikipedia/Open-Meteo APIs (NO "Server error"!).
let kdStandaloneForced = Boolean(
  (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform() && !location.hostname.includes('.')) ||
  location.protocol === 'file:' ||
  location.protocol === 'capacitor:' ||
  localStorage.getItem('kd_force_standalone') === '1'
);

function kdRead(k, fb) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch (e) { return fb; } }
function kdWrite(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function kdNextId() { const n = Number(localStorage.getItem('kd_local_next_id') || '20') + 1; localStorage.setItem('kd_local_next_id', String(n)); return n; }

function kdSeedLocal() {
  if (localStorage.getItem('kd_local_seeded_v2')) return;
  const nowIso = new Date().toISOString();
  const nextMonth = new Date(Date.now() + 30 * 86400e3).toISOString().slice(0, 10);
  const twoMonthsAgo = new Date(Date.now() - 60 * 86400e3).toISOString().slice(0, 10);
  kdWrite('kd_local_users', [
    { id: 1, name: 'Demo Farmer', email: 'demo@kisandost.pk', cnic: '3520212345671', mobile: '03001234567', role: 'farmer', pass: '12345678', created_at: nowIso },
    { id: 2, name: 'Kisan Dost Admin', email: 'admin@kisandost.pk', cnic: '3520200000001', mobile: '03000000001', role: 'admin', pass: 'admin1234', created_at: nowIso }
  ]);
  kdWrite('kd_local_records', [
    { id: 1, user_id: 1, resource: 'profile', payload: { mobile: '03001234567', province: 'punjab', district: 'lahore', farmSize: '12.5 acres' }, created_at: nowIso },
    { id: 2, user_id: 1, resource: 'crops', payload: { crop: 'Wheat', field: 'North Field A', area: '5', sowing: twoMonthsAgo, harvest: nextMonth, irrigation: 'Canal' }, created_at: nowIso },
    { id: 3, user_id: 1, resource: 'crops', payload: { crop: 'Rice', field: 'East Plot B', area: '4', sowing: twoMonthsAgo, harvest: nextMonth, irrigation: 'Tube well' }, created_at: nowIso },
    { id: 4, user_id: 1, resource: 'mandi', payload: { crop: 'Wheat', quantity: '500', price: '75' }, created_at: nowIso },
    { id: 5, user_id: 1, resource: 'mandi', payload: { crop: 'Basmati Rice', quantity: '300', price: '185' }, created_at: nowIso }
  ]);
  kdWrite('kd_local_demos', []);
  localStorage.setItem('kd_local_seeded_v2', '1');
}

function kdPubUser(u) { return { id: u.id, name: u.name, email: u.email, cnic: u.cnic, mobile: u.mobile, role: u.role || 'farmer', created_at: u.created_at }; }

async function kdLiveWikiSummary(lang, q) {
  const host = lang === 'ur' ? 'ur.wikipedia.org' : 'en.wikipedia.org';
  try {
    const s = await (await fetch(`https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srlimit=1&format=json&origin=*`)).json();
    const title = s?.query?.search?.[0]?.title;
    if (!title) return null;
    const r = await fetch(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, '_'))}`);
    return r.ok ? await r.json() : null;
  } catch (e) { return null; }
}

async function kdLocalDoctorLookup(q) {
  const [en, ur] = await Promise.all([kdLiveWikiSummary('en', q), kdLiveWikiSummary('ur', q)]);
  if (!en && !ur) throw new Error('Is naam ka pooda/fasal nahi mila. Sahi English naam likhein (e.g. Onion, Rose, Neem, Sunflower).');
  return {
    source: 'Live Internet (Wikipedia)',
    isPlantOrFarming: true,
    commonNameEn: en?.title || q,
    commonNameUr: ur?.title || en?.title || q,
    scientificName: en?.description || '',
    categoryEn: 'Live Botanical Info',
    categoryUr: 'لائیو نباتاتی معلومات',
    summaryEn: en?.extract || 'See Urdu summary or Wikipedia link below.',
    summaryUr: ur?.extract || en?.extract || 'اردو خلاصہ دستیاب نہیں۔',
    worldDistributionEn: 'Open Wikipedia link below for complete worldwide native habitat & distribution.',
    worldDistributionUr: 'عالمی پھیلاؤ کی مکمل تفصیل کے لیے نیچے ویکیپیڈیا لنک کھولیں۔',
    pakistanDistributionEn: 'Consult local agriculture extension advisory for Pakistan district suitability.',
    pakistanDistributionUr: 'پاکستان کے مختلف اضلاع میں کاشت کے لیے مقامی زرعی مشورہ چیک کریں۔',
    medicinalUsesEn: 'Verify with a qualified doctor or botanist before any medicinal use.',
    medicinalUsesUr: 'ادویاتی استعمال سے پہلے ڈاکٹر یا زرعی ماہر سے تصدیق ضرور کریں۔',
    careStepsEn: ['Inspect both sides of leaves regularly.', 'Water based on soil moisture and forecast.', 'Check with an agronomist before spraying.'],
    careStepsUr: ['پتوں کے دونوں طرف باقاعدہ جانچ کریں۔', 'مٹی کی نمی اور موسم کے مطابق پانی دیں۔', 'سپرے سے پہلے زرعی ماہر سے مشورہ کریں۔'],
    confidence: 'Wikipedia Live',
    thumbnail: en?.thumbnail?.source || ur?.thumbnail?.source || null,
    wikipediaEnUrl: en?.content_urls?.desktop?.page || null,
    wikipediaUrUrl: ur?.content_urls?.desktop?.page || null
  };
}

async function kdLocalVoiceAsk(question, lang) {
  const q = String(question || '').trim();
  const qLow = q.toLowerCase();
  const isUr = lang === 'ur' || /[\u0600-\u06FF]/.test(q);
  if (/(?:\b(?:hi|hello|hey|salam|assalam|aoa)\b|السلام|سلام)/i.test(qLow)) {
    return { answer: isUr ? 'وعلیکم السلام! میں کسان دوست AI ہوں۔ فصل، موسم، کھاد، بیماری یا پودوں کے بارے میں کچھ بھی پوچھیں!' : 'Wa Alaikum Assalam! Ask me anything about crops, weather, fertilizers, pests, or plants!', source: 'Kisan Dost Assistant' };
  }
  if (/weather|mausam|barish|rain|temp|موسم|بارش/i.test(qLow)) {
    try {
      const m = qLow.match(/(lahore|karachi|islamabad|multan|faisalabad|peshawar|quetta|rawalpindi|gujranwala|sialkot|hyderabad|sukkur|sargodha|bahawalpur)/);
      const city = m ? m[1] : 'Lahore';
      const g = await (await fetch(`https://geocoding-api.open-meteo.com/v1/search?count=1&countryCode=PK&name=${encodeURIComponent(city)}`)).json();
      const loc = g.results?.[0] || { name: 'Lahore', latitude: 31.55, longitude: 74.34 };
      const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&timezone=auto&current=temperature_2m,relative_humidity_2m,wind_speed_10m&daily=precipitation_probability_max`)).json();
      const t = Math.round(w.current.temperature_2m);
      const rp = w.daily.precipitation_probability_max[1] ?? 0;
      return {
        answer: isUr
          ? `${loc.name} کا لائیو موسم: ابھی ${t}°C، نمی ${w.current.relative_humidity_2m}% اور کل بارش کا امکان ${rp}% ہے۔`
          : `Live weather in ${loc.name}: ${t}°C, humidity ${w.current.relative_humidity_2m}%, tomorrow's rain chance ${rp}%.`,
        source: 'Live Weather (Open-Meteo)',
        action: { label: isUr ? 'موسم الرٹس کھولیں →' : 'Open Weather Alerts →', href: '06_weather.html' }
      };
    } catch (e) {}
  }
  if (/(?:\b(?:wheat|gandum)\b|گندم)/i.test(q)) return { answer: isUr ? 'گندم ربیع کی فصل ہے (اکتوبر۔نومبر بوائی، اپریل۔مئی کٹائی)۔ پہلا پانی 20 سے 25 دن بعد دیں اور نمی میں کنگی پر نظر رکھیں۔' : 'Wheat (Gandum) is a Rabi crop sown Oct–Nov and harvested Apr–May. Give first irrigation (Kor) after 20–25 days and monitor for rust in humid weather.', source: 'Kisan Dost Guide' };
  if (/(?:\b(?:onion|piyaz|pyaz)\b|پیاز)/i.test(q)) return { answer: isUr ? 'پیاز (Allium cepa) نکاسی والی زمین اور ہلکی ٹھنڈی آب و ہوا میں بہتر ہوتی ہے۔ کٹائی سے 10 سے 15 دن پہلے پانی بند کر دیں۔' : 'Onion (Allium cepa) prefers well-drained soil and cool-moderate weather (13–24°C). Stop watering 10–15 days before harvest for better curing.', source: 'Kisan Dost Guide' };
  if (/(?:\b(?:rice|chawal|basmati)\b|چاول|دھان)/i.test(q)) return { answer: isUr ? 'چاول خریف کی فصل ہے (جون۔جولائی منتقلی)۔ ابتدائی بڑھوتری میں 2 سے 3 انچ پانی رکھیں اور آخری دنوں میں زیادہ یوریا سے بچیں۔' : 'Rice is a Kharif crop transplanted June–July. Keep 2–3 inches of water during vegetative growth and avoid late excess Urea.', source: 'Kisan Dost Guide' };
  if (/(?:\b(?:fertilizer|urea|dap|khad)\b|کھاد|یوریا)/i.test(q)) return { answer: isUr ? 'ڈی اے پی اور پوٹاش بوائی پر ڈالیں جبکہ یوریا 2 سے 3 قسطوں میں دیں۔' : 'Apply DAP & Potash at sowing and split Nitrogen (Urea) into 2–3 doses for best efficiency.', source: 'Kisan Dost Guide' };
  if (/(?:\b(?:mandi|price|rate|sell)\b|منڈی|ریٹ)/i.test(q)) return { answer: isUr ? 'منڈی کے نرخ دیکھنے اور اپنی فصل بیچنے کے لیے منڈی سیکشن کھولیں۔' : 'Open Mandi & Sell to compare rates and post your produce.', source: 'Kisan Dost', action: { label: isUr ? 'منڈی کھولیں →' : 'Open Mandi →', href: '07_mandi.html' } };

  // Wikipedia live fallback
  const topic = q.replace(/\b(what is|tell me about|scientific name of|medicinal uses of|uses of|kya hai|in urdu|in english)\b/gi, '').replace(/[?!.,؟]/g, '').trim();
  if (topic.length >= 2) {
    const info = await kdLocalDoctorLookup(topic).catch(() => null);
    if (info) return { answer: `${isUr ? info.commonNameUr : info.commonNameEn}\n${(isUr ? info.summaryUr : info.summaryEn).slice(0, 360)}`, source: info.source, action: info.wikipediaEnUrl ? { label: 'Wikipedia ↗', href: info.wikipediaEnUrl, external: true } : null };
  }
  return {
    answer: isUr ? 'آپ موسم، گندم، چاول، پیاز، کھاد، منڈی یا کسی بھی پودے کا نام پوچھ سکتے ہیں!' : 'Ask me about weather (e.g. "Multan rain?"), wheat, rice, onion, fertilizers, mandi, or any plant name!',
    source: 'Kisan Dost Offline Assistant'
  };
}

function kdShowModeUI() {
  const badge = $('#appModeBadge');
  const hint = $('#standaloneDemoHint');
  if (kdStandaloneForced) {
    if (badge) { badge.style.display = 'inline-block'; badge.textContent = '📱 Offline App Mode · Instant Login Ready'; }
    if (hint) hint.classList.add('show');
  }
}

async function handleStandaloneApi(url, method = 'GET', body) {
  kdSeedLocal();
  const [pathOnly, qs = ''] = String(url).split('?');
  const params = new URLSearchParams(qs);
  const users = kdRead('kd_local_users', []);
  const recs = kdRead('kd_local_records', []);
  const demos = kdRead('kd_local_demos', []);
  const curUser = () => { const u = user(); return users.find(x => x.id === u.id) || null; };
  const requireUser = () => { const u = curUser(); if (!u) throw new Error('Please log in first.'); return u; };

  if (pathOnly === '/health') return { success: true, mode: 'standalone', ai: { geminiConfigured: false, wikiLiveLookup: true } };

  if (pathOnly === '/auth/register' && method === 'POST') {
    const email = String(body?.email || '').trim().toLowerCase();
    const mobile = String(body?.mobile || '').replace(/\D/g, '');
    const cnic = String(body?.cnic || '').replace(/\D/g, '');
    const name = String(body?.name || '').trim();
    const pass = String(body?.password || '');
    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{13}$/.test(cnic) || !/^\d{11}$/.test(mobile) || pass.length < 8) {
      throw new Error('Valid name, email, 13-digit CNIC, 11-digit mobile aur min 8-char password zaroori hai.');
    }
    if (users.some(u => u.email === email || u.mobile === mobile || u.cnic === cnic)) {
      throw new Error('Email, CNIC ya mobile pehle se registered hai.');
    }
    const newU = { id: kdNextId(), name, email, cnic, mobile, role: 'farmer', pass, created_at: new Date().toISOString() };
    users.push(newU); kdWrite('kd_local_users', users);
    return { success: true, message: 'Account ban gaya! Ab Log in karein.', userId: newU.id };
  }

  if (pathOnly === '/auth/login' && method === 'POST') {
    const id = String(body?.loginId || '').trim().toLowerCase();
    const pass = String(body?.password || '');
    const found = users.find(u => (u.email.toLowerCase() === id || u.mobile === id) && u.pass === pass);
    if (!found) throw new Error('Invalid login details. Demo: demo@kisandost.pk / 12345678');
    return { success: true, token: 'local_tok_' + found.id, user: kdPubUser(found) };
  }

  if (pathOnly === '/me' && method === 'GET') { return { success: true, user: kdPubUser(requireUser()) }; }
  if (pathOnly === '/me' && method === 'PUT') {
    const u = requireUser();
    const mobile = String(body?.mobile || '').replace(/\D/g, '');
    if (!/^\d{11}$/.test(mobile)) throw new Error('Mobile number 11 digits ka hona chahiye.');
    u.mobile = mobile; kdWrite('kd_local_users', users);
    return { success: true };
  }

  if (pathOnly === '/demo/book' && method === 'POST') {
    const startDate = body?.startDate || new Date().toISOString().slice(0, 10);
    const endDate = new Date(new Date(startDate + 'T00:00:00').getTime() + 10 * 86400e3).toISOString().slice(0, 10);
    const code = 'KD-DEMO-' + String(Date.now()).slice(-6);
    const booking = {
      id: kdNextId(), booking_code: code, bookingCode: code,
      name: body?.name || '', mobile: body?.mobile || '', email: body?.email || '',
      province: body?.province || '', district: body?.district || '', farm_size: body?.farmSize || 'N/A',
      interest: body?.interest || 'Full Platform (10-Day Trial)', start_date: startDate, end_date: endDate,
      startDate, endDate, notes: body?.notes || '', status: 'Pending', created_at: new Date().toISOString()
    };
    demos.unshift(booking); kdWrite('kd_local_demos', demos);
    return { success: true, message: '10-Day Demo locally save ho gaya! Live server connect hone par admin ko sync hoga.', booking };
  }

  if (pathOnly === '/listings') {
    const u = requireUser();
    const data = recs.filter(r => r.resource === 'mandi').sort((a, b) => b.id - a.id).map(r => {
      const owner = users.find(x => x.id === r.user_id);
      const prof = recs.find(p => p.resource === 'profile' && p.user_id === r.user_id);
      return { ...r.payload, id: r.id, isMine: r.user_id === u.id, seller: owner?.name || 'Farmer', mobile: owner?.mobile || '', district: prof?.payload?.district || 'Pakistan', created_at: r.created_at };
    });
    return { success: true, data };
  }

  if (pathOnly === '/doctor/lookup') {
    requireUser();
    const analysis = await kdLocalDoctorLookup(params.get('q') || '');
    return { success: true, analysis };
  }

  if (pathOnly === '/doctor/analyze' && method === 'POST') {
    requireUser();
    if (body?.query) return { success: true, analysis: await kdLocalDoctorLookup(body.query) };
    return {
      success: true,
      requiresApiKey: true,
      messageEn: 'Standalone APK mode: Image AI recognition needs the live Render server with GEMINI_API_KEY. Right now, type any plant name above (Onion, Sunflower, Neem, Rose) for live Wikipedia info!',
      messageUr: 'آف لائن ایپ موڈ: تصویر سے AI پہچان کے لیے لائیو سرور (GEMINI_API_KEY کے ساتھ) درکار ہے۔ ابھی اوپر نام لکھ کر براہِ راست انٹرنیٹ سے مکمل معلومات حاصل کریں!'
    };
  }

  if (pathOnly === '/voice/ask' && method === 'POST') {
    requireUser();
    return { success: true, ...(await kdLocalVoiceAsk(body?.question, body?.lang)) };
  }

  if (pathOnly === '/voice/transcribe') {
    return { success: false, message: 'Voice backup transcription needs live server with GEMINI_API_KEY. Please type your question in chat!' };
  }

  const recMatch = pathOnly.match(/^\/records\/([^/]+)(?:\/(\d+))?$/);
  if (recMatch) {
    const u = requireUser();
    const res = recMatch[1], id = recMatch[2] ? Number(recMatch[2]) : null;
    if (method === 'GET') {
      const data = recs.filter(r => r.user_id === u.id && r.resource === res).sort((a, b) => b.id - a.id).map(r => ({ id: r.id, ...r.payload, created_at: r.created_at }));
      return { success: true, data };
    }
    if (method === 'POST') {
      const payload = { ...body };
      if (['reports', 'transport', 'storage'].includes(res) && !payload.status) payload.status = 'Pending';
      const item = { id: kdNextId(), user_id: u.id, resource: res, payload, created_at: new Date().toISOString() };
      recs.push(item); kdWrite('kd_local_records', recs);
      return { success: true, id: item.id };
    }
    if (method === 'PUT' && id) {
      const idx = recs.findIndex(r => r.id === id && r.user_id === u.id && r.resource === res);
      if (idx >= 0) { recs[idx].payload = { ...body }; kdWrite('kd_local_records', recs); }
      return { success: true };
    }
    if (method === 'DELETE' && id) {
      kdWrite('kd_local_records', recs.filter(r => !(r.id === id && r.user_id === u.id && r.resource === res)));
      return { success: true };
    }
  }

  // Admin endpoints in standalone mode
  if (pathOnly.startsWith('/admin/')) {
    const u = requireUser();
    if (u.role !== 'admin') throw new Error('Admin access required. Login with admin@kisandost.pk / admin1234');
    if (pathOnly === '/admin/overview') {
      const cnt = (name) => recs.filter(r => r.resource === name).length;
      return { success: true, stats: { users: users.length, demos: demos.length, crops: cnt('crops'), doctor: cnt('doctor'), mandi: cnt('mandi'), transport: cnt('transport'), storage: cnt('storage'), reports: cnt('reports') }, ai: { geminiConfigured: false } };
    }
    if (pathOnly === '/admin/demos') return { success: true, data: demos };
    const dm = pathOnly.match(/^\/admin\/demos\/(\d+)(?:\/status)?$/);
    if (dm) {
      const id = Number(dm[1]);
      if (method === 'PATCH') { const d = demos.find(x => x.id === id); if (d) { d.status = body.status; d.admin_note = body.adminNote || ''; kdWrite('kd_local_demos', demos); } return { success: true }; }
      if (method === 'DELETE') { kdWrite('kd_local_demos', demos.filter(x => x.id !== id)); return { success: true }; }
    }
    if (pathOnly === '/admin/users') return { success: true, data: users.map(kdPubUser) };
    const um = pathOnly.match(/^\/admin\/users\/(\d+)\/role$/);
    if (um) { const tu = users.find(x => x.id === Number(um[1])); if (tu) { tu.role = body.role; kdWrite('kd_local_users', users); } return { success: true }; }
    const arm = pathOnly.match(/^\/admin\/records\/([^/]+)(?:\/(\d+)(?:\/status)?)?$/);
    if (arm) {
      const res = arm[1], id = arm[2] ? Number(arm[2]) : null;
      if (method === 'GET') return { success: true, data: recs.filter(r => r.resource === res).map(r => { const ow = users.find(x => x.id === r.user_id); return { id: r.id, user_name: ow?.name || '', user_mobile: ow?.mobile || '', ...r.payload, created_at: r.created_at }; }) };
      if (method === 'PATCH' && id) { const r = recs.find(x => x.id === id); if (r) { r.payload.status = body.status; r.payload.adminNote = body.adminNote || ''; kdWrite('kd_local_records', recs); } return { success: true }; }
      if (method === 'DELETE' && id) { kdWrite('kd_local_records', recs.filter(x => x.id !== id)); return { success: true }; }
    }
  }
  return { success: true, data: [] };
}

async function api(url, method = 'GET', body) {
  if (kdStandaloneForced) return await handleStandaloneApi(url, method, body);
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + (token() || '')
    }
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  let r;
  try {
    r = await fetch('/api' + url, opts);
  } catch (netErr) {
    kdStandaloneForced = true; kdShowModeUI();
    return await handleStandaloneApi(url, method, body);
  }
  const ctype = (r.headers.get('content-type') || '').toLowerCase();
  if (!ctype.includes('application/json')) {
    // Capacitor/static host returned index.html instead of JSON -> auto-enable standalone mode!
    kdStandaloneForced = true; kdShowModeUI();
    return await handleStandaloneApi(url, method, body);
  }
  const d = await r.json().catch(() => ({ message: 'Server error' }));
  if (r.status === 401 && page !== '02_login.html' && page !== '01_splash.html') logout();
  if (!r.ok) throw new Error(d.message || 'Request failed');
  return d;
}

const records = async (res) => (await api('/records/' + res)).data;

// Safe DOM helper (textContent prevents XSS)
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
const set = (s, t) => { const e = $(s); if (e) e.textContent = t; };
function notice(box, msg, ok = true) {
  if (!box) return;
  let n = $('.kd-notice', box);
  if (!n) {
    n = el('p', 'kd-notice');
    box.prepend(n);
  }
  n.textContent = msg;
  n.style.background = ok ? '#e7f7ec' : '#fde8e8';
  n.style.color = ok ? '#176b35' : '#9b1c1c';
}
const fields = (f) => $$('input,select,textarea', f).filter(x => x.type !== 'file');
function onSubmit(form, fn) {
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const b = $('[type=submit]', form);
    if (b) b.disabled = true;
    try { await fn(); } catch (err) { notice(form, err.message, false); }
    if (b) b.disabled = false;
  });
}
function values(form, keys) {
  const d = {};
  fields(form).forEach((x, i) => {
    const v = x.value.trim();
    if (!v || /^Select|\//.test(v)) throw new Error('Please sab fields fill karein.');
    d[keys[i]] = v;
  });
  return d;
}
const when = (s) => (s ? new Date(s).toLocaleString() : '');

// Compress image to JPEG data URL for upload
function shrink(file, maxDim = 900, quality = 0.72) {
  return new Promise((ok, no) => {
    if (!file || !file.type.startsWith('image/') || file.size > 10e6) {
      return no(new Error('JPG/PNG/WebP image upload karein (max 10MB).'));
    }
    const i = new Image();
    const objUrl = URL.createObjectURL(file);
    i.onload = () => {
      const k = Math.min(1, maxDim / Math.max(i.width, i.height));
      const c = el('canvas');
      c.width = Math.max(1, Math.round(i.width * k));
      c.height = Math.max(1, Math.round(i.height * k));
      c.getContext('2d').drawImage(i, 0, 0, c.width, c.height);
      URL.revokeObjectURL(objUrl);
      ok(c.toDataURL('image/jpeg', quality));
    };
    i.onerror = () => {
      URL.revokeObjectURL(objUrl);
      no(new Error('Image read nahi hui.'));
    };
    i.src = objUrl;
  });
}

function pick(cb, useCamera = false) {
  const f = el('input');
  f.type = 'file';
  f.accept = 'image/*';
  if (useCamera) f.setAttribute('capture', 'environment');
  f.onchange = () => f.files[0] && cb(f.files[0]);
  f.click();
}

async function weather() {
  let place = 'Lahore';
  try {
    place = (await records('profile'))[0]?.district || 'Lahore';
  } catch (e) {}
  const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&countryCode=PK&name=' + encodeURIComponent(place.replace(/\s*\(.*\)/, '')))).json();
  const { latitude = 31.55, longitude = 74.34, name = 'Lahore' } = g.results?.[0] || {};
  const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&timezone=auto&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,uv_index_max,sunrise,sunset`)).json();
  return { name, now: w.current, day: w.daily };
}
const sky = (c) => (c === 0 ? 'Clear' : c <= 3 ? 'Partly cloudy' : c <= 48 ? 'Fog' : c <= 67 ? 'Rain' : c <= 77 ? 'Snow' : c <= 82 ? 'Rain showers' : 'Thunderstorm');

// Inject Admin link, Logout buttons (sidebar, top-bar & mobile), and Mobile Bottom Nav on authenticated pages
function injectNavigation() {
  if (['01_splash.html', '02_login.html', 'index.html'].includes(page)) return;
  const u = user();
  const isAdmin = u.role === 'admin';
  const doLogout = () => {
    if (confirm('Kya aap Log out karna chahte hain?')) logout();
  };

  // Add Admin Panel link to sidebar if user is admin and link not already present
  const nav = $('.nav-menu');
  if (nav && isAdmin && !$('a[href="admin.html"]', nav)) {
    const a = el('a', 'nav-item' + (page === 'admin.html' ? ' active' : ''));
    a.href = 'admin.html';
    a.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/></svg> Admin Panel';
    nav.append(a);
  }

  // Always show a visible Log out button in the sidebar footer (on every page!)
  const sidebar = $('.sidebar');
  if (sidebar && !$('.kd-sidebar-logout', sidebar)) {
    let footer = $('.sidebar-footer', sidebar);
    if (!footer) {
      footer = el('div', 'sidebar-footer');
      sidebar.append(footer);
    }
    const loBtn = el('button', 'kd-sidebar-logout', '🚪 Log out');
    loBtn.type = 'button';
    loBtn.onclick = doLogout;
    footer.append(loBtn);
  }

  // Also show a global 🌐 English / اردو dropdown + compact Log out button in the top bar
  const topActions = $('.top-actions');
  if (topActions) {
    if (window.KDI18N && !$('.kd-lang-dropdown', topActions) && !$('.doc-lang-tabs', topActions)) {
      // Replace static non-interactive .lang-switch badge with real dropdown
      const staticSw = $('.lang-switch', topActions);
      const dd = window.KDI18N.createDropdown('light');
      if (staticSw) staticSw.replaceWith(dd);
      else topActions.prepend(dd);
    }
    if (!$('.kd-topbar-logout', topActions)) {
      const topLo = el('button', 'kd-topbar-logout', '🚪 Log out');
      topLo.type = 'button';
      topLo.title = 'Log out of Kisan Dost';
      topLo.onclick = doLogout;
      topActions.append(topLo);
    }
  }

  // Mobile bottom navigation bar + "More" sheet
  if (!$('.kd-mobile-nav')) {
    const bar = el('nav', 'kd-mobile-nav');
    const items = [
      { href: '03_dashboard.html', ico: '🏠', label: 'Home' },
      { href: '04_crops.html', ico: '🌱', label: 'Crops' },
      { href: '05_crop_doctor.html', ico: '🔬', label: 'Doctor' },
      { href: '07_mandi.html', ico: '🏪', label: 'Mandi' }
    ];
    items.forEach(it => {
      const a = el('a', page === it.href ? 'active' : '');
      a.href = it.href;
      a.append(el('span', 'ico', it.ico), el('span', '', it.label));
      bar.append(a);
    });
    const moreBtn = el('button', ['06_weather.html', '08_transport.html', '09_report.html', '10_profile.html', 'admin.html'].includes(page) ? 'active' : '');
    moreBtn.type = 'button';
    moreBtn.append(el('span', 'ico', '☰'), el('span', '', 'More'));
    const sheet = el('div', 'kd-more-sheet');
    const moreItems = [
      { href: '01_splash.html', label: '🏠 Home & Learning Hub' },
      { href: '06_weather.html', label: '⛅ Weather Alerts' },
      { href: '08_transport.html', label: '🚚 Transport & Storage' },
      { href: '09_report.html', label: '📝 Report & Cases' },
      { href: '10_profile.html', label: '🎤 Profile & Voice' }
    ];
    if (isAdmin) moreItems.push({ href: 'admin.html', label: '🛡️ Admin Panel' });
    moreItems.forEach(it => {
      const a = el('a', page === it.href ? 'active' : '', it.label);
      a.href = it.href;
      sheet.append(a);
    });
    const sheetLogout = el('button', 'kd-sheet-logout', '🚪 Log out');
    sheetLogout.type = 'button';
    sheetLogout.onclick = doLogout;
    sheet.append(sheetLogout);
    moreBtn.onclick = (e) => { e.stopPropagation(); sheet.classList.toggle('open'); };
    document.addEventListener('click', (e) => {
      if (!sheet.contains(e.target) && !moreBtn.contains(e.target)) sheet.classList.remove('open');
    });
    bar.append(moreBtn);
    document.body.append(sheet, bar);
  }
}

// Render Crop Doctor Bilingual Result Card
function renderDoctorResult(card, analysis, lang, photoUrl) {
  const isUr = lang === 'ur';
  card.replaceChildren();
  card.classList.toggle('doc-rtl', isUr);

  const titleBar = el('div');
  titleBar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;border-bottom:1px solid #E5E7EB;padding-bottom:10px;margin-bottom:15px;';
  titleBar.append(el('h3', '', isUr ? 'پودے / فصل کی تفصیلی رپورٹ' : 'Detailed Plant / Crop Report'));
  if (analysis.source) {
    const srcPill = el('span', 'meta-pill', analysis.source);
    titleBar.append(srcPill);
  }
  card.append(titleBar);

  // Hero section
  const hero = el('div', 'plant-hero');
  const imgSrc = photoUrl || analysis.thumbnail;
  if (imgSrc) {
    const img = el('img');
    img.src = imgSrc;
    img.alt = analysis.commonNameEn || 'Plant sample';
    hero.append(img);
  }
  const meta = el('div', 'plant-hero-meta');
  const primaryName = isUr ? (analysis.commonNameUr || analysis.commonNameEn) : (analysis.commonNameEn || analysis.commonNameUr);
  const secondaryName = isUr ? analysis.commonNameEn : analysis.commonNameUr;
  meta.append(el('h2', '', primaryName + (secondaryName && secondaryName !== primaryName ? ` (${secondaryName})` : '')));
  if (analysis.scientificName) {
    meta.append(el('p', 'sci-name', (isUr ? 'سائنسی نام: ' : 'Scientific Name: ') + analysis.scientificName));
  }
  const pills = el('div', 'meta-pills');
  const cat = isUr ? (analysis.categoryUr || analysis.categoryEn) : (analysis.categoryEn || analysis.categoryUr);
  if (cat) pills.append(el('span', 'meta-pill', cat));
  if (analysis.family) pills.append(el('span', 'meta-pill', (isUr ? 'خاندان: ' : 'Family: ') + analysis.family));
  if (analysis.confidence) pills.append(el('span', 'meta-pill', (isUr ? 'اعتماد: ' : 'Confidence: ') + analysis.confidence));
  meta.append(pills);
  meta.append(el('p', 'possible-issue', (isUr ? analysis.summaryUr : analysis.summaryEn) || analysis.summaryEn || ''));
  hero.append(meta);
  card.append(hero);

  // Detail boxes
  const grid = el('div', 'detail-sections');
  const addBox = (heading, text, listItems) => {
    if (!text && (!listItems || !listItems.length)) return;
    const box = el('div', 'detail-box');
    box.append(el('h4', '', heading));
    if (text) box.append(el('p', '', text));
    if (listItems && listItems.length) {
      const ul = el('ul');
      listItems.forEach(item => ul.append(el('li', '', item)));
      box.append(ul);
    }
    grid.append(box);
  };

  addBox(
    isUr ? '🌍 دنیا میں زیادہ تر کہاں پایا جاتا ہے' : '🌍 Where It Is Mostly Found in the World',
    isUr ? (analysis.worldDistributionUr || analysis.worldDistributionEn) : analysis.worldDistributionEn
  );
  addBox(
    isUr ? '🇵🇰 پاکستان میں کاشت' : '🇵🇰 Cultivation in Pakistan',
    isUr ? (analysis.pakistanDistributionUr || analysis.pakistanDistributionEn) : analysis.pakistanDistributionEn
  );
  addBox(
    isUr ? '💊 ادویاتی فوائد اور کون سی دوائیں بنتی ہیں' : '💊 Medicinal Uses & Medicines Made From It',
    isUr ? (analysis.medicinalUsesUr || analysis.medicinalUsesEn) : analysis.medicinalUsesEn,
    isUr ? (analysis.medicinesMadeFromItUr?.length ? analysis.medicinesMadeFromItUr : analysis.medicinesMadeFromItEn) : analysis.medicinesMadeFromItEn
  );
  addBox(
    isUr ? '🩺 صحت کی صورتحال اور ممکنہ بیماریاں' : '🩺 Plant Health & Possible Issues',
    isUr ? (analysis.healthStatusUr || analysis.healthStatusEn) : analysis.healthStatusEn,
    isUr ? (analysis.possibleIssuesUr?.length ? analysis.possibleIssuesUr : analysis.possibleIssuesEn) : analysis.possibleIssuesEn
  );
  const careList = isUr ? (analysis.careStepsUr?.length ? analysis.careStepsUr : analysis.careStepsEn) : analysis.careStepsEn;
  if (careList?.length) {
    addBox(isUr ? '🌱 دیکھ بھال اور اگلے اقدامات' : '🌱 Farming Care & Next Steps', '', careList);
  }
  card.append(grid);

  // Live Wikipedia links
  if (analysis.wikipediaEnUrl || analysis.wikipediaUrUrl) {
    const links = el('div', 'wiki-links');
    if (analysis.wikipediaEnUrl) {
      const a = el('a', '', '🌐 Read more on Wikipedia (English)');
      a.href = analysis.wikipediaEnUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
      links.append(a);
    }
    if (analysis.wikipediaUrUrl) {
      const a = el('a', '', '🌐 اردو ویکیپیڈیا پر مزید پڑھیں');
      a.href = analysis.wikipediaUrUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
      links.append(a);
    }
    card.append(links);
  }

  const warn = isUr ? (analysis.warningUr || analysis.warningEn) : analysis.warningEn;
  const disc = el('div', 'disclaimer', warn || (isUr
    ? 'نوٹ: ادویات یا زرعی سپرے استعمال کرنے سے پہلے ڈاکٹر یا زرعی ماہر سے تصدیق ضرور کریں۔'
    : 'Disclaimer: Always verify with a qualified agronomist or medical doctor before applying treatments or medicinal preparations.'));
  disc.style.marginTop = '14px';
  card.append(disc);
}

const pages = {
  '01_splash.html'() {
    const guides = [
      {
        emoji: '🌾',
        bg: 'linear-gradient(135deg,#2D6A4F,#52B788)',
        tagEn: 'Rabi Crop Guide', tagUr: 'ربیع فصل گائیڈ',
        titleEn: 'Wheat (Gandum) — Sowing to Harvest',
        titleUr: 'گندم — بوائی سے کٹائی تک مکمل گائیڈ',
        descEn: 'Optimal sowing window, seed rate, first irrigation (Kor) timing, fertilizer splits, and rust prevention.',
        descUr: 'بوائی کا بہترین وقت، بیج کی مقدار، پہلے پانی کا وقت اور کنگی سے بچاؤ کے طریقے۔',
        time: '5 min read',
        stepsEn: [
          'Sow between late October and November when average temperature is 15–22°C.',
          'Use 40–50 kg certified disease-free seed per acre for strong germination.',
          'Apply full Phosphorus (DAP) and half Urea at sowing; give remaining Nitrogen in 2 splits.',
          'Schedule first irrigation (Kor) 20–25 days after sowing at the crown root initiation stage.',
          'Check leaves weekly during humid spring days for yellow/brown rust; consult Crop Doctor immediately.'
        ],
        stepsUr: [
          'اکتوبر کے آخر سے نومبر تک جب درجہ حرارت 15 سے 22 ڈگری ہو تب بوائی کریں۔',
          'فی ایکڑ 40 سے 50 کلو تصدیق شدہ اور صاف بیج استعمال کریں۔',
          'ڈی اے پی بوائی پر ڈالیں اور یوریا کو 2 سے 3 قسطوں میں دیں۔',
          'پہلا پانی (کور) بوائی کے 20 سے 25 دن بعد دیں۔',
          'نمی والے موسم میں زرد/بھوری کنگی کے لیے پتوں کو باقاعدہ چیک کریں اور کراپ ڈاکٹر سے سکین کریں۔'
        ]
      },
      {
        emoji: '🧅',
        bg: 'linear-gradient(135deg,#6D28D9,#9333EA)',
        tagEn: 'Vegetable Guide', tagUr: 'سبزیوں کی گائیڈ',
        titleEn: 'Onion (Allium cepa) & High-Value Vegetables',
        titleUr: 'پیاز اور دیگر منافع بخش سبزیاں',
        descEn: 'Nursery care, spacing, curing before storage, and defending against thrips & purple blotch.',
        descUr: 'پنیری کی دیکھ بھال، پودوں کا فاصلہ، اسٹوریج اور تھرپس سے بچاؤ۔',
        time: '4 min read',
        stepsEn: [
          'Grow onion in well-drained loamy soil; ideal temperature is 13–24°C.',
          'Maintain 10–15 cm spacing between plants so bulbs grow uniformly.',
          'Give light, frequent irrigation — never let soil stay waterlogged.',
          'Stop watering 10–15 days before harvest to cure bulbs and prevent rotting in storage.',
          'Monitor undersides of leaves for thrips and purple blotch spots.'
        ],
        stepsUr: [
          'پیاز نکاسی والی زرخیز زمین اور 13 سے 24 ڈگری درجہ حرارت میں بہترین ہوتی ہے۔',
          'پودوں کے درمیان 10 سے 15 سینٹی میٹر فاصلہ رکھیں۔',
          'ہلکی اور باقاعدہ آبپاشی کریں، کھیت میں پانی کھڑا نہ ہونے دیں۔',
          'کٹائی سے 10 سے 15 دن پہلے پانی بند کریں تاکہ پیاز اسٹوریج میں خراب نہ ہو۔',
          'تھرپس اور پرپل بلاچ کے لیے پتوں کی باقاعدہ نگرانی کریں۔'
        ]
      },
      {
        emoji: '🌿',
        bg: 'linear-gradient(135deg,#166534,#65A30D)',
        tagEn: 'Kharif Crop Guide', tagUr: 'خریف فصل گائیڈ',
        titleEn: 'Rice (Basmati / Paddy) Best Practices',
        titleUr: 'چاول / باسمتی دھان کی جدید کاشت',
        descEn: 'Nursery transplanting timeline, smart water depth management, and bacterial leaf blight control.',
        descUr: 'پنیری کی منتقلی، پانی کا توازن اور پتہ جھلساؤ سے بچاؤ۔',
        time: '5 min read',
        stepsEn: [
          'Raise nursery in May–June and transplant seedlings at 25–30 days old.',
          'Keep 2–3 inches of standing water during early vegetative growth.',
          'Avoid excessive late Urea — it softens leaves and triggers bacterial blight.',
          'Use balanced Zinc & Potassium to improve grain weight and aroma.',
          'Drain the field 10–15 days before harvest for uniform ripening.'
        ],
        stepsUr: [
          'مئی۔جون میں پنیری لگائیں اور 25 سے 30 دن پر کھیت میں منتقل کریں۔',
          'ابتدائی بڑھوتری میں 2 سے 3 انچ پانی کھڑا رکھیں۔',
          'آخری دنوں میں زیادہ یوریا سے بچیں تاکہ پتہ جھلساؤ نہ ہو۔',
          'دانے کے وزن اور خوشبو کے لیے متوازن زنک اور پوٹاش استعمال کریں۔',
          'کٹائی سے 10 سے 15 دن پہلے کھیت کا پانی نکال دیں۔'
        ]
      },
      {
        emoji: '💧',
        bg: 'linear-gradient(135deg,#0369A1,#0284C7)',
        tagEn: 'Water Management', tagUr: 'پانی کی بچت',
        titleEn: 'Smart Irrigation & Saving Water Costs',
        titleUr: 'سمارٹ آبپاشی اور پانی کی بچت',
        descEn: 'When to water using live Weather Alerts, soil moisture checks, and cutting evaporation loss.',
        descUr: 'لائیو موسم اور مٹی کی نمی کے مطابق صحیح وقت پر آبپاشی۔',
        time: '3 min read',
        stepsEn: [
          'Check soil moisture 3–4 inches deep before turning on the tube well.',
          'Check Kisan Dost Weather Alerts — delay watering if rain chance is above 40%.',
          'Irrigate early morning or late evening to cut evaporation loss.',
          'Avoid over-watering, which causes root rot and washes away expensive Urea.'
        ],
        stepsUr: [
          'ٹیوب ویل چلانے سے پہلے 3 سے 4 انچ گہری مٹی کی نمی چیک کریں۔',
          'اگر موسم الرٹ میں بارش کا امکان 40٪ سے زیادہ ہو تو پانی مؤخر کریں۔',
          'صبح سویرے یا شام کے وقت پانی دیں تاکہ ضیاع کم ہو۔',
          'ضرورت سے زیادہ پانی سے جڑیں گل سکتی ہیں اور کھاد بہہ جاتی ہے۔'
        ]
      },
      {
        emoji: '🐞',
        bg: 'linear-gradient(135deg,#B45309,#D97706)',
        tagEn: 'Crop Protection', tagUr: 'فصل کا تحفظ',
        titleEn: 'Safe Pest Control & Leaf Disease Detection',
        titleUr: 'کیڑوں سے محفوظ بچاؤ اور بیماری کی پہچان',
        descEn: 'Identify leaf spots early with AI Crop Doctor, use Neem/IPM methods, and spray safely.',
        descUr: 'کراپ ڈاکٹر سے بیماری کی جلد پہچان اور محفوظ سپرے کے اصول۔',
        time: '4 min read',
        stepsEn: [
          'Inspect both the top and bottom sides of leaves twice a week.',
          'Snap a clear daylight photo and upload it in Crop Doctor for instant analysis.',
          'Prefer natural/IPM remedies (like Neem extract & pheromone traps) first.',
          'Always spray in calm early morning/evening weather wearing gloves & mask.'
        ],
        stepsUr: [
          'ہفتے میں دو بار پتوں کے اوپر اور نیچے دونوں طرف معائنہ کریں۔',
          'صاف روشنی میں تصویر لے کر کراپ ڈاکٹر میں اپلوڈ کریں۔',
          'پہلے قدرتی/آئی پی ایم طریقے (نیم ایکسٹریکٹ اور پھندے) استعمال کریں۔',
          'سپرے صرف ٹھنڈے اور کم ہوا والے وقت میں ماسک اور دستانوں کے ساتھ کریں۔'
        ]
      },
      {
        emoji: '🌱',
        bg: 'linear-gradient(135deg,#3F6212,#15803D)',
        tagEn: 'Soil Science', tagUr: 'مٹی کی صحت',
        titleEn: 'Soil Fertility, Compost & Crop Rotation',
        titleUr: 'زمین کی زرخیزی اور فصلوں کا ادل بدل',
        descEn: 'Boost yield naturally by restoring organic matter, testing soil pH, and rotating legumes.',
        descUr: 'نامیاتی کھاد، مٹی کے ٹیسٹ اور فصلوں کے ادل بدل سے زیادہ پیداوار۔',
        time: '4 min read',
        stepsEn: [
          'Mix well-rotted Farmyard Manure (FYM) or compost before land preparation.',
          'Rotate cereals (wheat/rice) with pulses/legumes to fix Nitrogen naturally.',
          'Test soil pH & EC every 2 years at your district agriculture laboratory.',
          'Use balanced NPK rather than relying on Urea alone.'
        ],
        stepsUr: [
          'زمین کی تیاری میں گلی سڑی گوبر کی کھاد یا کمپوسٹ شامل کریں۔',
          'گندم اور چاول کے ساتھ دالیں کاشت کریں تاکہ قدرتی نائٹروجن بحال ہو۔',
          'ہر 2 سال بعد ضلعی زرعی لیب سے مٹی کا پی ایچ ٹیسٹ کروائیں۔',
          'صرف یوریا کے بجائے متوازن کھاد (این پی کے) استعمال کریں۔'
        ]
      }
    ];

    let lpLang = getLang();
    const grid = $('#learningGrid');
    const modal = $('#guideModal');
    const langBtn = $('#lpLangToggle');

    function openGuide(g) {
      const isUr = lpLang === 'ur';
      set('#guideModalTitle', isUr ? g.titleUr : g.titleEn);
      set('#guideModalMeta', (isUr ? g.tagUr : g.tagEn) + ' · ' + g.time);
      set('#guideModalIntro', isUr ? g.descUr : g.descEn);
      const ul = $('#guideModalSteps');
      ul.replaceChildren(...(isUr ? g.stepsUr : g.stepsEn).map(s => el('li', '', s)));
      set('#guideModalCta', isUr ? '10 دن کے مفت ڈیمو میں آزمائیں →' : 'Try in 10-Day Free Demo →');
      modal.classList.add('open');
    }

    function renderGuides() {
      const isUr = lpLang === 'ur';
      grid.replaceChildren(...guides.map(g => {
        const card = el('article', 'lp-learn-card');
        const banner = el('div', 'lp-learn-banner');
        banner.style.background = g.bg;
        banner.append(el('span', 'lp-learn-tag', isUr ? g.tagUr : g.tagEn), el('span', 'emoji', g.emoji));
        const body = el('div', 'lp-learn-body');
        body.append(el('h3', '', isUr ? g.titleUr : g.titleEn), el('p', '', isUr ? g.descUr : g.descEn));
        const meta = el('div', 'lp-learn-meta');
        const btn = el('button', 'lp-read-btn', isUr ? 'پڑھیں →' : 'Read Guide →');
        btn.type = 'button';
        btn.onclick = () => openGuide(g);
        meta.append(el('span', '', g.time), btn);
        body.append(meta);
        card.append(banner, body);
        return card;
      }));
    }

    function applyLandingLang() {
      const isUr = lpLang === 'ur';
      document.body.classList.toggle('rtl-mode', isUr);
      if (langBtn) langBtn.textContent = isUr ? 'EN / اردو ✓' : 'اردو / EN';
      $$('[data-en]').forEach(node => {
        const txt = isUr ? node.dataset.ur : node.dataset.en;
        if (txt) node.textContent = txt;
      });
      const hTitle = $('#heroTitle');
      if (hTitle) {
        hTitle.innerHTML = isUr
          ? 'آپ کا فارم۔ آپ کا مستقبل۔ <span>جدید AI کے ساتھ۔</span>'
          : 'Your farm. Your future. <span>Powered by smart AI.</span>';
      }
      const hLead = $('#heroLead');
      if (hLead) {
        hLead.textContent = isUr
          ? 'ایک تصویر سے کسی بھی فصل، پتے، سبزی یا پھول کی پہچان کریں، اردو یا انگریزی میں AI چیٹ کریں، لائیو موسم دیکھیں اور آج ہی 10 دن کا مفت ڈیمو بک کریں۔'
          : 'Identify any crop, leaf, vegetable or flower from a single photo, chat in Urdu or English, check live weather alerts, sell directly at the mandi — and book a 10-day free guided demo today.';
      }
      renderGuides();
    }

    if (langBtn) {
      langBtn.onclick = () => {
        lpLang = lpLang === 'en' ? 'ur' : 'en';
        setLang(lpLang);
        applyLandingLang();
      };
    }
    const closeBtn = $('#guideModalClose');
    if (closeBtn) closeBtn.onclick = () => modal.classList.remove('open');
    if (modal) modal.onclick = (e) => { if (e.target === modal) modal.classList.remove('open'); };
    const cta = $('#guideModalCta');
    if (cta) cta.onclick = () => modal.classList.remove('open');

    // 10-Day Free Demo live date preview & submission
    const startInput = $('#demoStartDate');
    const previewEl = $('#demoWindowPreview');
    const todayIso = new Date().toISOString().slice(0, 10);
    if (startInput) {
      startInput.min = todayIso;
      startInput.value = todayIso;
      const updateWindow = () => {
        if (!startInput.value) return;
        const s = new Date(startInput.value + 'T00:00:00');
        const e = new Date(s.getTime() + 10 * 86400000);
        const fmt = (d) => d.toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
        previewEl.textContent = `${fmt(s)}  →  ${fmt(e)}  (10 Full Days Free)`;
      };
      startInput.addEventListener('change', updateWindow);
      updateWindow();
    }

    const demoForm = $('#demoBookingForm');
    const resultBox = $('#demoResultBox');
    const submitBtn = $('#demoSubmitBtn');
    if (demoForm) {
      demoForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        resultBox.className = 'lp-demo-result';
        submitBtn.disabled = true;
        submitBtn.textContent = 'Booking your 10-day demo...';
        try {
          const payload = {
            name: $('#demoName').value.trim(),
            mobile: $('#demoMobile').value.trim(),
            email: $('#demoEmail').value.trim(),
            province: $('#demoProvince').value,
            district: $('#demoDistrict').value.trim(),
            farmSize: $('#demoFarmSize').value.trim(),
            startDate: $('#demoStartDate').value,
            interest: $('#demoInterest').value,
            notes: $('#demoNotes').value.trim()
          };
          const data = await api('/demo/book', 'POST', payload);
          const b = data.booking;
          resultBox.replaceChildren(
            el('strong', '', `🎉 Demo Confirmed! Booking Code: ${b.bookingCode}`),
            document.createElement('br'),
            el('span', '', `${b.name} · 10-Day Trial: ${b.startDate} → ${b.endDate}`),
            document.createElement('br'),
            el('span', '', data.message)
          );
          resultBox.className = 'lp-demo-result show';
          demoForm.reset();
          if (startInput) { startInput.value = todayIso; startInput.dispatchEvent(new Event('change')); }
        } catch (err) {
          resultBox.textContent = '❌ ' + err.message;
          resultBox.className = 'lp-demo-result error show';
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = '🚀 Book My 10-Day Free Demo';
        }
      });
    }

    applyLandingLang();
  },

  '02_login.html'() {
    // Mount floating glass 🌐 English / اردو dropdown on top-right of Login hero banner
    const mount = $('#loginLangMount');
    if (mount && window.KDI18N && !$('.kd-lang-dropdown', mount)) {
      mount.append(window.KDI18N.createDropdown('glass'));
    }
    kdShowModeUI();
    window.addEventListener('kd:langchange', () => {
      if (typeof switchTab === 'function') {
        switchTab($('#register-form')?.classList.contains('active-form') ? 'register' : 'login');
      }
    });
    const bad = (id, err, isBad) => {
      const input = $('#' + id), msg = $('#' + err);
      if (input) input.classList.toggle('input-error', isBad);
      if (msg) msg.style.display = isBad ? 'block' : 'none';
      return isBad;
    };
    const v = (id) => $('#' + id).value.trim();
    onSubmit($('#registerForm'), async () => {
      const e = [
        bad('regName', 'regNameError', !v('regName')),
        bad('regEmail', 'regEmailError', !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('regEmail'))),
        bad('regCnic', 'regCnicError', !/^\d{13}$/.test(v('regCnic'))),
        bad('regMobile', 'regMobileError', !/^\d{11}$/.test(v('regMobile'))),
        bad('regPassword', 'regPassError', $('#regPassword').value.length < 8)
      ];
      if (e.some(Boolean)) return;
      const d = await api('/auth/register', 'POST', {
        name: v('regName'), email: v('regEmail'), cnic: v('regCnic'), mobile: v('regMobile'), password: $('#regPassword').value
      });
      $('#registerForm').reset();
      if (typeof switchTab === 'function') switchTab('login');
      notice($('#loginForm'), d.message);
    });
    onSubmit($('#loginForm'), async () => {
      const d = await api('/auth/login', 'POST', { loginId: v('loginId'), password: $('#loginPassword').value });
      localStorage.setItem('kd_token', d.token);
      localStorage.setItem('kd_user', JSON.stringify(d.user));
      location.href = d.user.role === 'admin' ? 'admin.html' : '03_dashboard.html';
    });
    const fp = $('.forgot-pass');
    if (fp) fp.onclick = (e) => { e.preventDefault(); notice($('#loginForm'), 'Password reset ke liye admin se rabta karein.', false); };
  },

  async '03_dashboard.html'() {
    set('.greeting h1', `Assalam-o-Alaikum, ${user().name || 'Farmer'} 👋`);
    const c = await records('crops');
    const h = $$('.stat-info h3'), p = $$('.stat-info p');
    const next = c.filter(x => new Date(x.harvest) > new Date()).sort((a, b) => a.harvest.localeCompare(b.harvest))[0];
    if (h[0]) { h[0].textContent = c.length; p[0].textContent = 'Saved crop records'; }
    if (h[1]) { h[1].textContent = c.reduce((s, x) => s + (+x.area || 0), 0) + ' ac'; p[1].textContent = `Across ${new Set(c.map(x => x.field)).size} fields`; }
    if (h[2]) { h[2].textContent = next ? next.harvest : '—'; p[2].textContent = next ? next.crop + ' harvest' : 'No upcoming harvest'; }
    try {
      const w = await weather(), s = $$('.weather-detail-item strong');
      set('.weather-temp h2', Math.round(w.now.temperature_2m) + '°C');
      set('.weather-temp p', sky(w.now.weather_code));
      set('.weather-card > p', w.name);
      [w.now.relative_humidity_2m + '%', Math.round(w.now.wind_speed_10m) + ' km/h', w.day.sunrise[0].slice(11), w.day.sunset[0].slice(11)].forEach((t, i) => { if (s[i]) s[i].textContent = t; });
    } catch (e) {
      set('.weather-temp p', 'Weather offline');
    }
  },

  async '04_crops.html'() {
    const form = $('form'), grid = $('.crop-cards-grid'), keys = ['crop', 'field', 'area', 'sowing', 'harvest', 'irrigation'];
    // Expand crop dropdown with common Pakistani crops/vegetables
    const cropSelect = $('select', form);
    if (cropSelect && cropSelect.options.length <= 6) {
      ['Onion (Piyaz)', 'Potato', 'Tomato', 'Sugarcane', 'Mango', 'Vegetables', 'Other'].forEach(name => {
        const opt = el('option', '', name);
        opt.value = name;
        cropSelect.append(opt);
      });
    }
    let editing = null;
    async function load() {
      const c = await records('crops');
      grid.replaceChildren();
      set('.section-header-row p', `${c.length} crops · ${c.reduce((s, x) => s + (+x.area || 0), 0)} acres`);
      if (!c.length) grid.append(el('p', '', 'Abhi koi crop nahi. Neeche form se add karein.'));
      c.forEach(x => {
        const card = el('div', 'crop-card'), d = el('div', 'crop-details'), a = el('div', 'crop-actions');
        const edit = el('a', '', '✎ Edit'), del = el('a', '', '🗑 Delete');
        edit.href = del.href = '#';
        edit.onclick = (e) => { e.preventDefault(); editing = x.id; fields(form).forEach((f, i) => f.value = x[keys[i]] || ''); form.scrollIntoView({ behavior: 'smooth' }); };
        del.onclick = async (e) => { e.preventDefault(); if (confirm('Ye crop delete karein?')) { await api('/records/crops/' + x.id, 'DELETE'); load(); } };
        a.append(edit, del);
        d.append(el('h3', '', x.crop), el('p', 'crop-meta', `${x.area} acres · ${x.field}`), el('div', 'crop-tasks', `Harvest: ${x.harvest} · ${x.irrigation}`), a);
        const colorCls = ['wheat', 'rice', 'cotton'].includes(String(x.crop).toLowerCase()) ? 'crop-img-' + String(x.crop).toLowerCase() : 'crop-img-wheat';
        card.append(el('div', 'crop-image ' + colorCls), d);
        grid.append(card);
      });
    }
    onSubmit(form, async () => {
      const d = values(form, keys);
      await api('/records/crops' + (editing ? '/' + editing : ''), editing ? 'PUT' : 'POST', d);
      editing = null;
      form.reset();
      notice(form, 'Crop record saved.');
      await load();
    });
    await load();
  },

  '05_crop_doctor.html'() {
    const card = $('#doctorResultCard');
    const historyBox = $('#doctorHistory');
    const loading = $('#docLoading');
    const loadingText = $('#docLoadingText');
    const btnEn = $('#docLangEn'), btnUr = $('#docLangUr');
    const searchInput = $('#plantSearchInput');
    let currentLang = getLang();
    let currentAnalysis = null;
    let currentPhoto = null;

    function syncLangUI() {
      const isUr = currentLang === 'ur';
      btnEn?.classList.toggle('active', !isUr);
      btnUr?.classList.toggle('active', isUr);
      set('#docSubtitle', isUr
        ? 'کسی بھی فصل، سبزی، پتے یا پھول کی تصویر اپلوڈ کریں یا نام لکھ کر انٹرنیٹ سے مکمل معلومات حاصل کریں۔'
        : 'Upload ANY crop, vegetable, leaf, or flower photo — or search by name for live internet details in English & اردو.');
      set('#docHeroTitle', isUr
        ? 'کسی بھی فصل، پتے، سبزی یا پھول کی پہچان کریں۔'
        : 'Identify any crop, leaf, vegetable, or flower.');
      set('#docHeroDesc', isUr
        ? 'پودے کا اصل نام، سائنسی نام، دنیا میں پائے جانے کی جگہ، ادویاتی فوائد اور دیکھ بھال کے طریقے حاصل کریں۔'
        : 'Get the real name, scientific name, where it grows in the world, medicinal uses, and farming care steps — in English & Urdu.');
      if (currentAnalysis) renderDoctorResult(card, currentAnalysis, currentLang, currentPhoto);
    }

    if (btnEn) btnEn.onclick = () => { currentLang = 'en'; setLang('en'); window.KDI18N?.apply('en'); syncLangUI(); };
    if (btnUr) btnUr.onclick = () => { currentLang = 'ur'; setLang('ur'); window.KDI18N?.apply('ur'); syncLangUI(); };
    window.addEventListener('kd:langchange', (ev) => { currentLang = ev.detail.lang; syncLangUI(); });

    async function loadHistory() {
      try {
        const list = await records('doctor');
        historyBox.replaceChildren();
        if (!list.length) {
          historyBox.append(el('p', '', currentLang === 'ur' ? 'ابھی کوئی سکین موجود نہیں۔' : 'No scans yet. Upload a photo or search a plant above!'));
          return;
        }
        list.slice(0, 8).forEach(x => {
          const item = el('div', 'history-item');
          if (x.photo) {
            const img = el('img');
            img.src = x.photo;
            item.append(img);
          }
          const hMeta = el('div', 'h-meta');
          const title = x.analysis
            ? (currentLang === 'ur' ? (x.analysis.commonNameUr || x.analysis.commonNameEn) : x.analysis.commonNameEn)
            : (x.query || 'Saved photo');
          const sub = x.analysis?.scientificName ? `${x.analysis.scientificName} · ${when(x.created_at)}` : when(x.created_at);
          hMeta.append(el('h4', '', title || 'Plant Sample'), el('p', '', sub));
          item.append(hMeta);
          item.onclick = () => {
            if (x.analysis) {
              currentAnalysis = x.analysis;
              currentPhoto = x.photo || null;
              renderDoctorResult(card, currentAnalysis, currentLang, currentPhoto);
              card.scrollIntoView({ behavior: 'smooth' });
            } else if (x.photo) {
              card.replaceChildren(el('h3', '', 'Saved Photo'));
              const im = el('img'); im.src = x.photo; im.style.cssText = 'max-width:260px;border-radius:12px;';
              card.append(im, el('p', 'possible-issue', 'Photo saved earlier (no AI key was configured at that time).'));
            }
          };
          historyBox.append(item);
        });
      } catch (e) {
        historyBox.replaceChildren(el('p', '', 'History unavailable right now.'));
      }
    }

    async function analyzeImage(file) {
      loadingText.textContent = currentLang === 'ur'
        ? 'تصویر کا تجزیہ اور انٹرنیٹ سے معلومات تلاش کی جا رہی ہیں...'
        : 'Analyzing image & fetching live internet details...';
      loading.classList.add('show');
      try {
        const dataUrl = await shrink(file, 900, 0.72);
        const resp = await api('/doctor/analyze', 'POST', { image: dataUrl, lang: currentLang });
        if (resp.requiresApiKey) {
          currentAnalysis = null;
          currentPhoto = dataUrl;
          card.replaceChildren(el('h3', '', currentLang === 'ur' ? 'تصویر محفوظ ہو گئی — AI Key درکار ہے' : 'Photo Saved — Free AI Key Needed for Image Scan'));
          card.classList.toggle('doc-rtl', currentLang === 'ur');
          const wrap = el('div', 'plant-hero');
          const img = el('img'); img.src = dataUrl;
          wrap.append(img);
          const info = el('div', 'plant-hero-meta');
          info.append(
            el('p', 'possible-issue', currentLang === 'ur' ? resp.messageUr : resp.messageEn),
            el('p', 'disclaimer', currentLang === 'ur'
              ? 'فوری ٹیسٹ کے لیے اوپر سرچ باکس میں نام لکھیں (مثلاً Onion, Rose, Neem, Aloe Vera) — وہ ابھی براہِ راست انٹرنیٹ سے کھلے گا!'
              : 'Quick tip: Type any name (e.g. Onion, Rose, Neem, Aloe Vera) in the search box above — that works live from Wikipedia & iNaturalist right now without any API key!')
          );
          wrap.append(info);
          card.append(wrap);
          searchInput?.focus();
        } else if (resp.analysis) {
          currentAnalysis = resp.analysis;
          currentPhoto = dataUrl;
          renderDoctorResult(card, currentAnalysis, currentLang, currentPhoto);
          card.scrollIntoView({ behavior: 'smooth' });
        }
        await loadHistory();
      } catch (e) {
        notice(card, e.message, false);
      } finally {
        loading.classList.remove('show');
      }
    }

    async function searchPlantByName() {
      const q = (searchInput?.value || '').trim();
      if (!q) return notice(card, 'Please plant, crop, leaf ya flower ka naam likhein (e.g. Onion, Rose, Neem).', false);
      loadingText.textContent = currentLang === 'ur'
        ? `"${q}" کے بارے میں انٹرنیٹ سے معلومات تلاش کی جا رہی ہیں...`
        : `Searching live internet details for "${q}"...`;
      loading.classList.add('show');
      try {
        const resp = await api('/doctor/lookup?q=' + encodeURIComponent(q) + '&lang=' + currentLang);
        currentAnalysis = resp.analysis;
        currentPhoto = resp.analysis?.thumbnail || null;
        renderDoctorResult(card, currentAnalysis, currentLang, currentPhoto);
        card.scrollIntoView({ behavior: 'smooth' });
        await loadHistory();
      } catch (e) {
        notice(card, e.message, false);
      } finally {
        loading.classList.remove('show');
      }
    }

    const box = $('#dropBox');
    $('#btnUploadPhoto').onclick = () => pick(analyzeImage, false);
    $('#btnCameraPhoto').onclick = () => pick(analyzeImage, true);
    box.onclick = () => pick(analyzeImage, false);
    box.ondragover = (e) => e.preventDefault();
    box.ondrop = (e) => { e.preventDefault(); e.dataTransfer.files[0] && analyzeImage(e.dataTransfer.files[0]); };
    $('#btnPlantSearch').onclick = searchPlantByName;
    searchInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); searchPlantByName(); } });

    syncLangUI();
    loadHistory();
  },

  async '06_weather.html'() {
    const w = await weather(), d = w.day, c = $$('.condition-row strong');
    set('.weather-main-info .tag', w.name.toUpperCase() + ' · LIVE');
    set('.weather-main-info h1', Math.round(w.now.temperature_2m) + '°');
    set('.weather-main-info h3', sky(w.now.weather_code));
    set('.weather-main-info p', `Feels like ${Math.round(w.now.apparent_temperature)}° · Humidity ${w.now.relative_humidity_2m}%`);
    if (c[0]) c[0].textContent = Math.round(w.now.wind_speed_10m) + ' km/h';
    if (c[1]) c[1].textContent = d.precipitation_probability_max[0] + '%';
    if (c[2]) c[2].textContent = Math.round(d.uv_index_max[0]);
    const row = $('.forecast-row');
    const draw = (n) => row.replaceChildren(...d.time.slice(0, n).map((t, i) => {
      const k = el('div', 'forecast-card'), s = sky(d.weather_code[i]);
      k.append(el('h4', '', i ? new Date(t).toLocaleDateString('en', { weekday: 'short' }) : 'Today'), el('h3', '', `${Math.round(d.temperature_2m_max[i])}° / ${Math.round(d.temperature_2m_min[i])}°`), el('span', 'forecast-badge badge-' + (/Rain|Thunder/.test(s) ? 'rain' : s === 'Clear' ? 'sunny' : 'cloudy'), s));
      return k;
    }));
    draw(5);
    $('.btn-advisory').onclick = () => draw(7);
    const rain = d.precipitation_probability_max[0] >= 40;
    $('.advisory-card h3').textContent = rain ? 'Rain expected: spray aur irrigation delay karein' : 'Low rain chance today';
    $('.btn-precautions').onclick = () => alert(rain ? 'Drains clear rakhein, spray na karein, khuli fasal cover karein.' : 'Irrigation aur spray subah ya shaam mein karein.');
  },

  async '07_mandi.html'() {
    const form = $('form'), list = $('.product-list'), q = $$('.search-row input');
    let all = [];
    const draw = () => {
      const [a, b] = q.map(i => i.value.toLowerCase());
      const r = all.filter(x => String(x.crop).toLowerCase().includes(a) && String(x.district).toLowerCase().includes(b));
      list.replaceChildren(...r.map(x => {
        const it = el('div', 'product-item'), l = el('div', 'product-info'), p = el('div', 'product-price');
        l.append(el('h4', '', `${x.crop} · ${x.seller}`), el('p', '', `${x.district} · ${x.quantity} kg · ${x.mobile}`));
        p.append(el('h4', '', `Rs ${x.price}/kg`), el('p', '', when(x.created_at)));
        if (x.isMine) {
          const del = el('button', 'admin-btn-sm admin-btn-danger', 'Delete');
          del.style.marginTop = '4px';
          del.onclick = async () => { if (confirm('Listing delete karein?')) { await api('/records/mandi/' + x.id, 'DELETE'); load(); } };
          p.append(del);
        }
        it.append(l, p);
        return it;
      }));
      if (!r.length) list.append(el('p', '', 'Koi listing nahi mili.'));
    };
    const load = async () => { all = (await api('/listings')).data; draw(); };
    q.forEach(i => i.oninput = draw);
    $('.btn-post').onclick = () => form.scrollIntoView({ behavior: 'smooth' });
    onSubmit(form, async () => {
      await api('/records/mandi', 'POST', values(form, ['crop', 'quantity', 'price']));
      form.reset();
      notice(form, 'Listing publish ho gayi.');
      await load();
    });
    await load();
  },

  async '08_transport.html'() {
    const [t, s] = $$('form'), box = $('.recent-section');
    async function load() {
      const rows = [
        ...(await records('transport')).map(x => ({ ...x, res: 'transport', title: `Transport: ${x.from} → ${x.to} (${x.load} kg)` })),
        ...(await records('storage')).map(x => ({ ...x, res: 'storage', title: `Storage: ${x.commodity}, ${x.capacity}, ${x.duration}` }))
      ].sort((a, b) => b.created_at.localeCompare(a.created_at));
      box.replaceChildren(el('h3', '', 'Recent requests'));
      if (!rows.length) box.append(el('p', '', 'Abhi koi request nahi.'));
      rows.forEach(x => {
        const it = el('div', 'request-item'), i = el('div', 'request-info');
        const status = x.status || 'Pending';
        const badgeCls = status === 'Confirmed' ? 'badge badge-approved' : status === 'Rejected' ? 'badge' : 'badge badge-pending';
        const b = el('button', badgeCls, status + ' ✕');
        if (status === 'Rejected') { b.style.background = '#fee2e2'; b.style.color = '#991b1b'; }
        b.title = 'Cancel request';
        b.onclick = async () => { if (confirm('Request cancel karein?')) { await api(`/records/${x.res}/${x.id}`, 'DELETE'); load(); } };
        i.append(el('h4', '', x.title), el('p', '', when(x.created_at) + (x.adminNote ? ' · Note: ' + x.adminNote : '')));
        it.append(i, b);
        box.append(it);
      });
    }
    const bind = (f, res, keys) => onSubmit(f, async () => { await api('/records/' + res, 'POST', values(f, keys)); f.reset(); notice(f, 'Request submit ho gayi.'); await load(); });
    bind(t, 'transport', ['from', 'to', 'load']);
    bind(s, 'storage', ['commodity', 'duration', 'capacity']);
    await load();
  },

  async '09_report.html'() {
    const form = $('form'), area = $('.upload-area');
    let photo = null;
    area.style.cursor = 'pointer';
    area.onclick = () => pick(async f => { try { photo = await shrink(f); set('.upload-area h4', '✓ ' + f.name); } catch (e) { notice(form, e.message, false); } });
    async function load() {
      const x = (await records('reports'))[0], side = $$('.report-grid .card')[1];
      side.style.display = x ? '' : 'none';
      if (!x) return;
      const st = x.status || 'Pending';
      set('.status-header span', 'CASE ID · CD-' + String(x.id).padStart(4, '0'));
      const b = $('.status-header .badge');
      if (b) {
        b.textContent = st;
        b.style.background = st === 'Resolved' ? '#d1fae5' : st === 'Under Review' ? '#fef3c7' : '#e5e7eb';
        b.style.color = st === 'Resolved' ? '#065f46' : st === 'Under Review' ? '#92400e' : '#374151';
      }
      set('.case-title', x.category + (x.adminNote ? ` — Admin: ${x.adminNote}` : ''));
      set('.case-meta', 'Submitted · ' + when(x.created_at));
      const steps = $$('.timeline-item');
      steps.forEach((s, idx) => {
        s.classList.remove('completed', 'active');
        if (idx === 0) s.classList.add('completed');
        if (idx === 1) s.classList.add(st === 'Resolved' ? 'completed' : st === 'Under Review' ? 'active' : '');
        if (idx === 2 && st === 'Resolved') s.classList.add('completed');
      });
    }
    onSubmit(form, async () => {
      await api('/records/reports', 'POST', { ...values(form, ['category', 'location', 'date', 'description']), photo });
      form.reset();
      photo = null;
      set('.upload-area h4', '+ Add photos or documents');
      notice(form, 'Report submit ho gayi.');
      await load();
    });
    $('.btn-support').onclick = () => alert('Apna Case ID note karein aur local agriculture office se rabta karein.');
    await load();
  },

  async '10_profile.html'() {
    const form = $('form'), [mobile, prov, city, size] = fields(form);
    const me = (await api('/me')).user;
    const p = (await records('profile'))[0] || {};
    // Keep stored role in sync
    localStorage.setItem('kd_user', JSON.stringify({ ...user(), role: me.role, name: me.name, mobile: me.mobile }));
    set('.user-name', me.name + (me.role === 'admin' ? ' (Admin)' : ''));
    mobile.value = me.mobile || '';
    prov.value = p.province || '';
    if (typeof updateCities === 'function') updateCities();
    city.value = p.district || '';
    size.value = p.farmSize || '';
    set('.user-meta', 'Registered ' + (me.role === 'admin' ? 'admin' : 'farmer') + (p.district ? ' · ' + p.district : ''));
    onSubmit(form, async () => {
      const d = values(form, ['mobile', 'province', 'district', 'farmSize']);
      await api('/me', 'PUT', { mobile: d.mobile });
      await api('/records/profile', 'POST', d);
      notice(form, 'Profile update ho gayi.');
    });
    const out = el('button', 'btn-submit', 'Log out');
    out.type = 'button'; out.style.marginTop = '10px'; out.onclick = logout;
    form.after(out);

    // Language tags wiring
    const langTags = $$('.lang-tag');
    const syncLangTags = () => {
      const l = getLang();
      if (langTags[0]) langTags[0].classList.toggle('active', l === 'en');
      if (langTags[1]) langTags[1].classList.toggle('active', l === 'ur');
    };
    if (langTags[0]) langTags[0].onclick = () => { setLang('en'); syncLangTags(); };
    if (langTags[1]) langTags[1].onclick = () => { setLang('ur'); syncLangTags(); };
    syncLangTags();

    // ================= MULTI-TURN AI CHAT + VOICE ASSISTANT (SOLVES "mic error: network") =================
    const voiceCard = $('.voice-card');
    const micBtn = $('.mic-btn');
    const say = $('.voice-card .subtext');

    // Voice language selector (EN-PK / اردو)
    const vLangRow = el('div', 'kd-voice-lang-row');
    const bEn = el('button', getLang() === 'en' ? 'active' : '', 'English (en-PK)');
    const bUr = el('button', getLang() === 'ur' ? 'active' : '', 'اردو (ur-PK)');
    bEn.type = bUr.type = 'button';
    let voiceLang = getLang() === 'ur' ? 'ur-PK' : 'en-PK';
    let speakEnabled = true;
    bEn.onclick = () => { voiceLang = 'en-PK'; setLang('en'); window.KDI18N?.apply('en'); bEn.classList.add('active'); bUr.classList.remove('active'); syncLangTags(); };
    bUr.onclick = () => { voiceLang = 'ur-PK'; setLang('ur'); window.KDI18N?.apply('ur'); bUr.classList.add('active'); bEn.classList.remove('active'); syncLangTags(); };
    window.addEventListener('kd:langchange', (ev) => {
      const isUr = ev.detail.lang === 'ur';
      voiceLang = isUr ? 'ur-PK' : 'en-PK';
      bEn.classList.toggle('active', !isUr);
      bUr.classList.toggle('active', isUr);
      syncLangTags();
    });
    vLangRow.append(bEn, bUr);
    micBtn.before(vLangRow);

    // Chat History UI (just like ChatGPT / Gemini!)
    const chatKey = 'kd_chat_' + (me.id || 'guest');
    let chatHistory = [];
    try { chatHistory = JSON.parse(localStorage.getItem(chatKey) || '[]'); } catch (e) { chatHistory = []; }

    const chatBox = el('div', 'kd-chat-box');
    const toolbar = el('div', 'kd-chat-toolbar');
    const muteBtn = el('button', '', '🔊 Voice Reply: ON');
    muteBtn.type = 'button';
    muteBtn.onclick = () => {
      speakEnabled = !speakEnabled;
      muteBtn.textContent = speakEnabled ? '🔊 Voice Reply: ON' : '🔇 Voice Reply: OFF';
      if (!speakEnabled && 'speechSynthesis' in window) speechSynthesis.cancel();
    };
    const clearBtn = el('button', '', '🗑 Clear Chat');
    clearBtn.type = 'button';
    clearBtn.onclick = () => {
      chatHistory = [];
      localStorage.removeItem(chatKey);
      renderChat();
    };
    toolbar.append(muteBtn, clearBtn);

    function renderChat() {
      chatBox.replaceChildren();
      if (!chatHistory.length) {
        const welcome = el('div', 'kd-chat-msg assistant', voiceLang.startsWith('ur')
          ? 'السلام علیکم! میں کسان دوست AI ہوں۔ کوئی بھی سوال لکھیں یا مائیک پر بولیں — میں آپ کے سوال کے مطابق جواب دوں گا!'
          : 'Assalam-o-Alaikum! I am Kisan Dost AI. Ask me anything about crops, plants, scientific names, medicinal uses, weather, fertilizers, or pests!');
        chatBox.append(welcome);
        return;
      }
      chatHistory.forEach(m => {
        const isRtl = /[\u0600-\u06FF]/.test(m.text || '');
        const bubble = el('div', 'kd-chat-msg ' + m.role + (isRtl ? ' rtl' : ''), m.text);
        if (m.action && m.action.href) {
          const a = el('a', 'kd-chat-action', m.action.label || 'Open →');
          a.href = m.action.href;
          if (m.action.external) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
          bubble.append(document.createElement('br'), a);
        }
        if (m.role === 'assistant' && m.source) {
          bubble.append(el('span', 'kd-chat-meta', m.source));
        }
        chatBox.append(bubble);
      });
      chatBox.scrollTop = chatBox.scrollHeight;
    }

    function pushChat(role, text, extra = {}) {
      chatHistory.push({ role, text, ...extra, ts: Date.now() });
      if (chatHistory.length > 30) chatHistory = chatHistory.slice(-30);
      try { localStorage.setItem(chatKey, JSON.stringify(chatHistory)); } catch (e) {}
      renderChat();
    }

    // Direct text input inside voice card
    const inputRow = el('div', 'kd-voice-input-row');
    const textInput = el('input');
    textInput.type = 'text';
    textInput.placeholder = 'Ask anything (e.g. Multan rain? Wheat tips? Onion scientific name?)';
    const sendBtn = el('button', '', 'Send');
    sendBtn.type = 'button';
    inputRow.append(textInput, sendBtn);
    voiceCard.append(toolbar, chatBox, inputRow);
    renderChat();

    function speakText(text) {
      try {
        if (!speakEnabled || !('speechSynthesis' in window)) return;
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text.slice(0, 320));
        u.lang = /[\u0600-\u06FF]/.test(text) ? 'ur-PK' : voiceLang;
        speechSynthesis.speak(u);
      } catch (e) {}
    }

    async function ask(t) {
      const q = String(t || '').trim();
      if (!q) return;

      // Only hard-redirect if the user explicitly says "open ..."
      if (/^(open|go to|show me)\s+(mandi|market)/i.test(q)) { location.href = '07_mandi.html'; return; }
      if (/^(open|go to|show me)\s+(my\s+)?crops?/i.test(q)) { location.href = '04_crops.html'; return; }
      if (/^(open|go to|show me)\s+(crop\s+)?doctor/i.test(q)) { location.href = '05_crop_doctor.html'; return; }

      const prevHistory = chatHistory.slice(-10).map(m => ({ role: m.role, text: m.text }));
      pushChat('user', q);
      say.textContent = voiceLang.startsWith('ur') ? 'جواب تیار ہو رہا ہے...' : 'Thinking...';
      sendBtn.disabled = true;

      const typingEl = el('div', 'kd-chat-msg assistant', voiceLang.startsWith('ur') ? 'سوچ رہا ہوں...' : 'Thinking...');
      chatBox.append(typingEl);
      chatBox.scrollTop = chatBox.scrollHeight;

      try {
        const ai = await api('/voice/ask', 'POST', {
          question: q,
          lang: voiceLang.startsWith('ur') ? 'ur' : 'en',
          history: prevHistory
        });
        typingEl.remove();
        const reply = ai.answer || 'Maaf kijiye, abhi jawab nahi mil saka. Dobara try karein.';
        pushChat('assistant', reply, { source: ai.source || '', action: ai.action || null });
        say.textContent = 'Ready — speak or type your next question!';
        speakText(reply);
      } catch (err) {
        typingEl.remove();
        pushChat('assistant', 'Server connection error: ' + err.message);
        say.textContent = 'Error — please try again.';
      } finally {
        sendBtn.disabled = false;
      }
    }

    sendBtn.onclick = () => { const val = textInput.value; textInput.value = ''; ask(val); };
    textInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const val = textInput.value; textInput.value = ''; ask(val); } });

    // MediaRecorder fallback (fixes Chrome/Brave/Edge SpeechRecognition "network" error!)
    let mediaRecorder = null;
    let audioChunks = [];
    let isRecordingFallback = false;

    async function startMediaRecorderFallback() {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        say.textContent = 'Mic error: Browser speech server unavailable. Please neeche type box mein sawal likhein.';
        return;
      }
      if (isRecordingFallback && mediaRecorder) {
        mediaRecorder.stop();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        isRecordingFallback = true;
        micBtn.classList.add('listening');
        say.textContent = 'Recording (fallback mode)... Dobara mic dabayein stop karne ke liye.';
        mediaRecorder.ondataavailable = (ev) => { if (ev.data.size > 0) audioChunks.push(ev.data); };
        mediaRecorder.onstop = async () => {
          isRecordingFallback = false;
          micBtn.classList.remove('listening');
          stream.getTracks().forEach(tr => tr.stop());
          const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
          const reader = new FileReader();
          reader.onloadend = async () => {
            say.textContent = 'Converting speech to text...';
            try {
              const resp = await api('/voice/transcribe', 'POST', {
                audio: reader.result,
                lang: voiceLang.startsWith('ur') ? 'ur' : 'en'
              });
              if (resp.transcript) {
                await ask(resp.transcript);
              } else {
                say.textContent = resp.message || 'Browser mic network error: Neeche type box mein apna sawal likhein (ya server .env mein GEMINI_API_KEY add karein).';
              }
            } catch (err) {
              say.textContent = 'Voice transcription failed. Neeche text box mein apna sawal type karein.';
            }
          };
          reader.readAsDataURL(blob);
        };
        mediaRecorder.start();
      } catch (err) {
        isRecordingFallback = false;
        micBtn.classList.remove('listening');
        say.textContent = 'Microphone permission allow karein ya neeche text box mein apna sawal likhein.';
      }
    }

    micBtn.onclick = () => {
      if (isRecordingFallback && mediaRecorder) {
        mediaRecorder.stop();
        return;
      }
      if (!window.isSecureContext) {
        say.textContent = 'Mic sirf HTTPS ya http://localhost par chalta hai. Neeche text box use karein.';
        return;
      }
      const R = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!R) {
        return startMediaRecorderFallback();
      }
      const r = new R();
      r.lang = voiceLang;
      r.interimResults = false;
      r.maxAlternatives = 1;
      micBtn.classList.add('listening');
      say.textContent = voiceLang.startsWith('ur') ? 'سن رہا ہوں... بولیں' : 'Listening... speak now';
      r.onresult = (e) => {
        micBtn.classList.remove('listening');
        ask(e.results[0][0].transcript);
      };
      r.onerror = (e) => {
        micBtn.classList.remove('listening');
        if (e.error === 'network') {
          say.textContent = 'Browser mic network blocked — backup recorder try kar raha hai... (ya neeche type karein)';
          startMediaRecorderFallback();
        } else if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
          say.textContent = 'Mic permission denied. Browser lock icon se Microphone Allow karein.';
        } else if (e.error === 'audio-capture') {
          say.textContent = 'Microphone nahi mila. Mic check karein ya neeche type karein.';
        } else if (e.error === 'no-speech') {
          say.textContent = 'Awaz nahi sunayi di. Dobara try karein ya neeche type karein.';
        } else {
          say.textContent = `Mic issue (${e.error}). Neeche text box mein apna sawal likhein.`;
        }
      };
      r.onend = () => { micBtn.classList.remove('listening'); };
      try {
        r.start();
      } catch (err) {
        micBtn.classList.remove('listening');
        startMediaRecorderFallback();
      }
    };

    $$('.prompt-item').forEach(i => i.onclick = () => ask(i.textContent.replace(/"/g, '')));
  },

  async 'admin.html'() {
    const root = $('#adminRoot');
    try {
      const ov = await api('/admin/overview');
      const stats = ov.stats;
      const ai = ov.ai;

      const tabsWrap = el('div', 'admin-tabs');
      const contentCard = el('div', 'admin-panel-card');

      // Summary stats cards
      const statsGrid = el('div', 'admin-stats-grid');
      [
        ['Registered Users', stats.users],
        ['10-Day Demos', stats.demos || 0],
        ['Crops Saved', stats.crops],
        ['Doctor Scans', stats.doctor],
        ['Mandi Listings', stats.mandi],
        ['Transport Req.', stats.transport],
        ['Storage Req.', stats.storage],
        ['Reports', stats.reports],
        ['Gemini AI', ai.geminiConfigured ? 'ON ✓' : 'Wikipedia Mode']
      ].forEach(([lbl, val]) => {
        const s = el('div', 'admin-stat');
        s.append(el('h4', '', lbl), el('h2', '', String(val)));
        statsGrid.append(s);
      });

      const tabDefs = [
        { id: 'demos', label: '🎁 Demo Bookings' },
        { id: 'users', label: '👥 Users' },
        { id: 'reports', label: '📝 Reports' },
        { id: 'transport', label: '🚚 Transport' },
        { id: 'storage', label: '🏢 Storage' },
        { id: 'mandi', label: '🏪 Mandi' },
        { id: 'doctor', label: '🔬 Doctor Scans' }
      ];

      async function showTab(id) {
        $$('.admin-tab', tabsWrap).forEach(b => b.classList.toggle('active', b.dataset.id === id));
        contentCard.replaceChildren(el('p', '', 'Loading...'));
        const table = el('table', 'admin-table');
        const thead = el('thead'), tbody = el('tbody');
        const hr = el('tr');
        const addHeaders = (cols) => cols.forEach(c => hr.append(el('th', '', c)));

        if (id === 'demos') {
          const rows = (await api('/admin/demos')).data;
          addHeaders(['Code', 'Customer', 'Location', 'Interest', '10-Day Window', 'Status', 'Action']);
          rows.forEach(d => {
            const tr = el('tr');
            const sel = el('select', 'admin-select');
            ['Pending', 'Approved', 'Active', 'Expired', 'Cancelled'].forEach(st => {
              const o = el('option', '', st); o.value = st; if ((d.status || 'Pending') === st) o.selected = true; sel.append(o);
            });
            const save = el('button', 'admin-btn-sm admin-btn-ok', 'Save');
            save.style.marginLeft = '6px';
            save.onclick = async () => {
              const note = prompt('Optional admin note:', d.admin_note || '');
              await api(`/admin/demos/${d.id}/status`, 'PATCH', { status: sel.value, adminNote: note ?? d.admin_note ?? '' });
              showTab('demos');
            };
            const del = el('button', 'admin-btn-sm admin-btn-danger', '✕');
            del.style.marginLeft = '6px';
            del.title = 'Delete booking';
            del.onclick = async () => { if (confirm(`Booking ${d.booking_code} delete karein?`)) { await api(`/admin/demos/${d.id}`, 'DELETE'); showTab('demos'); } };
            const aTd = el('td'); aTd.append(sel, save, del);
            const pillCls = d.status === 'Active' || d.status === 'Approved' ? 'ok' : d.status === 'Cancelled' || d.status === 'Expired' ? 'bad' : 'warn';
            const sTd = el('td'); sTd.append(el('span', 'status-pill ' + pillCls, d.status || 'Pending'));
            const sd = String(d.start_date || '').slice(0, 10);
            const ed = String(d.end_date || '').slice(0, 10);
            tr.append(
              el('td', '', d.booking_code || ''),
              el('td', '', `${d.name}\n${d.mobile}\n${d.email}`),
              el('td', '', `${d.district}, ${d.province} (${d.farm_size})`),
              el('td', '', d.interest || ''),
              el('td', '', `${sd} → ${ed}`),
              sTd,
              aTd
            );
            tbody.append(tr);
          });
        } else if (id === 'users') {
          const rows = (await api('/admin/users')).data;
          addHeaders(['ID', 'Name', 'Email', 'Mobile', 'CNIC', 'Role', 'Action']);
          rows.forEach(u => {
            const tr = el('tr');
            const badge = el('span', 'status-pill ' + (u.role === 'admin' ? 'ok' : 'warn'), u.role);
            const btn = el('button', 'admin-btn-sm admin-btn-ok', u.role === 'admin' ? 'Make Farmer' : 'Make Admin');
            btn.onclick = async () => {
              const nextRole = u.role === 'admin' ? 'farmer' : 'admin';
              if (!confirm(`${u.name} ka role "${nextRole}" karein?`)) return;
              try { await api(`/admin/users/${u.id}/role`, 'PATCH', { role: nextRole }); showTab('users'); }
              catch (e) { alert(e.message); }
            };
            tr.append(el('td', '', String(u.id)), el('td', '', u.name), el('td', '', u.email), el('td', '', u.mobile), el('td', '', u.cnic));
            const rTd = el('td'); rTd.append(badge);
            const aTd = el('td'); aTd.append(btn);
            tr.append(rTd, aTd);
            tbody.append(tr);
          });
        } else if (id === 'reports') {
          const rows = (await api('/admin/records/reports')).data;
          addHeaders(['Case', 'Farmer', 'Category', 'Location', 'Status', 'Update']);
          rows.forEach(r => {
            const tr = el('tr');
            const sel = el('select', 'admin-select');
            ['Pending', 'Under Review', 'Resolved'].forEach(st => {
              const o = el('option', '', st); o.value = st; if ((r.status || 'Pending') === st) o.selected = true; sel.append(o);
            });
            const save = el('button', 'admin-btn-sm admin-btn-ok', 'Save');
            save.style.marginLeft = '6px';
            save.onclick = async () => {
              const note = prompt('Optional admin note for farmer:', r.adminNote || '');
              await api(`/admin/records/reports/${r.id}/status`, 'PATCH', { status: sel.value, adminNote: note ?? r.adminNote ?? '' });
              showTab('reports');
            };
            const uTd = el('td'); uTd.append(sel, save);
            tr.append(
              el('td', '', 'CD-' + String(r.id).padStart(4, '0')),
              el('td', '', `${r.user_name} (${r.user_mobile})`),
              el('td', '', r.category || ''),
              el('td', '', r.location || ''),
              el('td', '', r.status || 'Pending'),
              uTd
            );
            tbody.append(tr);
          });
        } else if (id === 'transport' || id === 'storage') {
          const rows = (await api('/admin/records/' + id)).data;
          addHeaders(['ID', 'Farmer', 'Details', 'Status', 'Action']);
          rows.forEach(r => {
            const tr = el('tr');
            const info = id === 'transport' ? `${r.from} → ${r.to} (${r.load} kg)` : `${r.commodity} · ${r.capacity} · ${r.duration}`;
            const sel = el('select', 'admin-select');
            ['Pending', 'Confirmed', 'Rejected'].forEach(st => {
              const o = el('option', '', st); o.value = st; if ((r.status || 'Pending') === st) o.selected = true; sel.append(o);
            });
            const save = el('button', 'admin-btn-sm admin-btn-ok', 'Update');
            save.style.marginLeft = '6px';
            save.onclick = async () => {
              await api(`/admin/records/${id}/${r.id}/status`, 'PATCH', { status: sel.value });
              showTab(id);
            };
            const aTd = el('td'); aTd.append(sel, save);
            tr.append(el('td', '', String(r.id)), el('td', '', `${r.user_name} (${r.user_mobile})`), el('td', '', info), el('td', '', r.status || 'Pending'), aTd);
            tbody.append(tr);
          });
        } else if (id === 'mandi') {
          const rows = (await api('/admin/records/mandi')).data;
          addHeaders(['ID', 'Seller', 'Crop', 'Qty (kg)', 'Price/kg', 'Action']);
          rows.forEach(r => {
            const tr = el('tr');
            const del = el('button', 'admin-btn-sm admin-btn-danger', 'Delete');
            del.onclick = async () => { if (confirm('Listing delete karein?')) { await api(`/admin/records/mandi/${r.id}`, 'DELETE'); showTab('mandi'); } };
            const aTd = el('td'); aTd.append(del);
            tr.append(el('td', '', String(r.id)), el('td', '', `${r.user_name} (${r.user_mobile})`), el('td', '', r.crop || ''), el('td', '', String(r.quantity || '')), el('td', '', 'Rs ' + (r.price || '')), aTd);
            tbody.append(tr);
          });
        } else if (id === 'doctor') {
          const rows = (await api('/admin/records/doctor')).data;
          addHeaders(['ID', 'Farmer', 'Identified Plant', 'Scientific Name', 'Date']);
          rows.forEach(r => {
            const tr = el('tr');
            tr.append(
              el('td', '', String(r.id)),
              el('td', '', r.user_name || ''),
              el('td', '', r.analysis?.commonNameEn || r.query || 'Photo saved'),
              el('td', '', r.analysis?.scientificName || '—'),
              el('td', '', when(r.created_at))
            );
            tbody.append(tr);
          });
        }

        if (!tbody.children.length) {
          const tr = el('tr'), td = el('td', '', 'No records found.'); td.colSpan = hr.children.length || 1;
          tr.append(td); tbody.append(tr);
        }
        thead.append(hr);
        table.append(thead, tbody);
        contentCard.replaceChildren(table);
      }

      tabDefs.forEach(t => {
        const b = el('button', 'admin-tab', t.label);
        b.dataset.id = t.id;
        b.type = 'button';
        b.onclick = () => showTab(t.id);
        tabsWrap.append(b);
      });

      root.replaceChildren(statsGrid, tabsWrap, contentCard);
      await showTab('demos');
    } catch (e) {
      const box = el('div', 'admin-guard');
      box.append(
        el('h2', '', 'Admin Access Required'),
        el('p', '', e.message || 'Please log in with an Admin account to view this panel.'),
        (() => {
          const a = el('a', 'kd-lang-btn', '← Go to Dashboard');
          a.href = '03_dashboard.html'; a.style.textDecoration = 'none';
          return a;
        })()
      );
      root.replaceChildren(box);
    }
  }
};

document.addEventListener('DOMContentLoaded', () => {
  if (!['01_splash.html', '02_login.html', 'index.html', ''].includes(page)) {
    if (!token()) return logout();
    const initials = (user().name || 'KD').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
    set('.profile-icon', initials);
    injectNavigation();
  }
  const bell = $('.icon-btn');
  if (bell) bell.onclick = () => location.href = '06_weather.html';
  const explore = $('.btn-secondary');
  if (page !== '02_login.html' && page !== '01_splash.html' && explore) explore.onclick = () => location.href = '02_login.html';
  // Wire global header .lang-switch badges to toggle language
  $$('.lang-switch').forEach(sw => {
    sw.onclick = () => {
      setLang(getLang() === 'en' ? 'ur' : 'en');
      sw.textContent = getLang() === 'ur' ? 'اردو ✓ / EN' : 'EN ✓ / اردو';
    };
  });
  Promise.resolve(pages[page]?.()).catch(e => notice($('main') || document.body, e.message, false));
});
