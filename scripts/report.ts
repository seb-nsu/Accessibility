// Erzeugt aus den Rohbefunden (reports/raw/*.json):
//   reports/bericht.md     lesbarer Bericht
//   reports/bericht.html   derselbe Bericht als Webseite (Doppelklick, auch für Fachfremde)
//   reports/ergebnis.json  alle Befunde mit Schlüssel (für den PR-Vergleich, scripts/delta.ts)
//   reports/a11y.sarif     für GitHub Code Scanning
//   reports/verlauf.json   Kennzahlen je Lauf (Trend), Pfad über A11Y_VERLAUF änderbar
// Ausgabeordner: A11Y_REPORTS (Standard reports). Fundort im Code: A11Y_QUELLCODE (scripts/fundort.ts).
// Aufruf: node scripts/report.ts   (Node ≥ 22.18, Typen werden nativ entfernt)
import fs from 'node:fs';
import path from 'node:path';
import { KRITERIEN, enKlausel } from '../tests/helpers/wcag.ts';
import { quellcodeLaden } from './fundort.ts';
import { markdownZuHtml } from './html.ts';

type Schweregrad = 'Kritisch' | 'Hoch' | 'Mittel' | 'Gering';
export interface Befund {
  kriterium: string;
  titel: string;
  schweregrad: Schweregrad;
  art: 'automatisch' | 'kandidat' | 'hinweis';
  quelle: string;
  url: string;
  element?: string;
  problem: string;
  behebung?: string;
  hilfe?: string;
  en?: string;
  baseline?: { ticket: string; bis: string; abgelaufen: boolean; grund?: string };
}
interface Ergebnis {
  seite: string;
  projekt: string;
  url: string;
  pruefung: string;
  geprueft: string[];
  befunde: Befund[];
  extras?: Record<string, unknown>;
}
export interface Eintrag extends Befund {
  seite: string;
  schluessel: string;
  blockierend: boolean;
  /** Prüfung, die den Befund gemeldet hat (axe, tastatur …) – für den Re-Test */
  pruefung: string;
  /** Stelle im Quellcode, wenn A11Y_QUELLCODE gesetzt ist (Datei:Zeile) */
  fundort?: { datei: string; zeile: number; genauigkeit: 'element' | 'umgebung' };
}

const REIHE: Schweregrad[] = ['Kritisch', 'Hoch', 'Mittel', 'Gering'];
const BLOCKIEREND: Schweregrad[] = ['Kritisch', 'Hoch'];
const reports = path.resolve((process.env.A11Y_REPORTS ?? '').trim() || 'reports');
const rawDir = path.join(reports, 'raw');

if (!fs.existsSync(rawDir)) {
  console.error(`Keine Rohbefunde gefunden (${path.relative(process.cwd(), rawDir)}). Zuerst "npm test" ausführen.`);
  process.exit(1);
}

const ergebnisse: Ergebnis[] = fs
  .readdirSync(rawDir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(fs.readFileSync(path.join(rawDir, f), 'utf8')));

const kName = (k: string) => (KRITERIEN[k] ? `${k} ${KRITERIEN[k].name} (${KRITERIEN[k].stufe})` : k);
const esc = (s = '') => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
const seitenName = (e: { seite: string; projekt?: string }) =>
  e.projekt && e.projekt !== 'desktop' ? `${e.seite} (${e.projekt})` : e.seite;
const istBlockierend = (b: Befund) =>
  b.art === 'automatisch' && BLOCKIEREND.includes(b.schweregrad) && !(b.baseline && !b.baseline.abgelaufen);

// ---------- Nach Seite gruppieren ----------
type MitPruefung = Befund & { pruefung: string };
const seiten = new Map<string, { url: string; geprueft: Set<string>; befunde: MitPruefung[] }>();
for (const e of ergebnisse) {
  const name = seitenName(e);
  const s = seiten.get(name) ?? { url: e.url, geprueft: new Set<string>(), befunde: [] };
  e.geprueft.forEach((k) => s.geprueft.add(k));
  s.befunde.push(...e.befunde.map((b) => ({ ...b, pruefung: e.pruefung })));
  seiten.set(name, s);
}

