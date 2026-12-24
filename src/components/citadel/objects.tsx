import type { ReactNode } from "react";

/* The colours live in the stylesheet, because an object is seen by day, against a lit window, and on a sheet of paper. */
const cream = "var(--o-cream)";
const sand = "var(--o-sand)";
const clay = "var(--o-clay)";
const rust = "var(--o-rust)";
const umber = "var(--o-umber)";
const dark = "var(--o-dark)";
const red = "var(--o-red)";

export interface CutOut { id: string; name: string; art: ReactNode }

/** A rope that crosses itself three times. Worked out, so that every crossing goes over and then under. */
const knot = (() => {
  const at = (t: number) => `${(48 + 12.6 * (Math.sin(t) + 2 * Math.sin(2 * t))).toFixed(1)} ${(44.5 - 12.6 * (Math.cos(t) - 2 * Math.cos(2 * t))).toFixed(1)}`;
  const run = (from: number, to: number) => `M${Array.from({ length: 25 }, (_, i) => at(from + ((to - from) * i) / 24)).join("L")}`;
  const third = (Math.PI * 2) / 3;
  return { all: `${run(0, third)}${run(third, 2 * third).replace("M", "L")}${run(2 * third, 3 * third).replace("M", "L")}Z`, over: [0, 1, 2].map((i) => run(third * (i + 0.02), third * (i + 0.36))) };
})();

