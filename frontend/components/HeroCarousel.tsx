"use client";

import { useEffect, useState } from "react";
import { openChat } from "./OpenChatButton";
import type { Tenant } from "@/lib/tenant";

// Rotating banners from the tenant config. Each banner's button opens the assistant with a question.
export default function HeroCarousel({ banners }: { banners: Tenant["banners"] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || banners.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % banners.length), 6000);
    return () => clearInterval(t);
  }, [paused, banners.length]);

  if (!banners.length) return null;
  const b = banners[i];

  return (
    <section
      className="relative overflow-hidden bg-brand text-brand-contrast"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-accent/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 left-1/4 h-96 w-96 rounded-full bg-white/5 blur-3xl" />
      <div className="relative mx-auto flex min-h-[340px] max-w-6xl flex-col justify-center px-4 py-14 md:min-h-[400px]">
        <div key={i} className="max-w-2xl animate-[fade_0.6s_ease]">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{String(i + 1).padStart(2, "0")} / {String(banners.length).padStart(2, "0")}</span>
          <h1 className="mt-3 text-4xl font-bold leading-[1.1] tracking-tight sm:text-5xl">{b.title}</h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-white/80">{b.text}</p>
          {b.href ? (
            <a href={b.href} className="mt-7 inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 font-semibold text-ink shadow-lg shadow-black/20 transition hover:brightness-105">
              {b.cta} <span aria-hidden>→</span>
            </a>
          ) : (
            <button
              onClick={() => openChat(b.ask)}
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-3 font-semibold text-ink shadow-lg shadow-black/20 transition hover:brightness-105"
            >
              {b.cta} <span aria-hidden>→</span>
            </button>
          )}
        </div>
        <div className="mt-10 flex gap-2">
          {banners.map((_, j) => (
            <button
              key={j}
              onClick={() => setI(j)}
              aria-label={`Banner ${j + 1}`}
              className={`h-1.5 rounded-full transition-all ${j === i ? "w-8 bg-accent" : "w-4 bg-white/30 hover:bg-white/50"}`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
