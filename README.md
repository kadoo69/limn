# Limn

**The first book that reads you.**

Every other app reads you a book. This one reads you back.

Limn is a new project made for the Sarvam Year-End Hackathon. The first commits are from 24 December 2026, the day before kickoff, and the build continues through the hackathon.

Limn is a reading app for real books in English and Indian languages, built on Sarvam AI for the Year-End Hackathon (track: Read More Books, 25 to 30 December 2026). The books are real, every quoted line is checked against the page it came from, and there is nothing to sign up for.

## Five moments

1. **A book answers you.** Say something you believe. Limn searches the shelf and answers with a real, exact line from a book and its page number (`POST /api/answer`). If nothing on the shelf speaks clearly to it, the shelf stays silent.
2. **The book knows when it is losing you.** Press "I'm losing interest" on any page. The book says what comes next in one or two plain sentences, then opens at the next key line and marks it. It never passes over a whole part, and one press takes you back. When you return another day, it tells you what you read last and opens at the sentence where you stopped. Each part ends with a real line from the next one.
3. **Step into a story.** Open a scene (`/play/idgah`, `/play/alice-tea-party`, `/play/cabuliwallah`) and act one part while the other characters answer. Their voices were made with Sarvam's latest TTS model and recorded beforehand, with feelings taken from how the author says each line was spoken. No word of the author is changed, and a test checks it.
4. **A chapter marks itself.** Say what you already know about a chapter (`POST /api/know`). The server returns `known`, `against`, or `new` for every idea, along with your own words verbatim. Known passages go quiet, new ones stand out, and clashes are underlined.
5. **What you remember becomes a city.** At `/palace`, each book you read stands up out of the page as a quarter of a paper city, and each window lights up when you keep an idea in your own words. The light fades when it is time to look again. Friends can read in the same palace, without scores or winners.

The shelf holds 18 public-domain books: 13 essays and chapters for ideas, plus 5 stories that are only read and never tested (*White Nights*, *Pride and Prejudice*, *Frankenstein*, *The Picture of Dorian Gray*, and chapter 1 of *The Great Gatsby*; `kind: "story"` in `data/samples`, `src/components/story`). Stories offer **Where we were** and **Who is who** (and **The story so far** while reading) using only parts and characters the reader has already reached, so nothing ahead is given away.

Reading together works across both shelf books and your own uploaded books. Notes left for a friend wait folded on the pages ahead and unfold when the reader reaches them, in the reader's chosen language; a friend's current place is shown only when asked for under **Together**. Pressing **Show me around** (`src/components/tour`) dims the page, lights one control at a time with a lamp, and shows one sentence explaining what it does.

Limn also supports **Read to me** (Bulbul reading aloud; `POST /api/speak` allows higher limits for line-by-line reading) and one optional question at the end: **"Still think so?"**

The older "close the book and be quizzed" flow is still in the codebase as an optional step (`POST /api/turn`, `POST /api/ask`, `POST /api/follow`, `POST /api/explain`).

## How each Sarvam product is used

