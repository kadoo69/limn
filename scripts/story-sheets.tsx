import type { ReactNode } from "react";

// The drawings of the stories on Home, sheet by sheet. The page shows pictures made from them, with their shadows in them:
// src/components/home/art/sheets. After a change here the pictures have to be made again.

/** One sheet of a pop-up. Its foot is glued at `back`, measured in from the front edge of the spread. */
export interface Sheet { back: number; art: ReactNode }

const cream = "#fdf6ea";
const sand = "#ecd9bf";
const straw = "#dfbf9c";
const clay = "#d39d7a";
const rust = "#b5603c";
const umber = "#7a3f28";
const dark = "#2e1a14";
const red = "#cf4419";

/** The face everybody named in these stories has: two dots and a small smile, like the writers at the desk. */
const face = (x: number, y: number, apart: number, size = 2.7) => (
  <g>
    <path fill={dark} d={[x - apart / 2, x + apart / 2].map((eye) => `M${eye - size} ${y}a${size} ${size} 0 1 0 ${size * 2} 0a${size} ${size} 0 1 0 ${-size * 2} 0Z`).join("")} />
    <path fill="none" stroke={umber} strokeWidth={size * 0.74} strokeLinecap="round" d={`M${x - size * 1.8} ${y + size * 4.6}q${size * 1.8} ${size * 1.2} ${size * 3.6} 0`} />
  </g>
);

const tuft = (x: number, h: number) => `M${x} 300C${x - 3} ${300 - h * 0.6} ${x - 9} ${300 - h} ${x - 13} ${300 - h * 1.1}C${x - 4} ${300 - h * 0.8} ${x} ${300 - h * 0.6} ${x + 2} ${300 - h * 0.4}C${x + 3} ${300 - h * 0.9} ${x + 7} ${300 - h * 1.3} ${x + 13} ${300 - h * 1.4}C${x + 8} ${300 - h} ${x + 9} ${300 - h * 0.5} ${x + 10} 300Z`;

