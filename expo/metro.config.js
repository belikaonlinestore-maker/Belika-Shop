const fs = require('fs');
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const sharedRoot = path.resolve(projectRoot, '../shared');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(projectRoot);

// Allow Expo / EAS builds inside the monorepo to import ../shared/belikaDomain.ts directly.
// Standalone ZIP exports place a bundled copy at ./src/shared/belikaDomain.ts and skip this folder.
if (fs.existsSync(sharedRoot)) {
  config.watchFolders = Array.from(new Set([...(config.watchFolders || []), sharedRoot]));
}

config.resolver = config.resolver || {};
config.resolver.nodeModulesPaths = Array.from(
  new Set([...(config.resolver.nodeModulesPaths || []), path.resolve(projectRoot, 'node_modules')]),
);

module.exports = config;
