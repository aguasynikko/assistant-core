"use client";

import { useMemo, useState } from "react";
import { ChevronRight, FileText, Search } from "lucide-react";
import { openChat } from "./OpenChatButton";
import { formatDate, HELP_GROUPS, hrefFor, type DocMeta } from "@/lib/content";

// Help centre list with a search box over titles and section headings.
export default function HelpSearch({ docs }: { docs: DocMeta[] }) {
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!query) return docs.map((d) => ({ doc: d, hits: [] as string[] }));
    return docs
      .map((d) => ({ doc: d, hits: (d.headings ?? []).filter((h) => h.toLowerCase().includes(query)) }))
      .filter(({ doc, hits }) => doc.title.toLowerCase().includes(query) || hits.length > 0);
  }, [docs, query]);

  const groups = [...HELP_GROUPS, { id: "products", title: "Products", types: ["product"] }]
    .map((g) => ({ ...g, items: matches.filter((m) => g.types.includes(m.doc.doc_type ?? "general")) }))
    .filter((g) => g.items.length);

  return (
    <div>
      <label htmlFor="help-search" className="block text-sm font-semibold">Search the help centre</label>
      <div className="relative mt-2 max-w-2xl">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
        <input
          id="help-search"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="e.g. dormant, fees, lost card, OTP"
          className="w-full rounded-[4px] border border-border bg-white py-3 pl-11 pr-4 text-base outline-none placeholder:text-muted-foreground focus:border-primary focus:ring-1 focus:ring-primary"
        />
      </div>

      {groups.length === 0 && (
        <p className="mt-8 text-muted-foreground">
          No topics match “{q}”. Try another word, or{" "}
          <button onClick={() => openChat(q)} className="font-semibold text-primary underline underline-offset-2">ask the virtual assistant about “{q}”</button>.
        </p>
      )}

      <div className="mt-10 flex max-w-3xl flex-col gap-10">
        {groups.map((g) => (
          <section key={g.id} aria-labelledby={`group-${g.id}`}>
            <h2 id={`group-${g.id}`} className="border-b-2 border-primary pb-2 text-lg font-bold">{g.title}</h2>
            <div className="divide-y divide-border border-b border-border">
              {g.items.map(({ doc, hits }) => (
                <a key={doc.slug} href={hrefFor(doc)} className="group flex min-w-0 items-start gap-3 bg-white px-4 py-4 hover:bg-muted">
                  <FileText className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-primary group-hover:underline">{doc.title}</span>
                    {doc.effective_date && <span className="num block text-[13px] text-muted-foreground">Effective {formatDate(doc.effective_date)}</span>}
                    {(hits.length ? hits : doc.headings ?? []).slice(0, 3).length > 0 && (
                      <span className="mt-1.5 line-clamp-2 text-[13px] text-muted-foreground">
                        {(hits.length ? hits : doc.headings ?? []).slice(0, 3).join(" · ")}
                      </span>
                    )}
                  </span>
                  <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
