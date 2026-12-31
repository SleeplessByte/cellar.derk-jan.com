import assert from "node:assert/strict";
import { beforeEach, describe, test } from "node:test";
import type { Page } from "playwright";
import {
  button,
  card,
  dialogOf,
  reads,
  setUpBrowser,
} from "./helpers/browser.ts";

const setup = setUpBrowser();
const { visit } = setup;

describe("the way in", () => {
  test("the owner logs in by mail, and logs out", async () => {
    const page = await visit(undefined, { path: "/en/login" });
    await page.getByLabel("Email of the owner").fill("owner@example.com");
    await button(page, "Send me a login link").click();
    await page.getByRole("heading", { name: "Check your email" }).waitFor();
    await setup.cellar.settle();
    const link = setup.cellar.mails[0].match(/https?:\/\/\S+token=\S+/)![0];
    const { pathname, search } = new URL(link);
    await page.goto(setup.cellar.origin + pathname + search);
    await button(page, "Log in").click();
    await page.locator("body[data-ready]").waitFor();
    await button(page, "Share").waitFor();
    await button(page, "Log out").click();
    await page.getByLabel("Email of the owner").waitFor();
  });

  test("a guest joins with a name", async () => {
    const share = await setup.cellar.addShare();
    const page = await visit(undefined, { path: `/en/share/${share}` });
    await page.getByLabel("Your name").fill("<b>Ann</b>");
    await button(page, "Come in").click();
    await page.getByText("You are here as <b>Ann</b>.").waitFor();
    assert.equal(await button(page, "Share").count(), 0);
    await card(page, "Second White").click();
    assert.equal(await button(page, "Add a bottle").count(), 0);
  });
});

