import { ChevronRight } from "lucide-react";
import { slugOf, type DocMeta } from "@/lib/content";
import type { Product } from "@/lib/tenant";

/**
 * A Customer group's products as comparable rows: name, what it is, who it's for and one key figure
 * quoted from the product's own document. The whole row opens the product page (one link, see .row-link).
 */
export default function ProductList({ products, docs }: { products: Product[]; docs: DocMeta[] }) {
  return (
    <ul className="divide-y divide-border border-y border-border bg-white">
      {products.map((p) => {
        const href = `/products/${slugOf(p.doc)}${p.section ? `#${p.section}` : ""}`;
        const figure = docs.find((d) => d.slug === slugOf(p.doc))?.key_figure;
        return (
          <li key={p.title} className="row-card flex flex-wrap items-center gap-x-8 gap-y-3 px-4 py-5 sm:px-6">
            <div className="min-w-0 grow-[999] basis-0" style={{ minInlineSize: "min(100%, 22rem)" }}>
              <h3 className="font-heading text-xl font-semibold">
                <a href={href} className="row-link text-foreground">{p.title}</a>
              </h3>
              <p className="text-[15px] leading-relaxed text-muted-foreground">{p.text}</p>
              {p.for_whom && (
                <p className="mbs-1 text-[15px] text-foreground/85"><span className="text-muted-foreground">For: </span>{p.for_whom}</p>
              )}
            </div>
            {figure && (
              <dl className="grow basis-48">
                <dt className="text-[13px] text-muted-foreground">{figure.label}</dt>
                <dd className="num font-heading text-2xl font-semibold text-primary">{figure.value}</dd>
              </dl>
            )}
            <span aria-hidden className="row-more inline-flex items-center gap-1 text-sm font-semibold text-primary">
              View details <ChevronRight className="nudge size-4" />
            </span>
          </li>
        );
      })}
    </ul>
  );
}
