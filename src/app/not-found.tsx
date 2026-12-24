import type { Metadata } from "next";
import Link from "next/link";
import { Scene } from "@/components/Scene";
import { Wordmark } from "@/components/Wordmark";

export const metadata: Metadata = { title: "A missing page" };

export default function NotFound() {
  return (
    <div className="lost">
      <div className="dawn" aria-hidden="true" />
      <header className="bar"><Wordmark /></header>
      <main>
        <div className="lost-page">
          <Scene lost />
          <h1>This page is missing from the book.</h1>
          <p>The rest of the shelf is where you left it.</p>
          <Link className="press" href="/">Back to the shelf</Link>
        </div>
      </main>
    </div>
  );
}
