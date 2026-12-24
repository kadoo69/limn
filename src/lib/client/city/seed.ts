/** A number that comes from the book alone, so that a chapter somebody added always gets the same place. */
export const seedOf = (bookId: string) => [...bookId].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7);
const HEADS = ["round", "pointed", "low", "cusped", "flat"] as const;
export const headOf = (seed: number) => HEADS[seed % 5];
