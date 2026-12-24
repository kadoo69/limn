import { createContext } from "react";
import type { InsideSpec, Near } from "@/lib/client/city/inside";

/** The city a book stands in, for the page of that book. Null: the book is on a page of its own. "flat": there is no depth here, so it is drawn. */
export const World = createContext<{ enter(spec: InsideSpec): Promise<Near> } | "coming" | "flat" | null>(null);