/** Alice: the table under the tree in front of the March Hare's house, whose chimneys were shaped like ears. */
const teaParty: Sheet[] = [
  { back: 0.86, art: (
    <g>
      <path fill={straw} d="M262 300V196C226 200 200 176 206 146C184 128 194 92 222 90C222 54 266 34 294 54C318 30 362 44 364 80C396 88 402 130 378 148C384 180 350 202 314 194C306 196 298 197 292 197V300Z" />
      <path fill={clay} d="M270 300V188C262 174 248 168 236 166C254 164 266 168 275 176V130H284V160C292 148 304 142 318 142C304 150 294 162 292 180V300Z" />
      <path fill={sand} d="M40 300V178H188V300Z" />
      <path fill={cream} d="M58 60C46 92 52 126 64 146L84 146C88 120 82 80 66 58C64 55 60 56 58 60ZM150 58C134 80 128 120 132 146L152 146C164 126 170 92 158 60C156 56 152 55 150 58Z" />
      <path fill={clay} d="M62 78C56 100 60 122 68 138C76 122 74 96 64 78ZM153 78C142 96 140 122 148 138C156 122 160 100 154 78Z" />
      <path fill={rust} d="M22 190C40 150 68 134 114 132C160 134 188 150 206 190C198 200 190 188 180 198C170 188 160 200 148 190C138 200 126 188 114 198C102 188 90 200 80 190C68 200 58 188 48 198C38 188 30 200 22 190Z" />
      <path fill={umber} d="M98 300V240C98 218 130 218 130 240V300ZM56 218h22v26H56ZM150 218h22v26h-22Z" />
    </g>
  ) },
  { back: 0.6, art: (
    <g>
      {/* The March Hare, the Hatter, and Alice in the large arm-chair at the end. */}
      <path fill={clay} d="M84 300V214C84 194 98 184 112 182C96 176 92 158 102 146C92 126 90 100 98 84C108 98 114 120 114 138H120C122 118 130 100 142 88C146 106 140 128 132 146C142 158 138 176 124 182C140 186 150 196 150 214V300Z" />
      {face(117, 162, 22, 2.8)}
      <g transform="translate(6 -26)">
        <path fill={umber} d="M164 330V222C166 200 182 192 194 190V178H222V190C236 192 250 200 252 222V330Z" />
      <path fill={straw} d="M184 146H232V166C232 194 184 194 184 166Z" />
      <path fill={dark} d="M160 148C166 138 180 140 184 138L176 72C192 64 226 64 242 72L232 138C238 140 250 138 256 148C236 158 180 158 160 148Z" />
      <path fill={red} d="M180.500 118C196 124 220 124 235.500 118L233.500 134C220 139 196 139 182.500 134Z" />
        <path fill={cream} d="M214 94L238 88L242 112L218 118Z" />
        {face(208, 157, 20, 2.8)}
      </g>
      <path fill={rust} d="M284 300V170C284 134 306 118 330 118C354 118 376 134 376 170V300Z" />
      <path fill={sand} d="M304 216C294 166 306 134 330 134C354 134 366 166 356 216C346 226 314 226 304 216Z" />
      <path fill={clay} d="M314 170C314 150 346 150 346 170C346 184 342 194 336 198V212H324V198C318 194 314 184 314 170Z" />
      <path fill={sand} d="M312 172C314 150 330 146 332 152C338 148 348 156 348 172C342 164 334 160 330 158C326 162 318 164 312 172Z" />
      <path fill={dark} d="M307 156C314 138 346 138 353 156C342 146 318 146 307 156Z" />
      {face(330, 175, 14, 2.4)}
      <path fill={cream} d="M302 300C300 246 308 218 322 208C326 216 334 216 338 208C352 218 360 246 358 300Z" />
    </g>
  ) },
  { back: 0.36, art: (
    <g>
      <path fill={cream} d="M24 222H376L384 272C372 284 364 268 352 278C340 288 332 270 320 280C308 290 300 270 288 280C276 290 268 270 256 280C244 290 236 270 224 280C212 290 204 270 192 280C180 290 172 270 160 280C148 290 140 270 128 280C116 290 108 270 96 280C84 290 76 270 64 280C52 290 44 268 32 278L16 272Z" />
      <path fill={sand} d="M24 222H376L377 230H23Z" />
      <path fill={umber} d="M40 276h10v24H40ZM350 276h10v24h-10Z" />
      <path fill={red} transform="translate(43 45) scale(0.8)" d="M168 222C150 210 150 182 172 174H214C224 176 230 182 233 190C242 186 246 176 256 170C258 188 248 206 234 210C230 216 226 220 220 222ZM176 170C182 160 204 160 210 170ZM190 158a5 5 0 1 1 6 0ZM160 186C142 180 138 208 160 210L158 204C148 202 150 190 160 192Z" />
      <path fill={clay} d="M66 206H98C98 218 92 222 82 222C72 222 66 218 66 206ZM98 208C108 206 108 218 96 217L97 214C102 214 102 211 98 211ZM282 206H314C314 218 308 222 298 222C288 222 282 218 282 206ZM282 208C272 206 272 218 284 217L283 214C278 214 278 211 282 211ZM110 214h30v8h-30ZM124 200h2v14h-2Z" />
      <path fill={umber} d="M108 200C112 188 138 188 142 200ZM326 222V206h26v16ZM324 202h30v4h-30Z" />
    </g>
  ) },
  { back: 0.06, art: (
    <g>
      <path fill={rust} d={[[34, 26], [58, 18], [350, 24], [372, 16], [322, 14], [96, 12]].map(([x, h]) => tuft(x, h)).join("")} />
      <path fill={cream} d="M44 300V282h10V300Z" /><path fill={red} d="M30 284C32 264 66 264 68 284Z" />
    </g>
  ) },
];

const arch = (x: number, y: number, w: number, h: number) => `M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z`;

