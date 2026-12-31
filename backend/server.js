require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');

const app = express();
const PORT = Number(process.env.PORT) || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'dev_only_change_this_secret';
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const GEMINI_MODEL = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim();
const PLANTNET_API_KEY = (process.env.PLANTNET_API_KEY || '').trim();

if (!process.env.JWT_SECRET && process.env.NODE_ENV === 'production') {
  console.warn('WARNING: JWT_SECRET is not set in production environment!');
}

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));

// Build MySQL connection pool (supports DATABASE_URL / DB_URL for cloud hosts & SSL)
function createPool() {
  const dbUrl = process.env.DATABASE_URL || process.env.DB_URL;
  const useSsl = String(process.env.DB_SSL || '').toLowerCase() === 'true';
  if (dbUrl) {
    const opts = { uri: dbUrl, waitForConnections: true, connectionLimit: 10 };
    if (useSsl) opts.ssl = { rejectUnauthorized: false };
    return mysql.createPool(opts);
  }
  const opts = {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'kisan_dost',
    waitForConnections: true,
    connectionLimit: 10
  };
  if (useSsl) opts.ssl = { rejectUnauthorized: false };
  return mysql.createPool(opts);
}

const pool = createPool();
const allowedResources = ['crops', 'mandi', 'transport', 'storage', 'reports', 'profile', 'doctor'];
const parseJson = (v) => (typeof v === 'string' ? JSON.parse(v) : (v || {}));

// Initialize schema safely on startup (works for fresh cloud databases)
async function initDb() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(120) NOT NULL,
        email VARCHAR(190) NOT NULL UNIQUE,
        cnic VARCHAR(13) NOT NULL UNIQUE,
        mobile VARCHAR(20) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        role VARCHAR(20) NOT NULL DEFAULT 'farmer',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    // Upgrade existing DB if role column is missing
    const [cols] = await pool.query(`SHOW COLUMNS FROM users LIKE 'role'`);
    if (!cols.length) {
      await pool.query(`ALTER TABLE users ADD COLUMN role VARCHAR(20) NOT NULL DEFAULT 'farmer'`);
    }
    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_records (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        resource VARCHAR(40) NOT NULL,
        payload JSON NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_user_resource (user_id, resource),
        INDEX idx_resource (resource),
        CONSTRAINT fk_records_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS demo_bookings (
        id INT AUTO_INCREMENT PRIMARY KEY,
        booking_code VARCHAR(32) NOT NULL UNIQUE,
        name VARCHAR(120) NOT NULL,
        mobile VARCHAR(25) NOT NULL,
        email VARCHAR(190) NOT NULL,
        province VARCHAR(60) NOT NULL,
        district VARCHAR(80) NOT NULL,
        farm_size VARCHAR(60) NOT NULL,
        interest VARCHAR(120) NOT NULL,
        start_date DATE NOT NULL,
        end_date DATE NOT NULL,
        notes TEXT,
        status VARCHAR(24) NOT NULL DEFAULT 'Pending',
        admin_note TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_demo_status (status),
        INDEX idx_demo_created (created_at)
      )
    `);

    // Seed optional admin account from environment variables
    const adminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminPassword = (process.env.ADMIN_PASSWORD || '').trim();
    if (adminEmail && adminPassword && adminPassword.length >= 8) {
      const [existing] = await pool.execute('SELECT id, role FROM users WHERE email=? LIMIT 1', [adminEmail]);
      if (!existing.length) {
        const hash = await bcrypt.hash(adminPassword, 12);
        const adminName = (process.env.ADMIN_NAME || 'Kisan Dost Admin').trim();
        const adminCnic = (process.env.ADMIN_CNIC || '3520200000001').replace(/\D/g, '').slice(0, 13).padEnd(13, '0');
        const adminMobile = (process.env.ADMIN_MOBILE || '03000000001').replace(/\D/g, '').slice(0, 11).padEnd(11, '0');
        await pool.execute(
          'INSERT INTO users (name, email, cnic, mobile, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
          [adminName, adminEmail, adminCnic, adminMobile, hash, 'admin']
        );
        console.log(`Seeded admin account: ${adminEmail}`);
      } else if (existing[0].role !== 'admin') {
        await pool.execute('UPDATE users SET role=? WHERE id=?', ['admin', existing[0].id]);
      }
    }
    console.log('MySQL schema ready.');
  } catch (err) {
    console.warn('Database initialization skipped/failed:', err.message);
  }
}

// Auth middlewares
function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const tok = h.replace(/^Bearer\s+/i, '').trim();
  if (!tok) return res.status(401).json({ success: false, message: 'Please log in first.' });
  try {
    req.user = jwt.verify(tok, JWT_SECRET);
    next();
  } catch (e) {
    res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
  }
}

async function adminOnly(req, res, next) {
  try {
    const [rows] = await pool.execute('SELECT role FROM users WHERE id=? LIMIT 1', [req.user.id]);
    if (!rows.length || rows[0].role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Admin access required.' });
    }
    req.user.role = 'admin';
    next();
  } catch (e) {
    res.status(500).json({ success: false, message: 'Could not verify admin role.' });
  }
}

// Safe JSON extractor from LLM output
function extractJson(text) {
  if (!text) return null;
  const cleaned = String(text).replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
  try { return JSON.parse(cleaned); } catch (e) {
    const m = cleaned.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch (_) { return null; } }
    return null;
  }
}

function parseDataUrl(dataUrl) {
  const m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/s);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

// Dynamic Gemini model discovery (never breaks when Google renames/deprecates models)
let cachedGeminiModels = null;
let cachedGeminiModelsAt = 0;

async function getAvailableGeminiModels() {
  if (cachedGeminiModels && Date.now() - cachedGeminiModelsAt < 30 * 60 * 1000) {
    return cachedGeminiModels;
  }
  const defaults = [GEMINI_MODEL, 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-flash-latest', 'gemini-2.0-flash'].filter((v, i, a) => v && a.indexOf(v) === i);
  if (!GEMINI_API_KEY) return defaults;
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(GEMINI_API_KEY)}`);
    if (!r.ok) {
      const txt = await r.text();
      console.error('Gemini ListModels error:', r.status, txt.slice(0, 200));
      return defaults;
    }
    const data = await r.json();
    const usable = (data.models || [])
      .filter(m => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map(m => String(m.name || '').replace(/^models\//, ''))
      .filter(n => /gemini/i.test(n) && !/embedding|imagen|tts|veo|aqa|bisect|robotics|computer-use|audio/i.test(n));

    if (!usable.length) return defaults;
    const preferred = [
      GEMINI_MODEL,
      'gemini-2.5-flash',
      'gemini-2.5-flash-lite',
      'gemini-flash-latest',
      'gemini-2.0-flash',
      'gemini-2.0-flash-lite',
      'gemini-2.5-pro'
    ];
    const ordered = [];
    for (const p of preferred) {
      if (p && usable.includes(p) && !ordered.includes(p)) ordered.push(p);
    }
    for (const m of usable) {
      if (!ordered.includes(m)) ordered.push(m);
    }
    cachedGeminiModels = ordered.slice(0, 6);
    cachedGeminiModelsAt = Date.now();
    console.log('Discovered Gemini models:', cachedGeminiModels.join(', '));
    return cachedGeminiModels;
  } catch (e) {
    console.error('Gemini ListModels fetch failed:', e.message);
    return defaults;
  }
}

// Gemini REST helper (auto-discovers working models for the user's API key)
async function callGemini(parts, jsonMode = true) {
  if (!GEMINI_API_KEY) return null;
  const models = await getAvailableGeminiModels();
  let lastErr = null;
  let firstErr = null;
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
    const body = {
      contents: [{ role: 'user', parts }],
      generationConfig: jsonMode ? { responseMimeType: 'application/json', temperature: 0.2 } : { temperature: 0.3 }
    };
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!r.ok) {
      const errText = (await r.text()).slice(0, 300);
      console.error(`Gemini (${model}) HTTP ${r.status}:`, errText);
      const err = new Error(`Gemini (${model}) HTTP ${r.status}: ${errText}`);
      if (!firstErr) firstErr = err;
      lastErr = err;
      // Only silently try next model on 404 (missing model) or 429 (model quota exceeded) or 503 (busy)
      if (r.status === 404 || r.status === 429 || r.status === 503) continue;
      // If 400 was caused by responseMimeType JSON mode, retry once without jsonMode on same model
      if (r.status === 400 && jsonMode && /response.*mime/i.test(errText)) {
        const r2 = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ role: 'user', parts }], generationConfig: { temperature: 0.2 } })
        });
        if (r2.ok) {
          const data2 = await r2.json();
          const text2 = data2.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
          return { model, text: text2 };
        }
      }
      throw err;
    }
    const data = await r.json();
    const text = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
    return { model, text };
  }
  throw firstErr || lastErr || new Error('Gemini API call failed.');
}

