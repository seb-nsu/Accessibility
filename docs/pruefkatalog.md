# Prüfkatalog WCAG 2.2 AA

Der Katalog vereint die 8 Kernkriterien aus wcag22-a11y-audit mit dem vollen A/AA-Umfang aus a11y-audit. Kernkriterien (★) werden immer geprüft, auch im Schnelltest.

**Art:** **A** = automatisch, **M** = manuell, **H** = Automatik findet Kandidaten, Mensch bewertet nur die Auffälligkeiten.

**Automatisierbar über:** **Lint** = Regel im Editor und in der CI ([Vorlagen](../templates/lint/)), **axe** = Regel-Scanner (`tests/pruefungen/axe.ts`), **Skript** = Playwright-Prüfung in `tests/pruefungen/`, **Snapshot** = Vergleich des Accessibility-Trees (Prüfung `snapshot`), **KI** = inhaltliche Vorprüfung durch Claude (Skill `a11y-supertest`).

Die Spalte **Im Repo** zeigt, welche Prüfung (`A11Y_PRUEFUNGEN`) das Kriterium heute automatisch abdeckt.

## Wahrnehmbar

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art | Im Repo |
| --- | --- | --- | --- | --- | --- | --- |
| ★ 1.1.1 Nicht-Text-Inhalt | A | `alt` fehlt, leeres `alt` bei Info-Bildern, Icon-Buttons ohne Namen | Accessibility-Tree: Name jedes Bilds; Alt-Text sinnvoll? | Lint + axe (fehlt); Skript: `svg` ohne Rolle und `canvas` ohne Namen (Kandidat); KI (sinnvoll?) | H | axe, `namen` |
| 1.2.2 / 1.2.4 / 1.2.5 Untertitel, Audiodeskription | A/AA | `<track>` vorhanden? | Medien abspielen, Untertitel prüfen | Lint und axe (`<video>` ohne Untertitelspur, Kandidat); Skript: Spur lädt nicht oder ist leer, eingebettete Player (Kandidat); Qualität und Audiodeskription manuell | H (1.2.2), sonst M | axe, `medien` (1.2.2) |
| 1.3.1 Info und Beziehungen | A | Semantik: `h1–h6`, Listen, `<th scope>`, `<label for>`, Landmarks | Überschriften-Gliederung, Landmarks im Tree | Lint + axe; Snapshot | H | axe, `snapshot` |
| 1.3.2 Bedeutungstragende Reihenfolge | A | DOM-Reihenfolge vs. CSS-Umordnung | Linearisierte Lesereihenfolge | Skript: DOM- mit Bildschirmreihenfolge vergleichen | H | (über 2.4.3: `tastatur`) |
| 1.3.5 Zweck von Eingabefeldern | AA | `autocomplete` an Personendaten-Feldern | – | axe (unbekannte Werte); Skript: Wert passt nicht zum Feldtyp, Ersatzwörter wie `none` (Kandidat) | H | axe, `formulare` |
| 1.4.1 Benutzung von Farbe | A | Links nur farblich abgesetzt? | Graustufen-Ansicht | axe (Links im Fließtext) | H | axe |
| ★ 1.4.3 Kontrast Text | AA | Farb-Tokens gegen 4,5:1 / 3:1 | Berechnete Farben im gerenderten Zustand | geprüfte Token-Paare + axe | A | axe; Dunkelmodus: `darstellung` |
| 1.4.4 / 1.4.10 Textgröße, Reflow | AA | feste Höhen, `px`-Schriften, `overflow:hidden` | Zoom 200 %, Viewport 320 px | Skript: 320 px, `scrollWidth > clientWidth`; 200 % Zoom = halbe Breite, neu abgeschnittener Text (Kandidat) | H | `layout` |
| ★ 1.4.11 Kontrast Nicht-Text | AA | Rahmen, Icons, Fokusring gegen 3:1 | Formularrahmen, Bedienelemente | Token-Paare; Skript misst Rahmenfarbe | H | `kontrast`; Fokusring: `tastatur` |
| 1.4.12 Textabstand | AA | – | Textabstände erhöhen: nichts abgeschnitten | Skript: Textabstands-CSS einspielen, Überlauf erkennen | H | `layout` |
| 1.4.13 Inhalt bei Hover/Fokus | AA | Tooltips schließbar mit Esc? | Tooltip per Esc schließen, mit Maus betretbar | Skript: Hover, Esc, Tooltip verschwunden? | H | `hover` |

