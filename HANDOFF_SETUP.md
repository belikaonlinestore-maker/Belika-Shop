# Belika Shop — Full Architecture & Migration Guide

Use this guide to run **Belika Shop** (Web Storefront + Express API + Expo Mobile App) locally, in Docker/Cloud Run, or after syncing to a new GitHub / AI Studio workspace.

---

## 1. Project Architecture

### Shared Domain (`shared/`)
- `shared/belikaDomain.ts` — Single source of truth for departments, branches, Ethiopian payment methods (`PAYMENT_CATALOG`), delivery rules, and domain types.

### Backend (`server.ts`, `serverDb.ts`, `serverAiRouter.ts`, `serverNotify.ts`, `serverCatalogSeed.ts`)
- Express server on port `3000` (`tsx server.ts` in dev with `vite.middlewares`, static `dist/` in production).
- SQLite persistence via `node:sqlite` (`serverDb.ts`).
- Server-side Gemini AI vision routing (`serverAiRouter.ts`) powered by Gemini (`GEMINI_API_KEY`).
- Transactional email & Telegram alerts (`serverNotify.ts`).
- Key routes:
  - `GET /api/health` → service & integration readiness
  - `GET /api/maps/config`, `/api/maps/reverse-geocode`, `/api/maps/places-autocomplete`, `/api/maps/place-details`
  - `POST /api/ai/analyze-garment` & `POST /api/ai/visual-search`
  - `POST /api/payments/chapa/initialize`, `POST /api/payments/verify`, `POST /api/payments/manual-verify`, `POST /api/payments/chapa/webhook`
  - `GET /api/export-project.zip` & `GET /api/export-expo.zip` (Owner Admin authenticated)

### Web Storefront & Admin Console (`src/`)
- `src/App.tsx` — Bilingual English + Amharic storefront, department switching, search/filters, wishlist, bag drawer, 2-step checkout, order tracking, and account hub.
- `src/components/StaffConsole.tsx` & `src/components/admin/*` — Modular Owner & Staff workspace (analytics dashboard, multi-photo AI studio & inventory upload, POS walk-in sales, orders & waitlist inbox, staff/permissions, and store settings).
- `src/components/CameraSearchModal.tsx` & `src/components/DeliveryAddressMap.tsx` — Visual search and Addis Ababa map picker.

### Mobile App (`expo/`)
- `expo/App.tsx`, `expo/app.json`, `expo/package.json`, and bundled `expo/assets/`.

---

## 2. Environment Variables (`.env.example`)
Configure secrets in your runtime environment (never commit `.env` files):
- `GEMINI_API_KEY` — Server-side Gemini AI key (AI auto-fill & camera search)
- `BELIKA_OWNER_EMAIL` / `BELIKA_OWNER_PASSWORD` / `BELIKA_ADMIN_PASSCODE` — Auto-bootstrap & recover the Owner Admin account on fresh deploys (prevents Web/Expo from asking to set up Owner as new)
- `GOOGLE_MAPS_API_KEY` — Google Maps Platform key (optional interactive map pin)
- `CHAPA_SECRET_KEY` / `CHAPA_WEBHOOK_SECRET` — Optional Chapa online payments
- `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` / `GMAIL_SMTP_USER` / `GMAIL_SMTP_APP_PASSWORD` — Optional notifications & email codes
- `R2_ACCOUNT_ID` / `R2_ACCESS_KEY_ID` / `R2_SECRET_ACCESS_KEY` / `R2_BUCKET` / `R2_PUBLIC_URL` — Optional Cloudflare R2 media storage (recommended for persistent product photos across redeploys)

---

## 3. Android Expo Go + Termux Setup (`~/belika/expo`)

```bash
rm -rf ~/belika && mkdir -p ~/belika/expo && cd ~/belika/expo
unzip -o /storage/emulated/0/Download/belika-expo-bundle.zip
npm install --no-audit --no-fund && npx expo start -c
```

For quick code-only updates after downloading `App.tsx` from the Owner Export modal:

```bash
cp -f /storage/emulated/0/Download/App.tsx ~/belika/expo/App.tsx 2>/dev/null || cp -f /storage/emulated/0/Download/App.tsx.txt ~/belika/expo/App.tsx
cd ~/belika/expo && npx expo start -c
```

---

## 4. `v2.4.0` Verification, CI & Production Checklist

- **Automated Checks (also run via `.github/workflows/ci.yml` on `push` & `pull_request`):**
  - `npm run lint` — TypeScript check across Web, Backend, and Shared domain
  - `npm test` — Backend security, checkout, stock, returns, promo, Maps proxy, media validation, and AES-256 backup tests
  - `npm run build` — Production Web & Chrome PWA build (`dist/`)
  - `npm run verify:expo` — Validates `expo/app.json`, `expo/eas.json`, Android/iOS IDs & permissions, icons/splash assets, version alignment, `expo/App.tsx` bundle resolution, and Expo TypeScript code errors
- **Optional Environment Flags (see `.env.example`):** `ALLOWED_ORIGINS`, `ALLOW_SOURCE_EXPORT`, `TRUST_PROXY_HOPS`, `ALLOW_DEMO_OTP`
- **Google Maps Browser Key:** Because `GET /api/maps/config` provides the public Maps SDK key to the browser map picker, restrict `GOOGLE_MAPS_API_KEY` by HTTP referrer (your production domain) and API scope in Google Cloud Console.
- **Persistent Storage:** Mount persistent volumes for the SQLite database (`DATA_DIR` / `DB_PATH`), encrypted backups (`.belika-backups`), and local `uploads/` (or configure Cloudflare R2 for product images).


---

## 4. `v2.4.0` Verification, CI & Production Checklist

- **Automated Checks (also run via `.github/workflows/ci.yml` on `push` & `pull_request`):**
  - `npm run lint` — TypeScript check across Web, Backend, and Shared domain
  - `npm test` — Backend security, checkout, stock, returns, promo, Maps proxy, media validation, and AES-256 backup tests
  - `npm run build` — Production Web & Chrome PWA build (`dist/`)
  - `npm run verify:expo` — Validates `expo/app.json`, `expo/eas.json`, Android/iOS IDs & permissions, icons/splash assets, version alignment, `expo/App.tsx` bundle resolution, and Expo TypeScript code errors
- **Optional Environment Flags (see `.env.example`):** `ALLOWED_ORIGINS`, `ALLOW_SOURCE_EXPORT`, `TRUST_PROXY_HOPS`, `ALLOW_DEMO_OTP`
- **Google Maps Browser Key:** Because `GET /api/maps/config` provides the public Maps SDK key to the browser map picker, restrict `GOOGLE_MAPS_API_KEY` by HTTP referrer (your production domain) and API scope in Google Cloud Console.
- **Persistent Storage:** Mount persistent volumes for the SQLite database (`DATA_DIR` / `DB_PATH`), encrypted backups (`.belika-backups`), and local `uploads/` (or configure Cloudflare R2 for product images).

