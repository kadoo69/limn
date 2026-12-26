# Limn

**The first book that reads you.** Every other app reads you a book. This one reads you back.

[![Watch the film of Limn, 2 minutes 22](docs/pictures/home.jpg)](https://youtu.be/VTYgy_1L8OI)

**[Open Limn](https://limn-nu.vercel.app)** · **[Watch the film (2:22)](https://youtu.be/VTYgy_1L8OI)** · **[Guide for judges and their AI tools](docs/JUDGES.md)** · [Run it](#run-it)

Limn is a calm reading app for real books in English and Indian languages. It is made for the Sarvam Year-End Hackathon, track **Resolution 01, Read More Books**: "Build something that helps people read more and remember it." There is nothing to sign up for.

People stop reading for three plain reasons: the book does not seem to be about them, they lose the thread, and a month later nothing is left. Limn has one answer for each.

| Why people stop | What Limn does |
|---|---|
| "This is not about me." | Say something you believe. An author answers with a real, exact line and its page, and the book opens there. |
| "I lost the thread." | Press **I'm losing interest**. The book says what comes next and opens at the next key line. Come back another day and it opens at the sentence where you stopped. |
| "I forgot it all." | Keep one idea in your own words and a window lights in your paper city. It dims when it is time to look again. |

## Five moments

| | |
|---|---|
| <img src="docs/pictures/answer.jpg" alt="An author answers a belief with an exact line" width="460"> | **1. A book answers you.** Tell Limn "I never have enough time" and Seneca disagrees in his own words, with the page. If no book speaks clearly to it, the shelf stays silent. |
| <img src="docs/pictures/page.jpg" alt="The reading page" width="460"> | **2. The page stays quiet.** Nothing asks, counts or interrupts while you read. Press any sentence to highlight it, add a note or ask what it means. Bulbul can read it to you. |
| <img src="docs/pictures/stories.jpg" alt="Stories to step into" width="460"> | **3. Step into a story.** Take a part in *Idgah*, *Alice* or *The Cabuliwallah* and the others answer in acted voices. No word of the author is changed. |
| <img src="docs/pictures/together.jpg" alt="Reading together" width="460"> | **4. Read with a friend, each in your own language.** A note left for you waits folded on a page ahead, and opens when you read to it. No scores and no winners. |
| <img src="docs/pictures/palace.jpg" alt="The palace, a paper city of what you remember" width="460"> | **5. What you remember becomes a city.** Each book is a building, and each idea you keep is a lit window. |

It also takes **your own PDF, photos or text**, marks a chapter against what you already know, and shows a newcomer around one control at a time. The shelf holds 18 public-domain books: 13 for ideas and 5 stories that are only read, never tested, with nothing ahead given away.

## How each Sarvam product is used

| Sarvam product | Model | What it does in Limn | Where |
|---|---|---|---|
| Document AI | `sarvam-vision-v1` | Reads uploaded PDFs and images (PNG, JPEG, TIFF, up to 20 pages per job), keeping headings, lists, tables, and reading order. | `src/lib/sarvam/documentAi.ts` (`POST /api/ingest/start`, `GET /api/ingest/status`) |
| Sarvam 105B | `sarvam-105b`, `sarvam-105b-conversations` | Turns a chapter into topics, points, and questions with strict JSON schema. Explains a sentence, explains hard words, and carries a friend's note into your language. | `src/lib/sarvam/llm.ts`, `note.ts`, `words.ts` (`POST /api/compile`, `/api/ask`, `/api/explain`, `/api/note`, `/api/words`) |
| Saaras | `saaras:v4` | Hears your voice in 11 Indian languages plus Hinglish (`hi-IN` in `codemix` mode), with up to 50 keyterms and an auto-detect retry on empty output. | `src/lib/sarvam/saaras.ts` (`POST /api/transcribe`) |
| Sarvam Prism | `sarvam-prism` | Matches your belief to the shelf (`POST /api/answer`), marks a whole chapter against what you already know (`POST /api/know`), scores optional recall turns and tracks live speech (`POST /api/turn`, `POST /api/follow`), checks if a passage question asks for a quiz (`POST /api/explain`), and separates voice commands from answers (`POST /api/act`). | `src/lib/sarvam/match.ts`, `src/lib/sarvam/prism.ts`, `src/lib/sarvam/act.ts` |
| Bulbul | `bulbul:v4-flash` | Reads the page aloud as 48 kHz MP3, in 11 languages. Nine have a narrator of their own, and Malayalam and Odia borrow one. Scene lines fall back to it if a recording does not load. | `src/lib/sarvam/bulbul.ts`, `src/lib/stageVoices.ts` (`POST /api/speak`) |
| Sarvam's latest TTS model | early access | Acted the characters of the three scenes, once. The app plays the recordings, so nobody waits for them. The recording script is left out of this repository because the model is not public yet. | `public/voices`, `data/voices` |
| Mayura | `mayura:v1` | Translates lines between any two of the 11 supported languages. Tries `formal` mode first and falls back once to `modern-colloquial` if Devanagari vowel signs look broken. | `src/lib/sarvam/translate.ts` (`POST /api/translate`) |

Shared client rules live in `src/lib/sarvam/client.ts`: model IDs, timeouts, error mapping, one controlled retry on HTTP 429 (except `seat_budget_exhausted_error`) and 503 with SDK silent retries off (`maxRetries: 0`), and measured round-trip times on every call.

## Why you can trust a line in Limn

Models propose. Plain code decides.

- **An author's words are always exact.** Every quoted passage is matched to its page in code and replaced with the page's own text. What does not match is dropped (`src/lib/verify/grounding.ts`).
- **Silence is an answer.** Below a set confidence the shelf says nothing (`src/lib/sarvam/match.ts`).
- **Nothing from later in a story is told early.** Recaps and people come only from parts already read (`tests/core/story.test.ts`).
- **Your notes are yours.** There are no accounts. Highlights and notes made alone stay in your browser. What you ask, say or upload goes through our server to Sarvam.

The full list is in [docs/DETAILS.md](docs/DETAILS.md).

## What we measured

| Check | Result | Read it as |
|---|---|---|
| 40 everyday beliefs in English, Hindi and Hinglish ([list](docs/SHELF-CHECK.md)) | 32 of 32 that a book speaks to got a line (30 fit, 2 weak). 8 of 8 others got silence. | We wrote them, and one reader judged them. Run with 13 books, before the 5 stories. |
| 30 explanations scored by Prism ([results](docs/EVAL-RESULTS.md)) | 30 of 30, against 15 of 30 for a keyword baseline | A small set written by Claude: a check, not a benchmark. It covers the optional quiz only. |
| 6 attempts to cheat the scorer | 5 blocked, 0 earned credit | The sixth was not blocked, and still earned nothing. |
| Prism round trip, 36 calls | median 135 ms, p90 239 ms | From the machine that ran it. |

## Run it

You need Node 22.13 or later and a Sarvam API key from https://indus.sarvam.ai/key-management.

```bash
npm install
cp .env.example .env.local   # add SARVAM_API_KEY
npm run build
npm start                    # http://localhost:3000
```

Without a key the books, the acted stories and the palace still open. Only live answers, voice and translation are off.

```bash
npm test && npm run typecheck && npm run lint
npm run eval                 # asks Sarvam again and rewrites docs/EVAL-RESULTS.md
```

**On Vercel:** import the repository, set `SARVAM_API_KEY`, connect a free Upstash Redis store from the Storage tab, and redeploy. Without the store everything works except reading together.

## Where to look

| File | What it holds |
|---|---|
| [docs/JUDGES.md](docs/JUDGES.md) | Each claim, the code behind it, the test that checks it, and what is not done |
| [docs/DETAILS.md](docs/DETAILS.md) | How honesty is kept, own PDFs, data and limits |
| [docs/TEAM.md](docs/TEAM.md) | For people and coding agents who work on Limn |
| [docs/SARVAM-FEEDBACK-NOTES.md](docs/SARVAM-FEEDBACK-NOTES.md) | What we learned about the Sarvam APIs while building |
| [docs/CREDITS.md](docs/CREDITS.md) | Every text, library, font and earlier work |

The first commits are from 24 December 2026, the day before kickoff, and the build goes on through the hackathon.
