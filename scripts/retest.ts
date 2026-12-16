// Re-Test einzelner Storys: prüft nur die betroffenen Seiten mit den betroffenen Prüfungen
// und trägt das Ergebnis in reports/stories.json (und .md/.csv/.html) ein.
//
// Aufruf: npm run retest -- A11Y-3f2a [A11Y-9c01 …]
// Bestanden heißt: keiner der Befunde der Story tritt noch auf. Neue Befunde zu denselben
// Kriterien auf denselben Seiten werden mitgezählt („neu“) und lassen den Re-Test scheitern.
// Ergebnis des Laufs: reports/retest/ (eigener Bericht, verändert reports/ergebnis.json nicht).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { seiten as konfigSeiten } from '../a11y.config.ts';
import { planAusDatei, schreiben, type Eintrag, type Story } from './stories.ts';

const ordner = path.resolve((process.env.A11Y_REPORTS ?? '').trim() || 'reports');
const storyDatei = path.join(ordner, 'stories.json');
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!ids.length || !fs.existsSync(storyDatei)) {
  console.error('Aufruf: npm run retest -- <Story-ID> … (vorher npm run supertest, das schreibt reports/stories.json)');
  process.exit(2);
}
const plan = planAusDatei(storyDatei, false);
const storys = ids.map((id) => {
  const s = plan.eintraege.find((x) => x.id === id && x.kind === 'story');
  if (!s?.a11y) {
    console.error(`Story ${id} nicht in ${path.relative(process.cwd(), storyDatei)} gefunden.`);
    process.exit(2);
  }
  return s as Story & { a11y: NonNullable<Story['a11y']> };
});

const seitenNamen = [...new Set(storys.flatMap((s) => s.a11y.seiten.map((x) => x.name)))];
const pruefungen = [...new Set(storys.flatMap((s) => s.a11y.pruefungen))].filter((p) => p !== 'struktur');
const bekannt = seitenNamen.every((n) => konfigSeiten.some((k) => k.name === n));
const retestOrdner = path.join(path.relative(process.cwd(), ordner), 'retest');
const env: NodeJS.ProcessEnv = {
  ...process.env,
  A11Y_REPORTS: retestOrdner,
  A11Y_PRUEFUNGEN: pruefungen.join(',') || 'axe',
};
if (bekannt) env.A11Y_NUR_SEITEN = seitenNamen.join(',');
else {
  // Seiten stammen aus A11Y_PAGES/Sitemap eines anderen Aufrufs: über die Pfade prüfen (ohne setup-Zustände)
  env.A11Y_PAGES = [...new Set(storys.flatMap((s) => s.a11y.seiten.map((x) => new URL(x.url).pathname)))].join(',');
  console.warn('Hinweis: Seitennamen nicht in der Konfiguration, geprüft wird über die Pfade (ohne Zustände wie „Menü geöffnet“).');
}
console.log(`Re-Test ${ids.join(', ')}: Seiten ${seitenNamen.join(', ')} · Prüfungen ${env.A11Y_PRUEFUNGEN}`);

const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const extra = process.argv.filter((a) => a.startsWith('--')); // z. B. --config für eine eigene Playwright-Konfiguration
spawnSync(npx, ['playwright', 'test', ...extra], { stdio: 'inherit', env, shell: process.platform === 'win32' });
const bericht = spawnSync(process.execPath, ['scripts/report.ts'], { stdio: 'inherit', env });
if (bericht.status !== 0) process.exit(2);

const { befunde } = JSON.parse(fs.readFileSync(path.join(retestOrdner, 'ergebnis.json'), 'utf8')) as { befunde: Eintrag[] };
const basis = (s: string) => s.replace(/ \((mobil|desktop|firefox|webkit)\)$/, '');
const datum = new Date().toISOString().slice(0, 10);
let fehler = 0;
for (const s of storys) {
  const jetzt = new Set(befunde.map((b) => b.schluessel));
  const offen = s.a11y.befunde.filter((k) => jetzt.has(k)).length;
  const alt = new Set([...s.a11y.befunde, ...s.a11y.kandidaten]);
  const neu = befunde.filter(
    (b) =>
      b.art === 'automatisch' &&
      !alt.has(b.schluessel) &&
      s.a11y.kriterien.includes(b.kriterium) &&
      s.a11y.seiten.some((x) => x.name === basis(b.seite)),
  ).length;
  const bestanden = offen === 0 && neu === 0;
  s.a11y.retest = { datum, bestanden, offen, neu };
  if (bestanden) s.status = 'erledigt';
  else {
    delete s.status;
    fehler++;
  }
  console.log(`${bestanden ? '✓' : '✗'} ${s.id} ${s.title}: ${offen} von ${s.a11y.befunde.length} Befunden offen, ${neu} neu`);
}
schreiben(plan, ordner);
process.exit(fehler ? 1 : 0);