// Live Internet Lookup: iNaturalist + Wikipedia EN + Wikipedia UR (NO API KEY NEEDED)
async function fetchJsonSafe(url, opts = {}, timeoutMs = 8000) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, {
      ...opts,
      signal: ac.signal,
      headers: { 'User-Agent': 'KisanDostApp/1.1 (https://github.com/kisan-dost; educational-project)', ...(opts.headers || {}) }
    });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchWikiSummary(title, lang = 'en') {
  if (!title) return null;
  const host = lang === 'ur' ? 'ur.wikipedia.org' : 'en.wikipedia.org';
  const sum = await fetchJsonSafe(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, '_'))}`);
  if (sum && sum.extract && sum.type !== 'disambiguation') return sum;
  // Fallback search
  const s = await fetchJsonSafe(`https://${host}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(title)}&srlimit=3&format=json`);
  const first = s?.query?.search?.[0]?.title;
  if (!first) return null;
  return await fetchJsonSafe(`https://${host}/api/rest_v1/page/summary/${encodeURIComponent(first.replace(/\s+/g, '_'))}`);
}

async function fetchWikiFullExtract(title, lang = 'en') {
  if (!title) return '';
  const host = lang === 'ur' ? 'ur.wikipedia.org' : 'en.wikipedia.org';
  const data = await fetchJsonSafe(
    `https://${host}/w/api.php?action=query&prop=extracts&explaintext=1&exsectionformat=plain&titles=${encodeURIComponent(title)}&format=json`
  );
  const pages = data?.query?.pages || {};
  const page = Object.values(pages)[0];
  return page?.extract || '';
}

async function fetchWikiLangLink(enTitle, targetLang = 'ur') {
  if (!enTitle) return null;
  const data = await fetchJsonSafe(
    `https://en.wikipedia.org/w/api.php?action=query&prop=langlinks&lllang=${targetLang}&titles=${encodeURIComponent(enTitle)}&format=json`
  );
  const pages = data?.query?.pages || {};
  const page = Object.values(pages)[0];
  return page?.langlinks?.[0]?.['*'] || null;
}

function extractSection(text, patterns) {
  if (!text) return '';
  const lines = text.split('\n');
  const results = [];
  let capturing = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const isHeading = /^[A-Z][A-Za-z\s,&\-/]{1,45}$/.test(trimmed) && !trimmed.endsWith('.');
    if (isHeading) {
      capturing = patterns.some(re => re.test(trimmed));
      continue;
    }
    if (capturing) {
      results.push(trimmed);
      if (results.join(' ').length > 600) break;
    }
  }
  return results.join(' ').slice(0, 650);
}

