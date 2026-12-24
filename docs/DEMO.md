# Limn: 60-Second Demo Video Plan

Total length: 60 seconds. One story: someone who never finishes books, and a book that does something about it. Every screen is live.

**Why this order.** Past winners in events like this one led with one moment that needs no explaining, ran it live, and kept the scope narrow (GibberLink, Outdraw, and one judge's notes on a year of scoring). At an earlier Sarvam hackathon second place went to storytelling for children in Indian languages. So the video shows three moments only: the book answers, the book notices you are bored, and a story in Hindi.

## Before you hit record

1. Start the app with a live `SARVAM_API_KEY` so real round-trip times show.
2. Play each beat once first, so Bulbul's audio is already in the server's memory.
3. Open three tabs: Home, `/read/seneca-shortness-of-life?start=1`, and `/play/idgah`.
4. Rehearse `"Some people are just born talented"`. It should bring Adam Smith's line on page 10.

## Second by second

| Time | On screen | Words to say |
|---|---|---|
| **0:00 to 0:05** | Home, with the belief box. | "I buy books. I don't finish them. So I built one that answers back." |
| **0:05 to 0:16** | Type or say `"Some people are just born talented"`. Adam Smith's exact line appears with its page. Hold it for a beat. | "Say something you believe. Adam Smith disagrees, on page ten, in his own words. If no book has an answer, the shelf stays silent." |
| **0:16 to 0:20** | Cut to Seneca, *On the Shortness of Life*. Scroll a little, then stop. | "And when a page loses you, like this one is losing me," |
| **0:20 to 0:34** | Press **I'm losing interest**. The voice says "Fair enough. We do not receive a short life; we make it short by wasting it." The book then opens at the next key line and marks it. | "tell it." *(let the book speak)* "It tells you what comes next, in short, and puts you down where it gets good." |
| **0:34 to 0:49** | Cut to `/play/idgah` as Hamid, at the fair. Say `यह चिमटा कितने का है?` The seller answers `वह तुम्हारे काम का नहीं है जी!` | "Or stop reading the story, and step into it." *(let the seller answer)* |
| **0:49 to 0:55** | A chapter where the reader has said what they know: known passages go quiet, new ones stand out. | "Tell it what you know, and the chapter marks itself. Six Sarvam products. Every author's line checked against the page." |
| **0:55 to 1:00** | End card: **Limn**, the live address and the repository. `TODO-CHECK: add final URLs.` | "Every other app reads you a book. This one reads you back." |

## Fallback for when the network is slow

Current server timeouts in `src/lib/sarvam/client.ts`: Prism 12 seconds, TTS (Bulbul) 20 seconds, STT (Saaras) 25 seconds, Translate (Mayura) 12 seconds, Document AI 20 seconds per poll.

- **Use text instead of mic uploads.** Type `"Some people are just born talented"` and the `POST /api/know` note instead of recording live audio through `POST /api/transcribe` (Saaras). That removes one network round trip per beat.
- **Warm Bulbul audio first.** Because `src/app/api/speak/route.ts` caches audio when a scene `voice` is passed, play the Idgah scene lines once before recording so the second run returns from memory.
- **Watch the `POST /api/answer` and `POST /api/know` calls.** `POST /api/answer` makes 2 Prism calls in sequence (`wide`, then `close`). `POST /api/know` sends batches of 8 ideas in parallel. If a call takes noticeably longer than normal or times out, stop the take and retry once the connection settles.
- **Never fake a live take.** Do not hardcode quotes, swap in fake latency numbers, or hide a wait with staged text. If the connection stays too slow to record live, record a screen capture on a faster network or show a real earlier recording with a small corner label saying `"Recorded earlier"` and the date.
- **Keep the fallback local and honest.** Even with no API key (`GET /api/health` returns `live: false`), sample chapters still open locally, so you can verify framing and transitions before going live.