| Sarvam product | Model | What it does in Limn | Where |
|---|---|---|---|
| Document AI | `sarvam-vision-v1` | Reads uploaded PDFs and images (PNG, JPEG, TIFF, up to 20 pages per job), keeping headings, lists, tables, and reading order. | `src/lib/sarvam/documentAi.ts` (`POST /api/ingest/start`, `GET /api/ingest/status`) |
| Sarvam 105B | `sarvam-105b`, `sarvam-105b-conversations` | Turns a chapter into topics, points, and questions with strict JSON schema. Writes short pen scripts and direct passage explanations. | `src/lib/sarvam/llm.ts` (`POST /api/compile`, `POST /api/ask`, `POST /api/explain`) |
| Saaras | `saaras:v4` | Hears your voice in 11 Indian languages plus Hinglish (`hi-IN` in `codemix` mode), with up to 50 keyterms and an auto-detect retry on empty output. | `src/lib/sarvam/saaras.ts` (`POST /api/transcribe`) |
| Sarvam Prism | `sarvam-prism` | Matches your belief to the shelf (`POST /api/answer`), marks a whole chapter against what you already know (`POST /api/know`), scores optional recall turns and tracks live speech (`POST /api/turn`, `POST /api/follow`), checks if a passage question asks for a quiz (`POST /api/explain`), and separates voice commands from answers (`POST /api/act`). | `src/lib/sarvam/match.ts`, `src/lib/sarvam/prism.ts`, `src/lib/sarvam/act.ts` |
| Bulbul | `bulbul:v4-flash` | Speaks questions and read-aloud lines as 22,050 Hz WAV audio. Scene lines fall back to it if a recording does not load. Uses 9 dedicated narrator personas across 11 languages (`ml-IN` and `od-IN` reuse `shubh_en_narration` with `language_code` picking the language) plus 32 allowed stage voices for scenes. | `src/lib/sarvam/bulbul.ts`, `src/lib/stageVoices.ts` (`POST /api/speak`) |
| Sarvam's latest TTS model | early access | Acted the characters of the three scenes, once. The app plays the recordings, so nobody waits for them. The recording script is left out of this repository because the model is not public yet. | `public/voices`, `data/voices` |
| Mayura | `mayura:v1` | Translates lines between any two of the 11 supported languages. Tries `formal` mode first and falls back once to `modern-colloquial` if Devanagari vowel signs look broken. | `src/lib/sarvam/translate.ts` (`POST /api/translate`) |

Shared client rules live in `src/lib/sarvam/client.ts`: model IDs, timeouts, error mapping, one controlled retry on HTTP 429 (except `seat_budget_exhausted_error`) and 503 with SDK silent retries off (`maxRetries: 0`), and measured round-trip times on every call.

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

## Run it

Working on it with others, or with a coding agent? Start with `docs/TEAM.md`.

You need Node 22 or later (`pdfjs-dist` requires `>=22.13.0 || >=24`) and a Sarvam API key from `https://indus.sarvam.ai/key-management`.

```bash
npm install
cp .env.example .env.local   # add SARVAM_API_KEY
npm run build
npm start                    # http://localhost:3000
```

For local development, run `npm run dev`.

Without a key, `GET /api/health` returns `{ "live": false }`. Sample chapters and the three acted stories still work, and live endpoints return 503 `NO_KEY` (except `POST /api/ask` and `POST /api/explain`, which return checked fallbacks).

### Own PDFs

For uploaded PDFs, running heads, footers, and page numbers are stripped, inline footnote marks are removed (keeping unit exponents), and footnotes and captions are moved to the end of their page so they never split the body text. The PDF text layer also detects multi-column layouts, reads columns in order, and rejoins paragraphs and hyphenated words across column and page breaks (`src/lib/flow.ts`, `src/lib/client/pdf/evidence.ts`).

### Checks and scripts

```bash
npm test
npm run typecheck
npm run lint
npm run eval             # runs eval/run-eval.ts and writes docs/EVAL-RESULTS.md
npm run smoke            # runs scripts/smoke-sarvam.ts against live Sarvam APIs
npm run record           # runs scripts/record-replay.ts
npm run compile-sample   # runs scripts/compile-sample.ts
```

## Put it on Vercel

1. Import the repository into Vercel.
2. Set `SARVAM_API_KEY` in the project environment variables.
3. Connect a free Upstash Redis store from the Storage tab. The app reads `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`, or `KV_REST_API_URL` and `KV_REST_API_TOKEN` (`src/lib/server/redis.ts`).
4. Redeploy.

Without the Redis store, everything works except reading together (local file sharing is disabled on Vercel).

## Your data and limits

