# A guide for judges, and for AI tools that read this repository

Every claim below names the code that does it and the test that checks it, so it can be verified and not only believed. What is unfinished is at the end.

**In one sentence:** Limn helps people read more and remember it, by letting real books answer what the reader believes, keeping the page quiet while they read, and turning each idea they keep into a lit window in a paper city.

- Live: https://limn-nu.vercel.app (nothing to sign up for)
- Film: https://youtu.be/VTYgy_1L8OI (2:22)
- Track: Resolution 01, Read More Books
- Stack: Next.js 16, React 19, TypeScript, three.js for the city, Sarvam for every model call the app makes
- The ideas marked in the 18 shelf books were prepared beforehand with Claude and checked against the text by code. The app says so under **About this text**. Books you add are mapped by Sarvam 105B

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

Run them all with `npm install && npm test`. No key is needed.

## Where each Sarvam product earns its place

| Product | Without it |
|---|---|
| **Prism** | No book could answer a belief while the reader is still curious. Median round trip in our scoring check: 135 ms. |
| **Sarvam 105B** | An added chapter would have no topics, a hard sentence no plain explanation, and two friends could not read each other's notes in different languages. |
| **Saaras** | A reader could not say a belief or a note aloud in Hindi or Hinglish. |
| **Bulbul** | The page could not be read aloud. |
| **Mayura** | Lines of the book could not be read in another language, and friends' notes would have no second translator. |
| **Document AI** | Scans and photos of a page could not become a book. |
| **Sarvam's latest TTS model** (early access) | The characters of the three scenes would not be acted. Recorded once and played back, and the recording script is left out because the model is not public. |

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
