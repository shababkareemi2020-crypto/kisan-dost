/* =========================================================
   Kisan Dost - Full-App Bilingual Translator (English / اردو)
   Translates navigation, headings, buttons, labels, placeholders,
   and cards across ALL pages when switching EN <-> اردو
========================================================= */
(function () {
  const PHRASE_UR = {
    // Brand & Nav
    'KISAN DOST': 'کسان دوست',
    'Fasal Ka Saathi': 'فصل کا ساتھی',
    'Admin Console': 'ایڈمن کنسول',
    'Dashboard': 'ڈیش بورڈ',
    'My Crops': 'میری فصلیں',
    'Crop Doctor': 'کراپ ڈاکٹر',
    'Weather Alerts': 'موسم الرٹس',
    'Mandi & Sell': 'منڈی اور فروخت',
    'Transport': 'ٹرانسپورٹ',
    'Report': 'رپورٹ',
    'Reports': 'رپورٹس',
    'Profile & Voice': 'پروفائل اور وائس',
    'Admin Panel': 'ایڈمن پینل',
    'Need farming help? 🌾': 'کاشتکاری میں مدد چاہیے؟ 🌾',
    'Talk to Kisan Dost': 'کسان دوست سے بات کریں',
    'Home': 'ہوم',
    'Crops': 'فصلیں',
    'Doctor': 'ڈاکٹر',
    'Mandi': 'منڈی',
    'More': 'مزید',
    '🏠 Home & Learning Hub': '🏠 ہوم اور لرننگ ہب',
    '⛅ Weather Alerts': '⛅ موسم الرٹس',
    '🚚 Transport & Storage': '🚚 ٹرانسپورٹ اور گودام',
    '📝 Report & Cases': '📝 رپورٹ اور کیسز',
    '🎤 Profile & Voice': '🎤 پروفائل اور وائس',
    '🛡️ Admin Panel': '🛡️ ایڈمن پینل',
    '🚪 Log out': '🚪 لاگ آؤٹ',
    'Log out': 'لاگ آؤٹ',
    '← Back to App': '← ایپ پر واپس',

    // Login & Register (MewaStock-style)
    'Har Fasal, Aasan Hisaab.': 'ہر فصل، آسان حساب۔',
    'Welcome back': 'خوش آمدید',
    'Welcome back, farmer': 'خوش آمدید کسان بھائی',
    'Join Kisan Dost': 'کسان دوست میں شامل ہوں',
    'Sign in to continue to your farm workspace.': 'اپنے فارم ڈیش بورڈ میں لاگ ان کریں۔',
    'Create your account to start growing.': 'نیا کسان اکاؤنٹ بنا کر شروعات کریں۔',
    'Log in': 'لاگ ان',
    'Log in →': 'لاگ ان →',
    'Log in to Kisan Dost': 'کسان دوست میں لاگ ان کریں',
    'Create account': 'نیا اکاؤنٹ بنائیں',
    'Create Account': 'اکاؤنٹ بنائیں',
    'Mobile number or email': 'موبائل نمبر یا ای میل',
    'Mobile or Email': 'موبائل یا ای میل',
    'Password': 'پاس ورڈ',
    'Forgot password?': 'پاس ورڈ بھول گئے؟',
    'Remember me': 'مجھے یاد رکھیں',
    'Full Name': 'پورا نام',
    'Email Address': 'ای میل ایڈریس',
    'CNIC Number': 'شناختی کارڈ نمبر',
    'Mobile number': 'موبائل نمبر',
    '← Home & 10-Day Demo': '← ہوم اور 10 دن کا مفت ڈیمو',
    'New to Kisan Dost?': 'کسان دوست پر نئے ہیں؟',
    'Create your farmer account': 'اپنا کسان اکاؤنٹ بنائیں',
    'Kisan Dost · Rural Pakistan': 'کسان دوست · دیہی پاکستان',
    'Demo Login: demo@kisandost.pk / 12345678': 'ڈیمو لاگ ان: demo@kisandost.pk / 12345678',
    'Demo Farmer': 'ڈیمو کسان',

    // Dashboard
    "Here's what's happening across your farm today.": 'آج آپ کے فارم کی مکمل صورتحال دیکھیں۔',
    'FARM OVERVIEW': 'فارم کا خلاصہ',
    'Grow better with every decision.': 'ہر بہتر فیصلے سے زیادہ پیداوار حاصل کریں۔',
    'Your farm health, local weather and market signals — together in one simple place.': 'آپ کی فصل کی صحت، مقامی موسم اور منڈی کے حالات — سب ایک جگہ۔',
    '🌱 View my crops →': '🌱 میری فصلیں دیکھیں →',
    'Active crops': 'موجودہ فصلیں',
    'Farm area': 'فارم کا رقبہ',
    'Next activity': 'اگلی سرگرمی',
    'Saved crop records': 'محفوظ شدہ فصلیں',
    'No upcoming harvest': 'کوئی قریبی کٹائی نہیں',
    '🛠️ Your tools': '🛠️ آپ کے ٹولز',
    'View all →': 'سب دیکھیں →',
    'Manage your fields': 'اپنے کھیتوں کا ریکارڈ رکھیں',
    'Check crop health': 'فصل اور پودے کی صحت چیک کریں',
    'Plan and get updates': 'موسم کی تازہ صورتحال جانیں',
    'Buy or sell your produce': 'اپنی فصل خریدیں یا بیچیں',
    '⛅ Weather snapshot': '⛅ موسم کا خلاصہ',
    'Humidity': 'نمی',
    'Wind': 'ہوا',
    'Sunrise': 'طلوع آفتاب',
    'Sunset': 'غروب آفتاب',
    '📈 Mandi pulse': '📈 منڈی ریٹ',
    'View Market →': 'منڈی دیکھیں →',
    'Wheat:': 'گندم:',
    'Rice:': 'چاول:',
    'Clear': 'صاف آسمان',
    'Partly cloudy': 'جزوی ابر آلود',
    'Fog': 'دھند',
    'Rain': 'بارش',
    'Rain showers': 'ہلکی بارش',
    'Thunderstorm': 'آندھی اور طوفان',

    // My Crops
    'Track crop stages, field health and upcoming farm activities.': 'فصلوں کے مراحل، صحت اور آنے والے کام ٹریک کریں۔',
    'Your growing season': 'آپ کا کاشتکاری سیزن',
    '+ Add a crop': '+ نئی فصل شامل کریں',
    'Create a new crop record': 'نئی فصل کا ریکارڈ بنائیں',
    'Crop name': 'فصل کا نام',
    'Field / plot': 'کھیت / پلاٹ',
    'Area (acres)': 'رقبہ (ایکڑ)',
    'Sowing date': 'بوائی کی تاریخ',
    'Expected harvest': 'متوقع کٹائی',
    'Irrigation type': 'آبپاشی کا طریقہ',
    'Save crop record': 'فصل محفوظ کریں',
    'Select crop': 'فصل منتخب کریں',
    'Select type': 'قسم منتخب کریں',
    'Canal': 'نہری پانی',
    'Tube well': 'ٹیوب ویل',
    'Rain-fed': 'بارانی',
    'Wheat': 'گندم',
    'Rice': 'چاول',
    'Cotton': 'کپاس',
    'Maize': 'مکئی',
    'Onion (Piyaz)': 'پیاز',
    'Potato': 'آلو',
    'Tomato': 'ٹماٹر',
    'Sugarcane': 'گنا',
    'Mango': 'آم',
    'Vegetables': 'سبزیاں',
    'Other': 'دیگر',
    'Healthy': 'صحت مند',
    'Needs review': 'توجہ درکار',
    'Abhi koi crop nahi. Neeche form se add karein.': 'ابھی کوئی فصل شامل نہیں۔ نیچے فارم سے شامل کریں۔',

    // Crop Doctor
    'Crop & Plant Doctor 🔬': 'کراپ اور پلانٹ ڈاکٹر 🔬',
    'AI + LIVE INTERNET PLANT IDENTIFICATION': 'AI اور انٹرنیٹ سے پودے کی پہچان',
    '📷 Upload Photo': '📷 تصویر اپلوڈ کریں',
    '📸 Take Photo': '📸 کیمرے سے تصویر لیں',
    'Search Internet': 'انٹرنیٹ پر تلاش کریں',
    'Drop any plant photo here': 'کسی بھی پودے کی تصویر یہاں رکھیں',
    'Crops, leaves, flowers, vegetables (Max 5MB)': 'فصلیں، پتے، پھول اور سبزیاں (زیادہ سے زیادہ 5MB)',
    'Plant / Crop Analysis Result': 'پودے / فصل کے تجزیے کا نتیجہ',
    'Recent Scans': 'حالیہ سکینز',
    'Best Photo Tips': 'بہترین تصویر کے مشورے',
    'Use natural daylight and keep the leaf/flower in focus': 'قدرتی روشنی میں پتے یا پھول کی صاف تصویر لیں',
    'Capture close-up of spots, veins, or petals': 'دھبوں، رگوں یا پنکھڑیوں کی قریب سے تصویر کھینچیں',
    'Works for Onion, Wheat, Rice, Cotton, Neem, Rose, weeds & more': 'پیاز، گندم، چاول، کپاس، نیم، گلاب اور ہر پودے کے لیے',
    'Switch between English & اردو anytime at top right': 'کسی بھی وقت اوپر سے انگریزی یا اردو منتخب کریں',
    'No scans yet. Upload a photo or search a plant above!': 'ابھی کوئی سکین موجود نہیں۔ اوپر تصویر اپلوڈ کریں یا نام تلاش کریں!',

    // Weather
    'Weather & Field Alerts': 'موسم اور فیلڈ الرٹس',
    'Plan farm activities around reliable local weather signals.': 'مقامی موسم کے مطابق زرعی کاموں کی منصوبہ بندی کریں۔',
    'FIELD CONDITIONS': 'مقامی موسم کی صورتحال',
    'Rain chance': 'بارش کا امکان',
    'UV index': 'یو وی انڈیکس',
    'FIELD ADVISORY': 'زرعی مشورہ',
    "TODAY'S SUGGESTION": 'آج کا مشورہ',
    'Early morning': 'صبح سویرے',
    'A cooler window may be more comfortable for field inspections and spraying.': 'معائنے اور سپرے کے لیے ٹھنڈا وقت زیادہ بہتر ہے۔',
    'Precaution recommended': 'احتیاطی تدابیر دیکھیں',
    'View 7-day forecast': '7 دن کی پیشگوئی دیکھیں',
    'Low rain chance today': 'آج بارش کا امکان کم ہے',
    'Rain expected: spray aur irrigation delay karein': 'بارش متوقع ہے: سپرے اور آبپاشی مؤخر کریں',
    'Today': 'آج',

    // Mandi
    'Compare produce rates and manage your selling activities.': 'منڈی کے نرخوں کا موازنہ کریں اور اپنی فصل فروخت کریں۔',
    '+ Post new produce': '+ نئی فصل لگائیں',
    'Wheat (40kg)': 'گندم (40 کلو)',
    'Rice (40kg)': 'چاول (40 کلو)',
    'Cotton (40kg)': 'کپاس (40 کلو)',
    'per 40kg bag': 'فی 40 کلو بوری',
    'Sell your harvest': 'اپنی فصل فروخت کریں',
    'Crop type': 'فصل کی قسم',
    'Quantity (in kg)': 'مقدار (کلو گرام)',
    'Expected price (per kg)': 'متوقع قیمت (فی کلو)',
    'Publish your listing': 'اشتہار شائع کریں',
    'Recent listings near you': 'قریبی حالیہ اشتہارات',
    'Koi listing nahi mili.': 'کوئی لسٹنگ نہیں ملی۔',

    // Transport
    'Transport & Storage': 'ٹرانسپورٹ اور گودام',
    'Move and store your produce safely.': 'اپنی فصل محفوظ طریقے سے منتقل اور ذخیرہ کریں۔',
    'From farm gate to market': 'کھیت سے منڈی تک',
    'Request a vehicle to haul your harvest vehicle and route.': 'فصل منڈی پہنچانے کے لیے گاڑی بک کریں۔',
    'Pickup location': 'اٹھانے کی جگہ',
    'Destination': 'منزل / منڈی',
    'Load (kg)': 'وزن (کلو گرام)',
    'Find transport': 'ٹرانسپورٹ طلب کریں',
    'Protect quality after harvest': 'کٹائی کے بعد معیار کی حفاظت',
    'Explore nearby warehouses and cold storage facilities.': 'قریبی گودام اور کولڈ اسٹوریج تلاش کریں۔',
    'Commodity': 'فصل / جنس',
    'Storage duration': 'مدت',
    'Capacity needed': 'ضروری گنجائش',
    'Find storage': 'اسٹوریج طلب کریں',
    'Recent requests': 'حالیہ درخواستیں',
    'Abhi koi request nahi.': 'ابھی کوئی درخواست موجود نہیں۔',

    // Report
    'Report & Case Tracking': 'رپورٹ اور کیس ٹریکنگ',
    'Raise a concern and follow every update in one place.': 'مسئلہ رپورٹ کریں اور تازہ اپ ڈیٹس ٹریک کریں۔',
    'Tell us what happened': 'اپنا مسئلہ بیان کریں',
    'Issue category': 'مسئلے کی قسم',
    'Farm location': 'فارم کی جگہ',
    'Incident date': 'واقعہ کی تاریخ',
    'Description': 'تفصیل',
    '+ Add photos or documents': '+ تصویر یا دستاویز شامل کریں',
    'Upload evidence that helps our team.': 'ثبوت کے طور پر تصویر اپلوڈ کریں۔',
    'Submit incident': 'رپورٹ جمع کروائیں',
    'Under review': 'زیر جائزہ',
    'Report received': 'رپورٹ موصول ہو گئی',
    'Your report has been logged.': 'آپ کی رپورٹ درج کر لی گئی ہے۔',
    'Review in progress': 'جائزہ جاری ہے',
    'The support team is checking details.': 'ٹیم تفصیلات کی جانچ کر رہی ہے۔',
    'Resolution update': 'حل کی اپ ڈیٹ',
    'You will see the next update here.': 'اگلی اپ ڈیٹ یہاں نظر آئے گی۔',
    'Our support team can guide you through the reporting process.': 'ہماری سپورٹ ٹیم آپ کی رہنمائی کرے گی۔',
    'Contact support': 'سپورٹ سے رابطہ کریں',

    // Profile & AI Chat
    'Profile & Voice Assistant': 'پروفائل اور وائس اسسٹنٹ',
    'Manage your account and interact with Kisan Dost.': 'اپنا اکاؤنٹ سنبھالیں اور کسان دوست سے بات کریں۔',
    'Account Details': 'اکاؤنٹ کی تفصیلات',
    'Mobile Number': 'موبائل نمبر',
    'Province': 'صوبہ',
    'Area / District': 'علاقہ / ضلع',
    'Farm Size': 'فارم کا رقبہ',
    'Save profile': 'پروفائل محفوظ کریں',
    'Select Province': 'صوبہ منتخب کریں',
    'Select Province First': 'پہلے صوبہ منتخب کریں',
    'Select Area / District': 'علاقہ / ضلع منتخب کریں',
    'Language & Notifications': 'زبان اور اطلاعات',
    'Choose how you want to receive farm alerts.': 'اپنی پسند کی زبان منتخب کریں۔',
    'English selected': 'انگریزی منتخب',
    'KISAN AI CHAT & VOICE': 'کسان AI چیٹ اور وائس',
    'Ask Kisan Dost AI': 'کسان دوست AI سے پوچھیں',
    'Chat or speak naturally in Urdu, Roman Urdu, or English.': 'اردو، رومن اردو یا انگریزی میں بول کر یا لکھ کر پوچھیں۔',
    'Tap to start listening': 'بولنے کے لیے مائیک دبائیں',
    'SAMPLE PROMPTS': 'مثالی سوالات',
    'Send': 'بھیجیں',
    '🗑 Clear Chat': '🗑 چیٹ صاف کریں',

    // Admin Panel
    'Admin Panel 🛡️': 'ایڈمن پینل 🛡️',
    'Manage registered farmers, reports, transport requests, mandi listings & AI scans.': 'کسانوں، 10 دن کے ڈیموز، رپورٹس، ٹرانسپورٹ اور منڈی کا انتظام کریں۔',
    'Registered Users': 'رجسٹرڈ صارفین',
    '10-Day Demos': '10 دن کے ڈیموز',
    'Crops Saved': 'محفوظ فصلیں',
    'Doctor Scans': 'ڈاکٹر سکینز',
    'Mandi Listings': 'منڈی اشتہارات',
    'Transport Req.': 'ٹرانسپورٹ درخواستیں',
    'Storage Req.': 'اسٹوریج درخواستیں',
    '🎁 Demo Bookings': '🎁 ڈیمو بکنگز',
    '👥 Users': '👥 صارفین',
    '📝 Reports': '📝 رپورٹس',
    '🚚 Transport': '🚚 ٹرانسپورٹ',
    '🏢 Storage': '🏢 اسٹوریج',
    '🏪 Mandi': '🏪 منڈی',
    '🔬 Doctor Scans': '🔬 ڈاکٹر سکینز'
  };

  const PLACEHOLDER_UR = {
    'Search anything...': 'کچھ بھی تلاش کریں...',
    'Search anything': 'کچھ بھی تلاش کریں...',
    'e.g. 03001234567': 'مثلاً 03001234567',
    'Enter your password': 'اپنا پاس ورڈ لکھیں',
    'Enter password': 'پاس ورڈ لکھیں',
    'e.g. Muhammad Ali': 'مثلاً محمد علی',
    'abc@gmail.com': 'you@example.com',
    'e.g. 3520212345678': 'مثلاً 3520212345678',
    'Min 8 characters': 'کم از کم 8 حروف',
    'e.g. Field A': 'مثلاً کھیت A',
    'Enter area': 'رقبہ درج کریں',
    'Search produce, e.g. Wheat, Rice': 'فصل تلاش کریں، مثلاً گندم، چاول',
    'District, e.g. Lahore': 'ضلع، مثلاً لاہور',
    'e.g. 500': 'مثلاً 500',
    'e.g. 75': 'مثلاً 75',
    'Farm village': 'گاؤں کا نام',
    'Select market': 'منڈی کا نام',
    'Enter quantity': 'مقدار لکھیں',
    'e.g. 3 months': 'مثلاً 3 ماہ',
    'e.g. 500 kg': 'مثلاً 500 کلو',
    'Village, district': 'گاؤں، ضلع',
    'Briefly explain the issue': 'مسئلہ مختصر بیان کریں',
    'Or search any plant/crop/flower (e.g. Onion, Rose, Neem, Aloe Vera)...': 'یا کسی بھی پودے/پھول کا نام لکھیں (مثلاً Onion, Rose, Neem)...',
    'Ask anything (e.g. Multan rain? Wheat tips? Onion scientific name?)': 'کچھ بھی پوچھیں (مثلاً ملتان موسم؟ گندم کی کاشت؟ پیاز کا سائنسی نام؟)'
  };

  function getLang() {
    return localStorage.getItem('kd_lang') === 'ur' ? 'ur' : 'en';
  }
  function setLang(l) {
    localStorage.setItem('kd_lang', l === 'ur' ? 'ur' : 'en');
  }

  // Remember original English text on text nodes & placeholders so toggling back to EN is 100% lossless!
  const originalTextMap = new WeakMap();
  const originalPhMap = new WeakMap();

  function applyTranslations(lang) {
    const isUr = lang === 'ur';
    document.documentElement.lang = isUr ? 'ur' : 'en';
    document.body.classList.toggle('kd-rtl-global', isUr);
    document.body.dir = isUr ? 'rtl' : 'ltr';

    // Walk text nodes safely (skip scripts/styles/chat messages)
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        const p = node.parentElement;
        if (!p) return NodeFilter.FILTER_REJECT;
        const tag = p.tagName;
        if (['SCRIPT', 'STYLE', 'TEXTAREA', 'NOSCRIPT'].includes(tag)) return NodeFilter.FILTER_REJECT;
        if (p.closest('.kd-chat-box') || p.closest('#doctorResultCard .plant-hero-meta') || p.closest('.kd-lang-dropdown') || p.hasAttribute('data-en')) return NodeFilter.FILTER_REJECT;
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const nodes = [];
    let cur;
    while ((cur = walker.nextNode())) nodes.push(cur);

    for (const node of nodes) {
      if (!originalTextMap.has(node)) {
        originalTextMap.set(node, node.nodeValue);
      }
      const orig = originalTextMap.get(node);
      const trimmed = orig.trim();
      if (isUr) {
        if (PHRASE_UR[trimmed]) {
          const lead = orig.match(/^\s*/)[0];
          const trail = orig.match(/\s*$/)[0];
          node.nodeValue = lead + PHRASE_UR[trimmed] + trail;
        }
      } else {
        node.nodeValue = orig;
      }
    }

    // Placeholders
    document.querySelectorAll('input[placeholder], textarea[placeholder]').forEach((el) => {
      if (!originalPhMap.has(el)) originalPhMap.set(el, el.getAttribute('placeholder'));
      const orig = originalPhMap.get(el);
      el.setAttribute('placeholder', isUr && PLACEHOLDER_UR[orig] ? PLACEHOLDER_UR[orig] : orig);
    });

    // Update all dropdown pills
    document.querySelectorAll('.kd-lang-select-btn').forEach((btn) => {
      btn.textContent = isUr ? '🌐 اردو ▾' : '🌐 English ▾';
    });
  }

  function createLanguageDropdown(variant = 'light') {
    const wrap = document.createElement('div');
    wrap.className = 'kd-lang-dropdown' + (variant === 'glass' ? ' glass' : '');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kd-lang-select-btn';
    btn.setAttribute('aria-label', 'Switch Language');
    btn.textContent = getLang() === 'ur' ? '🌐 اردو ▾' : '🌐 English ▾';

    const menu = document.createElement('div');
    menu.className = 'kd-lang-menu';

    const optEn = document.createElement('button');
    optEn.type = 'button';
    optEn.textContent = '🇬🇧 English';
    const optUr = document.createElement('button');
    optUr.type = 'button';
    optUr.textContent = '🇵🇰 اردو (Urdu)';

    const pick = (lang) => {
      setLang(lang);
      menu.classList.remove('open');
      applyTranslations(lang);
      window.dispatchEvent(new CustomEvent('kd:langchange', { detail: { lang } }));
    };
    optEn.onclick = () => pick('en');
    optUr.onclick = () => pick('ur');
    btn.onclick = (e) => { e.stopPropagation(); menu.classList.toggle('open'); };
    document.addEventListener('click', (e) => {
      if (!wrap.contains(e.target)) menu.classList.remove('open');
    });

    menu.append(optEn, optUr);
    wrap.append(btn, menu);
    return wrap;
  }

  window.KDI18N = {
    getLang,
    setLang,
    apply: (lang) => applyTranslations(lang || getLang()),
    createDropdown: createLanguageDropdown,
    dict: PHRASE_UR
  };

  document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => applyTranslations(getLang()), 40);
  });
})();
