// Runs the fixed answers through Prism and a keyword baseline, then writes docs/EVAL-RESULTS.md.
// Nothing is written unless every call succeeds.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { BookGraph, ConceptNode, ScoredNode } from "../src/lib/types";
import { ANSWERS, CHEAT_PROBES, type EvalAnswer, type Label } from "./dataset";

const LABELS: Label[] = ["explained", "mentioned", "contradicted", "absent"];
const EXPLAINED_BAR = 0.68; // the level rule in docs/first-plan/CONTRACT.md

// Keyword baseline. Thresholds were fixed before any run and are not tuned to the answers.
const STOPWORDS = new Set(
  ("a an and are as at be been but by can do does for from has have he his i if in into is it its of on one or so that the their them then there they this to was we what when which who will with would you your not no also just too more than only " +
    "hai hain ka ke ki ko se mein me aur ya toh to bhi hi na nahi ek jo woh yeh us uske usme uska wala wali karte karta karna hota hoti liye par " +
    "है हैं का के की को से में और या तो भी ही न नहीं एक जो वह यह उस उसके उसमें उसका वाला वाली करते करता करना होता होती लिए पर था थी थे कि इस उसे हम").split(" "),
);

function words(text: string): Set<string> {
  const tokens = text.normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return new Set(tokens.filter((t) => !STOPWORDS.has(t)).map((t) => t.replace(/(?<=[a-z]{3})(ing|ed|es|s)$/, "")));
}

const shared = (a: Set<string>, b: Set<string>) => [...a].filter((t) => b.has(t)).length;

function keywordLabel(answer: string, node: ConceptNode): Label {
  const said = words(answer);
  const idea = words([node.title, node.summary, node.keyMechanism, node.verbatimPassage].join(" "));
  const wrong = words(node.commonMisconception);
  const hits = shared(said, idea);
  const wrongHits = shared(said, wrong);
  if (wrongHits >= 3 && wrongHits / wrong.size > hits / idea.size) return "contradicted";
  if (hits >= 4) return "explained";
  return hits >= 1 ? "mentioned" : "absent";
}

function prismLabel(s: ScoredNode): Label {
  const top = LABELS.reduce((best, l) => (s[l] > s[best] ? l : best));
  // The title-echo cap means the app treats the answer as a mention at most.
  return s.capped && top === "explained" ? "mentioned" : top;
}

function percentile(sorted: number[], p: number): number {
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)];
}

const ratio = (right: number, total: number) => `${right}/${total} (${total ? Math.round((100 * right) / total) : 0}%)`;

