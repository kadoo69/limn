const line = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export function BinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" {...line}>
      <path d="M5 7.5h14M9.5 7.5V5.3c0-.4.4-.8.8-.8h3.4c.4 0 .8.4.8.8v2.2M7 7.5l.8 11c0 .6.5 1 1 1h6.4c.5 0 1-.4 1-1l.8-11" />
    </svg>
  );
}

/** Back to where it was. */
export function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" {...line}>
      <path d="M9 14 4.5 9.5 9 5M5 9.500h9a5 5 0 0 1 0 10h-3" />
    </svg>
  );
}

/** A small sheet with its corner turned up. */
export function NoteIcon() {
  return (
    <svg viewBox="4 4 16 16" width="16" height="16" aria-hidden="true" {...line}>
      <path d="M5 5h14v9.5L14.5 19H5z" /><path d="M19 14.5h-3.5c-.6 0-1 .4-1 1V19" />
    </svg>
  );
}
