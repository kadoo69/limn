# Sarvam AI Integration Reference (`DeepRead`)

> **Important Day-1 Check:** Sarvam updates its 2026 APIs frequently. Before writing the client code on Dec 25, verify exact request/response schemas against live docs at `https://docs.sarvam.ai` and test each endpoint with a 10-line smoke script (`scripts/smoke-sarvam.ts`) using your Indus key (`https://indus.sarvam.ai/key-management`).

## Authentication & Environment Variables
Never expose keys to the browser. Store in `.env.local` (gitignored):
```bash
SARVAM_API_KEY=your_indus_subscription_key
```
Pass in HTTP header on every server-side request:
```http
api-subscription-key: <SARVAM_API_KEY>
```
Base host: `https://api.sarvam.ai`

---

## The 6 Sarvam Products Used in DeepRead
*(Hackathon leaderboard awards 10 pts per product verified in public GitHub code, up to 30 pts — using 5–6 cleanly also impresses the 90% judge panel!)*

### 1. **Sarvam Prism** — Core 44ms Probabilistic Belief Engine *(THE HERO MODEL)*
- **Role in DeepRead:** Scores candidate concept nodes (`explained`, `mentioned`, `misconception`) + `adversarial_override` in a single ~44ms forward pass returning calibrated probabilities `[0.0, 1.0]`.
- **Why it matters:** Drives Bayesian Belief Propagation in real time while the user speaks—something slow autoregressive LLMs cannot do cleanly.
- **Model ID:** `sarvam-prism`
- **API:** Decisions API (`client.decisions.create(...)` or REST endpoint per live docs).
- **Files:** `src/lib/sarvam/prism.ts`, `src/app/api/evaluate/route.ts`.

### 2. **Document AI (Sarvam Vision)** — Book Page & PDF Parser
- **Role in DeepRead:** Parses uploaded PDF book chapters or photographed physical book pages (English & 22 Indian languages) into clean structured Markdown/text with page numbers, preserving headings, footnotes, and tables.
- **API Pattern (`/doc-ai/v1/`):**
  - `POST /doc-ai/v1/job/parse` (create parse job)
  - `POST /doc-ai/v1/job/upload` (upload file if required by job workflow)
  - `GET /doc-ai/v1/job/{job_id}/status` (poll until completed)
  - `GET /doc-ai/v1/job/{job_id}/results` or `/download-url` (retrieve Markdown/JSON)
- **Files:** `src/lib/sarvam/documentAi.ts`, `src/app/api/ingest/route.ts`.

### 3. **Sarvam 105B** — Concept Dependency Graph Compiler & Socratic Coach
- **Role in DeepRead:**
  1. Compiles parsed chapter text into a structured `BookGraph` JSON (`nodes`, `edges`, `keyMechanism`, `commonMisconception`, `verbatimPassage`).
  2. Generates ONE razor-sharp, warm Socratic question targeting the exact active bottleneck node (or correcting a misconception using the book's verbatim quote).
- **Model IDs:** `sarvam-105b` (graph extraction/reasoning) and `sarvam-105b-conversations` (conversational Socratic phrasing).
- **Endpoint:** `POST /v2/chat/completions` (OpenAI-compatible JSON/structured outputs).
- **Files:** `src/lib/sarvam/llm.ts`, `src/app/api/ingest/route.ts`, `src/app/api/prompt/route.ts`.

### 4. **Saaras** — Multilingual & Code-Mixed Speech-to-Text
- **Role in DeepRead:** Transcribes the reader's live spoken explanations in English, Hinglish, Hindi, Tamil, Malayalam, Telugu, Kannada, Bengali, Marathi, etc., with natural code-mixing support.
- **Endpoint:** Speech-to-Text / Speech-to-Text-Translate (`POST /speech-to-text` or `POST /speech-to-text-translate` with `saaras:v3` / latest `saaras` model per live docs).
- **Files:** `src/lib/sarvam/saaras.ts`, `src/app/api/transcribe/route.ts`.

### 5. **Bulbul** — Natural Indian-Language Socratic Voice
- **Role in DeepRead:** Speaks the targeted 1-sentence Socratic bottleneck question (and misconception gentle nudge) aloud in natural English/Hindi/Tamil/Malayalam/Hinglish.
- **Endpoint:** `POST /text-to-speech` (`bulbul:v3` / latest `bulbul` model per live docs; returns base64 WAV/MP3 played cleanly in browser).
- **Files:** `src/lib/sarvam/bulbul.ts`, `src/app/api/prompt/route.ts`.

### 6. **Mayura / Sarvam Translate** — Instant Concept & Quote Language Switcher
- **Role in DeepRead:** Lets readers toggle any concept card's explanation or verbatim book excerpt between original English and their preferred Indian language (`hi-IN`, `ta-IN`, `ml-IN`, `te-IN`, `kn-IN`, `bn-IN`, `mr-IN`) in 1 click.
- **Endpoint:** `POST /translate` (`mayura:v1` or `sarvam-translate:v1`).
- **Files:** `src/lib/sarvam/translate.ts`, `src/app/api/translate/route.ts`.

---

## Smoke-Test First Policy
Before building UI on Day 1, run `npx tsx scripts/smoke-sarvam.ts` to verify:
1. `sarvam-105b` returns valid strict JSON.
2. `sarvam-prism` returns calibrated float probabilities + measure real round-trip latency (ms).
3. `saaras` transcribes a 5-second Hinglish `.wav` sample accurately.
4. `bulbul` returns playable audio bytes.
5. `doc-ai` parses a 2-page test PDF into clean Markdown.
6. Record any SDK bug, doc mismatch, or latency surprise immediately into `docs/SARVAM-FEEDBACK-NOTES.md` (powers the +10 pts Product Feedback form!).
