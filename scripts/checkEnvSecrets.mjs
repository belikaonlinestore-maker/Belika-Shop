#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';

const envFile = path.resolve(process.cwd(), '.env');
const fileVars = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const k = trimmed.slice(0, eq).trim();
      const v = trimmed.slice(eq + 1).trim();
      if (v) fileVars[k] = true;
    }
  }
}

const isSet = (name) => Boolean((process.env[name] || '').trim() || fileVars[name]);

const CHECKS = [
  { label: 'GEMINI_API_KEY', keys: ['GEMINI_API_KEY'] },
  { label: 'BELIKA_OWNER_EMAIL', keys: ['BELIKA_OWNER_EMAIL'] },
  { label: 'BELIKA_OWNER_PASSWORD', keys: ['BELIKA_OWNER_PASSWORD'] },
  { label: 'BELIKA_ADMIN_PASSCODE', keys: ['BELIKA_ADMIN_PASSCODE'] },
  { label: 'BELIKA_BACKUP_KEY', keys: ['BELIKA_BACKUP_KEY', 'BELIKA_BACKUP_KEY_FILE'] },
  { label: 'SUPABASE_URL (legacy: R2_PUBLIC_URL/R2_ACCOUNT_ID)', keys: ['SUPABASE_URL', 'SUPABASE_PUBLIC_URL', 'SUPABASE_S3_ENDPOINT', 'R2_PUBLIC_URL', 'R2_ENDPOINT', 'R2_ACCOUNT_ID'] },
  { label: 'SUPABASE_SERVICE_ROLE_KEY (legacy: R2_SECRET_ACCESS_KEY)', keys: ['SUPABASE_SERVICE_ROLE_KEY', 'SUPABASE_S3_SECRET_ACCESS_KEY', 'R2_SECRET_ACCESS_KEY'] },
  { label: 'SUPABASE_STORAGE_BUCKET (default: belika-media)', keys: ['SUPABASE_STORAGE_BUCKET', 'R2_BUCKET'], hasDefault: true },
  { label: 'SUPABASE_BACKUP_BUCKET (default: belika-private)', keys: ['SUPABASE_BACKUP_BUCKET'], hasDefault: true },
  { label: 'CHAPA_SECRET_KEY', keys: ['CHAPA_SECRET_KEY'] },
  { label: 'CHAPA_WEBHOOK_SECRET', keys: ['CHAPA_WEBHOOK_SECRET'] },
  { label: 'GMAIL_SMTP_USER', keys: ['GMAIL_SMTP_USER'] },
  { label: 'GMAIL_SMTP_APP_PASSWORD', keys: ['GMAIL_SMTP_APP_PASSWORD'] },
  { label: 'GOOGLE_MAPS_API_KEY / VITE_GOOGLE_MAPS_API_KEY', keys: ['GOOGLE_MAPS_API_KEY', 'VITE_GOOGLE_MAPS_API_KEY'] },
  { label: 'TELEGRAM_BOT_TOKEN', keys: ['TELEGRAM_BOT_TOKEN'] },
  { label: 'TELEGRAM_CHAT_ID', keys: ['TELEGRAM_CHAT_ID'] },
];

console.log('=== BELIKA ENVIRONMENT SECRET PRESENCE CHECK ===');
for (const item of CHECKS) {
  const found = item.keys.some(isSet) || Boolean(item.hasDefault);
  console.log(`${item.label.padEnd(54)} : ${found ? 'AVAILABLE' : 'MISSING'}`);
}
