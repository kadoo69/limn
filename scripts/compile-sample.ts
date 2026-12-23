import fs from "node:fs";
import path from "node:path";
import { hasApiKey } from "@/lib/sarvam/client";
import { compileGraph } from "@/lib/sarvam/llm";
import { LangSchema, MAX_CHAPTER_CHARS, MAX_PAGES } from "@/lib/server/validate";
import type { BookPage, Lang } from "@/lib/types";

const APPROX_PAGE_CHARS = 3_000;

function readFlag(args: string[], prefix: string): string | undefined {
  const hit = args.find((arg) => arg.startsWith(`${prefix}=`));
  return hit ? hit.slice(prefix.length + 1) : undefined;
}

function splitIntoPages(raw: string): BookPage[] {
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) return [];
  if (text.length > MAX_CHAPTER_CHARS) {
    throw new Error(`Input text is ${text.length} chars; maximum is ${MAX_CHAPTER_CHARS}.`);
  }

  const explicitSplit = text.includes("\f")
    ? text.split("\f")
    : text.includes("\n---page---\n")
      ? text.split("\n---page---\n")
      : null;

  if (explicitSplit) {
    const pages = explicitSplit
      .map((chunk) => chunk.trim())
      .filter((chunk) => chunk.length > 0)
      .map((chunk, index) => ({ page: index + 1, text: chunk }));
    if (pages.length > MAX_PAGES) {
      throw new Error(`Input has ${pages.length} pages; maximum is ${MAX_PAGES}.`);
    }
    return pages;
  }

  const paragraphs = text.split(/\n{2,}/);
  const pages: BookPage[] = [];
  let current = "";
  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    const candidate = current ? `${current}\n\n${trimmed}` : trimmed;
    if (current && candidate.length > APPROX_PAGE_CHARS && pages.length < MAX_PAGES - 1) {
      pages.push({ page: pages.length + 1, text: current });
      current = trimmed;
    } else {
      current = candidate;
    }
  }
  if (current) {
    pages.push({ page: pages.length + 1, text: current });
  }
  return pages;
}

async function main() {
  const args = process.argv.slice(2);
  const positional = args.filter((arg) => !arg.startsWith("--"));
  const inputArg = positional[0];
  const outputArg = positional[1];

  if (!inputArg || !outputArg) {
    console.error(
      "Usage: npm run compile-sample -- <input.txt> <output.json> [--id=slug] [--title=Title] [--author=Name] [--year=1890] [--lang=en-IN] [--source-note=Note]",
    );
    process.exit(1);
  }
  if (!hasApiKey()) {
    console.error("SARVAM_API_KEY is not set. Add it to .env.local before compiling a sample.");
    process.exit(1);
  }

  const inputPath = path.resolve(process.cwd(), inputArg);
  const outputPath = path.resolve(process.cwd(), outputArg);
  const rawText = fs.readFileSync(inputPath, "utf8");
  const pages = splitIntoPages(rawText);
  if (pages.length === 0) {
    throw new Error("Input file contains no readable text.");
  }

  const rawLang = readFlag(args, "--lang") ?? "en-IN";
  const langParsed = LangSchema.safeParse(rawLang);
  if (!langParsed.success) {
    throw new Error(`Unsupported language code: ${rawLang}`);
  }
  const language: Lang = langParsed.data;
  const fallbackTitle = path.basename(inputPath, path.extname(inputPath)).replace(/[-_]+/g, " ");
  const title = readFlag(args, "--title") ?? fallbackTitle;
  const id = readFlag(args, "--id");
  const author = readFlag(args, "--author");
  const year = readFlag(args, "--year");
  const sourceNote = readFlag(args, "--source-note");

  const { book, trace } = await compileGraph({
    id,
    title,
    pages,
    language,
    sourceType: "sample",
    author,
    year,
    sourceNote,
  });

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(book, null, 2)}\n`, "utf8");

  console.log(
    `Compiled ${book.id}: ${book.topics?.length ?? 0} topics, ${book.nodes.length} nodes, ${book.edges.length} edges, ${book.droppedUngroundedCount} dropped ungrounded.`,
  );
  for (const t of trace) {
    console.log(`  ${t.product} (${t.model}): ${t.ms}ms, inputTokens=${t.inputTokens ?? "n/a"}`);
  }
  console.log(`Wrote ${outputPath}`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
