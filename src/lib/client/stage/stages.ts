import type { StageDef } from "./stageTypes";
import { IDGAH } from "./art/idgah";

/** Every pop-up a scene can ask for by name. */
export const STAGES: Record<string, StageDef> = { idgah: IDGAH };
