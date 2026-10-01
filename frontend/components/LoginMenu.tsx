"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { logout } from "./AuthBar";
import { CardIcon, ChevronDownIcon, ChevronRightIcon, InfoIcon, LockIcon } from "./Icons";
import type { LoginChannel } from "@/lib/tenant";

// Login button with a choice of online-banking channels (a common bank-site pattern), from the
// tenant config. Available channels sign in with Keycloak; the others are shown greyed out.
export default function LoginMenu({ channels, note }: { channels: LoginChannel[]; note: string }) {
  const { data, status } = useSession();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  if (status === "loading") return <span className="h-9 w-28 rounded-[4px] bg-subtle" />;
  const loggedIn = Boolean(data?.loggedIn);

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-[4px] px-3 py-2 text-sm font-semibold sm:px-4 ${
          loggedIn ? "border border-brand/40 bg-white text-brand hover:bg-subtle" : "bg-brand text-brand-contrast hover:bg-brand/90"
        }`}
      >
        <LockIcon className="h-4 w-4" />
        <span className="max-w-[7rem] truncate">{loggedIn ? data?.user?.name : "Log in"}</span>
        <ChevronDownIcon className={`h-4 w-4 ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-[var(--radius-panel)] border border-line bg-white text-sm shadow-lg shadow-black/10">
          {loggedIn ? (
            <div className="divide-y divide-line">
              <a role="menuitem" href="/dashboard" className="flex items-center gap-3 px-4 py-3 hover:bg-subtle">
                <CardIcon className="h-5 w-5 shrink-0 text-brand" />
                <span><span className="block font-semibold">My accounts</span><span className="text-xs text-muted">Balances, transactions, loans</span></span>
              </a>
              <button role="menuitem" onClick={logout} className="w-full px-4 py-3 text-left font-semibold text-negative hover:bg-subtle">Log out</button>
            </div>
          ) : (
            <>
              <div className="border-b border-line px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted">Log in to</div>
              <div className="divide-y divide-line">
                {channels.map((ch) =>
                  ch.available === false ? (
                    <div key={ch.title} aria-disabled="true" className="flex w-full cursor-not-allowed items-center gap-3 px-4 py-3 text-ink/45">
                      <CardIcon className="h-5 w-5 shrink-0" />
                      <span><span className="block font-semibold">{ch.title}</span><span className="text-xs">{ch.text}</span></span>
                    </div>
                  ) : (
                    <button
                      role="menuitem"
                      key={ch.title}
                      onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-subtle"
                    >
                      <LockIcon className="h-5 w-5 shrink-0 text-brand" />
                      <span className="min-w-0 flex-1"><span className="block font-semibold text-brand">{ch.title}</span><span className="text-xs text-muted">{ch.text}</span></span>
                      <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted" />
                    </button>
                  ),
                )}
              </div>
              {note && (
                <p className="flex gap-2 border-t border-line bg-subtle px-4 py-3 text-xs leading-snug text-muted">
                  <InfoIcon className="mt-px h-4 w-4 shrink-0" />{note}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
