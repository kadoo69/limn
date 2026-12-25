import Link from "next/link";
import s from "./SiteNav.module.css";

export type Here = "books" | "stories" | "together" | "palace" | "add";

const PLACES: { id: Here; href: string; name: string }[] = [
  { id: "books", href: "/#shelf", name: "Books" },
  { id: "stories", href: "/#stories", name: "Stories" },
  { id: "together", href: "/together", name: "Read together" },
  { id: "palace", href: "/palace", name: "Your palace" },
  { id: "add", href: "/#add", name: "Add a book" },
];

/** The same five places, in the same order and with the same names, on every page outside a book. */
export function SiteNav({ here = null }: { here?: Here | null }) {
  return (
    <nav className={s.nav} aria-label="Limn">
      {PLACES.map(({ id, href, name }) => <Link key={id} className="link" href={href} aria-current={id === here ? "page" : undefined}>{name}</Link>)}
    </nav>
  );
}