async function fetchWikidataTaxonName(enTitle) {
  if (!enTitle) return null;
  const pp = await fetchJsonSafe(
    `https://en.wikipedia.org/w/api.php?action=query&prop=pageprops|revisions&ppprop=wikibase_item&rvprop=content&rvslots=main&rvsection=0&titles=${encodeURIComponent(enTitle)}&format=json`
  );
  const page = Object.values(pp?.query?.pages || {})[0];
  const rev = page?.revisions?.[0]?.slots?.main?.['*'] || '';
  const fromTaxobox = rev.match(/\|\s*(?:taxon|binomial)\s*=\s*([^\n|}]+)/i)?.[1]?.replace(/['\[\]]/g, '').trim();
  const qid = page?.pageprops?.wikibase_item;
  let fromWikidata = null;
  if (qid) {
    const wd = await fetchJsonSafe(`https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(qid)}.json`);
    fromWikidata = wd?.entities?.[qid]?.claims?.P225?.[0]?.mainsnak?.datavalue?.value || null;
  }
  const familyFromTaxobox = rev.match(/\|\s*(?:familia|family)\s*=\s*([^\n|}]+)/i)?.[1]?.replace(/['\[\]]/g, '').trim() || '';
  return { scientificName: fromWikidata || fromTaxobox || null, family: familyFromTaxobox };
}

function extractScientificFromText(text) {
  if (!text) return '';
  // Require a proper 2-word Latin binomial (e.g. "Allium cepa"), never a single family word
  const parenAny = text.match(/\(([A-Z][a-z]{2,}\s+[a-z]{3,}(?:\s+(?:var|subsp|ssp)\.\s+[a-z]+)?)\)/);
  return parenAny ? parenAny[1] : '';
}

function extractFamilyFromText(text) {
  if (!text) return '';
  const m = text.match(/\b([A-Z][a-z]+(?:aceae|oideae))\b/);
  return m ? m[1] : '';
}

async function lookupPlantOnline(query) {
  const cleanQ = String(query || '').trim();
  if (!cleanQ) return null;
  const qLower = cleanQ.toLowerCase();

  // 1) Try iNaturalist + English Wikipedia summary in parallel
  const [inat, enSumDirect] = await Promise.all([
    fetchJsonSafe(`https://api.inaturalist.org/v1/taxa?q=${encodeURIComponent(cleanQ)}&per_page=10&locale=en`),
    fetchWikiSummary(cleanQ, 'en')
  ]);

  const plantResults = (inat?.results || []).filter(t => ['Plantae', 'Fungi'].includes(t.iconic_taxon_name));
  const plantTaxon =
    plantResults.find(t => t.rank === 'species' && (t.preferred_common_name || '').toLowerCase() === qLower) ||
    plantResults.find(t => (t.preferred_common_name || '').toLowerCase() === qLower) ||
    plantResults.find(t => t.rank === 'species') ||
    plantResults[0] ||
    (inat?.results || []).find(t => t.rank === 'species') ||
    (inat?.results || [])[0];

  const wikiTitle = enSumDirect?.title
    ? enSumDirect.title
    : (plantTaxon?.wikipedia_url ? decodeURIComponent(plantTaxon.wikipedia_url.split('/wiki/').pop() || '') : cleanQ);

  const enSum = (wikiTitle && wikiTitle !== enSumDirect?.title)
    ? (await fetchWikiSummary(wikiTitle, 'en')) || enSumDirect
    : enSumDirect;

  if (!enSum && !plantTaxon) return null;

  const finalTitle = enSum?.title || wikiTitle;
  const [fullText, urTitle, taxonInfo] = await Promise.all([
    fetchWikiFullExtract(finalTitle, 'en'),
    fetchWikiLangLink(finalTitle, 'ur'),
    fetchWikidataTaxonName(finalTitle)
  ]);
  const urSum = urTitle ? await fetchWikiSummary(urTitle, 'ur') : await fetchWikiSummary(cleanQ, 'ur');

  const binomialFromWiki = extractScientificFromText(enSum?.extract || '') || extractScientificFromText(fullText.slice(0, 1200));
  const scientificName = taxonInfo?.scientificName || binomialFromWiki || plantTaxon?.name || finalTitle || cleanQ;
  const family = taxonInfo?.family || extractFamilyFromText(enSum?.extract || '') || extractFamilyFromText(fullText.slice(0, 1500)) || '';
  const distText = extractSection(fullText, [/distribution/i, /habitat/i, /origin/i, /native/i, /ecology/i, /cultivation/i, /history/i, /geography/i]);
  const medText = extractSection(fullText, [/medicin/i, /pharma/i, /health/i, /traditional/i, /nutrition/i, /therapeutic/i, /uses/i, /ayurved/i, /unani/i]);

  return {
    source: 'Live Internet (Wikipedia + Wikidata + iNaturalist)',
    isPlantOrFarming: true,
    commonNameEn: enSum?.title || (plantTaxon?.preferred_common_name
      ? plantTaxon.preferred_common_name.replace(/\b\w/g, c => c.toUpperCase())
      : cleanQ),
    commonNameUr: urSum?.title || cleanQ,
    scientificName,
    family,
    categoryEn: enSum?.description || (plantTaxon?.iconic_taxon_name === 'Plantae' ? 'Plant / Flora' : 'Botanical Entry'),
    categoryUr: urSum?.description || 'پودا / نباتات',
    summaryEn: enSum?.extract || 'No detailed English summary found.',
    summaryUr: urSum?.extract || 'اردو ویکیپیڈیا پر اس پودے کی مکمل تفصیل دستیاب نہیں۔ نیچے انگریزی معلومات دیکھیں یا Gemini API key سیٹ کریں تاکہ خودکار اردو ترجمہ مل سکے۔',
    worldDistributionEn: distText || 'See Wikipedia reference below for full global distribution and native habitat details.',
    worldDistributionUr: urSum?.extract
      ? urSum.extract
      : 'عالمی پھیلاؤ کی مکمل اردو تفصیل کے لیے Gemini API key شامل کریں یا نیچے ویکیپیڈیا لنک کھولیں۔',
    pakistanDistributionEn: 'Check local climate and agricultural advisory for cultivation suitability in Pakistan.',
    pakistanDistributionUr: 'پاکستان میں کاشت کے لیے مقامی موسم اور محکمہ زراعت کے مشورے چیک کریں۔',
    medicinalUsesEn: medText || 'No specific medicinal section found in Wikipedia summary. Consult a qualified botanist, doctor, or agricultural expert before medicinal use.',
    medicinalUsesUr: 'ادویاتی استعمال سے پہلے مستند ڈاکٹر یا زرعی ماہر سے مشورہ ضرور کریں۔ مکمل اردو ترجمے کے لیے Gemini API key فعال کریں۔',
    medicinesMadeFromItEn: [],
    medicinesMadeFromItUr: [],
    healthStatusEn: 'General plant reference (upload a clear photo with Gemini Vision enabled for live leaf/disease diagnosis).',
    healthStatusUr: 'عام پودے کی معلومات (پتے کی بیماری کی پہچان کے لیے Gemini Vision فعال کریں)۔',
    possibleIssuesEn: [],
    possibleIssuesUr: [],
    careStepsEn: [
      'Inspect both sides of leaves for spots, pests, or discoloration.',
      'Water according to soil moisture and local weather forecast.',
      'Consult a local agriculture extension officer before applying pesticides or medicines.'
    ],
    careStepsUr: [
      'پتے کے دونوں طرف دھبے، کیڑے یا رنگت کی تبدیلی چیک کریں۔',
      'مٹی کی نمی اور مقامی موسم کے مطابق پانی دیں۔',
      'کسی بھی سپرے یا دوا سے پہلے مقامی زرعی ماہر سے مشورہ کریں۔'
    ],
    confidence: plantTaxon ? 'Verified (iNaturalist + Wikipedia)' : 'Wikipedia Match',
    thumbnail: plantTaxon?.default_photo?.medium_url || enSum?.thumbnail?.source || urSum?.thumbnail?.source || null,
    wikipediaEnUrl: enSum?.content_urls?.desktop?.page || null,
    wikipediaUrUrl: urSum?.content_urls?.desktop?.page || null
  };
}

// Pl@ntNet fallback identification (when PLANTNET_API_KEY is set and Gemini is not)
async function identifyWithPlantNet(dataUrl) {
  if (!PLANTNET_API_KEY) return null;
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) return null;
  const buf = Buffer.from(parsed.base64, 'base64');
  const form = new FormData();
  const ext = parsed.mimeType.includes('png') ? 'png' : 'jpg';
  form.append('images', new Blob([buf], { type: parsed.mimeType }), `plant.${ext}`);
  form.append('organs', 'auto');
  const url = `https://my-api.plantnet.org/v2/identify/all?api-key=${encodeURIComponent(PLANTNET_API_KEY)}&lang=en`;
  const r = await fetch(url, { method: 'POST', body: form });
  if (!r.ok) return null;
  const data = await r.json();
  const best = data.results?.[0];
  if (!best) return null;
  return {
    scientificName: best.species?.scientificNameWithoutAuthor || best.species?.scientificName,
    commonName: best.species?.commonNames?.[0] || best.species?.scientificNameWithoutAuthor,
    family: best.species?.family?.scientificNameWithoutAuthor || '',
    score: Math.round((best.score || 0) * 100) + '%'
  };
}

async function analyzePlantWithGemini({ imageDataUrl, queryText }) {
  const parts = [];
  const prompt = `You are an expert agronomist, botanist, and pharmacognosy assistant inside the "Kisan Dost" farming app for Pakistan.
Analyze the provided ${imageDataUrl ? 'photo (any crop, vegetable, fruit, leaf, flower, herb, weed, seed, soil, or farm plant)' : `plant/crop query: "${queryText}"`}.
Provide accurate, real-world scientific & farming information in BOTH English and clear Urdu (اردو script).
Return STRICT JSON ONLY with these exact keys:
{
  "isPlantOrFarming": true,
  "commonNameEn": "Exact common name (e.g. Onion, Rose, Neem, Wheat)",
  "commonNameUr": "Urdu name (e.g. پیاز)",
  "scientificName": "Latin binomial name (e.g. Allium cepa)",
  "family": "Botanical family (e.g. Amaryllidaceae)",
  "categoryEn": "Vegetable / Flower / Medicinal Herb / Crop / Tree / Fruit / Leaf",
  "categoryUr": "Urdu category",
  "summaryEn": "Clear 2-3 sentence overview of what this plant/item is.",
  "summaryUr": "اردو میں 2 سے 3 جملوں میں تعارف۔",
  "worldDistributionEn": "Countries and continents where it is mostly grown or found in the world.",
  "worldDistributionUr": "دنیا میں زیادہ تر کن ممالک اور علاقوں میں پایا یا کاشت کیا جاتا ہے۔",
  "pakistanDistributionEn": "Regions/provinces in Pakistan where it grows well or is farmed.",
  "pakistanDistributionUr": "پاکستان کے کن علاقوں اور موسم میں کاشت ہوتا ہے۔",
  "medicinalUsesEn": "Traditional and modern medicinal/health uses and active compounds (include brief safety note).",
  "medicinalUsesUr": "روایتی اور جدید ادویاتی فوائد اور احتیاطی ہدایت۔",
  "medicinesMadeFromItEn": ["Medicine/extract/formulation 1", "Medicine/extract 2"],
  "medicinesMadeFromItUr": ["دوا یا مرکب 1", "دوا یا مرکب 2"],
  "healthStatusEn": "Healthy or observed symptom/disease on the leaf/plant in the photo (or General Care if query only).",
  "healthStatusUr": "تصویر میں پودے/پتے کی صحت کی صورتحال یا بیماری۔",
  "possibleIssuesEn": ["Issue 1 if visible or common pest/disease", "Issue 2"],
  "possibleIssuesUr": ["ممکنہ بیماری یا مسئلہ 1", "مسئلہ 2"],
  "careStepsEn": ["Practical farming/care step 1", "Step 2", "Step 3"],
  "careStepsUr": ["عملی دیکھ بھال کا طریقہ 1", "طریقہ 2", "طریقہ 3"],
  "confidence": "High / Medium / Low",
  "warningEn": "If not a plant/farming image or low confidence, explain honestly here. Always include a short reminder to verify before medical or chemical use.",
  "warningUr": "اگر پودے کی تصویر واضح نہ ہو تو صاف بتائیں اور ادویات یا سپرے سے پہلے ماہر سے تصدیق کی ہدایت دیں۔"
}`;
  parts.push({ text: prompt });
  if (imageDataUrl) {
    const parsed = parseDataUrl(imageDataUrl);
    if (!parsed) throw new Error('Invalid image format.');
    parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
  }
  const resp = await callGemini(parts, true);
  const parsedJson = extractJson(resp?.text);
  if (!parsedJson) throw new Error('AI response could not be parsed.');

  // Enrich with real Wikipedia reference URLs & thumbnail
  const wikiLookup = parsedJson.scientificName || parsedJson.commonNameEn;
  const [enSum, urTitle] = await Promise.all([
    fetchWikiSummary(wikiLookup, 'en'),
    fetchWikiLangLink(wikiLookup, 'ur')
  ]);
  const urSum = urTitle ? await fetchWikiSummary(urTitle, 'ur') : null;

  return {
    source: `Gemini AI (${resp.model}) + Wikipedia`,
    ...parsedJson,
    thumbnail: enSum?.thumbnail?.source || null,
    wikipediaEnUrl: enSum?.content_urls?.desktop?.page || null,
    wikipediaUrUrl: urSum?.content_urls?.desktop?.page || null
  };
}

// Safely save record to DB (never crashes Crop Doctor if DB is offline)
async function safeSaveRecord(userId, resource, payload) {
  try {
    const [r] = await pool.execute(
      'INSERT INTO app_records (user_id, resource, payload) VALUES (?, ?, ?)',
      [userId, resource, JSON.stringify(payload)]
    );
    return { saved: true, id: r.insertId };
  } catch (e) {
    return { saved: false, id: null };
  }
}

// ================= HEALTH & STATUS =================
app.get('/api/health', async (req, res) => {
  const aiStatus = {
    geminiConfigured: Boolean(GEMINI_API_KEY),
    plantNetConfigured: Boolean(PLANTNET_API_KEY),
    wikiLiveLookup: true
  };
  try {
    await pool.query('SELECT 1');
    res.json({ success: true, message: 'Kisan Dost API and MySQL connected.', ai: aiStatus });
  } catch (e) {
    res.status(200).json({
      success: false,
      databaseConnected: false,
      message: 'API running, but database connection failed.',
      detail: e.message,
      ai: aiStatus
    });
  }
});

// ================= AUTH =================
app.post('/api/auth/register', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const cnic = String(req.body.cnic || '').replace(/\D/g, '');
    const mobile = String(req.body.mobile || '').replace(/\D/g, '');
    const password = String(req.body.password || '');

    if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{13}$/.test(cnic) || !/^\d{11}$/.test(mobile) || password.length < 8) {
      return res.status(400).json({ success: false, message: 'Valid name, email, 13-digit CNIC, 11-digit mobile aur min 8-char password zaroori hai.' });
    }
    const hash = await bcrypt.hash(password, 12);
    const [r] = await pool.execute(
      'INSERT INTO users (name, email, cnic, mobile, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
      [name, email, cnic, mobile, hash, 'farmer']
    );
    res.status(201).json({ success: true, message: 'Account created! Ab aap log in kar sakte hain.', userId: r.insertId });
  } catch (e) {
    res.status(e.code === 'ER_DUP_ENTRY' ? 409 : 500).json({
      success: false,
      message: e.code === 'ER_DUP_ENTRY' ? 'Email, CNIC ya mobile pehle se registered hai.' : 'Registration failed.',
      detail: e.code === 'ER_DUP_ENTRY' ? undefined : e.message
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const loginId = String(req.body.loginId || '').trim();
    const password = String(req.body.password || '');
    const [rows] = await pool.execute(
      'SELECT * FROM users WHERE email=? OR mobile=? LIMIT 1',
      [loginId.toLowerCase(), loginId]
    );
    if (!rows.length || !(await bcrypt.compare(password, rows[0].password_hash))) {
      return res.status(401).json({ success: false, message: 'Invalid login details.' });
    }
    const u = rows[0];
    const role = u.role || 'farmer';
    const token = jwt.sign({ id: u.id, name: u.name, email: u.email, role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: { id: u.id, name: u.name, email: u.email, mobile: u.mobile, role }
    });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Login failed.', detail: e.message });
  }
});

