import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  workers: 2,
  retries: 0,
  reporter: 'list',
  use: { baseURL: 'http://localhost:3000', trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop-edge', use: { ...devices['Desktop Edge'], channel: 'msedge' } },
    { name: 'mobile-edge', use: { ...devices['Pixel 5'], browserName: 'chromium', channel: 'msedge' } },
  ],
  webServer: {
    command: 'npm run start -- --port 3000',
    url: 'http://localhost:3000',
    env: { VC_UI_TEST_MODE: '1' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
