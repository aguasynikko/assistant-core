"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { logout } from "./AuthBar";
import { CardIcon, LockIcon } from "./Icons";

// Login button with a choice of online-banking channels (a common bank-site pattern).
// Personal online banking is live in the demo; business online banking is a placeholder.
export default function LoginMenu() {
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

  if (status === "loading") return <span className="h-10 w-28 animate-pulse rounded-xl bg-black/5" />;
  const loggedIn = Boolean(data?.loggedIn);

  return (
    <div ref={box} className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-semibold transition sm:gap-2 sm:px-4 sm:py-2.5 ${
          loggedIn ? "bg-white text-brand ring-1 ring-brand/25 hover:bg-brand/5" : "bg-brand text-brand-contrast hover:brightness-110"
        }`}
      >
        <LockIcon className="h-4 w-4" />
        <span className="max-w-[7rem] truncate">{loggedIn ? data?.user?.name : "Login"}</span>
        <svg viewBox="0 0 20 20" className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} fill="currentColor"><path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" /></svg>
      </button>

      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[min(18rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white p-2 text-sm shadow-xl ring-1 ring-black/10">
          {loggedIn ? (
            <>
              <a href="/dashboard" className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-surface">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand/10 text-brand"><CardIcon className="h-5 w-5" /></span>
                <span><span className="block font-semibold">My accounts</span><span className="text-xs text-ink/55">Balances, transactions, loans</span></span>
              </a>
              <button onClick={logout} className="mt-1 w-full rounded-xl px-3 py-2.5 text-left font-medium text-red-700 hover:bg-red-50">Log out</button>
            </>
          ) : (
            <>
              <button
                onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-surface"
              >
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-brand-contrast"><LockIcon className="h-5 w-5" /></span>
                <span><span className="block font-semibold">Personal online banking</span><span className="text-xs text-ink/55">For individual depositors and borrowers</span></span>
              </button>
              <div className="flex w-full cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 opacity-50" title="Not part of this demo">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-black/5"><CardIcon className="h-5 w-5" /></span>
                <span><span className="block font-semibold">Business online banking</span><span className="text-xs text-ink/55">Demo: not available</span></span>
              </div>
              <p className="border-t border-black/5 px-3 pb-1 pt-2.5 text-[11px] leading-snug text-ink/50">
                You’ll sign in on our secure login page. We never ask for your password in chat, email or text.
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}
