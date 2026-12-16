// Entwurf einer Erklärung zur Barrierefreiheit aus dem letzten Lauf.
//
// Eingabe:  reports/ergebnis.json, optional reports/stories.json (dann sind die Barrieren nach Storys gruppiert)
// Ausgabe:  reports/erklaerung.md und reports/erklaerung.html
// Aufruf:   npm run erklaerung [-- --betreiber "Beispiel GmbH" --kontakt "barrierefreiheit@beispiel.de"]
//
// Nur ein Entwurf: Angaben in [eckigen Klammern] ergänzen und rechtlich prüfen lassen.
// Das BFSG verlangt Informationen zur Barrierefreiheit (§ 14 i. V. m. Anlage 3); öffentliche
// Stellen nutzen die Mustererklärung nach BITV 2.0. Die Struktur unten deckt die üblichen Punkte ab:
// Geltungsbereich, Stand der Vereinbarkeit, nicht barrierefreie Inhalte, Erstellung, Feedback, Durchsetzung.
import fs from 'node:fs';
import path from 'node:path';
import { KRITERIEN } from '../tests/helpers/wcag.ts';
import { markdownZuHtml } from './html.ts';
import type { Eintrag, Story } from './stories.ts';

const ordner = path.resolve((process.env.A11Y_REPORTS ?? '').trim() || 'reports');
const arg = (name: string, standard: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : standard;
};
const ergebnisDatei = path.join(ordner, 'ergebnis.json');
if (!fs.existsSync(ergebnisDatei)) {
  console.error(`${path.relative(process.cwd(), ergebnisDatei)} fehlt – zuerst "npm run supertest" ausführen.`);
  process.exit(1);
}
const { stand, befunde } = JSON.parse(fs.readFileSync(ergebnisDatei, 'utf8')) as { stand: string; befunde: Eintrag[] };
const storyDatei = path.join(ordner, 'stories.json');
const storys = fs.existsSync(storyDatei)
  ? (JSON.parse(fs.readFileSync(storyDatei, 'utf8')) as Story[]).filter((s) => s.kind === 'story' && s.status !== 'erledigt')
  : [];

const basis = (s: string) => s.replace(/ \((mobil|desktop|firefox|webkit)\)$/, '');
const offen = befunde.filter((b) => b.art === 'automatisch');
const kandidaten = befunde.filter((b) => b.art === 'kandidat');
const urls = [...new Map(befunde.map((b) => [basis(b.seite), b.url])).entries()];
const ursprung = urls[0] ? new URL(urls[0][1]).origin : '[Adresse der Website]';
const datum = stand.slice(0, 10).split('-').reverse().join('.');

const stufe = offen.length
  ? 'teilweise vereinbar'
  : kandidaten.length
    ? 'nach der automatischen Prüfung ohne gesicherte Barriere; die Bewertung der Verdachtsfälle steht aus'
    : 'nach der automatischen Prüfung ohne gesicherte Barriere; die manuelle Prüfung steht aus';

const z: string[] = [];
z.push('# Erklärung zur Barrierefreiheit (Entwurf)', '');
z.push(
  `> Automatisch erzeugter Entwurf vom ${datum}. Angaben in [eckigen Klammern] ergänzen, Text an die eigene Website anpassen und rechtlich prüfen lassen. ` +
    'Der Entwurf ersetzt weder die manuelle Prüfung noch eine Rechtsberatung.',
  '',
);
z.push('## Geltungsbereich', '');
z.push(
  `${arg('betreiber', '[Name des Unternehmens]')} ist bemüht, die Website ${ursprung} barrierefrei zugänglich zu machen. ` +
    'Maßstab sind die Anforderungen des Barrierefreiheitsstärkungsgesetzes (BFSG) und der harmonisierten Norm EN 301 549, die für Webinhalte die WCAG 2.2 in Stufe AA heranzieht.',
  '',
);
z.push('Diese Erklärung beruht auf einer Prüfung folgender Seiten:', '');
for (const [name, url] of urls) z.push(`- ${name}: ${url}`);
z.push('');
z.push('## Stand der Vereinbarkeit mit den Anforderungen', '');
z.push(`Die Website ist mit den Anforderungen ${stufe}.`, '');

z.push('## Nicht barrierefreie Inhalte', '');
if (!offen.length && !storys.length) {
  z.push('Die automatische Prüfung hat keine gesicherten Barrieren gefunden. [Ergebnis der manuellen Prüfung ergänzen.]', '');
} else if (storys.length) {
  z.push('Folgende Inhalte sind noch nicht oder nicht vollständig barrierefrei:', '');
  for (const s of storys.filter((x) => !x.a11y?.klaerung)) {
    const k = (s.a11y?.kriterien ?? []).map((x) => (KRITERIEN[x] ? `${x} ${KRITERIEN[x].name}` : x)).join(', ');
    const seiten = (s.a11y?.seiten ?? []).map((x) => x.name).join(', ');
    z.push(`- **${s.title}** (WCAG ${k}; betrifft: ${seiten}). Behebung geplant bis [Datum].`);
  }
  z.push('');
} else {
  const proKriterium = new Map<string, Set<string>>();
  for (const b of offen) {
    const set = proKriterium.get(b.kriterium) ?? new Set<string>();
    set.add(basis(b.seite));
    proKriterium.set(b.kriterium, set);
  }
  z.push('Folgende Anforderungen sind noch nicht vollständig erfüllt:', '');
  for (const [k, s] of [...proKriterium].sort()) z.push(`- WCAG ${k}${KRITERIEN[k] ? ` ${KRITERIEN[k].name}` : ''} (betrifft: ${[...s].join(', ')}). Behebung geplant bis [Datum].`);
  z.push('');
}
z.push('[Ausnahmen wegen unverhältnismäßiger Belastung nach § 17 BFSG nur mit dokumentierter Begründung aufführen.]', '');

z.push('## Erstellung dieser Erklärung', '');
z.push(
  `Die Erklärung wurde am ${datum} erstellt. Grundlage ist eine Selbstbewertung: automatische Prüfung mit dem Barrierefreiheits-Supertest ` +
    '(axe-core sowie Skripte für Tastatur, Fokus, Kontrast, Zoom, Reflow, Formulare und Darstellungsmodi) und [Umfang der manuellen Prüfung, z. B. Screenreader-Test mit NVDA am …].',
  '',
);
z.push('## Feedback und Kontakt', '');
z.push(
  `Barrieren melden Sie bitte an ${arg('kontakt', '[E-Mail-Adresse oder Kontaktformular]')}. Wir antworten innerhalb von [Frist, z. B. 14 Tagen].`,
  '',
);
z.push('## Durchsetzung', '');
z.push(
  'Für die Marktüberwachung nach dem BFSG ist die Marktüberwachungsstelle der Länder für die Barrierefreiheit von Produkten und Dienstleistungen (MLBF) in Magdeburg zuständig. ' +
    '[Aktuelle Kontaktdaten der MLBF und ggf. Schlichtungsstelle ergänzen.]',
  '',
);
const md = z.join('\n');
fs.mkdirSync(ordner, { recursive: true });
fs.writeFileSync(path.join(ordner, 'erklaerung.md'), md);
fs.writeFileSync(path.join(ordner, 'erklaerung.html'), markdownZuHtml(md, 'Erklärung zur Barrierefreiheit (Entwurf)'));
console.log(`Entwurf geschrieben: ${path.relative(process.cwd(), ordner)}/erklaerung.{md,html}`);
