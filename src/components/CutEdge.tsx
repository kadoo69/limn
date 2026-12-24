import s from "./CutEdge.module.css";

const UP = "M0 24V15C44 4 92 3 150 10C214 18 270 20 322 11C352 6 380 6 400 11V24Z";
const DOWN = "M0 0V14C48 24 104 20 160 13C226 5 286 8 330 15C360 19 384 18 400 12V0Z";

/** Where a sheet of paper was cut by hand. Its shadow is drawn, so nothing is blurred while the page moves. */
export function CutEdge({ down = false }: { down?: boolean }) {
  const cut = down ? DOWN : UP;
  return (
    <svg className={s.edge} data-down={down} viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true">
      <path d={cut} />
      <path d={cut} />
      <path d={cut} />
      <path d={cut} />
    </svg>
  );
}
