import { place } from "../cut";
import type { StageDef, Stand } from "../stageTypes";
import { ameenaSitting, ameenaStanding, hamid, hamidWithTongs, mohsin, shopkeeper, TONGS } from "./idgahPeople";
import {
  bread, counter, dawnSky, fairFront, fairSky, farTown, flags, hangingTongs, house, idgah, neem, stallBack, stallFront, stove, wheel, wheelFrame, wheelSeat, yard,
} from "./idgahPlaces";

const over = (pieces: ReturnType<typeof stove>, by: number) => pieces.map((p) => ({ ...p, over: (p.over ?? 0) + by }));
const home = () => [
  { pieces: dawnSky(), z: -44 }, { pieces: farTown(), z: -35 }, { pieces: neem(), z: -26 }, { pieces: house(), z: -19 }, { pieces: yard(), z: 38 },
];
const fire = (id: string): Stand => ({ id, pieces: [...stove(), ...over(bread(), 3)], x: 1, z: 15, scale: 0.86 });
const walking = { at: [45, 58] as [number, number], swing: 16 };

export const IDGAH: StageDef = {
  cloth: ["pen", "l5", 0.34],
  emblem: place(TONGS, 0, -24, 1).map((p) => ({ ...p, tint: "l1" as const })),
  popUps: [
    {
      layers: home(),
      stands: [
        fire("fire"),
        { id: "ameena", role: "ameena", pieces: place(ameenaSitting(), -45, 0), x: -40, z: 14, scale: 0.68, arm: { at: [2, 36], swing: 10 } },
        { id: "hamid", role: "hamid", pieces: place(hamid(), -52, 0), x: 42, z: 20, scale: 0.44, flip: true, arm: { at: [-7, 58], swing: 34 } },
      ],
    },
    {
      layers: [
        { pieces: fairSky(), z: -44 }, { pieces: idgah(), z: -34 }, { pieces: flags(), z: -9 },
        { pieces: [...stallBack(), ...[34, 45, 71, 82].flatMap((x) => place(hangingTongs(), x, 40.4, 0.5))], z: -8 }, { pieces: over(stallFront(), 2), z: 4 },
        { pieces: counter(), z: 7 }, { pieces: fairFront(), z: 38 },
      ],
      stands: [
        { id: "frame", pieces: wheelFrame(), x: -60, z: -22 },
        { id: "wheel", pieces: wheel(), x: -60, y: 42, z: -19, spin: 9, seats: { pieces: wheelSeat(), count: 8, at: 26.4 } },
        { id: "seller", role: "seller", pieces: place(shopkeeper(), -52, 0), x: 59, z: 1, scale: 0.56, arm: { at: [12, 40], swing: 12 } },
        { id: "mohsin", role: "mohsin", pieces: place(mohsin(), -52, 0), x: -34, z: 20, scale: 0.47, arm: { at: [-7, 58], swing: 14 } },
        { id: "hamid-asks", role: "hamid", pieces: place(hamid(), -52, 0), x: 8, z: 24, scale: 0.44, arm: { at: [-7, 58], swing: 60 } },
        { id: "hamid-tongs", role: "hamid", pieces: place(hamidWithTongs(), -52, 0), x: 8, z: 24, scale: 0.44, flip: true, arm: walking, folded: true },
      ],
    },
    {
      layers: home(),
      stands: [
        fire("late-fire"),
        { id: "ameena-stands", role: "ameena", pieces: place(ameenaStanding(), -50, 0), x: -35, z: 16, scale: 0.7, arm: { at: [6, 60], swing: 12 } },
        { id: "hamid-home", role: "hamid", pieces: place(hamidWithTongs(), -52, 0), x: 33, z: 22, scale: 0.44, flip: true, arm: walking },
      ],
    },
  ],
  cues: {
    dawn: { page: 0, mood: "dawn" },
    fair: { page: 1, mood: "day" },
    tongs: { fold: ["hamid-asks"], raise: ["hamid-tongs"] },
    home: { page: 2, mood: "gold" },
    heart: { mood: "hearth" },
  },
};
