"use client";

import { signIn, useSession } from "next-auth/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CHAT_STORAGE_KEY, logout } from "./AuthBar";
import { ChevronRight, FileText, Headset, Lock, Mail, MessageSquare, Phone, RotateCcw, SendHorizontal, X } from "lucide-react";
import { createPortal } from "react-dom";
import { ASSISTANT_DOCK_ID, OPEN_CHAT_EVENT } from "./OpenChatButton";
import { citationHref } from "@/lib/content";
import type { Tenant } from "@/lib/tenant";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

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

export default function ChatWidget({ tenant, suggestions, inApp = false, docked = false }: {
  tenant: Tenant;
  suggestions?: string[];
  inApp?: boolean; // embedded in online banking, where the customer is normally logged in
  /** Online banking: once logged in, show the thread in the page's dock (ASSISTANT_DOCK_ID), not a sheet. */
  docked?: boolean;
}) {
  const { data: auth, status } = useSession();
  const loggedIn = Boolean(auth?.loggedIn);
  const [state, setState] = useState<Stored | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // Screen readers hear "Typing…" and then the finished answer, once; never the streaming text.
  const [announcement, setAnnouncement] = useState("");
  const [confirmingNewChat, setConfirmingNewChat] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const newChatRef = useRef<HTMLButtonElement>(null);
  const resumed = useRef(false);
  const [dock, setDock] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setState(load());
  }, []);
  // The page renders the dock only for a logged-in customer; until then this stays a sheet.
  useEffect(() => {
    setDock(docked && loggedIn ? document.getElementById(ASSISTANT_DOCK_ID) : null);
  }, [docked, loggedIn]);
  useEffect(() => {
    if (state) sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(state));
  }, [state]);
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
      setAnnouncement("Typing…");
      let answer = "";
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
            if (event === "token") {
              answer += data.text;
              patchLast((m) => ({ ...m, text: m.text + data.text }));
            }
            else if (event === "citations") patchLast((m) => ({ ...m, citations: data.citations }));
            else if (event === "handoff") patchLast((m) => ({ ...m, handoff: true }));
            else if (event === "login_required") {
              patchLast((m) => ({ ...m, login: true }));
              update((s) => ({ ...s, pending: question }));
            }
          }
        }
      } catch {
        if (!answer) answer = "Sorry, something went wrong. Please try again.";
        patchLast((m) => ({
          ...m,
          text: m.text || "Sorry, something went wrong. Please try again.",
          handoff: true,
        }));
      } finally {
        patchLast((m) => ({ ...m, streaming: false }));
        setAnnouncement(answer.replace(/\*\*/g, ""));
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
      inputRef.current?.focus(); // docked: the thread is already on the page
      const { state: s, send: go, busy: waiting } = latest.current;
      if (question && s && !waiting) void go(question, s.sessionId);
    };
    window.addEventListener(OPEN_CHAT_EVENT, open);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, open);
  }, [update]);

  // Below xl the launcher is a bar along the bottom; this spacer keeps it off the page's last
  // content. Rendered on the server too, so the page doesn't shift when the widget hydrates.
  const launcherSpacer = <div aria-hidden className="h-[calc(4rem+env(safe-area-inset-bottom))] shrink-0 xl:hidden" />;
  if (!state) return launcherSpacer;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const text = input;
    setInput("");
    void send(text, state.sessionId);
  };

  const newChat = () => {
    resumed.current = false;
    setConfirmingNewChat(false);
    setAnnouncement("");
    setState({ sessionId: newSessionId(), messages: [], pending: null, open: true });
    inputRef.current?.focus();
  };
  const cancelNewChat = () => {
    setConfirmingNewChat(false);
    newChatRef.current?.focus();
  };
  const setOpen = (open: boolean) => {
    if (!open) {
      setConfirmingNewChat(false);
      setAnnouncement("");
    }
    update((s) => ({ ...s, open }));
  };

  const support = tenant.support ?? {};

  const iconButton = "grid size-11 place-items-center rounded-[4px] text-primary-foreground/85 hover:bg-primary-foreground/10 hover:text-primary-foreground sm:size-9";

  // Docked, the thread sits in the page: a labelled region with a plain heading and no close button.
  const Title = dock ? "h2" : SheetTitle;
  const Description = dock ? "p" : SheetDescription;

  const panel = (
      <>
      <span role="status" className="sr-only">{announcement}</span>
      {/* Header */}
      <div className="border-b-[3px] border-brand-accent bg-primary px-4 py-3 text-primary-foreground">
        <div className="flex items-center gap-3">
          <MessageSquare aria-hidden className="size-6 shrink-0" />
          <div className="min-w-0 flex-1">
            <Title className="truncate text-base font-semibold text-primary-foreground">{tenant.short_name} Virtual Assistant</Title>
            <Description className="truncate text-[13px] text-primary-foreground/70">English · Filipino</Description>
          </div>
          <button
            ref={newChatRef}
            onClick={() => (state.messages.length ? setConfirmingNewChat(true) : newChat())}
            title="New chat"
            aria-label="New chat"
            className={iconButton}
          >
            <RotateCcw aria-hidden className="size-5" />
          </button>
          {!dock && (
            <SheetClose title="Close" aria-label="Close chat" className={iconButton}>
              <X aria-hidden className="size-5" />
            </SheetClose>
          )}
        </div>
      </div>
      {confirmingNewChat && (
        <div role="group" aria-labelledby="new-chat-question" className="flex flex-wrap items-center gap-2 border-b border-border bg-muted px-4 py-3 text-[13px]">
          <p id="new-chat-question" className="mr-auto text-foreground">Start a new chat? This conversation will be cleared.</p>
          <button autoFocus onClick={newChat} className="rounded-[4px] bg-primary px-3 py-1.5 font-semibold text-primary-foreground hover:bg-primary/90">Start new chat</button>
          <button onClick={cancelNewChat} className="rounded-[4px] border border-border bg-white px-3 py-1.5 font-semibold text-foreground hover:bg-muted">Cancel</button>
        </div>
      )}
      {loggedIn && (
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-4 py-2 text-[13px]">
          <span className="flex min-w-0 items-center gap-1.5 text-foreground">
            <Lock aria-hidden className="size-4 shrink-0 text-positive" />
            <span className="truncate">Secure session · {auth?.user?.name}</span>
          </span>
          <button onClick={logout} className="shrink-0 font-semibold text-primary hover:underline">Log out</button>
        </div>
      )}

      {/* Messages */}
      <div ref={scroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-white px-4 py-4 text-[15px]">
        <AssistantRow name={tenant.short_name}>
          <div className="rounded-[6px] bg-muted px-3.5 py-2.5 leading-relaxed">
            {loggedIn
              ?`Hi ${auth?.user?.name}! I can check your balances, transactions and loans, or answer questions about ${tenant.short_name}'s products. English or Filipino is fine.`
              : tenant.greeting_en}
          </div>
        </AssistantRow>
        {state.messages.length === 0 && (
          <div>
            <div className="mb-2 text-[13px] font-semibold text-muted-foreground">Suggested questions</div>
            <div className="divide-y divide-border overflow-hidden rounded-[6px] border border-border">
              {(suggestions ?? (loggedIn ? tenant.app_suggestions : tenant.suggestions)).map((q) => (
                <button key={q} onClick={() => void send(q, state.sessionId)} className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-sm text-primary hover:bg-muted">
                  <span>{q}</span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                </button>
              ))}
            </div>
          </div>
        )}
        {state.messages.map((m, i) =>
          m.role === "user" ? (
            <article key={i} aria-label="You" className="ml-auto w-fit max-w-[85%] rounded-[6px] bg-primary px-3.5 py-2.5 leading-relaxed text-primary-foreground">
              {m.text}
            </article>
          ) : (
            <AssistantRow key={i} name={tenant.short_name}>
              <div className="rounded-[6px] bg-muted px-3.5 py-2.5 leading-relaxed">
                {m.text ? <RichText text={m.text} /> : (
                  <span className="typing inline-flex gap-0.5 text-lg leading-none text-muted-foreground" aria-label="Typing"><span>•</span><span>•</span><span>•</span></span>
                )}
              </div>
              {m.citations && m.citations.length > 0 && (
                <div className="mt-2 border-l-2 border-border pl-3">
                  <div className="text-[12px] font-semibold uppercase tracking-wide text-muted-foreground">Sources</div>
                  <ul className="mt-1 space-y-1">
                    {m.citations.map((c, j) => {
                      const href = citationHref(c);
                      return (
                        <li key={j} title={c.section ?? ""} className="flex items-start gap-1.5 text-[13px] text-foreground">
                          <FileText aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
                          <span>
                            {href ? <a href={href} className="font-semibold text-primary hover:underline">{c.title}</a> : c.title}
                            {c.effective_date ? <span className="num text-muted-foreground"> · Effective {c.effective_date}</span> : null}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
              {m.login && !loggedIn && (
                <div className="mt-2 rounded-[6px] border border-border border-l-[3px] border-l-primary bg-white p-3.5">
                  <div className="flex items-center gap-2 font-semibold text-primary">
                    <Lock aria-hidden className="size-4" /> Secure login required
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">
                    You’ll sign in on the {tenant.short_name} login page. We never ask for your password or OTP in chat.
                  </p>
                  <button
                    onClick={() => signIn("keycloak", { callbackUrl: window.location.pathname })}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-[4px] bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                  >
                    <Lock aria-hidden className="size-4" /> Log in securely
                  </button>
                </div>
              )}
              {m.handoff && (
                <div className="mt-2 rounded-[6px] border border-border border-l-[3px] border-l-brand-accent bg-white p-3.5">
                  <div className="flex items-center gap-2 font-semibold">
                    <Headset aria-hidden className="size-4 text-primary" /> Talk to an agent
                  </div>
                  <p className="mt-1.5 text-[13px] leading-relaxed text-muted-foreground">A live agent can help with this. (Demo: the handoff is simulated.)</p>
                  <ul className="num mt-2 space-y-1 text-[13px]">
                    {support.hotline && (
                      <li className="flex items-center gap-2"><Phone aria-hidden className="size-4 shrink-0 text-primary" />{support.hotline}{support.toll_free ? ` · ${support.toll_free}` : ""}</li>
                    )}
                    {support.email && <li className="flex items-center gap-2"><Mail aria-hidden className="size-4 shrink-0 text-primary" />{support.email}</li>}
                  </ul>
                </div>
              )}
            </AssistantRow>
          ),
        )}
      </div>

      {/* Input */}
      <form onSubmit={submit} className="border-t border-border bg-white px-3 pb-2 pt-3">
        <div className="flex items-stretch gap-2">
          <label htmlFor="chat-input" className="sr-only">Your question</label>
          <input
            ref={inputRef}
            id="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            placeholder="Type your question… / Itanong dito…"
            className="min-w-0 flex-1 rounded-[4px] border border-border bg-white px-3 py-2.5 text-[15px] outline-none placeholder:text-foreground/40 focus:border-primary focus:ring-1 focus:ring-primary"
          />
          <button
            disabled={busy || !input.trim()}
            aria-label="Send"
            className="grid w-11 shrink-0 place-items-center rounded-[4px] bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-35"
          >
            <SendHorizontal aria-hidden className="size-4" />
          </button>
        </div>
        <p className="mt-2 text-center text-[11px] leading-snug text-muted-foreground">{tenant.disclaimer}</p>
      </form>
      </>
  );

  if (dock) {
    return createPortal(
      <aside
        aria-label={`${tenant.short_name} Virtual Assistant`}
        className="flex h-[36rem] flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border bg-white xl:h-[calc(100dvh-2rem)]"
      >
        {panel}
      </aside>,
      dock,
    );
  }

  return (
    <Sheet open={state.open} onOpenChange={setOpen}>
      {launcherSpacer}
      {/* xl and up: a tab on the right edge, outside the 72rem content column. */}
      <SheetTrigger
        className="fixed inset-x-0 bottom-0 z-40 flex h-[calc(3.5rem+env(safe-area-inset-bottom))] items-center justify-center gap-2 border-t-[3px] border-brand-accent bg-primary pb-[env(safe-area-inset-bottom)] font-semibold text-primary-foreground hover:bg-primary/90 xl:inset-x-auto xl:bottom-auto xl:right-0 xl:top-1/2 xl:h-auto xl:-translate-y-1/2 xl:flex-col xl:rounded-l-[var(--radius-panel)] xl:border-l-[3px] xl:border-t-0 xl:px-2.5 xl:py-4"
      >
        <MessageSquare aria-hidden className="size-5" />
        <span className="xl:rotate-180 xl:[writing-mode:vertical-rl]">{tenant.assistant_label}</span>
      </SheetTrigger>

      <SheetContent
        side="right"
        showCloseButton={false}
        initialFocus={(type) => (type === "touch" ? true : inputRef.current)}
        className="overflow-hidden border-border bg-white"
      >
      {panel}
      </SheetContent>
    </Sheet>
  );
}

function AssistantRow({ name, children }: { name: string; children: React.ReactNode }) {
  return (
    <article aria-label={`${name} Assistant`} className="max-w-[94%]">
      <div aria-hidden className="mb-1 text-[12px] font-semibold text-muted-foreground">{name} Assistant</div>
      <div className="min-w-0">{children}</div>
    </article>
  );
}
