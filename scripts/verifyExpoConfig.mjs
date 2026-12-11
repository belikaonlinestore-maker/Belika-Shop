#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const rootDir = process.cwd();
const expoDir = path.join(rootDir, 'expo');

const errors = [];
const warnings = [];
const checks = [];

function pass(label) {
  checks.push(`PASS: ${label}`);
}
function fail(label) {
  errors.push(label);
  checks.push(`FAIL: ${label}`);
}
function warn(label) {
  warnings.push(label);
  checks.push(`WARN: ${label}`);
}

function readJson(filePath, label) {
  if (!fs.existsSync(filePath)) {
    fail(`Missing ${label} (${path.relative(rootDir, filePath)})`);
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch (err) {
    fail(`Invalid JSON in ${label}: ${err.message}`);
    return null;
  }
}

// 1. Validate core Expo files
const appJson = readJson(path.join(expoDir, 'app.json'), 'expo/app.json');
const expoPkg = readJson(path.join(expoDir, 'package.json'), 'expo/package.json');
const rootPkg = readJson(path.join(rootDir, 'package.json'), 'package.json');
const easJson = readJson(path.join(expoDir, 'eas.json'), 'expo/eas.json');

if (fs.existsSync(path.join(expoDir, 'metro.config.js'))) {
  pass('expo/metro.config.js present');
} else {
  fail('Missing expo/metro.config.js');
}

// 2. Validate app.json required Android & iOS fields and asset files
if (appJson?.expo) {
  const cfg = appJson.expo;
  if (!cfg.name || !cfg.slug || !cfg.version) {
    fail('expo/app.json missing name, slug, or version');
  } else {
    pass(`expo/app.json metadata (${cfg.name} / ${cfg.slug} v${cfg.version})`);
  }

  if (rootPkg?.version && expoPkg?.version) {
    if (cfg.version === expoPkg.version && cfg.version === rootPkg.version) {
      pass(`Consistent version ${cfg.version} across package.json, expo/package.json, and expo/app.json`);
    } else {
      fail(
        `Version mismatch: root=${rootPkg.version}, expo/package.json=${expoPkg.version}, expo/app.json=${cfg.version}`,
      );
    }
  }

  // Android config
  if (cfg.android?.package && /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/i.test(cfg.android.package)) {
    pass(`Android package valid (${cfg.android.package}, versionCode=${cfg.android.versionCode ?? 'unset'})`);
  } else {
    fail('expo/app.json missing valid android.package');
  }

  const androidPerms = Array.isArray(cfg.android?.permissions) ? cfg.android.permissions : [];
  if (
    androidPerms.includes('android.permission.CAMERA') &&
    androidPerms.includes('android.permission.READ_MEDIA_IMAGES') &&
    androidPerms.includes('android.permission.READ_EXTERNAL_STORAGE')
  ) {
    pass('Android camera & media permissions declared');
  } else {
    fail('expo/app.json missing required Android CAMERA, READ_MEDIA_IMAGES, or READ_EXTERNAL_STORAGE permissions');
  }

  if (
    androidPerms.includes('android.permission.ACCESS_FINE_LOCATION') &&
    androidPerms.includes('android.permission.ACCESS_COARSE_LOCATION')
  ) {
    pass('Android location permissions declared');
  } else {
    fail('expo/app.json missing required Android ACCESS_FINE_LOCATION or ACCESS_COARSE_LOCATION permissions');
  }

  // iOS config
  if (cfg.ios?.bundleIdentifier && /^[a-z][a-z0-9-]*(\.[a-z0-9-]+)+$/i.test(cfg.ios.bundleIdentifier)) {
    pass(`iOS bundleIdentifier valid (${cfg.ios.bundleIdentifier}, buildNumber=${cfg.ios.buildNumber ?? 'unset'})`);
  } else {
    fail('expo/app.json missing valid ios.bundleIdentifier');
  }

  if (
    cfg.ios?.infoPlist?.NSCameraUsageDescription &&
    cfg.ios?.infoPlist?.NSPhotoLibraryUsageDescription &&
    cfg.ios?.infoPlist?.NSLocationWhenInUseUsageDescription
  ) {
    pass('iOS Info.plist camera, photo & location usage descriptions declared');
  } else {
    fail('expo/app.json missing iOS camera, photo, or location usage description');
  }

  // Assets referenced in app.json (supports legacy splash.image and SDK 58 expo-splash-screen plugin)
  const splashPluginEntry = Array.isArray(cfg.plugins)
    ? cfg.plugins.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen')
    : null;
  const splashImage = cfg.splash?.image || splashPluginEntry?.[1]?.image;

  const assetRefs = [
    ['icon', cfg.icon],
    ['splash.image', splashImage],
    ['android.adaptiveIcon.foregroundImage', cfg.android?.adaptiveIcon?.foregroundImage],
  ];
  for (const [field, rel] of assetRefs) {
    if (!rel) {
      fail(`expo/app.json missing ${field}`);
      continue;
    }
    const full = path.resolve(expoDir, rel);
    if (fs.existsSync(full) && fs.statSync(full).size > 0) {
      pass(`Asset exists for ${field} (${rel})`);
    } else {
      fail(`Missing or empty asset for ${field}: ${rel}`);
    }
  }

  // WebView shell dependencies
  const expoDeps = expoPkg?.dependencies || {};
  if (expoDeps['react-native-webview'] && expoDeps['react-native-safe-area-context']) {
    pass('WebView shell dependencies configured (react-native-webview, react-native-safe-area-context)');
  } else {
    fail('expo/package.json missing react-native-webview or react-native-safe-area-context');
  }
}

// 3. Validate eas.json profiles
if (easJson?.build) {
  const profiles = Object.keys(easJson.build);
  if (profiles.includes('preview') && easJson.build.preview?.android?.buildType === 'apk') {
    pass(`expo/eas.json profiles valid (${profiles.join(', ')}; preview=apk)`);
  } else {
    warn(`expo/eas.json present (${profiles.join(', ')}) — preview android buildType is not "apk"`);
  }
}

function resolveBin(name) {
  const ext = process.platform === 'win32' ? '.cmd' : '';
  return path.join(rootDir, 'node_modules', '.bin', `${name}${ext}`);
}

const isWin = process.platform === 'win32';

// 4. Verify shared domain import works & esbuild bundles expo/App.tsx cleanly
const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'belika-expo-check-'));
try {
  const esbuildBin = resolveBin('esbuild');
  if (!fs.existsSync(esbuildBin)) {
    warn('esbuild binary not found in node_modules/.bin; skipping bundle resolution check');
  } else {
    const externals = [
      'react',
      'react-native',
      'react-native-safe-area-context',
      'react-native-webview',
      '@react-native-async-storage/async-storage',
      'expo-splash-screen',
      'expo-status-bar',
      'expo',
    ];
    const args = [
      path.join(expoDir, 'App.tsx'),
      '--bundle',
      '--platform=neutral',
      '--format=esm',
      `--outdir=${tmpOut}`,
      '--loader:.jpg=file',
      '--loader:.jpeg=file',
      '--loader:.png=file',
      '--loader:.webp=file',
      ...externals.map((pkg) => `--external:${pkg}`),
    ];
    execFileSync(esbuildBin, args, { stdio: 'pipe', encoding: 'utf8', shell: isWin });
    pass('esbuild bundled expo/App.tsx WebView shell cleanly');
  }
} catch (err) {
  const stderr = (err.stderr || err.message || '').toString().trim();
  fail(`esbuild failed on expo/App.tsx:\n${stderr.slice(0, 1200)}`);
} finally {
  fs.rmSync(tmpOut, { recursive: true, force: true });
}

