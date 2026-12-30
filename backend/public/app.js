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

// Standalone Android APK mode (runs directly inside phone without requiring a hosted backend URL)
const KD_STANDALONE = true;

function kdStoreRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) { return fallback; }
}
function kdStoreWrite(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}
function kdSeedStandalone() {
  if (localStorage.getItem('kd_local_seeded_v1')) return;
  const demoUser = {
    id: 1, name: 'Demo Farmer', email: 'demo@kisandost.pk',
    cnic: '3520212345671', mobile: '03001234567', role: 'farmer', pass: '12345678'
  };
  const adminUser = {
    id: 2, name: 'Kisan Dost Admin', email: 'admin@kisandost.pk',
    cnic: '3520200000001', mobile: '03000000001', role: 'admin', pass: 'admin1234'
  };
  kdStoreWrite('kd_local_users', [demoUser, adminUser]);
  const nextMonth = new Date(Date.now() + 30 * 86400e3).toISOString().slice(0, 10);
  const twoMonthsAgo = new Date(Date.now() - 60 * 86400e3).toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  kdStoreWrite('kd_local_records', [
    { id: 1, user_id: 1, resource: 'profile', payload: { mobile: '03001234567', province: 'Punjab', district: 'Lahore', farmSize: '12 acres' }, created_at: nowIso },
    { id: 2, user_id: 1, resource: 'crops', payload: { crop: 'Wheat', field: 'North Plot', area: '5', sowing: twoMonthsAgo, harvest: nextMonth, irrigation: 'Canal' }, created_at: nowIso },
    { id: 3, user_id: 1, resource: 'crops', payload: { crop: 'Rice', field: 'East Plot', area: '4', sowing: twoMonthsAgo, harvest: nextMonth, irrigation: 'Tubewell' }, created_at: nowIso },
    { id: 4, user_id: 1, resource: 'mandi', payload: { crop: 'Wheat', quantity: '200', price: '115' }, created_at: nowIso },
    { id: 5, user_id: 1, resource: 'mandi', payload: { crop: 'Basmati Rice', quantity: '150', price: '285' }, created_at: nowIso }
  ]);
  localStorage.setItem('kd_local_next_id', '10');
  localStorage.setItem('kd_local_seeded_v1', '1');
}
function kdNextId() {
  const n = Number(localStorage.getItem('kd_local_next_id') || '10') + 1;
  localStorage.setItem('kd_local_next_id', String(n));
  return n;
}
function kdCurrentLocalUser() {
  const users = kdStoreRead('kd_local_users', []);
  const u = user();
  return users.find(x => x.id === u.id) || users[0] || null;
}
function kdPublicUser(u) {
  return { id: u.id, name: u.name, email: u.email, cnic: u.cnic, mobile: u.mobile, role: u.role || 'farmer' };
}

