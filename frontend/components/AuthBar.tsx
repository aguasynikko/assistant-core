"use client";

import { signIn, signOut, useSession } from "next-auth/react";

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
  if (status === "loading") return <span className="text-sm opacity-70">…</span>;
  if (data?.loggedIn) {
    return (
      <div className="flex items-center gap-3 text-sm">
        <span>Hi, {data.user?.name}</span>
        <button onClick={logout} className="rounded-md border border-white/40 px-3 py-1.5 hover:bg-white/10">
          Log out
        </button>
      </div>
    );
  }
  return (
    <button
      onClick={() => signIn("keycloak")}
      className="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-ink hover:brightness-105"
    >
      Log in
    </button>
  );
}
