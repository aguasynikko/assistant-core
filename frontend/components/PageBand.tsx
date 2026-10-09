import { Fragment } from "react";

/** The bank's mark as a large tone-on-tone shape, cropped by the band's right edge. Decoration only. */
export function HeroMark({ className = "" }: { className?: string }) {
  return <div aria-hidden data-testid="hero-mark" className={`hero-mark pointer-events-none absolute aspect-square ${className}`} />;
}

/**
 * Rice terraces drawn as four layered contours along the bottom of a primary-coloured band, in the band's
 * own foreground colour at low opacity. Decoration only.
 */
export function TerraceArt({ className = "" }: { className?: string }) {
  return (
    <svg aria-hidden data-testid="terrace-art" viewBox="0 0 1440 200" preserveAspectRatio="xMidYMax slice" className={`pointer-events-none absolute inset-x-0 bottom-0 -z-10 w-full text-primary-foreground ${className}`} fill="currentColor">
      <path opacity=".05" d="M0 70C220 30 420 110 700 70S1200 20 1440 64V200H0Z" />
      <path opacity=".07" d="M0 110C260 70 460 140 740 104S1180 70 1440 108V200H0Z" />
      <path opacity=".09" d="M0 145C240 112 500 170 760 140S1200 118 1440 146V200H0Z" />
      <path opacity=".12" d="M0 176C300 154 520 192 800 172S1220 158 1440 178V200H0Z" />
    </svg>
  );
}

/** Button on a primary-coloured band: the one treatment for "ask the assistant" there (outlined). */
export const bandButton =
  "press inline-flex min-h-[44px] items-center gap-2 whitespace-nowrap rounded-[4px] border border-primary-foreground/50 px-4 py-2 text-sm font-semibold hover:bg-primary-foreground/10";

/**
 * The header band shared by Customer-group, product, help and document pages: breadcrumb, title and a
 * line of meta or actions on the primary colour, with the bank's mark behind. The reading column
 * sits below it.
 */
export default function PageBand({ crumbs, title, text, children }: {
  crumbs: { label: string; href?: string }[];
  title: string;
  text?: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="relative isolate overflow-hidden bg-primary text-primary-foreground">
      <HeroMark className="-right-16 top-1/2 -z-10 h-[150%] -translate-y-1/2" />
      <TerraceArt className="h-24" />
      <div className="mx-auto max-w-6xl px-4 py-10">
        <nav aria-label="Breadcrumb" className="text-[13px] text-primary-foreground/75">
          {crumbs.map((c, i) => (
            <Fragment key={c.label}>
              {i > 0 && <span aria-hidden> › </span>}
              {c.href ? <a href={c.href} className="-mx-2 -my-3.5 inline-block px-2 py-3.5 hover:text-primary-foreground hover:underline">{c.label}</a> : <span className={i === crumbs.length - 1 ? "text-primary-foreground" : ""}>{c.label}</span>}
            </Fragment>
          ))}
        </nav>
        <h1 className="mt-3 max-w-3xl text-3xl font-bold leading-tight sm:text-[2.25rem]">{title}</h1>
        {text && <p className="mt-3 max-w-xl text-[17px] text-primary-foreground/85">{text}</p>}
        {children && <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">{children}</div>}
      </div>
    </section>
  );
}
