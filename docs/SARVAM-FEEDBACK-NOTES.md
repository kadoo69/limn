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

*(To be filled from the smoke test and real sessions.)*
