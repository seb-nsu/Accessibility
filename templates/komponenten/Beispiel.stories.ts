// Beispiel: Zustände einer Komponente als eigene Storys, damit axe jeden Zustand prüft
// (wie die setup-Zustände in a11y.config.ts). Einzelne Regeln nur begründet abschalten.
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Eingabefeld } from './Eingabefeld';

const meta: Meta<typeof Eingabefeld> = { component: Eingabefeld };
export default meta;
type Story = StoryObj<typeof Eingabefeld>;

export const Leer: Story = { args: { label: 'E-Mail' } };
export const MitFehler: Story = { args: { label: 'E-Mail', fehler: 'Bitte eine gültige E-Mail-Adresse eingeben, z. B. name@beispiel.de.' } };
export const Deaktiviert: Story = {
  args: { label: 'E-Mail', disabled: true },
  // Beispiel für eine begründete Ausnahme: deaktivierte Felder sind von 1.4.3 ausgenommen
  parameters: { a11y: { options: { rules: { 'color-contrast': { enabled: false } } } } },
};
