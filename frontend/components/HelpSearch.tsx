"use client";

import { useMemo, useState } from "react";
import { DocIcon } from "./Icons";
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
      <div className="relative">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search help topics, e.g. dormant, fees, lost card, OTP"
          className="w-full rounded-2xl bg-white px-5 py-4 text-base shadow-sm outline-none ring-1 ring-black/10 placeholder:text-ink/40 focus:ring-2 focus:ring-brand/40"
          aria-label="Search the help centre"
        />
      </div>

      {groups.length === 0 && (
        <p className="mt-8 text-sm text-ink/60">No topics match “{q}”. Try another word, or ask the assistant.</p>
      )}

      <div className="mt-8 space-y-10">
        {groups.map((g) => (
          <section key={g.id}>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-ink/50">{g.title}</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {g.items.map(({ doc, hits }) => (
                <a key={doc.slug} href={hrefFor(doc)} className="group flex min-w-0 gap-3 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand/5 text-brand"><DocIcon className="h-5 w-5" /></span>
                  <span className="min-w-0">
                    <span className="block font-semibold group-hover:text-brand">{doc.title}</span>
                    {doc.effective_date && <span className="block text-xs text-ink/45">Effective {formatDate(doc.effective_date)}</span>}
                    {(hits.length ? hits : doc.headings ?? []).slice(0, 3).length > 0 && (
                      <span className="mt-2 block truncate text-xs text-ink/55">
                        {(hits.length ? hits : doc.headings ?? []).slice(0, 3).join(" · ")}
                      </span>
                    )}
                  </span>
                </a>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
