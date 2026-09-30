"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import { LockIcon } from "./Icons";

export const CHAT_STORAGE_KEY = "assistant-chat";

export async function logout() {
  // Ask for the Keycloak logout URL (needs the id token), clear the local session and the chat
  // history kept in this tab, then end the Keycloak session too.
  const { url } = await fetch("/api/logout-url").then((r) => r.json());
  sessionStorage.removeItem(CHAT_STORAGE_KEY);
  await signOut({ redirect: false });
  window.location.href = url;
}

export default function AuthBar() {
  const { data, status } = useSession();
  if (status === "loading") return <span className="h-9 w-24 animate-pulse rounded-lg bg-black/5" />;
  if (data?.loggedIn) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <a href="/dashboard" className="hidden items-center gap-1.5 text-ink/70 hover:text-brand sm:inline-flex">
          <LockIcon className="h-4 w-4 text-emerald-600" /> {data.user?.name}
        </a>
        <button onClick={logout} className="rounded-lg px-3 py-2 font-medium text-brand ring-1 ring-brand/25 transition hover:bg-brand/5">
          Log out
        </button>
      </div>
    );
  }
  return (
    <button
      onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
      className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-contrast transition hover:brightness-110"
    >
      <LockIcon className="h-4 w-4" /> Log in
    </button>
  );
}
