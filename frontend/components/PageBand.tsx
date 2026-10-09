import { Fragment } from "react";

/** The bank's mark as a large tone-on-tone shape, cropped by the band's right edge. Decoration only. */
export function HeroMark({ className = "" }: { className?: string }) {
  return <div aria-hidden data-testid="hero-mark" className={`hero-mark pointer-events-none absolute aspect-square ${className}`} />;
}

/** Button on a primary-coloured band: the one treatment for "ask the assistant" there (outlined). */
export const bandButton =
  "press inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-[4px] border border-primary-foreground/50 px-4 py-2 text-sm font-semibold hover:bg-primary-foreground/10";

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
      <div className="mx-auto max-w-6xl px-4 py-10">
        <nav aria-label="Breadcrumb" className="text-[13px] text-primary-foreground/75">
          {crumbs.map((c, i) => (
            <Fragment key={c.label}>
              {i > 0 && <span aria-hidden> › </span>}
              {c.href ? <a href={c.href} className="-my-3.5 inline-block py-3.5 hover:text-primary-foreground hover:underline">{c.label}</a> : <span className={i === crumbs.length - 1 ? "text-primary-foreground" : ""}>{c.label}</span>}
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
