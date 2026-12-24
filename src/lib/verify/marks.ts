import type { ScoredNode } from "../types";

const SURE = 0.72;
const LIKELY = 0.5;
const LITTLE = 0.25;

/**
 * True when the reader said something the page denies. A less certain score also counts when Prism sees next to
 * nothing right about the same point, because a plain wrong claim should not pass in silence.
 */
export function disagrees(s: Pick<ScoredNode, "explained" | "mentioned" | "contradicted">): boolean {
  return s.contradicted >= SURE || (s.contradicted >= LIKELY && s.explained + s.mentioned <= LITTLE);
}
