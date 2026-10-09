import { expect, type Page } from "@playwright/test";

export const WIDTHS = [375, 768, 1440];

// Every page type of the host site. Online banking's logged-in view is checked in demo.spec.ts.
export const PAGES = {
  home: "/",
  "customer group": "/personal",
  product: "/products/housing-loan",
  "help centre": "/help",
  "help document": "/help/fee-schedule", // tables: the widest content
  "online banking": "/dashboard",
};

/** No sideways scrolling at this width, and exactly one h1. */
export async function expectReadable(page: Page, width: number) {
  await page.setViewportSize({ width, height: 900 });
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(0);
  await expect(page.locator("h1")).toHaveCount(1);
}

/**
 * WCAG contrast ratio between a colour and what is behind it, in the browser.
 * `fg` may be translucent (e.g. text-foreground/40); it's blended over `bg` first.
 */
export function contrastScript() {
  // Any CSS colour (rgb, oklab, color-mix results…) to sRGB bytes, via a 1×1 canvas.
  const ctx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const parse = (c: string) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = c;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
    return a ? { r: r, g: g, b: b, a: a / 255 } : { r: 0, g: 0, b: 0, a: 0 };
  };
  const lum = ({ r, g, b }: { r: number; g: number; b: number }) => {
    const ch = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
  };
  // First opaque background colour at or above this element.
  const backgroundOf = (el: Element | null): string => {
    for (; el; el = el.parentElement) {
      const bg = getComputedStyle(el).backgroundColor;
      if (parse(bg).a > 0) return bg;
    }
    return "rgb(255, 255, 255)";
  };
  const ratio = (fgCss: string, bgCss: string) => {
    const f = parse(fgCss), b = parse(bgCss);
    const mix = (x: number, y: number) => x * f.a + y * (1 - f.a);
    const fg = { r: mix(f.r, b.r), g: mix(f.g, b.g), b: mix(f.b, b.b) };
    const [hi, lo] = [lum(fg), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
  };
  return { backgroundOf, ratio };
}
