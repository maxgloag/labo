import { defineConfig, devices } from '@playwright/test';

const port = process.env.PORT || 4173;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.js',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    // WebKit only runs the tests tagged @webkit (page loads cleanly, no horizontal overflow).
    { name: 'webkit', use: { ...devices['Desktop Safari'] }, grep: /@webkit/ },
  ],
  webServer: {
    command: 'node tests/server.mjs',
    url: baseURL,
    reuseExistingServer: false,
  },
});
