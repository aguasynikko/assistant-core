import { ChevronRight } from "lucide-react";
import { slugOf, type DocMeta } from "@/lib/content";
import type { Product } from "@/lib/tenant";

/**
 * A Customer group's products as comparable rows: the key figure quoted from the product's own document
 * on a tinted column at the left, then the product, who it's for, and "View details". The whole row
 * opens the product page (one link, see .row-link).
 */
export default function ProductList({ products, docs }: { products: Product[]; docs: DocMeta[] }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-[var(--radius-panel)] border border-border bg-white">
      {products.map((p) => {
        const href = `/products/${slugOf(p.doc)}${p.section ? `#${p.section}` : ""}`;
        const figure = docs.find((d) => d.slug === slugOf(p.doc))?.key_figure;
        return (
          <li key={p.title} className="row-card flex flex-col sm:flex-row sm:items-stretch">
            {figure && (
              <dl className="flex flex-col justify-center gap-0.5 bg-muted px-5 py-4 sm:w-[15rem] sm:shrink-0">
                <dt className="text-[13px] text-muted-foreground">{figure.label}</dt>
                <dd className="num font-heading text-2xl font-semibold text-primary">{figure.value}</dd>
              </dl>
            )}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-6 gap-y-2 px-5 py-4">
              <div className="min-w-0 flex-1 basis-64">
                <h3 className="font-heading text-lg font-semibold">
                  <a href={href} className="row-link text-foreground">{p.title}</a>
                </h3>
                <p className="text-[15px] leading-relaxed text-muted-foreground">{p.text}</p>
                {p.for_whom && (
                  <p className="mt-1 text-[15px] text-foreground/85"><span className="text-muted-foreground">For: </span>{p.for_whom}</p>
                )}
              </div>
              <span aria-hidden className="row-more inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-primary">
                View details <ChevronRight className="nudge size-4" />
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
