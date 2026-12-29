# Limn

**The first book that reads you, and then leaves you alone to read.**

Say something you believe. A real author answers in their own words, and the book opens at that line. After that, the page is yours.

[![You say "Yaar, news toh roz follow karna zaroori hai." Thoreau disagrees, from page 8 of Walden.](docs/pictures/belief.gif)](https://youtu.be/nZl7T3e4LOM)

**[Open Limn](https://limn-nu.vercel.app)** (no sign-up) · **[Watch the demo, 2:23](https://youtu.be/nZl7T3e4LOM)** · **[Guide for judges](docs/JUDGES.md)** · [Run it](#run-it)

<sub>Sarvam Year-End Hackathon · Resolution 01, Read More Books · Team Caelion. The clip is from our demo: a synthesised voice speaks the belief, Saaras hears it, Prism finds Thoreau's line. The wait is shortened.</sub>

## Who did the reading?

Ask this of any app that promises to help you read more.

| | What you end up doing | Who did the reading? |
|---|---|---|
| A summary | Reading something shorter | The model |
| A podcast or a video | Listening or watching | A voice |
| A chat with a book | Asking questions about it | The model |
| Streaks and points | Keeping a number alive | You, for the number |
| **Limn** | **Reading the author's own page** | **You, because you want to know** |

The first three are useful, and they replace the reading. Limn is built to cause it. It can read aloud and explain too, but only when you ask, and always beside the author's own text.

## The problem

People do not stop reading because they lack books. They stop for three plain reasons, and Limn answers each one.

| Why people stop | What Limn does |
|---|---|
| "This is not about me." | **You speak first.** Say what you believe and an author agrees or argues, with an exact line and its page. Now you have a reason to read on. |
| "I lost the thread." | **The book helps you back in.** Press **I'm losing interest** and it says what comes next, then opens at the next key line. Tomorrow it opens where you stopped. |
| "I forgot it all." | **You keep one idea.** Put it in your own words and a window lights in your paper city. It dims when it is time to look again. |

## The page comes first

Reading is one person, one page and time to think. It is easy to add features to that until no reading is left. So the most important work in Limn is what we kept off the page.

| What would be easy to add | What Limn does |
|---|---|
| A summary to read instead | Shows the author's own words, unchanged |
| Buttons and panels around the text | The controls fade once you start to read, and stay away while you scroll ([`useQuiet.ts`](src/components/useQuiet.ts)) |
| Live activity from friends | A friend's new note never unfolds beside the lines you are looking at. At most a small folded corner shows at the edge, until you press it or move on ([`useStill.ts`](src/components/together/useStill.ts)) |
| Streaks, badges and notifications | There are none, anywhere in the code |
| A voice that starts by itself | The page is silent until you ask to be read to |
| An AI that always has something to say | It speaks when you press a sentence, and says so when no author fits |

Everything else stands before the page or after it. The argument brings you to the book. The acted stories have a room of their own. The paper city waits until a part is finished.

## Why Limn stands out

- **It gives you a reason to read.** An author has just disagreed with you, and the answer is on the page.
- **It never invents a quote.** A model picks the idea. Plain code matches the quote to the page and shows the page's own text. No match, no quote.
- **It knows when to say nothing.** Tell it "Pineapple belongs on pizza." and it says that no author here has written about that.
- **It works in the language you think in.** Say a belief in Hinglish and Thoreau answers. A friend leaves a note in Hindi and you read it in Tamil, at the same line.
- **It works today.** It is live, needs no account, and 483 tests pass from a clean clone with no API key.

## What you can do

| | |
|---|---|
| <img src="docs/pictures/answer.jpg" alt="An author answers a belief with an exact line" width="460"> | **Argue with a book.** 13 books of ideas, from Seneca to Gandhi, Tagore and Premchand, are ready to answer. |
| <img src="docs/pictures/page.jpg" alt="The reading page" width="460"> | **Read in peace.** Nothing asks, counts or interrupts. Press any sentence to highlight it, add a note, ask what it means, or have the page read aloud. |
| <img src="docs/pictures/stories.jpg" alt="Stories to step into" width="460"> | **Step into a story.** Be Hamid in *Idgah*. The others answer in acted voices, and Premchand's words stay as he wrote them. |
| <img src="docs/pictures/together.jpg" alt="Reading together" width="460"> | **Read with a friend, each in your own language.** A note waits folded on a page ahead and opens when you reach it. |
| <img src="docs/pictures/palace.jpg" alt="The palace, a paper city of what you remember" width="460"> | **See what you kept.** Each book is a building, and each idea is a lit window. |

You can also bring **your own PDF, photos or text**, and Limn makes a book of it.

## Try it in one minute

1. Open [Limn](https://limn-nu.vercel.app), type **I never have enough time.** and press **See who answers**. Seneca disagrees.
2. Press **Read on from here**. The book opens at his line.
3. Press any sentence and ask what it means.
4. Go back to Home and type **Pineapple belongs on pizza.** Limn stays silent and says so.

## Built on Sarvam

Every model call the app makes goes to Sarvam. Seven products, each with a job of its own.

| Sarvam product | Its job in Limn | Without it |
|---|---|---|
| **Prism** `sarvam-prism` | Finds the one idea on the shelf that answers your belief, or none | No book could answer you |
| **Sarvam 105B** `sarvam-105b`, `sarvam-105b-conversations` | Explains a sentence, maps an added chapter, carries a friend's note into your language | No plain answers, and no shared reading across languages |
| **Saaras** `saaras:v4` | Hears beliefs and notes, including Hinglish | You could only type |
| **Bulbul** `bulbul:v4-flash` | Reads the page aloud | The page would be silent |
| **Mayura** `mayura:v1` | Translates lines of the book, and backs up friends' notes | The book would stay in one language |
| **Document AI** `sarvam-vision-v1` | Turns scans and photos into a readable book | Paper pages could not come in |
| **Sarvam's latest TTS model** (early access) | Acted the characters of three stories, recorded once | The stories would have no cast |

Limn works in 10 Indian languages and English. The file behind each product is in the [guide for judges](docs/JUDGES.md#where-each-sarvam-product-is-used).

## How it works

Models propose. Plain code decides.

```mermaid
flowchart LR
  R["You: a belief, a question, a page"] --> A["Limn server"]
  A --> S["Sarvam models propose"]
  S --> C{"Plain code checks the quote and the page"}
  C -->|exact match| B["The author's own words, with the page"]
  C -->|no match| N["Dropped, or silence"]
```

- **Quotes** are matched to the source page and replaced with the page's exact text ([`grounding.ts`](src/lib/verify/grounding.ts)).
- **Weak matches** are refused below a set confidence ([`match.ts`](src/lib/sarvam/match.ts)).
- **Stories** never give away what is ahead ([`story.test.ts`](tests/core/story.test.ts)).
- **Your key and your notes** are kept apart: the Sarvam key stays on the server, and notes you make alone stay in your browser.

Built with Next.js 16, React 19, TypeScript and three.js.

## What we measured

| Check | Result |
|---|---|
| 32 everyday beliefs a book speaks to, in English, Hindi and Hinglish | **32 got a real line.** 30 fit well, 2 were weak |
| 8 things no book speaks to | **8 of 8 got silence** |
| Prism scoring a reader's answer, 36 calls | **median 135 ms**, p90 239 ms. Searching the whole shelf for a belief takes longer |
| Automated tests | **483 pass**, no key needed |

These are our own small checks, not a study: we wrote the beliefs, one reader judged them, and the shelf had 13 books then. We do not claim that Limn improves memory. See [all 40 answers](docs/SHELF-CHECK.md) and [what is not done](docs/JUDGES.md#what-is-not-done-or-not-proven).

## Run it

You need Node 22.13 or later and a [Sarvam API key](https://indus.sarvam.ai/key-management).

```bash
git clone https://github.com/kadoo69/limn.git && cd limn
npm install
cp .env.example .env.local   # add SARVAM_API_KEY
npm run build && npm start   # http://localhost:3000
npm test                     # needs no key
```

Without a key the books, the acted stories and the palace still open. Only live answers, voice and translation are off.

**On Vercel:** import the repository and set `SARVAM_API_KEY`. Reading together also needs a free Upstash Redis store, from the Storage tab.

## Team Caelion

**Aarav Mahajan** ([@kadoo69](https://github.com/kadoo69)) and **Pratyaksh Gulati** ([@pratyakshrunsoncaffeine](https://github.com/pratyakshrunsoncaffeine))

## Read more

[Guide for judges](docs/JUDGES.md): each claim with its code and test · [Details](docs/DETAILS.md): checks, data and limits · [What we learned about the Sarvam APIs](docs/SARVAM-FEEDBACK-NOTES.md) · [Credits](docs/CREDITS.md) · [Working on Limn](docs/TEAM.md)

<sub>The first commits are from 24 December 2026, the day before kickoff. The ideas marked in the shelf books were prepared beforehand with Claude and checked against the text by code.</sub>
