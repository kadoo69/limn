export type Here = "books" | "stories" | "together" | "palace" | "add";

/** The ways into Limn, in one order and with one name each, wherever they are listed. */
export const PLACES: { id: Here; href: string; name: string }[] = [
  { id: "books", href: "/#shelf", name: "Books" },
  { id: "stories", href: "/#stories", name: "Stories" },
  { id: "together", href: "/together", name: "Read together" },
  { id: "palace", href: "/palace", name: "Your palace" },
  { id: "add", href: "/#add", name: "Add a book" },
];
