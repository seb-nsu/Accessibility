// Teilt die Befunde des Berichts in Entwicklungsstorys auf (nur als Datei, kein Tracker-Zugriff).
//
// Eingabe:  reports/ergebnis.json (npm run report), optional a11y-bewertung.json (Urteile zu Kandidaten)
// Ausgabe:  reports/stories.json  Epics und Storys im Eingabeformat von Backlog-Check (Liste)
//           reports/stories.csv   dieselben Einträge, Semikolon-getrennt (Import in Jira, Azure DevOps, Excel)
//           reports/stories.md    Umsetzungsplan zum Lesen; reports/stories.html als Webseite
//
// Regeln (docs/story-konzept.md):
//   eine Story = eine Ursache (Kriterium + Regel/Familie), egal auf wie vielen Seiten;
//   zu groß (> 8 Elemente oder > 3 Seiten) → je Seite geteilt;
//   offene Kandidaten ohne passende Story → eine Klärungs-Story je Epic;
//   Baseline-Befunde → keine Story, Verweis auf ihr Ticket;
//   Gestaltungshinweise (art „hinweis“) → keine Story, sie stehen nur im Bericht.
//
// Aufruf: node scripts/stories.ts [--katalog] [--vorher <stories.json>]
//   --katalog  Maßnahmenkatalog für fremde Seiten: ohne Schätzung, ohne Abhängigkeiten
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KRITERIEN, enKlausel } from '../tests/helpers/wcag.ts';
import { markdownZuHtml } from './html.ts';

type Schweregrad = 'Kritisch' | 'Hoch' | 'Mittel' | 'Gering';
export interface Eintrag {
  seite: string;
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
  baseline?: { ticket: string; bis: string; abgelaufen: boolean };
  schluessel: string;
  blockierend: boolean;
  pruefung: string;
  fundort?: { datei: string; zeile: number; genauigkeit: string };
}

export interface Story {
  id: string;
  kind: 'epic' | 'story';
  title: string;
  description: string;
  acceptance_criteria: string[];
  estimate?: number;
  priority?: 'must' | 'should' | 'could';
  rank?: number;
  depends_on?: string[];
  parent?: string;
  status?: string;
  /** Zusatzfelder; Backlog-Check ignoriert sie */
  a11y?: {
    kriterien: string[];
    en301549: string[];
    seiten: { name: string; url: string }[];
    pruefungen: string[];
    befunde: string[];
    kandidaten: string[];
    klaerung?: boolean;
    fundorte?: string[];
    retest?: { datum: string; bestanden: boolean; offen: number; neu: number };
    behoben?: string;
  };
}

/** Urteil eines Menschen zu einem Kandidaten (a11y-bewertung.json, eingecheckt). */
interface Bewertung {
  kriterium: string;
  element?: string;
  seite?: string;
  titel?: string;
  urteil: 'befund' | 'kein-problem';
  schweregrad?: Schweregrad;
  grund: string;
}

// ---------- Epics ----------
const EPICS = {
  tastatur: {
    id: 'A11Y-E-TASTATUR',
    title: 'Bedienung per Tastatur',
    description:
      'Alle Funktionen sind ohne Maus bedienbar, der Fokus ist jederzeit sichtbar und nie verdeckt. Wichtig für Tastatur-, Screenreader- und Sprachsteuerungsnutzer:innen.',
    kriterien: ['2.1.1', '2.1.2', '2.1.4', '2.4.1', '2.4.3', '2.4.7', '2.4.11', '3.2.1'],
  },
  farbe: {
    id: 'A11Y-E-FARBE',
    title: 'Farbe und Kontrast',
    description:
      'Texte und Bedienelemente sind auch bei Sehschwäche, im Dunkelmodus und im Kontrastmodus gut erkennbar; Farbe trägt nie allein eine Information.',
    kriterien: ['1.4.1', '1.4.3', '1.4.11'],
  },
  formulare: {
    id: 'A11Y-E-FORMULARE',
    title: 'Formulare und Eingaben',
    description:
      'Jedes Feld ist beschriftet, Fehler werden erkannt, beschrieben und angesagt; Eingaben lösen keine unerwarteten Seitenwechsel aus.',
    kriterien: ['1.3.5', '3.2.2', '3.3.1', '3.3.2', '3.3.3', '3.3.4', '3.3.7', '3.3.8', '4.1.3'],
  },
  struktur: {
    id: 'A11Y-E-STRUKTUR',
    title: 'Struktur und Semantik',
    description:
      'Bilder, Links, Überschriften, Sprache und Rollen sind so ausgezeichnet, dass Screenreader und andere Hilfsmittel die Seite richtig wiedergeben.',
    kriterien: ['1.1.1', '1.3.1', '1.3.2', '2.4.2', '2.4.4', '2.4.6', '2.5.3', '3.1.1', '3.1.2', '3.2.6', '4.1.2'],
  },
  layout: {
    id: 'A11Y-E-LAYOUT',
    title: 'Layout, Zoom und Zielgröße',
    description:
      'Die Seite bleibt bei 200 % Zoom, 320 px Breite und größeren Textabständen vollständig nutzbar; Klickziele sind groß genug.',
    kriterien: ['1.3.4', '1.4.4', '1.4.10', '1.4.12', '1.4.13', '2.5.8'],
  },
  medien: {
    id: 'A11Y-E-MEDIEN',
    title: 'Bewegung und Medien',
    description:
      'Videos haben Untertitel; Bewegung lässt sich anhalten und nimmt auf die Einstellung „weniger Bewegung“ Rücksicht. Wichtig für gehörlose Menschen und für Menschen, die Bewegung ablenkt oder krank macht.',
    kriterien: ['1.2.1', '1.2.2', '1.2.3', '1.2.4', '1.2.5', '1.4.2', '2.2.1', '2.2.2', '2.3.1'],
  },
  dokumente: {
    id: 'A11Y-E-DOKUMENTE',
    title: 'Barrierefreie Dokumente',
    description:
      'Verlinkte PDF-Dateien sind getaggt, nennen Sprache und Titel und lassen sich mit Screenreader in sinnvoller Reihenfolge lesen.',
    kriterien: [],
  },
} as const;
type EpicSchluessel = keyof typeof EPICS;