async function kdWikiSummary(lang, query) {
  const host = lang === 'ur' ? 'ur.wikipedia.org' : 'en.wikipedia.org';
  try {
    const sRes = await fetch(`https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=1&format=json&origin=*`);
    const sData = await sRes.json();
    const title = sData?.query?.search?.[0]?.title;
    if (!title) return null;
    const sumRes = await fetch(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title)}`);
    if (!sumRes.ok) return null;
    return await sumRes.json();
  } catch (e) { return null; }
}

async function kdStandaloneDoctorLookup(q) {
  const [enSum, urSum] = await Promise.all([kdWikiSummary('en', q), kdWikiSummary('ur', q)]);
  if (!enSum && !urSum) {
    throw new Error('Plant/crop nahi mila. Sahi naam likhein (e.g. Wheat, Onion, Neem, Rose, Mango).');
  }
  const nameEn = enSum?.title || q;
  const nameUr = urSum?.title || nameEn;
  const thumb = enSum?.thumbnail?.source || urSum?.thumbnail?.source || null;
  const descEn = enSum?.description || 'Plant / Crop information';
  const analysis = {
    source: 'Wikipedia Live',
    commonNameEn: nameEn,
    commonNameUr: nameUr,
    scientificName: enSum?.description || '',
    categoryEn: 'Live Botanical Lookup',
    categoryUr: 'ویکیپیڈیا لائیو معلومات',
    summaryEn: enSum?.extract || descEn,
    summaryUr: urSum?.extract || enSum?.extract || '',
    pakistanDistributionEn: 'Commonly researched by Pakistani farmers. Check local agriculture extension guidance for district-specific sowing times.',
    pakistanDistributionUr: 'پاکستانی کاشتکاروں کے لیے مفید پودا/فصل۔ اپنے ضلع کے مطابق بوائی کے وقت کے لیے محکمہ زراعت سے رہنمائی لیں۔',
    careStepsEn: [
      'Ensure well-drained soil and proper sunlight for healthy growth.',
      'Monitor leaves weekly for yellowing, spots, or pest damage.',
      'Avoid over-irrigation to prevent root rot and fungal disease.'
    ],
    careStepsUr: [
      'صحت مند نشوونما کے لیے مناسب نکاس آب اور دھوپ یقینی بنائیں۔',
      'ہر ہفتے پتوں پر پیلاہٹ، دھبوں یا کیڑوں کی جانچ کریں۔',
      'جڑ گلنے اور پھپھوندی سے بچنے کے لیے ضرورت سے زیادہ پانی نہ دیں۔'
    ],
    thumbnail: thumb,
    wikipediaEnUrl: enSum?.content_urls?.desktop?.page || '',
    wikipediaUrUrl: urSum?.content_urls?.desktop?.page || ''
  };
  return analysis;
}

async function kdStandaloneVoiceAsk(question, lang) {
  const q = String(question || '').toLowerCase();
  const isUr = lang === 'ur' || /[\u0600-\u06FF]/.test(question || '');
  if (/weather|mausam|barish|rain|temp|موسم|بارش/.test(q)) {
    try {
      const cityMatch = question.match(/(?:in|at|of|ka|ki|ke)?\s*(lahore|karachi|islamabad|multan|faisalabad|peshawar|quetta|rawalpindi|gujranwala|sialkot|sargodha|bahawalpur|hyderabad|sukkur|sahiwal|okara)/i);
      const city = cityMatch ? cityMatch[1] : (kdStoreRead('kd_local_records', []).find(r => r.resource === 'profile')?.payload?.district || 'Lahore');
      const g = await (await fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&countryCode=PK&name=' + encodeURIComponent(city))).json();
      if (g.results?.[0]) {
        const { latitude, longitude, name } = g.results[0];
        const w = await (await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=auto`)).json();
        const c = w.current;
        return {
          answer: isUr
            ? `${name} کا موجودہ موسم: درجہ حرارت ${Math.round(c.temperature_2m)}°C، نمی ${c.relative_humidity_2m}%، ہوا ${Math.round(c.wind_speed_10m)} km/h (${sky(c.weather_code)})۔`
            : `Live weather in ${name}: ${Math.round(c.temperature_2m)}°C, Humidity ${c.relative_humidity_2m}%, Wind ${Math.round(c.wind_speed_10m)} km/h (${sky(c.weather_code)}).`,
          source: 'Open-Meteo Live'
        };
      }
    } catch (e) {}
  }
  const guides = [
    { re: /wheat|gandum|گندم/, en: 'Wheat (Gandum): Best sowing is Nov 1–25 in Punjab. Apply DAP at sowing, first irrigation at 20–25 days (crown root stage), and split Urea across 1st and 2nd irrigation.', ur: 'گندم: پنجاب میں کاشت کا بہترین وقت 1 تا 25 نومبر ہے۔ بوائی پر ڈی اے پی، پہلا پانی 20 تا 25 دن بعد اور یوریا پہلے و دوسرے پانی پر تقسیم کر کے ڈالیں۔' },
    { re: /rice|chawal|paddy|چاول|دھان/, en: 'Rice (Chawal): Transplant nursery in June–July. Maintain 2–3 inches standing water during vegetative growth and drain 10–15 days before harvest.', ur: 'چاول/دھان: پنیری جون جولائی میں منتقل کریں۔ بڑھوتری کے دوران 2 تا 3 انچ پانی کھڑا رکھیں اور کٹائی سے 10 تا 15 دن پہلے پانی بند کریں۔' },
    { re: /cotton|kapas|کپاس/, en: 'Cotton (Kapas): Sow in April–May. Watch for whitefly, pink bollworm, and leaf curl virus; avoid over-using nitrogen.', ur: 'کپاس: اپریل مئی میں کاشت کریں۔ سفید مکھی، گلابی سنڈی اور پتا مروڑ وائرس پر نظر رکھیں اور نائٹروجن حد سے زیادہ استعمال نہ کریں۔' },
    { re: /onion|piyaz|پیاز/, en: 'Onion (Piyaz): Prefers loose, well-drained loamy soil. Irrigate lightly every 7–10 days and stop watering 2 weeks before harvest for better shelf life.', ur: 'پیاز: بھربھری اور اچھے نکاس والی زمین بہترین ہے۔ ہر 7 تا 10 دن بعد ہلکا پانی لگائیں اور برداشت سے 2 ہفتے پہلے پانی روک دیں۔' },
    { re: /fertilizer|urea|dap|khad|کھاد|یوریا/, en: 'Balanced Fertilizer Tip: Always apply phosphorus (DAP) and potash at sowing. Split nitrogen (Urea) into 2–3 doses based on crop stage and soil test.', ur: 'کھاد کا مشورہ: ڈی اے پی اور پوٹاش بوائی کے وقت ڈالیں۔ یوریا فصل کے مرحلے کے مطابق 2 تا 3 اقساط میں دیں۔' },
    { re: /pest|keera|spray|insect|کیڑا|سپرے/, en: 'Pest Control Tip: Inspect the underside of leaves in early morning. Identify the exact pest before spraying and follow label dosage with protective gear.', ur: 'کیڑوں سے بچاؤ: صبح سویرے پتوں کے نیچے معائنہ کریں۔ سپرے سے پہلے کیڑے کی درست پہچان کریں اور حفاظتی تدابیر اختیار کریں۔' }
  ];
  for (const g of guides) {
    if (g.re.test(q)) return { answer: isUr ? g.ur : g.en, source: 'Kisan Dost Offline Guide' };
  }
  const wiki = await kdWikiSummary(isUr ? 'ur' : 'en', question);
  if (wiki?.extract) return { answer: wiki.extract.slice(0, 480), source: 'Wikipedia Live' };
  return {
    answer: isUr
      ? 'میں گندم، چاول، کپاس، پیاز، کھاد، پانی، کیڑوں اور لائیو موسم (مثلاً "Lahore ka mausam") میں مدد کر سکتا ہوں۔ آپ کسی بھی فصل یا پودے کا نام لکھ کر پوچھ سکتے ہیں!'
      : 'I can help with Wheat, Rice, Cotton, Onion, fertilizers, irrigation, pest control, and live weather (e.g. "weather in Lahore"). Ask me about any crop or plant!',
    source: 'Kisan Dost Standalone'
  };
}

