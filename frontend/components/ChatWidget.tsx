"use client";

import { signIn, useSession } from "next-auth/react";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { CHAT_STORAGE_KEY, logout } from "./AuthBar";
import { ArrowDown, ChevronRight, CircleAlert, FileText, Headset, Lock, MessageSquare, PanelRightClose, PanelRightOpen, Phone, RotateCcw, SendHorizontal, X } from "lucide-react";
import { createPortal } from "react-dom";
import { ASSISTANT_DOCK_ID, OPEN_CHAT_EVENT } from "./OpenChatButton";
import { MessageScroller } from "@shadcn/react/message-scroller";
import { citationHref, citationSection, formatDate } from "@/lib/content";
import { languageNames, type Tenant } from "@/lib/tenant";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Message as MessageRow, MessageContent } from "@/components/ui/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { cn } from "cn";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { keepStoredChat, type OwnerKey } from "@/lib/owner";

type Citation = { title: string; section?: string; effective_date?: string | null; source_uri?: string; doc_type?: string | null };
type Message = {
  role: "user" | "assistant";
  text: string;
  citations?: Citation[];
  login?: boolean;      // show "Log in securely"
  handoff?: boolean;    // show the agent panel
  failed?: string;      // the question whose answer didn't come through (offers Retry)
  streaming?: boolean;
};
// owner: who the chat belongs to (lib/owner.ts) - null while it was used logged out.
type Stored = { sessionId: string; messages: Message[]; pending: string | null; open: boolean; owner?: OwnerKey };

const FAILED = "Sorry, the answer didn't come through.";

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
    if (/^\[\d+(?:,\s*\d+)*\]$/.test(p)) return <sup key={`${key}-${i}`} aria-hidden className="ml-0.5 text-[11px] text-muted-foreground">{p}</sup>; // the Source line names the source
    return <span key={`${key}-${i}`}>{p}</span>;
  });
}

// "- Label: value" bullets read as a ledger (label beside value); other bullets stay a list.
const LEDGER_ROW = /^\s*[-*]\s+([^:*]{2,40}?):\s+(.+)$/;

function RichText({ text }: { text: string }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let list: React.ReactNode[] = [];
  let ledger: React.ReactNode[] = [];
  const flushList = () => {
    if (list.length) out.push(<ul key={`ul-${out.length}`} className="flex list-disc flex-col gap-0.5 pl-5">{list}</ul>);
    list = [];
  };
  const flushLedger = () => {
    if (ledger.length) {
      out.push(
        <dl key={`dl-${out.length}`} className="grid grid-cols-[minmax(0,40%)_minmax(0,1fr)] gap-x-4 gap-y-2 rounded-[4px] border border-border px-3 py-2.5 text-[14px]">
          {ledger}
        </dl>,
      );
    }
    ledger = [];
  };
  lines.forEach((line, i) => {
    const row = line.match(LEDGER_ROW);
    const item = line.match(/^\s*[-*]\s+(.*)$/);
    if (row) {
      flushList();
      ledger.push(
        <Fragment key={i}>
          <dt className="text-muted-foreground">{renderInline(row[1], `dt${i}`)}</dt>
          <dd className="font-medium text-foreground">{renderInline(row[2], `dd${i}`)}</dd>
        </Fragment>,
      );
    } else if (item) {
      flushLedger();
      list.push(<li key={i}>{renderInline(item[1], `li${i}`)}</li>);
    } else {
      flushLedger();
      flushList();
      if (line.trim()) out.push(<p key={i}>{renderInline(line, `p${i}`)}</p>);
    }
  });
  flushLedger();
  flushList();
  return <div className="flex flex-col gap-2">{out}</div>;
}