describe("looking around", () => {
  let page: Page;

  beforeEach(async () => {
    page = await visit(await setup.cellar.addOwner());
  });

  test("the wines stand on their shelves", async () => {
    const due = page.locator(
      "[data-shelf='due'] [data-component='bottle-card']",
    );
    assert.equal(await due.count(), 2);
    assert.match(await due.first().innerText(), /First Red.*Drink soon/s);
    const white = card(page, "Second White");
    assert.equal(await white.locator(".times").innerText(), "×3");
    assert.match(await white.innerText(), /3 bottles/);
    const single = card(page, "First Red").locator(".times");
    assert.ok(!(await single.isVisible()));
    assert.equal(
      await page.locator("[data-view='cellar'] .count").innerText(),
      "7",
    );
  });

  test("the bottles are drawn", async () => {
    const isDrawn = () => {
      const canvas = document.querySelector<HTMLCanvasElement>(
        "[data-component='bottle-card'] canvas",
      )!;
      const { width, height } = canvas;
      const { data } = canvas
        .getContext("2d")!
        .getImageData(width / 2, height * 0.7, 1, 1);
      return data[3] > 0;
    };
    await page.waitForFunction(isDrawn);
    await page.locator(".stage.--drawn").first().waitFor();
  });

  test("search finds grapes and dishes", async () => {
    const search = page.getByLabel(/search/i);
    await search.fill("oyster");
    await reads(page, ".found", "1 found");
    assert.ok(await card(page, "Second White").isVisible());
    assert.ok(!(await card(page, "First Red").isVisible()));
    await search.fill("nothing like this");
    await page.getByText("No wine matches that").waitFor();
  });

  test("the filter counts and hides", async () => {
    const pink = page.locator("[data-type='Rosé']");
    assert.equal(await pink.locator(".count").innerText(), "1");
    await pink.click();
    assert.equal(await pink.getAttribute("aria-pressed"), "true");
    assert.ok(!(await card(page, "First Red").isVisible()));
    assert.ok(await card(page, "Third Pink").isVisible());
  });

  test("the map shows a wine where it grew", async () => {
    await page.locator("[data-view='map']").click();
    await page.locator(".map-bottle").first().waitFor();
    assert.equal(await page.locator(".map-bottle:visible").count(), 5);
    assert.match(page.url(), /#map$/);
    await page.locator(".map-bottle").first().click();
    await dialogOf(page).waitFor();
  });

  test("the address opens a view", async () => {
    await page.goto(`${setup.cellar.origin}/en#archive`);
    await page.getByRole("heading", { name: "Nothing finished yet" }).waitFor();
  });

  test("the dialog steps through the wines and closes", async () => {
    await card(page, "First Red").click();
    const dialog = dialogOf(page);
    await reads(page, ".position", "1 of 5");
    assert.match(await dialog.innerText(), /13\.5%/);
    await button(page, "Next wine").click();
    await reads(page, "#wine-name", "Fifth Orange");
    await button(page, "Previous wine").click();
    await button(page, "Previous wine").click();
    await reads(page, "#wine-name", "Fourth Port");
    assert.match(await dialog.innerText(), /no vintage/);
    await button(page, "Back").click();
    await page.locator("[data-side='back'][aria-pressed='true']").waitFor();
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
  });

  test("the keyboard turns the bottle", async () => {
    await card(page, "First Red").focus();
    await page.keyboard.press("Enter");
    const slider = page.getByRole("slider");
    await slider.focus();
    for (let press = 0; press < 8; press += 1) {
      await page.keyboard.press("ArrowRight");
    }
    await page.locator("[data-side='back'][aria-pressed='true']").waitFor();
    assert.equal(await slider.getAttribute("aria-valuetext"), "Back");
  });
});

describe("a finished bottle", () => {
  const onDueShelf = (page: Page) =>
    page
      .locator(
        "[data-shelf='due'] [data-component='bottle-card']:visible .name",
      )
      .allInnerTexts();

  test("stays for a day, in grey, at the end of its shelf", async () => {
    const page = await visit(await setup.cellar.addOwner(), {
      hasMotion: true,
    });
    const red = card(page, "First Red");
    const place = async () => (await red.boundingBox())!.x;
    const before = await place();
    await red.click();
    await button(page, "This bottle is empty").click();
    await reads(page, "output.count", "None left");
    // Behind the dialog, nothing moves yet.
    assert.deepEqual(await onDueShelf(page), [
      "First Red 2021",
      "Fifth Orange 2021",
    ]);

    await page.keyboard.press("Escape");
    await page.locator(".--finished", { hasText: "First Red" }).waitFor();
    assert.deepEqual(await onDueShelf(page), [
      "Fifth Orange 2021",
      "First Red 2021",
    ]);
    // A card that slides as a whole goes behind the board of the next one.
    assert.equal(await red.evaluate((card) => card.getAnimations().length), 0);
    const slides = await red
      .locator(".caption")
      .evaluate((caption) =>
        Promise.all(caption.getAnimations().map(({ finished }) => finished)),
      );
    assert.equal(slides.length, 1);
    const after = await place();
    assert.ok(after > before);

    await page.reload();
    await page.locator("body[data-ready]").waitFor();
    assert.deepEqual(await onDueShelf(page), [
      "Fifth Orange 2021",
      "First Red 2021",
    ]);
    assert.ok(Math.abs((await place()) - after) < 1);
    await reads(page, "[data-view='cellar'] .count", "6");
  });

  test("is only in the archive after that day", async () => {
    await setup.cellar.query(
      "INSERT INTO bottle_changes (wine_id, change, changed_at) VALUES (1, -1, now() - interval '25 hours')",
    );
    const page = await visit(await setup.cellar.addOwner());
    assert.deepEqual(await onDueShelf(page), ["Fifth Orange 2021"]);
    await page.locator("[data-view='archive']").click();
    assert.ok(await card(page, "First Red").isVisible());
  });
});

test("the Dutch page is Dutch, and the link keeps the view", async () => {
  const page = await visit(await setup.cellar.addOwner(), { path: "/nl" });
  assert.match(await card(page, "First Red").innerText(), /Snel drinken/);
  await card(page, "First Red").click();
  await page.getByText("Uiterlijk openen").waitFor();
  await page.keyboard.press("Escape");
  await page.locator("[data-view='archive']").click();
  await page.locator("[data-component='language']").click();
  await page.waitForURL(/\/en#archive$/);
  await page.getByRole("heading", { name: "Nothing finished yet" }).waitFor();
});

describe("changing something", () => {
  test("the last bottle moves to the archive, and back", async () => {
    const page = await visit(await setup.cellar.addOwner());
    await card(page, "First Red").click();
    await button(page, "This bottle is empty").click();
    await reads(page, "[data-component='toast']", "Moved to the archive");
    await page.getByText(/Derk-Jan emptied a bottle on/).waitFor();
    assert.ok(await button(page, "This bottle is empty").isDisabled());
    await page.keyboard.press("Escape");
    await page.locator("[data-view='archive']").click();
    assert.match(await card(page, "First Red").innerText(), /Finished/);

    await card(page, "First Red").click();
    await dialogOf(page).locator(".undo").click();
    await reads(page, ".count", "1 bottle in the cellar");
  });

  test("the owner adds a bottle, and takes it away", async () => {
    const page = await visit(await setup.cellar.addOwner());
    await card(page, "Second White").click();
    await button(page, "Add a bottle").click();
    await reads(page, "output.count", "4 bottles in the cellar");

    await button(page, /^Take a bottle away/).click();
    await reads(page, "output.count", "3 bottles in the cellar");
    assert.equal(await page.getByText(/emptied a bottle on/).count(), 0);
    await button(page, "Undo").click();
    await reads(page, "output.count", "4 bottles in the cellar");
  });

  test("a wine whose only bottle is taken away is not in the archive", async () => {
    const page = await visit(await setup.cellar.addOwner());
    const red = card(page, "First Red");
    await red.click();
    await button(page, /^Take a bottle away/).click();
    await reads(page, "output.count", "0 bottles in the cellar");
    await page.keyboard.press("Escape");
    await red.waitFor({ state: "hidden" });
    await page.locator("[data-view='archive']").click();
    await page.getByRole("heading", { name: "Nothing finished yet" }).waitFor();
    assert.ok(!(await red.isVisible()));
    await reads(page, "[data-view='archive'] .count", "0");

    await button(page, "Undo").click();
    await page.locator("[data-view='cellar']").click();
    await red.waitFor();
  });

  test("only the owner finds a wine that was taken away, and adds it again", async () => {
    await setup.cellar.query("DELETE FROM bottle_changes WHERE wine_id = 1");
    await setup.cellar.addShare();
    const guest = await visit(await setup.cellar.addGuest("Ann"));
    await guest.getByRole("searchbox").fill("first red");
    await reads(guest, ".found", "0 found");
    assert.ok(!(await card(guest, "First Red").isVisible()));

    const page = await visit(await setup.cellar.addOwner());
    const red = card(page, "First Red");
    assert.ok(!(await red.isVisible()));
    await page.getByRole("searchbox").fill("first red");
    await reads(page, ".found", "1 found");
    assert.match(await red.innerText(), /Not in the cellar/);
    await red.click();
    await button(page, "Add a bottle").click();
    await reads(page, "output.count", "1 bottle in the cellar");
    await page.keyboard.press("Escape");
    await page.locator("[data-shelf='due']").getByText("First Red").waitFor();
    assert.match(await red.innerText(), /Drink soon/);
  });

  test("a rating can be written, edited and removed", async () => {
    const page = await visit(await setup.cellar.addOwner());
    const ratings = page.locator("[data-component='ratings']");
    await card(page, "First Red").click();
    await button(page, "Save").click();
    await page.getByText("Give some stars, or write a comment.").waitFor();
    await ratings.locator("label[for='stars-4']").click();
    await page.getByLabel("Comment").fill("<i>Good</i>");
    await button(page, "Save").click();
    await ratings.getByText("<i>Good</i>").waitFor();
    assert.ok(!(await button(page, "Save").isVisible()));

    await button(page, "Edit").click();
    assert.ok(await page.getByLabel("4 stars").isChecked());
    await button(page, "No stars").click();
    await page.getByLabel("Comment").fill("Only words");
    await button(page, "Save").click();
    await ratings.getByText("Only words").waitFor();
    assert.equal(await ratings.locator(".symbols").innerText(), "");

    await button(page, "Remove").click();
    await button(page, "Sure? Remove").click();
    await button(page, "Save").waitFor();
    assert.equal(await ratings.locator(".rating").count(), 0);
  });

  test("the owner shares, and ends it", async () => {
    const page = await visit(await setup.cellar.addOwner());
    await button(page, "Share").click();
    await button(page, "Create a link for 24 hours").click();
    const link = page.locator("[data-component='share-dialog'] .link");
    await link.waitFor();
    assert.match(
      await link.inputValue(),
      /^https:\/\/cellar\.derk-jan\.com\/S\/[0-9A-HJKMNP-TV-Z]{20}$/,
    );
    const code = page.getByAltText("QR code of the share link");
    const isLoaded = await code.evaluate((image: HTMLImageElement) =>
      image.decode().then(() => image.naturalWidth > 0),
    );
    assert.ok(isLoaded);
    // 29 squares and a border of 2, of 10 units each. Small letters need more.
    const svg = decodeURIComponent((await code.getAttribute("src"))!);
    assert.match(svg, /viewBox="0 0 330 330"/);
    await button(page, "End access now").click();
    await button(page, "Sure? End access for everyone").click();
    await page.getByText("have no access any more").waitFor();
    await button(page, "Create a link for 24 hours").waitFor();
  });
});

test("on a phone, the search takes over the bar until it is closed", async () => {
  const page = await visit(await setup.cellar.addOwner(), { width: 320 });
  const field = page.getByRole("searchbox");
  const share = button(page, "Share");
  assert.ok(!(await field.isVisible()));
  const tabs = (await page.getByRole("navigation").boundingBox())!;
  const icon = (await button(page, "Search wines").boundingBox())!;
  const last = (await share.boundingBox())!;
  assert.ok(tabs.x + tabs.width <= icon.x, "the tabs run into the icons");
  assert.ok(last.x + last.width <= 320, "the bar is wider than the phone");

  for (const close of [
    () => button(page, "Close search").click(),
    () => page.keyboard.press("Escape"),
  ]) {
    await button(page, "Search wines").click();
    assert.ok(await field.evaluate((it) => it === document.activeElement));
    assert.ok(!(await share.isVisible()));
    await page.keyboard.type("oyster");
    await reads(page, ".found", "1 found");
    assert.ok(!(await card(page, "First Red").isVisible()));

    await close();
    assert.ok(!(await field.isVisible()));
    assert.ok(await share.isVisible());
    assert.ok(await card(page, "First Red").isVisible());
    assert.ok(
      await button(page, "Search wines").evaluate(
        (it) => it === document.activeElement,
      ),
    );
  }
});

test("nothing is wider than a phone", async () => {
  const page = await visit(await setup.cellar.addOwner(), { width: 360 });
  const isTooWide = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
  assert.ok(!(await isTooWide()));
  const emptyEnd = await page
    .locator("[data-shelf='2. Next year'] .row")
    .evaluate((row) => {
      row.scrollLeft = row.scrollWidth;
      const end = row.lastElementChild!.getBoundingClientRect().right;
      return innerWidth - end;
    });
  assert.ok(emptyEnd < 40, `${emptyEnd}px after the last bottle`);
  await page.locator("[data-view='map']").click();
  await page.locator(".map-bottle").first().waitFor();
  assert.ok(!(await isTooWide()));
  await page.locator("[data-view='cellar']").click();
  await card(page, "First Red").click();
  assert.ok(!(await isTooWide()));
  await button(page, "Close").click();
  await dialogOf(page).waitFor({ state: "hidden" });
});
