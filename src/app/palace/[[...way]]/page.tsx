import type { Metadata } from "next";
import { Suspense } from "react";
import { listSamples, sampleFurnishing } from "@/app/read/samples";
import { PalacePages } from "@/components/palace/PalacePages";
import s from "@/components/palace/palace.module.css";
import { palaceBook } from "@/lib/citadel/book";

export const metadata: Metadata = { title: "Your palace", description: "Every book you read stands here, and every lit window is an idea you remember or a scene you have read." };

/** The city, one book in it, a shared link and the example are one page, so that going from one to the other is a movement and never a cut. */
export function generateStaticParams() {
  return [{ way: [] }, { way: ["example"] }];
}

export default async function PalacePage() {
  const shelf = await Promise.all((await listSamples()).map(async (book) => {
    const { joins, objects } = await sampleFurnishing(book.id);
    return palaceBook(book, joins.length > 0 ? joins : undefined, objects);
  }));
  return <main className={s.page} data-lamplit><Suspense><PalacePages shelf={shelf} /></Suspense></main>;
}
