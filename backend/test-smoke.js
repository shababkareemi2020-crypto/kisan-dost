// Comprehensive smoke tests for Kisan Dost v1.1
const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { app, pool, lookupPlantOnline } = require('./server');

function get(port, urlPath, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port, path: urlPath, headers }, (res) => {
      let body = '';
      res.on('data', (c) => body += c);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    }).on('error', reject);
  });
}

function post(port, urlPath, data, headers = {}) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(data || {});
    const req = http.request({
      host: '127.0.0.1',
      port,
      path: urlPath,
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload), ...headers }
    }, (res) => {
      let body = '';
      res.on('data', (c) => body += c);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

async function main() {
  let passed = 0;
  const check = (name, cond, detail = '') => {
    if (!cond) { console.error(`FAIL: ${name} ${detail}`); process.exitCode = 1; }
    else { passed++; console.log(`PASS: ${name}`); }
  };

  // 1) Check all HTML pages and required assets exist
  const pubDir = path.join(__dirname, 'public');
  const requiredFiles = [
    'index.html', '01_splash.html', '02_login.html', '03_dashboard.html', '04_crops.html',
    '05_crop_doctor.html', '06_weather.html', '07_mandi.html', '08_transport.html',
    '09_report.html', '10_profile.html', 'admin.html',
    'i18n.js', 'app.js', 'mobile.css', 'manifest.json', 'sw.js', 'icon.svg'
  ];
  for (const f of requiredFiles) {
    check(`File exists: ${f}`, fs.existsSync(path.join(pubDir, f)));
  }

  // 2) Validate manifest.json
  const manifest = JSON.parse(fs.readFileSync(path.join(pubDir, 'manifest.json'), 'utf8'));
  check('manifest.json has name & start_url', Boolean(manifest.name && manifest.start_url && manifest.icons?.length));

  // 3) Check every HTML page links manifest.json and app.js (except pure redirect index.html)
  for (const f of requiredFiles.filter(x => x.endsWith('.html') && x !== 'index.html')) {
    const html = fs.readFileSync(path.join(pubDir, f), 'utf8');
    check(`${f} links manifest.json`, html.includes('manifest.json'));
    check(`${f} loads app.js`, html.includes('app.js'));
  }

  // 3b) Check Landing / Learning / Demo & Logout features exist
  const landingHtml = fs.readFileSync(path.join(pubDir, '01_splash.html'), 'utf8');
  check('01_splash.html includes Learning Hub grid', landingHtml.includes('id="learningGrid"'));
  check('01_splash.html includes 10-Day Demo form', landingHtml.includes('id="demoBookingForm"') && landingHtml.includes('10-Day'));
  const appJs = fs.readFileSync(path.join(pubDir, 'app.js'), 'utf8');
  check('app.js injects global Logout buttons (sidebar, top-bar, mobile)', appJs.includes('kd-sidebar-logout') && appJs.includes('kd-topbar-logout') && appJs.includes('kd-sheet-logout'));
  check('app.js has Admin Demo Bookings tab', appJs.includes("id: 'demos'") && appJs.includes('/admin/demos'));
  check('app.js has smart auto-detecting standalone mode', appJs.includes('handleStandaloneApi') && appJs.includes("!ctype.includes('application/json')"));
  const loginHtml = fs.readFileSync(path.join(pubDir, '02_login.html'), 'utf8');
  check('02_login.html has compact MewaStock-style hero + language pill + password eye toggle', loginHtml.includes('auth-hero') && loginHtml.includes('loginLangMount') && loginHtml.includes('data-toggle-pass'));
  const i18nJs = fs.readFileSync(path.join(pubDir, 'i18n.js'), 'utf8');
  check('i18n.js exports KDI18N translator with English/Urdu dictionary', i18nJs.includes('window.KDI18N') && i18nJs.includes('PHRASE_UR'));

  // 4) Start server on ephemeral port and verify HTTP routes + auth guards
  const server = app.listen(0);
  await new Promise(r => server.once('listening', r));
  const port = server.address().port;

  try {
    const health = await get(port, '/api/health');
    check('/api/health responds 200', health.status === 200, `got ${health.status}`);
    const hJson = JSON.parse(health.body);
    check('/api/health exposes AI status', Boolean(hJson.ai && typeof hJson.ai.wikiLiveLookup === 'boolean'));

    for (const f of ['/', '/admin', '/05_crop_doctor.html', '/10_profile.html', '/manifest.json', '/sw.js', '/mobile.css']) {
      const r = await get(port, f);
      check(`GET ${f} -> 200`, r.status === 200, `got ${r.status}`);
    }

    // Protected routes must reject missing token with 401
    for (const ep of ['/api/me', '/api/records/crops', '/api/admin/overview', '/api/admin/users', '/api/admin/demos', '/api/doctor/lookup?q=onion']) {
      const r = await get(port, ep);
      check(`Auth guard GET ${ep} -> 401`, r.status === 401, `got ${r.status}`);
    }
    const badDemo = await post(port, '/api/demo/book', { name: '' });
    check('Public POST /api/demo/book validates input -> 400', badDemo.status === 400, `got ${badDemo.status}`);
    const postDoc = await post(port, '/api/doctor/analyze', { query: 'onion' });
    check('Auth guard POST /api/doctor/analyze -> 401', postDoc.status === 401, `got ${postDoc.status}`);

    const postVoice = await post(port, '/api/voice/transcribe', { audio: 'data:audio/webm;base64,AAA=' });
    check('Auth guard POST /api/voice/transcribe -> 401', postVoice.status === 401, `got ${postVoice.status}`);

    // Invalid token must return 401
    const badTok = await get(port, '/api/admin/overview', { Authorization: 'Bearer invalid.jwt.token' });
    check('Invalid JWT rejected -> 401', badTok.status === 401, `got ${badTok.status}`);

    // Test JWT-authenticated Crop Doctor analyze with no API key returns helpful requiresApiKey response
    const jwt = require('jsonwebtoken');
    const secret = process.env.JWT_SECRET || 'dev_only_change_this_secret';
    const fakeToken = jwt.sign({ id: 999999, name: 'Test User', email: 'test@example.com', role: 'farmer' }, secret);

    if (!process.env.GEMINI_API_KEY && !process.env.PLANTNET_API_KEY) {
      const imgResp = await post(port, '/api/doctor/analyze', { image: 'data:image/jpeg;base64,/9j/4AAQ' }, { Authorization: 'Bearer ' + fakeToken });
      const imgJson = JSON.parse(imgResp.body);
      check('Crop Doctor image without API key returns requiresApiKey=true (no fake data!)', imgResp.status === 200 && imgJson.requiresApiKey === true, imgResp.body);
    }

    const emptyDoc = await post(port, '/api/doctor/analyze', {}, { Authorization: 'Bearer ' + fakeToken });
    check('Crop Doctor empty body -> 400', emptyDoc.status === 400, `got ${emptyDoc.status}`);

    const emptyVoice = await post(port, '/api/voice/ask', { question: '' }, { Authorization: 'Bearer ' + fakeToken });
    check('Voice ask empty -> 400', emptyVoice.status === 400, `got ${emptyVoice.status}`);

    // Test AI Chat contextual responses (NO-KEY smart fallback + live internet)
    const chatGreet = await post(port, '/api/voice/ask', { question: 'Assalam o Alaikum', lang: 'en' }, { Authorization: 'Bearer ' + fakeToken });
    const greetJson = JSON.parse(chatGreet.body);
    check('AI Chat greeting returns contextual welcome', chatGreet.status === 200 && /Assalam|Kisan Dost/i.test(greetJson.answer || ''), chatGreet.body);

    const chatWheat = await post(port, '/api/voice/ask', { question: 'When should I sow wheat crop?', lang: 'en' }, { Authorization: 'Bearer ' + fakeToken });
    const wheatJson = JSON.parse(chatWheat.body);
    check('AI Chat wheat question returns wheat farming answer', chatWheat.status === 200 && /Rabi|October|November/i.test(wheatJson.answer || ''), chatWheat.body);

    const chatUr = await post(port, '/api/voice/ask', { question: 'گندم کب کاشت کریں؟', lang: 'ur' }, { Authorization: 'Bearer ' + fakeToken });
    const urJson = JSON.parse(chatUr.body);
    check('AI Chat Urdu wheat question returns Urdu answer', chatUr.status === 200 && /ربیع|اکتوبر/.test(urJson.answer || ''), chatUr.body);

    // Optional live internet test (skipped gracefully if offline)
    if (process.env.TEST_LIVE_WEB === 'true') {
      const chatWeather = await post(port, '/api/voice/ask', { question: 'Multan weather tomorrow?', lang: 'en' }, { Authorization: 'Bearer ' + fakeToken });
      const wJson = JSON.parse(chatWeather.body);
      check('AI Chat live Multan weather returns real °C & rain %', chatWeather.status === 200 && /Multan/i.test(wJson.answer || '') && /°C/.test(wJson.answer || ''), chatWeather.body);

      const chatTurmeric = await post(port, '/api/voice/ask', { question: 'What is the scientific name and medicinal uses of Turmeric?', lang: 'en' }, { Authorization: 'Bearer ' + fakeToken });
      const tJson = JSON.parse(chatTurmeric.body);
      console.log('  -> AI Chat Turmeric:', (tJson.answer || '').slice(0, 140) + '...');
      check('AI Chat live Wikipedia answers Turmeric (Curcuma longa)', chatTurmeric.status === 200 && /Curcuma/i.test(tJson.answer || ''), tJson.answer);
      const onion = await lookupPlantOnline('Onion');
      console.log('  -> Onion lookup sample:', { commonNameEn: onion?.commonNameEn, commonNameUr: onion?.commonNameUr, scientificName: onion?.scientificName, family: onion?.family, hasWikiEn: Boolean(onion?.wikipediaEnUrl), hasWikiUr: Boolean(onion?.wikipediaUrUrl) });
      check('Live lookup Onion returns Allium cepa', Boolean(onion && /Allium\s+cepa/i.test(onion.scientificName)), JSON.stringify(onion?.scientificName));
      const neem = await lookupPlantOnline('Neem');
      console.log('  -> Neem lookup sample:', { commonNameEn: neem?.commonNameEn, commonNameUr: neem?.commonNameUr, scientificName: neem?.scientificName, family: neem?.family });
      check('Live lookup Neem returns Azadirachta', Boolean(neem && /Azadirachta/i.test(neem.scientificName)), JSON.stringify(neem?.scientificName));
      const rose = await lookupPlantOnline('Rose');
      console.log('  -> Rose lookup sample:', { commonNameEn: rose?.commonNameEn, commonNameUr: rose?.commonNameUr, scientificName: rose?.scientificName, family: rose?.family });
      check('Live lookup Rose returns Rosa', Boolean(rose && /Rosa/i.test(rose.scientificName)), JSON.stringify(rose?.scientificName));
    }

    console.log(`\nSmoke test summary: ${passed} checks passed.`);
  } finally {
    server.close();
    await pool.end().catch(() => {});
  }
}

main().catch((e) => { console.error(e); process.exit(1); });
