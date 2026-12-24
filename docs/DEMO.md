# Limn: 60-Second Demo Video Plan

Total length: 60 seconds. Target pace: calm, clear, no rush. About 140 spoken words (around 56 seconds at 150 words per minute, with a shorter optional cut noted below if you want more pause for Bulbul audio and Adam Smith's exact line).

Quote verified from `data/samples/adam-smith-division-of-labour.json` (node `talent-effect`, page 10):

> "the very different genius which appears to distinguish men of different professions, when grown up to maturity, is not upon many occasions so much the cause, as the effect of the division of labour."

`TODO-CHECK: before recording, confirm the exact UI labels for the belief box, /play/<scene> Idgah route, cast voices, chapter marking view, Read to me, and "Still think so?" after the UI builders merge.`

## Before you hit record

1. Open the app with a live `SARVAM_API_KEY` set so real Sarvam responses and measured round-trip times show on screen.
2. Play the Idgah scene once beforehand so Bulbul audio for the scene lines is warmed in the server's in-memory cache (`src/lib/sarvam/bulbul.ts`, `src/app/api/speak/route.ts`).
3. Keep the three tabs or views ready in order: Home (belief input), the Idgah scene (`/play/<scene>`), and a chapter ready for "what I already know" marking.
4. Do a dry run of `"Some people are just born talented"` to confirm `POST /api/answer` picks Adam Smith's `talent-effect` line on page 10 as `against`. `TODO-CHECK: confirm live result in rehearsal.`

## Second-by-second script

| Time | On screen | Exact words to say |
|---|---|---|
| **0:00 to 0:04** | Cold open on the belief input. Type or speak: `"Some people are just born talented"`. Submit to `POST /api/answer`. | "Some people are just born talented." |
| **0:04 to 0:11** | Hold on Adam Smith's answer from *The Wealth of Nations*, page 10, with the exact highlighted words visible (`against`). Briefly let the measured Prism time show. | "Adam Smith disagrees, on page ten. Your words hit his shelf. He answers with his exact sentence." |
| **0:11 to 0:17** | Show the quote held steady on screen for one beat so viewers can read: `"the very different genius... is not upon many occasions so much the cause, as the effect of the division of labour."` | "Nothing paraphrased. If no book speaks to it, the shelf stays silent." |
| **0:17 to 0:21** | Cut to the Idgah scene (`/play/<scene>`). `TODO-CHECK: confirm exact scene URL and stage visual.` | "Now step inside a story." |
| **0:21 to 0:30** | Pick a part in Idgah and deliver one short line (typed or spoken). Let one other character answer aloud in a Bulbul voice. `TODO-CHECK: insert the exact line and role from the merged Idgah scene JSON; do not ad-lib a quote.` | "You act one part. The other characters answer you in Bulbul voices, using the story's own words." *(pause while Bulbul speaks)* |
| **0:30 to 0:34** | Cut to a chapter ready for `POST /api/know` (for example, *The Principles of Psychology*, Habit, or *The Wealth of Nations*). | "Now open a chapter you think you know." |
| **0:34 to 0:42** | Enter one short note that gets one idea right and one idea wrong (for example, reuse the gist of a `good_recall` and a `misconception` sentence). Submit to `POST /api/know`. | "Say what you already know. Known passages go quiet. New ones stand out. And anything that clashes with the book gets underlined." |
| **0:42 to 0:48** | Show the three visual states on the chapter page. Brief cut showing Read to me and the optional closing question `"Still think so?"`. `TODO-CHECK: confirm both UI controls after merge.` | "You can also tap Read to me, and finish with one optional question: Still think so?" |
| **0:48 to 0:55** | Show the trace / honesty panel (measured round trip, exact quote check) and flash the eval line (`docs/EVAL-RESULTS.md`). | "All six Sarvam products, real quotes checked in code. On our small test set: thirty of thirty, five of six cheats blocked, zero earned credit." |
| **0:55 to 1:00** | Clean end card with the app name **Limn**, live URL, and GitHub link (`TODO-CHECK: add final URLs`). | "Every other app reads you a book. This one reads you back." |

## Spoken script (all voiceover lines only)

> Some people are just born talented.
>
> Adam Smith disagrees, on page ten. Your words hit his shelf. He answers with his exact sentence. Nothing paraphrased. If no book speaks to it, the shelf stays silent.
>
> Now step inside a story. You act one part. The other characters answer you in Bulbul voices, using the story's own words.
>
> Now open a chapter you think you know. Say what you already know. Known passages go quiet. New ones stand out. And anything that clashes with the book gets underlined.
>
> You can also tap Read to me, and finish with one optional question: Still think so?
>
> All six Sarvam products, real quotes checked in code. On our small test set: thirty of thirty, five of six cheats blocked, zero earned credit.
>
> Every other app reads you a book. This one reads you back.

Word count check: 140 words. At 150 words per minute, that is about 56 seconds. To leave more room for Bulbul audio and visual pauses, trim the 0:42 line to "Read to me, or Still think so?" (saves 9 words, 131 total, about 52 seconds).

## Fallback for when the network is slow

Current server timeouts in `src/lib/sarvam/client.ts`: Prism 12 seconds, TTS (Bulbul) 20 seconds, STT (Saaras) 25 seconds, Translate (Mayura) 12 seconds, Document AI 20 seconds per poll.

- **Use text instead of mic uploads.** Type `"Some people are just born talented"` and the `POST /api/know` note instead of recording live audio through `POST /api/transcribe` (Saaras). That removes one network round trip per beat.
- **Warm Bulbul audio first.** Because `src/app/api/speak/route.ts` caches audio when a scene `voice` is passed, play the Idgah scene lines once before recording so the second run returns from memory.
- **Watch the `POST /api/answer` and `POST /api/know` calls.** `POST /api/answer` makes 2 Prism calls in sequence (`wide`, then `close`). `POST /api/know` sends batches of 8 ideas in parallel. If a call takes noticeably longer than normal or times out, stop the take and retry once the connection settles.
- **Never fake a live take.** Do not hardcode quotes, swap in fake latency numbers, or hide a wait with staged text. If the connection stays too slow to record live, record a screen capture on a faster network or show a real earlier recording with a small corner label saying `"Recorded earlier"` and the date.
- **Keep the fallback local and honest.** Even with no API key (`GET /api/health` returns `live: false`), sample chapters still open locally, so you can verify framing and transitions before going live.
