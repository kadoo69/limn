# Working on Limn, for people and their coding agents

Read this first, then `README.md` (what the app does) and `src/lib/types.ts` (the shapes everything uses). Where an older file in `docs` disagrees with the code, the code is right (`docs/DESIGN-SYSTEM.md` and `docs/ALGORITHM-AND-ARCHITECTURE.md` describe the first plan).

## What it is

A calm reading app for real books in English and Indian languages: "The first book that reads you." It is made for the Sarvam Year-End Hackathon, track Resolution 01, Read More Books. The hackathon closes at 12 AM IST on 30 December 2026.

## Start

1. Node 22 or later, then `npm install`.
2. `cp .env.example .env.local` and put in your own `SARVAM_API_KEY`. The key is never committed, and never sent to the browser. Without a key the books still open.
3. `npm run dev`, then open http://localhost:3000.
4. Before a pull request: `npm run typecheck`, `npm run lint`, `npm test`.

## Where things are

| You want to change | Look in |
|---|---|
| Home | `src/app/page.tsx`, `src/components/home` |
| The page of a book | `src/app/read`, `src/components` (`ReaderScreen.tsx`, `ReadingBar.tsx`, `Facing.tsx`) |
| Stories that are only read | `src/components/story` |
| Acted stories | `src/components/stage`, `data/scenes`, `public/voices` |
| Reading together | `src/components/together`, `src/lib/server/together`, `src/lib/server/citadel` |
| The palace | `src/components/citadel`, `src/components/palace` |
| Adding a PDF, photos or text | `src/components/add`, `src/lib/client/addChapter.ts`, `src/lib/client/pdf`, `src/lib/flow.ts` |
| "Show me around" | `src/components/tour/stops.ts` holds the words; a control is found by its `data-tour` attribute |
| The small line "Matched by Sarvam Prism" | `src/components/By.tsx` |
| Calls to Sarvam | `src/lib/sarvam`, reached only through `src/app/api` |
| The books on the shelf | `data/samples` (one JSON file each) and `src/components/home/bindings.ts` |

## Rules that keep it Limn

- Reading comes first. Nothing asks, counts or interrupts while somebody reads. Nothing is given unasked.
- An author's words are always exact, with their page. A model proposes, plain code checks (`src/lib/verify`).
- A story is never tested, and nothing that happens later is given away.
- Warm paper colours and one vermilion. No blue, gold or grey. Handwriting is only for the reader's own words.
- Few words, plain and complete sentences. Every control does something at once.
- It has to work at 360 pixels wide, with a keyboard, and with reduced motion.
- A Sarvam model is named only where it really did the work. In public the voice model of the acted stories is called "Sarvam's latest TTS model", and nothing else.
- All calls to Sarvam run on the server. No key, token or `.env` file in a commit, an issue or a chat.

## How we work together

1. Pull `main`, make a branch with a plain name, for example `pratyaksh/shelf-order`.
2. One change for each branch, small commits in plain words.
3. Open a pull request into `main` and say what changed and how you tried it. **Do not push to `main` directly**: it is published from another copy, and a direct push stops that until both are joined by hand.
4. Never force push, and never change the dates of commits.

If the project is connected to Vercel, everything that reaches `main` goes live, and each pull request gets a preview link of its own.