/** axe-Regeln zu Formularfeldern gehören zum Epic Formulare, auch wenn axe sie 4.1.2 oder 1.3.1 zuordnet. */
const FORMULAR_REGELN = new Set(['label', 'select-name', 'autocomplete-valid', 'label-title-only', 'form-field-multiple-labels']);

const regelVon = (quelle: string) => /axe-core \(([\w-]+)\)/.exec(quelle)?.[1];

function epicVon(b: Eintrag): EpicSchluessel {
  if (b.quelle.includes('dokumente-skript')) return 'dokumente';
  if (FORMULAR_REGELN.has(regelVon(b.quelle) ?? '')) return 'formulare';
  for (const [k, e] of Object.entries(EPICS)) if ((e.kriterien as readonly string[]).includes(b.kriterium)) return k as EpicSchluessel;
  return 'struktur';
}

/** Ursache: gleiche Familie = gleiche Behebung. */
function familie(b: Eintrag): string {
  if (b.quelle.includes('dokumente-skript')) return `pdf|${b.element ?? b.hilfe ?? ''}`;
  if (b.kriterium === '2.4.7') return 'fokus-sichtbar';
  if (b.kriterium === '1.4.3') return 'textkontrast';
  const regel = regelVon(b.quelle);
  if (regel) return `axe:${regel}`;
  return `${b.kriterium}|${b.titel.replace(/\s*\(.*\)$/, '')}`;
}

