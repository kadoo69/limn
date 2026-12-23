import s from "./Why.module.css";

// Roediger and Karpicke, 2006, Experiment 1: percent of a passage recalled at each delay.
const DELAYS = ["5 minutes", "2 days", "1 week"];
const AGAIN = [81, 54, 42];
const SAID = [75, 68, 56];

const x = (i: number) => 76 + i * 236;
const y = (percent: number) => 50 + (85 - percent) * 9;
const line = (values: number[]) => values.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");

/** Two published findings, with the numbers as printed in the papers. */
export function Why() {
  return (
    <section className={s.why}>
      <div>
        <h2><span>After five minutes, reading twice wins.</span> <span>After a week, remembering wins.</span></h2>
        <p>
          In 2006, 120 students read short passages. Some read them again. Some put the page away and wrote down what they remembered.
          A week later, the ones who had written from memory still knew more.
        </p>
        <p><a href="https://doi.org/10.1111/j.1467-9280.2006.01693.x" target="_blank" rel="noreferrer">Roediger and Karpicke, Psychological Science, 2006</a></p>
        <p>
          In a later study, students either wrote from memory or drew a map of the ideas with the page open. 101 of the 120 did better from memory.
          Before the test, 90 of the 120 had thought the map would work at least as well.
        </p>
        <p><a href="https://doi.org/10.1126/science.1199327" target="_blank" rel="noreferrer">Karpicke and Blunt, Science, 2011</a></p>
      </div>
      <figure>
        <svg viewBox="0 0 780 540" role="img" aria-label="Share of a passage remembered. Read again: 81 percent after 5 minutes, 54 after 2 days, 42 after a week. Said from memory: 75, 68 and 56 percent.">
          {DELAYS.map((d, i) => (
            <g key={d}>
              <path className={s.tick} d={`M${x(i)} 40V482`} />
              <text className={s.delay} x={x(i)} y="520" textAnchor="middle">{d}</text>
            </g>
          ))}
          <path className={s.again} d={line(AGAIN)} />
          <path className={s.said} d={line(SAID)} />
          {AGAIN.map((v, i) => <g key={v}><circle className={s.againDot} cx={x(i)} cy={y(v)} r="5" /><text className={s.value} data-under={i === 1} x={x(i) + (i === 2 ? 16 : 0)} y={y(v) + (i === 0 ? -16 : i === 2 ? 7 : 32)} textAnchor={i === 2 ? "start" : "middle"}>{v}%</text></g>)}
          {SAID.map((v, i) => <g key={v}><circle className={s.saidDot} cx={x(i)} cy={y(v)} r="5" /><text className={s.value} data-under={i === 0} x={x(i) + (i === 2 ? 16 : 0)} y={y(v) + (i === 0 ? 32 : i === 2 ? 7 : -16)} textAnchor={i === 2 ? "start" : "middle"}>{v}%</text></g>)}
          <text className={s.name} x={x(2) + 16} y={y(56) + 30}>From memory</text>
          <text className={s.name} x={x(2) + 16} y={y(42) + 30}>Read again</text>
        </svg>
        <figcaption>Share of the passage remembered</figcaption>
      </figure>
    </section>
  );
}
