# Sarvam AI Product Feedback Log (`DeepRead`)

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

*(Notes from full sessions to follow.)*
