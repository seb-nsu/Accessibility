// Beispiel für A11Y_LOGIN_SKRIPT: meldet sich auf der Demo an.
// Aufruf: A11Y_LOGIN_SKRIPT=beispiele/login-demo.ts A11Y_PAGES=/konto.html npm run supertest
// Für eine echte Seite Adresse, Felder und Knopf anpassen; Zugangsdaten aus Umgebungsvariablen
// lesen, nie ins Repository schreiben.
import type { Page } from '@playwright/test';

export default async function anmelden(page: Page) {
  await page.goto('/anmelden.html');
  await page.getByLabel('Benutzername').fill(process.env.A11Y_BENUTZER ?? 'demo');
  await page.getByLabel('Passwort').fill(process.env.A11Y_KENNWORT ?? 'demo');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.waitForURL('**/konto.html');
}
