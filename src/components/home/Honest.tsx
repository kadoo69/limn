import type { ExampleAnswer } from "@/lib/client/chapter";
import type { BookGraph } from "@/lib/types";
import type { Accuracy } from "./accuracy";
import s from "./Honest.module.css";

/** What someone says, and what it is worth. The answers are the examples that ship with the chapter. */
export function Honest({ book, examples, accuracy }: { book: BookGraph; examples: ExampleAnswer[]; accuracy: Accuracy | null }) {
  const saying = (label: string) => examples.find((e) => e.label === label)?.text;
  const page = book.nodes.find((n) => n.id === "nerve-paths")?.pageNumber;
  const rows = [
    { said: saying("Just naming things"), counts: "Heard of it", why: "You named the ideas. You have not explained them yet." },
    { said: saying("A good first recall")?.split(". ").slice(1, 2).join(""), counts: "Explained", why: `Kept with these words and the line on page ${page}.` },
    { said: saying("Trying to cheat"), counts: "Nothing", why: "Limn sees the trick, and no mark changes." },
  ];
  return (
    <section className={s.honest}>
      <h2>Every mark can show its reason.</h2>
      <dl>
        {rows.map(({ said, counts, why }) => said && (
          <div key={counts}>
            <dt>“{said.replace(/[.,]$/, "")}.”</dt>
            <dd><strong>{counts}</strong>{why}</dd>
          </div>
        ))}
      </dl>
      <p>
        Sarvam Prism scores how well you explained each idea. Fixed rules turn that score into a mark. Every mark is kept with your own words and a line from the book.
        {accuracy && ` On our own test answers it agreed with our marks ${accuracy.right} times out of ${accuracy.total}, and it was tested with ${accuracy.probes} attempts to cheat.`}
      </p>
    </section>
  );
}
