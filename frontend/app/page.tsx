import ChatWidget from "@/components/ChatWidget";
import HeroCarousel from "@/components/HeroCarousel";
import { CardIcon, ChatIcon, DocIcon, GlobeIcon, HomeIcon, LockIcon, ShieldIcon } from "@/components/Icons";
import OpenChatButton from "@/components/OpenChatButton";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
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

  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader tenant={tenant} active="home" />

      <main className="flex-1">
        <HeroCarousel banners={tenant.banners} />

        {/* Quick actions */}
        <section className="relative z-10 mx-auto -mt-10 max-w-6xl px-4">
          <div className="grid grid-cols-2 gap-3 rounded-3xl bg-white p-3 shadow-xl shadow-black/5 ring-1 ring-black/5 md:grid-cols-4">
            <OpenChatButton icon={false} ask="What are the requirements for opening a savings account?" className="flex items-center gap-3 rounded-2xl p-4 text-left transition hover:bg-surface">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand text-brand-contrast"><CardIcon className="h-5 w-5" /></span>
              <span><span className="block font-semibold">Open an account</span><span className="text-xs text-ink/55">What you need</span></span>
            </OpenChatButton>
            <OpenChatButton icon={false} ask="What loans can I apply for?" className="flex items-center gap-3 rounded-2xl p-4 text-left transition hover:bg-surface">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent text-ink"><HomeIcon className="h-5 w-5" /></span>
              <span><span className="block font-semibold">Apply for a loan</span><span className="text-xs text-ink/55">Housing, salary, agri…</span></span>
            </OpenChatButton>
            <a href="/dashboard" className="flex items-center gap-3 rounded-2xl p-4 transition hover:bg-surface">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><LockIcon className="h-5 w-5" /></span>
              <span><span className="block font-semibold">Online banking</span><span className="text-xs text-ink/55">Your accounts</span></span>
            </a>
            <OpenChatButton icon={false} className="flex items-center gap-3 rounded-2xl p-4 text-left transition hover:bg-surface">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand"><ChatIcon className="h-5 w-5" /></span>
              <span><span className="block font-semibold">Ask a question</span><span className="text-xs text-ink/55">English or Filipino</span></span>
            </OpenChatButton>
          </div>
        </section>

        {/* Customer groups */}
        <section id="products" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
          <p className="text-sm font-semibold uppercase tracking-wider text-accent">Banking for everyone</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight">Find what fits you</h2>
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {tenant.segments.map((s) => (
              <a key={s.id} href={`/${s.id}`} className="group flex flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-black/5 transition hover:-translate-y-0.5 hover:shadow-md">
                <span className="text-xs font-semibold uppercase tracking-wider text-accent">{s.label}</span>
                <h3 className="mt-2 font-semibold leading-snug">{s.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-ink/65">{s.blurb}</p>
                <span className="mt-4 text-sm font-semibold text-brand group-hover:underline">
                  {s.products.length} product{s.products.length === 1 ? "" : "s"} →
                </span>
              </a>
            ))}
          </div>
        </section>

        {/* Why the assistant */}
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

        {/* Security */}
        <section id="security" className="mx-auto max-w-6xl scroll-mt-24 px-4 py-16">
          <div className="grid items-center gap-8 rounded-3xl bg-brand p-8 text-brand-contrast md:grid-cols-[1.4fr_1fr] md:p-12">
            <div>
              <p className="text-sm font-semibold uppercase tracking-wider text-accent">Stay safe</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight">We will never ask for your OTP</h2>
              <p className="mt-3 max-w-xl text-white/75">
                Not by phone, text, email or chat — including this assistant. If someone asks, it’s a scam. Ask the assistant how to spot scams and lock your card.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 md:justify-end">
              <OpenChatButton ask="How do I lock my card in the app?" className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 font-semibold text-ink">
                How to lock my card
              </OpenChatButton>
              <OpenChatButton ask="Someone texted me asking for my OTP. What should I do?" className="inline-flex items-center gap-2 rounded-xl px-5 py-3 font-semibold ring-1 ring-white/30 hover:bg-white/10">
                I shared my OTP
              </OpenChatButton>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter tenant={tenant} />
      <ChatWidget tenant={tenant} />
    </div>
  );
}