/** Everything stands on the line y = 88 of a square of 96. The light comes from the left, so the right side of a fold is the darker one. */
export const OBJECTS: CutOut[] = [
  { id: "pin", name: "pin", art: (
    <>
      <path fill={dark} d="M45.500 26H50.500L49.500 74H46.500Z" />
      <circle cx="48" cy="19" r="13" fill={red} /><path fill={cream} d="M40 18C40 13 44 10 48 10C44 13 43 15 42 19Z" />
      <path fill={clay} d="M16 88C14 70 28 60 48 60C68 60 82 70 80 88Z" /><path fill={rust} d="M48 60C68 60 82 70 80 88H56C60 76 56 66 48 60Z" />
      <path fill={cream} d="M24 80C30 76 36 75 44 75V78C36 78 30 79 25 83Z" />
    </>
  ) },
  { id: "hourglass", name: "hourglass", art: (
    <>
      <path fill={sand} d="M27 14H69C69 34 60 42 52 48C60 54 69 62 69 82H27C27 62 36 54 44 48C36 42 27 34 27 14Z" />
      <path fill={rust} d="M32 28C42 24 54 31 64 27C61 36 55 41 49 46H47C41 41 35 36 32 28Z" /><path fill={red} d="M46.500 44H49.500V72H46.500ZM29 82C32 70 42 64 48 62C54 64 64 70 67 82Z" />
      <path fill={umber} d="M18 8H78V16H18ZM18 80H78V88H18Z" /><path fill={dark} d="M22 16H27V80H22ZM69 16H74V80H69Z" />
    </>
  ) },
  { id: "key", name: "key", art: (
    <>
      <path fill={rust} fillRule="evenodd" d="M48 6C60 6 69 14 69 25C69 36 60 44 48 44C36 44 27 36 27 25C27 14 36 6 48 6ZM48 16C42 16 37 20 37 25C37 30 42 34 48 34C54 34 59 30 59 25C59 20 54 16 48 16Z" />
      <path fill={umber} d="M43 42H53V88H43ZM53 58H70V66H63V70H53ZM53 74H74V86H66V81H60V86H53Z" /><path fill={red} d="M39 44H57V51H39Z" />
    </>
  ) },
  { id: "bridge", name: "bridge", art: (
    <>
      <path fill={sand} d="M4 78C14 74 20 82 30 78C40 74 46 82 56 78C66 74 72 82 92 78V88H4Z" />
      <path fill={rust} d="M4 46C24 28 72 28 92 46V84H80C80 60 66 50 48 50C30 50 16 60 16 84H4Z" /><path fill={umber} d="M2 42C24 22 72 22 94 42V49C72 30 24 30 2 49Z" /><path fill={red} d="M43 41H53L50.500 52H45.500Z" />
    </>
  ) },
  { id: "scales", name: "pair of scales", art: (
    <>
      <path fill={umber} d="M45 14H51V80H45ZM30 88C30 82 38 78 48 78C58 78 66 82 66 88Z" /><path fill={dark} d="M12 28L46 16H50L84 28L83 32L48 22L13 32Z" />
      <path fill="none" stroke={dark} strokeWidth="2.500" d="M16 30L6 58M16 30L26 58M80 30L70 58M80 30L90 58" />
      <path fill={rust} d="M2 57H30C30 68 24 72 16 72C8 72 2 68 2 57ZM66 57H94C94 68 88 72 80 72C72 72 66 68 66 57Z" /><path fill={red} d="M8 57C8 48 24 48 24 57ZM48 8a6 6 0 1 0 0.100 0Z" />
    </>
  ) },
  { id: "seed", name: "seedling", art: (
    <>
      <path fill={umber} d="M44.500 82C46 66 45 52 47 38H51C50 52 51 66 52 82Z" />
      <path fill={clay} d="M48 46C44 26 28 16 8 18C10 38 26 50 48 46Z" /><path fill={rust} d="M49 40C50 18 66 6 88 8C88 30 72 44 49 40Z" /><path fill={cream} d="M46 44C36 34 26 28 16 24C28 34 36 40 46 46ZM51 38C60 28 70 20 80 14C68 26 60 34 51 40Z" />
      <path fill={dark} d="M12 88C16 76 30 72 48 72C66 72 80 76 84 88Z" /><path fill={red} d="M38 80C42 74 52 74 56 80C52 86 42 86 38 80Z" />
    </>
  ) },
  { id: "lantern", name: "lantern", art: (
    <>
      <path fill="none" stroke={dark} strokeWidth="4" d="M34 24C32 4 64 4 62 24" />
      <path fill={umber} d="M40 18H56L70 34H26ZM24 78H72V88H24Z" /><path fill={sand} d="M30 34H66V78H30Z" /><path fill={dark} d="M28 34H33V78H28ZM63 34H68V78H63Z" />
      <path fill={red} d="M48 42C58 54 58 60 56 66C54 74 42 74 40 66C38 60 44 56 48 42Z" /><path fill={cream} d="M48 56C53 62 53 70 48 71C43 70 43 62 48 56Z" />
    </>
  ) },
  { id: "boat", name: "boat", art: (
    <>
      <path fill={dark} d="M46 6H50V66H46Z" /><path fill={clay} d="M43 14C36 34 26 48 12 58H43Z" /><path fill={rust} d="M53 10C72 24 82 42 84 58H53Z" />
      <path fill={umber} d="M6 62H90C86 76 78 82 66 82H28C16 82 10 74 6 62Z" /><path fill={red} d="M6 62H90L88 68H8Z" />
      <path fill={sand} d="M2 80C12 76 18 84 28 80C38 76 44 84 54 80C64 76 72 84 94 79V88H2Z" />
    </>
  ) },
  { id: "bell", name: "bell", art: (
    <>
      <path fill={dark} d="M42 6H54V18H42Z" /><circle cx="48" cy="80" r="8" fill={red} />
      <path fill={clay} d="M48 14C66 14 70 30 71 46C72 60 78 66 84 74H12C18 66 24 60 25 46C26 30 30 14 48 14Z" /><path fill={rust} d="M48 14C66 14 70 30 71 46C72 60 78 66 84 74H54C60 54 60 28 48 14Z" />
      <path fill={umber} d="M10 70H86V78H10Z" /><path fill={cream} d="M25 54H71.500L72 58H24.500Z" />
    </>
  ) },
  { id: "mirror", name: "mirror", art: (
    <>
      <path fill={dark} d="M44 66H52V82H44ZM28 88C28 82 36 80 48 80C60 80 68 82 68 88Z" />
      <ellipse cx="48" cy="38" rx="29" ry="33" fill={rust} /><ellipse cx="48" cy="38" rx="21" ry="25" fill={cream} />
      <path fill={sand} d="M62 20C74 34 70 56 54 62C62 50 66 36 62 20Z" /><path fill={clay} d="M34 44L52 20L56 23L37 49Z" /><circle cx="48" cy="7" r="5" fill={red} />
    </>
  ) },
  { id: "ladder", name: "ladder", art: (
    <>
      <path fill={rust} d="M30 20H66V27H30ZM26 54H70V61H26ZM24 71H72V78H24Z" /><path fill={red} d="M28 37H68V44H28Z" />
      <path fill={umber} d="M29 6H37L27 88H19Z" /><path fill={dark} d="M59 6H67L77 88H69Z" />
    </>
  ) },
  { id: "knot", name: "knot", art: (
    <g fill="none" strokeLinejoin="round">
      <path stroke={dark} strokeWidth="15" d={knot.all} /><path stroke={rust} strokeWidth="10" d={knot.all} />
      {knot.over.map((d, i) => <g key={i}><path stroke={dark} strokeWidth="15" d={d} /><path stroke={i === 1 ? red : clay} strokeWidth="10" strokeLinecap="round" d={d} /></g>)}
    </g>
  ) },
  { id: "wheel", name: "wheel", art: (
    <>
      <path fill={dark} d="M18 82H78V88H18Z" /><path stroke={rust} strokeWidth="6" d="M48 12V80M14 46H82M24 22L72 70M72 22L24 70" />
      <path fill={umber} fillRule="evenodd" d="M48 6A40 40 0 1 1 47.900 6ZM48 15A31 31 0 1 0 48.100 15Z" /><circle cx="48" cy="46" r="11" fill={dark} /><circle cx="48" cy="46" r="5.500" fill={red} />
    </>
  ) },
  { id: "door", name: "open door", art: (
    <>
      <path fill={umber} d="M16 88V36C16 18 30 8 48 8C66 8 80 18 80 36V88Z" /><path fill={cream} d="M25 88V37C25 24 35 17 48 17C61 17 71 24 71 37V88Z" />
      <path fill={sand} d="M52 80L71 88H25Z" /><path fill={rust} d="M25 88V37C25 26 32 19 42 17.500L52 28V80Z" /><path fill={clay} d="M30 38L46 41V54H30ZM30 60H46V74L30 78Z" /><circle cx="48.500" cy="57" r="3" fill={red} />
    </>
  ) },
  { id: "compass", name: "compass", art: (
    <>
      <path fill="none" stroke={dark} strokeWidth="5" d="M41 14a7 7 0 1 1 14 0" /><circle cx="48" cy="52" r="36" fill={umber} /><circle cx="48" cy="52" r="28" fill={cream} />
      <path fill={clay} d="M46 26H50V32H46ZM46 72H50V78H46ZM22 50H28V54H22ZM68 50H74V54H68Z" /><path fill={red} d="M62 32L54 56L42 48Z" /><path fill={dark} d="M34 72L42 48L54 56Z" /><circle cx="48" cy="52" r="3" fill={cream} />
    </>
  ) },
  { id: "feather", name: "feather", art: (
    <>
      <path fill={clay} d="M82 6C50 8 26 32 26 62L32 70C62 66 84 40 82 6Z" /><path fill={rust} d="M82 6C84 40 62 66 32 70L30 67C46 48 62 28 82 6Z" />
      <path fill={dark} d="M82 6C58 28 36 56 22 88H16C28 56 52 26 82 6Z" /><path fill={cream} d="M27 48L42 46L38 51L26 53ZM76 40L54 42L50 47L73 45Z" />
    </>
  ) },
  { id: "anchor", name: "anchor", art: (
    <>
      <path fill={umber} fillRule="evenodd" d="M48 4A11 11 0 1 1 47.900 4ZM48 10.500A4.500 4.500 0 1 0 48.100 10.500Z" /><path fill={rust} d="M26 30H70V38H26Z" /><path fill={umber} d="M44 25H52V80H44Z" />
      <path fill={dark} d="M6 52L26 58L19 63C24 72 34 78 48 78C62 78 72 72 77 63L70 58L90 52L89 73L84 68C78 82 66 88 48 88C30 88 18 82 12 68L7 73Z" /><circle cx="48" cy="34" r="4" fill={red} />
    </>
  ) },
  { id: "nest", name: "nest", art: (
    <>
      <path fill={cream} d="M24 58C18 42 26 26 34 26C42 26 50 42 44 58Z" /><path fill={sand} d="M56 58C50 42 58 28 66 28C74 28 80 42 74 58Z" /><path fill={red} d="M39 58C33 38 41 18 50 18C59 18 67 38 61 58Z" />
      <path fill={rust} d="M8 50C24 60 72 60 88 50C88 74 72 88 48 88C24 88 8 74 8 50Z" /><path fill={umber} d="M2 45L30 56L66 57L95 46L89 57L62 65L28 63L6 54ZM13 67L44 76L86 65L80 73L46 83L18 75ZM10 58L38 68L60 70L36 73L12 64ZM88 57L64 70L84 68Z" />
    </>
  ) },
  { id: "jug", name: "jug", art: (
    <>
      <path fill="none" stroke={umber} strokeWidth="7" d="M64 24C92 20 92 58 68 62" /><path fill={clay} d="M28 10H62C62 26 60 32 66 42C74 54 74 78 62 88H30C18 78 18 54 26 42C32 32 32 26 22 14Z" />
      <path fill={rust} d="M50 10H62C62 26 60 32 66 42C74 54 74 78 62 88H48C62 70 60 48 52 34C49 26 50 18 50 10Z" /><path fill={cream} d="M20.500 58C36 64 56 64 71.500 58V66C56 72 36 72 20.500 66Z" /><path fill={dark} d="M22 14L28 8H63V15Z" />
    </>
  ) },
  { id: "spool", name: "spool of thread", art: (
    <>
      <path fill="none" stroke={red} strokeWidth="3.500" d="M66 66C84 60 90 70 82 78C78 82 82 86 92 86" /><path fill={red} d="M28 18H68V78H28Z" /><path fill={umber} d="M20 8H76V20H20ZM20 76H76V88H20Z" />
      <path stroke={cream} strokeWidth="2.600" d="M28 34L68 28M28 46L68 40M28 58L68 52M28 70L68 64" />
    </>
  ) },
  { id: "shell", name: "shell", art: (
    <>
      <path fill={clay} d="M48 86L12 56C4 34 14 20 24 22C28 10 40 8 48 14C56 8 68 10 72 22C82 20 92 34 84 56Z" /><path fill={rust} d="M48 86L48 14C56 8 68 10 72 22C82 20 92 34 84 56Z" />
      <path stroke={cream} strokeWidth="3" d="M48 80L26 26M48 80V18M48 80L70 26M48 80L14 48M48 80L82 48" /><path fill={umber} d="M30 78H66L60 88H36Z" />
    </>
  ) },
  { id: "mask", name: "mask", art: (
    <>
      <path fill={umber} d="M4 24L22 34L18 46ZM92 24L74 34L78 46Z" /><path fill={clay} d="M16 14C36 22 60 22 80 14C86 52 72 82 48 88C24 82 10 52 16 14Z" /><path fill={rust} d="M48 20C60 20 70 18 80 14C86 52 72 82 48 88Z" />
      <path fill={dark} d="M24 40C30 32 38 34 42 42C36 46 28 46 24 40ZM72 40C66 32 58 34 54 42C60 46 68 46 72 40ZM30 60C40 66 56 66 66 60C64 74 56 78 48 78C40 78 32 74 30 60Z" /><path fill={red} d="M38 71C44 68 52 68 58 71C55 76 52 77 48 77C44 77 41 76 38 71Z" />
    </>
  ) },
  { id: "kite", name: "kite", art: (
    <>
      <path fill="none" stroke={dark} strokeWidth="3" d="M44 62C56 70 30 76 42 82C50 86 62 82 76 87" /><path fill={clay} d="M54 4L46 64L18 32Z" /><path fill={rust} d="M54 4L46 64L82 38Z" />
      <path fill={dark} d="M53 3L56 4L48 66L44 64ZM17 30L83 36V40L17 34Z" /><path fill={red} d="M34 70L46 74L38 83ZM56 74L48 82L61 89Z" />
    </>
  ) },
  { id: "crown", name: "crown", art: (
    <>
      <path fill={clay} d="M10 28L28 48L48 16L68 48L86 28L78 76H18Z" /><path fill={rust} d="M48 16L68 48L86 28L78 76H48Z" /><path fill={umber} d="M16 72H80V88H16ZM10 19a6 6 0 1 0 0.100 0ZM86 19a6 6 0 1 0 0.100 0Z" />
      <path fill={red} d="M48 6a7 7 0 1 0 0.100 0ZM44 80L48 75L52 80L48 85Z" /><path fill={cream} d="M27 77H35V83H27ZM61 77H69V83H61Z" />
    </>
  ) },
];

const byId = new Map(OBJECTS.map((o) => [o.id, o]));
export const objectOf = (id: string | null): CutOut | null => (id && byId.get(id)) || null;

/** One cut-out on its own. The same drawing at 40 pixels and at 240. */
export function PaperObject({ id, className }: { id: string; className?: string }) {
  return <svg className={className} viewBox="0 0 96 96" aria-hidden="true">{objectOf(id)?.art}</svg>;
}
