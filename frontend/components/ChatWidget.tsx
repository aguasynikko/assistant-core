"use client";

import { signIn, useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_STORAGE_KEY, logout } from "./AuthBar";
import { ChatIcon, CloseIcon, DocIcon, HeadsetIcon, LockIcon, RefreshIcon, SendIcon } from "./Icons";
import { OPEN_CHAT_EVENT } from "./OpenChatButton";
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
    if (raw) {
      // Keep the conversation across pages, but start closed so the page's content comes first.
      // It only reopens by itself to finish a question that was waiting for login.
      const saved: Stored = JSON.parse(raw);
      return { ...saved, open: Boolean(saved.pending) };
    }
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

export default function ChatWidget({ tenant, suggestions, inApp = false }: {
  tenant: Tenant;
  suggestions?: string[];
  inApp?: boolean; // embedded in online banking, where the customer is normally logged in
}) {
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

  // "Ask" buttons elsewhere on the page open the widget, optionally with a question to send.
  const latest = useRef({ state, send, busy });
  latest.current = { state, send, busy };
  useEffect(() => {
    const open = (e: Event) => {
      const question = (e as CustomEvent<{ question?: string }>).detail?.question;
      update((s) => ({ ...s, open: true }));
      const { state: s, send: go, busy: waiting } = latest.current;
      if (question && s && !waiting) void go(question, s.sessionId);
    };
    window.addEventListener(OPEN_CHAT_EVENT, open);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, open);
  }, [update]);

  if (!state) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const text = input;
    setInput("");
    void send(text, state.sessionId);
  };

  const newChat = () => {
    resumed.current = false;
    setState({ sessionId: newSessionId(), messages: [], pending: null, open: true });
  };

  const support = tenant.support ?? {};

  if (!state.open) {
    return (
      <button
        onClick={() => update((s) => ({ ...s, open: true }))}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-brand py-3 pl-4 pr-5 font-semibold text-brand-contrast shadow-xl shadow-brand/30 ring-4 ring-white transition hover:scale-[1.03] hover:brightness-110"
        aria-label="Open chat"
      >
        <span className="relative">
          <ChatIcon className="h-6 w-6" />
          <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-brand" />
        </span>
        Chat with us
      </button>
    );
  }

  return (
    <div className="fixed bottom-0 right-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl shadow-black/25 sm:bottom-5 sm:right-5 sm:h-[680px] sm:max-h-[88vh] sm:w-[410px] sm:rounded-3xl sm:ring-1 sm:ring-black/10">
      {/* Header */}
      <div className="relative bg-brand px-4 pb-4 pt-4 text-brand-contrast">
        <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-accent/25 blur-2xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/15 ring-1 ring-white/25">
            <ChatIcon className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{tenant.short_name} Assistant</div>
            <div className="flex items-center gap-1.5 truncate whitespace-nowrap text-xs text-white/75">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> Online · English · Filipino
            </div>
          </div>
          <button onClick={newChat} title="New chat" aria-label="New chat" className="rounded-full p-2 text-white/80 transition hover:bg-white/10 hover:text-white">
            <RefreshIcon className="h-5 w-5" />
          </button>
          <button onClick={() => update((s) => ({ ...s, open: false }))} title="Close" aria-label="Close chat" className="rounded-full p-2 text-white/80 transition hover:bg-white/10 hover:text-white">
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
        {loggedIn && (
          <div className="relative mt-3 flex items-center justify-between rounded-xl bg-white/10 px-3 py-2 text-xs ring-1 ring-white/15">
            <span className="flex items-center gap-1.5">
              <LockIcon className="h-3.5 w-3.5 text-emerald-300" /> Secure session · {auth?.user?.name}
            </span>
            <button onClick={logout} className="font-medium underline-offset-2 hover:underline">Log out</button>
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 space-y-4 overflow-y-auto bg-surface/60 px-4 py-5 text-sm">
        <AssistantRow>
          <div className="rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 leading-relaxed shadow-sm ring-1 ring-black/5">
            {inApp && loggedIn
              ? `Hi ${auth?.user?.name}! I can check your balances, transactions and loans, or answer questions about ${tenant.short_name}'s products. English or Filipino is fine.`
              : tenant.greeting_en}
          </div>
        </AssistantRow>
        {state.messages.length === 0 && (
          <div className="pl-10">
            <div className="mb-2 text-[11px] font-medium uppercase tracking-wider text-ink/45">Try asking</div>
            <div className="flex flex-col items-start gap-2">
              {(suggestions ?? tenant.suggestions).map((q) => (
                <button key={q} onClick={() => void send(q, state.sessionId)} className="rounded-xl bg-white px-3 py-2 text-left text-[13px] text-brand shadow-sm ring-1 ring-brand/15 transition hover:bg-brand hover:text-brand-contrast">
                  {q}
                </button>
              ))}
            </div>
          </div>
        )}
        {state.messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto w-fit max-w-[82%] rounded-2xl rounded-tr-md bg-brand px-3.5 py-2.5 leading-relaxed text-brand-contrast shadow-sm">
              {m.text}
            </div>
          ) : (
            <AssistantRow key={i}>
              <div className="rounded-2xl rounded-tl-md bg-white px-3.5 py-2.5 leading-relaxed shadow-sm ring-1 ring-black/5">
                {m.text ? <RichText text={m.text} /> : (
                  <span className="typing inline-flex gap-0.5 text-lg leading-none text-ink/50" aria-label="Typing"><span>•</span><span>•</span><span>•</span></span>
                )}
              </div>
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-medium text-ink/45">Sources</span>
                  {m.citations.map((c, j) => (
                    <span key={j} title={c.section ?? ""} className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] text-ink/80 ring-1 ring-accent/40">
                      <DocIcon className="h-3 w-3 text-accent" />
                      {c.title}{c.effective_date ? <span className="text-ink/45">· {c.effective_date}</span> : null}
                    </span>
                  ))}
                </div>
              )}
              {m.login && !loggedIn && (
                <div className="mt-2 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-brand/15">
                  <div className="flex items-center gap-2 font-semibold text-brand">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-brand/10"><LockIcon className="h-4 w-4" /></span>
                    Secure login required
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink/60">
                    You’ll sign in on the {tenant.short_name} login page. We never ask for your password or OTP in chat.
                  </p>
                  <button
                    onClick={() => signIn("keycloak", { callbackUrl: window.location.pathname })}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-brand-contrast transition hover:brightness-110"
                  >
                    <LockIcon className="h-4 w-4" /> Log in securely
                  </button>
                </div>
              )}
              {m.handoff && (
                <div className="mt-2 rounded-2xl bg-white p-3.5 shadow-sm ring-1 ring-accent/40">
                  <div className="flex items-center gap-2 font-semibold">
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-accent/20"><HeadsetIcon className="h-4 w-4" /></span>
                    Talk to an agent
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-ink/60">A live agent can help with this. (Demo: the handoff is simulated.)</p>
                  <div className="mt-2 space-y-0.5 text-xs">
                    {support.hotline && <div>📞 {support.hotline}{support.toll_free ? ` · ${support.toll_free}` : ""}</div>}
                    {support.email && <div>✉️ {support.email}</div>}
                  </div>
                </div>
              )}
            </AssistantRow>
          ),
        )}
        <div ref={bottom} />
      </div>

      {/* Input */}
      <form onSubmit={submit} className="border-t border-black/5 bg-white p-3">
        <div className="flex items-center gap-2 rounded-2xl bg-surface px-2 py-1.5 ring-1 ring-black/10 focus-within:ring-2 focus-within:ring-brand/40">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            placeholder="Type your question… / Itanong dito…"
            className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-ink/40"
          />
          <button
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-brand-contrast transition hover:brightness-110 disabled:opacity-30"
          >
            <SendIcon className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-center text-[10px] leading-snug text-ink/45">{tenant.disclaimer}</p>
      </form>
    </div>
  );
}

function AssistantRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex max-w-[92%] items-start gap-2">
      <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-brand-contrast shadow-sm">
        <ChatIcon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
