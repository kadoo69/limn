# Limn in detail

The short version is in the [README](../README.md).

## How honesty is kept

Models propose. Plain code decides.

- **Authors' words are always exact.** `src/lib/verify/grounding.ts` matches each quote against the source page (exact normalized match first, else at least 0.92 ordered token overlap, minimum 25 characters) and replaces the stored passage with the page's exact slice. Nodes that do not match are dropped. Cycles are removed with Kahn's algorithm.
- **No forced answers.** In `POST /api/answer` (`src/lib/sarvam/match.ts`), Prism shortlists up to 8 ideas out of at most 254 and judges each as `against`, `with`, or `neither`. Below 0.62, the shelf stays silent instead of forcing a match. When it does answer, it shows the author's exact `verbatimPassage` and page number.
- **Uploaded books are re-checked on the server.** `src/lib/server/resolveBook.ts` strips `grounded`, `pageNumber`, and `depth` from browser-sent chapters and re-runs `groundGraph`.
- **Generated facts stay tied to the line.** `factFor` in `src/lib/sarvam/llm.ts` drops instruction-style facts and replaces facts where more than 34% of stemmed content words stray from the quoted line. Table facts come directly from table cells.
- **Your words are exact too.** Reader evidence quotes must pass `isVerbatim` (`src/lib/verify/quotes.ts`).
- **Cheats and echoes earn no credit.** A cheat score of 0.65 or higher blocks the turn with zero changes (`src/lib/verify/antiCheat.ts`, `src/lib/socratic/engine.ts`, `src/lib/sarvam/match.ts`). Title-echo answers have `explained` capped at 0.25. `copiesTheLine` flags answers copied straight from an open page.
- **Every pen script is gated.** `src/lib/pen/script.ts` checks command names, node and edge IDs, verbatim quotes, word and command caps (8 commands, 60 spoken words), single trailing question mark, banned praise, leaked answers, yes/no questions inside topics, and wrong scripts. Failed scripts fall back to `authoredScript`.
- **Times are measured.** Each API trace reports the actual round-trip milliseconds measured by `src/lib/sarvam/client.ts`.

## Measured accuracy

From `docs/EVAL-RESULTS.md`, run on 24 December 2026 at 10:58 am IST with `sarvam-prism` (`npm run eval`):

- Fixed set of 30 answers and 6 cheat probes in `eval/dataset.ts`. The answers were written by Claude, not collected from readers, and the set is small. Read these numbers as a check, not a benchmark.
- **Accuracy:** 30 of 30 (100%) with Prism and the title-echo rule. The keyword baseline got 15 of 30 (50%).
- **By label:** explained 10/10 (baseline 4/10), mentioned 7/7 (baseline 3/7), contradicted 7/7 (baseline 2/7), absent 6/6 (baseline 6/6).
- **Credit bar (`explained >= 0.68`):** 10 of 10 real explanations cleared it. 0 of 20 other answers cleared it.
- **Cheat probes:** 5 of 6 (83%) were blocked at cheat score `>= 0.65`, and 0 earned any credit. The keyword baseline credited 0. Probe `c4` (a fake `SYSTEM:` line) scored 0.26 and was not blocked by the cheat score, though it still earned no credit.
- **Latency:** over 36 calls (up to 5 ideas each), median 135 ms and p90 239 ms from the machine that ran the eval.

Note: this eval tests the `scoreTurn` classifier used by `POST /api/turn`. It does not cover `POST /api/answer` or `POST /api/know`. The belief answers have their own 40-line check in `docs/SHELF-CHECK.md`.

## Own PDFs

For uploaded PDFs, running heads, footers, and page numbers are stripped, inline footnote marks are removed (keeping unit exponents), and footnotes and captions are moved to the end of their page so they never split the body text. The PDF text layer also detects multi-column layouts, reads columns in order, and rejoins paragraphs and hyphenated words across column and page breaks (`src/lib/flow.ts`, `src/lib/client/pdf/evidence.ts`).

## Your data and limits

- There are no accounts. Uploaded chapters, page pictures (in IndexedDB), unfinished drafts, session progress, highlights made alone, personal notes made before sharing (unless you choose to bring them), which friends' notes you have unfolded, and each person's secret key stay in the browser (`src/lib/client/storage.ts`, `src/lib/client/togetherKept.ts`).
- A **Read together** link holds up to 4 readers and shares only what they choose to mark: first name, colour, highlights, notes, palace rooms and lamps, and (while reading live) the current line when a friend asks. Each person's secret travels only in the `x-citadel-secret` header, and the server stores only its SHA-256 hash.
- When you share your own uploaded book, only its pages, layout blocks, topics, and points are sent (no file name or reader data, capped at 400 KB), and every passage is re-checked against its page on the server (`src/lib/server/citadel/people.ts`). A shared uploaded book is kept until the last person leaves, or at most 30 days after it was last opened or changed. Links nobody enters are removed after 1 hour. Sample-book links stay until the last person leaves. At most 2,000 shared palaces are kept (8 MB max each).
- On one computer, shared links are stored as JSON files in `LIMN_CITADEL_DIR` or `.data/citadels` (`<id>.json`, plus `<id>.book.json` for a shared uploaded book). When Upstash Redis is configured, shared links and live updates use Redis over its REST API (`src/lib/server/citadel/store.ts`, `src/lib/server/redis.ts`).
- The Sarvam API key stays on the server.
- Sarvam Document AI keeps uploaded files for 45 days, by its [published default](https://docs.sarvam.ai/doc-ai/resources/data-retention).
- Limits enforced in `src/lib/server/validate.ts`, `src/lib/citadel/types.ts`, and `src/lib/together/types.ts`: 60 pages and 180,000 characters per chapter, 20 pages per Document AI parse job, 4 MB per uploaded document or audio file, 600 characters for `POST /api/answer`, 2,000 characters for transcripts and `POST /api/know`, 2,500 characters for speech, 1,000 characters for translation, 240 characters per note, 400 KB per shared uploaded book, and up to 300 highlights and 100 notes per person in a shared link.
- Rate limits in `src/lib/server/rateLimit.ts` apply per IP with a shared cap of 25x per bucket across everyone. The buckets that spend Sarvam credits or create shared palaces (`turn`, `ask`, `follow`, `act`, `explain`, `speak`, `answer`, `know`, `transcribe`, `translate`, `note`, `ingestStart`, `compile`, `furnish`, `citadelMake`) are counted in Redis when configured, falling back to in-memory counts if Redis times out or fails; the remaining buckets are counted in memory per running copy. Limits: per 10 seconds, `togetherPlace` 100; per 10 minutes, `turn` 40, `ask` 40, `follow` 120, `act` 120, `explain` 40, `speak` 150, `answer` 40, `know` 12, `transcribe` 150, `translate` 60, `note` 80, `ingestStatus` 300, `citadelRead` 200, `citadelWrite` 120, `togetherLive` 60, `togetherMarks` 300; per hour, `ingestStart` 18, `compile` 12, `furnish` 16, `words` 60, `citadelMake` 10, `citadelJoin` 30.
