/** An author's exact words. When they start in the middle of a sentence, the page says so. */
export const excerpt = (passage: string) => (/^\p{Ll}/u.test(passage) ? `… ${passage}` : passage);
