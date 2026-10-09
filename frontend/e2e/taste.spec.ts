import { expect, test } from "@playwright/test";
import { PAGES, WIDTHS } from "./checks";

// Taste pass: the home hero has a real visual and one primary action, the home columns end level,
// no em-dash in visible text and no lime side or edge stripes. No LLM calls, logged out.

test("home hero shows the bank's mark, one primary action, and fits the first screen", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const hero = page.getByTestId("hero");
  await expect(hero.getByTestId("hero-mark")).toBeVisible();
  await expect(hero.getByRole("link", { name: "Log in to online banking" })).toHaveCount(1);
  const box = (await hero.boundingBox())!;
  expect(box.y + box.height, "hero ends inside the first screen").toBeLessThan(900);
  const cta = await hero.getByRole("link", { name: "Log in to online banking" }).boundingBox();
  expect(cta!.height, "CTA label stays on one line").toBeLessThan(60);
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), `overflow at ${width}`).toBeLessThanOrEqual(0);
  }
});

test("home: the task hub sits in the hero, and Announcements sit beside Customer groups at 1440 px", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  const hero = page.getByTestId("hero");
  // Every task is in the hub on the first screen.
  expect(await hero.getByTestId("tasks").getByRole("link").count()).toBeGreaterThanOrEqual(3);
  const news = (await page.getByTestId("announcements").boundingBox())!;
  const groups = (await page.getByRole("region", { name: "Products by customer group" }).boundingBox())!;
  expect(news.x + news.width, "Announcements sit left of the groups").toBeLessThanOrEqual(groups.x + 1);
  expect(Math.abs(news.y - groups.y), "both columns start at the same height").toBeLessThan(120);
});

for (const [name, path] of Object.entries(PAGES)) {
  test(`${name}: no em-dash in visible text and no lime stripes`, async ({ page }) => {
    await page.goto(path);
    // Document bodies (the article) are the knowledge base's own text, out of scope here.
    const text = await page.evaluate(() => { document.querySelectorAll("article").forEach((el) => ((el as HTMLElement).style.display = "none")); return document.body.innerText; });
    expect(text).not.toMatch(/[—–]/);
    // Tenant accent is decoration for the active tab and the logo only: no element draws it as a 3px side/edge border.
    const stripes = await page.evaluate(() => {
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--brand-accent").trim().toLowerCase();
      const probe = document.createElement("i");
      probe.style.color = accent;
      document.body.appendChild(probe);
      const rgb = getComputedStyle(probe).color;
      probe.remove();
      return [...document.querySelectorAll("*")].filter((el) => {
        const s = getComputedStyle(el);
        return (["Left", "Right", "Top", "Bottom"] as const).some(
          (side) => s[`border${side}Color`] === rgb && parseFloat(s[`border${side}Width`]) >= 2 && !(el.closest("nav") && side === "Bottom"),
        );
      }).length;
    });
    expect(stripes, "lime stripes").toBe(0);
  });
}
