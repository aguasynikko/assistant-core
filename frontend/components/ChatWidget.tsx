"use client";

import { signIn, useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_STORAGE_KEY, logout } from "./AuthBar";
import type { Tenant } from "@/lib/tenant";

type Citation = { title: string; section?: string; effective_date?: string | null; source_uri?: string };
type Message = {
  role: "user" | "assistant";
  text: string;
  citations?: Citation[];
  login?: boolean;      // show "Log in securely"
  handoff?: boolean;    // show the agent panel
  streaming?: boolean;
};
type Stored = { sessionId: string; messages: Message[]; pending: string | null; open: boolean };

function newSessionId() {
  return `web-${crypto.randomUUID()}`;
}

function load(): Stored {
  try {
    const raw = sessionStorage.getItem(CHAT_STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return { sessionId: newSessionId(), messages: [], pending: null, open: false };
}

// Minimal rendering for the backend's replies: **bold**, "- " list items, [n] citation markers.
function renderInline(text: string, key: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|\[\d+(?:,\s*\d+)*\])/g);
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) return <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong>;
    if (/^\[\d+(?:,\s*\d+)*\]$/.test(p)) return <sup key={`${key}-${i}`} className="ml-0.5 text-[10px] opacity-60">{p}</sup>;
    return <span key={`${key}-${i}`}>{p}</span>;
  });
}

