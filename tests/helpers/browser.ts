import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach } from "node:test";
import { type Browser, chromium, type Page } from "playwright";
import { type Cellar, startCellar } from "./cellar.ts";

interface Visit {
  path?: string;
  width?: number;
  /** Stop the time, so that it only moves on when the test says so. */
  hasClock?: boolean;
  /** Show the animations, which the other tests do without. */
  hasMotion?: boolean;
}

/**
 * Give the tests of a file a cellar and a browser, and check after every test
 * that the page had no errors.
 *
 * @returns the cellar, once it runs, and functions to use the browser
 */
export function setUpBrowser() {
  let browser: Browser;
  let problems: string[] = [];
  const setup = {
    cellar: undefined as unknown as Cellar,
    visit,
    /** Accept an error that the test causes on purpose. */
    expectProblem(text: string) {
      problems = problems.filter((problem) => !problem.includes(text));
    },
  };

  before(async () => {
    setup.cellar = await startCellar();
    browser = await chromium.launch({ channel: "chrome" });
  });
  beforeEach(async () => {
    problems = [];
    await setup.cellar.reset();
  });
  afterEach(async () => {
    await Promise.all(browser.contexts().map((context) => context.close()));
    assert.deepEqual(problems, []);
  });
  after(async () => {
    await browser.close();
    await setup.cellar.stop();
  });

  async function visit(
    session?: string,
    {
      path = "/en",
      width = 1280,
      hasClock = false,
      hasMotion = false,
    }: Visit = {},
  ) {
    const { origin } = setup.cellar;
    const context = await browser.newContext({
      viewport: { width, height: 860 },
      reducedMotion: hasMotion ? "no-preference" : "reduce",
    });
    context.setDefaultTimeout(3000);
    if (session) {
      await context.addCookies([
        {
          name: "__Host-cellar",
          value: session,
          url: origin.replace("http:", "https:"),
          secure: true,
          httpOnly: true,
        },
      ]);
    }
    const page = await context.newPage();
    page.on("pageerror", ({ message }) => problems.push(message));
    page.on("console", (message) => {
      // Also catches what the content security policy blocks.
      if (message.type() === "error") {
        problems.push(message.text());
      }
    });
    if (hasClock) {
      await page.clock.install();
    }
    await page.goto(origin + path);
    if (session) {
      await page.locator("body[data-ready]").waitFor();
    }
    return page;
  }

  return setup;
}

export const card = (page: Page, name: string) =>
  page.locator("[data-component='bottle-card']", { hasText: name });

export const dialogOf = (page: Page) =>
  page.locator("[data-component='wine-dialog']");

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole("button", { name, exact: true });

/** Wait until an element has this text. */
export const reads = (page: Page, selector: string, text: string) =>
  page
    .locator(selector)
    .filter({ hasText: text })
    .first()
    .waitFor({ state: "attached" });
