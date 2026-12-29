/**
 * 2.2.2 Pausieren, beenden, ausblenden.
 * Die Seite wird zweimal geladen, ohne und mit „weniger Bewegung“ (prefers-reduced-motion), und
 * jeweils config.bewegungMs lang beobachtet. Was mit „weniger Bewegung“ weiterläuft → Kandidat.
 *
 * Erkannt: CSS- und Web-Animationen, SVG-Animationen, selbst startende Videos, Elemente, die ein
 * Skript laufend ändert (Laufband, Karussell, Ticker), animierte Bilder und canvas (Bildvergleich).
 * Nicht erkannt: Wechsel mit mehr als etwa 4 Sekunden Abstand und Bewegung in iframes.
 *
 * Was nur ohne die Einstellung läuft, ist kein Kandidat, aber auch nicht bestanden: 2.2.2 verlangt
 * einen Weg zum Anhalten für alle. Der Bericht nennt diese Stellen unter „Bleibt manuell“.
 */
import { config } from '../../a11y.config';
import type { Befund } from '../helpers/findings';
import { vorbereiten } from '../helpers/seite';
import type { Kontext, PruefErgebnis } from './typen';

type Bewegt = { selektor: string; wie: string };

async function beobachten({ page, seite, bild }: Kontext, modus: 'reduce' | 'no-preference'): Promise<Bewegt[]> {
  await page.emulateMedia({ reducedMotion: modus });
  await vorbereiten(page, seite, { bewegung: true });
  await page.bringToFront();
  await page.evaluate(() => (window as any).__a11y.bewegungBeobachten());
  await page.waitForTimeout(config.bewegungMs);
  const treffer: Bewegt[] = await page.evaluate(() => (window as any).__a11y.bewegungErgebnis());
  const bilder: { id: string; selektor: string }[] = await page.evaluate(() => (window as any).__a11y.bewegteBilder());
  for (const b of bilder.filter((x) => !treffer.some((t) => t.selektor === x.selektor))) {
    const foto = () => page.locator(`[data-a11y-id="${b.id}"]`).screenshot({ animations: 'allow', timeout: 3_000 }).catch(() => undefined);
    const vorher = await foto();
    await page.waitForTimeout(700);
    const nachher = await foto();
    if (vorher && nachher && (await bild.vergleichen(vorher, nachher)).geaendert) treffer.push({ selektor: b.selektor, wie: 'animiertes Bild oder canvas' });
    await page.bringToFront();
  }
  return treffer;
}

export async function bewegung(ctx: Kontext): Promise<PruefErgebnis> {
  const { page } = ctx;
  try {
    const ohne = await beobachten(ctx, 'no-preference');
    const mit = await beobachten(ctx, 'reduce');
    const url = page.url();
    const befunde = mit.slice(0, 15).map(
      (b): Befund => ({
        kriterium: '2.2.2',
        titel: 'Bewegung läuft trotz „weniger Bewegung“ weiter',
        schweregrad: 'Mittel',
        art: 'kandidat',
        quelle: 'bewegung-skript',
        url,
        element: b.selektor,
        problem: `${b.wie}; läuft mit prefers-reduced-motion: reduce${ohne.some((o) => o.selektor === b.selektor) ? ' genauso wie ohne' : ''} länger als 5 Sekunden. Prüfen, ob es einen Knopf zum Anhalten gibt oder die Bewegung unverzichtbar ist.`,
        behebung: 'Knopf zum Anhalten oder Ausblenden anbieten und die Bewegung bei prefers-reduced-motion: reduce gar nicht erst starten.',
      }),
    );
    const gestoppt = ohne.filter((o) => !mit.some((b) => b.selektor === o.selektor));
    return { seite: '', url, pruefung: 'bewegung', geprueft: [], befunde, extras: { bewegungGestoppt: gestoppt } };
  } finally {
    await page.emulateMedia({ reducedMotion: 'reduce' });
  }
}
