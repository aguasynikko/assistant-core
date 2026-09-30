import AuthBar from "@/components/AuthBar";
import ChatWidget from "@/components/ChatWidget";
import { getTenant } from "@/lib/tenant";

export const dynamic = "force-dynamic";

export default async function Home() {
  const tenant = await getTenant();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="bg-brand text-brand-contrast">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo" alt="" className="h-9 w-9" />
            <span className="text-lg font-semibold">{tenant.name}</span>
          </div>
          <AuthBar />
        </div>
      </header>

      <main className="flex-1">
        <section className="bg-brand text-brand-contrast">
          <div className="mx-auto max-w-6xl px-4 pb-16 pt-10">
            <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-4xl">
              {tenant.tagline}
            </h1>
            <p className="mt-4 max-w-2xl text-base opacity-90">{tenant.greeting_en}</p>
            <p className="mt-2 max-w-2xl text-sm opacity-75">{tenant.greeting_fil}</p>
          </div>
        </section>

        <section className="mx-auto -mt-8 grid max-w-6xl gap-4 px-4 sm:grid-cols-2 lg:grid-cols-4">
          {tenant.highlights.map((p) => (
            <div key={p.title} className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-black/5">
              <div className="mb-2 h-1 w-10 rounded bg-accent" />
              <h2 className="font-semibold">{p.title}</h2>
              <p className="mt-1 text-sm opacity-75">{p.text}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="mt-16 border-t border-black/10 bg-white">
        <div className="mx-auto max-w-6xl px-4 py-6 text-xs opacity-70">{tenant.disclaimer}</div>
      </footer>

      <ChatWidget tenant={tenant} />
    </div>
  );
}