async function kdStandaloneApi(url, method = 'GET', body) {
  kdSeedStandalone();
  const [rawPath, rawQuery = ''] = url.split('?');
  const qs = new URLSearchParams(rawQuery);
  const users = kdStoreRead('kd_local_users', []);
  const recs = kdStoreRead('kd_local_records', []);
  const me = kdCurrentLocalUser();

  // Auth
  if (rawPath === '/auth/register' && method === 'POST') {
    const email = String(body?.email || '').trim().toLowerCase();
    const cnic = String(body?.cnic || '').replace(/\D/g, '');
    const mobile = String(body?.mobile || '').replace(/\D/g, '');
    if (users.some(u => u.email === email || u.cnic === cnic || u.mobile === mobile)) {
      throw new Error('Is email, CNIC ya mobile se account pehle se mojood hai.');
    }
    const newUser = {
      id: kdNextId(), name: String(body.name || '').trim(), email, cnic, mobile,
      role: 'farmer', pass: String(body.password || '')
    };
    users.push(newUser);
    kdStoreWrite('kd_local_users', users);
    return { success: true, message: 'Account ban gaya! Ab login karein.' };
  }
  if (rawPath === '/auth/login' && method === 'POST') {
    const id = String(body?.loginId || '').trim().toLowerCase();
    const pw = String(body?.password || '');
    const match = users.find(u => u.email === id || u.cnic === id || u.mobile === id);
    if (!match || match.pass !== pw) {
      throw new Error('Ghalat login ID ya password. Demo: demo@kisandost.pk / 12345678');
    }
    return { success: true, token: 'kd-local-' + match.id, user: kdPublicUser(match) };
  }
  if (rawPath === '/me') {
    if (!me) throw new Error('Please log in first.');
    if (method === 'PUT') {
      me.mobile = String(body?.mobile || me.mobile).trim();
      kdStoreWrite('kd_local_users', users);
    }
    return { success: true, user: kdPublicUser(me) };
  }

  // Listings
  if (rawPath === '/listings' && method === 'GET') {
    const rows = recs.filter(r => r.resource === 'mandi').sort((a, b) => b.created_at.localeCompare(a.created_at));
    return {
      success: true,
      data: rows.map(r => {
        const owner = users.find(u => u.id === r.user_id) || {};
        const prof = recs.find(p => p.user_id === r.user_id && p.resource === 'profile')?.payload || {};
        return {
          id: r.id, ...r.payload, created_at: r.created_at,
          seller: owner.name || 'Farmer',
          district: prof.district || 'Punjab',
          mobile: owner.mobile || '',
          isMine: me ? r.user_id === me.id : false
        };
      })
    };
  }

  // Crop Doctor
  if (rawPath === '/doctor/lookup' && method === 'GET') {
    const q = (qs.get('q') || '').trim();
    if (!q) throw new Error('Please plant ya crop ka naam likhein.');
    const analysis = await kdStandaloneDoctorLookup(q);
    recs.push({ id: kdNextId(), user_id: me?.id || 1, resource: 'doctor', payload: { query: q, analysis, photo: analysis.thumbnail }, created_at: new Date().toISOString() });
    kdStoreWrite('kd_local_records', recs);
    return { success: true, analysis };
  }
  if (rawPath === '/doctor/analyze' && method === 'POST') {
    recs.push({ id: kdNextId(), user_id: me?.id || 1, resource: 'doctor', payload: { query: 'Saved photo', photo: body?.image || null }, created_at: new Date().toISOString() });
    kdStoreWrite('kd_local_records', recs);
    return {
      success: true,
      requiresApiKey: true,
      messageEn: 'Photo saved on your phone! Automatic AI image identification needs a live backend server with GEMINI_API_KEY. Meanwhile, type any plant name (e.g. Wheat, Onion, Neem, Rose) above for live Wikipedia details!',
      messageUr: 'تصویر آپ کے فون پر محفوظ ہو گئی ہے! تصویر سے خودکار AI پہچان کے لیے لائیو سرور اور GEMINI_API_KEY درکار ہے۔ فی الحال اوپر سرچ باکس میں نام لکھیں (مثلاً Wheat, Onion, Neem, Rose) اور لائیو معلومات حاصل کریں!'
    };
  }

  // Voice / Chat
  if (rawPath === '/voice/ask' && method === 'POST') {
    return { success: true, ...(await kdStandaloneVoiceAsk(body?.question, body?.lang)) };
  }
  if (rawPath === '/voice/transcribe' && method === 'POST') {
    throw new Error('Offline APK mode: Please use the mic button (device speech) or type your question in the chat box.');
  }

  // Records CRUD: /records/:res or /records/:res/:id
  const recMatch = rawPath.match(/^\/records\/([a-z]+)(?:\/(\d+))?$/);
  if (recMatch) {
    const [, resource, idStr] = recMatch;
    const id = idStr ? Number(idStr) : null;
    if (method === 'GET') {
      const mine = recs
        .filter(r => r.resource === resource && (!me || r.user_id === me.id))
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map(r => ({ id: r.id, ...r.payload, created_at: r.created_at }));
      return { success: true, data: mine };
    }
    if (method === 'POST') {
      const item = { id: kdNextId(), user_id: me?.id || 1, resource, payload: body || {}, created_at: new Date().toISOString() };
      recs.push(item);
      kdStoreWrite('kd_local_records', recs);
      return { success: true, id: item.id, message: 'Saved.' };
    }
    if (method === 'PUT' && id) {
      const idx = recs.findIndex(r => r.id === id && r.resource === resource);
      if (idx === -1) throw new Error('Record not found.');
      recs[idx].payload = { ...recs[idx].payload, ...(body || {}) };
      kdStoreWrite('kd_local_records', recs);
      return { success: true, message: 'Updated.' };
    }
    if (method === 'DELETE' && id) {
      const filtered = recs.filter(r => !(r.id === id && r.resource === resource));
      kdStoreWrite('kd_local_records', filtered);
      return { success: true, message: 'Deleted.' };
    }
  }

  // Admin Panel
  if (rawPath === '/admin/overview' && method === 'GET') {
    if (me?.role !== 'admin') throw new Error('Admin access required. Demo Admin: admin@kisandost.pk / admin1234');
    const counts = { users: users.length, crops: 0, mandi: 0, transport: 0, storage: 0, reports: 0, doctor: 0 };
    recs.forEach(r => { if (counts[r.resource] !== undefined) counts[r.resource]++; });
    return { success: true, stats: counts, counts, ai: { geminiConfigured: false } };
  }
  if (rawPath === '/admin/users' && method === 'GET') {
    return { success: true, data: users.map(u => ({ ...kdPublicUser(u), created_at: new Date().toISOString() })) };
  }
  const roleMatch = rawPath.match(/^\/admin\/users\/(\d+)\/role$/);
  if (roleMatch && method === 'PATCH') {
    const u = users.find(x => x.id === Number(roleMatch[1]));
    if (u) { u.role = body?.role || u.role; kdStoreWrite('kd_local_users', users); }
    return { success: true, message: 'Role updated.' };
  }
  const admStatusMatch = rawPath.match(/^\/admin\/records\/([a-z]+)\/(\d+)\/status$/);
  if (admStatusMatch && method === 'PATCH') {
    const r = recs.find(x => x.resource === admStatusMatch[1] && x.id === Number(admStatusMatch[2]));
    if (r) {
      r.payload.status = body?.status || r.payload.status;
      if (body?.adminNote !== undefined) r.payload.adminNote = body.adminNote;
      kdStoreWrite('kd_local_records', recs);
    }
    return { success: true, message: 'Status updated.' };
  }
  const admRecMatch = rawPath.match(/^\/admin\/records\/([a-z]+)(?:\/(\d+))?$/);
  if (admRecMatch) {
    const [, resource, idStr] = admRecMatch;
    if (method === 'GET') {
      const rows = recs.filter(r => r.resource === resource).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return {
        success: true,
        data: rows.map(r => {
          const owner = users.find(u => u.id === r.user_id) || {};
          return { id: r.id, user_name: owner.name || 'Farmer', user_email: owner.email || '', user_mobile: owner.mobile || '', ...r.payload, created_at: r.created_at };
        })
      };
    }
    if (method === 'DELETE' && idStr) {
      kdStoreWrite('kd_local_records', recs.filter(r => !(r.resource === resource && r.id === Number(idStr))));
      return { success: true, message: 'Deleted.' };
    }
  }

  throw new Error('Offline APK: Unsupported action (' + rawPath + ')');
}

