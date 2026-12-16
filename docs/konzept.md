# Barrierefreiheits-Supertest – Konzept

Der Supertest prüft Websites gegen **WCAG 2.2 Stufe AA**. Damit sind WCAG 2.1 AA und die Web-Anforderungen der EN 301 549 (Kapitel 9) abgedeckt, auf die das Barrierefreiheitsstärkungsgesetz (BFSG) verweist.

Diese Datei ist die Kurzfassung für die Arbeit im Repository. Die vollständige Fassung steht in [konzept-vollstaendig.md](konzept-vollstaendig.md), die Werkzeug-Recherche in [skills-und-plugins.md](skills-und-plugins.md).

## Modi

| Modus | Eingabe | Stärke | Blinder Fleck |
| --- | --- | --- | --- |
| **Code** | Repository, Komponenten, Templates | Findet Ursachen mit Datei und Zeile | Sieht kein gerendertes Ergebnis |
| **Live** | URL (öffentlich oder Staging) | Prüft, was Nutzer:innen bekommen, inkl. Tastatur und Fokus | Kennt die Ursache im Code nicht |
| **Kombiniert** | beides | Live-Befund wird mit der Code-Stelle verknüpft | höherer Aufwand |

Empfehlung: **Kombiniert**, wann immer Code verfügbar ist.

## Werkzeuge

