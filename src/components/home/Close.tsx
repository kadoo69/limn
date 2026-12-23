import { BRAND } from "@/lib/brand";
import s from "./Close.module.css";

/** Six products, each named by the one job it does here. */
export function Sarvam() {
  return (
    <section className={s.sarvam} aria-labelledby="sarvam-title">
      <h2 id="sarvam-title">Built on Sarvam</h2>
      <p>
        <b>Document AI</b> reads your pages. <b>Sarvam 105B</b> finds the ideas in them and writes the questions. <b>Saaras</b> hears your answer, Hinglish too.{" "}
        <b>Prism</b> judges which ideas you mean while you are still speaking. <b>Bulbul</b> asks out loud, and <b>Mayura</b> puts any line into your language.
      </p>
      <p>Every answer can show which of these it used and how long each one took.</p>
    </section>
  );
}

export function Footer() {
  const { word, said, kind, meaning } = BRAND.entry;
  return (
    <footer className={s.footer}>
      <p className={s.entry}><strong>{word}</strong> <span>/{said}/</span> <em>{kind}</em> {meaning}</p>
      <div>
        <p>There is no account. Your chapters and progress stay in this browser. Your voice and pages go to Sarvam only to be processed, and Sarvam Document AI holds an uploaded file for 8 days.</p>
        <p>
          The text of <a href="https://www.gutenberg.org/ebooks/57628" target="_blank" rel="noreferrer">William James</a> and{" "}
          <a href="https://www.gutenberg.org/ebooks/3300" target="_blank" rel="noreferrer">Adam Smith</a> is from Project Gutenberg, and Premchand is from Hindi Wikisource. Set in Newsreader and Instrument Sans.
          Made for the Sarvam AI Year-End Hackathon.
        </p>
      </div>
    </footer>
  );
}
