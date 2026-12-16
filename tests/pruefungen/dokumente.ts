/**
 * Verlinkte PDF-Dateien (EN 301 549 Kap. 10, Dokumente; BFSG umfasst auch Downloads).
 *
 * Grundprüfung ohne Zusatzprogramm, alle Ergebnisse als Kandidat:
 *   ohne Tags (/StructTreeRoot, /MarkInfo /Marked true) → 1.3.1 / 10.1.3.1, Hoch
 *   ohne Dokumentsprache (/Lang)                         → 3.1.1 / 10.3.1.1, Mittel
 *   ohne Titel (/Title) oder Titel nicht angezeigt       → 2.4.2 / 10.2.4.2, Gering
 * Komprimierte Objektströme werden entpackt. Für ein Urteil nach PDF/UA: PAC oder veraPDF.
 */
import zlib from 'node:zlib';
import { config } from '../../a11y.config';
import type { Befund } from '../helpers/findings';
import type { Kontext, PruefErgebnis } from './typen';

const MAX_BYTES = 15 * 1024 * 1024;

export interface PdfMerkmale {
  getaggt: boolean;
  sprache: boolean;
  titel: boolean;
  titelAnzeigen: boolean;
}

/** Sucht die Merkmale im Klartext und in entpackten FlateDecode-Strömen. */
export function pdfMerkmale(daten: Buffer): PdfMerkmale {
  const teile = [daten.toString('latin1')];
  const roh = teile[0];
  const strom = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = strom.exec(roh))) {
    const start = m.index + m[0].length;
    const ende = roh.indexOf('endstream', start);
    if (ende < 0) break;
    try {
      teile.push(zlib.inflateSync(daten.subarray(start, ende)).toString('latin1'));
    } catch {
      // nicht Flate-komprimiert (Bild, Schrift …) – ignorieren
    }
    strom.lastIndex = ende;
  }
  const text = teile.join('\n');
  return {
    getaggt: /\/StructTreeRoot\b/.test(text) && /\/Marked\s+true/.test(text),
    sprache: /\/Lang\s*\(/.test(text) || /\/Lang\s*</.test(text),
    titel: /\/Title\s*\(\s*[^)\s]/.test(text) || /\/Title\s*<[0-9A-Fa-f]{4,}/.test(text) || /<dc:title>/.test(text),
    titelAnzeigen: /\/DisplayDocTitle\s+true/.test(text),
  };
}

export async function dokumente({ page }: Kontext): Promise<PruefErgebnis> {
  const url = page.url();
  const links: string[] = (await page.evaluate(() => (window as any).__a11y.pdfLinks())).slice(0, config.maxDokumente);
  const befunde: Befund[] = [];
  for (const link of links) {
    const kurz = decodeURIComponent(new URL(link).pathname.split('/').pop() || link);
    let daten: Buffer;
    try {
      const antwort = await page.request.get(link, { timeout: 30_000 });
      if (!antwort.ok()) continue;
      daten = await antwort.body();
    } catch {
      continue;
    }
    if (daten.length > MAX_BYTES || !daten.subarray(0, 1024).toString('latin1').includes('%PDF')) continue;
    const pdf = pdfMerkmale(daten);
    const basis = { art: 'kandidat' as const, quelle: 'dokumente-skript (PDF)', url, element: `a[href$="${kurz}"]`, hilfe: link };
    if (!pdf.getaggt)
      befunde.push({
        ...basis,
        kriterium: '1.3.1',
        en: '10.1.3.1',
        titel: 'PDF ohne Tags',
        schweregrad: 'Hoch',
        problem: `„${kurz}“ hat keine Struktur-Tags. Screenreader lesen den Text ohne Überschriften, Listen und Tabellen, oft in falscher Reihenfolge.`,
        behebung: 'PDF aus der Quelle (Word, InDesign) mit Tags exportieren oder nachträglich taggen; Prüfung mit PAC oder veraPDF (PDF/UA).',
      });
    if (!pdf.sprache)
      befunde.push({
        ...basis,
        kriterium: '3.1.1',
        en: '10.3.1.1',
        titel: 'PDF ohne Dokumentsprache',
        schweregrad: 'Mittel',
        problem: `„${kurz}“ gibt keine Sprache an (/Lang). Screenreader sprechen den Text womöglich mit falscher Aussprache.`,
        behebung: 'Dokumentsprache in den Eigenschaften setzen (z. B. de-DE).',
      });
    if (!pdf.titel || !pdf.titelAnzeigen)
      befunde.push({
        ...basis,
        kriterium: '2.4.2',
        en: '10.2.4.2',
        titel: 'PDF-Titel fehlt oder wird nicht angezeigt',
        schweregrad: 'Gering',
        problem: `„${kurz}“: ${pdf.titel ? 'Titel vorhanden, aber Anzeige des Dateinamens statt Titel (/DisplayDocTitle fehlt).' : 'kein Dokumenttitel.'}`,
        behebung: 'Titel in den Dokumenteigenschaften setzen und „Dokumenttitel anzeigen“ aktivieren.',
      });
  }
  return { seite: '', url, pruefung: 'dokumente', geprueft: [], befunde };
}
