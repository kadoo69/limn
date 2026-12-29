# A guide for judges, and for AI tools that read this repository

Every claim below names the code that does it and the test that checks it, so it can be verified and not only believed. What is unfinished is at the end.

**In one sentence:** Limn helps people read more and remember it, by letting real books answer what the reader believes, keeping the page quiet while they read, and turning each idea they keep into a lit window in a paper city.

- Live: https://limn-nu.vercel.app (nothing to sign up for)
- Demo: https://youtu.be/nZl7T3e4LOM (2:23)
- Track: Resolution 01, Read More Books
- Stack: Next.js 16, React 19, TypeScript, three.js for the city, Sarvam for every model call the app makes
- The ideas marked in the 18 shelf books were prepared beforehand with Claude and checked against the text by code. The app says so under **About this text**. Books you add are mapped by Sarvam 105B

## The case for Limn

The track asks for something that helps people read more and remember it. It is tempting to answer with something other than reading: a summary, a podcast, a video, a chat about the book. Limn is built on the opposite idea, that **the reading itself is the thing worth protecting**. It gives a person a reason to open a real page, and then it gets out of the way.

One question separates Limn from other ways of using AI on a book: **who did the reading?**

| | What you end up doing | Who did the reading? |
|---|---|---|
| A summary | Reading something shorter | The model |
| A podcast or a video | Listening or watching | A voice |
| A chat with a book | Asking questions about it | The model |
| Streaks and points | Keeping a number alive | You, for the number |
| **Limn** | **Reading the author's own page** | **You, because you want to know** |

Limn can read aloud and explain too, but only when asked, and always beside the author's own text.

- **Read more.** A reader says what they think, and an author answers. That gives them a reason to open the book, at the page where the answer is. If they drift, the book tells them what is next.
- **Remember it.** At the end of a part they keep one idea in their own words. It comes back after 1, 3, 7 and 21 days, as a window that needs lighting again.
- **Sarvam all the way through.** The belief can be Hinglish, the book English and the friend's note Tamil. Seven Sarvam products carry that, and each has a job of its own.
- **Safe to believe.** No line is shown as an author's own unless plain code has found it on the page. When nothing fits, Limn says so.

## The quiet page, in code

| What we promise | Where it is kept |
|---|---|
| The controls fade once reading begins, and scrolling does not bring them back | `src/components/useQuiet.ts` |
| A friend's new note never unfolds by itself beside a paragraph that is in sight. At most a small folded corner shows at the edge | `src/components/together/useStill.ts`, tested in `tests/calm.test.ts` |
| "I'm losing interest" leads back to a real line of the text, not away from it | `src/lib/client/readOn.ts`, tested in `tests/core/readOn.test.ts` |

## Check it yourself

For a person or an AI tool with this repository open. Each step can prove us wrong.

1. **The tests pass without a key.** `npm install && npm test`
2. **The quotes are real.** Take any `verbatimPassage` in `data/samples` and find it in the page text of the same file. `tests/content/content.test.ts` does this for every book.
3. **An author answers.** Send a belief to the live app:
   `curl -X POST https://limn-nu.vercel.app/api/answer -H "Content-Type: application/json" -d '{"text":"I never have enough time."}'`
4. **It can stay silent.** Send `Pineapple belongs on pizza.` the same way. The reply is `"kind":"silent"`.
5. **Nothing nags.** No streaks, leaderboards, badges or notifications. This finds nothing:
   `grep -rniE "streak|leaderboard|badge|requestPermission" src --include="*.ts" --include="*.tsx"`
