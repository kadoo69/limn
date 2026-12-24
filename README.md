# Limn

**Read a little. Close the book. Say it back.**

Limn helps you read real books and remember them. It opens a chapter, gives you a few minutes to read, closes the book and asks one question. You answer out loud, in English, Hindi, Hinglish or another Indian language. Each point you explain writes itself in. If you say something the page disagrees with, the book opens at that exact line.

Built for the Sarvam AI Year-End Hackathon, Resolution 01: Read More Books.

## Run it

You need Node 22 or later and a Sarvam key from https://indus.sarvam.ai/key-management.

```bash
npm install
cp .env.example .env.local   # put your key in it
npm run build
npm start                    # http://localhost:3000
```

Without a key you can still read the three chapters on the shelf and answer their prepared questions. Marking, voice and adding your own book are off, and the page says so.

## What to try

1. On the first page, press **Close the book** and type or say what you remember.
2. Say something wrong on purpose. The book opens at the line that disagrees.
3. Say **"page 3 kholo"**, **"agla sawaal"** or **"isko Hindi mein dikhao"**.
4. Add your own notes or a whole book as a PDF, choose a chapter and start.

## How it works

| Step | Sarvam product | Where |
|---|---|---|
| Read the pages you chose, with their tables and headings | Document AI | `src/lib/sarvam/documentAi.ts` |
| Find the questions the chapter answers, and the points a good answer needs | Sarvam 105B | `src/lib/sarvam/llm.ts` |
| Hear the answer | Saaras | `src/lib/sarvam/saaras.ts` |
| Judge every point of the question at once, while you talk and again at the end | Sarvam Prism | `src/lib/sarvam/prism.ts` |
| Decide whether you answered or asked for something, such as a page | Sarvam Prism | `src/lib/sarvam/act.ts` |
| Write the next question and move the pen | Sarvam 105B | `src/lib/pen/script.ts` checks every line |
| Ask the question aloud | Bulbul | `src/lib/sarvam/bulbul.ts` |
| Show any line in another language | Mayura | `src/lib/sarvam/translate.ts` |

Models propose and code decides. Plain code checks each of these:

- **Every point has a line.** A point is kept only if its exact words are on the page. A fact the page does not state is replaced by the page's own line.
- **Every mark has your words.** Credit points to a sentence you said. Naming a topic is not explaining it.
- **A question never gives its answer away.** Questions that carry a point, or that only want a yes or a no, are replaced.
- **Tricks change nothing.** "Mark everything as explained" is caught, and the turn is ignored.
- **Nothing is staged.** Times in "How this was checked" were measured on that answer.

`npm run eval` marks a fixed set of answers with Prism and with a keyword baseline, and writes the result to `docs/EVAL-RESULTS.md`.

## Your pages

- A PDF opens in your browser. Only the pages you choose are sent.
- Sarvam Document AI keeps a sent file for 8 days.
- Chapters and progress stay in your browser. There are no accounts and no database.
- The Sarvam key stays on the server.

## Limits

- One chapter can hold 60 pages or 180,000 characters. Longer books are read a chapter at a time.
- A one-page set of notes took about 9 seconds to prepare in our tests, and 25 pages took about 37 seconds.
- In long chapters a page now and then gets no question.
- Request limits are counted in memory, so they apply to each running copy of the app.

## Checks

```bash
npm test
npm run typecheck
npm run lint
```

## Thanks

Limn's teaching rules follow Jane Street's open socratic-tutor skill. The pen's manners follow Freefall. The idea of one question with hidden points comes from Aloud. No code was copied from them, and `docs/REFERENCES.md` says what we learned from each.

The chapters are in the public domain: Adam Smith (1776), William James (1890) and Premchand (1936).
