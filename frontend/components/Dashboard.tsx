"use client";

import { signIn, useSession } from "next-auth/react";
import { useEffect, useState } from "react";
import { CircleAlert, Lock, RefreshCw } from "lucide-react";
import Hotline from "./Hotline";
import { ASSISTANT_DOCK_ID } from "./OpenChatButton";
import { dataForOwner } from "@/lib/owner";
import type { Tenant } from "@/lib/tenant";
import { formatDate, hrefFor, slugifyHeading, type DocMeta } from "@/lib/content";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

type Account = {
  account_id: string; type: string; product_name: string; number_last4: string;
  current_balance: string; available_balance: string; currency: string; as_of: string;
};
type Tx = { account_id: string; number_last4: string; posted_at: string; description: string; amount: string };
type Loan = {
  loan_id: string; type: string; number_last4: string; principal: string; outstanding_balance: string;
  next_due_date: string | null; next_due_amount: string | null; status: string; as_of: string;
};

type AccountData = { accounts: Account[]; txs: Tx[]; loans: Loan[] };

const amount = (v: string | number) => Number(v).toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** "PHP 1,234.00" for running text; the Assistant and the documents use PHP too. */
const peso = (v: string | number) => `PHP ${amount(v)}`;
/** Currency code small beside a figure, so the figure leads. */
const Money = ({ v }: { v: string | number }) => (
  <span className="num whitespace-nowrap"><span className="me-1.5 text-[max(0.65em,11px)] font-semibold opacity-90">PHP</span>{" "}{amount(v)}</span>
);

// Times in the tenant's time zone (from config), independent of the viewer's computer.
function inTenantZone(iso: string, t: Tenant) {
  const d = new Date(new Date(iso).getTime() + t.utc_offset_hours * 3600_000);
  return { date: d.toISOString().slice(0, 10), h: d.getUTCHours(), min: d.getUTCMinutes() };
}
/** "Sep 30" */
const postedDay = (iso: string, t: Tenant) => formatDate(inTenantZone(iso, t).date, { short: true, year: false });
/** "Sep 30, 2026, 8:00 AM PHT" */
const asOfTime = (iso: string, t: Tenant) => {
  const x = inTenantZone(iso, t);
  return `${formatDate(x.date, { short: true })}, ${x.h % 12 || 12}:${String(x.min).padStart(2, "0")} ${x.h < 12 ? "AM" : "PM"} ${t.timezone_label}`;
};
/** A due date ("2026-10-15") as "Oct 15, 2026". */
const dueDate = (date: string) => formatDate(date, { short: true });

/** The product document that explains this loan type (docs.yaml `loan_type`). */
const loanDoc = (type: string, docs: DocMeta[]) => docs.find((d) => d.loan_type === type);
const loanName = (type: string, docs: DocMeta[]) => loanDoc(type, docs)?.title ?? `${type.charAt(0).toUpperCase()}${type.slice(1)} loan`;

