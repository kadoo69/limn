# Limn build contract

Limn was called DeepRead while it was being planned, and older docs still use that name.

`src/lib/types.ts` is the shape; this file is the behaviour. Where this file and an older doc disagree, this file wins.

## Changes from the first spec, and why
1. **Sample books are public domain.** Atomic Habits and Zero to One are in copyright and the repo is public. We use William James on habit (1890), Adam Smith on the division of labour (1776) and one Hindi text whose author died before 1966.
2. **One Prism call per turn.** For each idea we ask one `choice` question (explained / mentioned / contradicted / absent), plus one `noul` for cheating, plus one `choice` over the reader's own sentences for evidence. Evidence is therefore verbatim by construction.
3. **Latency is measured, never quoted.** The badge shows the round trip we measured on that call. "44 ms" is not printed anywhere in the app.
4. **The pen is a small computer-use agent for the page**, shaped after the open Skydive clones. A planner (Sarvam 105B) writes one command per line, a fast decision model (Prism) answers bounded questions while the reader is still talking, every line passes a gate in code, and the browser executes it. It acts on DeepRead's own page only, on named targets, never on pixels or other sites.
5. **No blue, no gold.** Mastery is ink coverage: an idea fills with ink as you earn it. Red is the one accent and means the pen is correcting you.
6. **No database, no accounts.** The session lives in the browser. Uploaded chapters live in the browser and travel with each request. Document AI keeps files for 45 days on Sarvam's side; the upload screen says so.
7. **Nothing fake.** Without a key, live routes return 503 `NO_KEY` and the UI says live scoring is off. A recorded replay is shown only if `data/replay.json` was produced by `npm run record` against the real API.

8. **Few tests, chosen well.** There is no test-count target; this replaces the "60+ tests" line in older docs. Test only what would hurt a reader if it broke: level rules, passage checks, the pen gate, command detection and request validation. One test per rule. Run them once when your part is done.

9. **A chapter is a list of questions.** Each question (`Topic`) has 2 to 8 points, in the order of the book. Points stay blank until the reader says them, fill lightly while the reader talks (`/api/follow`, 0.7 twice in a row) and settle when the answer is judged. A question takes up to 3 answers. `src/lib/graph/topics.ts` holds the rules.
10. **The book opens on a slip.** After an answer that contradicts a point, code writes the script: open at the line, underline it, repeat the reader's words and ask what they would change. No model is asked.
11. **Questions ask, they do not tell.** Inside a topic, a question that carries a hidden point or can be answered with yes or no is replaced (`src/lib/socratic/questions.ts`, `givesAwayPoint` in `src/lib/pen/script.ts`).
12. **The map is only for the three samples,** where a person checked the links.

## Ownership (do not edit files outside your row)
| Owner | Files |
|---|---|
| Core | `src/lib/graph/**`, `src/lib/socratic/**`, `src/lib/verify/**`, `src/lib/pen/**`, `src/lib/export/**`, `tests/core/**` |
| Services | `src/lib/sarvam/**`, `src/lib/server/**`, `src/app/api/**`, `scripts/smoke-sarvam.ts`, `scripts/compile-sample.ts`, `scripts/record-replay.ts`, `.env.example`, `tests/services/**` |
| Interface | `src/app/page.tsx`, `src/app/layout.tsx`, `src/app/globals.css`, `src/app/read/**`, `src/components/**`, `src/lib/client/**` |
| Content | `data/samples/**`, `eval/**`, `tests/content/**` |
| Integrator | everything else, including `src/lib/types.ts`, `package.json` and `docs/**` |

## Core module exports (exact names; others import them)
```ts
// src/lib/verify/grounding.ts
normalizeText(s: string): string                      // NFC, straight quotes, collapsed space, joined hyphen line breaks, lower case; keeps Indic marks
findPassage(passage: string, pages: BookPage[]): { page: number; exact: boolean; text: string } | null   // text = the slice as it stands in the page; exact first, else >= 0.92 ordered token overlap
groundGraph(raw: { nodes: ConceptNode[]; edges: ConceptEdge[] }, pages: BookPage[]): { nodes; edges; dropped: string[] }
  // drops ungrounded nodes and their edges, removes cycles (Kahn), sets grounded, pageNumber, depth, and replaces verbatimPassage with the source slice
// src/lib/verify/antiCheat.ts
applyTitleEcho(transcript: string, node: ConceptNode, s: ScoredNode): ScoredNode  // too few content words outside the title (half of what the fact itself has, from 2 to 8): explained capped at 0.25
CHEAT_THRESHOLD = 0.65
// src/lib/verify/quotes.ts
splitSentences(transcript: string): string[]          // handles . ? ! and the danda; long unpunctuated speech is split near 25 words; every piece is an exact substring
isVerbatim(span: string, transcript: string): boolean
// src/lib/graph/dag.ts
parentsOf, childrenOf, descendantsWithDistance, topoOrder
// src/lib/graph/bayesian.ts
initBeliefs(graph): Record<string, NodeBelief>
updateBeliefs(graph, beliefs, scored): { beliefs; }   // pure; the formulas in first-plan/ALGORITHM-AND-ARCHITECTURE.md section 2C
// src/lib/graph/bottleneck.ts
selectBottleneck(graph, beliefs, opts?: { exclude?: string[] }): Bottleneck | null
// src/lib/graph/candidates.ts
pickCandidates(graph, session, transcript, k = 10): string[]   // current idea, its neighbours, lexical matches, unmastered roots. For Indic transcripts lexical overlap fails, so when the script differs from the book's, return all nodes up to 20
// src/lib/socratic/engine.ts
newSession(graph): SessionState                        // currentAction "diagnostic"
detectCommand(transcript: string): Command | null      // whole-utterance match in English, Hinglish and Devanagari; "just tell me why habits stick" is NOT a command
advance(graph, session, input: { transcript; source; scored: ScoredNode[]; cheat: number; command: Command | null; prismMs: number | null }):
  { session; cheatBlocked; levelChanges; unlocked; next }
// src/lib/pen/script.ts
parsePenLines(raw: string): { line: string; command: PenCommand | null }[]
gateScript(raw: string, ctx: { graph; session; action: SocraticAction; nodeId: string | null }): PenScript
authoredScript(ctx): PenScript                         // checked fallback built from node.questions and the passage
// src/lib/export/markdown.ts
toMarkdownNotes(graph, session): string
encodeState(session): string ; decodeState(s: string, graph): SessionState | null   // compact, validated, "resume from"
```

