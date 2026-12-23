import { synthesizeSpeech } from "@/lib/sarvam/bulbul";
import { callSarvam, DEFAULT_TIMEOUTS_MS, getSarvamClient, hasApiKey, SARVAM_MODELS } from "@/lib/sarvam/client";
import { getParseJobStatus, startParseJob } from "@/lib/sarvam/documentAi";
import { planPen } from "@/lib/sarvam/llm";
import { scoreTurn } from "@/lib/sarvam/prism";
import { transcribeAudio } from "@/lib/sarvam/saaras";
import { translateText } from "@/lib/sarvam/translate";
import type { BookGraph, SessionState } from "@/lib/types";

interface SmokeResult {
  product: string;
  model: string;
  status: "ok" | "fail";
  ms: number;
  detail: string;
}

function buildMiniPdf(text: string): Buffer {
  const escaped = text.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const stream = `BT /F1 14 Tf 72 720 Td (${escaped}) Tj ET`;
  const objects = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n",
    `4 0 obj\n<< /Length ${Buffer.byteLength(stream, "ascii")} >>\nstream\n${stream}\nendstream\nendobj\n`,
    "5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
  ];

  let out = "%PDF-1.4\n";
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(out, "ascii"));
    out += obj;
  }

  const xrefOffset = Buffer.byteLength(out, "ascii");
  out += `xref\n0 ${offsets.length}\n`;
  out += "0000000000 65535 f \n";
  for (let i = 1; i < offsets.length; i += 1) {
    out += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  out += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(out, "ascii");
}

function makeSyntheticBook(): BookGraph {
  const passage =
    "Habit diminishes the conscious attention with which our acts are performed. Repetition makes the nervous chain run automatically.";
  return {
    id: "smoke_habit",
    title: "Habit",
    chapter: "Smoke Test",
    sourceType: "text",
    mapAuthor: "smoke-test",
    language: "en-IN",
    pages: [{ page: 1, text: passage }],
    nodes: [
      {
        id: "diminished_attention",
        title: "Diminished Attention",
        summary: "Habit lowers the conscious effort needed to perform a repeated act.",
        keyMechanism: "Repeating a sequence shifts control away from conscious attention so the action runs automatically.",
        commonMisconception: "Habits require more conscious willpower every time you repeat them.",
        verbatimPassage: "Habit diminishes the conscious attention with which our acts are performed.",
        pageNumber: 1,
        grounded: true,
        depth: 0,
        questions: {
          open: "How does repetition change the conscious attention an action requires?",
          narrower: "Does repeating an action raise or lower conscious attention?",
          devil: "What happens if the environment changes right after a habit becomes automatic?",
          fresh: "Why can you walk a familiar route while thinking about something else?",
        },
      },
      {
        id: "nervous_chain",
        title: "Automatic Nervous Chain",
        summary: "Repeated acts link sensations to movements so each step triggers the next.",
        keyMechanism: "Each muscular contraction produces a sensation that cues the next step without conscious planning.",
        commonMisconception: "The mind plans every single step of a habit from scratch each time.",
        verbatimPassage: "Repetition makes the nervous chain run automatically.",
        pageNumber: 1,
        grounded: true,
        depth: 1,
        questions: {
          open: "How does one step of a habit trigger the next step?",
          narrower: "Does each step need a new conscious decision?",
          devil: "When could an automatic chain misfire on a familiar task?",
          fresh: "Why does breaking the first step disrupt the whole routine?",
        },
      },
    ],
    edges: [{ from: "diminished_attention", to: "nervous_chain", relation: "requires" }],
    droppedUngroundedCount: 0,
  };
}

