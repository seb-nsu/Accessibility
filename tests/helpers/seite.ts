import type { Page } from '@playwright/test';
import type { Seite } from '../../a11y.config';
import { cookieBannerSchliessen } from './cookies';
import { installA11yHelpers } from './inpage';

/** Ruhige Darstellung: keine Animationen/Übergänge, kein blinkender Cursor. */
const RUHE_CSS = `*,*::before,*::after{transition:none!important;animation:none!important;caret-color:transparent!important}`;

/**
 * Seite laden, Cookie-Banner schließen (A11Y_COOKIES) und in den gewünschten Zustand bringen.
 * `bewegung: true` lässt Animationen laufen (nur für die Prüfung `bewegung`).
 * Helfer stehen danach im Browser als window.__a11y bereit.
 */
export async function vorbereiten(page: Page, seite: Seite, opts: { bewegung?: boolean } = {}) {
  await page.addInitScript(installA11yHelpers);
  await page.goto(seite.path, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {});
  if (!opts.bewegung) await page.addStyleTag({ content: RUHE_CSS });
  await cookieBannerSchliessen(page);
  if (seite.setup) await seite.setup(page);
  await page.mouse.move(0, 0);
}
