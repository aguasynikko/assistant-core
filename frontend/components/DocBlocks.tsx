import Inline from "./Inline";
import type { Block } from "@/lib/content";

// Renders a document's blocks (from the backend) as a readable page.
export default function DocBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="max-w-[72ch] space-y-4 text-base leading-relaxed text-foreground">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            return b.level <= 2 ? (
              <h2 key={i} id={b.id} className="source-target scroll-mt-28 border-b border-border pb-1.5 pt-6 text-xl font-bold text-primary first:pt-0">{b.text}</h2>
            ) : (
              <h3 key={i} id={b.id} className="source-target scroll-mt-28 pt-2 font-semibold text-foreground">{b.text}</h3>
            );
          case "paragraph":
            return <p key={i}><Inline text={b.text} /></p>;
          case "note":
            return (
              <p key={i} className="rounded-[4px] border border-border bg-muted px-4 py-3 text-[15px]"><Inline text={b.text} /></p>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag key={i} className={`space-y-1.5 pl-6 ${b.ordered ? "list-decimal" : "list-disc"} marker:text-muted-foreground`}>
                {b.items.map((it, j) => (
                  <li key={j}>
                    <Inline text={it.text} />
                    {it.children.length > 0 && (
                      <ul className="mt-1 list-[circle] space-y-1 pl-5">
                        {it.children.map((c, k) => <li key={k}><Inline text={c} /></li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </Tag>
            );
          }
          // Tables wrap to fit a phone (at most 3 short columns in the docs); the scroll box is a last resort.
          case "table":
            return (
              <div key={i} className="overflow-x-auto border border-border">
                <table className="num w-full border-collapse text-left text-[15px] [overflow-wrap:break-word]">
                  <thead className="border-b-2 border-primary bg-muted">
                    <tr>{b.header.map((h, j) => <th key={j} scope="col" className="px-3 py-2.5 align-bottom text-sm font-semibold leading-snug text-foreground sm:px-4"><Inline text={h} /></th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-border bg-white">
                    {b.rows.map((r, j) => (
                      <tr key={j}>
                        {r.map((c, k) => <td key={k} className="px-3 py-2.5 align-top first:min-w-[4.75rem] sm:px-4"><Inline text={c} /></td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