app.get('/api/me', auth, async (req, res) => {
  try {
    const [r] = await pool.execute('SELECT id, name, email, mobile, role, created_at FROM users WHERE id=?', [req.user.id]);
    if (!r.length) return res.status(401).json({ success: false, message: 'Please log in again.' });
    res.json({ success: true, user: r[0] });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Could not load profile.' });
  }
});

app.put('/api/me', auth, async (req, res) => {
  try {
    const mobile = String(req.body.mobile || '').replace(/\D/g, '');
    if (!/^\d{11}$/.test(mobile)) return res.status(400).json({ success: false, message: 'Mobile number 11 digits ka hona chahiye.' });
    await pool.execute('UPDATE users SET mobile=? WHERE id=?', [mobile, req.user.id]);
    res.json({ success: true, message: 'Mobile updated.' });
  } catch (e) {
    res.status(e.code === 'ER_DUP_ENTRY' ? 409 : 500).json({
      success: false,
      message: e.code === 'ER_DUP_ENTRY' ? 'Ye mobile pehle se registered hai.' : 'Update failed.'
    });
  }
});

// ================= CROP DOCTOR (ANY PLANT / LEAF / FLOWER + EN & UR) =================
app.post('/api/doctor/analyze', auth, async (req, res) => {
  try {
    const image = req.body.image || '';
    const query = String(req.body.query || '').trim();
    if (!image && !query) {
      return res.status(400).json({ success: false, message: 'Please upload a photo or type a plant/crop name.' });
    }

    let analysis = null;
    let requiresApiKey = false;

    if (image) {
      if (GEMINI_API_KEY) {
        analysis = await analyzePlantWithGemini({ imageDataUrl: image, queryText: query });
      } else if (PLANTNET_API_KEY) {
        const pn = await identifyWithPlantNet(image);
        if (pn?.scientificName) {
          const online = await lookupPlantOnline(pn.scientificName);
          analysis = {
            ...(online || {}),
            source: 'Pl@ntNet + Wikipedia & iNaturalist',
            scientificName: pn.scientificName,
            commonNameEn: online?.commonNameEn || pn.commonName,
            family: pn.family || online?.family || '',
            confidence: pn.score
          };
        }
      } else {
        requiresApiKey = true;
      }
    } else if (query) {
      if (GEMINI_API_KEY) {
        analysis = await analyzePlantWithGemini({ queryText: query });
      } else {
        analysis = await lookupPlantOnline(query);
      }
    }

    if (requiresApiKey) {
      // Save uploaded photo so history still works
      const saveInfo = await safeSaveRecord(req.user.id, 'doctor', {
        photo: image,
        query,
        analysis: null,
        status: 'pending_api_key'
      });
      return res.json({
        success: true,
        requiresApiKey: true,
        saved: saveInfo.saved,
        id: saveInfo.id,
        messageEn: 'Photo saved! For automatic AI recognition of ANY plant, leaf, flower, vegetable or crop disease from an image, add a free GEMINI_API_KEY to the server environment (.env). Right now, you can also type the plant name below for instant live Wikipedia & iNaturalist lookup!',
        messageUr: 'تصویر محفوظ ہو گئی ہے! کسی بھی پودے، پتے، پھول، سبزی یا بیماری کی تصویر سے خودکار AI پہچان کے لیے سرور .env میں مفت GEMINI_API_KEY شامل کریں۔ ابھی آپ نیچے نام لکھ کر براہِ راست انٹرنیٹ (Wikipedia & iNaturalist) سے مکمل معلومات حاصل کر سکتے ہیں!'
      });
    }

    if (!analysis) {
      return res.status(404).json({
        success: false,
        message: 'Is naam ya tasveer ki maloomat nahi mili. Dobara try karein ya sahi English/scientific naam likhein.'
      });
    }

    const saveInfo = await safeSaveRecord(req.user.id, 'doctor', {
      photo: image || analysis.thumbnail || '',
      query: query || analysis.commonNameEn || '',
      analysis
    });

    res.json({ success: true, saved: saveInfo.saved, id: saveInfo.id, analysis });
  } catch (e) {
    console.error('Doctor analyze error:', e.message);
    res.status(500).json({ success: false, message: 'Analysis failed: ' + e.message });
  }
});

app.get('/api/doctor/lookup', auth, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) return res.status(400).json({ success: false, message: 'Please enter a plant, crop, leaf, or flower name.' });
    const analysis = GEMINI_API_KEY ? await analyzePlantWithGemini({ queryText: q }) : await lookupPlantOnline(q);
    if (!analysis) return res.status(404).json({ success: false, message: `No internet record found for "${q}".` });
    const saveInfo = await safeSaveRecord(req.user.id, 'doctor', {
      photo: analysis.thumbnail || '',
      query: q,
      analysis
    });
    res.json({ success: true, saved: saveInfo.saved, id: saveInfo.id, analysis });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Lookup failed: ' + e.message });
  }
});

// ================= SMART FARMING KNOWLEDGE & LIVE WEATHER (NO-KEY CHAT FALLBACK) =================
const PK_CITIES = ['lahore', 'karachi', 'islamabad', 'rawalpindi', 'faisalabad', 'multan', 'peshawar', 'quetta', 'gujranwala', 'sialkot', 'hyderabad', 'sukkur', 'sargodha', 'bahawalpur', 'sheikhupura', 'mardan', 'abbottabad', 'swat', 'mingora', 'larkana', 'kohat', 'dera ismail khan', 'gilgit', 'skardu', 'muzaffarabad', 'mirpur', 'sahiwal', 'okara', 'kasur', 'jhang', 'rahim yar khan', 'gujrat', 'sibi', 'turbat', 'gwadar'];

