import type { Frame, Page } from '@playwright/test';
import { config } from '../../a11y.config';

/**
 * Cookie-Banner schließen (A11Y_COOKIES=ablehnen|akzeptieren|aus, Standard: ablehnen).
 *
 * Ohne diesen Schritt verdecken Consent-Banner auf fremden Seiten Fokus und Inhalt (2.4.11)
 * und erzeugen Befunde, die nichts mit der Seite selbst zu tun haben. Den Banner selbst prüft
 * man als eigenen Zustand mit A11Y_COOKIES=aus.
 *
 * Reihenfolge: bekannte Consent-Tools über feste Selektoren (Playwright-CSS durchsucht auch
 * offene Shadow-DOMs, z. B. Usercentrics), danach Knöpfe nach Beschriftung, auch in iframes.
 */
const BEKANNT: Record<'ablehnen' | 'akzeptieren', string[]> = {
  ablehnen: [
    '#onetrust-reject-all-handler', // OneTrust
    '#CybotCookiebotDialogBodyButtonDecline', // Cookiebot
    '[data-testid="uc-deny-all-button"]', // Usercentrics
    '#didomi-notice-disagree-button', // Didomi
    '.cmpboxbtnno', // consentmanager
    '.cm-btn-decline', // Klaro
    '[data-cookie-refuse]', // Borlabs
  ],
  akzeptieren: [
    '#onetrust-accept-btn-handler',
    '#CybotCookiebotDialogBodyLevelButtonLevelOptinAllowAll',
    '[data-testid="uc-accept-all-button"]',
    '#didomi-notice-agree-button',
    '.cmpboxbtnyes',
    '.cm-btn-accept-all',
    '[data-cookie-accept-all]',
  ],
};

const TEXT: Record<'ablehnen' | 'akzeptieren', RegExp> = {
  ablehnen:
    /^\s*((alle|optionale) )?(cookies )?ablehnen( und schließen)?\s*$|^\s*nur (notwendige|erforderliche|essenzielle|technisch notwendige)( cookies)?( (akzeptieren|zulassen|erlauben|verwenden))?\s*$|^\s*(reject|decline|deny)( all)?( cookies)?\s*$/i,
  akzeptieren:
    /^\s*(alle )?(cookies )?(akzeptieren|zulassen|erlauben|annehmen)\s*$|^\s*(allen |allem )?zustimmen\s*$|^\s*(accept|allow)( all)?( cookies)?\s*$|^\s*einverstanden\s*$/i,
};

async function klicken(ziel: Page | Frame, selektor: string): Promise<boolean> {
  const knopf = ziel.locator(selektor).first();
  if (!(await knopf.isVisible().catch(() => false))) return false;
  await knopf.click({ timeout: 2_000 }).catch(() => {});
  return true;
}

async function perText(ziel: Page | Frame, muster: RegExp): Promise<boolean> {
  const knopf = ziel.locator('button, [role=button], a, input[type=button], input[type=submit]').filter({ hasText: muster }).first();
  if (!(await knopf.isVisible().catch(() => false))) return false;
  await knopf.click({ timeout: 2_000 }).catch(() => {});
  return true;
}

/** Gibt zurück, ob ein Banner geschlossen wurde. */
export async function cookieBannerSchliessen(page: Page): Promise<boolean> {
  if (config.cookies === 'aus') return false;
  const wahl = config.cookies;
  for (const sel of BEKANNT[wahl]) if (await klicken(page, sel)) return fertig(page);
  // Textsuche nur, wenn die Seite überhaupt von Cookies/Einwilligung spricht
  const hinweis = await page
    .evaluate(() => /cookie|consent|einwilligung|datenschutzeinstellungen|privacy/i.test(document.body?.innerText ?? ''))
    .catch(() => false);
  const rahmen = page.frames().filter((f) => f !== page.mainFrame() && /consent|cmp|privacy|cookie/i.test(f.url()));
  if (hinweis && (await perText(page, TEXT[wahl]))) return fertig(page);
  for (const f of rahmen.slice(0, 3)) if (await perText(f, TEXT[wahl])) return fertig(page);
  return false;
}

async function fertig(page: Page) {
  await page.waitForTimeout(400);
  return true;
}
