# References

What we studied for Limn (first called DeepRead), the idea we took, and what we do differently. No code from these sources is copied. "Differently" describes the design in first-plan/CONTRACT.md, not a claim that it is already built. Studied 24 Dec 2026.

## Freefall
- Source: github.com/walidboulanouar/freefall
- Studied: how a planner's command lines are streamed, parsed once, gated and run; how the user takes over; how stale plans are caught; how the on-screen companion moves.
- Took: one command per line; prose is ignored; risk is judged in code and by a fast decision model before anything runs; the user's own input always wins; a cursor may move toward a likely target before approval, without acting; arced, eased flights whose length depends on distance.
- Differently: the pen acts only on DeepRead's own page, on named ideas, never on pixels, keys or other apps. Its command list has eight drawing and speaking words. Each line is checked against the book's passage, and teaching rules (one question, no praise, no leaked answer) are gates too. Drawing is timed to speech.
- Licence: MIT.
- Credit: Freefall, copyright (c) 2026 Freefall contributors, MIT licence.

## NOCA (NVIDIA-Labs Open Computer Agent)
- Source: the NOCA repository, and research.nvidia.com/ai-security/five-controls-help-keep-computer-use-agents-within-scope
- Studied: its five scope controls, approvals, budgets and records.
- Took: an action runs only if the page is still in the state it was chosen from; an uncertain or interrupted action is not replayed; limits are fixed in code; every action leaves a record; a model saying it is finished does not count, evidence does.
- Differently: no sandbox, credentials or approval prompts, because the pen cannot do anything outside one page and nothing it does is irreversible. Our record is a short in-browser list the reader can see.
- Licence: Apache 2.0.
- Credit: NVIDIA-Labs Open Computer Agent, copyright (c) 2026 NVIDIA CORPORATION & AFFILIATES, Apache License 2.0.

## Jane Street socratic-tutor
- Source: github.com/janestreet/agent_skills
- Studied: the diagnostic, the 0 to 5 levels, the question loop and the strictness rules.
- Took: one question at a time; a narrower question before any explanation; levels earned by independent checks; devil's advocate; unannounced review with demotion; "just tell me", "harder", "easier" and resume.
- Differently: the rules are deterministic code, not instructions to a model. A level needs a sentence the reader actually said. The skill map is a concept graph over a real book, filled with ink.
- Licence: MIT.
- Credit: socratic-tutor, copyright (c) 2026 Jane Street Group, LLC, MIT licence.

## Aloud
- Source: ardent-warbler-386.convex.site
- Studied: the public landing page only. We did not take an exam or read any source.
- Took, as a quality bar: a visitor understands the product and sees a real dated example with no sign-up; every mark is traceable to words; code rejects what the model cannot support; the page says what is stored.
- Differently: we start from a book chapter, track prerequisite ideas across turns, and ask follow-ups from a graph. The pen draws on the source page. We use none of its wording, layout, ticks or teacher-marking metaphor.
- Licence: none stated on the page we read, so nothing is reused.
- Credit: Aloud, studied as prior work.

## Skydive (OpenAI)
- Sources: openai.com/index/meet-skydive, developers.openai.com/codex/features/skydive, help.openai.com article 20001745.
- Studied: OpenAI's description. We did not run it and have seen no code.
- Took: it can start before the speaker finishes; it can draw and annotate over what you are looking at; moving the mouse or typing takes over, and it can resume when you pause; its speed is adjustable.
- Differently: it operates a whole desktop from live screen video. The pen operates one reading page from named targets, to teach rather than to do the task for you.
- Licence: proprietary. Skydive is OpenAI's product name; DeepRead does not use it as a feature name or claim affiliation.
- Credit: interaction ideas noted from OpenAI's public pages.
