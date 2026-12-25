import { Fragment, memo, type CSSProperties } from "react";
import type { SceneCitadel, SceneRoom, SceneTower } from "@/lib/citadel/types";
import { front, gate, openBook, pond, ribbon, terrace, tree } from "./grounds";
import { passage, steps, winding } from "./joins";
import { Lantern, PITCH } from "./lanterns";
import { COVER, PAGE, WALL, WINDOW, type Place, type TowerPlace } from "./layout";
import { objectOf } from "./objects";
import { opening, type Head } from "./openings";
import { recipeOf } from "./recipes";
import { ROOFS } from "./roofs";
import s from "./Building.module.css";
import { ink, n, type Cut } from "./tones";

/** What a window looks like from outside. */
export type Light = "shut" | "empty" | "out" | "dim" | "bright";
export function lightOf({ open, object, lamps, read }: SceneRoom): Light {
  if (!open) return "shut";
  if (read) return "bright";
  // A friend's lantern may hang here already. The window itself waits for the reader.
  if (!object) return "empty";
  return lamps.some((l) => l.lit === "bright") ? "bright" : lamps.some((l) => l.lit === "dim") ? "dim" : "out";
}
/** How many people the citadel belongs to. Everyone keeps the same place under every window. */
export const peopleOf = ({ towers }: SceneCitadel) => Math.max(1, ...towers.flatMap((t) => t.rooms.flatMap((r) => r.lamps.map((l) => l.tint + 1))));

const Cuts = ({ cuts }: { cuts: readonly Cut[] }) => cuts.map(([tone, d], i) => <path key={i} fill={ink(tone)} d={d} />);

/** The size of an object in its window, against the square of 96 it is drawn in. */
const FIT = 0.82;
export const standing = (x: number, sill: number) => `translate(${n(x - 48 * FIT)} ${n(sill - 88 * FIT)}) scale(${FIT})`;
/** The wall is a sheet with holes in it, so it throws a shadow on what stands behind. Two holes laid over each other leave only that sliver. */
export const recess = (head: Head, x: number, sill: number) => opening(head, x, sill) + opening(head, x + 6, sill + 8);

function Shutters({ head, x, sill }: { head: Head; x: number; sill: number }) {
  const slats = [18, 32, 46, 60, 74].map((up) => `M${n(x - 42)} ${n(sill - up)}h34v5h-34ZM${n(x + 8)} ${n(sill - up)}h34v5h-34Z`).join("");
  return <><path fill="var(--w-shut)" d={opening(head, x, sill)} /><path fill={ink("fold")} d={`${slats}M${n(x - 1.500)} ${sill}V${n(sill - WINDOW.h)}h3V${sill}Z`} /></>;
}

/** The windows of one tower from far away: one shape for each kind of light. */
function FarWindows({ rooms, at: { x, sills }, head }: { rooms: SceneRoom[]; at: TowerPlace; head: Head }) {
  const lights = rooms.map(lightOf);
  return (
    <>
      {(["shut", "empty", "out", "dim"] as const).filter((light) => lights.includes(light)).map((light) => <path key={light} className={s.pane} data-light={light} d={sills.filter((_, i) => lights[i] === light).map((sill) => opening(head, x, sill)).join("")} />)}
      {/* The light falls off toward the edge of each window, so these are drawn one by one. */}
      {rooms.map((room, i) => lights[i] === "bright" && <path key={room.nodeId} className={s.pane} data-light="bright" d={opening(head, x, sills[i])} />)}
      <path fill={ink("cast")} fillRule="evenodd" d={sills.map((sill) => recess(head, x, sill)).join("")} />
    </>
  );
}

interface TowerProps { bookId: string; tower: SceneTower; place: Place; at: TowerPlace; near: boolean; people: number; over?: string | null; taken?: string | null }

