import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type FullConfig } from '@playwright/test';
import { config, LOGIN_ZUSTAND } from '../../a11y.config';

/**
 * Vor dem Lauf:
 * 1. Rohbefunde des letzten Laufs entfernen, damit der Bericht nur den aktuellen Lauf zeigt.
 * 2. Mit A11Y_LOGIN_SKRIPT einmal anmelden und den Zustand (Cookies, localStorage) für alle Tests speichern.
 */
export default async function globalSetup(full: FullConfig) {
  fs.rmSync(path.resolve(config.reportsDir, 'raw'), { recursive: true, force: true });

  if (!config.loginSkript) return;
  const skript = path.resolve(config.loginSkript);
  if (!fs.existsSync(skript)) throw new Error(`A11Y_LOGIN_SKRIPT: ${skript} nicht gefunden.`);
  const { default: anmelden } = (await import(pathToFileURL(skript).href)) as {
    default: (page: import('@playwright/test').Page) => Promise<void>;
  };
  const use = full.projects[0]?.use ?? {};
  const browser = await chromium.launch(use.launchOptions);
  try {
    const context = await browser.newContext({ baseURL: config.baseURL, locale: 'de-DE' });
    const page = await context.newPage();
    await anmelden(page);
    fs.mkdirSync(path.dirname(LOGIN_ZUSTAND), { recursive: true });
    await context.storageState({ path: LOGIN_ZUSTAND });
  } finally {
    await browser.close();
  }
}