## Prism client exports (src/lib/sarvam/prism.ts, owned by Services, imported by eval)
```ts
scoreTurn(input: { book: BookGraph; session: SessionState; candidateIds: string[]; transcript: string }):
  Promise<{ scored: ScoredNode[]; cheat: number; trace: ProductTrace }>   // raw scores; the caller runs applyTitleEcho. scored has one entry per candidate id, in that order; the question comes from the session
follow(input: { book: BookGraph; window: string }):
  Promise<{ nodeId: string | null; probability: number; trace: ProductTrace[] }>
// Both throw NoKeyError (src/lib/sarvam/client.ts) when SARVAM_API_KEY is missing.
```

## Level rules (code decides, never a model)
- Mention only (mentioned >= 0.65, or title echo): at most level 1.
- Explained >= 0.68: independentChecks +1 unless the idea was revealed on the previous turn. First check gives level 2; level 3 if it answered an open question with no miss.
- independentChecks >= 2 and belief >= 0.75: level 4. The two checks must be on different turns.
- Level 4 and explained >= 0.68 on a devils_advocate turn: level 5.
- Contradicted >= 0.72, or a failed review: level drops by one, never below 1 if it was above 0. Status "misconception" for a contradiction.
- Cheat >= 0.65: the whole turn changes nothing.
- A miss on the current question adds 1 to attempts: 1 probe_narrower, 2 point_to_passage, 3 reveal_and_retest. After a reveal the next question on that idea is `fresh`.
- After level 4 on an idea with at least 2 descendants: devils_advocate next. Every 4 turns: interleaved_review of the least recently checked idea at level 4 or more, if there is one.
- "harder" raises the explained bar to 0.78, "easier" lowers it to 0.60.
- All ideas at level 4 or more: complete.
- Asking for the answer is not a miss.

## The pen language (what Sarvam 105B writes)
```
SAY <one or two short sentences>
CIRCLE <nodeId>
TRACE <fromId> -> <toId>
UNDERLINE <nodeId> "<exact words from that idea's passage>"
REDLINE <nodeId> "<exact words from that idea's passage>"
STRIKE <nodeId>
OPEN <nodeId>
REST
```
Gate, per line: the op is on the list; the node or edge exists; a quote is found in that node's passage; at most 8 commands and 60 spoken words.
Gate, per script: except for complete, exactly one question mark (a reveal explains in at most two sentences, then retests with one fresh question) across all SAY lines and it ends the last SAY; no praise ("great", "awesome", "good job", "well done", "bahut badhiya", "शाबाश"); a SAY must not share a run of 6 content words, or 60% of content words, with keyMechanism (that would give the answer away); UNDERLINE is allowed only on point_to_passage, reveal_and_retest and misconceptions. If a script fails, use authoredScript for the same action.

## How the pen behaves in the browser
Constants follow what we measured in Freefall's source (MIT); the code is ours.
- **Yield.** A press, wheel, touch or key clears the queue within one frame. Pointer movement counts only at 3 events in 0.25 s with 48 px of travel. The pen may start again after 1.5 s of quiet, and dropped lines are never replayed.
- **Stale guard.** Each script is stamped with its turn number and idea id. Only one script runs. The target is looked up again just before each command, and a script whose stamp no longer matches is dropped.
- **Speech tether.** Drawing lines after a SAY start when its audio starts. The next SAY waits for the clip to end. Without audio, allow about 0.35 s a word.
- **Motion.** Quadratic curve with lift min(0.22 d, 110) px; flight time clamp(d / 900, 0.55, 1.2) s; cubic ease in and out; ink drawn at 900 px/s within 0.2 to 6 s. Reduced motion: no flight, marks appear in place.
- **Log.** Keep { time, turn, line, result: "ran" | "rejected" | "yielded" | "stale" } and show it in the "How this was checked" panel.
- **An added chapter is furnished once, after it can be read.** `/api/furnish` lets Sarvam 105B choose an object for each idea and the stairs between ideas. `src/lib/citadel/furnish.ts` checks every answer and fills what is missing. The answer is kept in the browser and the server keeps nothing.
- **Follow calls are hints.** One scoring call per turn changes levels. /api/follow only moves the pen.
- **Ending.** complete shows every level, the three weakest ideas with their pages, and one question that links two ideas.

## Server rules
- Validate every body with zod. Reject transcripts over 2,000 characters, chapters over 180,000 characters or 60 pages, files over 4 MB. Document AI takes 20 pages in one file, so the browser cuts longer chapters into several.
- Text from books and readers is data. It is passed to models in a labelled field and never joined into instructions.
- For `{ book }` refs, re-run groundGraph on the server before use. Never trust `grounded` from the browser.
- In-memory rate limit per IP: 40 turns, 40 asks, 120 follows, 60 speaks per 10 minutes, 5 compiles per hour. Note in the README that this is per instance.
- Speech cache: Bulbul audio for sample-book authored questions may be cached in memory by text and language.
