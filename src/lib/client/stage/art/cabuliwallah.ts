import { place } from "../cut";
import type { StageDef } from "../stageTypes";
import { bride, father, handprint, mini, parbati, rahmunBack, rahmunHome, rahmunWithBag, rahmunWithHand } from "./cabulPeople";
import {
  autumnSky, canopy, caravan, courtFront, courtyard, elephant, farPeaks, lane, laneFront, mountainFront, mountainSky, mudHouse, nearPeaks, palm, study, writingTable,
} from "./cabulPlaces";

const shoulder = { at: [-8, 54] as [number, number], swing: 16 };

export const CABULIWALLAH: StageDef = {
  cloth: ["l4", "pen", 0.16],
  // The paper Rahmun carries: a child's hand in ink.
  emblem: handprint(0, -5, 1.7),
  popUps: [
    {
      layers: [
        { pieces: autumnSky(), z: -44 }, { pieces: lane(), z: -36 }, { pieces: palm(), z: -27 }, { pieces: study(), z: -20 }, { pieces: writingTable(), z: 8 }, { pieces: laneFront(), z: 40 },
      ],
      stands: [
        { id: "father", role: "father", pieces: place(father(), -50, 0), x: -66, z: -10, scale: 0.6, arm: { at: [-10, 40], swing: 12 } },
        { id: "mini", role: "mini", pieces: place(mini(), -50, 0), x: -16, z: 20, scale: 0.44, arm: { at: [-4, 58], swing: 34 } },
        { id: "rahmun", role: "rahmun", pieces: place(rahmunWithBag(), -50, 0), x: 40, z: 12, scale: 0.68, flip: true, arm: shoulder, folded: true },
        { id: "elephant", pieces: elephant(), x: 74, z: 28, scale: 0.86, flip: true, folded: true },
      ],
    },
    {
      layers: [
        { pieces: courtyard(), z: -38 }, { pieces: place(canopy(), 0, 0, 0.92), z: -24 }, { pieces: writingTable(), z: 8 }, { pieces: courtFront(), z: 40 },
      ],
      stands: [
        { id: "father-later", role: "father", pieces: place(father(), -50, 0), x: -66, z: -10, scale: 0.6, arm: { at: [-10, 40], swing: 12 } },
        { id: "bride", role: "mini", pieces: place(bride(), -50, 0), x: -18, z: 12, scale: 0.62, arm: { at: [-4, 52], swing: 8 }, folded: true },
        { id: "rahmun-back", role: "rahmun", pieces: place(rahmunBack(), -50, 0), x: 38, z: 14, scale: 0.68, flip: true, arm: shoulder, folded: true },
        { id: "rahmun-hand", role: "rahmun", pieces: place(rahmunWithHand(), -50, 0), x: 38, z: 14, scale: 0.68, flip: true, arm: shoulder, folded: true },
      ],
    },
    {
      layers: [
        { pieces: mountainSky(), z: -44 }, { pieces: farPeaks(), z: -38 }, { pieces: nearPeaks(), z: -30 }, { pieces: caravan(), z: -20 }, { pieces: mudHouse(), z: -10 }, { pieces: mountainFront(), z: 40 },
      ],
      stands: [
        { id: "rahmun-home", role: "rahmun", pieces: place(rahmunHome(), -50, 0), x: -24, z: 14, scale: 0.68, arm: shoulder },
        { id: "parbati", pieces: place(parbati(), -50, 0), x: 34, z: 16, scale: 0.56, flip: true },
      ],
    },
  ],
  cues: {
    study: { page: 0, mood: "day" },
    street: { raise: ["rahmun"] },
    elephant: { raise: ["elephant"] },
    taken: { fold: ["rahmun", "elephant"], mood: "dusk" },
    wedding: { page: 1, mood: "gold" },
    return: { raise: ["rahmun-back"] },
    hand: { fold: ["rahmun-back"], raise: ["rahmun-hand"], mood: "hearth" },
    bride: { raise: ["bride"], mood: "gold" },
    mountains: { page: 2, mood: "dawn" },
  },
};