/** One tower. Near, every object and lantern is there. From far away only the light in the windows is. */
function DrawnTower({ bookId, tower: { rooms }, place, at, near, people, over, taken }: TowerProps) {
  const { x, eave, foot, sills, index } = at;
  const recipe = recipeOf(bookId);
  // Counted from the outside in, so that the two sides are always the same.
  const inward = Math.min(index, place.towers.length - 1 - index);
  const wall = recipe.walls[inward % recipe.walls.length];
  const [l, r] = [x - WALL / 2, x + WALL / 2];
  const holes = sills.map((sill) => opening(recipe.head, x, sill)).join("");
  const strips = (dy: number, h: number, half: number) => sills.map((sill) => `M${n(x - half)} ${n(sill + dy)}h${half * 2}v${h}h${-half * 2}Z`).join("");
  return (
    <>
      <path fill={ink("cast")} d={`M${l - 8} ${n(eave + 16)}H${l + 4}V${n(foot + 4)}H${l - 8}Z`} />
      {!near && <FarWindows rooms={rooms} at={at} head={recipe.head} />}
      {near && rooms.map((room, i) => {
        const light = lightOf(room);
        const thing = objectOf(room.object);
        if (light === "shut") return <Shutters key={room.nodeId} head={recipe.head} x={x} sill={sills[i]} />;
        return (
          <Fragment key={room.nodeId}>
            <path className={s.pane} data-light={light} d={opening(recipe.head, x, sills[i])} />
            {thing && <g className={s.thing} data-light={light} data-over={over === room.nodeId} data-taken={taken === room.nodeId}><g transform={standing(x, sills[i])}>{thing.art}</g></g>}
            <path fill={ink("cast")} fillRule="evenodd" d={recess(recipe.head, x, sills[i])} />
          </Fragment>
        );
      })}
      <path fill={ink(wall)} fillRule="evenodd" d={`M${l} ${n(foot + 4)}V${n(eave)}H${r}V${n(foot + 4)}Z${holes}`} />
      {/* The wall is folded: the left side turns to the light and the right side away from it. */}
      <path fill={ink("fold")} d={`M${r - 26} ${n(foot + 4)}V${n(eave)}H${r}V${n(foot + 4)}ZM${l} ${n(eave)}H${r}V${n(eave + 13)}H${l}Z${strips(12, 5, WALL / 2)}`} />
      <path fill={ink(recipe.trim)} fillRule="evenodd" d={sills.map((sill) => opening(recipe.head, x, sill, 7)).join("") + holes} />
      <path fill={ink(recipe.trim)} d={strips(0, 9, 63) + strips(7, 5, WALL / 2)} />
      {place.stairs.filter((stair) => stair.tower === index).map((stair, i) => <Cuts key={i} cuts={winding(stair, at)} />)}
      {rooms.map((room, i) => {
        const light = lightOf(room);
        return (light === "bright" || light === "dim") && <path key={room.nodeId} className={s.halo} data-light={light} style={{ "--at": index * 4 + i } as CSSProperties} fill="url(#citadel-halo)" fillRule="evenodd" d={`M${x - 170} ${n(sills[i] - 224)}h340v340h-340Z${opening(recipe.head, x, sills[i])}`} />;
      })}
      {near && rooms.map((room, i) => room.open && room.lamps.map((lamp) => <Lantern key={`${room.nodeId}${lamp.tint}`} x={x + (lamp.tint - (people - 1) / 2) * PITCH} y={sills[i] + 9} {...lamp} />))}
      <g transform={`translate(${n(x)} ${n(eave)})`}><Cuts cuts={ROOFS[recipe.roofs[inward % recipe.roofs.length]](recipe.top, recipe.trim, wall)} /></g>
    </>
  );
}

/** Only what the readers put into one tower: the objects in its windows and the lanterns under them. The rest is seen in depth behind it. */
export const Things = memo(function Things({ tower: { rooms }, at: { x, sills, index }, people, over, taken, chosen }: Pick<TowerProps, "tower" | "at" | "people" | "over" | "taken"> & { chosen: string | null }) {
  return rooms.map((room, i) => {
    const thing = objectOf(room.object);
    return (
      <g key={room.nodeId} className={s.held} data-away={chosen !== null && chosen !== room.nodeId}>
        {thing && <g className={s.thing} data-light={lightOf(room)} data-over={over === room.nodeId} data-taken={taken === room.nodeId}><g className={s.set} style={{ "--at": index + i } as CSSProperties}><g transform={standing(x, sills[i])}>{thing.art}</g></g></g>}
        {room.open && room.lamps.map((lamp) => <Lantern key={lamp.tint} x={x + (lamp.tint - (people - 1) / 2) * PITCH} y={sills[i] + 9} {...lamp} />)}
      </g>
    );
  });
}, (a, b) => a.at === b.at && a.people === b.people && a.over === b.over && a.taken === b.taken && a.chosen === b.chosen && JSON.stringify(a.tower) === JSON.stringify(b.tower));

/** Drawn again only when something in it has changed, so that a lamp in one tower costs nothing in the others. */
export const Tower = memo(DrawnTower, (a, b) => a.place === b.place && a.at === b.at && a.near === b.near && a.people === b.people && a.over === b.over && a.taken === b.taken && JSON.stringify(a.tower) === JSON.stringify(b.tower));

