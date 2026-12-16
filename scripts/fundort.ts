// Fundort im Code: ordnet einem Live-Befund (CSS-Selektor) die Stelle im Quellcode zu.
// Quelle: A11Y_QUELLCODE (Ordner mit Vorlagen/Komponenten); im Demo-Modus der Ordner demo/.
//
// Vorgehen je Selektor, vom Element selbst nach außen:
//   #id                 → id="id" (auch id={'id'}, :id)
//   tag.klasse.klasse2  → Zeile mit <tag und allen Klassen im class/className-Attribut
//   a[href$="x.pdf"]    → Zeile mit x.pdf
//   html, body, main …  → einzige Zeile mit <tag
// Mehrere Treffer: Datei bevorzugen, deren Name zur Seite passt (/kontakt → kontakt.vue).
// Ergebnis ist ein Hinweis („wahrscheinlich hier“), kein Beweis; deshalb steht die Genauigkeit dabei.
import fs from 'node:fs';
import path from 'node:path';

const ENDUNGEN = new Set([
  '.html', '.htm', '.vue', '.svelte', '.astro', '.jsx', '.tsx', '.js', '.ts', '.php', '.twig', '.cshtml', '.razor',
  '.erb', '.hbs', '.handlebars', '.njk', '.liquid', '.jsp', '.ftl', '.mustache', '.pug', '.blade.php',
]);
const AUSLASSEN = new Set(['node_modules', '.git', 'dist', 'build', 'coverage', 'reports', 'test-results', 'playwright-report', '.next', '.nuxt', 'vendor']);
const MAX_DATEIEN = 5000;

export interface Fundort {
  datei: string;
  zeile: number;
  /** element = Element selbst, umgebung = nächster Vorfahr mit id */
  genauigkeit: 'element' | 'umgebung';
}

interface Datei {
  pfad: string;
  zeilen: string[];
}

export class Quellcode {
  private dateien: Datei[] = [];
  private cache = new Map<string, Fundort | undefined>();

  constructor(wurzel: string) {
    this.einlesen(wurzel);
  }

  get anzahl() {
    return this.dateien.length;
  }

  private einlesen(ordner: string) {
    for (const eintrag of fs.readdirSync(ordner, { withFileTypes: true })) {
      if (this.dateien.length >= MAX_DATEIEN) return;
      const voll = path.join(ordner, eintrag.name);
      if (eintrag.isDirectory()) {
        if (!AUSLASSEN.has(eintrag.name) && !eintrag.name.startsWith('.')) this.einlesen(voll);
      } else if (ENDUNGEN.has(path.extname(eintrag.name).toLowerCase())) {
        const stat = fs.statSync(voll);
        if (stat.size > 1_000_000) continue;
        const rel = path.relative(process.cwd(), voll).split(path.sep).join('/');
        this.dateien.push({ pfad: rel, zeilen: fs.readFileSync(voll, 'utf8').split('\n') });
      }
    }
  }

  private suchen(test: (zeile: string) => boolean): { pfad: string; zeile: number }[] {
    const treffer: { pfad: string; zeile: number }[] = [];
    for (const d of this.dateien) d.zeilen.forEach((z, i) => test(z) && treffer.push({ pfad: d.pfad, zeile: i + 1 }));
    return treffer;
  }

  /** Teil eines Selektors (ein Schritt zwischen „>“) in Suchmuster übersetzen. */
  private muster(teil: string): ((z: string) => boolean) | undefined {
    const bereinigt = teil.replace(/:nth-[a-z-]+\([^)]*\)/g, '').replace(/::?[a-z-]+(\([^)]*\))?/g, '');
    const id = /#((?:\\.|[\w-])+)/.exec(bereinigt)?.[1]?.replace(/\\/g, '');
    if (id) {
      const re = new RegExp(`\\bid\\s*=\\s*[{"']?\\s*["'\`]?${escRe(id)}["'\`]`);
      return (z) => re.test(z);
    }
    const attr = /\[[\w-]+[$^*~|]?=["']?([^"'\]]+)["']?\]/.exec(bereinigt)?.[1];
    if (attr) return (z) => z.includes(attr);
    const tag = /^([a-z][\w-]*)/i.exec(bereinigt)?.[1]?.toLowerCase();
    const klassen = [...bereinigt.matchAll(/\.((?:\\.|[\w-])+)/g)].map((m) => m[1].replace(/\\/g, ''));
    if (klassen.length) {
      const res = klassen.map((k) => new RegExp(`class(?:Name)?\\s*=\\s*[{"'\`][^"'\`}]*(?<![\\w-])${escRe(k)}(?![\\w-])`));
      const tagRe = tag ? new RegExp(`<${tag}[\\s>/]`, 'i') : undefined;
      return (z) => res.every((r) => r.test(z)) && (!tagRe || tagRe.test(z) || !/<[a-z]/i.test(z));
    }
    if (tag) {
      const re = new RegExp(`<${tag}[\\s>/]`, 'i');
      return (z) => re.test(z);
    }
    return undefined;
  }

  finden(selektor: string, seitenUrl: string): Fundort | undefined {
    const schluessel = `${seitenUrl}|${selektor}`;
    if (this.cache.has(schluessel)) return this.cache.get(schluessel);
    // „a | b“ (mehrere Elemente): das erste nehmen
    const schritte = selektor.split('|')[0].split('>').map((s) => s.trim()).filter(Boolean);
    const seitenName = path.basename(new URL(seitenUrl).pathname).replace(/\.[a-z]+$/i, '') || 'index';
    let ergebnis: Fundort | undefined;
    for (let i = schritte.length - 1; i >= 0 && !ergebnis; i--) {
      const istElement = i === schritte.length - 1;
      const test = this.muster(schritte[i]);
      // ohne id/Klasse nur das Element selbst, und nur wenn eindeutig
      if (!test) continue;
      let treffer = this.suchen(test);
      if (!treffer.length) continue;
      const passend = treffer.filter((t) => path.basename(t.pfad).toLowerCase().startsWith(seitenName.toLowerCase()));
      if (passend.length) treffer = passend;
      const nurTag = !/[#.[]/.test(schritte[i]);
      if (nurTag && treffer.length > 1) continue;
      const t = treffer[0];
      ergebnis = { datei: t.pfad, zeile: t.zeile, genauigkeit: istElement ? 'element' : 'umgebung' };
      if (!istElement && !/#/.test(schritte[i])) ergebnis = undefined; // Vorfahr nur über id
    }
    this.cache.set(schluessel, ergebnis);
    return ergebnis;
  }
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Quellcode-Ordner aus A11Y_QUELLCODE; im Demo-Modus (ohne BASE_URL) demo/. */
export function quellcodeLaden(): Quellcode | undefined {
  const ordner = (process.env.A11Y_QUELLCODE ?? '').trim() || ((process.env.BASE_URL ?? '').trim() ? '' : 'demo');
  if (!ordner || !fs.existsSync(ordner)) return undefined;
  return new Quellcode(path.resolve(ordner));
}