// ---------- Texte je Ursache ----------
interface Vorlage {
  titel: string;
  nutzen: string;
  verhalten: string[];
  manuell?: string;
}
const NUTZER = {
  tastatur: 'Tastaturnutzer:in',
  screenreader: 'Screenreader-Nutzer:in',
  seh: 'Mensch mit Sehschwäche',
  alle: 'Besucher:in mit Einschränkung',
};
const VORLAGEN: Record<string, Vorlage> = {
  'fokus-sichtbar': {
    titel: 'Einheitlichen Fokusindikator einführen',
    nutzen: `Als ${NUTZER.tastatur} möchte ich jederzeit sehen, wo der Fokus steht, damit ich die Seite ohne Maus bedienen kann.`,
    verhalten: [
      'Gegeben ein fokussierbares Element, wenn es per Tab den Fokus erhält, dann wechseln mindestens 25 % seines Umfangs die Farbe mit einem Kontrast von mindestens 3:1.',
      'Gegeben der Kontrastmodus (forced-colors: active), wenn ein Element den Fokus erhält, dann ist eine outline von mindestens 2 px sichtbar.',
    ],
  },
  '2.4.11': {
    titel: 'Fokussierte Elemente nicht verdecken',
    nutzen: `Als ${NUTZER.tastatur} möchte ich das fokussierte Element sehen, damit ich weiß, wo ich mich befinde.`,
    verhalten: [
      'Gegeben ein fixierter Bereich (Kopfzeile, Banner, Chat), wenn ein Element darunter den Fokus erhält, dann bleibt mindestens 1 px des Elements sichtbar (scroll-padding oder Verschieben).',
    ],
  },
  '2.1.2': {
    titel: 'Tastaturfalle beseitigen',
    nutzen: `Als ${NUTZER.tastatur} möchte ich jedes Element mit Tab wieder verlassen, damit ich die übrige Seite erreiche.`,
    verhalten: ['Gegeben der Fokus im betroffenen Element, wenn Tab oder Umschalt+Tab gedrückt wird, dann wechselt der Fokus mit 1 Tastendruck zum nächsten bzw. vorigen Element.'],
  },
  '2.1.1': {
    titel: 'Klickbare Elemente per Tastatur bedienbar machen',
    nutzen: `Als ${NUTZER.tastatur} möchte ich alle Funktionen ohne Maus auslösen, damit ich nicht ausgeschlossen bin.`,
    verhalten: [
      'Gegeben ein klickbares Element, wenn es per Tab erreicht und Enter (bei Knöpfen auch Leertaste) gedrückt wird, dann löst es dieselbe Aktion aus wie ein Mausklick.',
      'Jedes betroffene Element ist ein natives button- oder a-Element oder hat role, tabindex="0" und Tastenbehandlung.',
    ],
    manuell: 'Ein Mensch bestätigt mit Tastatur allein, dass alle betroffenen Funktionen erreichbar sind.',
  },
  '2.4.1': {
    titel: 'Sprunglink zum Hauptinhalt ergänzen',
    nutzen: `Als ${NUTZER.tastatur} möchte ich wiederkehrende Blöcke überspringen, damit ich den Inhalt mit 1 Tastendruck erreiche.`,
    verhalten: ['Gegeben die Seite ist geladen, wenn einmal Tab gedrückt wird, dann erscheint ein sichtbarer Link „Zum Inhalt springen“, der den Fokus auf main setzt.'],
  },
  '2.4.3': {
    titel: 'Fokusreihenfolge an die Lesereihenfolge anpassen',
    nutzen: `Als ${NUTZER.tastatur} möchte ich, dass der Fokus der Lesereihenfolge folgt, damit ich mich orientieren kann.`,
    verhalten: ['Gegeben die Seite, wenn mit Tab durchlaufen wird, dann springt der Fokus nie zurück zu einem Element weiter oben (kein positives tabindex).'],
  },
  '3.2.1': {
    titel: 'Keinen Kontextwechsel beim Fokussieren auslösen',
    nutzen: `Als ${NUTZER.tastatur} möchte ich Elemente fokussieren können, ohne dass sich die Seite ändert, damit ich nicht die Orientierung verliere.`,
    verhalten: ['Gegeben ein betroffenes Element, wenn es den Fokus erhält, dann bleibt die URL gleich und es öffnet sich kein neues Fenster.'],
  },
  textkontrast: {
    titel: 'Textfarben auf mindestens 4,5:1 Kontrast anheben',
    nutzen: `Als ${NUTZER.seh} möchte ich alle Texte lesen können, damit ich keine Information verpasse.`,
    verhalten: [
      'Gegeben normaler Text, dann beträgt sein Kontrast zum Hintergrund mindestens 4,5:1; großer Text (ab 18 pt, fett ab 14 pt) mindestens 3:1.',
      'Gegeben der Dunkelmodus (prefers-color-scheme: dark), dann gelten dieselben Werte.',
    ],
  },
  '1.4.11': {
    titel: 'Begrenzung von Bedienelementen sichtbar machen',
    nutzen: `Als ${NUTZER.seh} möchte ich Eingabefelder und Knöpfe als solche erkennen, damit ich sie finde.`,
    verhalten: ['Gegeben ein betroffenes Bedienelement, dann hat sein Rahmen oder seine Fläche einen Kontrast von mindestens 3:1 zur Umgebung.'],
  },
  'axe:image-alt': {
    titel: 'Alternativtexte für Bilder ergänzen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich wissen, was ein Bild zeigt, damit ich dieselbe Information erhalte.`,
    verhalten: ['Jedes betroffene Bild hat ein alt-Attribut: bei Inhaltsbildern eine Beschreibung des Zwecks in höchstens 150 Zeichen, bei Schmuckbildern alt="".'],
    manuell: 'Ein Mensch bestätigt für jedes betroffene Bild, dass der Alternativtext den Zweck beschreibt und kein Dateiname ist.',
  },
  'axe:label': {
    titel: 'Formularfelder beschriften',
    nutzen: `Als ${NUTZER.screenreader} möchte ich zu jedem Feld hören, was einzugeben ist, damit ich das Formular ausfüllen kann.`,
    verhalten: ['Jedes betroffene Feld hat ein sichtbares label-Element, das über for/id verknüpft ist.'],
    manuell: 'Mit NVDA oder VoiceOver wird jedes betroffene Feld mit seiner Beschriftung und Rolle angesagt.',
  },
  'axe:select-name': {
    titel: 'Auswahllisten beschriften',
    nutzen: `Als ${NUTZER.screenreader} möchte ich wissen, wofür eine Auswahlliste dient, damit ich richtig auswähle.`,
    verhalten: ['Jede betroffene Auswahlliste hat ein sichtbares, verknüpftes label-Element.'],
  },
  'axe:html-has-lang': {
    titel: 'Seitensprache im Layout setzen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich, dass Texte in der richtigen Sprache vorgelesen werden, damit ich sie verstehe.`,
    verhalten: ['Das html-Element jeder Seite hat ein gültiges lang-Attribut (z. B. lang="de"), gesetzt in der gemeinsamen Layout-Vorlage.'],
  },
  'axe:html-lang-valid': {
    titel: 'Gültige Seitensprache setzen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich, dass Texte in der richtigen Sprache vorgelesen werden, damit ich sie verstehe.`,
    verhalten: ['Das lang-Attribut des html-Elements enthält einen gültigen Sprachcode nach BCP 47 (z. B. de, de-DE, en).'],
  },
  'axe:document-title': {
    titel: 'Aussagekräftige Seitentitel setzen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich am Titel erkennen, auf welcher Seite ich bin, damit ich zwischen Tabs wechseln kann.`,
    verhalten: ['Jede betroffene Seite hat ein title-Element nach dem Muster „Seitenname – Website“.'],
  },
  'axe:link-name': {
    titel: 'Links mit zugänglichem Namen versehen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich hören, wohin ein Link führt, damit ich ihn gezielt nutze.`,
    verhalten: ['Jeder betroffene Link hat einen Text, ein alt-Attribut am Bild oder ein aria-label mit mindestens 2 Wörtern zum Ziel.'],
  },
  'axe:button-name': {
    titel: 'Knöpfe mit zugänglichem Namen versehen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich hören, was ein Knopf tut, damit ich ihn gezielt nutze.`,
    verhalten: ['Jeder betroffene Knopf hat einen sichtbaren Text oder ein aria-label, das die Aktion nennt.'],
  },
  'axe:target-size': {
    titel: 'Klickziele auf mindestens 24 px vergrößern',
    nutzen: `Als ${NUTZER.alle} (z. B. mit Tremor) möchte ich Ziele sicher treffen, damit ich nichts Falsches auslöse.`,
    verhalten: ['Jedes betroffene Ziel ist mindestens 24 × 24 px groß oder hat 24 px Abstand zur Mitte des nächsten Ziels.'],
  },
  '1.4.10': {
    titel: 'Seite bei 320 px Breite ohne Querscrollen darstellen',
    nutzen: `Als ${NUTZER.seh} mit 400 % Zoom möchte ich nur senkrecht scrollen, damit ich Zeilen nicht hin und her verfolgen muss.`,
    verhalten: ['Gegeben ein Fenster von 320 × 640 CSS-Pixeln, dann ist die Seite höchstens 320 px breit; nur Tabellen, Karten und Code dürfen in einem eigenen Container scrollen.'],
  },
  '1.4.12': {
    titel: 'Text bei größeren Textabständen vollständig zeigen',
    nutzen: `Als Mensch mit Leseschwäche möchte ich Abstände vergrößern, damit ich den Text leichter lese.`,
    verhalten: ['Gegeben Zeilenhöhe 1,5, Absatzabstand 2em, Buchstabenabstand 0,12em und Wortabstand 0,16em, dann wird kein Text abgeschnitten oder überlagert.'],
  },
  '1.4.4': {
    titel: 'Text bei 200 % Zoom vollständig zeigen',
    nutzen: `Als ${NUTZER.seh} möchte ich auf 200 % vergrößern, damit ich den Text lesen kann.`,
    verhalten: ['Gegeben 200 % Browser-Zoom, dann ist jeder Text vollständig sichtbar; Container nutzen min-height statt height.'],
  },
  '1.4.13': {
    titel: 'Tooltips per Esc schließbar und überfahrbar machen',
    nutzen: `Als ${NUTZER.seh} mit Bildschirmlupe möchte ich Tooltips lesen und schließen können, damit sie mir nichts verdecken.`,
    verhalten: [
      'Gegeben ein sichtbarer Tooltip, wenn Esc gedrückt wird, dann verschwindet er, ohne dass sich der Fokus bewegt.',
      'Gegeben ein sichtbarer Tooltip, wenn der Mauszeiger vom Auslöser auf den Tooltip bewegt wird, dann bleibt er sichtbar.',
    ],
  },
  '3.2.2': {
    titel: 'Seitenwechsel erst nach Bestätigung auslösen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich Optionen durchgehen, ohne dass die Seite wechselt, damit ich in Ruhe auswähle.`,
    verhalten: ['Gegeben eine betroffene Auswahl, wenn eine andere Option gewählt wird, dann bleibt die URL gleich, bis ein Knopf „Anwenden“ gedrückt wird.'],
  },
  '3.3.8': {
    titel: 'Einfügen in Passwortfelder erlauben',
    nutzen: `Als Nutzer:in eines Passwortmanagers möchte ich Zugangsdaten einfügen, damit ich mich ohne Abtippen anmelde.`,
    verhalten: ['Gegeben ein Passwortfeld, wenn Strg+V gedrückt wird, dann steht der eingefügte Text im Feld.'],
  },
  '3.3.1': {
    titel: 'Fehlermeldungen im Formular anzeigen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich erfahren, welches Feld fehlerhaft ist, damit ich es korrigieren kann.`,
    verhalten: ['Gegeben ein leeres Pflichtfeld, wenn das Formular abgeschickt wird, dann steht beim Feld eine Fehlermeldung in Textform, verknüpft über aria-describedby, und das Feld hat aria-invalid="true".'],
    manuell: 'Mit NVDA oder VoiceOver wird die Fehlermeldung beim Fokussieren des Feldes angesagt.',
  },
  '4.1.3': {
    titel: 'Statusmeldungen ansagen lassen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich Erfolgs- und Statusmeldungen hören, damit ich weiß, ob meine Aktion geklappt hat.`,
    verhalten: ['Gegeben eine Statusmeldung nach dem Absenden, dann steht sie in einem Element mit role="status" oder aria-live="polite", das schon beim Laden vorhanden ist.'],
  },
  '3.2.6': {
    titel: 'Hilfe-Link überall an derselben Stelle ausgeben',
    nutzen: `Als ${NUTZER.alle} möchte ich Hilfe immer an derselben Stelle finden, damit ich nicht suchen muss.`,
    verhalten: ['Der Hilfe- bzw. Kontaktlink steht auf allen geprüften Seiten im selben Bereich (z. B. Fußzeile) und in derselben Reihenfolge.'],
  },
  '2.4.4|Linktext sagt nichts über das Ziel': {
    titel: 'Linktexte mit Ziel benennen',
    nutzen: `Als ${NUTZER.screenreader} möchte ich in der Linkliste erkennen, wohin ein Link führt, damit ich ohne Umgebungstext navigiere.`,
    verhalten: ['Kein Link heißt nur „hier“, „mehr“ oder „weiter“; der Linktext oder ein aria-label nennt das Ziel.'],
  },
  '1.1.1|Grafik ohne Namen': {
    titel: 'Grafiken benennen oder als Schmuck markieren',
    nutzen: `Als ${NUTZER.screenreader} möchte ich wissen, was eine Grafik zeigt, damit ich dieselbe Information erhalte.`,
    verhalten: ['Jede betroffene svg- oder canvas-Grafik hat role="img" und ein aria-label mit ihrem Zweck oder, wenn sie Schmuck ist, aria-hidden="true".'],
    manuell: 'Ein Mensch bestätigt für jede betroffene Grafik, ob sie Information trägt und der Name den Zweck beschreibt.',
  },
  '2.2.2': {
    titel: 'Bewegte Inhalte anhaltbar machen',
    nutzen: 'Als Mensch, den Bewegung ablenkt oder krank macht, möchte ich sie anhalten, damit ich die Seite lesen kann.',
    verhalten: [
      'Gegeben eine Bewegung, die von selbst startet und länger als 5 Sekunden läuft, wenn der Knopf zum Anhalten per Maus oder Tastatur gedrückt wird, dann steht sie still.',
      'Gegeben die Einstellung „weniger Bewegung“ (prefers-reduced-motion: reduce), wenn die Seite geladen ist, dann läuft die Bewegung nicht.',
    ],
  },
  'axe:video-caption': {
    titel: 'Untertitel für Videos bereitstellen',
    nutzen: 'Als gehörloser Mensch möchte ich lesen, was im Video gesprochen wird, damit ich seinen Inhalt verstehe.',
    verhalten: ['Jedes betroffene Video mit Ton hat ein track-Element mit kind="captions", das lädt und mindestens 1 Untertitel enthält.'],
    manuell: 'Ein Mensch sieht jedes betroffene Video einmal an und bestätigt, dass die Untertitel Sprache und wichtige Geräusche vollständig wiedergeben.',
  },
  '1.2.2|Untertitelspur ohne Inhalt': {
    titel: 'Defekte Untertitelspuren reparieren',
    nutzen: 'Als gehörloser Mensch möchte ich vorhandene Untertitel auch sehen, damit ich den Inhalt des Videos verstehe.',
    verhalten: ['Jede betroffene Untertiteldatei lädt mit Status 200 und enthält mindestens 1 Untertitel.'],
    manuell: 'Ein Mensch sieht jedes betroffene Video einmal mit eingeschalteten Untertiteln an.',
  },
  '1.2.2|Eingebettetes Video: Untertitel prüfen': {
    titel: 'Untertitel für eingebettete Videos hinterlegen',
    nutzen: 'Als gehörloser Mensch möchte ich lesen, was im eingebetteten Video gesprochen wird, damit ich seinen Inhalt verstehe.',
    verhalten: ['Jedes betroffene Video bietet im Player des Anbieters geprüfte, nicht nur automatisch erzeugte Untertitel an.'],
    manuell: 'Ein Mensch sieht jedes betroffene Video einmal mit eingeschalteten Untertiteln an.',
  },
  'axe:autocomplete-valid': {
    titel: 'Gültige autocomplete-Werte setzen',
    nutzen: 'Als Mensch mit motorischer Einschränkung möchte ich, dass der Browser meine Daten einträgt, damit ich wenig tippen muss.',
    verhalten: ['Jedes betroffene Feld nutzt einen Wert aus der Liste des HTML-Standards, der zum Zweck des Feldes passt (z. B. email, tel, given-name).'],
  },
  '1.3.5': {
    titel: 'autocomplete-Werte an den Zweck des Feldes anpassen',
    nutzen: 'Als Mensch mit motorischer Einschränkung möchte ich, dass der Browser die richtigen Daten einträgt, damit ich wenig tippen muss.',
    verhalten: ['Jedes betroffene Feld nutzt einen Wert aus der Liste des HTML-Standards, der zu Feldtyp und Zweck passt (z. B. type="email" mit autocomplete="email").'],
  },
  'axe:label-content-name-mismatch': {
    titel: 'Sichtbare Beschriftung in den zugänglichen Namen übernehmen',
    nutzen: `Als Nutzer:in einer Sprachsteuerung möchte ich Elemente mit ihrem sichtbaren Text ansprechen, damit „Klicke …“ funktioniert.`,
    verhalten: ['Bei jedem betroffenen Element beginnt der zugängliche Name mit dem sichtbaren Text (aria-label entfernt oder angepasst).'],
  },
};

