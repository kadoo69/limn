import Link from "next/link";
import { PLACES } from "@/components/places";
import { BRAND } from "@/lib/brand";
import s from "./Close.module.css";

const SARVAM = [
  ["Prism", "finds the line"], ["Saaras", "hears you"], ["Bulbul", "reads aloud"], ["Sarvam’s latest TTS model", "acts the stories"],
  ["Sarvam 105B", "writes the questions"], ["Mayura", "translates"], ["Document AI", "reads your pages"],
];

/** The ground under the city by night: what the name means, every way in, what it is built on, and what happens to a reader's words. The carpet lies down the middle of it. */
export function Footer() {
  const { word, said, kind, meaning } = BRAND.entry;
  return (
    <footer className={s.footer}>
      <p className={s.entry}><strong>{word}</strong> <span>/{said}/</span> <em>{kind}</em> <span className={s.meaning}>{meaning}</span></p>
      <nav aria-label="All of Limn"><ul>{PLACES.map(({ id, href, name }) => <li key={id}><Link href={href} prefetch={false}>{name}</Link></li>)}</ul></nav>
      <div className={s.built}>
        <h2>Built on Sarvam</h2>
        <dl>{SARVAM.map(([name, does]) => <div key={name}><dt>{name}</dt> <dd>{does}</dd></div>)}</dl>
      </div>
      <div className={s.small}>
        <details><summary>What happens to your words</summary><p>There is no account. Your chapters, and what you said about them, stay in this browser. What you share when you read together goes to our server, so that your friends can see it. Your voice and pages go to Sarvam only to be processed, and Document AI holds an uploaded file for 45 days.</p></details>
        <p>Every book on the shelf is in the public domain in India, and each one says where its text comes from. Made for the Sarvam AI Year-End Hackathon.</p>
      </div>
    </footer>
  );
}