## Bedienbar

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art | Im Repo |
| --- | --- | --- | --- | --- | --- | --- |
| ★ 2.1.1 Tastatur | A | `onClick` auf `div`/`span` ohne Tastatur | Alles per Tab, Enter, Leertaste, Pfeiltasten bedienbar | Lint; Skript: klickbare Elemente ohne Fokus | H | `tastatur` |
| ★ 2.1.2 Keine Tastaturfalle | A | Modals ohne Esc-Handler | Fokus kommt aus jedem Widget heraus | Skript: Tab-Durchlauf, Fokus hängt/kreist | H | `tastatur` (modale Dialoge erkannt) |
| 2.2.1 / 2.2.2 Zeit, Bewegung | A | Timeouts, Autoplay-Karussells | Pausieren möglich? | Lint (`autoplay`); Skript: Seite mit und ohne „weniger Bewegung“ laden, was weiterläuft, ist Kandidat | H (2.2.2), M (2.2.1) | `bewegung` (2.2.2) |
| 2.3.1 Blitzen | A | – | > 3 Blitze pro Sekunde? | – | M | – |
| 2.4.1 Blöcke umgehen | A | Skip-Link, `<main>` | Skip-Link erster Tab-Stopp | axe; Skript: erster Tab-Stopp | A | axe, `tastatur` |
| 2.4.2 Seitentitel | A | `<title>` eindeutig | – | axe | A | axe |
| ★ 2.4.3 Fokus-Reihenfolge | A | positives `tabindex` | Tab-Reihenfolge folgt der Optik | Lint; Skript: Sprünge gegen die Leserichtung | H | `tastatur` |
| 2.4.4 / 2.4.6 Linkzweck, Überschriften | A/AA | „hier“, „mehr“ als Linktext | Linkliste im Tree verständlich | Skript: nichtssagende und mehrdeutige Linktexte (Kandidat); KI bewertet Überschriften | H | `namen` (2.4.4), Skill |
| ★ 2.4.7 Fokus sichtbar | AA | `outline: none` ohne Ersatz | Jeder Tab-Stopp sichtbar markiert | Skript: Bildvergleich mit/ohne Fokus | H | `tastatur` (Kontrast-Schwelle), `darstellung` (Kontrastmodus) |
| 2.4.11 Fokus nicht verdeckt (neu 2.2) | AA | Sticky Header/Cookie-Banner | Fokussiertes Element nicht komplett verdeckt | Skript: Überlappung mit `fixed`/`sticky` | H | `tastatur` |
| 2.5.3 Label im Namen | A | sichtbarer Text ≠ `aria-label` | – | axe (`label-content-name-mismatch`) | A | axe |
| 2.5.7 Ziehbewegungen (neu 2.2) | AA | Drag-and-drop ohne Alternative | Alternative per Klick vorhanden | – | M | – |
| 2.5.8 Zielgröße (neu 2.2) | AA | Klickflächen < 24 × 24 px | Messung im Browser | axe (`target-size`) | A | axe (desktop + mobil) |

## Verständlich

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art | Im Repo |
| --- | --- | --- | --- | --- | --- | --- |
| 3.1.1 / 3.1.2 Sprache | A/AA | `<html lang="de">`, `lang` an Fremdsprache | – | axe; KI erkennt Fremdsprache ohne `lang` | A | axe |
| 3.2.1 / 3.2.2 Kein Kontextwechsel | A | `onChange` löst Navigation aus | Auswahl ändert Seite ungefragt? | Skript: Fokus/Auswahl ändern, URL-Wechsel erkennen | H | `tastatur` (3.2.1), `eingabe` (3.2.2) |
| 3.2.6 Konsistente Hilfe (neu 2.2) | A | Hilfe-Link in Layout-Komponente | Gleiche Position auf allen Seiten | Skript: Position seitenübergreifend vergleichen | A | Bericht (seitenübergreifend) |
| 3.3.1 / 3.3.3 Fehler erkennen, Vorschläge | A/AA | `aria-invalid`, `aria-describedby` | Formular falsch absenden | Skript: leer absenden, `aria-invalid` + Live-Region; KI bewertet Text | H | `formulare` (opt-in) |
| 3.3.2 Beschriftungen | A | Feld ohne `<label>` | – | Lint + axe | A | axe |
| 3.3.7 Redundante Eingabe (neu 2.2) | A | – | Daten nicht doppelt abgefragt | – | M | – |
| 3.3.8 Barrierearme Anmeldung (neu 2.2) | AA | `paste` blockiert, Captcha ohne Alternative | Login mit Passwortmanager | Skript: Einfügen ins Passwortfeld; Captcha manuell | H | `formulare` |

## Robust

