import type { PalaceBook } from "@/lib/citadel/book";
import { nodeIdsOf, sceneOf } from "@/lib/citadel/rooms";
import type { Friend, Light, Rooms, SceneCitadel } from "@/lib/citadel/types";

// Made up, so that somebody can see a finished palace before they have one. It is only shown at /palace/example, which always says so, and nothing here is ever saved.

/** One person's rooms in one book: an object and a few words for each idea. */
type Said = Record<string, [object: string, words: string]>;

const SENECA: { you: Said; Mira: Said; Leo: Said } = {
  you: {
    "we-waste-it": ["jug", "My whole Sunday ran out like this. Nobody took it. I left the jug lying on its side."],
    "long-enough-if-used": ["compass", "The road is long enough. I just never look which way I am going."],
    "busy-for-others": ["knot", "Every string on my desk is tied to somebody else's hand."],
    "guarding-money-not-time": ["scales", "I compare prices for an hour to save a coin."],
    "as-if-immortal": ["mask", "I say \"some day\" with the face of someone who has a thousand years."],
    "retirement-comes-late": ["door", "Grandfather kept his travel books for later. The door opened when he could not walk."],
    "waiting-loses-today": ["anchor", "Waiting for Friday holds me down from Monday on."],
    "old-age-unnoticed": ["boat", "You only see that the boat has moved when you look at the shore."],
    "time-seems-free": ["feather", "It weighs nothing in the hand, so I drop it."],
    "no-year-returns": ["hourglass", "You can turn the glass over. Not this one."],
    "books-lengthen-life": ["ladder", "Someone already climbed for eighty years, and hands me the ladder."],
    "choose-your-forebears": ["seed", "I did not pick my family, but I can pick whose garden I grow in."],
  },
  Mira: {
    "we-waste-it": ["spool", "Thread on the floor. A little comes loose every day and I never sew with it."],
    "long-enough-if-used": ["key", "The house was always big enough. I lived in the hall."],
    "busy-for-others": ["bell", "Whoever rings, I run."],
    "guarding-money-not-time": ["crown", "We lock up the crown and leave the king outside."],
    "as-if-immortal": ["kite", "A kite forgets there is a string."],
    "retirement-comes-late": ["boat", "Buying the boat in the week the sea is gone."],
    "waiting-loses-today": ["bridge", "I stand on the bridge all day and look at the other side."],
    "old-age-unnoticed": ["wheel", "The wheel turns so evenly that I took it for standing still."],
    "time-seems-free": ["shell", "Children give shells away. Then the summer is over."],
    "no-year-returns": ["feather", "Try to put it back on the bird."],
    "books-lengthen-life": ["lantern", "Their lamp still burns, and I may read by it."],
    "choose-your-forebears": ["nest", "A cuckoo is allowed to choose, for once."],
  },
  Leo: {
    "we-waste-it": ["hourglass", "It is not that there is little sand. There is a hole."],
    "long-enough-if-used": ["boat", "A small boat gets far if somebody steers."],
    "busy-for-others": ["mask", "I play so many parts that nobody is at home."],
    "guarding-money-not-time": ["key", "Three locks on the bicycle, none on the evening."],
    "as-if-immortal": ["crown", "Every king thought he was the exception."],
    "waiting-loses-today": ["door", "I sit in front of an open door and wait for it to open."],
    "old-age-unnoticed": ["mirror", "One morning my father looked back at me."],
    "time-seems-free": ["jug", "Tap water. Until there is none."],
    "books-lengthen-life": ["bridge", "Two thousand years, and it still carries me."],
  },
};

