/**
 * 1.2.2 Untertitel, soweit im Browser erkennbar. Alles Kandidaten: Ob das Video Sprache enthält
 * und die Untertitel stimmen, beurteilt ein Mensch.
 *
 * Videos ganz ohne Untertitelspur meldet axe (video-caption, „incomplete“ → Kandidat zu 1.2.2).
 * Hier nur, was axe nicht sieht:
 *  - Spur vorhanden, lädt aber nicht oder ist leer
 *  - eingebettete Player (YouTube, Vimeo …): Untertitel liegen beim Anbieter
 */
import type { Befund } from '../helpers/findings';
import type { Kontext, PruefErgebnis } from './typen';

export async function medien({ page }: Kontext): Promise<PruefErgebnis> {
  const url = page.url();
  const m: { spuren: { selektor: string; grund: string }[]; eingebettet: { selektor: string; quelle: string }[] } = await page.evaluate(() =>
    (window as any).__a11y.medien(),
  );
  const befunde: Befund[] = [
    ...m.spuren.map(
      (s): Befund => ({
        kriterium: '1.2.2',
        titel: 'Untertitelspur ohne Inhalt',
        schweregrad: 'Hoch',
        art: 'kandidat',
        quelle: 'medien-skript',
        url,
        element: s.selektor,
        problem: `Die Untertitelspur ${s.grund}.`,
        behebung: 'Pfad und Format (WebVTT, Content-Type text/vtt, bei fremder Domain CORS) der Untertiteldatei prüfen.',
      }),
    ),
    ...m.eingebettet.map(
      (e): Befund => ({
        kriterium: '1.2.2',
        titel: 'Eingebettetes Video: Untertitel prüfen',
        schweregrad: 'Mittel',
        art: 'kandidat',
        quelle: 'medien-skript',
        url,
        element: e.selektor,
        problem: `Video von ${e.quelle}: Ob es Untertitel gibt, ist von außen nicht erkennbar.`,
        behebung: 'Beim Anbieter geprüfte Untertitel hinterlegen; automatisch erzeugte reichen ohne Korrektur nicht.',
      }),
    ),
  ];
  // 1.2.2 gilt nie als geprüft: Es bleibt auf der manuellen Liste, solange axe kein Video findet.
  return { seite: '', url, pruefung: 'medien', geprueft: [], befunde };
}
