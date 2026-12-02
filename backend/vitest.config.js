import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globalSetup: ['./tests/setup/global-setup.js'],
    // Test files share one MongoDB server (each file gets its own database), so run files
    // one after another to keep timings predictable on small CI machines.
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
    env: {
      NODE_ENV: 'test',
      // Placeholder only: each test file connects to its own database on the test server.
      MONGODB_URI: 'mongodb://127.0.0.1:27017/placeholder',
      MONGODB_AUTO_INDEX: 'false',
      JWT_ACCESS_SECRET: 'test-access-secret-with-enough-length-123',
      JWT_ACCESS_EXPIRES_IN: '15m',
      BCRYPT_SALT_ROUNDS: '4',
      PUBLIC_BASE_URL: 'http://localhost:3000',
      MAIL_TRANSPORT: 'json',
      RATE_LIMIT_ENABLED: 'false',
      ROBOFLOW_API_KEY: 'test-roboflow-key',
      CLOUDINARY_CLOUD_NAME: 'test-cloud',
      CLOUDINARY_API_KEY: 'test-key',
      CLOUDINARY_API_SECRET: 'test-secret',
      ENABLE_LEGACY_ROUTES: 'true',
      LEGACY_TOKEN_PREFIX: 'Legacy__',
      // Most suites read the refresh token from the body; tests/integration/web-auth.test.js
      // switches to the production default ("cookie") and covers the browser flow.
      REFRESH_TOKEN_TRANSPORT: 'both',
      ROBOFLOW_MOCK_DELAY_MS: '0',
    },
    coverage: {
      provider: 'v8',
      include: ['src/**/*.js'],
      exclude: ['src/server.js', 'src/docs/**'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { lines: 85, functions: 85, branches: 75, statements: 85 },
    },
  },
});
