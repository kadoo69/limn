import { planOf } from "@/lib/citadel/plan";
import { togetherOf, type Together } from "@/lib/client/together";
import type { BookGraph } from "@/lib/types";

/** Where the page gets the other readers from. */
export const storeOf = (book: BookGraph): Together => togetherOf(planOf(book));