function vorlageFuer(fam: string, b: Eintrag): Vorlage {
  if (fam.startsWith('pdf|')) {
    const datei = /\$="([^"]+)"/.exec(b.element ?? '')?.[1] ?? 'PDF';
    return {
      titel: `PDF „${datei}“ barrierefrei bereitstellen`,
      nutzen: `Als ${NUTZER.screenreader} möchte ich das Dokument in sinnvoller Reihenfolge mit Überschriften hören, damit ich seinen Inhalt nutzen kann.`,
      verhalten: ['Die Datei ist getaggt (PDF/UA), nennt eine Dokumentsprache und zeigt ihren Titel statt des Dateinamens an; PAC oder veraPDF melden 0 Fehler.'],
      manuell: 'Ein Mensch liest das Dokument einmal mit NVDA oder VoiceOver und bestätigt Reihenfolge, Überschriften und Alternativtexte.',
    };
  }
  const v = VORLAGEN[fam] ?? VORLAGEN[b.kriterium];
  if (v) return v;
  const k = KRITERIEN[b.kriterium];
  return {
    titel: k ? `Kriterium „${k.name}“ erfüllen` : `Barriere beheben: ${b.titel}`,
    nutzen: `Als ${NUTZER.alle} möchte ich diese Stelle ohne Barriere nutzen, damit ich dieselben Informationen und Funktionen erhalte.`,
    verhalten: [`Die betroffenen Elemente erfüllen WCAG ${b.kriterium}${k ? ` (${k.name})` : ''}; Hinweis des Prüfwerkzeugs: ${b.titel}.`],
  };
}

