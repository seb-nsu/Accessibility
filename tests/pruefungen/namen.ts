/**
 * Linktexte.
 *
 * 2.4.4 Linkzweck: nichtssagender Linktext („hier“, „mehr“)          → Kandidat, Mittel
 *       (Kontext wie Satz oder Listeneintrag kann den Zweck klären – Mensch entscheidet)
 *       gleicher Linktext für verschiedene Ziele                      → Kandidat, Gering
 * (2.5.3 Beschriftung im Namen und 2.5.8 Zielgröße deckt axe-core ab: label-content-name-mismatch, target-size.)
 */
import type { Befund } from '../helpers/findings';
import type { Kontext, PruefErgebnis } from './typen';

export async function namen({ page }: Kontext): Promise<PruefErgebnis> {
  const url = page.url();
  const links: {
    nichtssagend: { selektor: string; name: string; href: string }[];
    mehrdeutig: { selektor: string; name: string; ziele: number }[];
  } = await page.evaluate(() => (window as any).__a11y.linkTexte());
  const befunde: Befund[] = [
    ...links.nichtssagend.map(
      (l): Befund => ({
        kriterium: '2.4.4',
        titel: 'Linktext sagt nichts über das Ziel',
        schweregrad: 'Mittel',
        art: 'kandidat',
        quelle: 'namen-skript',
        url,
        element: l.selektor,
        problem: `Link „${l.name}“ (→ ${l.href}) ist ohne Umgebung nicht verständlich. Prüfen, ob Satz, Absatz oder Listeneintrag den Zweck klären.`,
        behebung: 'Linktext beschreibt das Ziel („Preisliste 2026 (PDF)“) oder aria-label/aria-describedby ergänzt den Zweck.',
      }),
    ),
    ...links.mehrdeutig.map(
      (l): Befund => ({
        kriterium: '2.4.4',
        titel: 'Gleicher Linktext für verschiedene Ziele',
        schweregrad: 'Gering',
        art: 'kandidat',
        quelle: 'namen-skript',
        url,
        element: l.selektor,
        problem: `${l.ziele} Links heißen „${l.name}“, führen aber zu verschiedenen Zielen.`,
        behebung: 'Linktexte unterscheidbar machen oder Zweck aus dem Kontext eindeutig halten.',
      }),
    ),
  ];
  return { seite: '', url, pruefung: 'namen', geprueft: ['2.4.4'], befunde };
}