function makeSyntheticSession(book: BookGraph): SessionState {
  return {
    bookId: book.id,
    turn: 0,
    rigor: "normal",
    beliefs: Object.fromEntries(
      book.nodes.map((node) => [
        node.id,
        {
          nodeId: node.id,
          belief: 0.1,
          level: 0 as const,
          status: "unknown" as const,
          independentChecks: 0,
          passedDevilsAdvocate: false,
          attempts: 0,
          lastRevealTurn: null,
          lastCheckedTurn: null,
        },
      ]),
    ),
    currentAction: "next_bottleneck",
    currentNodeId: book.nodes[0].id,
    turnsSinceReview: 0,
    history: [],
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

async function main() {
  if (!hasApiKey()) {
    console.error("SARVAM_API_KEY is not set. Add it to .env.local before running npm run smoke.");
    process.exit(1);
  }

  // Ensure lazy SDK client constructs cleanly without printing credentials.
  getSarvamClient();

  const results: SmokeResult[] = [];
  const book = makeSyntheticBook();
  const session = makeSyntheticSession(book);
  let wavBuffer: Buffer | null = null;

  // 1. Bulbul TTS
  try {
    const res = await synthesizeSpeech({
      text: "Habit diminishes the conscious attention needed for a repeated act.",
      lang: "en-IN",
    });
    wavBuffer = Buffer.from(res.audioBase64, "base64");
    results.push({
      product: "Bulbul",
      model: res.trace[0]?.model ?? SARVAM_MODELS.tts,
      status: "ok",
      ms: res.trace[0]?.ms ?? 0,
      detail: `${wavBuffer.byteLength} bytes (${res.mime})`,
    });
  } catch (err) {
    results.push({
      product: "Bulbul",
      model: SARVAM_MODELS.tts,
      status: "fail",
      ms: 0,
      detail: formatError(err),
    });
  }

  // 2. Saaras STT (using the audio generated by Bulbul)
  if (wavBuffer && wavBuffer.byteLength > 0) {
    try {
      const res = await transcribeAudio({
        file: wavBuffer,
        filename: "smoke.wav",
        contentType: "audio/wav",
        lang: "en-IN",
      });
      results.push({
        product: "Saaras",
        model: res.trace.model,
        status: "ok",
        ms: res.trace.ms,
        detail: `"${res.transcript.slice(0, 80)}"`,
      });
    } catch (err) {
      results.push({
        product: "Saaras",
        model: SARVAM_MODELS.stt,
        status: "fail",
        ms: 0,
        detail: formatError(err),
      });
    }
  } else {
    results.push({
      product: "Saaras",
      model: SARVAM_MODELS.stt,
      status: "fail",
      ms: 0,
      detail: "Skipped because Bulbul produced no audio.",
    });
  }

  // 3. Sarvam Prism
  try {
    const res = await scoreTurn({
      book,
      session,
      candidateIds: book.nodes.map((n) => n.id),
      transcript:
        "When you repeat an action enough times, it stops demanding conscious attention. Each step flows into the next automatically.",
    });
    results.push({
      product: "Sarvam Prism",
      model: res.trace.model,
      status: "ok",
      ms: res.trace.ms,
      detail: `cheat=${res.cheat.toFixed(3)}, tokens=${res.trace.inputTokens ?? 0}, ideas=${res.scored.length}`,
    });
  } catch (err) {
    results.push({
      product: "Sarvam Prism",
      model: SARVAM_MODELS.prism,
      status: "fail",
      ms: 0,
      detail: formatError(err),
    });
  }

  // 4. Sarvam 105B structured JSON
  try {
    const { data, trace } = await callSarvam(
      {
        product: "Sarvam 105B",
        model: SARVAM_MODELS.llm,
        timeoutMs: DEFAULT_TIMEOUTS_MS.llm,
        inputTokens: (r) => r.usage?.prompt_tokens,
      },
      (client) =>
        client.chat.completionsV2({
          model: SARVAM_MODELS.llm,
          temperature: 0.1,
          max_tokens: 300,
          reasoning_effort: "low",
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "smoke_check",
              strict: true,
              schema: {
                type: "object",
                additionalProperties: false,
                required: ["ok", "topic"],
                properties: {
                  ok: { type: "boolean" },
                  topic: { type: "string" },
                },
              },
            },
          },
          messages: [
            { role: "system", content: "Return JSON matching the schema." },
            { role: "user", content: JSON.stringify({ note: "Habit reduces conscious attention." }) },
          ],
        }),
    );
    const content = data.choices[0]?.message?.content ?? "";
    JSON.parse(content);
    results.push({
      product: "Sarvam 105B",
      model: trace.model,
      status: "ok",
      ms: trace.ms,
      detail: content.replace(/\s+/g, " ").slice(0, 80),
    });
  } catch (err) {
    results.push({
      product: "Sarvam 105B",
      model: SARVAM_MODELS.llm,
      status: "fail",
      ms: 0,
      detail: formatError(err),
    });
  }

  // 5. Sarvam 105B Conversations (pen planner)
  try {
    const res = await planPen({ book, session, lang: "en-IN" });
    const lines = res.raw.split("\n").filter((l) => l.trim().length > 0).length;
    results.push({
      product: "Sarvam 105B",
      model: res.trace.model,
      status: "ok",
      ms: res.trace.ms,
      detail: `${lines} pen lines`,
    });
  } catch (err) {
    results.push({
      product: "Sarvam 105B",
      model: SARVAM_MODELS.llmConversations,
      status: "fail",
      ms: 0,
      detail: formatError(err),
    });
  }

  // 6. Mayura translate
  try {
    const res = await translateText({
      text: "Habit diminishes conscious attention through repetition.",
      from: "en-IN",
      to: "hi-IN",
    });
    results.push({
      product: "Mayura",
      model: res.trace[0]?.model ?? SARVAM_MODELS.translate,
      status: "ok",
      ms: res.trace[0]?.ms ?? 0,
      detail: `"${res.text.slice(0, 80)}"`,
    });
  } catch (err) {
    results.push({
      product: "Mayura",
      model: SARVAM_MODELS.translate,
      status: "fail",
      ms: 0,
      detail: formatError(err),
    });
  }

  // 7. Document AI (/doc-ai/v1)
  try {
    const pdfStart = performance.now();
    const pdf = buildMiniPdf("DeepRead smoke test. Habit reduces conscious attention.");
    const started = await startParseJob({
      file: pdf,
      filename: "smoke.pdf",
      contentType: "application/pdf",
      language: "en-IN",
    });

    let finalStatus = await getParseJobStatus(started.jobId);
    const deadline = Date.now() + 60_000;
    while (finalStatus.status === "running" && Date.now() < deadline) {
      await sleep(3_000);
      finalStatus = await getParseJobStatus(started.jobId);
    }

    const totalMs = Math.round(performance.now() - pdfStart);
    if (finalStatus.status === "done") {
      const preview = finalStatus.pages[0]?.text.replace(/\s+/g, " ").slice(0, 80) ?? "";
      results.push({
        product: "Document AI",
        model: started.trace.model,
        status: "ok",
        ms: totalMs,
        detail: `${finalStatus.pages.length} page(s), "${preview}"`,
      });
    } else {
      const message =
        finalStatus.status === "failed"
          ? finalStatus.message
          : `Timed out after 60s (${finalStatus.pagesDone}/${finalStatus.pagesTotal})`;
      results.push({
        product: "Document AI",
        model: started.trace.model,
        status: "fail",
        ms: totalMs,
        detail: message,
      });
    }
  } catch (err) {
    results.push({
      product: "Document AI",
      model: SARVAM_MODELS.docAi,
      status: "fail",
      ms: 0,
      detail: formatError(err),
    });
  }

  console.log("product | model | status | ms | detail");
  for (const row of results) {
    console.log(`${row.product} | ${row.model} | ${row.status} | ${row.ms}ms | ${row.detail}`);
  }

  if (results.some((row) => row.status === "fail")) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(formatError(err));
  process.exit(1);
});
