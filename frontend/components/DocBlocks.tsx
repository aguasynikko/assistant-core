import Inline from "./Inline";
import type { Block } from "@/lib/content";

// Renders a document's blocks (from the backend) as a readable page.
export default function DocBlocks({ blocks }: { blocks: Block[] }) {
  return (
    <div className="space-y-4 text-[15px] leading-relaxed text-ink/85">
      {blocks.map((b, i) => {
        switch (b.type) {
          case "heading":
            return b.level <= 2 ? (
              <h2 key={i} id={b.id} className="scroll-mt-28 pt-6 text-xl font-bold tracking-tight text-ink first:pt-0">{b.text}</h2>
            ) : (
              <h3 key={i} id={b.id} className="scroll-mt-28 pt-2 font-semibold text-ink">{b.text}</h3>
            );
          case "paragraph":
            return <p key={i}><Inline text={b.text} /></p>;
          case "note":
            return (
              <p key={i} className="rounded-xl bg-accent/10 px-4 py-3 text-sm ring-1 ring-accent/30"><Inline text={b.text} /></p>
            );
          case "list": {
            const Tag = b.ordered ? "ol" : "ul";
            return (
              <Tag key={i} className={`space-y-1.5 pl-6 ${b.ordered ? "list-decimal" : "list-disc"} marker:text-ink/40`}>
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
          case "table":
            return (
              <div key={i} className="overflow-x-auto rounded-xl ring-1 ring-black/10">
                <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
                  <thead className="bg-brand text-brand-contrast">
                    <tr>{b.header.map((h, j) => <th key={j} className="px-4 py-2.5 font-semibold"><Inline text={h} /></th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-black/5 bg-white">
                    {b.rows.map((r, j) => (
                      <tr key={j} className="even:bg-surface/60">
                        {r.map((c, k) => <td key={k} className="px-4 py-2.5 align-top"><Inline text={c} /></td>)}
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