/** The light of a lit window on the paper round it. One definition serves every window. */
export const Glow = () => (
  <defs>
    <radialGradient id="citadel-under"><stop offset="0.6" stopColor="var(--under)" /><stop offset="1" stopColor="var(--under)" stopOpacity="0" /></radialGradient>
    <linearGradient id="citadel-gutter"><stop offset="0.38" stopColor="var(--under)" stopOpacity="0" /><stop offset="0.47" stopColor="var(--under)" stopOpacity="0.3" /><stop offset="0.5" stopColor="var(--under)" /><stop offset="0.53" stopColor="var(--under)" stopOpacity="0.3" /><stop offset="0.62" stopColor="var(--under)" stopOpacity="0" /></linearGradient>
    <radialGradient id="citadel-pane" cy="0.62" r="0.72"><stop offset="0" stopColor="#fff3d9" /><stop offset="0.45" stopColor="#ffd59a" /><stop offset="1" stopColor="#f58a42" /></radialGradient>
    <radialGradient id="citadel-air"><stop offset="0" stopColor="#c8592a" stopOpacity="0.42" /><stop offset="0.5" stopColor="#9c4321" stopOpacity="0.2" /><stop offset="1" stopColor="#9c4321" stopOpacity="0" /></radialGradient>
    <radialGradient id="citadel-halo"><stop offset="0" stopColor="#ff9a55" stopOpacity="0.62" /><stop offset="0.32" stopColor="#f5803f" stopOpacity="0.3" /><stop offset="0.66" stopColor="#e0662c" stopOpacity="0.09" /><stop offset="1" stopColor="#e0662c" stopOpacity="0" /></radialGradient>
  </defs>
);

interface Sheets { bookId: string; place: Place }

/** The open book, and what lies flat on it. */
export const Ground = memo(function Ground({ bookId, place }: Sheets) {
  const book = openBook(place);
  const { ground, wall: [from, to] } = place;
  return (
    <>
      <ellipse className={s.under} cx={place.w / 2} cy={ground + PAGE + COVER - 4} rx={place.w / 2 + 44} ry="34" fill="url(#citadel-under)" />
      <path fill="var(--cover)" d={book.cover} /><path fill="var(--page-edge)" d={book.edges} /><path fill="none" stroke="var(--page-line)" strokeWidth="1" d={book.layers} />
      <path fill="var(--page)" d={book.pages} /><path fill="url(#citadel-gutter)" d={book.pages} />
      <path fill="none" stroke="var(--page-line)" strokeWidth="2" strokeDasharray="19 4 31 4 12 4 25 4 38 4" d={book.print} />
      <path className={s.floor} d={`M${from - 20} ${ground + 52}C${from + 60} ${ground + 66} ${to - 60} ${ground + 66} ${to + 20} ${ground + 52}L${to - 10} ${ground - 14}H${from + 10}Z`} />
      {recipeOf(bookId).water && <Cuts cuts={pond(place)} />}
    </>
  );
});

/** What stands behind the towers: the wall that joins them, or a low hill, and the bridges that pass behind. */
export const Back = memo(function Back({ bookId, place }: Sheets) {
  const recipe = recipeOf(bookId);
  const { ground, wall: [from, to] } = place;
  const soft = recipe.front === "fence" || recipe.front === "rails";
  const top = ground - 128;
  return (
    <>
      {recipe.tree && [from - 2, to + 2].flatMap((x, i) => {
        const [reach, out] = [Math.min(1, (from - 20) / 90), i ? 1 : -1];
        return [<Cuts key={`far${x}`} cuts={tree(recipe.tree!, x + out * 34 * reach, ground + 8, 150 + 60 * reach)} />, <Cuts key={x} cuts={tree(recipe.tree!, x, ground + 18, 190 + 90 * reach)} />];
      })}
      {soft
        ? <path fill={ink("straw")} d={`M${from} ${ground + 30}C${from + 120} ${top + 20} ${to - 120} ${top + 20} ${to} ${ground + 30}Z`} />
        : <><path fill={ink("straw")} d={`M${from + 24} ${ground + 30}V${top}H${to - 24}V${ground + 30}Z`} /><path fill={ink("clay")} d={`M${from + 18} ${top - 6}H${to - 18}V${top + 3}H${from + 18}Z`} /></>}
      {place.bridges.map((run, i) => <path key={i} fill={ink("clay")} fillRule="evenodd" d={passage(run)} />)}
    </>
  );
});

/** The stairs between towers. They end behind the walls they lead to. */
export const Between = memo(function Between({ place }: { place: Place }) { return <Cuts cuts={place.flights.map(steps)} />; });

/** What stands in front: the terraces, the wall, the gate, and the ribbon that comes out of it. */
export const Front = memo(function Front({ bookId, place }: Sheets) {
  return (
    <>
      {place.terraces.map((t) => <Cuts key={t[0]} cuts={terrace(t, place.ground)} />)}
      <Cuts cuts={front(recipeOf(bookId).front, place)} /><path fill="var(--ribbon)" d={ribbon(place)} /><Cuts cuts={gate(place)} />
    </>
  );
});

/** The whole building as one still picture, for when it is seen from far away. */
export function Still({ scene, place }: { scene: SceneCitadel; place: Place }) {
  return (
    <>
      <Ground bookId={scene.bookId} place={place} /><Back bookId={scene.bookId} place={place} /><Between place={place} />
      {place.towers.map((at) => <Tower key={at.index} bookId={scene.bookId} tower={scene.towers[at.index]} place={place} at={at} near={false} people={1} />)}
      <Front bookId={scene.bookId} place={place} />
    </>
  );
}
