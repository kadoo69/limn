import Link from "next/link";
import { BRAND } from "@/lib/brand";

/** The name, with the pen's light as the dot of its i. */
export function Wordmark() {
  const at = BRAND.name.indexOf("i");
  return (
    <Link className="wordmark" href="/" aria-label={`${BRAND.name}, home`}>
      <span aria-hidden="true">
        {BRAND.name.slice(0, at)}<span className="wordmark-i">ı<i /></span>{BRAND.name.slice(at + 1)}
      </span>
    </Link>
  );
}
