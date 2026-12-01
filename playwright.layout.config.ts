import { defineConfig } from '@playwright/test';
import base, { uiUse } from './playwright.config';

// Extra checks outside the task scope; not part of `npm test` or CI.
export default defineConfig({
  ...base,
  testDir: './tests/layout',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-layout' }]],
  projects: [{ name: 'layout', testDir: './tests/layout', use: uiUse }],
});