// ---------- 3.2.6 Konsistente Hilfe (seitenübergreifend) ----------
type Hilfe = { name: string; href: string; bereich: string; selektor: string };
const strukturen = ergebnisse.filter((e) => e.pruefung === 'struktur');
const proZiel = new Map<string, { seite: string; bereich: string; url: string; selektor: string; name: string }[]>();
for (const e of strukturen) {
  for (const h of (e.extras?.hilfe as Hilfe[] | undefined) ?? []) {
    const ziel = (h.href || h.name).toLowerCase();
    const liste = proZiel.get(ziel) ?? [];
    liste.push({ seite: seitenName(e), bereich: h.bereich, url: e.url, selektor: h.selektor, name: h.name });
    proZiel.set(ziel, liste);
  }
}
const pfade = new Set(strukturen.map((e) => new URL(e.url).pathname));
if (pfade.size >= 2) {
  for (const s of seiten.values()) s.geprueft.add('3.2.6');
  for (const [ziel, liste] of proZiel) {
    const bereiche = new Set(liste.map((l) => l.bereich));
    if (bereiche.size < 2) continue;
    const verteilung = [...bereiche].map((b) => `${b}: ${liste.filter((l) => l.bereich === b).map((l) => l.seite).join(', ')}`).join(' · ');
    for (const l of liste) {
      seiten.get(l.seite)?.befunde.push({
        kriterium: '3.2.6',
        titel: 'Hilfe nicht überall an derselben Stelle',
        schweregrad: 'Mittel',
        art: 'kandidat',
        quelle: 'bericht (seitenübergreifend)',
        pruefung: 'struktur',
        url: l.url,
        element: l.selektor,
        problem: `Hilfe „${l.name || ziel}“ steht je nach Seite in unterschiedlichen Bereichen – ${verteilung}.`,
        behebung: 'Hilfe-Link/Kontakt in einer gemeinsamen Layout-Komponente an fester Position ausgeben.',
      });
    }
  }
}

// ---------- Doppelte Befunde zusammenführen (Phase 3 "Abgleich") ----------
const schluessel = (seite: string, b: Befund) => `${seite}|${b.kriterium}|${b.element ?? ''}|${b.titel}|${b.art}`;
for (const [name, s] of seiten) {
  const m = new Map<string, MitPruefung>();
  for (const b of s.befunde) {
    const k = schluessel(name, b);
    const vorhanden = m.get(k);
    if (!vorhanden) m.set(k, b);
    else if (!vorhanden.quelle.includes(b.quelle)) vorhanden.quelle += ` + ${b.quelle}`;
  }
  s.befunde = [...m.values()];
}

const quellcode = quellcodeLaden();
const alle: Eintrag[] = [...seiten].flatMap(([seite, s]) =>
  s.befunde.map((b) => {
    const fundort = quellcode && b.element ? quellcode.finden(b.element, b.url) : undefined;
    return { ...b, seite, schluessel: schluessel(seite, b), blockierend: istBlockierend(b), ...(fundort ? { fundort } : {}) };
  }),
);
const fundortText = (b: Eintrag) =>
  b.fundort
    ? `\`${b.fundort.datei}:${b.fundort.zeile}\`${b.fundort.genauigkeit === 'umgebung' ? ' (umgebendes Element)' : ''}`
    : quellcode
      ? '_nicht gefunden_'
      : '_offen – A11Y_QUELLCODE setzen oder im Abgleich ergänzen_';

// ---------- Markdown ----------
const z: string[] = [];
const heute = new Date().toISOString().slice(0, 10);
z.push('# Barrierefreiheits-Bericht', '');
z.push(`Stand: ${heute} · Maßstab: WCAG 2.2 Stufe AA / EN 301 549 Kap. 9 · Ziel: ${[...seiten.values()][0]?.url ?? '–'}`, '');
z.push(
  '> Automatischer Teil des Supertests. Ein „Konform“ gilt erst, wenn auch die Kandidaten und die manuelle Prüfliste (unten) abgearbeitet sind.',
  '',
);

