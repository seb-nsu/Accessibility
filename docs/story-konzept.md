# Befunde als Entwicklungsstorys

`npm run stories` teilt die Befunde des Berichts in Epics und Storys auf. Eine Story ist eine Fix-Einheit:
eine Ursache an einer Stelle im Code, egal auf wie vielen Seiten sie auftaucht. Ergebnis sind nur Dateien,
kein Tracker-Zugriff.

| Datei | Inhalt |
| --- | --- |
| `reports/stories.json` | Epics und Storys im Eingabeformat von [Backlog-Check](https://github.com/seb-nsu/Backlog-Check) |
| `reports/stories.csv` | dieselben Einträge, Semikolon-getrennt, Listen mit Zeilenumbruch in der Zelle (Import in Jira, Azure DevOps, Excel) |
| `reports/stories.md`, `stories.html` | Umsetzungsplan zum Lesen |

## Ablauf

1. `npm run supertest` prüft, schreibt den Bericht und danach die Storys.
2. Der Skill `a11y-supertest` bewertet die Kandidaten; ein Mensch bestätigt, die Urteile stehen in `a11y-bewertung.json`.
3. `npm run stories` erneut: bestätigte Kandidaten werden Teil einer Story, verworfene fallen heraus.
4. Optional: `backlog-check reports/stories.json --config backlog-check.json --suggest` (in der CI automatisch, blockiert nicht).
5. Nach dem Fix: `npm run retest -- <Story-ID>`.

## Gruppierung

1. **Gleiche Ursache, eine Story.** Schlüssel: axe-Regel bzw. Kriterium und Titel des Skripts. Zusammengelegt werden
   außerdem alle Befunde zu 2.4.7 (Fokus normal und im Kontrastmodus) und zu 1.4.3 (Textkontrast hell und dunkel).
2. **Zu groß wird geteilt:** mehr als 8 Elemente oder mehr als 3 Seiten teilt die Story je Seite. Ausgenommen sind
   Ursachen, die an einer zentralen Stelle behoben werden (Fokusstil, Farb-Tokens, Sprache im Layout).
3. **Kandidaten:** Verdachtsfälle derselben Ursache hängen an der Story. Gibt es zur Ursache keinen sicheren Befund,
   landen sie in einer Klärungs-Story je Epic („Verdachtsfälle zu … bewerten“), damit nur echte Arbeit verplant wird.
4. **Baseline-Befunde** bekommen keine Story, der Plan nennt ihr Ticket. Mit `npm run baseline -- --storys` wird die
   Story-ID zum Ticket der Altbefunde.
5. **PDF-Dateien:** Die Prüfung meldet nur Kandidaten, sie landen zuerst in der Klärungs-Story des Epics „Barrierefreie Dokumente“. Bestätigte Befunde ergeben je Datei eine Story.
6. **Gestaltungshinweise** (ohne WCAG-Bezug) werden keine Story, sie stehen nur im Bericht.

| Epic | Kriterien |
| --- | --- |
| Bedienung per Tastatur | 2.1.1, 2.1.2, 2.1.4, 2.4.1, 2.4.3, 2.4.7, 2.4.11, 3.2.1 |
| Farbe und Kontrast | 1.4.1, 1.4.3, 1.4.11 |
| Formulare und Eingaben | 1.3.5, 3.2.2, 3.3.x, 4.1.3 sowie axe-Regeln zu Feldern (`label`, `select-name` …) |
| Struktur und Semantik | 1.1.1, 1.3.1, 1.3.2, 2.4.2, 2.4.4, 2.4.6, 2.5.3, 3.1.x, 3.2.6, 4.1.2 und alles Übrige |
| Layout, Zoom und Zielgröße | 1.3.4, 1.4.4, 1.4.10, 1.4.12, 1.4.13, 2.5.8 |
| Bewegung und Medien | 1.2.x, 1.4.2, 2.2.1, 2.2.2, 2.3.1 |
| Barrierefreie Dokumente | PDF (EN 301 549 Kap. 10) |

## Felder

| Feld | Inhalt |
| --- | --- |
| `id` | stabil aus dem Gruppenschlüssel (`A11Y-3f2a`); dieselbe Ursache hat im nächsten Lauf dieselbe ID |
| `title` | Verb und Gegenstand in Nutzersprache, ohne WCAG-Nummer |
| `description` | Nutzensatz „Als … möchte ich …, damit …“, Seiten, Kriterien (WCAG, EN 301 549), Elemente, Fundort im Code, Behebung |
| `acceptance_criteria` | Verhalten (Gegeben … wenn … dann … mit Messwert), Supertest-Nachweis, bei hybriden Kriterien ein manueller Nachweis |
| `priority` | Kritisch, Hoch: `must` · Mittel: `should` · Gering: `could` |
| `rank` | blockierende Befunde, Schweregrad, Anzahl Seiten, Aufwand; Abhängige stehen hinter ihrer Voraussetzung |
| `estimate` | Story Points 1–8 nach Anzahl Elemente und Seiten; Fokusstil und Farb-Tokens ab 2; im Tracker überschreibbar |
| `depends_on` | verdeckter Fokus nach Fokusstil, Fehlermeldungen nach Feldbeschriftung |
| `a11y` | Kriterien, Seiten, Prüfungen für den Re-Test, Schlüssel der Befunde und Kandidaten, Re-Test-Ergebnis (Backlog-Check ignoriert das Feld) |

Titel, Nutzensatz und Verhaltenskriterien kommen aus Vorlagen je Ursache in `scripts/stories.ts` (`VORLAGEN`). Fehlt eine
Vorlage, entsteht ein allgemeiner Titel „Kriterium „…“ erfüllen“; die eigene Backlog-Check-Regel `A11Y-03` weist darauf hin.

## Lebenszyklus

- Jeder Lauf liest die vorige `stories.json`. Storys, deren Befunde verschwunden sind, stehen unter „Erledigt“ (`status: erledigt`).
- `npm run retest -- <ID>` prüft nur die Seiten und Prüfungen der Story (eigener Bericht unter `reports/retest/`).
  Bestanden heißt: keiner der Befunde tritt noch auf und es gibt keinen neuen Befund zu denselben Kriterien auf diesen Seiten.
- Ein bestandener Re-Test verfällt, wenn der nächste volle Lauf die Befunde wieder findet.

## Fremde Seiten

`npm run stories -- --katalog` schreibt denselben Plan als Maßnahmenkatalog für den Betreiber: ohne Schätzung und ohne
Abhängigkeiten. Ohne Quellcode fehlt der Fundort.

## Backlog-Check

[`backlog-check.json`](../backlog-check.json) ergänzt die Regeln BC-01 bis BC-18 um drei eigene:

| Regel | Prüft |
| --- | --- |
| `A11Y-01` | mindestens ein Kriterium nennt den Nachweis (Supertest-Lauf, Screenreader, PAC/veraPDF oder Bewertung) |
| `A11Y-02` | keine WCAG-Nummer im Titel |
| `A11Y-03` | kein allgemeiner Titel aus der Ersatzvorlage |

Der Selbsttest (`npm run selbsttest`) prüft, dass jeder Befund (ohne Gestaltungshinweise) in genau einer Story steht, jede Story ein Epic und mindestens
zwei Akzeptanzkriterien hat und die Ränge lückenlos sind.
