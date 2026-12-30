import assert from "node:assert/strict";
import { test } from "node:test";
import type { Page } from "playwright";
import {
  button,
  card,
  dialogOf,
  reads,
  setUpBrowser,
} from "./helpers/browser.ts";

const POLL = 10_000;
const MINUTE = 60_000;

const setup = setUpBrowser();
const { visit } = setup;

const status = (page: Page) => page.locator("[data-status] .word");

async function setHidden(page: Page, isHidden: boolean) {
  await page.evaluate((hidden) => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => hidden,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  }, isHidden);
}

test("two guests see each other's changes", async () => {
  await setup.cellar.addShare();
  const ann = await visit(await setup.cellar.addGuest("Ann"), {
    hasClock: true,
  });
  const bo = await visit(await setup.cellar.addGuest("Bo"));
  await card(bo, "First Red").click();
  await button(bo, "This bottle is empty").click();
  await reads(bo, "output.count", "None left");

  await ann.locator("[data-view='archive']").click();
  assert.ok(!(await card(ann, "First Red").isVisible()));
  await ann.clock.runFor(POLL);
  await card(ann, "First Red").click();
  await ann.getByText(/Bo emptied a bottle on/).waitFor();
  assert.ok(!(await dialogOf(ann).locator(".undo").isVisible()));
});

test("an update leaves a comment that someone is writing", async () => {
  await setup.cellar.addShare();
  const page = await visit(await setup.cellar.addGuest("Ann"), {
    hasClock: true,
  });
  await card(page, "First Red").click();
  const comment = page.getByLabel("Comment");
  await comment.fill("Half a sen");
  await setup.cellar.query(
    "INSERT INTO ratings (wine_id, stars, comment) VALUES (1, 5, 'New')",
  );
  await page.clock.runFor(POLL);
  await page.getByText("New", { exact: true }).waitFor();
  assert.equal(await comment.inputValue(), "Half a sen");
  assert.ok(
    await comment.evaluate((field) => field === document.activeElement),
  );
});

test("a hidden page pauses, and asks again when it is back", async () => {
  const page = await visit(await setup.cellar.addOwner(), { hasClock: true });
  await reads(page, "[data-status] .word", "Live");
  await setHidden(page, true);
  await reads(page, "[data-status] .word", "Paused");
  let requests = 0;
  page.on("request", () => {
    requests += 1;
  });
  await page.clock.runFor(5 * MINUTE);
  assert.equal(requests, 0);
  await setup.cellar.query(
    "INSERT INTO bottle_changes (wine_id, change) VALUES (2, 1)",
  );
  await setHidden(page, false);
  await reads(page, "[data-wine='2'] .status", "4 bottles");
  await reads(page, "[data-status] .word", "Live");
});

test("ten minutes without a touch pauses, and a touch wakes it", async () => {
  const page = await visit(await setup.cellar.addOwner(), { hasClock: true });
  let requests = 0;
  page.on("request", () => {
    requests += 1;
  });
  // Every answer has to come in before the next request can start.
  for (
    let turn = 0;
    turn < 62 && (await status(page).innerText()) === "Live";
    turn += 1
  ) {
    const answer = page
      .waitForResponse(/readState/, { timeout: 300 })
      .catch(() => undefined);
    await page.clock.runFor(POLL);
    await answer;
  }
  await reads(page, "[data-status] .word", "Paused");
  assert.ok(requests >= 55 && requests <= 61, `${requests} requests`);
  const before = requests;
  await page.clock.runFor(5 * MINUTE);
  assert.equal(requests, before);
  await page.keyboard.press("Shift");
  await reads(page, "[data-status] .word", "Live");
});

test("a lost connection shows, and comes back", async () => {
  const page = await visit(await setup.cellar.addOwner(), { hasClock: true });
  await page.context().setOffline(true);
  await page.clock.runFor(POLL);
  await reads(page, "[data-status] .word", "Reconnecting");
  await page.context().setOffline(false);
  await reads(page, "[data-status] .word", "Live");
  setup.expectProblem("ERR_INTERNET_DISCONNECTED");
});

test("an open page of a guest closes when the access ends", async () => {
  await setup.cellar.addShare();
  const page = await visit(await setup.cellar.addGuest("Ann"), {
    hasClock: true,
  });
  await setup.cellar.query("UPDATE shares SET expires_at = now()");
  await page.clock.runFor(POLL);
  await page.getByRole("heading", { name: "Your access has ended" }).waitFor();
  // Chrome reports the refused request.
  setup.expectProblem("401");
});