function RichText({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  const flush = () => {
    if (list.length) out.push(<ul key={`ul-${out.length}`} className="my-1 list-disc space-y-0.5 pl-5">{list}</ul>);
    list = [];
  };
  lines.forEach((line, i) => {
    const item = line.match(/^\s*[-*]\s+(.*)$/);
    if (item) {
      list.push(<li key={i}>{renderInline(item[1], `li${i}`)}</li>);
    } else {
      flush();
      if (line.trim()) out.push(<p key={i} className="my-1">{renderInline(line, `p${i}`)}</p>);
    }
  });
  flush();
  return <>{out}</>;
}

export default function ChatWidget({ tenant }: { tenant: Tenant }) {
  const { data: auth, status } = useSession();
  const loggedIn = Boolean(auth?.loggedIn);
  const [state, setState] = useState<Stored | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  const resumed = useRef(false);

  useEffect(() => {
    setState(load());
  }, []);
  useEffect(() => {
    if (state) sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(state));
  }, [state]);
  // Braces matter: effects must return nothing or a cleanup function, and scrollIntoView returns a
  // Promise in newer browsers.
  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: "smooth" });
  }, [state?.messages]);

  const update = useCallback((fn: (s: Stored) => Stored) => setState((s) => (s ? fn(s) : s)), []);
  const patchLast = useCallback(
    (fn: (m: Message) => Message) =>
      update((s) => ({ ...s, messages: s.messages.map((m, i) => (i === s.messages.length - 1 ? fn(m) : m)) })),
    [update],
  );

  const send = useCallback(
    async (text: string, sessionId: string) => {
      const question = text.trim();
      if (!question) return;
      setBusy(true);
      update((s) => ({
        ...s,
        open: true,
        messages: [...s.messages, { role: "user", text: question }, { role: "assistant", text: "", streaming: true }],
      }));
      try {
        const r = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: sessionId, message: question }),
        });
        if (!r.ok || !r.body) throw new Error(`chat failed: ${r.status}`);
        const reader = r.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let cut: number;
          while ((cut = buffer.indexOf("\n\n")) !== -1) {
            const block = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 2);
            const event = block.match(/^event: (.*)$/m)?.[1];
            const dataLine = block.match(/^data: (.*)$/m)?.[1];
            if (!event || !dataLine) continue;
            const data = JSON.parse(dataLine);
            if (event === "token") patchLast((m) => ({ ...m, text: m.text + data.text }));
            else if (event === "citations") patchLast((m) => ({ ...m, citations: data.citations }));
            else if (event === "handoff") patchLast((m) => ({ ...m, handoff: true }));
            else if (event === "login_required") {
              patchLast((m) => ({ ...m, login: true }));
              update((s) => ({ ...s, pending: question }));
            }
          }
        }
      } catch {
        patchLast((m) => ({
          ...m,
          text: m.text || "Sorry, something went wrong. Please try again.",
          handoff: true,
        }));
      } finally {
        patchLast((m) => ({ ...m, streaming: false }));
        setBusy(false);
      }
    },
    [patchLast, update],
  );

  // Back from the login page: resend the question that needed login.
  useEffect(() => {
    if (!state || status !== "authenticated" || !loggedIn || !state.pending || resumed.current) return;
    resumed.current = true;
    const pending = state.pending;
    update((s) => ({ ...s, pending: null, open: true }));
    void send(pending, state.sessionId);
  }, [state, status, loggedIn, send, update]);

  if (!state) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const text = input;
    setInput("");
    void send(text, state.sessionId);
  };

  const support = tenant.support ?? {};

  if (!state.open) {
    return (
      <button
        onClick={() => update((s) => ({ ...s, open: true }))}
        className="fixed bottom-5 right-5 flex items-center gap-2 rounded-full bg-brand px-5 py-3 font-semibold text-brand-contrast shadow-lg hover:brightness-110"
        aria-label="Open chat"
      >
        <span aria-hidden>💬</span> Chat with us
      </button>
    );
  }

  return (
    <div className="fixed bottom-0 right-0 z-50 flex h-[100dvh] w-full flex-col bg-white shadow-2xl sm:bottom-5 sm:right-5 sm:h-[640px] sm:max-h-[85vh] sm:w-[400px] sm:rounded-2xl sm:ring-1 sm:ring-black/10">
      <div className="flex items-center justify-between rounded-t-2xl bg-brand px-4 py-3 text-brand-contrast">
        <div>
          <div className="font-semibold">{tenant.short_name} Assistant</div>
          <div className="text-xs opacity-80">
            {loggedIn ? (
              <>
                Logged in as {auth?.user?.name} ·{" "}
                <button onClick={logout} className="underline">log out</button>
              </>
            ) : (
              "English · Filipino"
            )}
          </div>
        </div>
        <button onClick={() => update((s) => ({ ...s, open: false }))} aria-label="Close chat" className="text-2xl leading-none opacity-80 hover:opacity-100">
          ×
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4 text-sm">
        <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-surface px-3 py-2">{tenant.greeting_en}</div>
        {state.messages.length === 0 && (
          <div className="flex flex-wrap gap-2">
            {tenant.suggestions.map((q) => (
              <button key={q} onClick={() => void send(q, state.sessionId)} className="rounded-full border border-brand/30 px-3 py-1 text-xs text-brand hover:bg-brand/5">
                {q}
              </button>
            ))}
          </div>
        )}
        {state.messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto max-w-[85%] rounded-2xl rounded-tr-sm bg-brand px-3 py-2 text-brand-contrast">
              {m.text}
            </div>
          ) : (
            <div key={i} className="max-w-[90%] space-y-2">
              <div className="rounded-2xl rounded-tl-sm bg-surface px-3 py-2">
                {m.text ? <RichText text={m.text} /> : (
                  <span className="typing" aria-label="Typing"><span>•</span><span>•</span><span>•</span></span>
                )}
              </div>
              {m.citations && m.citations.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {m.citations.map((c, j) => (
                    <span key={j} title={c.section ?? ""} className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] text-ink">
                      📄 {c.title}{c.effective_date ? ` · ${c.effective_date}` : ""}
                    </span>
                  ))}
                </div>
              )}
              {m.login && !loggedIn && (
                <button
                  onClick={() => signIn("keycloak", { callbackUrl: window.location.pathname })}
                  className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-contrast hover:brightness-110"
                >
                  🔒 Log in securely
                </button>
              )}
              {m.handoff && (
                <div className="rounded-xl border border-accent/50 bg-accent/10 p-3 text-xs">
                  <div className="font-semibold">Talk to an agent</div>
                  <p className="mt-1">An agent can help you with this. (Demo: live chat handoff is simulated.)</p>
                  {support.hotline && <p className="mt-1">Hotline: {support.hotline}{support.toll_free ? ` · Toll-free: ${support.toll_free}` : ""}</p>}
                  {support.email && <p>Email: {support.email}</p>}
                </div>
              )}
            </div>
          ),
        )}
        <div ref={bottom} />
      </div>

      <form onSubmit={submit} className="flex gap-2 border-t border-black/10 p-3">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={2000}
          placeholder="Type your question… / Itanong dito…"
          className="flex-1 rounded-lg border border-black/15 px-3 py-2 text-sm outline-none focus:border-brand"
        />
        <button disabled={busy || !input.trim()} className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-brand-contrast disabled:opacity-40">
          Send
        </button>
      </form>
      <div className="px-3 pb-2 text-center text-[10px] opacity-60">{tenant.disclaimer} Never share your password or OTP in chat.</div>
    </div>
  );
}