// 5. TypeScript check on expo/tsconfig.json
// When expo/node_modules is absent (root-only CI/container), ignore TS2307 strictly for
// React Native / Expo peer packages and fail on ANY real type/import/runtime error.
const tscBin = resolveBin('tsc');
const hasExpoNodeModules = fs.existsSync(path.join(expoDir, 'node_modules'));
const allowedMissingModules = new Set([
  'react-native',
  'react-native-safe-area-context',
  'react-native-webview',
  '@react-native-async-storage/async-storage',
  'expo-splash-screen',
  'expo-status-bar',
  'expo',
  'expo/tsconfig.base',
]);

if (!fs.existsSync(tscBin)) {
  warn('tsc binary not found in node_modules/.bin; skipping Expo TypeScript check');
} else {
  let tscOutput = '';
  let exitCode = 0;
  try {
    tscOutput = execFileSync(tscBin, ['-p', path.join(expoDir, 'tsconfig.json'), '--noEmit', '--pretty', 'false'], {
      stdio: 'pipe',
      encoding: 'utf8',
      shell: isWin,
    });
  } catch (err) {
    exitCode = err.status ?? 1;
    tscOutput = `${err.stdout || ''}\n${err.stderr || ''}`;
  }

  const lines = tscOutput
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /error TS\d+:/.test(l));

  const realErrors = [];
  let skippedPeerErrors = 0;

  for (const line of lines) {
    if (!hasExpoNodeModules && line.includes('error TS2307:')) {
      const m = line.match(/Cannot find module '([^']+)'/);
      if (m && allowedMissingModules.has(m[1])) {
        skippedPeerErrors++;
        continue;
      }
    }
    if (!hasExpoNodeModules && line.includes('error TS6053:') && line.includes('expo/tsconfig.base')) {
      skippedPeerErrors++;
      continue;
    }
    realErrors.push(line);
  }

  if (realErrors.length === 0) {
    if (skippedPeerErrors > 0) {
      pass(
        `Expo TypeScript check: 0 code errors (${skippedPeerErrors} TS2307 peer imports skipped because expo/node_modules is not installed)`,
      );
    } else if (exitCode === 0) {
      pass('Expo TypeScript check: 0 errors');
    } else {
      fail(`Expo TypeScript exited with code ${exitCode}:\n${tscOutput.trim().slice(0, 1200)}`);
    }
  } else {
    fail(`Expo TypeScript found ${realErrors.length} error(s):\n${realErrors.slice(0, 25).join('\n')}`);
  }
}

console.log('=== BELIKA EXPO CONFIG & CODE VALIDATION ===');
for (const c of checks) {
  console.log(c);
}
if (errors.length > 0) {
  console.error(`\nFAILED with ${errors.length} error(s), ${warnings.length} warning(s).`);
  process.exit(1);
}
console.log(`\nALL CHECKS PASSED (${warnings.length} warning(s)).`);
