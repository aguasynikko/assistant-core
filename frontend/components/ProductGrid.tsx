import { ChevronRightIcon } from "./Icons";
import { slugOf } from "@/lib/content";
import type { Product } from "@/lib/tenant";

// Product cards; each opens the product's page (the document, or one section of it).
export default function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((p) => {
        const href = `/products/${slugOf(p.doc)}${p.section ? `#${p.section}` : ""}`;
        return (
          <a key={p.title} href={href} className="group flex min-w-0 flex-col rounded-[var(--radius-panel)] border border-line bg-white p-5 hover:border-brand">
            <h3 className="text-lg font-semibold text-ink group-hover:text-brand">{p.title}</h3>
            <p className="mt-1.5 flex-1 text-[15px] leading-relaxed text-muted">{p.text}</p>
            <span className="mt-4 inline-flex items-center gap-1 border-t border-line pt-3 text-sm font-semibold text-brand group-hover:underline">
              View details <ChevronRightIcon className="h-4 w-4" />
            </span>
          </a>
        );
      })}
    </div>
  );
}
