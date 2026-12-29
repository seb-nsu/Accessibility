// Prüft den Selbsttest: Hat der Supertest auf demo/kaputt.html alle eingebauten
// Barrieren gefunden – und auf der sauberen Seite keine Fehlalarme gemeldet?
// Außerdem: Sind alle Befunde in Storys aufgeteilt (reports/stories.json), jede mit Akzeptanzkriterien?
// Erwartungen: tests/selbsttest.erwartet.json
// Aufruf (nach dem Testlauf und "node scripts/report.ts"): node scripts/selbsttest-pruefen.ts
import fs from 'node:fs';

interface Erwartung {
  beschreibung: string;
  seite: string;
  kriterium?: string;
  art?: 'automatisch' | 'kandidat' | 'hinweis';
  /** Teilstring des Elements */
  element?: string;
  quelle?: string;
  titel?: string;
  /** Teilstring des Fundorts im Code */
  fundort?: string;
}
interface StoryErwartung {
  beschreibung: string;
  titel: string;
  epic?: string;
  abhaengig?: string;
}
interface Story {
  id: string;
  kind: string;
  title: string;
  parent?: string;
  rank?: number;
  status?: string;
  depends_on?: string[];
  acceptance_criteria: string[];
  a11y?: { befunde: string[]; kandidaten: string[] };
}
interface Eintrag {
  seite: string;
  kriterium: string;
  art: string;
  quelle: string;
  titel: string;
  schluessel: string;
  element?: string;
  blockierend: boolean;
  baseline?: { abgelaufen: boolean };
  fundort?: { datei: string };
}

const { erwartet, unerwartet, sauber, storys: storyErwartung = [] } = JSON.parse(fs.readFileSync('tests/selbsttest.erwartet.json', 'utf8')) as {
  erwartet: Erwartung[];
  /** Gegenproben: Stellen in kaputt.html, die richtig gebaut sind und nicht gemeldet werden dürfen */
  unerwartet: Erwartung[];
  sauber: string[];
  storys?: StoryErwartung[];
};
const { befunde } = JSON.parse(fs.readFileSync('reports/ergebnis.json', 'utf8')) as { befunde: Eintrag[] };

let fehler = 0;
console.log('Selbsttest – erwartete Befunde');
const passt = (e: Erwartung) =>
  befunde.some(
    (b) =>
      b.seite === e.seite &&
      (!e.kriterium || b.kriterium === e.kriterium) &&
      (!e.art || b.art === e.art) &&
      (!e.quelle || b.quelle.includes(e.quelle)) &&
      (!e.titel || b.titel.includes(e.titel)) &&
      (!e.element || (b.element ?? '').includes(e.element)) &&
      (!e.fundort || (b.fundort?.datei ?? '').includes(e.fundort)),
  );
for (const e of erwartet) {
  const treffer = passt(e);
  console.log(`${treffer ? '  ✓' : '  ✗'} ${e.beschreibung}`);
  if (!treffer) fehler++;
}

console.log('Selbsttest – Gegenproben (richtig gebaut, darf nicht gemeldet werden)');
for (const e of unerwartet) {
  const falsch = passt(e);
  console.log(`${falsch ? '  ✗' : '  ✓'} ${e.beschreibung}`);
  if (falsch) fehler++;
}

console.log('Selbsttest – keine Fehlalarme auf sauberen Seiten');
for (const s of sauber) {
  // Gestaltungshinweise gelten auf der sauberen Seite ebenfalls als Fehlalarm
  const falsch = befunde.filter((b) => b.seite === s && b.art !== 'kandidat');
  console.log(`${falsch.length ? '  ✗' : '  ✓'} ${s}: ${falsch.length} sichere Befunde und Hinweise`);
  for (const b of falsch) console.log(`      ${b.kriterium} ${b.titel} (${b.quelle})`);
  fehler += falsch.length;
}

console.log('Selbsttest – Storys');
const storys = JSON.parse(fs.readFileSync('reports/stories.json', 'utf8')) as Story[];
const pruefe = (ok: boolean, text: string) => {
  console.log(`${ok ? '  ✓' : '  ✗'} ${text}`);
  if (!ok) fehler++;
};
const offen = storys.filter((s) => s.kind === 'story' && s.status !== 'erledigt');
const epics = new Set(storys.filter((s) => s.kind === 'epic').map((s) => s.id));
const zugeordnet = new Map<string, number>();
for (const s of offen) for (const k of [...(s.a11y?.befunde ?? []), ...(s.a11y?.kandidaten ?? [])]) zugeordnet.set(k, (zugeordnet.get(k) ?? 0) + 1);
const hinweise = befunde.filter((b) => b.art === 'hinweis');
pruefe(
  hinweise.every((b) => !b.blockierend && b.kriterium === 'best-practice' && !zugeordnet.has(b.schluessel)),
  'Gestaltungshinweise blockieren nicht, nennen kein WCAG-Kriterium und stehen in keiner Story',
);
const ohneStory = befunde.filter((b) => b.art !== 'hinweis' && !(b.baseline && !b.baseline.abgelaufen) && zugeordnet.get(b.schluessel) !== 1);
pruefe(!ohneStory.length, `jeder Befund steht in genau einer Story (${ohneStory.length} Abweichungen)`);
for (const b of ohneStory.slice(0, 5)) console.log(`      ${b.seite} ${b.kriterium} ${b.titel}`);
pruefe(offen.every((s) => s.acceptance_criteria.length >= 2), 'jede Story hat mindestens 2 Akzeptanzkriterien');
pruefe(offen.every((s) => s.parent && epics.has(s.parent)), 'jede Story gehört zu einem vorhandenen Epic');
pruefe(
  offen.map((s) => s.rank).sort((a, b) => a! - b!).every((r, i) => r === i + 1),
  'Rang ist lückenlos 1 … n',
);
for (const e of storyErwartung) {
  const s = offen.find((x) => x.title === e.titel);
  const ab = e.abhaengig ? offen.find((x) => x.title === e.abhaengig) : undefined;
  pruefe(
    !!s && (!e.epic || s.parent === e.epic) && (!e.abhaengig || (!!ab && (s.depends_on ?? []).includes(ab.id) && s.rank! > ab.rank!)),
    e.beschreibung,
  );
}
const sauberStorys = offen.filter((s) => (s.a11y?.befunde ?? []).some((k) => sauber.some((p) => k.startsWith(`${p}|`))));
pruefe(!sauberStorys.length, `keine Story aus sicheren Befunden der sauberen Seiten (${sauberStorys.length})`);

if (fehler) {
  console.error(`\nSelbsttest fehlgeschlagen: ${fehler} Abweichung(en).`);
  process.exit(1);
}
console.log('\nSelbsttest bestanden.');
