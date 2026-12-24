import { Fragment, type ReactNode } from "react";
import type { Cell, LaidBlock } from "@/lib/client/pageLayout";

interface Props {
  blocks: LaidBlock[];
  /** Draws one run of words. The reading view makes every sentence a thing to choose. */
  cell: (cell: Cell) => ReactNode;
  after?: (block: LaidBlock) => ReactNode;
}

const SHOUTED = /^[^a-z]*[A-Z][^a-z]*$/;

/** The page as the book set it: headings with their rank, lists, and tables with hairline rules. */
export function PageBlocks({ blocks, cell, after }: Props) {
  return blocks.map((block) => (
    <Fragment key={block.key}>
      <Block block={block} cell={cell} />
      {after?.(block)}
    </Fragment>
  ));
}

function Block({ block, cell }: { block: LaidBlock; cell: Props["cell"] }) {
  const only = block.rows[0][0];
  if (block.kind === "heading") {
    const Tag = block.level === 1 ? "h2" : block.level === 2 ? "h3" : "h4";
    return <Tag data-block data-shouted={SHOUTED.test(only.sentences.join(""))}>{cell(only)}</Tag>;
  }
  if (block.kind === "list") return <ul data-block>{block.rows.map(([item]) => <li key={item.key}>{cell(item)}</li>)}</ul>;
  if (block.kind === "table") {
    const [head, ...rest] = block.headerRow ? block.rows : [null, ...block.rows];
    return (
      <div className="page-table" data-block data-few={block.rows[0].length <= 3} tabIndex={0} role="region" aria-label={only.sentences.join("")}>
        <table>
          {head && <thead><tr>{head.map((c) => <th key={c.key} scope="col">{cell(c)}</th>)}</tr></thead>}
          <tbody>
            {rest.map((row) => row && (
              <tr key={row[0]?.key}>
                {row.map((c, i) => (i === 0 ? <th key={c.key} scope="row">{cell(c)}</th> : <td key={c.key}>{cell(c)}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  return <p data-block className={block.kind === "note" ? "page-note" : undefined}>{cell(only)}</p>;
}
