const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function MicIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true" {...line}>
      <rect x="9" y="3.5" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.8" />
    </svg>
  );
}

export function SoundIcon({ off }: { off: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}>
      <path d="M4.5 9.8v4.4h3l4.3 3.6V6.2L7.500 9.800z" />
      {off ? <path d="m15.500 9.700 4.600 4.600m0-4.600-4.600 4.600" /> : <path d="M15.300 9.300a4 4 0 0 1 0 5.400M17.900 6.900a7.400 7.400 0 0 1 0 10.200" />}
    </svg>
  );
}

export function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}>
      <path d="M12 19V5.500M6 11.300l6-6 6 6" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" {...line}>
      <path d="m6.500 6.500 11 11m0-11-11 11" />
    </svg>
  );
}

export function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" {...line}>
      <path d="M5 8.500h9M18 8.500h1M5 15.500h1M10 15.500h9" /><circle cx="16" cy="8.500" r="2" /><circle cx="8" cy="15.500" r="2" />
    </svg>
  );
}

export function PlayIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M8 5.600v12.800c0 .8.9 1.300 1.600.8l9-6.400a1 1 0 0 0 0-1.600l-9-6.400c-.7-.5-1.600 0-1.600.8Z" /></svg>;
}

export function PauseIcon() {
  return <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><rect x="6.500" y="5" width="3.800" height="14" rx="1.200" /><rect x="13.700" y="5" width="3.800" height="14" rx="1.200" /></svg>;
}

export function LampIcon({ on }: { on: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="21" height="21" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8.500 4h7l3 8h-13z" fill={on ? "var(--glow-core)" : "none"} />
      <path d="M12 12v8M8.500 20h7" />
    </svg>
  );
}

/** Down through the surface. */
export function DiveIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3.500v16M7 14.500l5 5 5-5" /><path d="M3 9.500c1.500-1.300 3-1.300 4.500 0M16.500 9.500c1.500-1.300 3-1.300 4.500 0" opacity="0.6" />
    </svg>
  );
}

export function StepIcon({ back = false }: { back?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.600" strokeLinecap="round" strokeLinejoin="round">
      <path d={back ? "M12 19V5M6.500 10.500 12 5l5.500 5.500" : "M12 5v14M6.500 13.500 12 19l5.500-5.500"} />
    </svg>
  );
}
