import type { StageDef } from "./stageTypes";
import { ALICE_TEA } from "./art/aliceTea";
import { IDGAH } from "./art/idgah";

/** Every pop-up a scene can ask for by name. */
export const STAGES: Record<string, StageDef> = { idgah: IDGAH, "alice-tea": ALICE_TEA };
