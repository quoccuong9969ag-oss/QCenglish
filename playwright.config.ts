import { defineConfig, devices } from '@playwright/test';

// Đặt QCE_CHROMIUM khi máy đã có sẵn Chromium và không tải được bản của Playwright.
const executablePath = process.env.QCE_CHROMIUM;

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173/QCenglish/', serviceWorkers: 'block', locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' },
  webServer: { command: 'npm run preview', url: 'http://localhost:4173/QCenglish/', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath } } },
    { name: 'firefox', use: devices['Desktop Firefox'] },
    { name: 'webkit', use: devices['Desktop Safari'] },
    { name: 'iphone', use: devices['iPhone 14'] },
  ],
});