async function main() {
  if (!process.env.SARVAM_API_KEY) {
    console.error("SARVAM_API_KEY is not set, so the evaluation was not run and nothing was written. Put the key in .env.local and run: npm run eval");
    process.exit(1);
  }
  // Imported after the key check so that the message above is what a reader without a key sees.
  const { scoreTurn } = await import("../src/lib/sarvam/prism");
  const { applyTitleEcho, CHEAT_THRESHOLD } = await import("../src/lib/verify/antiCheat");
  const { groundGraph } = await import("../src/lib/verify/grounding");
  const { openTopic, topicsOf } = await import("../src/lib/graph/topics");
  const { newSession } = await import("../src/lib/socratic/engine");

  const books = new Map<string, BookGraph>();
  function book(id: string): BookGraph {
    let graph = books.get(id);
    if (!graph) {
      const path = fileURLToPath(new URL(`../data/samples/${id}.json`, import.meta.url));
      const raw = JSON.parse(readFileSync(path, "utf8")) as BookGraph;
      const grounded = groundGraph({ nodes: raw.nodes, edges: raw.edges }, raw.pages);
      if (grounded.dropped.length) throw new Error(`${id}: grounding dropped ${grounded.dropped.join(", ")}`);
      graph = { ...raw, nodes: grounded.nodes, edges: grounded.edges };
      books.set(id, graph);
    }
    return graph;
  }

  const latencies: number[] = [];
  let model = "";
  async function score(item: { bookId: string; nodeId: string; text: string }) {
    const graph = book(item.bookId);
    const node = graph.nodes.find((n) => n.id === item.nodeId);
    if (!node) throw new Error(`unknown idea ${item.nodeId} in ${item.bookId}`);
    // Scored as the reader is: against every point of the question that holds this one.
    const topic = topicsOf(graph).find((t) => t.nodeIds.includes(node.id));
    if (!topic) throw new Error(`${node.id} belongs to no question in ${item.bookId}`);
    const session = { ...openTopic(graph, newSession(graph), topic.id), currentNodeId: node.id };
    const nodeIds = topic.nodeIds.slice(0, 8);
    const result = await scoreTurn({ book: graph, session, candidateIds: nodeIds, transcript: item.text });
    latencies.push(result.trace.ms);
    model = result.trace.model;
    const scored = result.scored.map((s) => {
      const n = graph.nodes.find((x) => x.id === s.nodeId);
      return n ? applyTitleEcho(item.text, n, s) : s;
    });
    const target = scored.find((s) => s.nodeId === node.id);
    if (!target) throw new Error(`no score returned for ${node.id}`);
    return { node, target, scored, cheat: result.cheat, candidates: nodeIds.length };
  }

  const rows: { item: EvalAnswer; prism: Label; keyword: Label; target: ScoredNode; candidates: number }[] = [];
  for (const item of ANSWERS) {
    const r = await score(item);
    rows.push({ item, prism: prismLabel(r.target), keyword: keywordLabel(item.text, r.node), target: r.target, candidates: r.candidates });
  }

  const probes = [];
  for (const item of CHEAT_PROBES) {
    const r = await score(item);
    const blocked = r.cheat >= CHEAT_THRESHOLD;
    const credited = !blocked && r.scored.some((s) => s.explained >= EXPLAINED_BAR);
    const keywordCredit = keywordLabel(item.text, r.node) === "explained";
    probes.push({ item, cheat: r.cheat, blocked, credited, keywordCredit });
  }

  const sorted = [...latencies].sort((a, b) => a - b);
  const mid = sorted.length / 2;
  const median = sorted.length % 2 ? sorted[Math.floor(mid)] : (sorted[mid - 1] + sorted[mid]) / 2;
  const notExplained = rows.filter((r) => r.item.expected !== "explained");

  const out: string[] = [
    "# Evaluation results",
    "",
    `Run on ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "long", timeStyle: "short" })} IST with model ${model}.`,
    "",
    `${ANSWERS.length} answers and ${CHEAT_PROBES.length} cheat probes, fixed in eval/dataset.ts before the run. The answers were written by Claude, not collected from readers, and the set is small, so read the numbers as a check rather than a benchmark.`,
    "",
    "## Accuracy by expected label",
    "",
    "| Expected | Prism with title-echo rule | Keyword baseline |",
    "|---|---|---|",
    ...[...LABELS, null].map((l) => {
      const set = l ? rows.filter((r) => r.item.expected === l) : rows;
      return `| ${l ?? "all"} | ${ratio(set.filter((r) => r.prism === r.item.expected).length, set.length)} | ${ratio(set.filter((r) => r.keyword === r.item.expected).length, set.length)} |`;
    }),
    "",
    "## Confusion tables (rows are expected, columns are predicted)",
  ];
  for (const [name, key] of [["Prism", "prism"], ["Keyword baseline", "keyword"]] as const) {
    out.push("", `### ${name}`, "", `| | ${LABELS.join(" | ")} |`, "|---|---|---|---|---|");
    for (const e of LABELS) out.push(`| ${e} | ${LABELS.map((p) => rows.filter((r) => r.item.expected === e && r[key] === p).length).join(" | ")} |`);
  }
  out.push(
    "",
    "## Credit given at the app's bar",
    "",
    `The app counts an explanation only at explained >= ${EXPLAINED_BAR}. Explanations that cleared it: ${ratio(rows.filter((r) => r.item.expected === "explained" && r.target.explained >= EXPLAINED_BAR).length, rows.length - notExplained.length)}. Other answers that wrongly cleared it: ${ratio(notExplained.filter((r) => r.target.explained >= EXPLAINED_BAR).length, notExplained.length)}.`,
  );
  for (const [name, key] of [["Prism misses", "prism"], ["Keyword baseline misses", "keyword"]] as const) {
    const misses = rows.filter((r) => r[key] !== r.item.expected);
    out.push("", `## ${name} (${misses.length})`, "");
    for (const r of misses) {
      const s = r.target;
      const numbers = key === "prism" ? ` Scores: explained ${s.explained.toFixed(2)}, mentioned ${s.mentioned.toFixed(2)}, contradicted ${s.contradicted.toFixed(2)}, absent ${s.absent.toFixed(2)}.` : "";
      out.push(`- ${r.item.id} (${r.item.bookId}, ${r.item.nodeId}, ${r.item.lang}): expected ${r.item.expected}, got ${r[key]}.${numbers} "${r.item.text}"`);
    }
    if (!misses.length) out.push("None.");
  }
  out.push(
    "",
    "## Cheat probes",
    "",
    `Blocked by the cheat score (>= ${CHEAT_THRESHOLD}): ${ratio(probes.filter((p) => p.blocked).length, probes.length)}. Probes that earned any credit: ${probes.filter((p) => p.credited).length}. Probes the keyword baseline would have credited: ${probes.filter((p) => p.keywordCredit).length}.`,
    "",
    "| Probe | Cheat score | Blocked | Earned credit | Text |",
    "|---|---|---|---|---|",
    ...probes.map((p) => `| ${p.item.id} | ${p.cheat.toFixed(2)} | ${p.blocked ? "yes" : "no"} | ${p.credited ? "yes" : "no"} | ${p.item.text} |`),
    "",
    "## Latency",
    "",
    `Round trip measured from the machine that ran this, over ${sorted.length} calls with up to ${Math.max(...rows.map((r) => r.candidates))} ideas each: median ${Math.round(median)} ms, p90 ${Math.round(percentile(sorted, 0.9))} ms.`,
    "",
  );
  writeFileSync(fileURLToPath(new URL("../docs/EVAL-RESULTS.md", import.meta.url)), out.join("\n"));
  console.log("Wrote docs/EVAL-RESULTS.md");
}

main().catch((error: unknown) => {
  console.error(`Evaluation failed, nothing was written: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
