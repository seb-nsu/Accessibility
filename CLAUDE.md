# Accessibility – Barrierefreiheits-Supertest

Prüft Websites nach WCAG 2.2 AA und ordnet jeden Befund der EN 301 549 (BFSG) zu: axe-core plus
eigene Playwright-Prüfungen (Tastatur, Kontrast, Formulare, Hover, Layout …) und ein Bericht.

## Befehle

- Installieren: `npm ci` und `npx playwright install`
- Prüfen (Selbsttest gegen die Demo-Seiten, auch `kaputt.html`): `npm run selbsttest`
- Supertest gegen eine Seite: `BASE_URL=https://… npm run supertest` (ohne `BASE_URL` gegen die Demo)
- Nur Tests: `npm test`

## Aufbau

- `tests/`: Prüfungen je Kriterium; `scripts/`: Bericht, Storys, Re-Test, Erklärung, Fundort, Baseline, Sitemap, Delta
- `a11y.config.ts`: Seiten, Prüfungen, Ziel-URL; `a11y-baseline.json`: bekannte Befunde; `a11y-bewertung.json`: Urteile zu Kandidaten
- `backlog-check.json`: eigene Regeln, mit denen Backlog-Check die erzeugten Storys prüft
- `demo/`: Demo-Seiten für den Selbsttest; `templates/`: Berichtsvorlagen
- `docs/pruefkatalog.md`: welche Prüfung welches Kriterium abdeckt; Konzept unter `docs/`

## Regeln

- Jeder Befund nennt Kriterium (WCAG und EN 301 549), Seite, Element und Fall.
- Was nur ein Mensch beurteilen kann, wird als Kandidat für die manuelle Prüfung gemeldet, nicht als bestanden.
- Neue Prüfung: zuerst ein Fall in `demo/kaputt.html`, der rot wird, und Eintrag im Prüfkatalog.
- Storys entstehen nur als Dateien (`reports/stories.*`, Konzept `docs/story-konzept.md`); nie in einen Tracker schreiben.
- Neue Ursache für Storys: Vorlage (Titel, Nutzensatz, messbare Kriterien) in `scripts/stories.ts` ergänzen.
- Die Baseline nur bewusst neu schreiben (`npm run baseline`) und im Commit begründen.
- Vollständiger Ablauf mit manueller Prüfung: Skill `a11y-supertest` unter `.claude/skills/`.
