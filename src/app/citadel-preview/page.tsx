import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { listSamples } from "../read/samples";
import { Preview } from "./Preview";

export const metadata: Metadata = { title: "Citadel preview", robots: { index: false } };

/** A page only for looking at the drawing, with made-up memories in the real books. It does not exist in production. */
export default async function CitadelPreview() {
  if (process.env.NODE_ENV === "production") notFound();
  const books = (await listSamples()).filter((book) => book.topics?.length).map(({ id, title, author, topics, nodes, edges }) => ({
    id, title, author: author ?? "", edges: edges.map(({ from, to }) => ({ from, to })),
    topics: (topics ?? []).map((t) => ({ id: t.id, title: t.title, nodeIds: t.nodeIds })),
    nodes: nodes.map((n) => ({ id: n.id, title: n.title, line: n.verbatimPassage, page: n.pageNumber })),
  }));
  return <Suspense><Preview books={books} /></Suspense>;
}