| Baustein | Einsatz | Modus |
| --- | --- | --- |
| Axe Accessibility (Deque, Claude-Plugin) / `@axe-core/playwright` | Regel-Scan mit axe-core | Live + Code |
| WebAbility Accessibility (Claude-Plugin) | Zweiter Scanner zum Gegenprüfen | Live |
| eaa-audit (Claude-Plugin) | Befund → WCAG-Kriterium + EN-301-549-Klausel, mit Datei und Zeile | Code |
| [wcag22-a11y-audit](https://openskillindex.com/skills/aipexstudio-aipex-wcag22-a11y-audit) | Vorlage Live-Prüfung über Accessibility-Tree, 8 Kernkriterien | Live |
| [a11y-audit](https://tessl.io/registry/skills/github/alirezarezvani/claude-skills/a11y-audit) | Vollständiger A/AA-Katalog, CI-Einbindung | Code |
| [wcag-audit-patterns](https://tessl.io/registry/skills/github/wshobson/agents/wcag-audit-patterns/review) | Checklisten, Behebungsmuster | beide |
| **Dieses Repo** | Playwright-Skripte für Tastatur, Layout, Formulare, Snapshots + Bericht | Live |
| Claude in Chrome | Manuelle Prüfung auf der echten Seite | Live |

Community-Skills vor der Installation lesen (SKILL.md) – sie sind nicht von Anthropic geprüft.

## Ablauf

```mermaid
flowchart TD
  P1["1 · Umfang festlegen<br/>Modus, Seitentypen, Abläufe, Zustände"]
  P2a["2a · Code-Scan<br/>eaa-audit, Lint"]
  P2b["2b · Live-Scan<br/>npm test (axe desktop + mobil, Skripte,<br/>Kontrast-/Dunkelmodus)"]
  P3["3 · Abgleich<br/>Duplikate zusammenführen, Live ↔ Code"]
  P4["4 · Manuelle Prüfung<br/>Kandidaten + Restliste aus dem Bericht"]
  P5["5 · Bericht<br/>npm run report"]
  P6["6 · Beheben und Re-Test"]
  P7["7 · Regressionstest in der CI<br/>Baseline, PR-Vergleich, Selbsttest"]
  P1 --> P2a & P2b --> P3 --> P4 --> P5 --> P6
  P6 -- Befund offen --> P2b
  P6 -- alles bestanden --> P7
  P7 -. nur Abweichungen .-> P4
```

**Seitenauswahl:** Startseite, je eine Seite pro Vorlage (Artikel, Liste, Formular), kritische Abläufe (Login, Suche, Kontakt, Checkout). Zustände mitprüfen: geöffnetes Menü, Modal, Fehlermeldung, Cookie-Banner – in `a11y.config.ts` über `setup`.

**Zwei Tiefen:** Der *Schnelltest* prüft die Kernkriterien (★ im [Prüfkatalog](pruefkatalog.md)) und läuft bei jedem Release. Der *Volltest* prüft den ganzen Katalog inkl. manueller Restliste, z. B. vor einem Relaunch oder jährlich.

## Automatisierung: vier Hebel

| Hebel | Was er leistet | Umsetzung |
| --- | --- | --- |
| Fehler verhindern | Regeln greifen beim Schreiben | [Lint-Vorlagen](../templates/lint/), geprüfte Farb-Tokens |
| Barrierefreie Komponenten | Einmal gründlich prüfen, danach nur korrekte Verwendung | Komponentenbibliothek + Komponententests mit axe |
| Manuelles als Skript | Tastatur, Fokus (mit Kontrast-Schwelle), Reflow, Textabstand, Tooltips, Kontextwechsel, Einfügen, Kontrast- und Dunkelmodus werden gemessen | `tests/pruefungen/*.ts` |
| Nur Änderungen prüfen | Tree-Snapshot je Seite/Zustand; Baseline für Altfehler; PR-Kommentar mit Vergleich zu `main` | Prüfung `snapshot`, `a11y-baseline.json`, `scripts/delta.ts` |

### Phase 7: Regressionstest in der CI

1. **Beim Schreiben:** Lint-Regeln im Editor und als Pre-Commit-Hook.
2. **Bei jedem Pull Request:** `npm test` – axe (desktop + mobil), Tastatur-, Hover-, Eingabe-, Layout-, Formular-Skripte, Kontrast-/Dunkelmodus, Tree-Snapshot; zusätzlich der Selbsttest.
3. **Auswertung:** Neuer sicherer Befund *Kritisch* oder *Hoch* lässt den Build fehlschlagen, außer er steht mit gültigem Datum in der Baseline. Snapshot-Abweichung → nur diese Stelle manuell prüfen. PR-Kommentar mit Vergleich zu `main`, Befunde im Code Scanning.
4. **Nächtlich:** Volltest, mit `A11Y_SITEMAP=true` je Seitenvorlage eine Seite aus der Sitemap; Bericht als Artefakt und in der Job-Zusammenfassung.
5. **Pro Release:** KI-Vorprüfung geänderter Inhalte (Alt-Texte, Linktexte, Fehlermeldungen) mit dem Skill `a11y-supertest`; ein Mensch bestätigt.

### Erweiterungen (16.12.2026)

- **Storys:** `npm run stories` teilt die Befunde in Epics und Storys mit Akzeptanzkriterien, nur als Dateien im Backlog-Check-Format ([story-konzept.md](story-konzept.md)); `npm run retest -- <ID>` prüft eine Story nach dem Fix.
- **Fremde Seiten:** Cookie-Banner werden automatisch geschlossen; Anmeldung über Login-Skript oder gespeicherten Zustand.
- **Kombiniert:** Mit `A11Y_QUELLCODE` bekommt jeder Live-Befund einen Fundort im Code; SARIF zeigt auf die Datei.
- **Abdeckung:** 1.4.4 Zoom 200 %, 2.4.4 Linktexte, PDF-Grundprüfung (EN 301 549 Kap. 10); 2.5.3 und 2.5.8 deckt axe ab, jetzt mit Fall in `kaputt.html`.
- **Bericht:** Verlauf über Läufe, Entwurf der Erklärung zur Barrierefreiheit (`npm run erklaerung`).
- **Vorlagen:** Komponententests mit Storybook und axe ([templates/komponenten](../templates/komponenten/)); Firefox und WebKit optional.

### Optimierungen (26.11.2026)

- **Korrektheit:** modale Dialoge sind keine Tastaturfalle mehr; Fokus mit Kontrast-Schwelle; Selbsttest in der CI; Lock-Datei und Dependabot.
- **Abdeckung:** neu 1.4.11, 1.4.13, 3.2.1, 3.2.2, 3.2.6, 4.1.3 (opt-in); Kontrastmodus, Dunkelmodus, mobil.
- **Praxis:** Baseline für Altfehler, Sitemap, PR-Kommentar, SARIF.
- **Geschwindigkeit:** ein Test pro Seite, 4 Worker, Caches.

Details: [konzept-vollstaendig.md](konzept-vollstaendig.md#optimierungen-stand-26112026).

### Was manuell bleibt

Echte Screenreader-Nutzung kritischer Abläufe, das abschließende Urteil über Alt-Texte und Verständlichkeit, Untertitel-Qualität, Ziehbewegungen (2.5.7), redundante Eingaben (3.3.7), Blitzen (2.3.1) und komplexe eigene Widgets. Diese Prüfungen laufen im Volltest und für neue oder geänderte Komponenten.

## Grenzen

Der Supertest ersetzt keinen Test mit Menschen mit Behinderung und kein zertifiziertes Audit. Automatische Scanner finden nach gängiger Einschätzung nur etwa 30–50 % der Probleme; die Skripte in diesem Repo verschieben weitere Kriterien von „manuell“ zu „hybrid“, aber das Urteil bei Kandidaten bleibt beim Menschen.