- There are no accounts. Uploaded chapters, page pictures (in IndexedDB), unfinished drafts, session progress, highlights made alone, personal notes made before sharing (unless you choose to bring them), which friends' notes you have unfolded, and each person's secret key stay in the browser (`src/lib/client/storage.ts`, `src/lib/client/togetherKept.ts`).
- A **Read together** link holds up to 4 readers and shares only what they choose to mark: first name, colour, highlights, notes, palace rooms and lamps, and (while reading live) the current line when a friend asks. Each person's secret travels only in the `x-citadel-secret` header, and the server stores only its SHA-256 hash.
- When you share your own uploaded book, only its pages, layout blocks, topics, and points are sent (no file name or reader data, capped at 400 KB), and every passage is re-checked against its page on the server (`src/lib/server/citadel/people.ts`). A shared uploaded book is kept until the last person leaves, or at most 30 days after it was last opened or changed. Links nobody enters are removed after 1 hour. Sample-book links stay until the last person leaves. At most 2,000 shared palaces are kept (8 MB max each).
- On one computer, shared links are stored as JSON files in `LIMN_CITADEL_DIR` or `.data/citadels` (`<id>.json`, plus `<id>.book.json` for a shared uploaded book). When Upstash Redis is configured, shared links and live updates use Redis over its REST API (`src/lib/server/citadel/store.ts`, `src/lib/server/redis.ts`).
- The Sarvam API key stays on the server.
- Sarvam Document AI keeps uploaded files for 45 days, by its [published default](https://docs.sarvam.ai/doc-ai/resources/data-retention).
- Limits enforced in `src/lib/server/validate.ts`, `src/lib/citadel/types.ts`, and `src/lib/together/types.ts`: 60 pages and 180,000 characters per chapter, 20 pages per Document AI parse job, 4 MB per uploaded document or audio file, 600 characters for `POST /api/answer`, 2,000 characters for transcripts and `POST /api/know`, 2,500 characters for speech, 1,000 characters for translation, 240 characters per note, 400 KB per shared uploaded book, and up to 300 highlights and 100 notes per person in a shared link.
- Rate limits in `src/lib/server/rateLimit.ts` apply per IP with a shared cap of 25x per bucket across everyone. The buckets that spend Sarvam credits or create shared palaces (`turn`, `ask`, `follow`, `act`, `explain`, `speak`, `answer`, `know`, `transcribe`, `translate`, `note`, `ingestStart`, `compile`, `furnish`, `citadelMake`) are counted in Redis when configured, falling back to in-memory counts if Redis times out or fails; the remaining buckets are counted in memory per running copy. Limits: per 10 seconds, `togetherPlace` 100; per 10 minutes, `turn` 40, `ask` 40, `follow` 120, `act` 120, `explain` 40, `speak` 150, `answer` 40, `know` 12, `transcribe` 150, `translate` 60, `note` 80, `ingestStatus` 300, `citadelRead` 200, `citadelWrite` 120, `togetherLive` 60, `togetherMarks` 300; per hour, `ingestStart` 18, `compile` 12, `furnish` 16, `words` 60, `citadelMake` 10, `citadelJoin` 30.

## Credits

### Public-domain texts

Paragraphs are selected by script and never reworded. Each file in `data/samples` says exactly what was left out. The texts are in the public domain in India.

- **Adam Smith**, *The Wealth of Nations* (1776): [Project Gutenberg #3300](https://www.gutenberg.org/ebooks/3300)
- **Francis Bacon**, *The Essays or Counsels, Civil and Moral* (1625): [Project Gutenberg #575](https://www.gutenberg.org/ebooks/575)
- **Ralph Waldo Emerson**, *Self-Reliance* (1841): [Project Gutenberg #16643](https://www.gutenberg.org/ebooks/16643)
- **Benjamin Franklin**, *The Autobiography of Benjamin Franklin* (1771 to 1788): [Project Gutenberg #20203](https://www.gutenberg.org/ebooks/20203)
- **M. K. Gandhi**, *Hind Swaraj (Indian Home Rule)* (1910): [Project Gutenberg #40461](https://www.gutenberg.org/ebooks/40461)
- **Marcus Aurelius**, *Meditations* (about 170 to 180): [Project Gutenberg #15877](https://www.gutenberg.org/ebooks/15877)
- **John Stuart Mill**, *On Liberty* (1859): [Project Gutenberg #34901](https://www.gutenberg.org/ebooks/34901)
- **प्रेमचंद**, *साहित्य का उद्देश्य* (1936): [Hindi Wikisource](https://hi.wikisource.org/wiki/कुछ_विचार/साहित्य_का_उद्देश्य)
- **Lucius Annaeus Seneca**, *On the Shortness of Life* (about 49): [Project Gutenberg #64576](https://www.gutenberg.org/ebooks/64576)
- **Rabindranath Tagore**, *Nationalism* (1917): [Project Gutenberg #40766](https://www.gutenberg.org/ebooks/40766)
- **Henry David Thoreau**, *Walden* (1854): [Project Gutenberg #205](https://www.gutenberg.org/ebooks/205)
- **William James**, *The Principles of Psychology* (1890): [Project Gutenberg #57628](https://www.gutenberg.org/ebooks/57628)
- **Mary Wollstonecraft**, *A Vindication of the Rights of Woman* (1792): [Project Gutenberg #3420](https://www.gutenberg.org/ebooks/3420)

The five stories in `data/samples` (`kind: "story"`):

- **Fyodor Dostoevsky**, *White Nights* (1848), "The First Night", Constance Garnett's translation (New York, Macmillan, 1918): [Project Gutenberg #36034](https://www.gutenberg.org/ebooks/36034)
- **Jane Austen**, *Pride and Prejudice* (1813), first three chapters, 1813 first edition (London, T. Egerton) edited by R. W. Chapman: [Project Gutenberg #42671](https://www.gutenberg.org/ebooks/42671)
- **Mary Shelley**, *Frankenstein* (1831), stretch from Chapter IV to the end of Chapter V, 1831 edition (London, H. Colburn and R. Bentley): [Project Gutenberg #42324](https://www.gutenberg.org/ebooks/42324)
- **Oscar Wilde**, *The Picture of Dorian Gray* (1891), Chapter II from where the sitting begins to its end, 1891 first edition in book form (London, Ward, Lock and Co.): [Wikisource](https://en.wikisource.org/wiki/The_Picture_of_Dorian_Gray_(1891)/Chapter_2)
- **F. Scott Fitzgerald**, *The Great Gatsby* (1925), Chapter 1, 1925 first edition (New York, Charles Scribner's Sons): [Wikisource](https://en.wikisource.org/wiki/The_Great_Gatsby_(1925)/Chapter_1)

The three scenes in `data/scenes`:

- **Premchand**, *Idgah*, from Hindi Wikisource
- **Lewis Carroll**, *Alice's Adventures in Wonderland*, chapter VII, from Project Gutenberg
- **Rabindranath Tagore**, *The Cabuliwallah*, in *The Hungry Stones and Other Stories*, from Project Gutenberg

### Libraries and fonts

- `three` (`three.js`, `^0.188.0`), MIT
- `motion` (`^15.0.3`), MIT
- `pdf-lib` (`1.17.1`), MIT
- `pdfjs-dist` (`6.5.438`), Apache-2.0
- `next`, `react`, `react-dom`, `@dagrejs/dagre`, `zod`, `tailwindcss`, `vitest`, MIT
- `sarvamai`, Sarvam's own SDK
- Fonts from Google Fonts: Newsreader, Instrument Sans, Martel and the Anek family

### Prior work studied

No code was copied from these projects. See `docs/REFERENCES.md` for details.

- Jane Street `socratic-tutor` (MIT)
- Freefall (MIT)
- NVIDIA-Labs Open Computer Agent / NOCA (Apache 2.0)
- Aloud (public landing page only)
- OpenAI Skydive (public pages only)