async function api(url, method = 'GET', body) {
  if (KD_STANDALONE) return kdStandaloneApi(url, method, body);
  const opts = {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + (token() || '')
    }
  };
  if (body !== undefined) opts.body = JSON.stringify(body);
  const r = await fetch('/api' + url, opts);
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

// Inject Admin link + Mobile Bottom Nav on authenticated pages
function injectNavigation() {
  if (['01_splash.html', '02_login.html'].includes(page)) return;
  const u = user();
  const isAdmin = u.role === 'admin';

  // Add Admin Panel link to sidebar if user is admin and link not already present
  const nav = $('.nav-menu');
  if (nav && isAdmin && !$('a[href="admin.html"]', nav)) {
    const a = el('a', 'nav-item' + (page === 'admin.html' ? ' active' : ''));
    a.href = 'admin.html';
    a.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4z"/></svg> Admin Panel';
    nav.append(a);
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
  '02_login.html'() {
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
    if (fp) fp.onclick = (e) => { e.preventDefault(); notice($('#loginForm'), 'Demo Farmer: demo@kisandost.pk / 12345678 | Admin: admin@kisandost.pk / admin1234', true); };
    if (KD_STANDALONE) {
      kdSeedStandalone();
      notice($('#loginForm'), 'Phone App Ready! Demo login: demo@kisandost.pk / 12345678 (ya Register se apna account banayein).', true);
    }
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

    if (btnEn) btnEn.onclick = () => { currentLang = 'en'; setLang('en'); syncLangUI(); };
    if (btnUr) btnUr.onclick = () => { currentLang = 'ur'; setLang('ur'); syncLangUI(); };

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
    bEn.onclick = () => { voiceLang = 'en-PK'; setLang('en'); bEn.classList.add('active'); bUr.classList.remove('active'); syncLangTags(); };
    bUr.onclick = () => { voiceLang = 'ur-PK'; setLang('ur'); bUr.classList.add('active'); bEn.classList.remove('active'); syncLangTags(); };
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

        if (id === 'users') {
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
      await showTab('users');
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
  if (page !== '02_login.html' && explore) explore.onclick = () => location.href = '02_login.html';
  // Wire global header .lang-switch badges to toggle language
  $$('.lang-switch').forEach(sw => {
    sw.onclick = () => {
      setLang(getLang() === 'en' ? 'ur' : 'en');
      sw.textContent = getLang() === 'ur' ? 'اردو ✓ / EN' : 'EN ✓ / اردو';
    };
  });
  Promise.resolve(pages[page]?.()).catch(e => notice($('main') || document.body, e.message, false));
});