const FARMING_KB = [
  {
    keys: /(?:\b(?:wheat|gandum)\b|گندم)/i,
    en: 'Wheat (Gandum) in Pakistan is a Rabi crop sown from late October to November (ideal temperature 15–22°C) and harvested in April–May. Use 40–50 kg certified seed/acre, apply DAP + half Urea at sowing, give first irrigation (Kor) 20–25 days after sowing (crown root stage), and watch for yellow/leaf rust in humid spring weather.',
    ur: 'گندم (Wheat) پاکستان میں ربیع کی فصل ہے جو اکتوبر کے آخر سے نومبر تک کاشت کی جاتی ہے اور اپریل۔مئی میں کٹائی ہوتی ہے۔ فی ایکڑ 40 سے 50 کلو تصدیق شدہ بیج استعمال کریں، بوائی پر ڈی اے پی اور آدھی یوریا ڈالیں، پہلا پانی 20 سے 25 دن بعد دیں اور نمی والے موسم میں زرد/بھوری کنگی (Rust) پر نظر رکھیں۔'
  },
  {
    keys: /(?:\b(?:rice|chawal|paddy|basmati)\b|چاول|دھان)/i,
    en: 'Rice (Chawal/Dhan) is a Kharif crop transplanted in June–July (nursery in May–June) and harvested in October–November. Keep 2–3 inches of standing water during vegetative growth, avoid excess Urea late in the season (prevents bacterial leaf blight), and drain fields ~10–15 days before harvest.',
    ur: 'چاول/دھان (Rice) خریف کی فصل ہے جس کی پنیری مئی۔جون اور منتقلی جون۔جولائی میں ہوتی ہے۔ ابتدائی بڑھوتری میں کھیت میں 2 سے 3 انچ پانی رکھیں، آخری دنوں میں زیادہ یوریا نہ ڈالیں تاکہ پتہ جھلساؤ نہ ہو، اور کٹائی سے 10 سے 15 دن پہلے پانی روک دیں۔'
  },
  {
    keys: /(?:\b(?:cotton|kapas)\b|کپاس)/i,
    en: 'Cotton (Kapas) is sown in March–May across Sindh & southern Punjab. Monitor weekly for whitefly, pink bollworm, and jassid; use pheromone traps & recommended IPM thresholds before spraying. Avoid waterlogging and apply balanced Nitrogen, Phosphorus, and Potassium.',
    ur: 'کپاس (Cotton) سندھ اور جنوبی پنجاب میں مارچ سے مئی تک کاشت ہوتی ہے۔ سفید مکھی، گلابی سنڈی اور سبز تیلے کی ہفتہ وار نگرانی کریں، سپرے سے پہلے زرعی ماہر سے تصدیق کریں اور کھیت میں پانی کھڑا نہ ہونے دیں۔'
  },
  {
    keys: /(?:\b(?:onion|piyaz|pyaz)\b|پیاز)/i,
    en: 'Onion (Allium cepa / Piyaz) thrives in cool-to-moderate weather (13–24°C) and well-drained loamy soil. Space seedlings ~10–15 cm apart, give light frequent irrigation (stop 10–15 days before harvest for better curing/storage), and watch for purple blotch & thrips.',
    ur: 'پیاز (Allium cepa) ہلکی ٹھنڈی آب و ہوا اور نکاسی والی زرخیز زمین میں بہترین ہوتی ہے۔ پودوں کے درمیان 10 سے 15 سینٹی میٹر فاصلہ رکھیں، ہلکی اور باقاعدہ آبپاشی کریں اور کٹائی سے 10 سے 15 دن پہلے پانی بند کر دیں تاکہ پیاز خراب نہ ہو۔ تھرپس اور پرپل بلاچ کا خاص خیال رکھیں۔'
  },
  {
    keys: /(?:\b(?:tomato|tamatar)\b|ٹماٹر)/i,
    en: 'Tomato (Tamatar) grows best at 20–27°C in well-drained soil. Use staking/mulching to prevent soil-borne blight, avoid wetting leaves during irrigation (drip or furrow works best), and check undersides of leaves regularly for whitefly (leaf curl virus vector) and fruit borer.',
    ur: 'ٹماٹر (Tomato) کے لیے 20 سے 27 ڈگری درجہ حرارت بہترین ہے۔ پودوں کو سہارا (Staking) دیں، پتوں پر پانی ڈالنے سے پرہیز کریں تاکہ جھلساؤ نہ لگے اور سفید مکھی/پھل کی سنڈی کی باقاعدہ جانچ کریں۔'
  },
  {
    keys: /(?:\b(?:potato|aloo)\b|آلو)/i,
    en: 'Potato (Aloo) is a cool-season crop (15–20°C ideal for tubers). Plant certified seed tubers in ridges/furrows, earth up plants when 15–20 cm tall to protect tubers from turning green, and monitor closely for late blight during foggy/damp days.',
    ur: 'آلو (Potato) ٹھنڈے موسم کی فصل ہے (15 سے 20 ڈگری بہترین)۔ تصدیق شدہ بیج کھیلیوں پر لگائیں، پودا 15 سے 20 سینٹی میٹر کا ہو جائے تو مٹی چڑھائیں، اور دھند یا نمی والے دنوں میں پچھیتے جھلساؤ (Late Blight) پر نظر رکھیں۔'
  },
  {
    keys: /(?:\b(?:sugarcane|ganna)\b|گنا|کماد)/i,
    en: 'Sugarcane (Ganna) in Pakistan is planted in September (Autumn) or February–March (Spring). It needs deep plowing, rich organic matter, regular irrigation every 7–14 days in hot months, and borer/red-rot monitoring.',
    ur: 'گنا (Sugarcane) ستمبر (خزاں) یا فروری۔مارچ (بہار) میں کاشت ہوتا ہے۔ گہرا ہل، نامیاتی کھاد، گرمیوں میں ہر 7 سے 14 دن بعد پانی اور گڑوے/سرخ سڑن (Red Rot) کی روک تھام ضروری ہے۔'
  },
  {
    keys: /(?:\b(?:maize|corn|makai)\b|مکئی)/i,
    en: 'Maize (Makai) is grown in both Spring (Feb–Mar) and Autumn (Jul–Aug). Ensure good drainage, timely Nitrogen side-dressing at knee-high stage, and scout for fall armyworm in the whorl.',
    ur: 'مکئی (Maize) بہار (فروری۔مارچ) اور خزاں (جولائی۔اگست) دونوں موسموں میں کاشت ہوتی ہے۔ نکاسیِ آب کا خیال رکھیں، گھٹنے تک قد پر یوریا ڈالیں اور فال آرمی ورم (Fall Armyworm) کی نگرانی کریں۔'
  },
  {
    keys: /(?:\b(?:fertilizer|urea|dap|khad|npk)\b|کھاد|یوریا)/i,
    en: 'Balanced fertilizer rule: Always test soil first if possible. Apply Phosphorus (DAP/SSP) and Potash (SOP/MOP) during land preparation/sowing, and split Nitrogen (Urea) into 2–3 doses so crops absorb it efficiently without burning or runoff.',
    ur: 'کھاد کا متوازن استعمال: بہتر ہے پہلے مٹی کا ٹیسٹ کروائیں۔ فاسفورس (DAP) اور پوٹاش بوائی کے وقت ڈالیں، جبکہ یوریا کو ایک بار ڈالنے کے بجائے 2 سے 3 قسطوں میں دیں تاکہ فصل کو پورا فائدہ ملے اور ضیاع نہ ہو۔'
  },
  {
    keys: /(?:\b(?:pest|insect|spray|keera|keeday|keere|bug|fungus|rust|blight|disease|bemari|bemaree)\b|کیڑے|بیماری|سپرے)/i,
    en: 'For pests or leaf disease: 1) Check both sides of affected leaves and take a clear photo in Crop Doctor. 2) Spray only in cool early morning or evening when winds are calm and no rain is forecast. 3) Always wear protective gloves/mask and follow the exact label dose advised by your local agriculture extension officer.',
    ur: 'کیڑوں یا پتے کی بیماری کے لیے: 1) پتے کے دونوں طرف چیک کریں اور کراپ ڈاکٹر میں تصویر اپلوڈ کریں۔ 2) سپرے صرف ٹھنڈے وقت (صبح یا شام) جب ہوا کم ہو اور بارش کا امکان نہ ہو تب کریں۔ 3) دستانے/ماسک پہنیں اور زرعی ماہر کی تجویز کردہ مقدار استعمال کریں۔'
  },
  {
    keys: /(?:\b(?:water|irrigat|pani|paani)\b|آبپاشی|پانی)/i,
    en: 'Smart irrigation tips: Check soil moisture 3–4 inches deep before watering. Water early morning or evening to cut evaporation, avoid over-irrigation (which causes root rot and washes away Urea), and delay watering if rain chance is above 40% in Weather Alerts.',
    ur: 'آبپاشی کے مشورے: پانی لگانے سے پہلے 3 سے 4 انچ گہری مٹی کی نمی چیک کریں۔ صبح یا شام کو پانی دیں تاکہ بخارات کم بنیں، ضرورت سے زیادہ پانی سے بچیں، اور اگر Weather Alerts میں بارش کا امکان 40٪ سے زیادہ ہو تو آبپاشی مؤخر کر دیں۔'
  },
  {
    keys: /(?:\b(?:soil|mitti|ph|salin)\b|مٹی|زمین)/i,
    en: 'Healthy soil tips: Mix well-rotted Farmyard Manure (FYM/Gobar khad) or compost before sowing, rotate cereal crops with legumes (pulses/clover) to restore Nitrogen naturally, and get a soil pH/EC test at your district agriculture lab every 2 years.',
    ur: 'مٹی کی صحت کے لیے: بوائی سے پہلے گلی سڑی گوبر کی کھاد ڈالیں، فصلوں کا ادل بدل (Crop Rotation) کریں، اور ہر 2 سال بعد ضلعی زرعی لیب سے زمین کا ٹیسٹ کروائیں۔'
  },
  {
    keys: /(?:\b(?:rabi|kharif|season|sowing|mausam)\b|ربیع|خریف|کاشت)/i,
    en: 'Pakistan crop seasons: • Rabi (Winter: Oct–Dec sowing, Apr–May harvest) — Wheat, Gram, Mustard, Onion, Potato. • Kharif (Summer: Apr–Jul sowing, Oct–Dec harvest) — Rice, Cotton, Maize, Sugarcane, Bajra.',
    ur: 'پاکستان کے زرعی موسم: • ربیع (سردیاں: اکتوبر۔دسمبر بوائی، اپریل۔مئی کٹائی) — گندم، چنا، سرسوں، پیاز، آلو۔ • خریف (گرمیاں: اپریل۔جولائی بوائی، اکتوبر۔دسمبر کٹائی) — چاول، کپاس، مکئی، گنا، باجرہ۔'
  }
];