const JAMES: { you: Said; Ana: Said } = {
  you: {
    plasticity: ["jug", "Soft enough to be shaped, firm enough to stay a jug."],
    "nerve-paths": ["bridge", "The second crossing is always shorter."],
    "new-path": ["door", "The road was closed once, and now I like the other way better."],
    simplifies: ["feather", "Tying my shoes used to take my whole head."],
    "need-for-habit": ["nest", "Birds just know. I had to learn even how to use a spoon."],
    attention: ["key", "One turn, and the whole morning runs without me."],
    "sensation-cue": ["bell", "Each step rings for the next one."],
    "free-mind": ["kite", "My hands wash up, and the rest of me is flying."],
    "set-early": ["anchor", "At thirty the plaster is dry. I have four years left."],
    "fly-wheel": ["wheel", "Nobody pushes it any more, and it carries us all."],
    ally: ["compass", "Teach it north once, and then trust it."],
    "strong-start": ["boat", "Push off hard, or you drift back to the bank."],
    "no-exception": ["spool", "One evening off, and I was winding for a week."],
    "act-on-resolve": ["seed", "A good plan in the pocket never grew."],
    "wasted-feeling": ["mask", "I cried at the film and did not call her."],
  },
  Ana: {
    plasticity: ["shell", "It grew round something soft, and kept the shape."],
    "nerve-paths": ["wheel", "The cart finds the old ruts by itself."],
    simplifies: ["ladder", "I stopped counting the rungs."],
    attention: ["spool", "Pull the end, and the rest follows."],
    "sensation-cue": ["knot", "Each loop tells the hand where the next one goes."],
    "free-mind": ["boat", "Once you can sail, you can look at the birds."],
    "set-early": ["bell", "It was cast once. It can only ring its own note."],
    "fly-wheel": ["crown", "This is how the crown stays on without anyone holding it."],
    "strong-start": ["key", "Turn it all the way, or it does not catch."],
    "no-exception": ["jug", "One crack is enough."],
    "act-on-resolve": ["bridge", "Half a bridge is no use to anyone."],
  },
};

const WRITTEN: Record<string, { you: Said } & Record<string, Said>> = { "seneca-shortness-of-life": SENECA, "william-james-habit": JAMES };
/** Most lamps burn, and some are low, as they would be after a few weeks. */
const LAMPS: Light[] = ["bright", "bright", "bright", "dim", "bright", "bright", "bright", "bright", "dim", "bright", "bright"];

const roomsOf = (said: Said): Rooms => Object.fromEntries(Object.entries(said).map(([id, [object, words]]) => [id, { object, words }]));

export interface ExampleBook { book: PalaceBook; scene: SceneCitadel; mine: Rooms; friends: Pick<Friend, "name" | "tint" | "rooms">[] }

/** One book as it stands in the example. answered: what was said on a walk through it, which lasts until the page is left. */
export function exampleBook(book: PalaceBook, order: number, answered: Record<string, boolean>): ExampleBook {
  const { plan, ideas } = book;
  // In a story there is nothing to put into a window. All of it has been read.
  if (plan.kind === "story") return { book, scene: sceneOf(plan, { passed: nodeIdsOf(plan), rooms: {}, lamps: {} }, 0, [], 0), mine: {}, friends: [] };
  const { you, ...others } = WRITTEN[plan.bookId] ?? { you: null };
  const mine = you ? roomsOf(you) : Object.fromEntries(nodeIdsOf(plan).flatMap((id) => { const { object, why } = ideas[id]; return object && why ? [[id, { object, words: why }]] : []; }));
  const friends = Object.entries(others as Record<string, Said>).map(([name, said], i) => ({ name, tint: i + 1, rooms: roomsOf(said) }));
  let at = order * 4;
  const scene: SceneCitadel = {
    ...plan,
    towers: plan.towers.map((tower) => ({
      ...tower,
      rooms: tower.rooms.map((room) => {
        at += 1;
        const own: Light = room.nodeId in answered ? (answered[room.nodeId] ? "bright" : "dim") : LAMPS[at % LAMPS.length];
        return {
          ...room, open: true, object: mine[room.nodeId]?.object ?? null,
          lamps: [{ tint: 0, lit: own }, ...friends.map((f): { tint: number; lit: Light } => ({ tint: f.tint, lit: f.rooms[room.nodeId] ? LAMPS[(at + f.tint * 3) % LAMPS.length] : "out" }))],
        };
      }),
    })),
  };
  return { book, scene, mine, friends };
}