| Kriterium | Stufe | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art | Im Repo |
| --- | --- | --- | --- | --- | --- | --- |
| ★ 4.1.2 Name, Rolle, Wert | A | ARIA-Rollen, Zustände (`aria-expanded`, `aria-checked`) | Tree zeigt Name, Rolle, Zustand | axe; Snapshot je Zustand | H | axe, `snapshot` |
| 4.1.3 Statusmeldungen | AA | `role="status"` / `aria-live` | Meldung wird angesagt | Skript: Aktion auslösen, Live-Region prüfen | H | `formulare` (opt-in) |

4.1.1 Parsing ist in WCAG 2.2 entfallen und wird nicht mehr geprüft.

## Dokumente (EN 301 549 Kapitel 10)

| Kriterium | Code-Prüfung | Live-Prüfung | Automatisierbar über | Art | Im Repo |
| --- | --- | --- | --- | --- | --- |
| 10.1.3.1 Struktur (PDF-Tags) | Export mit Tags aus der Quelle | PAC / veraPDF (PDF/UA) | Skript: `/StructTreeRoot` und `/Marked true` in der Datei | H | `dokumente` |
| 10.3.1.1 Sprache | Dokumentsprache gesetzt | – | Skript: `/Lang` | H | `dokumente` |
| 10.2.4.2 Titel | Titel gesetzt und angezeigt | – | Skript: `/Title`, `/DisplayDocTitle` | H | `dokumente` |

Die Prüfung `dokumente` lädt bis zu 5 verlinkte PDF-Dateien je Seite (höchstens 15 MB) und meldet nur Kandidaten; ein Urteil nach PDF/UA braucht PAC oder veraPDF.

## Bewegung und Medien im Detail

`bewegung` beobachtet jede Seite zweimal 8 Sekunden lang (`bewegungMs` in `a11y.config.ts`), einmal ohne und einmal mit `prefers-reduced-motion: reduce`. Erkannt werden CSS-, Web- und SVG-Animationen, selbst startende Videos, Elemente, die ein Skript laufend ändert, sowie animierte Bilder und `canvas`. Nicht erkannt werden Wechsel mit mehr als etwa 4 Sekunden Abstand und Bewegung in iframes. Stoppt etwas nur mit der Systemeinstellung, nennt der Bericht es unter „Bleibt manuell“, denn 2.2.2 verlangt einen Weg zum Anhalten für alle. Das Kriterium gilt deshalb nie als automatisch bestanden.

| Fall | axe | eigene Prüfung |
| --- | --- | --- |
| Video ohne Untertitelspur | `video-caption` (Kandidat) | – |
| Untertitelspur defekt oder leer, eingebetteter Player | – | `medien` |
| unbekannter `autocomplete`-Wert | `autocomplete-valid` (sicher) | – |
| `autocomplete="none"`, `"false"` …; Wert passt nicht zum Feldtyp | – (lässt axe durch) | `formulare` |
| `img`, `object`, `role="img"`, Knopf oder Link ohne Namen | `image-alt`, `object-alt`, `role-img-alt`, `svg-img-alt`, `button-name`, `link-name` | – |
| `svg` ohne Rolle, `canvas` | – | `namen` |

Stand: axe-core 4.14.1.

## Gestaltungshinweise (ohne WCAG-Bezug)

Die Prüfung `gestaltung` meldet typische Fehler der Oberfläche als **Hinweis**: eigener Abschnitt im Bericht, blockiert nie, zählt nicht zum Ergebnis und wird keine Story.

| Hinweis | Schwelle | Abgrenzung |
| --- | --- | --- |
| Text läuft über | mehr als 2 px seitlich, mehr als eine halbe Schriftgröße nach unten | Scrollbereiche ausgenommen |
| Text abgeschnitten | mehr als 2 px bei normaler Breite | `text-overflow: ellipsis` und `line-clamp` gelten als Absicht; Zoom und Textabstand prüft `layout` (1.4.4, 1.4.12) |
| Schrift zu klein | Lauftext unter 12 px, Beschriftungen unter 11 px | `sup`, `sub` ausgenommen |
| Layout springt beim Überfahren | Nachbarn oder eigene Größe ändern sich um mindestens 1 px (bis zu 30 Elemente je Seite) | `transform` ausgenommen |

Idee nach den Regeln `text-overflow`, `tiny-text`, `undersized-ui-text` und `hover-layout-shift` aus [pbakaus/impeccable](https://github.com/pbakaus/impeccable) (Commit `814eac1833422d0d17069e36d81cffcf32acd73e`, Apache-2.0), eigene Umsetzung ohne übernommenen Code.

Weiterhin ohne Automatik (–): Qualität der Untertitel und Audiodeskription (1.2.x), Zeitlimits (2.2.1), Blitzen (2.3.1), Ziehbewegungen (2.5.7), redundante Eingabe (3.3.7). Sie stehen im Bericht unter „Bleibt manuell“.
