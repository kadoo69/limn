import { describe, expect, it } from "vitest";
import { nodeIdsOf, sceneOf } from "@/lib/citadel/rooms";
import { planOf } from "@/lib/citadel/plan";
import { partsOf } from "@/lib/client/sittings";
import { nameOf, nextInStory, openingLine, recapBefore, storyEnds, toldSoFar } from "@/lib/client/story";
import type { BookGraph, ConceptNode, Topic } from "@/lib/types";

const PAGES = [
  "The boat came in at dusk, and nobody on the quay knew whose it was. Marta put down her net.\n\nShe counted the oars twice before she called out.",
  "Old Piet came down the steps with a lamp. He held it up and said nothing for a long time.\n\nIn the bottom of the boat lay a coat that both of them knew.",
  "By morning the whole village had been told. Anders walked up from the ferry, wet to the knees and laughing.\n\nHe asked why everybody was dressed in black.",
];
const LINES = ["nobody on the quay knew whose it was", "Old Piet came down the steps with a lamp", "By morning the whole village had been told"];
const node = (i: number): ConceptNode => ({
  id: `scene-${i + 1}`, title: `Secret ${i + 1}`, summary: "", keyMechanism: "", commonMisconception: "", verbatimPassage: LINES[i], pageNumber: i + 1, grounded: true, depth: 0,
  questions: { open: "", narrower: "", devil: "", fresh: "" },
});
const topic = (i: number, title: string, recap?: string): Topic => ({ id: `t${i + 1}`, title, question: "", fromBook: false, page: i + 1, nodeIds: [`scene-${i + 1}`], ...(recap && { recap }) });
const story: BookGraph = {
  id: "quay", title: "The Quay", chapter: "The Quay", sourceType: "text", mapAuthor: "a test", language: "en-IN", kind: "story", edges: [], droppedUngroundedCount: 0,
  pages: PAGES.map((text, i) => ({ page: i + 1, text })), nodes: [node(0), node(1), node(2)],
  topics: [topic(0, "A strange boat", "A boat came in without a rower."), topic(1, "The drowned man's coat", "They found a coat they knew."), topic(2, "Anders is alive", "Anders came home.")],
  people: [
    { name: "Marta", who: "She mends nets on the quay.", page: 1, passage: "Marta put down her net" },
    { name: "Piet", who: "An old man with a lamp.", page: 2, passage: "Old Piet came down the steps with a lamp" },
    { name: "Anders", who: "He comes up from the ferry.", page: 3, passage: "Anders walked up from the ferry" },
  ],
};
const parts = partsOf(story);
const numbered = (n: number) => `Part ${n}`;
/** Every sentence in the order it is read, with what is passed there. */
const read = (upTo: number) => parts.slice(0, upTo).flatMap((p) => [...storyEnds(story, parts, p.blocks).values()].flat());

describe("what is told of a story", () => {
  it("is nothing before anything has been read", () => {
    expect(toldSoFar(story, parts, [])).toEqual({ recaps: [], people: [] });
    expect(parts.map((p) => nameOf(parts, p, [], numbered))).toEqual(["Part 1", "Part 2", "Part 3"]);
  });

  it("never comes from a page that has not been read", () => {
    for (const upTo of [0, 1, 2, 3]) {
      const passed = read(upTo);
      const { recaps, people } = toldSoFar(story, parts, passed);
      const said = JSON.stringify([recaps.map((r) => r.recap), people.map((m) => m.person), parts.map((p) => nameOf(parts, p, passed, numbered))]);
      for (const [i, t] of story.topics!.entries()) {
        expect(said.includes(t.recap!)).toBe(i < upTo);
        expect(said.includes(t.title)).toBe(i < upTo);
        expect(said.includes(story.people![i].who)).toBe(i < upTo);
      }
    }
  });

  it("knows somebody as soon as their first sentence is read, in the middle of a part", () => {
    const ends = storyEnds(story, parts, parts[0].blocks);
    const at = [...ends].find(([, marks]) => marks.includes("who:Marta"))!;
    expect(at[1]).not.toContain("part:t1");
    expect(toldSoFar(story, parts, at[1])).toMatchObject({ recaps: [], people: [{ person: { name: "Marta" }, at: at[0] }] });
  });

  it("tells whoever comes back only of the part before", () => {
    const told = toldSoFar(story, parts, read(3));
    expect(recapBefore(told, parts, parts[0])).toBeNull();
    expect(recapBefore(told, parts, parts[2])?.recap).toBe("They found a coat they knew.");
  });

  it("works without people and without recaps", () => {
    const bare: BookGraph = { ...story, people: undefined, topics: story.topics!.map((t) => ({ ...t, recap: undefined })) };
    const own = partsOf(bare);
    const passed = [...storyEnds(bare, own, own[0].blocks).values()].flat();
    expect(passed).toEqual(["part:t1", "scene-1"]);
    expect(toldSoFar(bare, own, passed)).toEqual({ recaps: [], people: [] });
  });

  it("goes on at the open part, then at the first one that is left", () => {
    expect(nextInStory(parts, [], null)).toBe(parts[0]);
    expect(nextInStory(parts, read(1), "t1")).toBe(parts[1]);
    expect(nextInStory(parts, read(3), "t3")).toBeNull();
  });

  it("begins with its own first words", () => {
    expect(openingLine(parts)).toBe("The boat came in at dusk, and nobody on the quay knew whose it was.");
  });
});

describe("a story in the palace", () => {
  const plan = planOf(story);

  it("lights a window when its scene has been read, and names nothing before", () => {
    const { towers } = sceneOf(plan, { passed: ["scene-1"], rooms: {}, lamps: {} }, 0, [], 0);
    expect(towers.map((t) => t.title)).toEqual(["A strange boat", "Part 2", "Part 3"]);
    expect(towers.flatMap((t) => t.rooms.map((r) => [r.title, r.read ?? false, r.lamps[0].lit]))).toEqual([["Secret 1", true, "bright"], ["", false, "out"], ["", false, "out"]]);
    expect(JSON.stringify(towers)).not.toMatch(/coat|alive|Secret [23]/);
  });

  it("has a window for every scene that reading can light", () => {
    expect(nodeIdsOf(plan).filter((id) => !read(3).includes(id))).toEqual([]);
  });
});