// ---------- Hilfen ----------
const RANG: Record<Schweregrad, number> = { Kritisch: 0, Hoch: 1, Mittel: 2, Gering: 3 };
const seiteBasis = (s: string) => s.replace(/ \((mobil|desktop|firefox|webkit)\)$/, '');
const hash = (s: string, n = 4) => crypto.createHash('sha1').update(s).digest('hex').slice(0, n);
const fibo = (n: number) => [1, 2, 3, 5, 8].find((f) => f >= n) ?? 8;
/** BC-16 erkennt „<…>“ als Platzhalter; spitze Klammern aus Prüftexten daher ersetzen. */
const sauber = (s: string) => s.replace(/<([^<>]{0,60})>/g, '‹$1›');
/** Prüfungsname im Rohbefund → Wert für A11Y_PRUEFUNGEN */
const PRUEFUNG_FUER: Record<string, string> = { struktur: 'axe', kontrastmodus: 'darstellung', dunkelmodus: 'darstellung' };

function bewertungLaden(): Bewertung[] {
  const datei = path.join(process.cwd(), 'a11y-bewertung.json');
  return fs.existsSync(datei) ? (JSON.parse(fs.readFileSync(datei, 'utf8')) as Bewertung[]) : [];
}
function urteil(b: Eintrag, liste: Bewertung[]): Bewertung | undefined {
  return liste.find(
    (u) =>
      u.kriterium === b.kriterium &&
      (!u.element || u.element === b.element) &&
      (!u.seite || u.seite === seiteBasis(b.seite)) &&
      (!u.titel || b.titel.includes(u.titel)),
  );
}

interface Gruppe {
  schluessel: string;
  epic: EpicSchluessel;
  fam: string;
  sicher: Eintrag[];
  kandidaten: Eintrag[];
  klaerung: boolean;
}

export interface Plan {
  stand: string;
  ziel: string;
  katalog: boolean;
  eintraege: Story[];
  baseline: Eintrag[];
  verworfen: { b: Eintrag; grund: string }[];
  behoben: Story[];
}

