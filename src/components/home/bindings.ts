/** Every binding is its own size, the way a real shelf is. "wide" is a share of the space a book has. */
export interface Binding { wide: number; tall: number; thick: number }

const BINDINGS: Record<string, Binding> = {
  "adam-smith-division-of-labour": { wide: 0.93, tall: 148, thick: 25 },
  "premchand-sahitya-ka-uddeshya": { wide: 0.84, tall: 141, thick: 15 },
  "william-james-habit": { wide: 0.98, tall: 151, thick: 29 },
};
export const PLAIN: Binding = { wide: 0.88, tall: 144, thick: 18 };
export const bindingOf = (bookId: string): Binding => BINDINGS[bookId] ?? PLAIN;