/** Kabuliwala: a tall man with a bag on his back, and a small girl who has stopped being afraid of him. */
const cabuliwallah: Sheet[] = [
  { back: 0.86, art: (
    <g>
      <path fill={sand} d="M14 300V84H132V56H268V84H386V300Z" />
      <path fill={straw} d="M8 84H138V92H8ZM126 56H274V64H126ZM262 84H392V92H262ZM14 176H386V184H14Z" />
      <path fill={clay} d={[arch(34, 112, 28, 54), arch(84, 112, 28, 54), arch(152, 84, 28, 72), arch(220, 84, 28, 72), arch(288, 112, 28, 54), arch(338, 112, 28, 54)].join("")} />
      <path fill={rust} d={[arch(38, 210, 48, 90), arch(314, 210, 48, 90)].join("")} />
      <path stroke={cream} strokeWidth="2.500" d="M48 126V166M98 126V166M166 98V156M234 98V156M302 126V166M352 126V166" />
      <path stroke={cream} strokeWidth="1.500" d="M34 140H62M84 140H112M152 118H180M220 118H248M288 140H316M338 140H366" />
    </g>
  ) },
  { back: 0.62, art: (
    <g>
      <path fill={clay} d="M112 300V138C112 82 158 62 200 62C242 62 288 82 288 138V300H266V142C266 102 232 84 200 84C168 84 134 102 134 142V300Z" />
      <path fill={cream} d="M100 300V284H300V300Z" />
    </g>
  ) },
  { back: 0.4, art: (
    <g>
      <path fill={rust} d="M88 150C60 160 50 206 62 236C74 254 104 250 116 236L124 160Z" />
      <path fill={umber} d="M98 300C92 250 96 196 112 164C124 150 158 150 170 164C188 194 192 252 188 300H156L148 262L138 300Z" />
      <path fill={dark} d="M112 164C104 186 104 214 112 236C132 224 158 196 168 164C156 176 126 176 112 164ZM104 292h34v8h-42ZM150 292h34l8 8h-42Z" />
      <path fill={clay} d="M124 112H160V132C160 156 124 156 124 132Z" />
      <path fill={dark} d="M122 130C124 168 134 176 142 178C152 176 160 166 162 130C154 142 130 142 122 130Z" />
      <path fill={cream} d="M112 116C104 88 124 70 144 72C166 72 180 92 172 116C156 106 128 106 112 116ZM168 108C182 116 184 140 176 156C172 140 168 128 162 116Z" />
      {face(142, 120, 16, 2.6)}
      <path fill={straw} d="M114 100C130 90 156 88 173 98L174 106C156 96 130 98 112 108Z" />
      <path fill={umber} d="M164 176C184 188 200 202 216 210L210 222C190 216 170 206 156 194Z" />
      <path fill={clay} d="M214 208C222 206 230 212 226 220C220 226 212 224 210 220Z" />
    </g>
  ) },
  { back: 0.28, art: (
    <g>
      <path fill={dark} d="M250 196C244 168 288 164 290 194C292 206 288 212 284 216H256C252 210 250 204 250 196Z" />
      <path fill={clay} d="M254 196C254 184 262 182 272 184C280 184 286 188 286 198C286 212 278 220 270 220C260 220 254 212 254 196ZM262 292V268H268V292ZM276 292V268H282V292Z" />
      {face(270, 200, 14, 2.4)}
      <path fill={red} d="M262 218H280L298 272C282 280 260 280 244 272Z" />
      <path fill={clay} d="M262 222L236 214L234 220L258 236ZM280 222L300 240L296 246L278 236Z" />
      <path fill={dark} d="M258 292h12v8h-16ZM274 292h12l4 8h-16Z" />
      <path fill={red} d="M284 176C294 166 302 172 298 180C304 186 296 194 286 186Z" />
    </g>
  ) },
  { back: 0.05, art: (
    <g>
      <path fill={rust} d="M340 300L334 268H372L366 300Z" /><path fill={umber} d="M330 262H376V270H330Z" />
      <path fill={clay} d="M353 262C340 250 332 236 334 220C346 228 352 240 354 252C354 232 358 214 370 204C374 222 366 244 357 262Z" />
      <path fill={straw} d="M36 300L30 276H84L78 300Z" /><path fill={umber} d="M34 276a7 7 0 0 1 14 0ZM46 272a7 7 0 0 1 14 0ZM58 274a7 7 0 0 1 14 0ZM68 276a6 6 0 0 1 12 0Z" />
    </g>
  ) },
];

const person = (x: number, y: number) => `M${x - 17} 300V${y + 34}C${x - 17} ${y + 20} ${x - 9} ${y + 17} ${x - 5} ${y + 15}C${x - 12} ${y + 8} ${x - 10} ${y - 4} ${x - 9} ${y - 5}H${x + 9}C${x + 10} ${y - 4} ${x + 12} ${y + 8} ${x + 5} ${y + 15}C${x + 9} ${y + 17} ${x + 17} ${y + 20} ${x + 17} ${y + 34}V300Z`;
const cap = (x: number, y: number) => `M${x - 10} ${y - 3}C${x - 10} ${y - 14} ${x + 10} ${y - 14} ${x + 10} ${y - 3}Z`;

