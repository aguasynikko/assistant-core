import { HIGHLIGHT_ICONS } from "./Icons";
import OpenChatButton from "./OpenChatButton";
import type { Product } from "@/lib/tenant";

// Product cards; "Ask the assistant" opens the chat with the card's question.
export default function ProductGrid({ products }: { products: Product[] }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((p, i) => {
        const Icon = HIGHLIGHT_ICONS[i % HIGHLIGHT_ICONS.length];
        return (
          <div key={p.title} className="group flex flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand/5 text-brand transition group-hover:bg-brand group-hover:text-brand-contrast">
              <Icon className="h-6 w-6" />
            </span>
            <h3 className="mt-4 font-semibold">{p.title}</h3>
            <p className="mt-1.5 flex-1 text-sm leading-relaxed text-ink/65">{p.text}</p>
            <OpenChatButton ask={p.ask} icon={false} className="mt-4 inline-flex w-fit items-center gap-1.5 text-sm font-semibold text-brand hover:underline">
              Ask the assistant <span aria-hidden>→</span>
            </OpenChatButton>
          </div>
        );
      })}
    </div>
  );
}
