# Kisan Dost — Full Stack Web + Mobile App

Smart digital farming companion for Pakistani farmers (**English & اردو**).

## ✨ What's Included (v1.1)
- **AI + Live Internet Crop & Plant Doctor (`05_crop_doctor.html`)**
  - Upload **any** crop, vegetable (e.g. Onion/Piyaz), fruit, random leaf (*patta*), flower, or herb photo — OR search by name.
  - Returns **Common Name (EN & Urdu)**, **Scientific Name**, **Family**, **World Distribution**, **Pakistan Cultivation**, **Medicinal Uses & Medicines Made From It**, **Plant Health / Possible Issues**, **Care Steps**, and **live Wikipedia links**.
  - Instant **English / اردو (RTL)** switch button.
  - Uses **Gemini Vision AI** (`GEMINI_API_KEY` — free tier!) for photo recognition + live **Wikipedia EN/UR & iNaturalist** lookup (works even with no API key for name search!).
- **Kisan Dost AI Chat & Fixed Voice Assistant (`10_profile.html`)**
  - Full **multi-turn AI Chat UI** (ChatGPT/Gemini style bubbles, persistent history, Clear Chat, Mute/Unmute voice reply, clickable quick links).
  - Answers the **exact question asked** in **Urdu, Roman Urdu, or English** using **Gemini AI** (when `GEMINI_API_KEY` is set) — and even **without an API key** answers live city weather, Pakistani crop/fertilizer/pest/irrigation guides, and live Wikipedia/Wikidata plant queries!
  - Fixes `mic error: network` with proper error diagnostics, **automatic MediaRecorder backup transcription** (`/api/voice/transcribe`), **English (`en-PK`) / Urdu (`ur-PK`)** voice switch, and direct chat input.
- **Protected Admin Panel (`/admin.html`)**
  - Single integrated web app, separate protected route (`/admin.html`).
  - Manage **Users & Roles**, **Reports** (`Pending` → `Under Review` → `Resolved` with admin notes), **Transport/Storage** (`Pending` → `Confirmed` → `Rejected`), **Mandi Listings**, and **Crop Doctor Scans**.
- **Mobile App Ready (PWA + Android APK)**
  - Responsive mobile bottom navigation bar & "More" menu on every screen.
  - Installable **Progressive Web App (PWA)** (`manifest.json`, `sw.js`, `icon.svg`) — works immediately on Android & iOS via Chrome/Safari → *"Add to Home Screen / Install App"*.
  - Ready-to-build **Capacitor Android APK** workflow (`.github/workflows/build-android.yml`) — builds a real downloadable `app-debug.apk` directly on GitHub Actions!

## 🚀 Local Setup
1. Open `backend/.env.example`, copy it to `backend/.env`, and fill in:
   - MySQL details (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`)
   - `JWT_SECRET` (long random string)
   - `GEMINI_API_KEY` (get free key from https://aistudio.google.com/apikey)
   - Optional `ADMIN_EMAIL` & `ADMIN_PASSWORD` (auto-creates your Admin account on startup!)
2. Run:
   ```bash
   cd backend
   npm install
   npm start
   ```
3. Open `http://localhost:5000` (Farmer App) and `http://localhost:5000/admin.html` (Admin Panel).
   Tables are created **automatically** on server startup!

## ☁️ Online Deployment (Render + Free Cloud MySQL)
1. Push this repo to **GitHub**.
2. Create a free cloud MySQL database on **Aiven** or **TiDB Cloud Serverless**.
3. Go to **Render.com** → New → **Blueprint** (auto-reads `render.yaml`) or **Web Service** (`rootDir: backend`, `npm install`, `npm start`).
4. Set environment variables: `DATABASE_URL` (or `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL=true`), `GEMINI_API_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
5. Deploy! Open your live HTTPS URL on mobile Chrome → **Install App** (or trigger the APK build below).

## 📱 Build Real Android APK (No Android Studio Needed!)
1. Push this repository to GitHub.
2. Open your repo on GitHub → **Actions** tab → **Build Android APK** → **Run workflow**.
3. Enter your live HTTPS URL (e.g. `https://kisan-dost.onrender.com`).
4. When the workflow finishes (green check), download **`Kisan-Dost-Android-APK`** zip and install `app-debug.apk` on any Android phone!
