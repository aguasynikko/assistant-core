import { HIGHLIGHT_ICONS } from "./Icons";
import { slugOf } from "@/lib/content";
import type { Product } from "@/lib/tenant";

// Product cards; each opens the product's page (the document, or one section of it).
export default function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((p, i) => {
        const Icon = HIGHLIGHT_ICONS[i % HIGHLIGHT_ICONS.length];
        const href = `/products/${slugOf(p.doc)}${p.section ? `#${p.section}` : ""}`;
        return (
          <a key={p.title} href={href} className="group flex min-w-0 flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand/5 text-brand transition group-hover:bg-brand group-hover:text-brand-contrast">
              <Icon className="h-6 w-6" />
            </span>
            <h3 className="mt-4 font-semibold">{p.title}</h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-ink/65">{p.text}</p>
            <span className="mt-4 text-sm font-semibold text-brand group-hover:underline">Learn more →</span>
          </a>
        );
      })}
    </div>
  );
}
