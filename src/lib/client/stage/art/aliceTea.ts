import { place } from "../cut";
import type { StageDef } from "../stageTypes";
import { alice, dormouse, dormouseInPot, hare, hatter } from "./alicePeople";
import {
  armChair, door, doorTree, duskSky, emblemHat, emptyChairs, farWood, hareHouse, hills, lateSky, nearWood, table, teaFront, teaThings, teaTree, watch, woodFront,
} from "./alicePlaces";

export const ALICE_TEA: StageDef = {
  cloth: ["l5", "l4", 0.55],
  emblem: emblemHat(),
  popUps: [
    {
      layers: [
        { pieces: lateSky(), z: -44 }, { pieces: hills(), z: -37 }, { pieces: place(hareHouse(), 6, 0, 0.9), z: -30 }, { pieces: [...teaTree(), ...watch(19, 45)], z: -22 },
        { pieces: emptyChairs(), z: -8 }, { pieces: table(), z: 13 }, { pieces: teaThings(), z: 17 }, { pieces: teaFront(), z: 40 },
      ],
      stands: [
        { id: "chair", pieces: armChair(), x: 67, z: -15, scale: 0.98 },
        { id: "hare", role: "hare", pieces: place(hare(), -48, 0), x: -72, z: -12, scale: 0.62, arm: { at: [-7, 45], swing: 16 } },
        { id: "dormouse", role: "dormouse", pieces: place(dormouse(), -50, 0), x: -45, z: -6, scale: 0.62 },
        { id: "hatter", role: "hatter", pieces: place(hatter(), -48, 0), x: -18, z: -5, scale: 0.64, arm: { at: [-8, 50], swing: 16 } },
        { id: "alice", role: "alice", pieces: place(alice(), -50, 0), x: 65, z: -10, scale: 0.6, flip: true, arm: { at: [-5, 58], swing: 26 } },
        { id: "teapot", pieces: dormouseInPot(), x: -46, z: 19, y: 23, scale: 0.7, folded: true },
      ],
    },
    {
      layers: [{ pieces: duskSky(), z: -44 }, { pieces: place(farWood(), 0, 0, 0.92), z: -36 }, { pieces: place(nearWood(), 0, 0, 0.92), z: -24 }, { pieces: place(doorTree(), 38, 0, 0.9), z: -12 }, { pieces: woodFront(), z: 40 }],
      stands: [
        { id: "door", pieces: door(), x: 38, z: -8, scale: 0.9 },
        { id: "alice-walks", role: "alice", pieces: place(alice(), -50, 0), x: -18, z: 14, scale: 0.56, arm: { at: [-5, 58], swing: 40 } },
      ],
    },
  ],
  cues: {
    tea: { page: 0, mood: "day" },
    late: { mood: "gold" },
    leave: { fold: ["alice"] },
    teapot: { fold: ["dormouse"], raise: ["teapot"] },
    wood: { page: 1, mood: "dusk" },
    door: { fold: ["door"], mood: "gold" },
  },
};