async function fetchLiveCityWeather(cityName) {
  try {
    const g = await fetchJsonSafe(`https://geocoding-api.open-meteo.com/v1/search?count=1&countryCode=PK&name=${encodeURIComponent(cityName)}`);
    const loc = g?.results?.[0];
    if (!loc) return null;
    const w = await fetchJsonSafe(`https://api.open-meteo.com/v1/forecast?latitude=${loc.latitude}&longitude=${loc.longitude}&timezone=auto&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max`);
    if (!w?.current) return null;
    return { name: loc.name, now: w.current, day: w.daily };
  } catch (e) {
    return null;
  }
}

async function answerQuestionSmartFallback(question, lang) {
  const q = String(question || '').trim();
  const isUr = lang === 'ur' || /[\u0600-\u06FF]/.test(q);
  const qLow = q.toLowerCase();

  // 1) Greetings / identity / thanks
  if (/(?:\b(?:hi|hello|hey|salam|assalam|aoa|asalam|greetings)\b|السلام|سلام)/i.test(qLow)) {
    return {
      answer: isUr
        ? 'وعلیکم السلام! میں کسان دوست AI ہوں۔ آپ مجھ سے کسی بھی فصل، پودے، بیماری، موسم، کھاد، آبپاشی یا منڈی کے بارے میں سوال پوچھ سکتے ہیں!'
        : 'Wa Alaikum Assalam! I am Kisan Dost AI. Ask me anything about crops, plants, diseases, fertilizers, weather, irrigation, or mandi — I will answer your exact question!',
      action: null
    };
  }
  if (/who are you|tum kon|aap kaun|apna intro|your name|آپ کون/i.test(qLow)) {
    return {
      answer: isUr
        ? 'میں کسان دوست ہوں — پاکستانی کسانوں کا ڈیجیٹل زرعی ساتھی۔ آپ فصلوں کی دیکھ بھال، پودوں کی سائنسی معلومات، موسم اور ادویاتی استعمال کے بارے میں کچھ بھی پوچھ سکتے ہیں۔'
        : 'I am Kisan Dost, your digital farming assistant for Pakistan. Ask me about crops, plant diseases, scientific names, medicinal uses, fertilizers, weather, or mandi listings!',
      action: null
    };
  }
  if (/^(thanks|thank you|shukriya|jazak|شکریہ|تھینکس)/i.test(qLow)) {
    return {
      answer: isUr
        ? 'خوش رہیں! جب بھی کاشتکاری یا کسی پودے کے بارے میں مدد چاہیے ہو، بلا جھجھک پوچھیں۔'
        : 'You are welcome! Feel free to ask anytime you need farming or plant advice.',
      action: null
    };
  }

  // 2) Live Weather questions
  if (/rain|weather|barish|temperature|temp|humidity|wind|forecast|baraf|garmi|sardi|موسم|بارش|گرمی|سردی/i.test(qLow)) {
    const cityFound = PK_CITIES.find(c => qLow.includes(c)) || 'Lahore';
    const w = await fetchLiveCityWeather(cityFound);
    if (w) {
      const t = Math.round(w.now.temperature_2m);
      const hum = w.now.relative_humidity_2m;
      const wind = Math.round(w.now.wind_speed_10m);
      const rainToday = w.day?.precipitation_probability_max?.[0] ?? 0;
      const rainTomorrow = w.day?.precipitation_probability_max?.[1] ?? 0;
      const maxT = Math.round(w.day?.temperature_2m_max?.[0] ?? t);
      const minT = Math.round(w.day?.temperature_2m_min?.[0] ?? t);
      const adviceEn = rainTomorrow >= 40 || rainToday >= 40
        ? 'Tip: Delay spraying and keep field drains clear due to rain chance.'
        : 'Tip: Early morning or evening is best for irrigation or spraying.';
      const adviceUr = rainTomorrow >= 40 || rainToday >= 40
        ? 'مشورہ: بارش کے امکان کی وجہ سے سپرے مؤخر کریں اور کھیت کی نکاسی کھلی رکھیں۔'
        : 'مشورہ: آبپاشی اور سپرے کے لیے صبح سویرے یا شام کا وقت بہترین ہے۔';
      return {
        answer: isUr
          ? `${w.name} کا لائیو موسم: ابھی ${t}°C (آج زیادہ سے زیادہ ${maxT}°C / کم سے کم ${minT}°C)، نمی ${hum}%، ہوا ${wind} km/h۔ آج بارش کا امکان ${rainToday}% اور کل ${rainTomorrow}% ہے۔ ${adviceUr}`
          : `Live weather in ${w.name}: Currently ${t}°C (high ${maxT}°C / low ${minT}°C), humidity ${hum}%, wind ${wind} km/h. Rain chance today: ${rainToday}%, tomorrow: ${rainTomorrow}%. ${adviceEn}`,
        action: { label: isUr ? 'موسم کا صفحہ کھولیں →' : 'Open Weather Alerts →', href: '06_weather.html' }
      };
    }
  }

  // 3) App shortcut questions (mandi, transport, report, crop doctor)
  if (/(?:\b(?:mandi|price|rate|sell|market)\b|منڈی|ریٹ|قیمت|بیچ)/i.test(qLow)) {
    return {
      answer: isUr
        ? 'آپ "Mandi & Sell" صفحے پر لائیو کسانوں کی فہرستیں، ضلع کے حساب سے فلٹر اور اپنی فصل بیچنے کا اشتہار لگا سکتے ہیں۔'
        : 'You can browse farmer listings by crop and district, compare prices, or post your own produce in the Mandi & Sell section.',
      action: { label: isUr ? 'منڈی کھولیں →' : 'Open Mandi & Sell →', href: '07_mandi.html' }
    };
  }
  if (/(?:\b(?:transport|truck|vehicle|storage|cold storage|warehouse)\b|ٹرانسپورٹ|گودام)/i.test(qLow)) {
    return {
      answer: isUr
        ? 'ٹرانسپورٹ گاڑی یا کولڈ اسٹوریج بک کرنے کے لیے "Transport & Storage" صفحہ استعمال کریں — ایڈمن آپ کی درخواست کی تصدیق کرے گا۔'
        : 'Use the Transport & Storage page to request a farm-to-market vehicle or cold storage warehouse. You can track approval status live once the admin confirms it.',
      action: { label: isUr ? 'ٹرانسپورٹ کھولیں →' : 'Open Transport →', href: '08_transport.html' }
    };
  }
  if (/(?:\b(?:report|complaint|case|shikayat)\b|شکایت|رپورٹ)/i.test(qLow)) {
    return {
      answer: isUr
        ? 'پانی، فصل کے نقصان یا کسی مسئلے کی شکایت "Report & Cases" صفحے پر تصویر سمیت جمع کروائیں اور کیس آئی ڈی سے ٹریک کریں۔'
        : 'You can submit crop damage, water, or input complaints with photos on the Report & Case Tracking page and follow admin updates live.',
      action: { label: isUr ? 'رپورٹ صفحہ کھولیں →' : 'Open Reports →', href: '09_report.html' }
    };
  }

  // 4) Specific Pakistan farming KB match
  const matchedKb = FARMING_KB.find(k => k.keys.test(q));
  if (matchedKb) {
    return {
      answer: isUr ? matchedKb.ur : matchedKb.en,
      action: /disease|pest|bemari|keere|fungus|بیماری|کیڑے/i.test(qLow)
        ? { label: isUr ? 'کراپ ڈاکٹر کھولیں →' : 'Open Crop Doctor →', href: '05_crop_doctor.html' }
        : null
    };
  }

  // 5) Live Internet Wikipedia + Wikidata lookup for ANY plant, scientific name, medicinal use, or general question!
  const cleanedTopic = q
    .replace(/\b(what is|what are|tell me about|explain|how to|where is|where does|scientific name of|medicinal uses of|uses of|benefits of|medicine from|kya hai|kiya hai|kya hota hai|kahan paya jata hai|baray mein|bare mein|batao|bataen|batayein|ke faide|ka scientific name|please|in urdu|in english)\b/gi, ' ')
    .replace(/[?!.,؟]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleanedTopic.length >= 2) {
    const info = await lookupPlantOnline(cleanedTopic);
    if (info && info.summaryEn && !/No detailed English summary found/i.test(info.summaryEn)) {
      const wantsSci = /scientific|botanical|latin|سائنسی/i.test(qLow);
      const wantsWhere = /where|world|found|grow|origin|native|country|countries|kahan|dunya|دنیا|کہاں/i.test(qLow);
      const wantsMed = /medicin|health|drug|benefit|cure|use|dawa|dawai|faid|ادویات|دوا|فائد/i.test(qLow);

      let parts = [];
      if (isUr) {
        parts.push(`${info.commonNameUr || info.commonNameEn} (${info.scientificName})${info.family ? ' — خاندان: ' + info.family : ''}`);
        if (info.summaryUr && !/دستیاب نہیں/.test(info.summaryUr)) parts.push(info.summaryUr.slice(0, 380));
        else parts.push(info.summaryEn.slice(0, 380));
      } else {
        parts.push(`${info.commonNameEn} (Scientific name: ${info.scientificName}${info.family ? ', Family: ' + info.family : ''}).`);
        if (wantsSci && !wantsWhere && !wantsMed) {
          parts.push(info.summaryEn.slice(0, 260));
        } else if (wantsWhere) {
          parts.push(info.worldDistributionEn && !/See Wikipedia reference/.test(info.worldDistributionEn)
            ? `Distribution/Origin: ${info.worldDistributionEn.slice(0, 420)}`
            : info.summaryEn.slice(0, 380));
        } else if (wantsMed) {
          parts.push(info.medicinalUsesEn && !/No specific medicinal section/.test(info.medicinalUsesEn)
            ? `Uses / Medicinal info: ${info.medicinalUsesEn.slice(0, 420)}`
            : info.summaryEn.slice(0, 380));
        } else {
          parts.push(info.summaryEn.slice(0, 420));
        }
      }
      return {
        answer: parts.join('\n'),
        source: info.source,
        action: info.wikipediaEnUrl ? { label: isUr ? 'مزید ویکیپیڈیا پر دیکھیں ↗' : 'Read more on Wikipedia ↗', href: info.wikipediaEnUrl, external: true } : null
      };
    }
  }

  // 6) Final helpful prompt if genuinely unparseable
  return {
    answer: isUr
      ? `میں نے آپ کا سوال "${q}" سمجھ لیا، لیکن ابھی Gemini AI key فعال نہیں ہے اس لیے بہت پیچیدہ سوالات کا جواب محدود ہے۔ آپ کسی بھی پودے/فصل کا نام، موسم (مثلاً "Multan weather")، کھاد، بیماری یا آبپاشی پوچھ سکتے ہیں — یا سرور .env میں مفت GEMINI_API_KEY شامل کر کے مکمل ChatGPT جیسی AI چیٹ فعال کریں!`
      : `I received "${q}". For free-form conversational AI answers on any topic, add a free GEMINI_API_KEY to backend/.env. Right now (without an API key), I can still answer live weather (e.g. "Multan rain?"), Pakistani crop farming (wheat, rice, cotton, onion, tomato, potato, fertilizer, pests), and live Wikipedia lookups (e.g. "Neem medicinal uses" or "Scientific name of Onion")!`,
    action: null
  };
}

