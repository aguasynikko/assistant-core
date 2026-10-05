"use client";

import { signIn, useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_STORAGE_KEY, logout } from "./AuthBar";
import { ChatIcon, ChevronRightIcon, CloseIcon, DocIcon, HeadsetIcon, LockIcon, MailIcon, PhoneIcon, RefreshIcon, SendIcon } from "./Icons";
import { OPEN_CHAT_EVENT } from "./OpenChatButton";
import { keepStoredChat, type OwnerKey } from "@/lib/owner";
import { citationHref } from "@/lib/content";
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
// owner: who the chat belongs to (lib/owner.ts) — null while it was used logged out.
type Stored = { sessionId: string; messages: Message[]; pending: string | null; open: boolean; owner?: OwnerKey };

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
  return { sessionId: newSessionId(), messages: [], pending: null, open: false, owner: null };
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
  // Whose chat may be shown: undefined while the session is still loading.
  const currentOwner: OwnerKey | undefined = status === "loading" ? undefined : loggedIn ? auth?.ownerKey ?? null : null;
  const [state, setState] = useState<Stored | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const resumed = useRef(false);

  useEffect(() => {
    setState(load());
  }, []);
  useEffect(() => {
    if (state) sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(state));
  }, [state]);
  // A saved chat belongs to the customer who had it. If someone else (or nobody) is logged in now,
  // e.g. after a session expired on a shared computer, start a fresh chat and a fresh backend session.
  const ownerOk = state !== null && currentOwner !== undefined && keepStoredChat(state.owner, currentOwner);
  useEffect(() => {
    if (!state || currentOwner === undefined) return;
    if (!keepStoredChat(state.owner, currentOwner)) {
      resumed.current = false;
      setState({ sessionId: newSessionId(), messages: [], pending: null, open: false, owner: currentOwner });
    } else if (currentOwner && state.owner !== currentOwner) {
      setState((s) => (s ? { ...s, owner: currentOwner } : s));   // a logged-out chat continues after login
    }
  }, [state, currentOwner]);
  // Scroll only the message list to its end. (scrollIntoView would also scroll every ancestor,
  // including this panel, pushing the header and messages out of view.) Braces matter: an effect
  // must return nothing or a cleanup function.
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, [state?.messages, state?.open]);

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
    if (!state || !ownerOk || status !== "authenticated" || !loggedIn || !state.pending || resumed.current) return;
    resumed.current = true;
    const pending = state.pending;
    update((s) => ({ ...s, pending: null, open: true }));
    void send(pending, state.sessionId);
  }, [state, ownerOk, status, loggedIn, send, update]);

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

  if (!state || !ownerOk) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const text = input;
    setInput("");
    void send(text, state.sessionId);
  };

  const newChat = () => {
    resumed.current = false;
    setState({ sessionId: newSessionId(), messages: [], pending: null, open: true, owner: currentOwner ?? null });
  };

  const support = tenant.support ?? {};

  if (!state.open) {
    return (
      <button
        onClick={() => update((s) => ({ ...s, open: true }))}
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-[var(--radius-panel)] border border-brand-contrast/20 bg-brand px-4 py-3 font-semibold text-brand-contrast shadow-lg shadow-black/20 hover:bg-brand/90"
        aria-label={`Open the ${tenant.short_name} virtual assistant`}
      >
        <ChatIcon className="h-5 w-5" />
        Ask {tenant.short_name}
      </button>
    );
  }

  const iconButton = "grid h-9 w-9 place-items-center rounded-[4px] text-brand-contrast/85 hover:bg-brand-contrast/10 hover:text-brand-contrast";

  return (
    <div
      role="dialog"
      aria-label={`${tenant.short_name} virtual assistant`}
      className="fixed bottom-0 right-0 z-50 flex h-[100dvh] w-full flex-col overflow-hidden bg-white shadow-2xl shadow-black/25 sm:bottom-5 sm:right-5 sm:h-[640px] sm:max-h-[88vh] sm:w-[400px] sm:rounded-[8px] sm:border sm:border-line"
    >
      {/* Header */}
      <div className="border-b-[3px] border-accent bg-brand px-4 py-3 text-brand-contrast">
        <div className="flex items-center gap-3">
          <ChatIcon className="h-6 w-6 shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="truncate font-semibold">{tenant.short_name} Virtual Assistant</div>
            <div className="truncate text-[13px] text-brand-contrast/70">English · Filipino</div>
          </div>
          <button onClick={newChat} title="New chat" aria-label="New chat" className={iconButton}>
            <RefreshIcon className="h-5 w-5" />
          </button>
          <button onClick={() => update((s) => ({ ...s, open: false }))} title="Close" aria-label="Close chat" className={iconButton}>
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>
      </div>
      {loggedIn && (
        <div className="flex items-center justify-between gap-2 border-b border-line bg-subtle px-4 py-2 text-[13px]">
          <span className="flex min-w-0 items-center gap-1.5 text-ink">
            <LockIcon className="h-4 w-4 shrink-0 text-positive" />
            <span className="truncate">Secure session · {auth?.user?.name}</span>
          </span>
          <button onClick={logout} className="shrink-0 font-semibold text-brand hover:underline">Log out</button>
        </div>
      )}

      {/* Messages */}
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white px-4 py-4 text-[15px]" aria-live="polite">
        <AssistantRow name={tenant.short_name}>
          <div className="rounded-[6px] bg-subtle px-3.5 py-2.5 leading-relaxed">
            {loggedIn
              ?`Hi ${auth?.user?.name}! I can check your balances, transactions and loans, or answer questions about ${tenant.short_name}'s products. English or Filipino is fine.`
              : tenant.greeting_en}
          </div>
        </AssistantRow>
        {state.messages.length === 0 && (
          <div>
            <div className="mb-2 text-[13px] font-semibold text-muted">Suggested questions</div>
            <div className="divide-y divide-line overflow-hidden rounded-[6px] border border-line">
              {(suggestions ?? (loggedIn ? tenant.app_suggestions : tenant.suggestions)).map((q) => (
                <button key={q} onClick={() => void send(q, state.sessionId)} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm text-brand hover:bg-subtle">
                  <span>{q}</span>
                  <ChevronRightIcon className="h-4 w-4 shrink-0 text-muted" />
                </button>
              ))}
            </div>
          </div>
        )}
        {state.messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto w-fit max-w-[85%] rounded-[6px] bg-brand px-3.5 py-2.5 leading-relaxed text-brand-contrast">
              <span className="sr-only">You: </span>{m.text}
            </div>
          ) : (
            <AssistantRow key={i} name={tenant.short_name}>
              <div className="rounded-[6px] bg-subtle px-3.5 py-2.5 leading-relaxed">
                {m.text ? <RichText text={m.text} /> : (
                  <span className="typing inline-flex gap-0.5 text-lg leading-none text-muted" aria-label="Typing"><span>•</span><span>•</span><span>•</span></span>
                )}
              </div>
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2 border-l-2 border-line pl-3">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-muted">Sources</div>
                  <ul className="mt-1 space-y-1">
                    {m.citations.map((c, j) => {
                      const href = citationHref(c);
                      return (
                        <li key={j} title={c.section ?? ""} className="flex items-start gap-1.5 text-[13px] text-ink">
                          <DocIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand" />
                          <span>
                            {href ? <a href={href} className="font-semibold text-brand hover:underline">{c.title}</a> : c.title}
                            {c.effective_date ? <span className="num text-muted"> · Effective {c.effective_date}</span> : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {m.login && !loggedIn && (
                <div className="mt-2 rounded-[6px] border border-line border-l-[3px] border-l-brand bg-white p-3.5">
                  <div className="flex items-center gap-2 font-semibold text-brand">
                    <LockIcon className="h-4 w-4" /> Secure login required
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">
                    You’ll sign in on the {tenant.short_name} login page. We never ask for your password or OTP in chat.
                  </p>
                  <button
                    onClick={() => signIn("keycloak", { callbackUrl: window.location.pathname })}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-[4px] bg-brand px-4 py-2.5 text-sm font-semibold text-brand-contrast hover:bg-brand/90"
                  >
                    <LockIcon className="h-4 w-4" /> Log in securely
                  </button>
                </div>
              )}
              {m.handoff && (
                <div className="mt-2 rounded-[6px] border border-line border-l-[3px] border-l-accent bg-white p-3.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <HeadsetIcon className="h-4 w-4 text-brand" /> Talk to an agent
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted">A live agent can help with this. (Demo: the handoff is simulated.)</p>
                  <ul className="num mt-2 space-y-1 text-[13px]">
                    {support.hotline && (
                      <li className="flex items-center gap-2"><PhoneIcon className="h-4 w-4 shrink-0 text-brand" />{support.hotline}{support.toll_free ? ` · ${support.toll_free}` : ""}</li>
                    )}
                    {support.email && <li className="flex items-center gap-2"><MailIcon className="h-4 w-4 shrink-0 text-brand" />{support.email}</li>}
                  </ul>
                </div>
              )}
            </AssistantRow>
          ),
        )}
      </div>

      {/* Input */}
      <form onSubmit={submit} className="border-t border-line bg-white px-3 pb-2 pt-3">
        <div className="flex items-stretch gap-2">
          <label htmlFor="chat-input" className="sr-only">Your question</label>
          <input
            id="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            placeholder="Type your question… / Itanong dito…"
            className="min-w-0 flex-1 rounded-[4px] border border-line bg-white px-3 py-2.5 text-[15px] outline-none placeholder:text-ink/40 focus:border-brand focus:ring-1 focus:ring-brand"
          />
          <button
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="grid w-11 shrink-0 place-items-center rounded-[4px] bg-brand text-brand-contrast hover:bg-brand/90 disabled:opacity-35"
          >
            <SendIcon className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] leading-snug text-muted">{tenant.disclaimer}</p>
      </form>
    </div>
  );
}

function AssistantRow({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <div className="max-w-[94%]">
      <div className="mb-1 text-[12px] font-semibold text-muted">{name} Assistant</div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
