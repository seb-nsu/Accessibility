// Vorlage für .storybook/preview.ts (Storybook 9 oder neuer, mit @storybook/addon-a11y und @storybook/addon-vitest).
// Jede Story wird mit axe-core geprüft; Verstöße lassen den Komponententest fehlschlagen.
// Gleiche Regeln wie der Supertest: WCAG 2.0–2.2 A/AA.
import type { Preview } from '@storybook/react-vite'; // je nach Framework anpassen (vue3-vite, angular …)

const preview: Preview = {
  parameters: {
    a11y: {
      // 'error': Verstöße lassen den Test scheitern; 'todo': nur anzeigen; 'off': nicht prüfen
      test: 'error',
      options: {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      },
    },
  },
};

export default preview;