z.push('Umsetzungsplan (Epics und Storys mit Akzeptanzkriterien): `stories.md` bzw. `stories.html` nach `npm run stories`.', '');
z.push('## Übersicht', '');
z.push('| Seite | Ergebnis | Kritisch | Hoch | Mittel | Gering | Kandidaten | Baseline | Kriterien bestanden / geprüft |');
z.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
let gesamtBlockierend = 0;
for (const [name, s] of seiten) {
  const offen = s.befunde.filter((b) => b.art === 'automatisch' && !(b.baseline && !b.baseline.abgelaufen));
  const zahl = (g: Schweregrad) => offen.filter((b) => b.schweregrad === g).length;
  const kandidaten = s.befunde.filter((b) => b.art === 'kandidat').length;
  const baseline = s.befunde.filter((b) => b.baseline && !b.baseline.abgelaufen).length;
  const verletzt = new Set(offen.map((b) => b.kriterium).filter((k) => KRITERIEN[k]));
  const geprueft = [...s.geprueft].filter((k) => KRITERIEN[k]);
  const bestanden = geprueft.filter((k) => !verletzt.has(k)).length;
  const blockierend = zahl('Kritisch') + zahl('Hoch');
  gesamtBlockierend += blockierend;
  const ergebnis = blockierend
    ? '❌ Nicht konform'
    : offen.length
      ? '⚠️ Teilweise konform'
      : kandidaten
        ? '🔍 Automatisch ok, Kandidaten offen'
        : '✅ Automatisch ok';
  z.push(
    `| ${esc(name)} | ${ergebnis} | ${zahl('Kritisch')} | ${zahl('Hoch')} | ${zahl('Mittel')} | ${zahl('Gering')} | ${kandidaten} | ${baseline} | ${bestanden} / ${geprueft.length} |`,
  );
}
z.push('');

z.push('## Befunde', '');
let nr = 0;
let irgendeiner = false;
for (const grad of REIHE) {
  const liste = alle.filter((b) => b.art === 'automatisch' && b.schweregrad === grad && !(b.baseline && !b.baseline.abgelaufen));
  if (!liste.length) continue;
  irgendeiner = true;
  z.push(`### ${grad} (${liste.length})`, '');
  for (const b of liste) {
    nr++;
    const en = b.en ?? enKlausel(b.kriterium);
    z.push(`#### B${String(nr).padStart(3, '0')} ${b.titel}`, '');
    z.push(`- WCAG: ${kName(b.kriterium)}${en ? ` · EN 301 549: ${en}` : ''}`);
    z.push(`- Schweregrad: ${b.schweregrad}`);
    z.push(`- Seite: ${b.seite} – ${b.url}`);
    if (b.element) z.push(`- Element: \`${b.element}\``);
    z.push(`- Fundort Code: ${fundortText(b)}`);
    z.push(`- Quelle: ${b.quelle}`);
    z.push(`- Problem: ${b.problem}`);
    if (b.behebung) z.push(`- Behebung: ${b.behebung}`);
    if (b.hilfe) z.push(`- Mehr: ${b.hilfe}`);
    if (b.baseline?.abgelaufen) z.push(`- ⚠️ Baseline ${b.baseline.ticket} ist am ${b.baseline.bis} abgelaufen – blockiert wieder.`);
    z.push('- Re-Test: offen', '');
  }
}
if (!irgendeiner) z.push('Keine offenen sicheren Befunde.', '');

