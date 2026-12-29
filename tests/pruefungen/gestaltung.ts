/**
 * Gestaltungshinweise: typische Fehler, die gegen kein WCAG-Kriterium verstoßen müssen.
 * Ergebnis ist immer art „hinweis“: eigener Abschnitt im Bericht, blockiert nie, wird keine Story.
 *
 *  - Text läuft über den Rand seines Kastens
 *  - Text ist abgeschnitten (bei normaler Breite; 1.4.4 und 1.4.12 melden nur, was erst durch
 *    Zoom bzw. Textabstand dazukommt)
 *  - Schrift unter 12 px (Lauftext) bzw. 11 px (kurze Beschriftungen)
 *  - Überfahren verschiebt Nachbarn oder ändert die Größe des Elements
 *
 * Idee nach den Regeln text-overflow, tiny-text, undersized-ui-text und hover-layout-shift aus
 * https://github.com/pbakaus/impeccable (Commit 814eac1833422d0d17069e36d81cffcf32acd73e, Apache-2.0).
 * Eigene Umsetzung, kein Code übernommen.
 */
import { config } from '../../a11y.config';
import type { Befund } from '../helpers/findings';
import type { Kontext, PruefErgebnis } from './typen';

type Stelle = { selektor: string; text: string; px: number };

export async function gestaltung({ page }: Kontext): Promise<PruefErgebnis> {
  const url = page.url();
  const hinweis = (titel: string, element: string, problem: string, behebung: string): Befund => ({
    kriterium: 'best-practice',
    titel,
    schweregrad: 'Gering',
    art: 'hinweis',
    quelle: 'gestaltung-skript',
    url,
    element,
    problem,
    behebung,
  });
  const t: { ueberlauf: Stelle[]; beschnitten: Stelle[]; klein: Stelle[] } = await page.evaluate(() => (window as any).__a11y.textGestaltung());
  const befunde: Befund[] = [
    ...t.ueberlauf.map((s) =>
      hinweis('Text läuft über', s.selektor, `„${s.text}“ ragt ${s.px} px über den Rand hinaus.`, 'Umbruch erlauben (overflow-wrap: anywhere), feste Breite oder Höhe entfernen.'),
    ),
    ...t.beschnitten.map((s) =>
      hinweis('Text abgeschnitten', s.selektor, `„${s.text}“ ist um ${s.px} px abgeschnitten.`, 'min-height statt height; gewolltes Kürzen mit text-overflow: ellipsis kenntlich machen.'),
    ),
    ...t.klein.map((s) =>
      hinweis('Schrift zu klein', s.selektor, `„${s.text}“ ist ${s.px} px groß.`, 'Lauftext ab 16 px, Beschriftungen ab 12 px, Angaben in rem.'),
    ),
  ];

  // Springt das Layout beim Überfahren? Übergänge sind durch vorbereiten() abgeschaltet.
  await page.bringToFront();
  // Hinter einem modalen Dialog ist nichts überfahrbar; die Seite selbst wird ohne Dialog geprüft.
  const ziele: { id: string; selektor: string; name: string }[] = await page.evaluate(
    (max) => (document.querySelector('dialog:modal') ? [] : (window as any).__a11y.hoverZiele(max)),
    config.maxHover,
  );
  const vergleichen = () => page.evaluate(() => (window as any).__a11y.lageVergleichen()) as Promise<{ px: number; selektor: string }>;
  for (const ziel of ziele) {
    await page.mouse.move(0, 0);
    await page.evaluate((id) => (window as any).__a11y.lageMerken(id), ziel.id);
    const getroffen = await page.locator(`[data-a11y-id="${ziel.id}"]`).hover({ timeout: 1_000 }).then(() => true, () => false);
    if (!getroffen) continue;
    await page.waitForTimeout(50);
    const sprung = await vergleichen();
    if (sprung.px < 1) continue;
    // Geht die Lage nicht zurück, bewegt sich die Seite von selbst
    await page.mouse.move(0, 0);
    await page.waitForTimeout(50);
    if ((await vergleichen()).px >= 1) continue;
    befunde.push(
      hinweis(
        'Layout springt beim Überfahren',
        ziel.selektor,
        `Beim Überfahren von „${ziel.name}“ verschiebt oder vergrößert sich ${sprung.selektor === ziel.selektor ? 'das Element selbst' : sprung.selektor} um ${sprung.px} px.`,
        'Rahmen und Abstände schon im Ruhezustand vorsehen (z. B. transparenter Rahmen); für Hervorhebung Farbe, outline, box-shadow oder transform nutzen.',
      ),
    );
  }
  await page.mouse.move(0, 0);
  return { seite: '', url, pruefung: 'gestaltung', geprueft: [], befunde };
}
