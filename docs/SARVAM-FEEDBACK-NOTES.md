# Sarvam AI Product Feedback Log (Limn)

Keep honest, concrete notes here while building with Sarvam AI APIs during Dec 25–29.
Submit the polished summary via the official feedback form (`https://tally.so/r/EqK2bo`) with your registered Luma email to earn **+10 leaderboard points** and help Sarvam's engineering team.

## Template Entry
- **Product:** (e.g., `Sarvam Prism` / `Document AI` / `Saaras` / `Bulbul` / `Sarvam 105B` / `Mayura`)
- **What we tried:**
- **What worked great:**
- **Friction / Bug / Doc gap:** (include exact endpoint, status code, latency, or unexpected output)
- **Suggested improvement:**

---

## From reading the docs and the SDK (24 December, before any live call)

Each point was checked against the published docs and the source of `sarvamai` 1.1.25.

1. **Turning off reasoning on Sarvam 105B.** The 105B page says to use `reasoning_effort=None`. The SDK comments say `none` works only on the DeepSeek models and `qwen38-27b`, and that other models reject it or keep thinking. A developer cannot tell which is right without trying it. *Suggestion:* state one rule for `sarvam-105b` in both places.
2. **Default `max_tokens` on `/v2/chat/completions`.** The 105B page says that leaving it out lets generation run to the context limit. The SDK comment says the default is 2048. This matters because reasoning counts toward the limit, so a wrong guess can return an empty answer. *Suggestion:* correct whichever is out of date.
3. **Typed errors differ by product.** In the SDK, Document AI maps 402 to a typed error, but Speech to Text does not map 401 or 402, and Text to Speech does not map 401 or 503. Those arrive as the generic error, so an app must check `statusCode` to show "out of credit". *Suggestion:* give every client the same set.
4. **Silent retries.** The SDK retries twice by default on 408, 429 and every 5xx. In a live voice app that hides a slow turn. *Suggestion:* mention the default and `maxRetries` in the quickstart.
5. **Speech to Text modes.** The SDK comment on `Mode` describes the older `saaras:v3`, and its `codemix` example shows English words in native script, which is the v3 behaviour. *Suggestion:* show `saaras:v4` output.
6. **Bulbul v4 Flash voices.** Nine of the eleven languages have their own personas. Malayalam and Odia must borrow one. *Suggestion:* add personas for both, or recommend one for each.

## From live use

First live check, 24 December about 02:00 IST, from a laptop in India. One call per product, so these are single measurements and not averages.

| Product | Model | Result | Round trip |
|---|---|---|---|
| Bulbul | `bulbul:v4-flash` | 187 KB of WAV | 884 ms |
| Saaras | `saaras:v4` | transcribed Bulbul's sentence word for word | 503 ms |
| Sarvam Prism | `sarvam-prism` | 2 ideas and 1 cheat check, 862 tokens | 124 ms |
| Sarvam 105B | `sarvam-105b` | valid JSON for the schema | 199 ms |
| Sarvam 105B Conversations | `sarvam-105b-conversations` | 4 pen lines | 222 ms |
| Mayura | `mayura:v1` | fluent Hindi | 716 ms |
| Document AI | `sarvam-vision-v1` | 1-page PDF, text exact | 3.4 s, including polling |

### From full sessions, 24 December

1. **Prism is the best part of the build.** Judging all points of a question took 0.2 to 0.6 seconds from the browser in our sessions. A right point scored 0.83 to 0.95 and a wrong claim 0.80 to 0.94, in English, Hindi and Hinglish.
2. **Sarvam 105B can stop early without saying so.** Asked for one topic per heading, it often returned one to three topics out of five in valid JSON. We now check every heading in code and ask again. *Suggestion:* a note in the structured output guide that a valid reply can still be incomplete.
3. **The 4,096-token cap on Starter keys counts reasoning.** Long structured replies seemed to be cut by it, though we did not confirm that from a finish reason. We moved to smaller sections. *Suggestion:* show the cap beside `max_tokens` in the reference.
4. **It adds true facts that are not on the page.** Told to use only the text, it still named the Calvin cycle in notes that never mention it. We compare each fact with its quoted line.
5. **Hindi questions came back as yes or no questions** that repeated the fact ("क्या साहित्य निबन्ध, कहानियों या काव्य के रूप में हो सकता है?"), even when asked for open questions.
6. **Document AI reads tables very well, but header cells are not marked.** Our tables arrived without header cells, and bullets arrived as plain paragraphs. We work both out in code. *Suggestion:* mark header rows and list items.
7. **Prompt examples leak.** A pattern such as "How do X and Y differ?" came back word for word with X and Y still in it.
8. **Prism is less sure when one text holds two claims.** "Splitting work into small steps makes people faster, like the pin factory" scored 0.78 alone and 0.53 when a second, unrelated sentence followed it. We now judge sentence by sentence. *Suggestion:* say so in the docs, or let one request carry several texts.
9. **The wording of a criterion matters more than the threshold.** "Accurately explains the mechanism" missed readers who plainly knew the idea. "Already holds the main point, even briefly" found them, and unrelated sentences still stayed under 0.2.
10. **One choice over 164 ideas works.** Prism picked from 13 books at once, in English, Hindi and Hinglish: 40 beliefs of our own gave 30 fitting lines, 2 weak ones and 8 correct silences (docs/SHELF-CHECK.md). *Suggestion:* the limit of 255 choices is the first thing a bigger shelf will meet.

### From real uploads, 25 December

One English and one Hindi PDF of five pages each, a few runs each.

1. **A chapter became a book in 16 to 32 seconds**, from pressing the button to the finished parts, with Document AI and Sarvam 105B together. The Hindi pages were read well.
2. **Sarvam 105B sometimes numbers things instead of naming them.** Titles came back as "Topic 1" and "Point 1" to "Point 6" in valid JSON. We now name those from the quoted line.
3. **Two lists in one schema: one can come back empty.** Asked for objects and joins together, the English run gave 12 objects and no joins, and the Hindi run gave 15 joins and no objects. Asked apart, with the allowed ids written into the schema and a fixed number of items, every idea got its object in both languages. *Suggestion:* a note on this in the structured output guide.
4. **It joins neighbours.** Asked which ideas a text connects, it first chained them in the order they were printed. Saying that order alone is not a connection helped only in some runs: English gave 7 good ones once and none the next time, Hindi gave none once and a full chain the next time. We now throw a plain chain away in code.

### Friends' notes in another language, 25 December

27 short notes in Hinglish, Hindi, Tamil, Bengali, Marathi and English, sent a few times each (`scripts/note-check.mjs`).

1. **Mayura loses who felt what in informal Hinglish.** "Isko padh ke mummy yaad aa gayi" ("reading this made me think of my mom") came back as "After reading this, mom remembered", because the note leaves out "I". *Suggestion:* a "conversation" mode for dropped subjects.
2. **Sarvam 105B gets these right, in the tone of a friend, and most answers took 0.2 to 0.4 seconds.** Given the line of the book as context, the same note became "Reading this made me think of my mom."
3. **It sometimes answers with an example from the prompt.** This happened when an example was in the language asked for. Showing only examples in other languages stopped it in our later runs.
4. **It takes a short Marathi note for Hindi**, and once wrote Tamil in Latin letters when asked for English. We check both in code, ask once more, and then use Mayura.