const bekannt = alle.filter((b) => b.baseline && !b.baseline.abgelaufen);
z.push('## Bekannte Befunde (Baseline)', '');
if (bekannt.length) {
  z.push('Toleriert bis zum angegebenen Datum, blockieren den Build nicht. Verwaltung in `a11y-baseline.json`.', '');
  z.push('| Seite | Kriterium | Titel | Element | Ticket | bis |');
  z.push('| --- | --- | --- | --- | --- | --- |');
  for (const b of bekannt) {
    z.push(`| ${esc(b.seite)} | ${esc(kName(b.kriterium))} | ${esc(b.titel)} | ${b.element ? `\`${esc(b.element)}\`` : '–'} | ${esc(b.baseline!.ticket)} | ${b.baseline!.bis} |`);
  }
} else {
  z.push('Keine.');
}
z.push('');

const kandidaten = alle.filter((b) => b.art === 'kandidat');
z.push('## Zur manuellen Prüfung (Kandidaten)', '');
if (kandidaten.length) {
  z.push('Verdachtsfälle der Skripte. Ein Mensch entscheidet: echter Befund oder kein Problem.', '');
  z.push('| Seite | Kriterium | Schweregrad | Hinweis | Element | Quelle |');
  z.push('| --- | --- | --- | --- | --- | --- |');
  for (const b of kandidaten) {
    z.push(
      `| ${esc(b.seite)} | ${esc(kName(b.kriterium))} | ${b.schweregrad} | ${esc(b.titel)}: ${esc(b.problem)} | ${b.element ? `\`${esc(b.element)}\`` : '–'} | ${esc(b.quelle)} |`,
    );
  }
} else {
  z.push('Keine Kandidaten.');
}
z.push('');

// Gestaltungshinweise zählen weder als Befund noch als Kandidat
const hinweise = alle.filter((b) => b.art === 'hinweis');
if (hinweise.length) {
  z.push(`## Gestaltungshinweise (${hinweise.length}, kein WCAG-Befund)`, '');
  z.push('Typische Fehler der Oberfläche. Sie blockieren nichts, zählen nicht zum Ergebnis und werden keine Story.', '');
  z.push('| Seite | Hinweis | Element | Fundort Code | Behebung |');
  z.push('| --- | --- | --- | --- | --- |');
  for (const b of hinweise) {
    z.push(
      `| ${esc(b.seite)} | ${esc(b.titel)}: ${esc(b.problem)} | \`${esc(b.element)}\` | ${b.fundort ? `${b.fundort.datei}:${b.fundort.zeile}` : '–'} | ${esc(b.behebung)} |`,
    );
  }
  z.push('');
}

// ---------- Verlauf (Trend über Läufe) ----------
interface Lauf {
  stand: string;
  ziel: string;
  seiten: number;
  blockierend: number;
  Kritisch: number;
  Hoch: number;
  Mittel: number;
  Gering: number;
  kandidaten: number;
  baseline: number;
}
const verlaufDatei = (process.env.A11Y_VERLAUF ?? '').trim() || path.join(reports, 'verlauf.json');
const offenAuto = alle.filter((b) => b.art === 'automatisch' && !(b.baseline && !b.baseline.abgelaufen));
const lauf: Lauf = {
  stand: new Date().toISOString(),
  ziel: [...seiten.values()][0]?.url ? new URL([...seiten.values()][0].url).origin : '–',
  seiten: seiten.size,
  blockierend: gesamtBlockierend,
  Kritisch: offenAuto.filter((b) => b.schweregrad === 'Kritisch').length,
  Hoch: offenAuto.filter((b) => b.schweregrad === 'Hoch').length,
  Mittel: offenAuto.filter((b) => b.schweregrad === 'Mittel').length,
  Gering: offenAuto.filter((b) => b.schweregrad === 'Gering').length,
  kandidaten: alle.filter((b) => b.art === 'kandidat').length,
  baseline: bekannt.length,
};
const verlauf: Lauf[] = fs.existsSync(verlaufDatei)
  ? (JSON.parse(fs.readFileSync(verlaufDatei, 'utf8')) as Lauf[]).filter((l) => l.ziel === lauf.ziel)
  : [];
const vorher = verlauf.at(-1);
verlauf.push(lauf);
fs.mkdirSync(path.dirname(verlaufDatei), { recursive: true });
fs.writeFileSync(verlaufDatei, JSON.stringify(verlauf.slice(-50), null, 2));
z.push('## Verlauf', '');
if (vorher) {
  const diff = (a: number, b: number) => (a === b ? '±0' : a > b ? `+${a - b}` : `−${b - a}`);
  z.push(
    `Seit dem letzten Lauf (${vorher.stand.slice(0, 10)}): blockierend ${diff(lauf.blockierend, vorher.blockierend)}, Kandidaten ${diff(lauf.kandidaten, vorher.kandidaten)}.`,
    '',
  );
}
z.push('| Lauf | Seiten | Blockierend | Kritisch | Hoch | Mittel | Gering | Kandidaten | Baseline |');
z.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const l of verlauf.slice(-10).reverse()) {
  z.push(`| ${l.stand.slice(0, 16).replace('T', ' ')} | ${l.seiten} | ${l.blockierend} | ${l.Kritisch} | ${l.Hoch} | ${l.Mittel} | ${l.Gering} | ${l.kandidaten} | ${l.baseline} |`);
}
z.push('');