/** Idgah: Eid morning, and a boy who spent all his money on a pair of tongs for his grandmother. */
const idgah: Sheet[] = [
  { back: 0.92, art: <g><circle cx="290" cy="112" r="66" fill={red} /><circle cx="290" cy="112" r="82" fill="none" stroke={clay} strokeWidth="2" strokeDasharray="2 9" strokeLinecap="round" /></g> },
  { back: 0.74, art: (
    <g>
      <path fill={sand} d="M72 300V178H104V156C96 138 104 122 122 112C124 108 124 104 124 98H128C128 104 128 108 130 112C148 122 156 138 148 156V178H158V148C140 116 158 84 192 66C196 60 198 54 198 44H202C202 54 204 60 208 66C242 84 260 116 242 148V178H252V156C244 138 252 122 270 112C272 108 272 104 272 98H276C276 104 276 108 278 112C296 122 304 138 296 156V178H328V300Z" />
      <path fill={cream} d="M34 300V96L28 90H34V66C34 56 42 50 45 42C48 50 56 56 56 66V90H62L56 96V300ZM344 300V96L338 90H344V66C344 56 352 50 355 42C358 50 366 56 366 66V90H372L366 96V300Z" />
      <path fill={straw} d="M100 156H152V164H100ZM154 148H246V157H154ZM248 156H300V164H248ZM72 178H328V186H72ZM34 140H56V146H34ZM344 140H366V146H344Z" />
      <path fill={rust} d={[arch(176, 206, 48, 94), arch(92, 222, 30, 78), arch(132, 222, 30, 78), arch(238, 222, 30, 78), arch(278, 222, 30, 78)].join("")} />
      <path fill={dark} d="M200 24a9 9 0 1 0 7 14a7.500 7.500 0 0 1 -7 -14ZM45 24a7 7 0 1 0 5 11a6 6 0 0 1 -5 -11ZM355 24a7 7 0 1 0 5 11a6 6 0 0 1 -5 -11Z" />
    </g>
  ) },
  { back: 0.52, art: <g>{[30, 68, 106, 144, 182, 220, 258, 296, 334, 372].map((x, i) => <g key={x}><path fill={i % 3 === 1 ? rust : clay} d={person(x, 232 + (i % 2) * 5)} /><path fill={cream} d={cap(x, 232 + (i % 2) * 5)} /></g>)}</g> },
  { back: 0.36, art: <g>{[50, 90, 262, 304, 346].map((x, i) => <g key={x}><path fill={i % 2 ? umber : rust} d={person(x, 246 + (i % 2) * 6)} /><path fill={cream} d={cap(x, 246 + (i % 2) * 6)} /></g>)}</g> },
  { back: 0.12, art: (
    <g>
      <path fill={dark} d="M148 300V262H160V300ZM172 300V262H184V300Z" />
      <path fill={cream} d="M136 270C138 232 144 208 156 202H176C188 208 194 232 196 270C178 278 154 278 136 270Z" />
      <path fill={sand} d="M164 204H168V240H164Z" />
      <path fill={clay} d="M148 172H184V184C184 206 148 206 148 184Z" />
      <path fill={dark} d="M144 176C142 152 190 152 188 176C176 168 156 168 144 176Z" />
      {face(166, 184, 15, 2.5)}
      <path fill={red} d="M147 162C150 144 182 144 185 162C174 157 158 157 147 162Z" />
      <path fill={clay} d="M186 214L214 196L208 188L180 206ZM146 214C132 226 128 240 130 252L138 250C138 240 144 232 152 226Z" />
      {/* The tongs, over his shoulder like a gun, the way the story has them. */}
      <path fill="none" stroke={dark} strokeWidth="5" strokeLinecap="round" d="M204 206L262 118M212 210L276 130M204 206C202 212 206 214 212 210" />
      <circle cx="207" cy="211" r="7" fill="none" stroke={dark} strokeWidth="3.500" />
    </g>
  ) },
];

export const POPUPS = { teaParty, cabuliwallah, idgah };
