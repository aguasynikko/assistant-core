"use client";

import { useEffect, useState } from "react";
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon } from "./Icons";
import { openChat } from "./OpenChatButton";
import type { Tenant } from "@/lib/tenant";

// Rotating banners from the tenant config. A banner's button opens a page (`href`) or the assistant
// with a question (`ask`). Auto-advance stops on hover/focus and can be paused (WCAG 2.2.2).
export default function HeroCarousel({ banners }: { banners: Tenant["banners"] }) {
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || hold || banners.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % banners.length), 8000);
    return () => clearInterval(t);
  }, [paused, hold, banners.length]);

  if (!banners.length) return null;
  const b = banners[i];
  const go = (d: number) => setI((x) => (x + d + banners.length) % banners.length);
  const cta = "inline-flex items-center gap-2 rounded-[4px] bg-primary-accent px-5 py-2.5 font-semibold text-foreground hover:brightness-95";

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Highlights"
      className="bg-primary text-primary-foreground"
      onMouseEnter={() => setHold(true)}
      onMouseLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      <div className="mx-auto flex min-h-[300px] max-w-6xl flex-col justify-center px-4 pb-16 pt-12 md:min-h-[340px]">
        <div aria-live={paused ? "polite" : "off"} className="max-w-2xl">
          <h1 className="text-3xl font-bold leading-tight sm:text-[2.6rem]">{b.title}</h1>
          <p className="mt-4 max-w-xl text-[17px] leading-relaxed text-primary-foreground/80">{b.text}</p>
          {b.href ? (
            <a href={b.href} className={`mt-7 ${cta}`}>{b.cta} <ChevronRightIcon className="h-4 w-4" /></a>
          ) : (
            <button onClick={() => openChat(b.ask)} className={`mt-7 ${cta}`}>{b.cta} <ChevronRightIcon className="h-4 w-4" /></button>
          )}
        </div>
        {banners.length > 1 && (
          <div className="mt-10 flex items-center gap-3">
            <button onClick={() => go(-1)} aria-label="Previous highlight" className="grid h-8 w-8 place-items-center rounded-[4px] border border-primary-foreground/30 hover:bg-primary-foreground/10">
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <div className="flex gap-1.5">
              {banners.map((_, j) => (
                <button
                  key={j}
                  onClick={() => setI(j)}
                  aria-label={`Highlight ${j + 1} of ${banners.length}`}
                  aria-current={j === i}
                  className={`h-1 w-7 ${j === i ? "bg-primary-accent" : "bg-primary-foreground/30 hover:bg-primary-foreground/50"}`}
                />
              ))}
            </div>
            <button onClick={() => go(1)} aria-label="Next highlight" className="grid h-8 w-8 place-items-center rounded-[4px] border border-primary-foreground/30 hover:bg-primary-foreground/10">
              <ChevronRightIcon className="h-4 w-4" />
            </button>
            <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play highlights" : "Pause highlights"} className="grid h-8 w-8 place-items-center rounded-[4px] border border-primary-foreground/30 hover:bg-primary-foreground/10">
              {paused ? <PlayIcon className="h-4 w-4" /> : <PauseIcon className="h-4 w-4" />}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
