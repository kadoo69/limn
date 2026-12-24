# Limn

**The first book that reads you.**

Limn is a Next.js 16 reading web app built for the Sarvam AI Year-End Hackathon (track: Read More Books, Dec 25 to 30, 2026).

## Four moments

1. **A book answers you.** Say something you believe. Limn searches the shelf and answers with a real, exact line from a book and its page number (`POST /api/answer`). If nothing on the shelf speaks clearly to it, the shelf stays silent.
2. **The book knows when it is losing you.** Press "I'm losing interest" on any page. The book says what comes next in one or two plain sentences, then opens at the next key line and marks it. It never passes over a whole part, and one press takes you back. When you return another day, it tells you what you read last and opens at the sentence where you stopped. Each part ends with a real line from the next one.
3. **Step into a story.** Open a scene (`/play/idgah`, `/play/alice-tea-party`, `/play/cabuliwallah`) and act one part while the other characters answer in Bulbul voices.
4. **A chapter marks itself.** Say what you already know about a chapter (`POST /api/know`). The server returns `known`, `against`, or `new` for every idea, along with your own words verbatim. Known passages go quiet, new ones stand out, and clashes are underlined.

Limn also supports **Read to me** (Bulbul reading aloud; `POST /api/speak` allows higher limits for line-by-line reading) and one optional question at the end: **"Still think so?"**

The older "close the book and be quizzed" flow is still in the codebase as an optional step (`POST /api/turn`, `POST /api/ask`, `POST /api/follow`, `POST /api/explain`).

## How each Sarvam product is used

| Sarvam product | Model | What it does in Limn | Where |
|---|---|---|---|
| Document AI | `sarvam-vision-v1` | Reads uploaded PDFs, images, and DOCX files (up to 20 pages per job), keeping headings, lists, tables, and reading order. | `src/lib/sarvam/documentAi.ts` (`POST /api/ingest/start`, `GET /api/ingest/status`) |
| Sarvam 105B | `sarvam-105b`, `sarvam-105b-conversations` | Turns a chapter into topics, points, and questions with strict JSON schema. Writes short pen scripts and direct passage explanations. | `src/lib/sarvam/llm.ts` (`POST /api/compile`, `POST /api/ask`, `POST /api/explain`) |
| Saaras | `saaras:v4` | Hears your voice in 11 Indian languages plus Hinglish (`hi-IN` in `codemix` mode), with up to 50 keyterms and an auto-detect retry on empty output. | `src/lib/sarvam/saaras.ts` (`POST /api/transcribe`) |
| Sarvam Prism | `sarvam-prism` | Matches your belief to the shelf (`POST /api/answer`), marks a whole chapter against what you already know (`POST /api/know`), scores optional recall turns and tracks live speech (`POST /api/turn`, `POST /api/follow`), checks if a passage question asks for a quiz (`POST /api/explain`), and separates voice commands from answers (`POST /api/act`). | `src/lib/sarvam/match.ts`, `src/lib/sarvam/prism.ts`, `src/lib/sarvam/act.ts` |
| Bulbul | `bulbul:v4-flash` | Speaks questions, read-aloud lines, and scene characters as 22,050 Hz WAV audio. Uses 9 dedicated narrator personas across 11 languages (`ml-IN` and `od-IN` reuse `shubh_en_narration` with `language_code` picking the language) plus 32 allowed stage voices for scenes. | `src/lib/sarvam/bulbul.ts`, `src/lib/stageVoices.ts` (`POST /api/speak`) |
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

You need Node 22 or later (`pdfjs-dist` requires `>=22.13.0 || >=24`) and a Sarvam API key from `https://indus.sarvam.ai/key-management`.

```bash
npm install
cp .env.example .env.local   # add SARVAM_API_KEY
npm run build
npm start                    # http://localhost:3000
```

For local development, run `npm run dev`. `TODO-CHECK: .env.example was not opened during the doc rewrite; confirm its variable name matches SARVAM_API_KEY.`

Without a key, `GET /api/health` returns `{ "live": false }`. Sample chapters still open, and live endpoints return 503 `NO_KEY` (except `POST /api/ask` and `POST /api/explain`, which return checked fallbacks).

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

## Your data and limits

- Chapters and session progress stay in the browser. There are no accounts and no database.
- The Sarvam API key stays on the server.
- Sarvam Document AI keeps uploaded files for 8 days (per existing project docs). `TODO-CHECK: confirm against current Sarvam Document AI retention policy before publishing.`
- Limits enforced in `src/lib/server/validate.ts`: 60 pages and 180,000 characters per chapter, 20 pages per Document AI parse job, 4 MB per uploaded document or audio file, 600 characters for `POST /api/answer`, 2,000 characters for transcripts and `POST /api/know`, 2,500 characters for speech, 1,000 characters for translation.
- Preparation time noted in the previous README: about 9 seconds for a 1-page note sheet and about 37 seconds for 25 pages. `TODO-CHECK: re-measure if needed; no benchmark log file was found in this worktree.`
- Rate limits in `src/lib/server/rateLimit.ts` are counted in memory per running copy, per IP (with a shared cap of 25x per bucket across everyone): per 10 minutes, `turn` 40, `ask` 40, `follow` 120, `act` 120, `explain` 40, `speak` 150, `answer` 40, `know` 30, `transcribe` 150, `translate` 60, `ingestStatus` 300; per hour, `ingestStart` 18, `compile` 12.

## Credits

### Public-domain texts

- **Adam Smith**, *The Wealth of Nations*, Book I, Chapters I to III (1776), from Project Gutenberg eBook #3300 (`https://www.gutenberg.org/ebooks/3300`). File: `data/samples/adam-smith-division-of-labour.json`.
- **William James**, *The Principles of Psychology*, Chapter IV: Habit (1890), from Project Gutenberg eBook #57628 (`https://www.gutenberg.org/ebooks/57628`). File: `data/samples/william-james-habit.json`.
- **Premchand**, *साहित्य का उद्देश्य* (1936), from Hindi Wikisource (`https://hi.wikisource.org/wiki/कुछ_विचार/साहित्य_का_उद्देश्य`). File: `data/samples/premchand-sahitya-ka-uddeshya.json`.
- **Premchand**, *Idgah* scene for `/play/<scene>`. `TODO-CHECK: confirm exact scene file path, source URL, and public-domain note once merged.`
- `TODO-CHECK: confirm whether any other sample books were added to data/samples/.`

### Libraries and fonts

- `three` (`three.js`, `^0.188.0`), MIT
- `motion` (`^15.0.3`), MIT
- `pdf-lib` (`1.17.1`), MIT
- `pdfjs-dist` (`6.5.438`), Apache-2.0
- Also listed in `package.json`: `next` (`16.5.3`), `react` (`19.3.1`), `react-dom` (`19.3.1`), `sarvamai` (`^1.1.25`), `@dagrejs/dagre` (`^3.1.5`), `zod` (`^4.6.7`). `TODO-CHECK: confirm licences for these packages if you list them individually.`
- Fonts noted in `src/components/home/Close.tsx`: Newsreader and Instrument Sans. `TODO-CHECK: confirm after UI builders finish.`

### Prior work studied

No code was copied from these projects. See `docs/REFERENCES.md` for details.

- Jane Street `socratic-tutor` (MIT)
- Freefall (MIT)
- NVIDIA-Labs Open Computer Agent / NOCA (Apache 2.0)
- Aloud (public landing page only)
- OpenAI Skydive (public pages only)
