# Komponententests mit axe (Storybook)

Fehler fallen auf, bevor eine Komponente in einer Seite landet. Jede Story (= ein Zustand einer Komponente)
wird mit axe-core gegen WCAG 2.2 AA geprüft, mit denselben Regeln wie `npm run supertest`.

Ungeprüfte Vorlage: Sie stammt aus der Storybook-Dokumentation (Version 9) und wurde in diesem Repository
nicht gegen ein echtes Storybook-Projekt ausgeführt.

## Einrichten (im Projekt mit den Komponenten)

```bash
npx storybook add @storybook/addon-a11y
npx storybook add @storybook/addon-vitest
```

1. Inhalt von [`preview.ts`](preview.ts) in `.storybook/preview.ts` übernehmen (Framework-Import anpassen).
2. Für jede Komponente die wichtigen Zustände als Storys anlegen, siehe [`Beispiel.stories.ts`](Beispiel.stories.ts):
   leer, mit Fehler, geöffnet, deaktiviert.
3. Ausführen: `npx vitest --project=storybook` (lokal und in der CI).

## Was das abdeckt und was nicht

| Ebene | Werkzeug | Findet |
| --- | --- | --- |
| Komponente | Storybook + axe | fehlende Namen, Rollen, Labels, Kontrast im Zustand der Story |
| Seite | `npm run supertest` | alles oben, dazu Tastatur, Fokus, Reflow, Zoom, Hover, Kontrast- und Dunkelmodus, seitenübergreifende Hilfe |
| Mensch | Skill `a11y-supertest` | Kandidaten, Inhalte, Screenreader |

Tastatur- und Fokusprüfungen des Supertests laufen nur auf ganzen Seiten. Für eigene Widgets (Menü, Dialog, Tabs)
lohnt zusätzlich ein Interaktionstest in der Story (`play`-Funktion), der Tab, Esc und Pfeiltasten durchspielt.
