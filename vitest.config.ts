import { defineConfig } from 'vitest/config';

export default defineConfig({
  envDir: './tests/.no-env',
  test: {
    environment: 'node',
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