// ================= VOICE ASSISTANT & MULTI-TURN AI CHAT =================
app.post('/api/voice/transcribe', auth, async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.json({
        success: false,
        requiresApiKey: true,
        message: 'Server voice transcription ke liye GEMINI_API_KEY set nahi hai. Browser mic error ki surat mein neeche chat box mein apna sawal type karein.'
      });
    }
    const parsed = parseDataUrl(req.body.audio);
    if (!parsed) return res.status(400).json({ success: false, message: 'Invalid audio data.' });
    const langHint = req.body.lang === 'ur' ? 'Urdu or Roman Urdu or English' : 'English or Urdu';
    const resp = await callGemini([
      { text: `Transcribe the spoken audio accurately in ${langHint}. Return ONLY JSON: {"transcript": "..."}.` },
      { inlineData: { mimeType: parsed.mimeType.split(';')[0], data: parsed.base64 } }
    ], true);
    const j = extractJson(resp?.text);
    const transcript = (j?.transcript || resp?.text || '').trim();
    res.json({ success: true, transcript });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Voice transcription failed: ' + e.message });
  }
});

app.post('/api/voice/ask', auth, async (req, res) => {
  try {
    const question = String(req.body.question || '').trim();
    const lang = req.body.lang === 'ur' ? 'ur' : 'en';
    const history = Array.isArray(req.body.history) ? req.body.history.slice(-10) : [];
    if (!question) return res.status(400).json({ success: false, message: 'Question is empty.' });

    if (GEMINI_API_KEY) {
      const models = await getAvailableGeminiModels();
      const sysText = `You are Kisan Dost AI, a smart, friendly, knowledgeable conversational assistant (especially expert in Pakistani farming, crops, plant science, scientific names, world distribution, medicinal uses, fertilizers, pests, soil, weather, and general questions).
Reply DIRECTLY to the user's exact question in the SAME language/style they used (Urdu script if Urdu selected/typed, Roman Urdu if they typed Roman Urdu, English if English). Keep answers clear, structured, and genuinely helpful (3–6 sentences or concise bullet points). Always remind briefly before medical/pesticide application.
If the user asks about weather for a city in Pakistan, explain current general tips and mention they can view live weather on the Weather Alerts page.`;
      const contents = [];
      for (const m of history) {
        if (!m || !m.text) continue;
        contents.push({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.text).slice(0, 1200) }] });
      }
      contents.push({ role: 'user', parts: [{ text: question }] });

      for (const model of models) {
        try {
          const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(GEMINI_API_KEY)}`;
          const r = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: sysText }] },
              contents,
              generationConfig: { temperature: 0.45, maxOutputTokens: 700 }
            })
          });
          if (!r.ok) {
            if (r.status === 404 || r.status === 400) continue;
            break;
          }
          const data = await r.json();
          const answer = data.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('').trim();
          if (answer) {
            return res.json({ success: true, answer, source: `Gemini AI (${model})`, action: null });
          }
        } catch (e) { /* fall through to smart fallback */ }
      }
    }

    const fb = await answerQuestionSmartFallback(question, lang);
    return res.json({ success: true, answer: fb.answer, source: fb.source || 'Kisan Dost Smart Assistant', action: fb.action || null });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Chat error: ' + e.message });
  }
});

// ================= USER RECORDS CRUD =================
app.get('/api/records/:resource', auth, async (req, res) => {
  try {
    if (!allowedResources.includes(req.params.resource)) {
      return res.status(404).json({ success: false, message: 'Unknown resource' });
    }
    const [rows] = await pool.execute(
      'SELECT id, payload, created_at, updated_at FROM app_records WHERE user_id=? AND resource=? ORDER BY id DESC',
      [req.user.id, req.params.resource]
    );
    res.json({
      success: true,
      data: rows.map(x => ({ id: x.id, ...parseJson(x.payload), created_at: x.created_at, updated_at: x.updated_at }))
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.post('/api/records/:resource', auth, async (req, res) => {
  try {
    const resource = req.params.resource;
    if (!allowedResources.includes(resource)) {
      return res.status(404).json({ success: false, message: 'Unknown resource' });
    }
    if (!req.body || !Object.keys(req.body).length) {
      return res.status(400).json({ success: false, message: 'Please provide form data.' });
    }
    const payload = { ...req.body };
    if (['reports', 'transport', 'storage'].includes(resource) && !payload.status) {
      payload.status = 'Pending';
    }
    const [r] = await pool.execute(
      'INSERT INTO app_records (user_id, resource, payload) VALUES (?, ?, ?)',
      [req.user.id, resource, JSON.stringify(payload)]
    );
    res.status(201).json({ success: true, message: 'Data saved in MySQL database.', id: r.insertId });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Could not save data.', detail: e.message });
  }
});

app.put('/api/records/:resource/:id', auth, async (req, res) => {
  try {
    if (!allowedResources.includes(req.params.resource)) {
      return res.status(404).json({ success: false, message: 'Unknown resource' });
    }
    const [r] = await pool.execute(
      'UPDATE app_records SET payload=? WHERE id=? AND user_id=? AND resource=?',
      [JSON.stringify(req.body), req.params.id, req.user.id, req.params.resource]
    );
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Record not found' });
    res.json({ success: true, message: 'Record updated.' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.delete('/api/records/:resource/:id', auth, async (req, res) => {
  try {
    if (!allowedResources.includes(req.params.resource)) {
      return res.status(404).json({ success: false, message: 'Unknown resource' });
    }
    const [r] = await pool.execute(
      'DELETE FROM app_records WHERE id=? AND user_id=? AND resource=?',
      [req.params.id, req.user.id, req.params.resource]
    );
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Record not found' });
    res.json({ success: true, message: 'Record deleted.' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// ================= MANDI PUBLIC LISTINGS =================
app.get('/api/listings', auth, async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT a.id, a.user_id, a.payload, a.created_at, u.name seller, u.mobile
      FROM app_records a
      JOIN users u ON u.id = a.user_id
      WHERE a.resource = 'mandi'
      ORDER BY a.id DESC
      LIMIT 50
    `);
    const [profiles] = await pool.query(`SELECT user_id, payload FROM app_records WHERE resource='profile' ORDER BY id ASC`);
    const district = {};
    profiles.forEach(x => { district[x.user_id] = parseJson(x.payload).district; });
    res.json({
      success: true,
      data: rows.map(x => ({
        ...parseJson(x.payload),
        id: x.id,
        isMine: x.user_id === req.user.id,
        seller: x.seller,
        mobile: x.mobile,
        district: district[x.user_id] || 'Pakistan',
        created_at: x.created_at
      }))
    });
  } catch (e) {
    res.status(500).json({ success: false, message: 'Could not load listings.' });
  }
});

