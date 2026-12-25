# DeepRead — Visual & Interaction Design System

## Design Philosophy: "Refined Archival Book & Ink Cartography"
Model restraint and clarity on **`Aloud`** (`https://ardent-warbler-386.convex.site/`): warm paper, crisp typography, generous whitespace, zero clutter, zero dark-purple neon AI clichés. Every single pixel must help the reader understand or remember the chapter.

---

## 1. Color Palette

| Token | Hex | Meaning / Usage |
|---|---|---|
| `--bg-paper` | `#FBF8F1` | Primary warm archival paper surface |
| `--bg-card` | `#FFFFFF` | Elevated margin cards, nodes, receipt |
| `--bg-subtle` | `#F3EDE0` | Quote blocks, pill controls, subtle borders |
| `--ink-primary` | `#18181B` | High-contrast ink text & crisp borders |
| `--ink-muted` | `#57534E` | Captions, page citations, edge arrows |
| `--border-hairline` | `#E5DEC9` | Hairline dividers |
| `--state-unknown` | `#ECE7DA` | Unexplored node (quiet parchment) |
| `--state-mentioned` | `#FEF3C7` / `#B45309` | Mentioned only (warm highlighter amber) |
| `--state-mastered` | `#DCFCE7` / `#15803D` | Mastered (botanical green + red/green check) |
| `--state-misconception` | `#FEE2E2` / `#B91C1C` | Misconception (crimson red-pen + wavy underline) |
| `--state-bottleneck` | `#DBEAFE` / `#1D4ED8` | Active #1 Bottleneck node (subtle cobalt focus ring) |

*Accessibility:* Color never acts alone—every state also carries an icon and plain label (`Unexplored`, `Mentioned`, `Mastered`, `Misconception`, `Next Focus`).

---

## 2. Typography (`next/font/google`)
- **Headlines, Book Titles & Verbatim Quotes:** `Fraunces` (editorial serif)
- **Body & Controls:** `Instrument Sans` (clean geometric sans)
- **User Spoken Words / Transcript:** `Courier Prime` (warm typewriter feel for what you said)
- **Telemetry & Page Citations:** `JetBrains Mono` (`PRISM 46ms · p. 14 · P=0.89`)

---

## 3. Clean 2-Column Workbench (Zero Tab Clutter)

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ DeepRead · Atomic Habits Ch. 1        [PRISM 46ms · 9/16]  [Receipt & Copy]│
├──────────────────────────────────────────┬─────────────────────────────────┤
│                                          │  ACTIVE FOCUS (Recall Mode)     │
│     INTERACTIVE CONCEPT DEPENDENCY       │  ┌───────────────────────────┐  │
│            GRAPH CANVAS                  │  │ ◎ Cue → Craving Loop      │  │
│                                          │  │ Unlocks 5 downstream ideas│  │
│      [✓ 1% Compounding]                  │  │ 🔊 "Why does a cue alone  │  │
│         │          │                     │  │  fail without craving?"   │  │
│         ▼          ▼                     │  └───────────────────────────┘  │
│   [◎ Cue→Craving] [◐ Identity]          │                                 │
│      │      │                            │  WHAT YOU SAID (live Saaras)    │
│      ▼      ▼                            │  "Habits build 1% daily like   │
│  [○ Reward] [✕ Plateau (Red)]           │   compound interest..."         │
│                                          │   ↳ ✓ 1% Compounding            │
│                                          │                                 │
│                                          │  BOOK MARGIN (Clicked Node)     │
│                                          │  Prereq: 1% Compounding (p. 3)  │
│                                          │  Verified · Page 14 [EN|HI|ML]  │
│  [Fit View] [Legend]                     │  > "Exact verbatim book quote…" │
├──────────────────────────────────────────┴─────────────────────────────────┤
│  [🎙 Start Talking]   [Language: Hinglish ▾]   [Type]   [Try Sample Answer]│
└────────────────────────────────────────────────────────────────────────────┘
```

### Homepage Layout (Calm, Instant, Zero Wall)
1. **Hero (1 screen):** Plain headline (*"Think you actually remember that chapter? Close the book and say it out loud."*), 2-line explanation, two buttons (**Try a sample** / **Upload a chapter**), tiny note (`no sign-up · takes 2 minutes`).
2. **Above-the-Fold Live Replay Card:** Embedded mini interactive graph of one real unedited run with a **Press Play (15s)** button watching bubbles light up green/amber/red and unlock a bottleneck live.
3. **3 Instant Sample Chapters** + **Drop PDF / Snap Page / Paste Text** upload box.
4. **4 Plain-English "How DeepRead Works" Cards** (Explaining vs. mentioning · Code-verified book quotes · 44ms live belief map · One root question instead of 20 quizzes).

---

## 4. Signature Interaction: The Skydive-Style **Live Ink Cursor** (`LiveInkCursor.tsx`)
Instead of static chat messages, DeepRead has its own **autonomous editorial ink cursor** (subtle fountain-pen nib + soft `DeepRead` pill tag) that moves smoothly across the Concept Graph and Book Margin in sync with **`Bulbul`'s voice**:
1. **Bottleneck Circle (`cobalt-circle`):** Glides to the #1 root bottleneck node and draws a crisp animated hand-ink circle around it as `Bulbul` asks the Socratic question.
2. **Prerequisite Trace (`prereq-trace`):** When you highlight a confusing sentence (or miss Attempt 1), the cursor glides from the confusing node backward along the prerequisite arrow (`p. 16 → p. 4`) to visually show *where* the root concept lives.
3. **Misconception Strike (`crimson-underline`):** On a contradiction, the cursor moves into the Book Margin card and draws a live red-pen underline straight under the exact verbatim book sentence that refutes the misconception.
4. **Mastery Cascade Ripple (600ms):** When a node earns Level `4/5` or survives Devil's Advocate for `5/5`, an ink dot ripples down every outgoing edge `u → v` showing downstream ideas unlocking.
5. **Reduced Motion Support:** Respect `prefers-reduced-motion`—snap cursor highlights & states immediately without motion when enabled.