/** The loan's own product document, at its repayment section when it has one. */
function repaymentHelp(type: string, docs: DocMeta[]) {
  const doc = loanDoc(type, docs);
  if (!doc) return null;
  const section = doc.headings?.find((h) => /repay/i.test(h));
  return { title: doc.title, href: `${hrefFor(doc)}${section ? `#${slugifyHeading(section)}` : ""}` };
}

function greeting(t: Tenant) {
  const h = inTenantZone(new Date().toISOString(), t).h;
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

type LoadError = "session" | "unavailable" | null;

export default function Dashboard({ tenant, docs }: { tenant: Tenant; docs: DocMeta[] }) {
  const { data: auth, status } = useSession();
  const loggedIn = Boolean(auth?.loggedIn);
  const owner = loggedIn ? auth?.ownerKey ?? null : null;
  // Account data is kept with the customer it was loaded for and shown only to that customer
  // (lib/owner.ts): if another customer logs in on the same tab, the previous figures never show.
  const [loaded, setLoaded] = useState<{ owner: string; data: AccountData } | null>(null);
  const [failed, setFailed] = useState<{ owner: string; attempt: number; kind: Exclude<LoadError, null> } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // "Show more transactions": asks the account service for more rows, for this customer only.
  const [txLimit, setTxLimit] = useState(10);
  const [moreTx, setMoreTx] = useState<{ owner: string; limit: number; txs: Tx[] } | null>(null);
  useEffect(() => {
    if (!owner || txLimit <= 10) return;
    let current = true;
    fetch(`/api/me/transactions?limit=${txLimit}`, { cache: "no-store" })
      .then((x) => (x.ok ? x.json() : Promise.reject(new Error(String(x.status)))))
      .then((t) => { if (current) setMoreTx({ owner, limit: txLimit, txs: t.transactions }); })
      .catch(() => {});   // keep the rows already on the page
    return () => { current = false; };
  }, [owner, txLimit]);

  useEffect(() => {
    if (!owner) return;
    let current = true;   // ignore a response that arrives after the customer changed
    // One retry after a short wait for a server-side hiccup (e.g. Keycloak busy on a loaded laptop);
    // a 401 means the session really ended, so that is shown at once.
    const get = (r: string, retry = true): Promise<any> => fetch(`/api/me/${r}`, { cache: "no-store" })
      .catch(() => null)
      .then((x) => {
        if (x?.ok) return x.json();
        if (retry && x?.status !== 401) return new Promise((ok) => setTimeout(ok, 1500)).then(() => get(r, false));
        throw new Error(String(x?.status ?? "network"));
      });
    Promise.all([get("balances"), get("transactions?limit=10"), get("loans")])
      .then(([b, t, l]) => { if (current) setLoaded({ owner, data: { accounts: b.accounts, txs: t.transactions, loans: l.loans } }); })
      .catch((e: Error) => { if (current) setFailed({ owner, attempt, kind: e.message === "401" ? "session" : "unavailable" }); });
    return () => { current = false; };
  }, [owner, attempt]);
  const data = dataForOwner(loaded, owner);
  // The rows shown: the first page, or the longer list once the customer asked for more (same customer only).
  const shownTx = moreTx && moreTx.owner === owner && moreTx.limit === txLimit ? moreTx.txs : data?.txs ?? [];
  // A failure is shown only to the customer it happened to, and goes away when they retry.
  const error: LoadError = failed && failed.owner === owner && failed.attempt === attempt ? failed.kind : null;

  if (status === "loading") return <div className="mx-auto max-w-6xl px-4 py-16 text-muted-foreground">Loading…</div>;

  if (!loggedIn) {
    return (
      <div className="mx-auto grid max-w-6xl place-items-center px-4 py-16">
        <div className="w-full max-w-md rounded-[var(--radius-panel)] border border-border bg-white p-8">
          <div className="flex items-center gap-3">
            <Lock aria-hidden className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold">Online banking</h1>
          </div>
          <p className="mt-3 leading-relaxed text-muted-foreground">
            See your accounts, recent transactions and loans, and ask the assistant about them.
          </p>
          <p className="mt-3 leading-relaxed text-muted-foreground">{tenant.login_note}</p>
          <button
            onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-[4px] bg-primary px-5 py-3 font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Lock aria-hidden className="h-4 w-4" /> Log in to online banking
          </button>
        </div>
      </div>
    );
  }

  const accounts = data?.accounts ?? [];
  const loans = data?.loans ?? [];
  const pastDue = loans.filter((l) => l.status === "past_due");
  const total = accounts.reduce((s, a) => s + Number(a.current_balance), 0);
  const owed = loans.reduce((s, l) => s + Number(l.outstanding_balance), 0);
  const next = loans
    .filter((l) => l.next_due_date && l.next_due_amount)
    .sort((a, b) => (a.next_due_date! < b.next_due_date! ? -1 : 1))[0];
    const productOf = (id: string) => accounts.find((a) => a.account_id === id)?.product_name ?? "Account";
  const asOf = accounts[0]?.as_of;
  const support = tenant.support ?? {};
  const callUs = support.hotline
    ? <>call us at <Hotline number={support.hotline} className="text-primary" />{support.hours ? ` (${support.hours})` : ""}</>
    : "visit any branch";
  const th = "h-auto px-4 py-2.5 text-sm font-semibold";
  const cell = "bg-white px-5 py-5 max-sm:flex max-sm:flex-wrap max-sm:items-baseline max-sm:justify-between max-sm:gap-x-3 max-sm:py-3";
  const figure = "num mt-1 font-heading text-[1.65rem] font-semibold max-sm:mt-0 max-sm:text-xl";
  const loading = !data && !error;
  const errorOnly = !data && Boolean(error); // nothing to show but the error: no empty tables
  // Phones: the number and account move under the name, and Available is left out (Current stays).
  const phoneHidden = "hidden sm:table-cell";
  const panel = "min-w-0 rounded-[var(--radius-panel)] border border-border bg-white";
  const alertCls = "px-4 py-3 border-negative/40 bg-white *:[svg]:text-negative";

  return (
    <div className="mx-auto grid max-w-6xl items-start gap-6 px-4 py-6 sm:py-8 xl:grid-cols-[minmax(0,1.86fr)_minmax(0,1fr)] xl:has-[[data-collapsed=true]]:grid-cols-1">
      {/* About 65% for the banking canvas, about 35% for the In-app assistant as a full-height wing. */}
      <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
        {/* Welcome */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">{greeting(tenant)}, {auth?.user?.name}</h1>
            <p className="num mt-1 text-sm text-muted-foreground">{asOf ? `Balances as of ${asOfTime(asOf, tenant)}` : error ? "Balances not available" : "Loading your accounts…"}</p>
          </div>
        </div>

        {error === "session" && (
          <Alert className={alertCls}>
            <CircleAlert aria-hidden />
            <AlertTitle className="font-semibold text-negative">Your session has ended</AlertTitle>
            <AlertDescription className="text-foreground">
              <p>For your security, online banking logs you out after a while. Log in again to see your accounts.</p>
              <button
                onClick={() => signIn("keycloak", { callbackUrl: "/dashboard" })}
                className="mt-3 inline-flex items-center gap-2 rounded-[4px] bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Lock aria-hidden className="size-4" /> Log in again
              </button>
            </AlertDescription>
          </Alert>
        )}
        {error === "unavailable" && (
          <Alert className={alertCls}>
            <CircleAlert aria-hidden />
            <AlertTitle className="font-semibold text-negative">We couldn’t load your accounts</AlertTitle>
            <AlertDescription className="text-foreground">
              <p>This is a problem on our side, not with your accounts. Try again in a moment. If it keeps happening, {callUs}.</p>
              <button
                onClick={() => setAttempt((n) => n + 1)}
                className="mt-3 inline-flex items-center gap-2 rounded-[4px] border border-primary/40 bg-white px-4 py-2 font-semibold text-primary hover:bg-muted"
              >
                <RefreshCw aria-hidden className="size-4" /> Try again
              </button>
            </AlertDescription>
          </Alert>
        )}

        {pastDue.map((l) => {
          const help = repaymentHelp(l.type, docs);
          return (
            <Alert key={l.loan_id} className={alertCls}>
              <CircleAlert aria-hidden />
              <AlertTitle className="font-semibold text-negative">Your {loanName(l.type, docs)} payment is past due</AlertTitle>
              <AlertDescription className="num text-foreground">
                <p>
                  {l.next_due_amount && l.next_due_date
                    ? `${peso(l.next_due_amount)} on loan •••• ${l.number_last4} was due on ${dueDate(l.next_due_date)}. `
                    : `A payment on loan •••• ${l.number_last4} is overdue. `}
                  Please pay as soon as you can. If you can’t pay the full amount, {callUs} to talk about your options.
                </p>
                {help && <p className="mt-1"><a href={help.href} className="-my-3 flex min-h-[44px] w-fit items-center font-semibold text-primary">How to pay: {help.title}</a></p>}
              </AlertDescription>
            </Alert>
          );
        })}

        {/* Summary: gap-px over a border-coloured background draws the dividers. On phones each cell is one
            row (label left, figure right) so the accounts start on the first screen. */}
        <section hidden={errorOnly} aria-label="Summary" className="grid gap-px overflow-hidden rounded-[var(--radius-panel)] border border-border bg-border sm:grid-cols-3">
          <div className={cell}>
            <p className="text-sm text-muted-foreground">Total deposits</p>
            <p className={figure + " text-primary"}>{data ? <Money v={total} /> : "-"}</p>
          </div>
          <div className={cell}>
            <p className="text-sm text-muted-foreground">Loan balance</p>
            <p className={figure}>{data ? <Money v={owed} /> : "-"}</p>
          </div>
          <div className={cell}>
            <p className="text-sm text-muted-foreground">Next payment</p>
            {/* A late payment shows its date here, in ink, marked "Past due"; its amount is said once, in the
                past-due Alert above. A payment that is not late shows its amount and date. */}
            {next?.status === "past_due" ? (
              <>
                <p className={figure}>{dueDate(next.next_due_date!)}</p>
                <p className="num text-[13px] text-muted-foreground max-sm:basis-full"><span className="font-semibold text-foreground">Past due</span><span className="sm:hidden">. </span><span className="sm:block">Amount in the alert above</span></p>
              </>
            ) : (
              <>
                <p className={figure}>{next ? <Money v={next.next_due_amount!} /> : "-"}</p>
                {next && <p className="num text-[13px] text-muted-foreground max-sm:basis-full">Due {dueDate(next.next_due_date!)}</p>}
              </>
            )}
          </div>
        </section>

        {/* Deposit accounts */}
        <section hidden={errorOnly} aria-labelledby="acc-h" className={panel}>
          <h2 id="acc-h" className="border-b border-border px-5 py-3 text-lg font-semibold">Deposit accounts</h2>
          <Table className="num text-[15px]">
            <TableHeader className="border-b-2 border-primary bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={th}>Account</TableHead>
                <TableHead scope="col" className={`${th} ${phoneHidden}`}>Number</TableHead>
                <TableHead scope="col" className={`${th} ${phoneHidden} text-right`}>Available</TableHead>
                <TableHead scope="col" className={`${th} text-right`}>Current</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((a) => (
                <TableRow key={a.account_id}>
                  <TableCell className="whitespace-normal px-4 py-3 font-semibold">{a.product_name}<span className="block text-[13px] font-normal text-muted-foreground sm:hidden">•••• {a.number_last4}</span><span className="block text-[13px] font-normal text-muted-foreground sm:hidden">Available <Money v={a.available_balance} /></span></TableCell>
                  <TableCell className={`px-4 py-3 text-muted-foreground ${phoneHidden}`}>•••• {a.number_last4}</TableCell>
                  <TableCell className={`px-4 py-3 text-right ${phoneHidden}`}><Money v={a.available_balance} /></TableCell>
                  <TableCell className="px-4 py-3 text-right font-semibold"><Money v={a.current_balance} /></TableCell>
                </TableRow>
              ))}
              {loading && <TableRow><TableCell colSpan={4} className="px-4 py-5 text-muted-foreground">Loading…</TableCell></TableRow>}
            </TableBody>
          </Table>
        </section>

        {/* Transactions */}
        <section hidden={errorOnly} aria-labelledby="tx-h" className={panel}>
          <h2 id="tx-h" className="border-b border-border px-5 py-3 text-lg font-semibold">Recent transactions</h2>
          <Table className="num text-[15px]">
            <TableHeader className="border-b-2 border-primary bg-muted">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className={th}>Date</TableHead>
                <TableHead scope="col" className={th}>Description</TableHead>
                <TableHead scope="col" className={`${th} ${phoneHidden}`}>Account</TableHead>
                <TableHead scope="col" className={`${th} text-right`}>Amount</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shownTx.map((t, i) => {
                const credit = Number(t.amount) >= 0;
                return (
                  <TableRow key={i}>
                    <TableCell className="px-4 py-3 text-muted-foreground">{postedDay(t.posted_at, tenant)}</TableCell>
                    <TableCell className="whitespace-normal px-4 py-3">
                      {t.description}
                      <span className="block text-[13px] text-muted-foreground sm:hidden">{productOf(t.account_id)} <span className="whitespace-nowrap">•••• {t.number_last4}</span></span>
                    </TableCell>
                    <TableCell className={`px-4 py-3 text-[13px] text-muted-foreground ${phoneHidden}`}>{productOf(t.account_id)} <span className="whitespace-nowrap">•••• {t.number_last4}</span></TableCell>
                    <TableCell className={`px-4 py-3 text-right font-semibold ${credit ? "text-positive" : "text-foreground"}`}>
                      {credit ? "+" : "−"}<Money v={Math.abs(Number(t.amount))} />
                    </TableCell>
                  </TableRow>
                );
              })}
              {data && data.txs.length === 0 && <TableRow><TableCell colSpan={4} className="px-4 py-5 text-muted-foreground">No recent transactions.</TableCell></TableRow>}
              {loading && <TableRow><TableCell colSpan={4} className="px-4 py-5 text-muted-foreground">Loading…</TableCell></TableRow>}
            </TableBody>
          </Table>
          {data && txLimit === 10 && data.txs.length >= 10 && (
            <div className="border-t border-border px-5 py-3">
              <button type="button" onClick={() => setTxLimit(50)} className="text-sm font-semibold text-primary hover:underline">Show more transactions</button>
            </div>
          )}
        </section>

        {/* Loans */}
        <section hidden={errorOnly} aria-labelledby="loan-h" className={panel}>
          <h2 id="loan-h" className="border-b border-border px-5 py-3 text-lg font-semibold">Loans</h2>
          <ul className="grid gap-px overflow-hidden rounded-b-[var(--radius-panel)] bg-border sm:grid-cols-2 sm:[&>li:last-child:nth-child(odd)]:col-span-2">
            {loans.map((l) => (
              <li key={l.loan_id} className="bg-white px-5 py-4">
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{loanName(l.type, docs)}</span>
                  <Badge
                    variant="outline"
                    className={`ml-auto font-semibold ${l.status === "past_due" ? "border-negative/40 bg-negative/5 text-negative" : "border-positive/40 bg-positive/5 text-positive"}`}
                  >
                    {l.status === "past_due" ? "Past due" : "Current"}
                  </Badge>
                </div>
                <div className="num mt-0.5 text-[13px] text-muted-foreground">•••• {l.number_last4}</div>
                <dl className="num mt-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <dt className="text-muted-foreground">Outstanding</dt>
                  <dd className="text-right font-semibold"><Money v={l.outstanding_balance} /></dd>
                  {l.next_due_date && l.next_due_amount && (
                    <>
                      {/* A late payment's amount is said once, in the past-due Alert. */}
                      {l.status !== "past_due" && (
                        <>
                          <dt className="text-muted-foreground">Next payment</dt>
                          <dd className="text-right font-semibold"><Money v={l.next_due_amount} /></dd>
                        </>
                      )}
                      <dt className="text-muted-foreground">Due date</dt>
                      <dd className="text-right">{dueDate(l.next_due_date)}</dd>
                    </>
                  )}
                </dl>
              </li>
            ))}
            {data && loans.length === 0 && <li className="bg-white px-5 py-5 text-sm text-muted-foreground sm:col-span-2">No loans.</li>}
            {loading && <li className="bg-white px-5 py-5 text-sm text-muted-foreground sm:col-span-2">Loading…</li>}
          </ul>
        </section>
      </div>

      {/* The In-app assistant (ChatWidget `docked`) renders here: beside the accounts on wide
          screens; below xl the assistant is the sheet opened from the bottom bar instead. */}
      <div id={ASSISTANT_DOCK_ID} className="hidden min-w-0 xl:sticky xl:top-28 xl:block xl:data-[collapsed=true]:hidden" />
    </div>
  );
}

