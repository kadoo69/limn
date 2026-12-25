import type { Metadata } from "next";
import { AddChapter } from "@/components/AddChapter";
import { End } from "@/components/home/End";
import { Footer } from "@/components/home/Close";
import { Hero } from "@/components/home/Hero";
import s from "@/components/home/Home.module.css";
import { Ribbon } from "@/components/home/Ribbon";
import { Stories } from "@/components/home/Stories";
import { Together } from "@/components/home/Together";
import { Shelf } from "@/components/Shelf";
import { SiteNav } from "@/components/SiteNav";
import { Wordmark } from "@/components/Wordmark";
import { BRAND } from "@/lib/brand";
import { listSamples } from "./read/samples";

const about = "Open a real book here, and it talks with you as you read. Say what you believe, and an author answers in their own words.";
export const metadata: Metadata = { title: { absolute: `${BRAND.name}: the first book that reads you` }, description: about };

/** The page two friends read below is from this one. */
const SHARED = "seneca-shortness-of-life";

export default async function Home() {
  const samples = await listSamples();
  const shared = samples.find((b) => b.id === SHARED);
  return (
    <div className={`home ${s.home}`}>
      <header className="bar"><Wordmark /><SiteNav /></header>
      <main>
        <Hero><h1>The first book that <em>reads you.</em></h1></Hero>
        <div className={s.case}>
          <div className={s.lip} aria-hidden="true" />
          <div className={s.back}>
            <section id="shelf" className={`${s.niche} ${s.shelf}`} aria-labelledby="shelf-title">
              <h2 id="shelf-title">Take a book.</h2>
              <Shelf books={samples} />
            </section>
          </div>
          <div className={s.rail} aria-hidden="true"><p>Press a book to open it.</p></div>
        </div>
        {shared && <Together book={shared} />}
        <div className={s.case}>
          <div className={s.lip} aria-hidden="true" />
          <div className={s.back}><Stories niche={s.niche} /></div>
          <div className={s.lip} aria-hidden="true" />
          <div className={s.back}><section id="add" className={`${s.niche} ${s.own}`} aria-label="Add your own book"><AddChapter /></section></div>
          <div className={s.plinth} aria-hidden="true" />
        </div>
        <End />
        <Ribbon />
      </main>
      <Footer />
    </div>
  );
}