// ---------- Planen ----------
export function planen(befunde: Eintrag[], opts: { katalog: boolean; vorher?: Story[]; bewertung?: Bewertung[] }): Plan {
  const bewertung = opts.bewertung ?? [];
  const baseline: Eintrag[] = [];
  const verworfen: { b: Eintrag; grund: string }[] = [];
  const gruppen = new Map<string, Gruppe>();

  for (const original of befunde) {
    if (original.art === 'hinweis') continue;
    if (original.baseline && !original.baseline.abgelaufen) {
      baseline.push(original);
      continue;
    }
    let b = original;
    let istKandidat = b.art === 'kandidat';
    if (istKandidat) {
      const u = urteil(b, bewertung);
      if (u?.urteil === 'kein-problem') {
        verworfen.push({ b, grund: u.grund });
        continue;
      }
      if (u?.urteil === 'befund') {
        b = { ...b, schweregrad: u.schweregrad ?? b.schweregrad };
        istKandidat = false;
      }
    }
    const fam = familie(b);
    const g = gruppen.get(fam) ?? { schluessel: fam, epic: epicVon(b), fam, sicher: [], kandidaten: [], klaerung: false };
    (istKandidat ? g.kandidaten : g.sicher).push(b);
    gruppen.set(fam, g);
  }

  // Gruppen ohne sicheren Befund → Klärungs-Story je Epic
  const klaerung = new Map<EpicSchluessel, Gruppe>();
  for (const [fam, g] of [...gruppen]) {
    if (g.sicher.length) continue;
    gruppen.delete(fam);
    const k = klaerung.get(g.epic) ?? { schluessel: `klaerung|${g.epic}`, epic: g.epic, fam: 'klaerung', sicher: [], kandidaten: [], klaerung: true };
    k.kandidaten.push(...g.kandidaten);
    klaerung.set(g.epic, k);
  }

  // Zu große Gruppen je Seite teilen (entspricht BC-03)
  const fertig: Gruppe[] = [];
  for (const g of gruppen.values()) {
    const elemente = new Set(g.sicher.map((b) => b.element ?? ''));
    const seiten = new Set(g.sicher.map((b) => seiteBasis(b.seite)));
    const global = ['fokus-sichtbar', 'textkontrast', 'axe:html-has-lang', '2.4.1|Kein Skip-Link'].includes(g.fam);
    if (!global && (elemente.size > 8 || seiten.size > 3) && seiten.size > 1) {
      for (const s of seiten) {
        fertig.push({
          ...g,
          schluessel: `${g.schluessel}|${s}`,
          sicher: g.sicher.filter((b) => seiteBasis(b.seite) === s),
          kandidaten: g.kandidaten.filter((b) => seiteBasis(b.seite) === s),
        });
      }
    } else fertig.push(g);
  }
  fertig.push(...klaerung.values());

  // Storys bauen
  const ids = new Set<string>();
  const neueId = (s: string) => {
    for (let n = 4; ; n++) {
      const id = `A11Y-${hash(s, n)}`;
      if (!ids.has(id)) {
        ids.add(id);
        return id;
      }
    }
  };
  const famZuId = new Map<string, string>();
  const storys: (Story & { _sort: number[]; _fam: string })[] = fertig.map((g) => {
    const alle = [...g.sicher, ...g.kandidaten];
    const erster = (g.sicher[0] ?? g.kandidaten[0])!;
    const v = g.klaerung ? undefined : vorlageFuer(g.fam, erster);
    const seitenListe = [...new Map(alle.map((b) => [seiteBasis(b.seite), b.url])).entries()].map(([name, url]) => ({ name, url }));
    const seitenText = seitenListe.map((s) => s.name).join(', ');
    const kriterien = [...new Set(alle.map((b) => b.kriterium))].sort();
    const en = [...new Set(alle.map((b) => b.en ?? enKlausel(b.kriterium)).filter(Boolean) as string[])];
    const pruefungen = [...new Set(alle.map((b) => PRUEFUNG_FUER[b.pruefung] ?? b.pruefung))];
    if (pruefungen.includes('darstellung') && !pruefungen.includes('axe')) pruefungen.push('axe');
    const elemente = [...new Set(alle.map((b) => b.element).filter(Boolean) as string[])];
    const fundorte = [...new Set(alle.map((b) => (b.fundort ? `${b.fundort.datei}:${b.fundort.zeile}` : '')).filter(Boolean))];
    const schwerster = alle.reduce((a, b) => (RANG[b.schweregrad] < RANG[a.schweregrad] ? b : a), erster).schweregrad;
    const blockierend = g.sicher.filter((b) => b.blockierend).length;
    const id = neueId(g.schluessel);
    if (!famZuId.has(g.fam)) famZuId.set(g.fam, id);
    const kName = (k: string) => (KRITERIEN[k] ? `${k} ${KRITERIEN[k].name}` : k);

    const titel = g.klaerung ? `Verdachtsfälle zu „${EPICS[g.epic].title}“ bewerten` : v!.titel;
    const nutzen = g.klaerung
      ? `Als Team möchten wir wissen, welche der ${g.kandidaten.length} Verdachtsfälle echte Barrieren sind, damit wir nur wirkliche Probleme einplanen.`
      : v!.nutzen;
    const zeilen = [
      nutzen,
      '',
      g.klaerung
        ? `Verdachtsfälle der Skripte (${g.kandidaten.length}) auf ${seitenListe.length} Seite(n): ${seitenText}.`
        : `Fasst ${g.sicher.length} Befund(e)${g.kandidaten.length ? ` und ${g.kandidaten.length} Verdachtsfall/-fälle` : ''} auf ${seitenListe.length} Seite(n) zusammen: ${seitenText}.`,
      `Kriterien: ${kriterien.map((k) => `WCAG ${kName(k)}`).join('; ')} · EN 301 549 ${en.join(', ')}.`,
    ];
    if (elemente.length) zeilen.push(`Elemente: ${elemente.slice(0, 6).map((e) => `\`${e}\``).join(', ')}${elemente.length > 6 ? ` (+${elemente.length - 6})` : ''}.`);
    if (fundorte.length) zeilen.push(`Fundort im Code: ${fundorte.slice(0, 6).join(', ')}${fundorte.length > 6 ? ` (+${fundorte.length - 6})` : ''}.`);
    if (g.klaerung)
      for (const k of g.kandidaten.slice(0, 12)) zeilen.push(`- ${seiteBasis(k.seite)}: ${k.kriterium} ${k.titel}${k.element ? ` (\`${k.element}\`)` : ''}`);
    else {
      const behebung = alle.find((b) => b.behebung)?.behebung;
      if (behebung) zeilen.push(`Behebung: ${behebung}`);
      const hilfe = alle.find((b) => b.hilfe)?.hilfe;
      if (hilfe) zeilen.push(`Mehr: ${hilfe}`);
    }

    const ak: string[] = [];
    if (g.klaerung) {
      ak.push(
        `Für jeden der ${g.kandidaten.length} Verdachtsfälle steht ein Urteil in a11y-bewertung.json: „befund“ mit Schweregrad oder „kein-problem“ mit Begründung.`,
        'Nach erneutem Lauf von npm run stories ist jeder bestätigte Fall Teil einer Umsetzungs-Story und diese Story enthält 0 offene Verdachtsfälle.',
      );
    } else {
      ak.push(...v!.verhalten);
      ak.push(
        `Der Supertest mit A11Y_PRUEFUNGEN=${pruefungen.join(',')} meldet auf ${seitenListe.length === 1 ? 'der Seite' : `den ${seitenListe.length} Seiten`} ${seitenText} 0 Befunde zu WCAG ${kriterien.join(', ')} und 0 neue Befunde zu anderen Kriterien.`,
      );
      if (g.kandidaten.length)
        ak.push(`Die ${g.kandidaten.length} Verdachtsfälle derselben Ursache sind nach dem Fix geprüft und in a11y-bewertung.json beurteilt.`);
      if (v!.manuell) ak.push(v!.manuell);
    }

    // Schätzung (Story Points), vom Team im Tracker überschreibbar
    let punkte = 1;
    if (g.klaerung) punkte = g.kandidaten.length > 6 ? 2 : 1;
    else if (['fokus-sichtbar', 'textkontrast'].includes(g.fam)) punkte = 2 + (seitenListe.length > 1 ? 1 : 0) + (elemente.length > 10 ? 2 : 0);
    else punkte = Math.min(3, Math.max(1, elemente.length)) + Math.max(0, seitenListe.length - 1);

    const prio: Story['priority'] = g.klaerung
      ? g.kandidaten.some((k) => RANG[k.schweregrad] <= 1)
        ? 'should'
        : 'could'
      : RANG[schwerster] <= 1
        ? 'must'
        : schwerster === 'Mittel'
          ? 'should'
          : 'could';

    return {
      id,
      kind: 'story',
      parent: EPICS[g.epic].id,
      title: titel,
      description: sauber(zeilen.join('\n')),
      acceptance_criteria: ak.map(sauber),
      ...(opts.katalog ? {} : { estimate: fibo(punkte) }),
      priority: prio,
      a11y: {
        kriterien,
        en301549: en,
        seiten: seitenListe,
        pruefungen,
        befunde: g.sicher.map((b) => b.schluessel),
        kandidaten: g.kandidaten.map((b) => b.schluessel),
        ...(g.klaerung ? { klaerung: true } : {}),
        ...(fundorte.length ? { fundorte } : {}),
      },
      _fam: g.fam,
      _sort: [g.klaerung ? 1 : 0, -blockierend, RANG[schwerster], -seitenListe.length, punkte],
    };
  });

  // Abhängigkeiten: Fokusstil vor verdecktem Fokus, Beschriftung vor Fehlermeldungen
  if (!opts.katalog) {
    const regeln: [string, string][] = [
      ['2.4.11|Fokus komplett verdeckt', 'fokus-sichtbar'],
      ['3.3.1|Fehler beim Absenden nicht erkennbar', 'axe:label'],
    ];
    for (const s of storys) {
      for (const [von, auf] of regeln) {
        const ziel = famZuId.get(auf);
        if (ziel && s._fam === von && ziel !== s.id) s.depends_on = [...(s.depends_on ?? []), ziel];
      }
    }
  }

  // Rang
  storys.sort((a, b) => {
    for (let i = 0; i < a._sort.length; i++) if (a._sort[i] !== b._sort[i]) return a._sort[i] - b._sort[i];
    return a.title.localeCompare(b.title);
  });
  // Abhängige Storys hinter ihre Voraussetzung ziehen (BC-08)
  for (let runde = 0; runde < storys.length; runde++) {
    let bewegt = false;
    storys.forEach((s, i) => {
      for (const d of s.depends_on ?? []) {
        const j = storys.findIndex((x) => x.id === d);
        if (j > i) {
          storys.splice(i, 1);
          storys.splice(j, 0, s);
          bewegt = true;
        }
      }
    });
    if (!bewegt) break;
  }
  storys.forEach((s, i) => (s.rank = i + 1));

  // Retest-Stand aus dem vorigen Lauf übernehmen, wenn sich die Befunde nicht geändert haben
  const vorher = new Map((opts.vorher ?? []).filter((s) => s.kind === 'story').map((s) => [s.id, s]));
  for (const s of storys) {
    const alt = vorher.get(s.id);
    // Ein bestandener Re-Test gilt nicht mehr, wenn der volle Lauf die Befunde wieder findet.
    if (alt?.a11y?.retest && !alt.a11y.retest.bestanden && JSON.stringify(alt.a11y.befunde) === JSON.stringify(s.a11y!.befunde))
      s.a11y!.retest = alt.a11y.retest;
  }
  const heute = new Date().toISOString().slice(0, 10);
  const behoben = [...vorher.values()]
    .filter((s) => !storys.some((n) => n.id === s.id) && !s.status && !s.a11y?.klaerung)
    .map((s) => ({ ...s, status: 'erledigt', rank: undefined, a11y: { ...s.a11y!, behoben: heute } }));

  // Epics, die Storys haben
  const epics: Story[] = (Object.keys(EPICS) as EpicSchluessel[])
    .filter((k) => storys.some((s) => s.parent === EPICS[k].id))
    .map((k) => ({
      id: EPICS[k].id,
      kind: 'epic',
      title: EPICS[k].title,
      description: EPICS[k].description,
      acceptance_criteria: [],
    }));

  const eintraege: Story[] = [...epics, ...storys.map(({ _sort, _fam, ...s }) => s), ...behoben];
  return {
    stand: new Date().toISOString(),
    ziel: befunde[0]?.url ? new URL(befunde[0].url).origin : '–',
    katalog: opts.katalog,
    eintraege,
    baseline,
    verworfen,
    behoben,
  };
}

// ---------- Schreiben ----------
const csvZelle = (v: unknown) => {
  const t = Array.isArray(v) ? v.join('\n') : v === undefined || v === null ? '' : String(v);
  return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

export function markdown(plan: Plan): string {
  const z: string[] = [];
  const storys = plan.eintraege.filter((s) => s.kind === 'story' && s.status !== 'erledigt');
  const epics = plan.eintraege.filter((s) => s.kind === 'epic');
  const befundZahl = storys.reduce((n, s) => n + (s.a11y?.befunde.length ?? 0), 0);
  const kandZahl = storys.reduce((n, s) => n + (s.a11y?.kandidaten.length ?? 0), 0);
  z.push(`# ${plan.katalog ? 'Maßnahmenkatalog Barrierefreiheit' : 'Umsetzungsplan Barrierefreiheit'}`, '');
  z.push(`Stand: ${plan.stand.slice(0, 10)} · Ziel: ${plan.ziel} · Maßstab: WCAG 2.2 AA / EN 301 549`, '');
  z.push(
    `> ${befundZahl} Befunde und ${kandZahl} Verdachtsfälle ergeben ${storys.length} Storys in ${epics.length} Epics. Eine Story fasst alle Befunde mit derselben Ursache zusammen. ` +
      `Maschinenlesbar: \`stories.json\` (Backlog-Check-Format), \`stories.csv\` (Import in Jira, Azure DevOps, Excel).`,
    '',
  );
  z.push('## Übersicht', '');
  z.push(`| Rang | ID | Epic | Story | Prio |${plan.katalog ? '' : ' Punkte |'} Befunde | Verdacht | Re-Test |`);
  z.push(`| --- | --- | --- | --- | --- |${plan.katalog ? '' : ' --- |'} --- | --- | --- |`);
  for (const s of storys) {
    const epic = epics.find((e) => e.id === s.parent)?.title ?? '–';
    const rt = s.a11y?.retest ? (s.a11y.retest.bestanden ? `bestanden (${s.a11y.retest.datum})` : `${s.a11y.retest.offen} offen (${s.a11y.retest.datum})`) : 'offen';
    z.push(
      `| ${s.rank ?? '–'} | ${s.id} | ${epic} | ${s.title.replace(/\|/g, '\\|')} | ${s.priority} |${plan.katalog ? '' : ` ${s.estimate} |`} ${s.a11y?.befunde.length ?? 0} | ${s.a11y?.kandidaten.length ?? 0} | ${rt} |`,
    );
  }
  z.push('');
  for (const e of epics) {
    z.push(`## ${e.title}`, '', e.description, '');
    for (const s of storys.filter((x) => x.parent === e.id)) {
      z.push(`### ${s.id} ${s.title}`, '');
      z.push(
        `- Priorität: ${s.priority}${plan.katalog ? '' : ` · Schätzung: ${s.estimate} Punkte`} · Rang ${s.rank}${s.depends_on?.length ? ` · hängt ab von: ${s.depends_on.join(', ')}` : ''}`,
      );
      if (!plan.katalog) z.push(`- Re-Test: \`npm run retest -- ${s.id}\``);
      z.push('');
      for (const zeile of s.description.split('\n')) z.push(zeile);
      z.push('', '**Akzeptanzkriterien**', '');
      for (const k of s.acceptance_criteria) z.push(`- [ ] ${k}`);
      z.push('');
    }
  }
  if (plan.behoben.length) {
    z.push('## Erledigt (Re-Test bestanden oder nicht mehr gefunden)', '');
    for (const s of plan.behoben) z.push(`- ${s.id} ${s.title} (${s.a11y?.retest?.bestanden ? `Re-Test bestanden ${s.a11y.retest.datum}` : `nicht mehr gefunden ${s.a11y?.behoben ?? ''}`})`);
    z.push('');
  }
  if (plan.baseline.length) {
    z.push('## In der Baseline (keine neue Story)', '');
    z.push('| Seite | Kriterium | Titel | Element | Ticket | bis |');
    z.push('| --- | --- | --- | --- | --- | --- |');
    for (const b of plan.baseline)
      z.push(`| ${b.seite} | ${b.kriterium} | ${b.titel.replace(/\|/g, '\\|')} | ${b.element ? `\`${b.element.replace(/\|/g, '\\|')}\`` : '–'} | ${b.baseline!.ticket} | ${b.baseline!.bis} |`);
    z.push('');
  }
  if (plan.verworfen.length) {
    z.push('## Als kein Problem bewertet (a11y-bewertung.json)', '');
    for (const { b, grund } of plan.verworfen) z.push(`- ${seiteBasis(b.seite)}: ${b.kriterium} ${b.titel}${b.element ? ` (\`${b.element}\`)` : ''}: ${grund}`);
    z.push('');
  }
  return z.join('\n');
}

export function schreiben(plan: Plan, ordner: string) {
  fs.mkdirSync(ordner, { recursive: true });
  fs.writeFileSync(path.join(ordner, 'stories.json'), JSON.stringify(plan.eintraege, null, 2) + '\n');
  const spalten = ['id', 'kind', 'title', 'description', 'acceptance_criteria', 'estimate', 'priority', 'rank', 'depends_on', 'parent', 'status'] as const;
  const csv = [spalten.join(';'), ...plan.eintraege.map((s) => spalten.map((k) => csvZelle(s[k])).join(';'))].join('\n') + '\n';
  fs.writeFileSync(path.join(ordner, 'stories.csv'), csv);
  const md = markdown(plan);
  fs.writeFileSync(path.join(ordner, 'stories.md'), md);
  fs.writeFileSync(path.join(ordner, 'stories.html'), markdownZuHtml(md, plan.katalog ? 'Maßnahmenkatalog Barrierefreiheit' : 'Umsetzungsplan Barrierefreiheit'));
}

/** Plan aus einer vorhandenen stories.json wiederherstellen (für den Re-Test). */
export function planAusDatei(datei: string, katalog = false): Plan {
  const eintraege = JSON.parse(fs.readFileSync(datei, 'utf8')) as Story[];
  const ziel = eintraege.find((s) => s.a11y?.seiten.length)?.a11y!.seiten[0].url;
  return {
    stand: new Date().toISOString(),
    ziel: ziel ? new URL(ziel).origin : '–',
    katalog,
    eintraege,
    baseline: [],
    verworfen: [],
    behoben: eintraege.filter((s) => s.status === 'erledigt'),
  };
}

// ---------- Aufruf ----------
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const ordner = path.resolve((process.env.A11Y_REPORTS ?? '').trim() || 'reports');
  const arg = (name: string) => {
    const i = process.argv.indexOf(`--${name}`);
    return i > -1 ? process.argv[i + 1] : undefined;
  };
  const katalog = process.argv.includes('--katalog');
  const ergebnisDatei = path.join(ordner, 'ergebnis.json');
  if (!fs.existsSync(ergebnisDatei)) {
    console.error(`${path.relative(process.cwd(), ergebnisDatei)} fehlt – zuerst "npm run supertest" ausführen.`);
    process.exit(1);
  }
  const { befunde } = JSON.parse(fs.readFileSync(ergebnisDatei, 'utf8')) as { befunde: Eintrag[] };
  const vorherDatei = arg('vorher') ?? path.join(ordner, 'stories.json');
  const vorher = fs.existsSync(vorherDatei) ? (JSON.parse(fs.readFileSync(vorherDatei, 'utf8')) as Story[]) : undefined;
  const plan = planen(befunde, { katalog, vorher, bewertung: bewertungLaden() });
  schreiben(plan, ordner);
  const n = plan.eintraege.filter((s) => s.kind === 'story' && s.status !== 'erledigt').length;
  const e = plan.eintraege.filter((s) => s.kind === 'epic').length;
  console.log(`Storys geschrieben: ${path.relative(process.cwd(), ordner)}/stories.{json,csv,md,html} (${n} Storys in ${e} Epics)`);
}
