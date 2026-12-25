/** True for somebody who has asked their computer to keep things still. */
export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
