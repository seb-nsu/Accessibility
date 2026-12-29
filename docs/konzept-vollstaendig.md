# Barrierefreiheits-Supertest – Konzept

Stand: 26.11.2026 · Hervorgegangen aus dem Claude-Dokument [„Barrierefreiheits-Supertest – Konzept“](https://claude.ai/artifact/G496eLvKR7gnZ8M4pv6KiX) (Stand 18.11.2026, seither nicht weiter gepflegt). **Maßgeblich ist diese Datei im Repository.** Die Kurzfassung steht in [konzept.md](konzept.md), Bedienung und Befehle in der [README](../README.md).

## Ziel und Geltungsbereich

Der Supertest prüft eine Website gegen **WCAG 2.2 Stufe AA**. Damit sind WCAG 2.1 AA und die Web-Anforderungen der EN 301 549 abgedeckt, auf die das Barrierefreiheitsstärkungsgesetz (BFSG) verweist.

Er läuft in zwei Modi, die einzeln oder kombiniert genutzt werden:

| Modus | Eingabe | Stärke | Blinder Fleck |
| --- | --- | --- | --- |
| **Code** | Repository, Komponenten, HTML-Templates | Findet Ursachen mit Datei und Zeile, auch in Zuständen, die selten sichtbar sind | Sieht kein gerendertes Ergebnis (Kontrast über CSS-Variablen, dynamische Inhalte) |
| **Live** | URL einer öffentlichen oder Staging-Seite | Prüft, was Nutzer:innen tatsächlich bekommen, inkl. Tastatur und Fokus | Kennt die Ursache im Code nicht |
| **Kombiniert** | beides | Live-Befund wird mit der Code-Stelle verknüpft | höherer Aufwand |

Empfehlung: **Kombiniert**, wann immer Code verfügbar ist. Live findet das Problem, Code liefert die Stelle für die Behebung.

**Nicht im Umfang:** native Apps, PDF-Dokumente, Stufe AAA (optional zuschaltbar).

## Werkzeuge

Kein einzelnes Plugin deckt alles ab. Der Supertest nimmt aus jeder Quelle das, worin sie am stärksten ist.

| Baustein | Herkunft | Einsatz im Supertest | Modus |
| --- | --- | --- | --- |
| [Axe Accessibility](https://github.com/dequelabs/axe-accessibility) | Plugin, Deque (Partner) | Automatischer Regel-Scan mit axe-core, Ablauf Scannen → Beheben → erneut Prüfen, geführte Tastaturtests | Live + Code |
| WebAbility Accessibility | Plugin, Community | Zweiter Scanner zum Gegenprüfen, framework-spezifische Fixes | Live |
| eaa-audit | Plugin, Community | Abbildung jedes Befunds auf WCAG-Kriterium **und** EN-301-549-Klausel, mit Datei und Zeile | Code |
| Design (accessibility-review) | Plugin, Anthropic | Prüfung von Designs vor der Umsetzung, z. B. Figma | Design |
| [wcag22-a11y-audit (AIPex)](https://openskillindex.com/skills/aipexstudio-aipex-wcag22-a11y-audit) | Skill, Community | Vorlage für die Live-Prüfung über Accessibility-Tree + visuelle Analyse, 8 Kernkriterien | Live |
| [a11y-audit (alirezarezvani)](https://tessl.io/registry/skills/github/alirezarezvani/claude-skills/a11y-audit) | Skill, Community | Vollständiger A/AA-Katalog für Code, CI/CD-Einbindung gegen Rückfälle | Code |
| [wcag-audit-patterns (wshobson)](https://tessl.io/registry/skills/github/wshobson/agents/wcag-audit-patterns/review) | Skill, Community | Checklisten für die manuelle Prüfung, Behebungsmuster | beide |
| Claude in Chrome | eingebaut | Tastatur-, Fokus-, Zoom- und Reflow-Tests auf der echten Seite | Live |

**Mindestausstattung:** Axe Accessibility + Claude in Chrome. Damit läuft der Supertest vollständig. Alle anderen Bausteine erhöhen die Abdeckung oder den Komfort.

Community-Skills vor der Installation lesen (SKILL.md). Sie sind nicht von Anthropic geprüft.

## Ablauf

```mermaid
flowchart TD
  P1["1 · Umfang festlegen<br/>Modus: Code, Live oder kombiniert<br/>Seitentypen, kritische Abläufe, Zustände"]
  P2a["2a · Code-Scan<br/>eaa-audit: WCAG + EN 301 549, Datei:Zeile<br/>a11y-audit: A/AA-Katalog, Lint im CI"]
  P2b["2b · Live-Scan<br/>npm test: axe desktop + mobil, Tastatur-, Hover-,<br/>Layout-, Formular-Skripte, Kontrast-/Dunkelmodus"]
  P3["3 · Abgleich<br/>Doppelte Befunde zusammenführen<br/>Live-Befund mit Code-Stelle verknüpfen"]
  P4["4 · Manuelle Prüfung (Schwerpunkt)<br/>Tastatur, Fokus, Fallen, Zoom 200 %, 320 px<br/>Accessibility-Tree, Alt-Texte, Formulare<br/>Neu in 2.2: 2.4.11, 2.5.7, 2.5.8, 3.3.8"]
  P5["5 · Bericht<br/>Schweregrad, WCAG- und EN-Bezug je Befund<br/>Ergebnis je Seite: konform, teilweise, nicht"]
  P6["6 · Beheben und Re-Test<br/>Fixes umsetzen<br/>betroffene Kriterien erneut prüfen"]
  P7["7 · Regressionstest in der CI<br/>Supertest, Snapshots, Baseline, PR-Vergleich,<br/>Selbsttest; nächtlich per Sitemap"]
  P1 --> P2a & P2b
  P2a & P2b --> P3 --> P4 --> P5 --> P6
  P6 -- Befund offen --> P2b
  P6 -- alles bestanden --> P7
  P7 -. nur Abweichungen .-> P4
  style P4 stroke-width:3px
```

Die Scans laufen parallel und liefern Kandidaten. Die manuelle Prüfung entscheidet, was wirklich ein Befund ist. Offene Befunde gehen nach dem Fix zurück in den Scan. Ist alles bestanden, übernimmt die CI (Phase 7) und schickt nur noch Abweichungen in die manuelle Prüfung. Danach wird die Erklärung zur Barrierefreiheit aktualisiert.

**Seitenauswahl (Phase 1):** Startseite, je eine Seite pro Vorlage (z. B. Artikel, Liste, Formular), dazu kritische Abläufe wie Login, Suche, Kontakt, Checkout. Zustände mitprüfen: geöffnetes Menü, Modal, Fehlermeldung, Cookie-Banner.

**Zwei Tiefen:** Der *Schnelltest* prüft nur die Kernkriterien (★ im Prüfkatalog) und eignet sich für jeden Release. Der *Volltest* prüft den ganzen Katalog, z. B. vor einem Relaunch oder einmal im Jahr.

## Prüfkatalog

Der Katalog vereint die 8 Kernkriterien aus wcag22-a11y-audit mit dem vollen A/AA-Umfang aus a11y-audit. Kernkriterien (★) werden immer geprüft, auch im Schnelltest. Art: **A** = automatisch, **M** = manuell, **H** = Automatik findet Kandidaten, Mensch bewertet nur die Auffälligkeiten.

Spalte *Automatisierbar über*: **Lint** = Regel im Editor und in der CI, **axe** = Regel-Scanner, **Skript** = Playwright-Test mit Messung im Browser, **Snapshot** = Vergleich des Accessibility-Trees mit dem letzten Stand, **KI** = inhaltliche Vorprüfung durch Claude.

Welche Kriterien die Tests in diesem Repository bereits abdecken, zeigt die Spalte *Im Repo* in [pruefkatalog.md](pruefkatalog.md).

### Wahrnehmbar

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art |
| --- | --- | --- | --- | --- | --- |
| ★ 1.1.1 Nicht-Text-Inhalt | A | `alt` fehlt, leeres `alt` bei Info-Bildern, Icon-Buttons ohne Namen | Accessibility-Tree: Name jedes Bilds; Alt-Text inhaltlich sinnvoll? | Lint + axe (fehlt); KI (sinnvoll?) | H |
| 1.2.2 / 1.2.4 / 1.2.5 Untertitel, Audiodeskription | A/AA | `<track>` vorhanden? | Medien abspielen, Untertitel prüfen | Lint und axe (`<video>` ohne Untertitelspur), Skript (Spur defekt, eingebettete Player); Qualität bleibt manuell | H |
| 1.3.1 Info und Beziehungen | A | Semantik: `h1–h6`, Listen, `<th scope>`, `<label for>`, Landmarks | Überschriften-Gliederung, Landmarks im Tree | Lint + axe; Snapshot | H |
| 1.3.2 Bedeutungstragende Reihenfolge | A | DOM-Reihenfolge vs. CSS-Umordnung (`order`, `absolute`) | Linearisierte Lesereihenfolge | Skript: DOM- mit Bildschirmreihenfolge vergleichen | H |
| 1.3.5 Zweck von Eingabefeldern | AA | `autocomplete` an Personendaten-Feldern | – | axe (unbekannte Werte); Skript (Wert passt nicht zum Feldtyp) | H |
| 1.4.1 Benutzung von Farbe | A | Links nur farblich abgesetzt? | Graustufen-Ansicht | axe (Links im Fließtext) | H |
| ★ 1.4.3 Kontrast Text | AA | Farb-Tokens gegen 4,5:1 / 3:1 (groß) | Berechnete Farben im gerenderten Zustand, inkl. Hover | geprüfte Token-Paare + axe | A |
| 1.4.4 / 1.4.10 Textgröße, Reflow | AA | feste Höhen, `px`-Schriften, `overflow:hidden` | Zoom 200 %, Viewport 320 px: nichts abgeschnitten, kein Querscrollen | Skript: 320 px, `scrollWidth > clientWidth` | H |
| ★ 1.4.11 Kontrast Nicht-Text | AA | Rahmen, Icons, Fokusring gegen 3:1 | Formularrahmen, Bedienelemente | Token-Paare; Skript misst Rahmenfarbe gegen Hintergrund | H |
| 1.4.12 Textabstand | AA | – | Textabstands-Bookmarklet: nichts überlappt | Skript: Textabstands-CSS einspielen, Überlauf erkennen | H |
| 1.4.13 Inhalt bei Hover/Fokus | AA | Tooltips schließbar mit Esc? | Tooltip per Esc schließen, mit Maus betretbar | Skript: Hover, Esc, Tooltip verschwunden? | H |

### Bedienbar

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art |
| --- | --- | --- | --- | --- | --- |
| ★ 2.1.1 Tastatur | A | `onClick` auf `div`/`span` ohne `tabindex`/`onKeyDown` | Alles per Tab, Enter, Leertaste, Pfeiltasten bedienbar | Lint; Skript: jedes klickbare Element per Tab erreichbar | H |
| ★ 2.1.2 Keine Tastaturfalle | A | Modals ohne Esc-Handler | Fokus kommt aus jedem Widget wieder heraus | Skript: n-mal Tab, Fokus verlässt Widget; Esc schließt Modal | H |
| 2.2.1 / 2.2.2 Zeit, Bewegung | A | Timeouts, Autoplay-Karussells | Pausieren möglich? | Lint (`autoplay`); Skript: Vergleich mit und ohne „weniger Bewegung“ (2.2.2) | H |
| 2.3.1 Blitzen | A | – | > 3 Blitze pro Sekunde? | – | M |
| 2.4.1 Blöcke umgehen | A | Skip-Link, `<main>` | Skip-Link erster Tab-Stopp und funktionsfähig | axe; Skript: erster Tab-Stopp | A |
| 2.4.2 Seitentitel | A | `<title>` eindeutig | – | axe | A |
| ★ 2.4.3 Fokus-Reihenfolge | A | positives `tabindex` | Tab-Reihenfolge folgt der Optik | Lint; Skript: Tab-Reihenfolge gegen Bildschirmposition, Sprünge markiert | H |
| 2.4.4 / 2.4.6 Linkzweck, Überschriften | A/AA | „hier“, „mehr“ als Linktext | Linkliste im Tree verständlich | KI bewertet Link- und Überschriftentexte | H |
| ★ 2.4.7 Fokus sichtbar | AA | `outline: none` ohne Ersatz | Jeder Tab-Stopp sichtbar markiert | Skript: Stil mit und ohne Fokus vergleichen | H |
| 2.4.11 Fokus nicht verdeckt (neu 2.2) | AA | Sticky Header/Cookie-Banner | Fokussiertes Element nicht komplett verdeckt | Skript: Überlappung mit `fixed`/`sticky` berechnen | H |
| 2.5.3 Label im Namen | A | sichtbarer Text ≠ `aria-label` | – | axe | A |
| 2.5.7 Ziehbewegungen (neu 2.2) | AA | Drag-and-drop ohne Alternative | Alternative per Klick vorhanden | – | M |
| 2.5.8 Zielgröße (neu 2.2) | AA | Klickflächen < 24 × 24 px | Messung im Browser | axe; Skript: `getBoundingClientRect` | A |

### Verständlich

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art |
| --- | --- | --- | --- | --- | --- |
| 3.1.1 / 3.1.2 Sprache | A/AA | `<html lang="de">`, `lang` an fremdsprachigen Passagen | – | axe; KI erkennt fremdsprachige Passagen ohne `lang` | A |
| 3.2.1 / 3.2.2 Kein Kontextwechsel | A | `onChange` löst Navigation aus | Auswahl ändert Seite ungefragt? | Skript: Fokus/Auswahl ändern, URL-Wechsel erkennen | H |
| 3.2.6 Konsistente Hilfe (neu 2.2) | A | Hilfe-Link in Layout-Komponente | Gleiche Position auf allen Seiten | Skript: Position des Hilfe-Links seitenübergreifend vergleichen | A |
| 3.3.1 / 3.3.3 Fehler erkennen, Vorschläge | A/AA | `aria-invalid`, `aria-describedby` | Formular falsch absenden, Meldung verständlich und angesagt | Skript: leer absenden, `aria-invalid` + Live-Region prüfen; KI bewertet Meldungstext | H |
| 3.3.2 Beschriftungen | A | Feld ohne `<label>` | – | Lint + axe | A |
| 3.3.7 Redundante Eingabe (neu 2.2) | A | – | Daten in mehrstufigen Formularen nicht doppelt abgefragt | – | M |
| 3.3.8 Barrierearme Anmeldung (neu 2.2) | AA | `paste` blockiert, Captcha ohne Alternative | Login mit Passwortmanager möglich | Skript: Einfügen ins Passwortfeld; Captcha bleibt manuell | H |

### Robust

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art |
| --- | --- | --- | --- | --- | --- |
| ★ 4.1.2 Name, Rolle, Wert | A | ARIA-Rollen korrekt, Zustände (`aria-expanded`, `aria-checked`) | Tree zeigt Name, Rolle, Zustand jedes Bedienelements | axe; Snapshot je Zustand (Menü offen, Modal, Fehler) | H |
| 4.1.3 Statusmeldungen | AA | `role="status"` / `aria-live` | Meldung (z. B. „in den Warenkorb“) wird angesagt | Skript: Aktion auslösen, Inhalt der Live-Region prüfen | H |

4.1.1 Parsing ist in WCAG 2.2 entfallen und wird nicht mehr geprüft.

## Automatisierung und Regressionstest in der CI

Ziel: Die manuelle Prüfung schrumpft auf Urteilsfragen und auf das, was sich seit dem letzten Durchlauf geändert hat. Dafür gibt es vier Hebel.

| Hebel | Was er leistet | Werkzeuge |
| --- | --- | --- |
| Fehler verhindern | Regeln greifen beim Schreiben, bevor ein Fehler live geht | eslint-plugin-jsx-a11y, eslint-plugin-vuejs-accessibility, angular-eslint (Template-Regeln); Farb-Tokens nur als geprüfte Paare ≥ 4,5:1 |
| Barrierefreie Komponenten | Menü, Modal, Tabs einmal gründlich manuell prüfen; danach nur noch korrekte Verwendung prüfen | eigene Komponentenbibliothek + Komponententests mit axe (z. B. jest-axe) |
| Manuelles als Skript | Tastatur, Fokus, Reflow, Zielgröße, Statusmeldungen werden gemessen statt angeschaut | Playwright + @axe-core/playwright, eigene Tastatur- und Mess-Skripte (siehe Prüfkatalog) |
| Nur Änderungen prüfen | Accessibility-Tree je Seite und Zustand wird mit dem letzten Stand verglichen; nur Abweichungen gehen zur manuellen Prüfung | ARIA-Snapshots in Playwright |

### Phase 7: Regressionstest in der CI

1. **Beim Schreiben:** Lint-Regeln im Editor und als Pre-Commit-Hook.
2. **Bei jedem Pull Request:** Lint, Komponententests mit axe, Playwright-Lauf über die Pilotseiten und kritischen Abläufe in allen Zuständen (desktop und mobil): axe-Scan, Tastatur-, Hover-, Eingabe-, Layout- und Formular-Skripte, Kontrast- und Dunkelmodus, Tree-Snapshot. Dazu der Selbsttest, der prüft, dass der Supertest seine eigenen Testfehler findet.
3. **Auswertung:** Neuer Befund *Kritisch* oder *Hoch* lässt den Build fehlschlagen – außer er steht mit gültigem Datum in der Baseline. Eine Snapshot-Abweichung erzeugt eine Review-Aufgabe, die nur diese Stelle manuell prüft (Phase 4 im Kleinen). Der PR bekommt einen Kommentar mit dem Vergleich zu `main`, die Befunde erscheinen im Code Scanning.
4. **Nächtlich:** Volltest; mit `A11Y_SITEMAP=true` je Seitenvorlage eine Seite aus der Sitemap.
5. **Pro Release:** KI-Vorprüfung der geänderten Inhalte (Alt-Texte, Linktexte, Fehlermeldungen); ein Mensch bestätigt die markierten Fälle.

### Was manuell bleibt

Echte Screenreader-Nutzung kritischer Abläufe, das abschließende Urteil über Alt-Texte und Verständlichkeit, die Qualität von Untertiteln, Ziehbewegungen (2.5.7), redundante Eingaben (3.3.7), Blitzen (2.3.1), Zeitlimits (2.2.1), das Anhalten von Bewegung (2.2.2) und eigene komplexe Widgets – außerdem die Bewertung aller Kandidaten. Diese Prüfungen laufen im Volltest und für neue oder geänderte Komponenten, nicht bei jedem Release. Kontrast- und Dunkelmodus werden per Browser-Emulation geprüft; echte Betriebssystem-Einstellungen können im Detail abweichen.

## Optimierungen (Stand 26.11.2026)

Nach der ersten Umsetzung wurde der Supertest in vier Paketen verbessert ([PR #2](https://github.com/seb-nsu/Accessibility/pull/2)). Ziel: weniger Fehlalarme, mehr automatisch geprüfte Kriterien, Einsatz auf bestehenden Websites ohne sofort roten Build, kürzere Laufzeit.

### 1. Korrektheit

| Problem vorher | Folge | Lösung |
| --- | --- | --- |
| Fokus in einem modalen Dialog wurde als Tastaturfalle gewertet | Fehlalarm „Kritisch“ auf fast jeder Website mit Dialogen | Kreisen innerhalb von `aria-modal="true"` / `<dialog>` ist erlaubt; geprüft wird stattdessen, ob Esc schließt und der Fokus zum Auslöser zurückkehrt (Kandidat) |
| „Fokus sichtbar“ galt schon bei einem geänderten Pixel | kaum sichtbare Fokusstile gingen durch | Bildvergleich zählt Pixel mit Kontrast ≥ 3:1; unter 25 % des Element-Umfangs → Kandidat „schwach sichtbar“ |
| Prüfskripte selbst wurden nicht getestet | ein kaputter Test fällt niemandem auf | CI-Job **Selbsttest**: `demo/kaputt.html` muss 21 erwartete Befunde liefern, die saubere Demo keinen sicheren Befund |
| keine Lock-Datei | neue Versionen verändern Ergebnisse unbemerkt | `package-lock.json` per Workflow, Updates über Dependabot als eigener PR |

### 2. Abdeckung

| Neu | Kriterium | Wie |
| --- | --- | --- |
| Nicht-Text-Kontrast | 1.4.11 | Rahmen bzw. Fläche von Eingabefeldern gegen die Umgebung, Grenze 3:1 |
| Hover-/Fokus-Inhalte | 1.4.13 | Tooltip auslösen → per Esc ausblendbar? Bleibt er beim Darüberfahren? |
| Kontextwechsel | 3.2.1, 3.2.2 | Seitenwechsel/neues Fenster beim Fokussieren bzw. beim Ändern einer Auswahl |
| Konsistente Hilfe | 3.2.6 | Bericht vergleicht die Position von Hilfe/Kontakt über alle Seiten |
| Statusmeldungen | 4.1.3 | beim (opt-in) Absenden: sichtbare Meldung außerhalb einer Live-Region |
| Kontrastmodus | 2.4.7 | Fokus unter `forced-colors` (z. B. nur `box-shadow` verschwindet) |
| Dunkelmodus | 1.4.3 | Kontrastprüfung unter `prefers-color-scheme: dark`, falls die Seite ihn anbietet |
| Mobil | u. a. 2.5.8 | axe zusätzlich im Projekt `mobil` (Pixel 7, Touch) |

### 3. Praxis

- **Baseline** (`a11y-baseline.json`, `npm run baseline`): Altfehler einer bestehenden Website werden mit Ticket und Ablaufdatum erfasst. Danach blockieren nur neue Fehler; abgelaufene Einträge blockieren wieder.
- **Sitemap** (`npm run sitemap`): je Seitenvorlage (Pfadmuster) eine Seite, für den nächtlichen Volltest (`A11Y_SITEMAP=true`).
- **PR-Kommentar** mit Vergleich zum letzten Stand von `main` („+neu / −behoben“).
- **Code Scanning:** Befunde als SARIF.

### 4. Geschwindigkeit

Ein Test pro Seite und Zustand; die Seite wird einmal geladen, alle zustandsneutralen Prüfungen laufen darauf. 4 parallele Worker in der CI, Cache für npm und Browser. 8 Seitenvarianten (desktop + mobil) laufen in rund 33 Sekunden.

## Bewertung und Bericht

Jeder Befund bekommt einen Schweregrad nach Wirkung auf Nutzer:innen, nicht nach Anzahl der Fundstellen.

| Schweregrad | Bedeutung | Beispiel | Frist-Empfehlung |
| --- | --- | --- | --- |
| Kritisch | Aufgabe für eine Nutzergruppe unmöglich | Tastaturfalle im Checkout, Button ohne Namen | sofort |
| Hoch | Aufgabe nur mit großem Aufwand möglich | Fokus unsichtbar, Formularfehler nicht angesagt | nächster Release |
| Mittel | Spürbare Hürde, Umweg vorhanden | Kontrast 3,8:1 bei Fließtext | nächstes Quartal |
| Gering | Stört, behindert kaum | redundanter Alt-Text neben Bildunterschrift | Backlog |

### Vorlage pro Befund

```markdown
### [ID] Kurztitel
- WCAG: 2.4.7 Fokus sichtbar (AA) · EN 301 549: 9.2.4.7
- Schweregrad: Hoch · Betroffen: Tastatur-, Sehbehinderte Nutzer:innen
- Fundort Live: URL + Element (Selektor / Screenshot)
- Fundort Code: Datei:Zeile
- Quelle: axe-core | WebAbility | manuell
- Problem: Was passiert, in einem Satz
- Behebung: Konkreter Code-Vorschlag
- Re-Test: offen | bestanden (Datum)
```

### Ergebnis je Seite

- **Konform:** kein Befund auf A- oder AA-Stufe.
- **Teilweise konform:** nur Befunde Mittel/Gering.
- **Nicht konform:** mindestens ein Befund Kritisch oder Hoch.

Dazu die Kennzahl *Kriterien bestanden / geprüft* (z. B. 41 / 50). Bewusst kein Prozent-Score: ein einziger kritischer Befund zählt mehr als zehn geringe.

Der Bericht ist zugleich die Grundlage für die Erklärung zur Barrierefreiheit, die das BFSG verlangt.

## Grenzen und nächste Schritte

Der Supertest ersetzt keinen Test mit Menschen mit Behinderung und kein Audit mit Zertifikat. Scanner erkennen nach Einschätzung der [wcag-audit-patterns-Bewertung](https://tessl.io/registry/skills/github/wshobson/agents/wcag-audit-patterns/review) nur etwa 30–50 % der Probleme. Darum hat die manuelle Phase das größere Gewicht.

Was Claude nicht leisten kann: echte Screenreader-Ausgabe (NVDA, JAWS, VoiceOver) hören; der Accessibility-Tree zeigt nur, was ein Screenreader ansagen *würde*. Für kritische Abläufe wie Checkout oder Login einmal pro Release selbst mit Screenreader testen.

- [ ] Axe Accessibility aktivieren (Mindestausstattung)
- [ ] Optional: eaa-audit und WebAbility aktivieren
- [ ] Repository-Variable `A11Y_BASE_URL` setzen (optional `A11Y_SITEMAP=true`)
- [ ] Seiten und Zustände der echten Website in `a11y.config.ts` eintragen
- [ ] Ersten Durchlauf fahren, ARIA-Snapshots erzeugen (`npm run snapshots:update`) und einchecken
- [ ] Altfehler mit `npm run baseline -- --ticket <ID>` erfassen, Tickets anlegen
- [ ] Kandidaten aus dem ersten Bericht manuell bewerten, Katalog anpassen
- [x] Supertest als eigenen Skill speichern (`.claude/skills/a11y-supertest`)
- [x] Automatisierung, Selbsttest, Baseline, Sitemap, PR-Vergleich (PR #1, PR #2)
