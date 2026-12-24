import type { StaticImageData } from "next/image";
import teaParty0 from "./art/sheets/teaParty0.webp";
import teaParty1 from "./art/sheets/teaParty1.webp";
import teaParty2 from "./art/sheets/teaParty2.webp";
import teaParty3 from "./art/sheets/teaParty3.webp";
import cabuliwallah0 from "./art/sheets/cabuliwallah0.webp";
import cabuliwallah1 from "./art/sheets/cabuliwallah1.webp";
import cabuliwallah2 from "./art/sheets/cabuliwallah2.webp";
import cabuliwallah3 from "./art/sheets/cabuliwallah3.webp";
import cabuliwallah4 from "./art/sheets/cabuliwallah4.webp";
import idgah0 from "./art/sheets/idgah0.webp";
import idgah1 from "./art/sheets/idgah1.webp";
import idgah2 from "./art/sheets/idgah2.webp";
import idgah3 from "./art/sheets/idgah3.webp";
import idgah4 from "./art/sheets/idgah4.webp";

/** One sheet of a pop-up. Its foot is glued at back, measured in from the front edge of the spread. Drawn in scripts/story-sheets.tsx. */
export interface Sheet { back: number; art: StaticImageData }

export const SHEETS: Record<"teaParty" | "cabuliwallah" | "idgah", Sheet[]> = {
  teaParty: [{ back: 0.86, art: teaParty0 }, { back: 0.6, art: teaParty1 }, { back: 0.36, art: teaParty2 }, { back: 0.06, art: teaParty3 }],
  cabuliwallah: [{ back: 0.86, art: cabuliwallah0 }, { back: 0.62, art: cabuliwallah1 }, { back: 0.4, art: cabuliwallah2 }, { back: 0.28, art: cabuliwallah3 }, { back: 0.05, art: cabuliwallah4 }],
  idgah: [{ back: 0.92, art: idgah0 }, { back: 0.74, art: idgah1 }, { back: 0.52, art: idgah2 }, { back: 0.36, art: idgah3 }, { back: 0.12, art: idgah4 }],
};
