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
