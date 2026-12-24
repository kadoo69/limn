import { fillOf, pathOf, type Piece } from "@/lib/client/stage/cut";
import type { StageProps } from "./Stage3D";
import s from "./stage.module.css";

const Cut = ({ pieces }: { pieces: Piece[] }) =>
  [...pieces].sort((a, b) => (a.over ?? 0) - (b.over ?? 0)).map((p, i) => <path key={i} d={pathOf([...p.cut, ...(p.holes ?? [])])} fillRule={p.holes ? "evenodd" : "nonzero"} fill={fillOf(p.tint)} />);

/** What stands further back stands a little higher on the page. */
const rise = (z: number) => (44 - z) * 0.2;

/** The same cut paper laid flat, for a browser that cannot show it in depth. */
export function FlatStage({ def, state, speaker, open }: StageProps) {
  const popUp = def.popUps[state.page];
  const things = [
    ...popUp.layers.map((layer) => ({ z: layer.z, layer, stand: null })),
    ...popUp.stands.filter((stand) => state.up.has(stand.id)).map((stand) => ({ z: stand.z, layer: null, stand })),
  ].sort((a, b) => a.z - b.z);
  return (
    <svg className={s.flat} data-open={open} viewBox="-112 -112 224 116" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <g key={state.page} className={s.flatPage}>
        {things.map(({ z, layer, stand }, i) =>
          layer ? (
            <g key={i} className={s.flatSheet} transform={`translate(0 ${-rise(z)}) scale(1 -1)`}><Cut pieces={layer.pieces} /></g>
          ) : (
            <g key={stand.id} className={s.flatSheet} data-speaking={stand.role !== undefined && stand.role === speaker}>
              <g transform={`translate(${stand.x} ${-rise(z) - (stand.y ?? 0)}) scale(${(stand.scale ?? 1) * (stand.flip ? -1 : 1)} ${-(stand.scale ?? 1)})`}><Cut pieces={stand.pieces} /></g>
            </g>
          ),
        )}
      </g>
    </svg>
  );
}
