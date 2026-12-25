import type { Together } from "@/lib/client/together";
import type { BookGraph } from "@/lib/types";
import { solo } from "./solo";

/** Where the page gets the other readers from. */
export const storeOf = (book: BookGraph): Together => solo(book);
