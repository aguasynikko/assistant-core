"use client";

import { signIn } from "next-auth/react";
import { useEffect, useState } from "react";
import { Info, Lock } from "lucide-react";
import { AUTO_RETRY_KEY, shouldAutoRetry } from "@/lib/loginRetry";

// A failed login starts again by itself (at most once a minute, so it can't loop);
// otherwise the customer gets a button.
export default function LoginRetry({ returnTo }: { returnTo: string }) {
  const [retrying, setRetrying] = useState(true);

  useEffect(() => {
    let last: string | null = null;
    try { last = sessionStorage.getItem(AUTO_RETRY_KEY); } catch {}
    if (shouldAutoRetry(last, Date.now())) {
      try { sessionStorage.setItem(AUTO_RETRY_KEY, String(Date.now())); } catch {}
      signIn("keycloak", { callbackUrl: returnTo });
    } else {
      setRetrying(false);
    }
  }, [returnTo]);

  return (
    <div className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
      <div className="w-full max-w-md rounded-[var(--radius-panel)] border border-border bg-white p-8">
        <div className="flex items-center gap-3">
          <Lock aria-hidden className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold">{retrying ? "Taking you to login…" : "Your login didn’t finish"}</h1>
        </div>
        {!retrying && (
          <>
            <p className="mt-3 leading-relaxed text-muted-foreground">Please log in again. Nothing was changed on your accounts.</p>
            <button
              onClick={() => signIn("keycloak", { callbackUrl: returnTo })}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-[4px] bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90"
            >
              <Lock aria-hidden className="h-4 w-4" /> Log in again
            </button>
            <p className="mt-4 flex gap-2 border-t border-border pt-4 text-[13px] text-muted-foreground">
              <Info aria-hidden className="mt-px h-4 w-4 shrink-0" />
              <a href="/" className="underline hover:text-primary">Back to the home page</a>
            </p>
          </>
        )}
      </div>
    </div>
  );
}
