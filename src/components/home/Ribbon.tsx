import { ribbonOf, type Turn } from "./ribbonShape";

/** The part that hangs in the room. The room can be of any height, so it is drawn once and drawn out: 60 across, 1000 long. */
const HANGS: Turn[] = [[30, 0, 22, 1], [30, 60, 22, 1], [33, 230, 21, 1], [27, 470, 22, 1], [32, 720, 21, 1], [30, 940, 22, 1], [30, 1004, 22, 1]];
const { shape, stitches } = ribbonOf(HANGS);

export function Ribbon({ className }: { className: string }) {
  return (
    <svg className={className} viewBox="0 0 60 1000" preserveAspectRatio="none" aria-hidden="true">
      <path fill="rgb(56 18 6)" fillOpacity="0.16" d={shape} transform="translate(-9 0)" /><path fill="rgb(56 18 6)" fillOpacity="0.16" d={shape} transform="translate(-4 0)" />
      <path fill="#cc4119" d={shape} />
      <path fill="none" stroke="#f3a177" strokeOpacity="0.55" d={stitches} vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
