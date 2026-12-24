import { BRAND } from "@/lib/brand";
import s from "./Close.module.css";

export function Footer() {
  const { word, said, kind, meaning } = BRAND.entry;
  return (
    <footer className={s.footer}>
      <p className={s.entry}><strong>{word}</strong> <span>/{said}/</span> <em>{kind}</em> {meaning}</p>
      <div>
        <p>
          Built on Sarvam. Prism finds the line that answers you and marks what you know. Saaras hears you, and Bulbul gives the characters their voices.
          Sarvam 105B writes the questions, Mayura translates, and Document AI reads the pages you add.
        </p>
        <p>There is no account. Your chapters, and what you said about them, stay in this browser. Your voice and pages go to Sarvam only to be processed, and Document AI holds an uploaded file for 8 days.</p>
        <p>Every book on the shelf is in the public domain in India, and each one says where its text comes from. Set in Newsreader and Instrument Sans. Made for the Sarvam AI Year-End Hackathon.</p>
      </div>
    </footer>
  );
}
