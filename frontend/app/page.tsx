import AuthBar from "@/components/AuthBar";
import ChatWidget from "@/components/ChatWidget";
import { ChatIcon, DocIcon, GlobeIcon, HIGHLIGHT_ICONS, ShieldIcon } from "@/components/Icons";
import OpenChatButton from "@/components/OpenChatButton";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

// What the assistant does — the same for every tenant.
const FEATURES = [
  { icon: GlobeIcon, title: "English or Filipino", text: "Ask the way you normally talk — English, Filipino or Taglish." },
  { icon: DocIcon, title: "Answers with sources", text: "Replies come from the bank's published documents, with the source shown." },
  { icon: ShieldIcon, title: "Secure for your accounts", text: "Balances and loans only after you log in on the bank's own login page." },
];

export default async function Home() {
  const tenant = await getTenant();
  const support = tenant.support ?? {};
  const [sampleQuestion] = tenant.suggestions;

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-black/5 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo" alt={tenant.name} className="h-10 w-auto" />
          <nav className="hidden items-center gap-7 text-sm font-medium text-ink/70 md:flex">
            {tenant.highlights.map((h) => (
              <a key={h.title} href="#products" className="hover:text-brand">{h.title}</a>
            ))}
            <a href="#contact" className="hover:text-brand">Contact</a>
          </nav>
          <AuthBar />
        </div>
      </header>

      <main className="flex-1">
        <section className="relative overflow-hidden bg-brand text-brand-contrast">
          <div className="pointer-events-none absolute -right-32 -top-32 h-96 w-96 rounded-full bg-accent/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 left-1/3 h-96 w-96 rounded-full bg-white/5 blur-3xl" />
          <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 md:grid-cols-[1.2fr_1fr] md:py-24">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-white/20">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Virtual assistant · 24/7
              </span>
              <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">{tenant.tagline}</h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-white/85">{tenant.greeting_en}</p>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/60">{tenant.greeting_fil}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <OpenChatButton className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 font-semibold text-ink shadow-lg shadow-black/20 transition hover:brightness-105">
                  Ask our assistant
                </OpenChatButton>
                <a href="#products" className="inline-flex items-center rounded-xl px-5 py-3 font-semibold ring-1 ring-white/30 transition hover:bg-white/10">
                  Explore products
                </a>
              </div>
            </div>

            {/* Preview of the chat */}
            <div className="hidden md:block">
              <div className="rotate-1 rounded-2xl bg-white p-5 text-ink shadow-2xl shadow-black/30">
                <div className="flex items-center gap-2 border-b border-black/5 pb-3">
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-brand text-brand-contrast"><ChatIcon className="h-4 w-4" /></span>
                  <div className="text-sm font-semibold">{tenant.short_name} Assistant</div>
                  <span className="ml-auto flex items-center gap-1 text-xs text-emerald-600"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Online</span>
                </div>
                <div className="space-y-3 pt-4 text-sm">
                  <div className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-brand px-3 py-2 text-brand-contrast">{sampleQuestion}</div>
                  <div className="w-fit max-w-[90%] rounded-2xl rounded-bl-sm bg-surface px-3 py-2">
                    Here’s the full list of requirements, grouped by applicant type…
                  </div>
                  <div className="flex gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-1 text-[11px]"><DocIcon className="h-3 w-3" /> Source document</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="products" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
          <div className="max-w-2xl">
            <p className="text-sm font-semibold uppercase tracking-wider text-accent">Products</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight">Our products</h2>
          </div>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {tenant.highlights.map((h, i) => {
              const Icon = HIGHLIGHT_ICONS[i % HIGHLIGHT_ICONS.length];
              return (
                <div key={h.title} className="group rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-brand/5 text-brand transition group-hover:bg-brand group-hover:text-brand-contrast">
                    <Icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-4 font-semibold">{h.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink/65">{h.text}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="border-y border-black/5 bg-white">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-14 md:grid-cols-3">
            {FEATURES.map((f) => (
              <div key={f.title} className="flex gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-accent/15 text-ink"><f.icon className="h-5 w-5" /></span>
                <div>
                  <h3 className="font-semibold">{f.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink/65">{f.text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer id="contact" className="bg-ink text-white/80">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <div className="text-base font-semibold text-white">{tenant.name}</div>
            <p className="mt-2 max-w-sm text-white/60">{tenant.disclaimer}</p>
          </div>
          <div>
            <div className="font-semibold text-white">Contact us</div>
            {support.hotline && <p className="mt-2">Hotline: {support.hotline}</p>}
            {support.toll_free && <p>Toll-free: {support.toll_free}</p>}
            {support.email && <p>{support.email}</p>}
          </div>
          <div>
            <div className="font-semibold text-white">Security</div>
            <p className="mt-2 text-white/60">We will never ask for your password, OTP or card number in chat, email or text.</p>
          </div>
        </div>
      </footer>

      <ChatWidget tenant={tenant} />
    </div>
  );
}
