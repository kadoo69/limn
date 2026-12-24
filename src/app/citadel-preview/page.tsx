import type { Metadata } from "next";
import { Suspense } from "react";
import { listSamples, sampleFurnishing } from "../read/samples";
import { Preview } from "./Preview";

export const metadata: Metadata = { title: "Citadel preview", robots: { index: false } };

/** A page only for looking at the drawing, with made-up memories in the real books. Nothing links to it, and it goes once the real pages are in. */
export default async function CitadelPreview() {
  const books = await Promise.all((await listSamples()).filter((book) => book.topics?.length).map(async ({ id, title, author, topics, nodes }) => ({
    id, title, author: author ?? "", edges: (await sampleFurnishing(id)).joins.map(({ from, to }) => ({ from, to })),
    topics: (topics ?? []).map((t) => ({ id: t.id, title: t.title, nodeIds: t.nodeIds })),
    nodes: nodes.map((n) => ({ id: n.id, title: n.title, line: n.verbatimPassage, page: n.pageNumber })),
  })));
  return <Suspense><Preview books={books} /></Suspense>;
}