// ================= PUBLIC 10-DAY FREE DEMO BOOKING =================
function addDaysIso(dateStr, days) {
  const d = new Date(dateStr + 'T00:00:00Z');
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

app.post('/api/demo/book', async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const mobile = String(req.body.mobile || '').replace(/[^\d+]/g, '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const province = String(req.body.province || '').trim();
    const district = String(req.body.district || '').trim();
    const farmSize = String(req.body.farmSize || '').trim() || 'Not specified';
    const interest = String(req.body.interest || '').trim() || 'Full Platform (10-Day Trial)';
    const notes = String(req.body.notes || '').trim().slice(0, 800);
    const rawStart = String(req.body.startDate || '').trim();
    const todayIso = new Date().toISOString().slice(0, 10);
    const startDate = /^\d{4}-\d{2}-\d{2}$/.test(rawStart) ? rawStart : todayIso;
    const endDate = addDaysIso(startDate, 10);

    if (!name || name.length < 2) {
      return res.status(400).json({ success: false, message: 'Please apna poora naam likhein.' });
    }
    if (mobile.replace(/\D/g, '').length < 10) {
      return res.status(400).json({ success: false, message: 'Please valid mobile / WhatsApp number likhein (e.g. 03001234567).' });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Please valid email address likhein.' });
    }
    if (!province || !district) {
      return res.status(400).json({ success: false, message: 'Please province aur city/district select ya enter karein.' });
    }
    if (!endDate) {
      return res.status(400).json({ success: false, message: 'Please valid start date select karein.' });
    }

    const code = 'KD-DEMO-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10));
    const [r] = await pool.execute(
      `INSERT INTO demo_bookings (booking_code, name, mobile, email, province, district, farm_size, interest, start_date, end_date, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending')`,
      [code, name, mobile, email, province, district, farmSize, interest, startDate, endDate, notes]
    );
    res.status(201).json({
      success: true,
      message: 'Aapka 10-Day Free Demo book ho gaya hai! Hamari team jald rabta karegi.',
      booking: {
        id: r.insertId,
        bookingCode: code,
        name,
        mobile,
        email,
        province,
        district,
        farmSize,
        interest,
        startDate,
        endDate,
        durationDays: 10,
        status: 'Pending'
      }
    });
  } catch (e) {
    console.error('Demo booking error:', e.message);
    res.status(500).json({
      success: false,
      message: 'Demo booking save nahi ho saki. Database connection check karein.',
      detail: e.message
    });
  }
});

// ================= ADMIN PANEL API =================
app.get('/api/admin/overview', auth, adminOnly, async (req, res) => {
  try {
    const [[{ totalUsers }]] = await pool.query('SELECT COUNT(*) totalUsers FROM users');
    const [counts] = await pool.query('SELECT resource, COUNT(*) cnt FROM app_records GROUP BY resource');
    let totalDemos = 0;
    try {
      const [[dRow]] = await pool.query('SELECT COUNT(*) totalDemos FROM demo_bookings');
      totalDemos = Number(dRow.totalDemos);
    } catch (e) {}
    const byRes = {};
    counts.forEach(c => { byRes[c.resource] = Number(c.cnt); });
    res.json({
      success: true,
      stats: {
        users: Number(totalUsers),
        demos: totalDemos,
        crops: byRes.crops || 0,
        doctor: byRes.doctor || 0,
        mandi: byRes.mandi || 0,
        transport: byRes.transport || 0,
        storage: byRes.storage || 0,
        reports: byRes.reports || 0
      },
      ai: { geminiConfigured: Boolean(GEMINI_API_KEY), plantNetConfigured: Boolean(PLANTNET_API_KEY) }
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.get('/api/admin/demos', auth, adminOnly, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM demo_bookings ORDER BY id DESC LIMIT 200');
    res.json({ success: true, data: rows });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.patch('/api/admin/demos/:id/status', auth, adminOnly, async (req, res) => {
  try {
    const allowedStatuses = ['Pending', 'Approved', 'Active', 'Expired', 'Cancelled'];
    const status = String(req.body.status || '').trim();
    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid demo status.' });
    }
    const adminNote = req.body.adminNote !== undefined ? String(req.body.adminNote).slice(0, 500) : null;
    const [r] = adminNote !== null
      ? await pool.execute('UPDATE demo_bookings SET status=?, admin_note=? WHERE id=?', [status, adminNote, req.params.id])
      : await pool.execute('UPDATE demo_bookings SET status=? WHERE id=?', [status, req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Demo booking not found.' });
    res.json({ success: true, message: 'Demo status updated.' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.delete('/api/admin/demos/:id', auth, adminOnly, async (req, res) => {
  try {
    const [r] = await pool.execute('DELETE FROM demo_bookings WHERE id=?', [req.params.id]);
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Demo booking not found.' });
    res.json({ success: true, message: 'Demo booking deleted.' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.get('/api/admin/users', auth, adminOnly, async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT id, name, email, cnic, mobile, role, created_at FROM users ORDER BY id DESC');
    res.json({ success: true, data: rows });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.patch('/api/admin/users/:id/role', auth, adminOnly, async (req, res) => {
  try {
    const targetId = Number(req.params.id);
    const role = req.body.role === 'admin' ? 'admin' : 'farmer';
    if (targetId === req.user.id && role !== 'admin') {
      return res.status(400).json({ success: false, message: 'You cannot remove your own admin role.' });
    }
    const [r] = await pool.execute('UPDATE users SET role=? WHERE id=?', [role, targetId]);
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'User not found.' });
    res.json({ success: true, message: 'User role updated.' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.get('/api/admin/records/:resource', auth, adminOnly, async (req, res) => {
  try {
    if (!allowedResources.includes(req.params.resource)) {
      return res.status(404).json({ success: false, message: 'Unknown resource' });
    }
    const [rows] = await pool.execute(`
      SELECT a.id, a.user_id, a.payload, a.created_at, u.name user_name, u.email user_email, u.mobile user_mobile
      FROM app_records a
      JOIN users u ON u.id = a.user_id
      WHERE a.resource = ?
      ORDER BY a.id DESC
      LIMIT 200
    `, [req.params.resource]);
    res.json({
      success: true,
      data: rows.map(x => ({
        id: x.id,
        user_id: x.user_id,
        user_name: x.user_name,
        user_email: x.user_email,
        user_mobile: x.user_mobile,
        ...parseJson(x.payload),
        created_at: x.created_at
      }))
    });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.patch('/api/admin/records/:resource/:id/status', auth, adminOnly, async (req, res) => {
  try {
    const resource = req.params.resource;
    if (!allowedResources.includes(resource)) {
      return res.status(404).json({ success: false, message: 'Unknown resource' });
    }
    const status = String(req.body.status || '').trim();
    if (!status) return res.status(400).json({ success: false, message: 'Status required.' });
    const [rows] = await pool.execute('SELECT payload FROM app_records WHERE id=? AND resource=? LIMIT 1', [req.params.id, resource]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Record not found.' });
    const payload = parseJson(rows[0].payload);
    payload.status = status;
    if (req.body.adminNote !== undefined) payload.adminNote = String(req.body.adminNote);
    await pool.execute('UPDATE app_records SET payload=? WHERE id=? AND resource=?', [JSON.stringify(payload), req.params.id, resource]);
    res.json({ success: true, message: 'Status updated.' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

app.delete('/api/admin/records/:resource/:id', auth, adminOnly, async (req, res) => {
  try {
    if (!allowedResources.includes(req.params.resource)) {
      return res.status(404).json({ success: false, message: 'Unknown resource' });
    }
    const [r] = await pool.execute('DELETE FROM app_records WHERE id=? AND resource=?', [req.params.id, req.params.resource]);
    if (!r.affectedRows) return res.status(404).json({ success: false, message: 'Record not found.' });
    res.json({ success: true, message: 'Record deleted by admin.' });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Static frontend
app.use(express.static(path.join(__dirname, 'public')));
app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', '01_splash.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));

if (require.main === module) {
  initDb().finally(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Kisan Dost running at http://localhost:${PORT}`);
      console.log(`Admin Panel: http://localhost:${PORT}/admin.html`);
      console.log(`Crop Doctor AI: Gemini=${GEMINI_API_KEY ? 'ON' : 'OFF (using live Wikipedia/iNaturalist fallback)'}, Pl@ntNet=${PLANTNET_API_KEY ? 'ON' : 'OFF'}`);
    });
  });
}

module.exports = { app, pool, initDb, lookupPlantOnline, answerQuestionSmartFallback };
