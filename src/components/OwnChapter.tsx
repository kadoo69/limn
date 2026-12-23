"use client";

import Link from "next/link";
import { use, useState } from "react";
import { browser } from "react-dom";
import { readBook } from "@/lib/client/storage";
import { ReaderScreen } from "./ReaderScreen";

/** Added chapters live only in this browser, so the server cannot render them. */
export function OwnChapter({ bookId }: { bookId: string }) {
  use(browser("Added chapters are kept in localStorage."));
  const [book] = useState(() => readBook(bookId));
  if (book) return <ReaderScreen book={book} />;
  return (
    <main className="center-note">
      <h1>This chapter is not on this device</h1>
      <p>Added chapters stay in the browser where they were added.</p>
      <Link className="link onward" href="/">Choose a chapter</Link>
    </main>
  );
}
