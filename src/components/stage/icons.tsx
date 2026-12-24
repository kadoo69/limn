const line = { viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const BackIcon = () => <svg {...line} aria-hidden="true"><path d="M10 6.5 4.500 12l5.500 5.500M5 12h14.500" /></svg>;
export const PauseIcon = ({ paused }: { paused: boolean }) => (
  <svg {...line} aria-hidden="true">{paused ? <path d="M8 5.500v13l10.500-6.500z" /> : <path d="M8.500 6v12M15.500 6v12" />}</svg>
);
/** Two masks' worth of people: one steps out as the other steps in. */
export const PartsIcon = () => (
  <svg {...line} aria-hidden="true"><circle cx="8.500" cy="8" r="3" /><path d="M3 18.500c.4-3.400 2.500-5.300 5.500-5.300s5.100 1.900 5.500 5.300M15 5.300a3 3 0 0 1 0 5.400M17.300 13.700c2.100.7 3.400 2.300 3.700 4.800" /></svg>
);
