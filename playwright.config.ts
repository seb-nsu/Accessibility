import { defineConfig, devices, type Project } from '@playwright/test';
import { config, LOGIN_ZUSTAND } from './a11y.config';

/** Anmeldezustand: vom Login-Skript erzeugt oder als Datei vorgegeben */
const storageState = config.loginSkript ? LOGIN_ZUSTAND : config.storageState || undefined;

/** Zusätzliche Browser (A11Y_BROWSER=firefox,webkit); dort laufen axe, Tastatur und Layout. */
const weitere: Project[] = (process.env.A11Y_BROWSER ?? '')
  .split(',')
  .map((b) => b.trim())
  .filter((b): b is 'firefox' | 'webkit' => b === 'firefox' || b === 'webkit')
  .map((b) => ({ name: b, use: { ...devices[b === 'firefox' ? 'Desktop Firefox' : 'Desktop Safari'] } }));

export default defineConfig({
  testDir: './tests',
  outputDir: 'test-results',
  fullyParallel: true,
  // GitHub-Runner haben 4 Kerne; jede Seite ist ein eigener Test
  workers: process.env.CI ? 4 : undefined,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  globalSetup: './tests/helpers/global-setup.ts',
  // ARIA-Snapshots je Zielsystem getrennt ablegen (Host ohne Port-Doppelpunkt)
  snapshotPathTemplate: `{testDir}/__snapshots__/${new URL(config.baseURL).host.replace(':', '_')}/{arg}{ext}`,
  use: {
    baseURL: config.baseURL,
    storageState,
    locale: 'de-DE',
    reducedMotion: 'reduce',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    // Mobil (Touch, schmaler Viewport): axe-Regeln wie Zielgröße 2.5.8 greifen hier anders
    { name: 'mobil', use: { ...devices['Pixel 7'] } },
    ...weitere,
  ],
  webServer: config.demo
    ? {
        command: 'node scripts/serve-demo.mjs',
        url: config.baseURL,
        reuseExistingServer: true,
      }
    : undefined,
});