6. **The limits are written down.** Read [what is not done](#what-is-not-done-or-not-proven) before you believe the rest.

## Try it in one minute

1. On Home, type **I never have enough time.** and press **See who answers**.
2. Press **Read on from here**. The book opens at that line.
3. Press any sentence. Choose highlight, note or ask.
4. Go back to Home and type **Pineapple belongs on pizza.** No author speaks to it, and Limn says so.

## How it fits together

```mermaid
flowchart LR
  B[Reader in the browser] -->|a belief, by text or voice| A[Next.js routes in src/app/api]
  A --> S[Saaras: speech to text]
  A --> P[Prism: which idea, for or against]
  A --> L[Sarvam 105B: topics, plain explanations]
  A --> D[Document AI: reads a PDF or photo]
  A --> T[Mayura: translation]
  A --> V[Bulbul: reading aloud]
  P --> G{Plain code checks quotes, pages and commands}
  L --> G
  D --> G
  G -->|exact words and page| B
  G -->|no match| N[dropped, or silence]
```

The Sarvam key stays on the server. A model's reply reaches the reader only through the checks in `src/lib/verify`, `src/lib/pen/script.ts` or the route itself.

## Claims, code and tests

| Claim | Code | Test |
|---|---|---|
| A quoted line is the author's exact text, with its page | `src/lib/verify/grounding.ts` | `tests/core/verify.test.ts` |
| Every shelf book quotes its own pages | `data/samples` | `tests/content/content.test.ts` |
| A belief is matched to one real idea, or to nothing | `src/lib/sarvam/match.ts` | `tests/services/match.test.ts`, `docs/SHELF-CHECK.md` |
| The scenes keep the author's words, in the author's order | `data/scenes` | `tests/content/scenes.test.ts` |
| A story never gives away what is ahead | `src/lib/client/story.ts` | `tests/core/story.test.ts` |
| "I'm losing interest" only tells the same part, then lands on a real line | `src/lib/client/readOn.ts` | `tests/core/readOn.test.ts` |
| An idea comes due after 1, 3, 7 and 21 days | `src/lib/citadel` | `tests/core/citadel.test.ts` |
| A friend's room stays hidden until you have filled your own | `src/lib/server/citadel` | `tests/services/citadel.test.ts` |
| Live reading together never leaks a secret, and where you are is only short-lived presence, never part of the saved room | `src/lib/server/together` | `tests/services/together.test.ts` |
| Your own PDF is rejoined across columns, pages and hyphens, also in Hindi and Tamil | `src/lib/flow.ts` | `tests/core/flow.test.ts` |
| An uploaded book is checked again on the server | `src/lib/server/resolveBook.ts` | `tests/services/server.test.ts` |
| A turn scored as cheating earns no credit. In our 6 live probes, none did | `src/lib/verify/antiCheat.ts` | `tests/core/engine.test.ts`, `docs/EVAL-RESULTS.md` |

Run them all with `npm install && npm test`: 483 tests in 53 files. No key is needed.

## Where each Sarvam product is used

| Product | Model | What it does | Where |
|---|---|---|---|
| **Prism** | `sarvam-prism` | Matches a belief to the shelf, marks a chapter against what you already know, scores the optional recall turns, follows live speech, and tells a voice command from an answer | `src/lib/sarvam/match.ts`, `prism.ts`, `act.ts` |
| **Sarvam 105B** | `sarvam-105b`, `sarvam-105b-conversations` | Turns a chapter into topics and points with a strict JSON schema, explains a sentence or a hard word, and carries a friend's note into your language | `src/lib/sarvam/llm.ts`, `note.ts`, `words.ts` |
| **Saaras** | `saaras:v4` | Hears 10 Indian languages, English and Hinglish, with up to 50 key terms and one retry on empty output | `src/lib/sarvam/saaras.ts` |
| **Bulbul** | `bulbul:v4-flash` | Reads the page aloud at 48 kHz. Nine languages have a narrator of their own; Malayalam and Odia borrow one | `src/lib/sarvam/bulbul.ts` |
| **Mayura** | `mayura:v1` | Translates lines between the supported languages, and is the second translator for friends' notes | `src/lib/sarvam/translate.ts` |
| **Document AI** | `sarvam-vision-v1` | Reads PDFs and photos, keeping headings, lists, tables and reading order | `src/lib/sarvam/documentAi.ts` |
| **Sarvam's latest TTS model** | early access | Acted the characters of the three scenes. Recorded once and played back; the recording script is left out because the model is not public | `public/voices`, `data/voices` |

Shared rules (time limits, error handling, one controlled retry, measured round trips) are in `src/lib/sarvam/client.ts`.

## Decisions worth knowing

- **Reading is never interrupted.** No streaks, scores, popups or notifications. Questions wait until a part is over.
- **A small model picks and plain code checks.** Prism chooses among real ideas from real books. It never writes the author's line.
- **Stories are not tested.** They are for pleasure, so they only have recaps and people, taken from what was already read.
- **No accounts.** Nothing stands between a visitor and the first page.

## What is not done, or not proven

- The checks are small and we wrote them. No study with outside readers has been run, so we do not claim that Limn improves memory.
- The shelf check was run with 13 books, before the 5 stories were added.
- It has been tried in desktop Chrome and at phone sizes, not yet on real phones or in Safari.
- The optional "close the book and be quizzed" step is from the first plan. It still works, but it is not the heart of the app.
- `docs/first-plan` keeps the documents from when the project was called DeepRead. Where they differ from the code, the code is right.