const abgedeckt = new Set([...seiten.values()].flatMap((s) => [...s.geprueft]));
z.push('## Bleibt manuell', '');
z.push('Diese Kriterien hat kein Skript abgedeckt. Prüfung im Volltest bzw. für neue/geänderte Komponenten:', '');
for (const k of Object.keys(KRITERIEN).filter((k) => !abgedeckt.has(k))) z.push(`- [ ] ${kName(k)}`);
for (const e of ergebnisse.filter((x) => x.pruefung === 'bewegung')) {
  const gestoppt = (e.extras?.bewegungGestoppt as { selektor: string }[] | undefined) ?? [];
  if (gestoppt.length)
    z.push(
      `- [ ] 2.2.2 auf ${seitenName(e)}: ${gestoppt.length} Bewegung(en) stoppen nur mit der Systemeinstellung „weniger Bewegung“ (${gestoppt.slice(0, 5).map((g) => `\`${g.selektor}\``).join(', ')}). Gibt es auch einen Knopf zum Anhalten?`,
    );
}
z.push('- [ ] Kritische Abläufe einmal mit Screenreader (NVDA/VoiceOver) durchspielen');
z.push('- [ ] Alt-Texte, Linktexte, Fehlermeldungen inhaltlich bewerten (KI-Vorprüfung + Bestätigung)', '');

fs.mkdirSync(reports, { recursive: true });
fs.writeFileSync(path.join(reports, 'bericht.md'), z.join('\n'));
fs.writeFileSync(path.join(reports, 'bericht.html'), markdownZuHtml(z.join('\n')));
fs.writeFileSync(
  path.join(reports, 'ergebnis.json'),
  JSON.stringify({ stand: new Date().toISOString(), blockierend: gesamtBlockierend, befunde: alle }, null, 2),
);

// ---------- SARIF 2.1.0 für GitHub Code Scanning ----------
// Befunde mit Fundort zeigen auf die Quelldatei; die übrigen werden der Seitenkonfiguration
// (a11y.config.ts) zugeordnet. URL und Selektor stehen in der Meldung.
const regeln = new Map<string, { id: string; name: string; helpUri?: string }>();
const level = (b: Eintrag) => (b.art === 'kandidat' ? 'note' : BLOCKIEREND.includes(b.schweregrad) ? 'error' : 'warning');
const sarif = {
  $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
  version: '2.1.0',
  runs: [
    {
      tool: { driver: { name: 'a11y-supertest', informationUri: 'https://www.w3.org/TR/WCAG22/', rules: [] as unknown[] } },
      results: alle
        .filter((b) => b.art !== 'hinweis' && !(b.baseline && !b.baseline.abgelaufen))
        .map((b) => {
          const id = `WCAG-${b.kriterium}`;
          if (!regeln.has(id)) regeln.set(id, { id, name: KRITERIEN[b.kriterium]?.name ?? b.kriterium, helpUri: b.hilfe });
          return {
            ruleId: id,
            level: level(b),
            message: {
              text: `[${b.schweregrad}${b.art === 'kandidat' ? ', Kandidat' : ''}] ${b.titel} – ${b.seite} (${b.url})${b.element ? ` · ${b.element}` : ''}: ${b.problem}`,
            },
            locations: [
              {
                physicalLocation: b.fundort
                  ? { artifactLocation: { uri: b.fundort.datei }, region: { startLine: b.fundort.zeile } }
                  : { artifactLocation: { uri: 'a11y.config.ts' }, region: { startLine: 1 } },
              },
            ],
            partialFingerprints: { a11y: b.schluessel },
          };
        }),
    },
  ],
};
sarif.runs[0].tool.driver.rules = [...regeln.values()].map((r) => ({
  id: r.id,
  name: r.name.replace(/[^\w]+/g, ''),
  shortDescription: { text: `WCAG ${r.id.slice(5)} ${r.name}` },
  ...(r.helpUri ? { helpUri: r.helpUri } : {}),
}));
fs.writeFileSync(path.join(reports, 'a11y.sarif'), JSON.stringify(sarif, null, 2));

console.log(`Bericht geschrieben: ${path.relative(process.cwd(), reports)}/bericht.md und bericht.html (${gesamtBlockierend} blockierende Befunde, ${kandidaten.length} Kandidaten)`);
