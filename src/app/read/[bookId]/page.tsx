import type { Metadata } from "next";
import { Suspense } from "react";
import { OwnChapter } from "@/components/OwnChapter";
import { ReaderScreen } from "@/components/ReaderScreen";
import { listSamples, sampleExamples, sampleWords } from "../samples";

export async function generateStaticParams() {
  const samples = await listSamples();
  // Next needs at least one address at build time, even before any sample exists.
  return samples.length > 0 ? samples.map((b) => ({ bookId: b.id })) : [{ bookId: "own" }];
}

export async function generateMetadata({ params }: PageProps<"/read/[bookId]">): Promise<Metadata> {
  const { bookId } = await params;
  const book = (await listSamples()).find((b) => b.id === bookId);
  return { title: book ? book.title : "Your chapter" };
}

export default function ReadPage({ params }: PageProps<"/read/[bookId]">) {
  return (
    <Suspense fallback={<p className="center-note">Opening the chapter</p>}>
      <Chapter params={params} />
    </Suspense>
  );
}

async function Chapter({ params }: Pick<PageProps<"/read/[bookId]">, "params">) {
  const { bookId } = await params;
  const book = (await listSamples()).find((b) => b.id === bookId);
  if (!book) return <OwnChapter key={bookId} bookId={bookId} />;
  const [examples, hard] = await Promise.all([sampleExamples(book.id), sampleWords(book.id)]);
  return <ReaderScreen key={book.id} book={book} examples={examples} hard={hard} />;
}