/** "Source: Housing Loan › Requirements · Effective August 1, 2026", linking to that section. */
function SourceLine({ citations }: { citations: Citation[] }) {
  return (
    <div className="flex flex-col gap-1 border-t border-border pt-2 text-[13px]">
      <div className="font-semibold text-muted-foreground">{citations.length > 1 ? "Sources" : "Source"}</div>
      <ul className="flex flex-col gap-1">
        {citations.map((c, j) => {
          const href = citationHref(c);
          const section = citationSection(c);
          const label = section ? `${c.title} › ${section}` : c.title;
          return (
            <li key={j} className="flex items-start gap-1.5 text-foreground">
              <FileText aria-hidden className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <span>
                {href ? <a href={href} className="-my-2 inline-block py-2 font-semibold text-primary underline-offset-2 hover:underline">{label}</a> : label}
                {c.effective_date ? <span className="num text-muted-foreground"> · Effective {formatDate(c.effective_date)}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Whether a media query matches (false until the browser has been asked). */
function useMedia(query: string) {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const sync = () => setMatches(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, [query]);
  return matches;
}

export default function ChatWidget({ tenant, inApp = false, docked = false, pageSuggestions }: {
  tenant: Tenant;
  /** Questions about the page the customer is reading (a document); they replace the general suggestions. */
  pageSuggestions?: string[];
  inApp?: boolean; // embedded in online banking, where the customer is normally logged in
  /** Online banking: once logged in, show the thread in the page's dock (ASSISTANT_DOCK_ID), not a sheet. */
  docked?: boolean;
}) {
  const { data: auth, status } = useSession();
  const loggedIn = Boolean(auth?.loggedIn);
  // Whose chat may be shown: undefined while the session is still loading.
  const currentOwner: OwnerKey | undefined = status === "loading" ? undefined : loggedIn ? auth?.ownerKey ?? null : null;
  const [state, setState] = useState<Stored | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  // Screen readers hear "Typing…" and then the finished answer, once; never the streaming text.
  const [announcement, setAnnouncement] = useState("");
  const [confirmingNewChat, setConfirmingNewChat] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const newChatRef = useRef<HTMLButtonElement>(null);
  const resumed = useRef(false);
  const failuresInARow = useRef(0); // the agent card appears on the second failure, not the first
  // The page button that opened the Assistant (null: the launcher did); focus goes back there on close.
  const openerRef = useRef<HTMLElement | null>(null);
  const [dock, setDock] = useState<HTMLElement | null>(null);

  useEffect(() => {
    setState(load());
  }, []);
  // The page renders the dock only for a logged-in customer, and it is shown from xl up (beside the
  // accounts); until then and below xl this stays a sheet opened from the launcher bar.
  const wide = useMedia("(min-width: 80rem)"); // xl: the dashboard can dock the assistant beside the accounts
  const floating = useMedia("(min-width: 40rem)"); // sm: a floating chat window; below, a full-screen sheet
  const [collapsed, setCollapsed] = useState(false); // online banking at xl: the docked wing can be hidden
  useEffect(() => {
    const holder = document.getElementById(ASSISTANT_DOCK_ID);
    holder?.setAttribute("data-collapsed", String(Boolean(docked && loggedIn && wide && collapsed)));
    setDock(docked && loggedIn && wide && !collapsed ? holder : null);
  }, [docked, loggedIn, wide, collapsed]);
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
      setAnnouncement("");   // the hidden status region may still hold the previous customer's answer
      setConfirmingNewChat(false);
      setState({ sessionId: newSessionId(), messages: [], pending: null, open: false, owner: currentOwner });
    } else if (currentOwner && state.owner !== currentOwner) {
      setState((s) => (s ? { ...s, owner: currentOwner } : s));   // a logged-out chat continues after login
    }
  }, [state, currentOwner]);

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
        failuresInARow.current = 0;
      } catch {
        answer = answer ? `${answer} ${FAILED}` : FAILED;
        const again = ++failuresInARow.current >= 2;
        patchLast((m) => ({ ...m, failed: question, handoff: again }));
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
    if (!state || !ownerOk || status !== "authenticated" || !loggedIn || !state.pending || resumed.current) return;
    resumed.current = true;
    const pending = state.pending;
    update((s) => ({ ...s, pending: null, open: true }));
    void send(pending, state.sessionId);
  }, [state, ownerOk, status, loggedIn, send, update]);

  // "Ask" buttons elsewhere on the page open the widget with their question in the input, unsent: the
  // customer presses Send, so no model call starts from a click on a link or a button.
  useEffect(() => {
    const open = (e: Event) => {
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      const question = (e as CustomEvent<{ question?: string }>).detail?.question;
      update((s) => ({ ...s, open: true }));
      if (question) setInput(question);
      inputRef.current?.focus({ preventScroll: true }); // docked: the thread is already on the page
    };
    window.addEventListener(OPEN_CHAT_EVENT, open);
    return () => window.removeEventListener(OPEN_CHAT_EVENT, open);
  }, [update]);

  // The launcher is a bottom bar (phones) or a corner pill (sm up); this spacer (hidden when the page has a footer, which carries the clearance itself) keeps it off the last
  // content. Rendered on the server too, so the page doesn't shift when the widget hydrates.
  const launcherSpacer = <div aria-hidden className="h-[calc(4.5rem+env(safe-area-inset-bottom))] shrink-0 [body:has(footer#contact)_&]:hidden" />;
  if (!state || !ownerOk) return launcherSpacer;   // never show a chat that belongs to someone else

  // Drop the failed turn and ask again.
  const retry = (question: string) => {
    if (busy) return;
    update((s) => ({ ...s, messages: s.messages.slice(0, -2) }));
    void send(question, state.sessionId);
  };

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
    setState({ sessionId: newSessionId(), messages: [], pending: null, open: true, owner: currentOwner ?? null });
    inputRef.current?.focus();
  };
  const cancelNewChat = () => {
    setConfirmingNewChat(false);
    newChatRef.current?.focus();
  };
  const setOpen = (open: boolean) => {
    if (open) openerRef.current = null; // opened from the launcher: focus goes back to it
    if (!open) {
      setConfirmingNewChat(false);
      setAnnouncement("");
    }
    update((s) => ({ ...s, open }));
  };

  const support = tenant.support ?? {};
  // Greeting and suggested questions in both languages, from the tenant config.
  const appMode = loggedIn || inApp;
  const greeting = appMode ? [tenant.app_greeting_en, tenant.app_greeting_fil] : [tenant.greeting_en, tenant.greeting_fil];
  const suggestions = pageSuggestions?.length
    ? [pageSuggestions]
    : appMode
      ? [tenant.app_suggestions_en, tenant.app_suggestions_fil]
      : [tenant.suggestions_en, tenant.suggestions_fil];

  // Icon buttons on the green header: the ghost variant with header colours.
  const headerButton = "size-[44px] text-primary-foreground/85 hover:bg-primary-foreground/10 hover:text-primary-foreground sm:size-9";
  const last = state.messages.length - 1;

  // Docked, the thread sits in the page: a labelled region with a plain heading and no close button.
  const Title = dock ? "h2" : SheetTitle;
  const Description = dock ? "p" : SheetDescription;

  const panel = (
      <>
      <span role="status" className="sr-only">{announcement}</span>
      {/* Header: the only place the assistant's name is shown. */}
      <div className="bg-primary px-4 py-3 text-primary-foreground">
        <div className="flex items-center gap-3">
          <MessageSquare aria-hidden className="size-6 shrink-0" />
          <div className="min-w-0 flex-1">
            <Title className="text-base font-semibold leading-tight text-primary-foreground">{tenant.short_name} Virtual Assistant</Title>
            <Description className="truncate text-[13px] text-primary-foreground/70">{languageNames(tenant).join(" · ")}</Description>
          </div>
          <Button
            ref={newChatRef}
            variant="ghost"
            size="icon"
            onClick={() => (state.messages.length ? setConfirmingNewChat(true) : newChat())}
            title="New chat"
            aria-label="New chat"
            className={cn(headerButton, "sm:w-auto sm:gap-1.5 sm:px-2.5")}
          >
            <RotateCcw aria-hidden />
            <span className="max-sm:sr-only text-[13px] font-semibold">New chat</span>
          </Button>
          {docked && loggedIn && wide && (
            <Button type="button" variant="ghost" size="icon" onClick={() => setCollapsed((c) => !c)} title={dock ? "Hide the assistant" : "Dock the assistant beside your accounts"} aria-label={dock ? "Hide the assistant" : "Dock the assistant beside your accounts"} className={headerButton}>
              {dock ? <PanelRightClose aria-hidden /> : <PanelRightOpen aria-hidden />}
            </Button>
          )}
          {!dock && (
            <SheetClose title="Close" aria-label="Close chat" render={<Button variant="ghost" size="icon" className={headerButton} />}>
              <X aria-hidden />
            </SheetClose>
          )}
        </div>
      </div>
      {confirmingNewChat && (
        <div role="group" aria-labelledby="new-chat-question" className="flex flex-wrap items-center gap-2 border-b border-border bg-muted px-4 py-3 text-[13px]">
          <p id="new-chat-question" className="mr-auto text-foreground">Start a new chat? This conversation will be cleared.</p>
          <Button autoFocus size="sm" onClick={newChat}>Start new chat</Button>
          <Button variant="outline" size="sm" className="bg-card" onClick={cancelNewChat}>Cancel</Button>
        </div>
      )}
      {loggedIn && (
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted px-4 py-2 text-[13px]">
          <span className="flex min-w-0 items-center gap-1.5 text-foreground">
            <Lock aria-hidden className="size-4 shrink-0 text-positive" />
            <span className="truncate">Secure session · {auth?.user?.name}</span>
          </span>
          <Button variant="link" size="sm" className="shrink-0 font-semibold" onClick={logout}>Log out</Button>
        </div>
      )}

      {/* Thread */}
      {/* MessageScroller follows streaming text only while the reader is at the end; a new question
          (scrollAnchor) brings the thread to it. Content is not a live region: the hidden status
          region announces answers once (#12), so its default role="log" is overridden. */}
      <MessageScroller.Provider autoScroll>
      <MessageScroller.Root className="relative flex min-h-0 flex-1 flex-col">
      <MessageScroller.Viewport aria-label="Conversation" className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain bg-card">
      <MessageScroller.Content role="presentation" className="flex flex-col gap-5 px-4 py-4 text-[15px] leading-relaxed">
        <MessageScroller.Item messageId="greeting">
        <article aria-label={`${tenant.short_name} Assistant`} className="flex flex-col gap-1.5">
          <p>{greeting[0]}</p>
          <p lang="fil" className="mt-1 border-t border-border pt-3">{greeting[1]}</p>
        </article>
        </MessageScroller.Item>
        {state.messages.length === 0 && (
          <MessageScroller.Item messageId="suggestions">
          <div>
            <div className="mb-2 text-[13px] font-semibold text-muted-foreground">
              {tenant.suggestions_heading_en} · <span lang="fil">{tenant.suggestions_heading_fil}</span>
            </div>
            <div className="divide-y divide-border overflow-hidden rounded-[6px] border border-border">
              {suggestions.flatMap((list, l) => list.map((q) => (
                <Button key={q} variant="ghost" lang={l === 1 ? "fil" : undefined} onClick={() => { setInput(q); inputRef.current?.focus({ preventScroll: true }); }} className="h-auto w-full justify-between whitespace-normal rounded-none px-3 py-2.5 text-left text-sm font-normal text-primary">
                  <span>{q}</span>
                  <ChevronRight aria-hidden data-icon="inline-end" className="text-muted-foreground" />
                </Button>
              )))}
            </div>
            <p className="mt-2 text-[13px] leading-snug text-muted-foreground">
              Select a question to add it to the box, then press Send. <span lang="fil">Pumili ng tanong, saka pindutin ang Send.</span>
            </p>
          </div>
          </MessageScroller.Item>
        )}
        {state.messages.map((m, i) =>
          m.role === "user" ? (
            <MessageScroller.Item key={i} messageId={`m${i}`} scrollAnchor>
            <article aria-label="You" className={i >= last - 1 ? "msg-in" : undefined}>
              <MessageRow align="end">
                <Bubble variant="muted" align="end">
                  <BubbleContent className="rounded-[6px] text-[15px] text-foreground">{m.text}</BubbleContent>
                </Bubble>
              </MessageRow>
            </article>
            </MessageScroller.Item>
          ) : (
            <MessageScroller.Item key={i} messageId={`m${i}`}>
            <article aria-label={`${tenant.short_name} Assistant`} className={i >= last - 1 ? "msg-in" : undefined}>
              <MessageRow align="start">
                <MessageContent className="gap-3">
                  {/* An answer is a notice, not a chat bubble: a bordered panel, with its Source line beneath. */}
                  {(m.text || m.streaming) && (
                    <Bubble variant="outline" className="w-full max-w-full *:data-[slot=bubble-content]:bg-card">
                    <BubbleContent className="w-full rounded-[6px] px-4 py-3 text-[15px] text-foreground">
                      {m.text ? <RichText text={m.text} /> : (
                        <span className="typing inline-flex gap-0.5 text-lg leading-none text-muted-foreground" aria-label="Typing"><span>•</span><span>•</span><span>•</span></span>
                      )}
                    </BubbleContent>
                    </Bubble>
                  )}
                  {m.citations && m.citations.length > 0 && <SourceLine citations={m.citations} />}
                  {m.failed && (
                    <Alert>
                      <CircleAlert aria-hidden />
                      <AlertTitle className="font-semibold">{FAILED}</AlertTitle>
                      <AlertDescription className="flex flex-col items-start gap-2 [&_p:not(:last-child)]:mb-0">
                        <p>{m.handoff ? "Please try again, or talk to an agent below." : "Please try again."}</p>
                        {i === last && (
                          <Button variant="outline" size="lg" className="bg-card text-foreground" onClick={() => retry(m.failed!)} disabled={busy}>
                            <RotateCcw data-icon="inline-start" aria-hidden /> Retry
                          </Button>
                        )}
                      </AlertDescription>
                    </Alert>
                  )}
                  {m.login && !loggedIn && (
                    <Alert role="note" className="border-primary/40">
                      <Lock aria-hidden className="text-primary" />
                      <AlertTitle className="font-semibold text-primary">Secure login required</AlertTitle>
                      <AlertDescription className="flex flex-col gap-3 [&_p:not(:last-child)]:mb-0">
                        <p>You’ll sign in on the {tenant.short_name} login page. We never ask for your password or OTP in chat.</p>
                        <Button size="lg" className="w-full" onClick={() => signIn("keycloak", { callbackUrl: window.location.pathname })}>
                          <Lock data-icon="inline-start" aria-hidden /> Log in securely
                        </Button>
                      </AlertDescription>
                    </Alert>
                  )}
                  {m.handoff && (
                    <Alert role="note">
                      <Headset aria-hidden className="text-primary" />
                      <AlertTitle className="font-semibold">Talk to an agent</AlertTitle>
                      <AlertDescription className="flex flex-col items-start gap-3 [&_p:not(:last-child)]:mb-0">
                        <p>
                          A live agent can help with this.
                          {support.toll_free ? <> Toll-free <span className="num whitespace-nowrap">{support.toll_free}</span>.</> : null}
                          {support.email ? <> Email {support.email}.</> : null}
                        </p>
                        {support.hotline && (
                          <Button variant="outline" size="lg" className="bg-card text-foreground no-underline! [&_*]:no-underline!" render={<a href={`tel:${support.hotline.replace(/[^\d+]/g, "")}`} />}>
                            <Phone data-icon="inline-start" aria-hidden /> Call <span className="num">{support.hotline}</span>
                          </Button>
                        )}
                      </AlertDescription>
                    </Alert>
                  )}
                </MessageContent>
              </MessageRow>
            </article>
            </MessageScroller.Item>
          ),
        )}
      </MessageScroller.Content>
      </MessageScroller.Viewport>
      <MessageScroller.Button behavior="smooth" render={<Button variant="outline" size="sm" />} className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-card inert:hidden">
        <ArrowDown data-icon="inline-start" aria-hidden /> Latest message
      </MessageScroller.Button>
      </MessageScroller.Root>
      </MessageScroller.Provider>

      {/* Input */}
      <form onSubmit={submit} className="border-t border-border bg-card px-3 pb-2 pt-3">
        <label htmlFor="chat-input" className="sr-only">Your question</label>
        {/* The disabled Send button mustn't grey out the whole field (InputGroup's has-disabled). */}
        {/* No outline or ring on hover or focus (asked for): the box keeps one 1px border, which is dark enough to see at rest and doubles to 2px in the brand colour while typing. */}
        <InputGroup className="h-[52px] rounded-[4px] sm:h-11 bg-card has-disabled:bg-card has-disabled:opacity-100 border-muted-foreground hover:border-muted-foreground! focus-within:border-primary focus-within:shadow-[inset_0_0_0_1px_var(--brand-primary)] has-[[data-slot=input-group-control]:focus-visible]:border-primary has-[[data-slot=input-group-control]:focus-visible]:ring-0">
          <InputGroupInput
            ref={inputRef}
            id="chat-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={2000}
            placeholder="Type your question… / Itanong dito…"
            className="text-[15px] outline-none! placeholder:text-muted-foreground"
          />
          <InputGroupAddon align="inline-end">
            <InputGroupButton type="submit" variant="default" size="icon-sm" disabled={busy || !input.trim()} aria-label="Send" className="size-[44px] rounded-[4px] sm:size-9">
              <SendHorizontal aria-hidden />
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <p className="mt-2 text-center text-[13px] leading-snug text-muted-foreground [@media(max-height:500px)]:hidden">{tenant.disclaimer}</p>
      </form>
      </>
  );

  if (dock) {
    return createPortal(
      <aside
        aria-label={`${tenant.short_name} Virtual Assistant`}
        className="flex h-[36rem] flex-col overflow-hidden rounded-[var(--radius-panel)] border border-border bg-card xl:h-[calc(100dvh-8rem)] xl:min-h-[26rem]"
      >
        {panel}
      </aside>,
      dock,
    );
  }

  return (
    <Sheet open={state.open} onOpenChange={setOpen} modal={floating ? "trap-focus" : true} disablePointerDismissal={floating}>
      {launcherSpacer}
      {/* Phones: a bar along the bottom. From sm: a labelled pill in the bottom-right corner. */}
      <SheetTrigger
        render={
          <Button
            size="lg"
            className="fixed inset-x-0 bottom-0 z-40 h-[calc(3.5rem+env(safe-area-inset-bottom))] w-auto justify-center rounded-none pb-[env(safe-area-inset-bottom)] font-semibold sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-12 sm:rounded-[var(--radius-panel)] sm:px-5 sm:pb-0 sm:shadow-md sm:ring-2 sm:ring-background focus-visible:ring-4 focus-visible:ring-foreground"
          />
        }
      >
        <MessageSquare data-icon="inline-start" aria-hidden />
        {tenant.assistant_label}
      </SheetTrigger>

      <SheetContent
        side="right"
        showCloseButton={false}
        overlay={!floating}
        finalFocus={() => (openerRef.current?.isConnected ? openerRef.current : true)}
        initialFocus={(type) => (type === "touch" ? true : inputRef.current)}
        className="overflow-hidden border-border bg-card shadow-none sm:data-[side=right]:inset-y-auto sm:data-[side=right]:bottom-6 sm:data-[side=right]:right-6 sm:data-[side=right]:h-[min(46rem,calc(100dvh-6rem))] [@media(max-height:500px)]:sm:data-[side=right]:bottom-3 [@media(max-height:500px)]:sm:data-[side=right]:h-[calc(100dvh-1.5rem)] sm:data-[side=right]:w-[24rem] sm:data-[side=right]:max-w-none sm:data-[side=right]:rounded-[var(--radius-panel)] sm:data-[side=right]:border sm:data-[side=right]:shadow-2xl"
      >
      {panel}
      </SheetContent>
    </Sheet>
  );
}
