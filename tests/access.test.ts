import assert from "node:assert/strict";
import { after, before, beforeEach, describe, test } from "node:test";
import { type Cellar, hash, startCellar } from "./helpers/cellar.ts";
import { LABELS, WINES } from "./helpers/wines.ts";

// The local database cannot run two transactions at the same moment.
const needsPostgres = !process.env.TEST_DATABASE_URL && "needs a real Postgres";

let cellar: Cellar;

before(async () => {
  cellar = await startCellar();
});
beforeEach(() => cellar.reset());
after(() => cellar.stop());

interface Options {
  session?: string;
  origin?: string | null;
  accept?: string;
}

function headersFor({ session, origin = cellar.origin, accept }: Options) {
  const headers = new Headers();
  if (accept !== undefined) {
    headers.set("Accept-Language", accept);
  }
  if (session) {
    headers.set("Cookie", `__Host-cellar=${session}`);
  }
  if (origin !== null) {
    headers.set("Origin", origin);
  }
  return headers;
}

const open = (path: string, options: Options = {}) =>
  fetch(cellar.origin + path, {
    headers: headersFor(options),
    redirect: "manual",
  });

const submit = (
  path: string,
  fields: Record<string, string>,
  options: Options = {},
) =>
  fetch(cellar.origin + path, {
    method: "POST",
    headers: headersFor(options),
    body: new URLSearchParams(fields),
    redirect: "manual",
  });

function act(name: string, input: unknown, options: Options = {}) {
  const headers = headersFor(options);
  headers.set("Content-Type", "application/json");
  return fetch(`${cellar.origin}/_actions/${name}`, {
    method: "POST",
    headers,
    body: JSON.stringify(input),
    redirect: "manual",
  });
}

const sessionIn = (response: Response) =>
  response.headers.get("Set-Cookie")?.match(/__Host-cellar=([^;]+)/)?.[1];

async function countOf(wine: number) {
  const { rows } = await cellar.query(
    "SELECT sum(change)::int AS count FROM bottle_changes WHERE wine_id = $1",
    [wine],
  );
  return (rows[0] as { count: number }).count;
}

async function requestLink(email = "owner@example.com") {
  const response = await submit("/en/login", { email });
  await cellar.settle();
  const token = cellar.mails.at(-1)?.match(/token=([\w-]{32})/)?.[1];
  return { response, page: await response.text(), token };
}

describe("without a session", () => {
  test("every page leads to the login", async () => {
    for (const path of ["/en", "/en/map", "/en/anything", "/dev/photos"]) {
      const response = await open(path);
      assert.equal(response.status, 302, path);
      assert.equal(response.headers.get("Location"), "/en/login", path);
    }
  });

  test("no action works, also not through a public page", async () => {
    for (const name of ["readState", "emptyBottle", "readShare"]) {
      assert.equal((await act(name, { wine: 1 })).status, 401, name);
    }
    await submit("/en/login?_action=emptyBottle", { wine: "1" });
    assert.equal(await countOf(1), 1);
  });

  test("the public pages tell nothing about the collection", async () => {
    const share = await cellar.addShare();
    const paths = [
      "/en/login",
      "/nl/login?ended",
      "/en/login/open",
      `/nl/share/${share}`,
      "/en/share/old",
    ];
    for (const path of paths) {
      const response = await open(path);
      const page = await response.text();
      assert.equal(response.status, 200, path);
      assert.equal(response.headers.get("Cache-Control"), "private, no-store");
      for (const { name, producer, region } of WINES) {
        for (const secret of [name, producer, region]) {
          assert.ok(!page.includes(secret), `${secret} on ${path}`);
        }
      }
    }
  });

  test("a label is served to the CDN, and an unknown one is not", async () => {
    const response = await open(`/labels/${LABELS[0].name}`);
    assert.equal(response.status, 200);
    assert.match(
      response.headers.get("Netlify-CDN-Cache-Control")!,
      /public, durable/,
    );
    const body = Buffer.from(await response.arrayBuffer());
    assert.deepEqual(body, LABELS[0].data);
    assert.equal((await open("/labels/1f.webp")).status, 404);
    assert.notEqual((await open("/labels/map.json")).status, 200);
  });
});

describe("the language", () => {
  const goesTo = async (path: string, accept: string) =>
    (await open(path, { accept })).headers.get("Location");

  test("follows the browser, and is English otherwise", async () => {
    for (const [accept, expected] of [
      ["nl", "/nl"],
      ["nl-BE,nl;q=0.9,en;q=0.8", "/nl"],
      ["en-GB,nl;q=0.5", "/en"],
      ["en;q=0.4, nl;q=0.7", "/nl"],
      ["de,nl;q=0.5", "/nl"],
      ["nl;q=0, de", "/en"],
      ["de", "/en"],
      ["*", "/en"],
      ["", "/en"],
    ]) {
      assert.equal(await goesTo("/", accept), expected, accept);
    }
  });

  test("keeps the rest of the address", async () => {
    assert.equal(await goesTo("/login?ended", "nl"), "/nl/login?ended");
    const share = await cellar.addShare();
    for (const path of [`/share/${share}`, `/S/${share}`]) {
      assert.equal(await goesTo(path, "nl"), `/nl/share/${share}`);
    }
    assert.match((await goesTo("//example.com", "nl"))!, /^\/nl/);
  });

  test("is Dutch in the pages, the mail and the map", async () => {
    const login = await open("/nl/login");
    assert.match(await login.text(), /<html lang="nl"/);
    await submit("/nl/login", { email: "owner@example.com" });
    await cellar.settle();
    assert.match(cellar.mails[0], /\/nl\/login\/open\?token=/);

    const session = await cellar.addOwner();
    const home = await (await open("/nl", { session })).text();
    for (const text of ["Deze maand", "Snel drinken", "Oesters"]) {
      assert.ok(home.includes(text), text);
    }
    const map = await (await open("/nl/map", { session })).text();
    assert.ok(map.includes("Boven-Testen"));
  });
});

describe("the login", () => {
  test("mails a link that works once", async () => {
    const { token } = await requestLink(" Owner@Example.com ");
    assert.equal(cellar.mails.length, 1);
    assert.match(cellar.mails[0], /Content-Type: text\/plain/);
    // A mail scanner opens the link, but does not press the button.
    await open(`/en/login/open?token=${token}`);
    await open(`/en/login/open?token=${token}`);

    const first = await submit("/en/login/open", { token: token! });
    assert.equal(first.status, 303);
    assert.match(
      first.headers.get("Set-Cookie")!,
      /HttpOnly;.*Secure; SameSite=Lax/,
    );
    const home = await open("/en", { session: sessionIn(first) });
    assert.equal(home.status, 200);

    const second = await submit("/en/login/open", { token: token! });
    assert.equal(second.status, 200);
    assert.equal(sessionIn(second), undefined);
  });

  test("gives the same answer for another address, without a mail", async () => {
    const right = await requestLink();
    const wrong = await requestLink("someone@example.com");
    assert.equal(cellar.mails.length, 1);
    assert.equal(wrong.page, right.page);
    assert.equal(wrong.response.status, right.response.status);
  });

  test("sends at most three mails in 15 minutes", async () => {
    for (let index = 0; index < 5; index += 1) {
      await requestLink();
    }
    assert.equal(cellar.mails.length, 3);
  });

  test(
    "sends at most three mails for ten requests at once",
    { skip: needsPostgres },
    async () => {
      await Promise.all(Array.from({ length: 10 }, () => requestLink()));
      await cellar.settle();
      assert.equal(cellar.mails.length, 3);
    },
  );

  test("refuses an expired link, and a session as a link", async () => {
    const { token } = await requestLink();
    await cellar.query("UPDATE owner_tokens SET expires_at = now()");
    const expired = await submit("/en/login/open", { token: token! });
    assert.equal(sessionIn(expired), undefined);

    const session = await cellar.addOwner();
    const swapped = await submit("/en/login/open", { token: session });
    assert.equal(sessionIn(swapped), undefined);
  });

  test("a login link is not a session", async () => {
    const { token } = await requestLink();
    assert.equal((await open("/en", { session: token })).status, 302);
  });

  test("ends with the log out button", async () => {
    const session = await cellar.addOwner();
    const response = await submit("/en/logout", {}, { session });
    assert.ok([302, 303].includes(response.status));
    assert.equal((await open("/en", { session })).status, 302);
  });
});

describe("the share link", () => {
  test("lets a guest in with a name", async () => {
    const share = await cellar.addShare();
    const name = "A very long name that goes on and on and on and on";
    const joined = await submit(`/en/share/${share}`, { name });
    assert.equal(joined.status, 303);
    const home = await open("/en", { session: sessionIn(joined) });
    assert.equal(home.status, 200);
    const { rows } = await cellar.query("SELECT name FROM guests");
    assert.deepEqual(rows, [{ name: name.slice(0, 40) }]);
  });

  test("asks again without a name", async () => {
    const share = await cellar.addShare();
    const response = await submit(`/en/share/${share}`, { name: "  " });
    assert.equal(sessionIn(response), undefined);
    assert.match(await response.text(), /Your name/);
  });

  test("stops all its guests when the owner ends it", async () => {
    const owner = await cellar.addOwner();
    const share = await cellar.addShare();
    const guests = [await cellar.addGuest("Ann"), await cellar.addGuest("Bo")];
    assert.equal(
      (await act("readState", {}, { session: guests[0] })).status,
      200,
    );
    await act("endShare", {}, { session: owner });
    for (const session of guests) {
      assert.equal((await act("readState", {}, { session })).status, 401);
      const home = await open("/en", { session });
      assert.equal(home.headers.get("Location"), "/en/login?ended");
    }
    const late = await submit(`/en/share/${share}`, { name: "Cy" });
    assert.equal(sessionIn(late), undefined);
  });

  test("stops all its guests after its time", async () => {
    const share = await cellar.addShare();
    const session = await cellar.addGuest("Ann");
    await cellar.query("UPDATE shares SET expires_at = now()");
    assert.equal((await act("readState", {}, { session })).status, 401);
    assert.match(await (await open(`/en/share/${share}`)).text(), /has ended/);
  });

  test("lasts 24 hours, and a new one ends the old one", async () => {
    const owner = await cellar.addOwner();
    const old = await cellar.addShare();
    assert.equal((await act("startShare", {}, { session: owner })).status, 200);
    assert.match(await (await open(`/en/share/${old}`)).text(), /has ended/);
    const { rows } = await cellar.query(
      `SELECT round(extract(epoch FROM expires_at - now()) / 60)::int AS minutes
       FROM shares WHERE expires_at > now()`,
    );
    assert.deepEqual(rows, [{ minutes: 24 * 60 }]);
  });

  test("lets in 250 guests", async () => {
    const share = await cellar.addShare();
    await cellar.query(
      `INSERT INTO guests (share_id, name, token_hash)
       SELECT 1, 'Guest', number::text FROM generate_series(1, 249) AS number`,
    );
    const last = await submit(`/en/share/${share}`, { name: "Last" });
    assert.ok(sessionIn(last));
    const late = await submit(`/en/share/${share}`, { name: "Late" });
    assert.equal(sessionIn(late), undefined);
  });

  test("leaves the owner the owner", async () => {
    const session = await cellar.addOwner();
    const share = await cellar.addShare();
    for (const response of [
      await open(`/en/share/${share}`, { session }),
      await submit(`/en/share/${share}`, { name: "Me" }, { session }),
    ]) {
      assert.equal(response.headers.get("Location"), "/en");
      assert.equal(sessionIn(response), undefined);
    }
  });
});

describe("the changes", () => {
  let owner: string;
  let ann: string;
  let bo: string;

  beforeEach(async () => {
    owner = await cellar.addOwner();
    await cellar.addShare();
    ann = await cellar.addGuest("Ann");
    bo = await cellar.addGuest("Bo");
  });

  test("the owner may do everything, a guest not everything", async () => {
    const rating = { wine: 2, stars: 4, comment: "" };
    const steps: [name: string, input: unknown, guest: number][] = [
      ["readState", {}, 200],
      ["emptyBottle", { wine: 2 }, 200],
      ["undoEmpty", { wine: 2 }, 200],
      ["saveRating", rating, 200],
      ["addBottle", { wine: 2 }, 403],
      ["removeBottle", { wine: 2 }, 403],
      ["readShare", {}, 403],
      ["startShare", {}, 403],
      ["endShare", {}, 403],
    ];
    for (const [name, input, expected] of steps) {
      const guest = await act(name, input, { session: ann });
      assert.equal(guest.status, expected, `${name} as a guest`);
    }
    for (const [name, input] of steps) {
      const response = await act(name, input, { session: owner });
      assert.ok(response.ok, `${name} as the owner`);
    }
  });

  test("need the right origin", async () => {
    for (const origin of ["https://other.derk-jan.com", "null", null]) {
      const options = { session: owner, origin };
      const responses = [
        await act("emptyBottle", { wine: 1 }, options),
        await submit("/en/logout", {}, options),
        await submit("/en/login", { email: "owner@example.com" }, options),
      ];
      for (const { status } of responses) {
        assert.equal(status, 403, String(origin));
      }
    }
    assert.equal(await countOf(1), 1);
    assert.equal((await open("/en", { session: owner })).status, 200);
  });

  test("a wine never has less than no bottles", async () => {
    const empty = () => act("emptyBottle", { wine: 1 }, { session: ann });
    assert.equal((await empty()).status, 200);
    assert.equal((await empty()).status, 409);
    assert.equal(await countOf(1), 0);
    const unknown = await act("emptyBottle", { wine: 99 }, { session: ann });
    assert.equal(unknown.status, 409);
  });

  test("a bottle that is taken away was never emptied", async () => {
    const takeAway = () => act("removeBottle", { wine: 1 }, { session: owner });
    await act("addBottle", { wine: 1 }, { session: owner });
    assert.equal((await takeAway()).status, 200);
    assert.equal(await countOf(1), 1);
    await act("emptyBottle", { wine: 1 }, { session: ann });
    assert.equal((await takeAway()).status, 409);
    assert.equal(await countOf(1), 0);
    const { rows } = await cellar.query(
      "SELECT guest_id FROM bottle_changes WHERE wine_id = 1 AND change = -1",
    );
    assert.equal(rows.length, 1);
  });

  test("the only bottle can be taken away and added again", async () => {
    const change = async (name: string) =>
      (await act(name, { wine: 1 }, { session: owner })).status;
    assert.equal(await change("removeBottle"), 200);
    assert.equal(await change("removeBottle"), 409);
    assert.equal(await change("addBottle"), 200);
    assert.equal(await countOf(1), 1);
  });

  test("only the visitor who emptied a bottle can undo it", async () => {
    await act("emptyBottle", { wine: 1 }, { session: ann });
    const undo = (session: string) =>
      act("undoEmpty", { wine: 1 }, { session });
    assert.equal((await undo(bo)).status, 409);
    assert.equal((await undo(owner)).status, 409);
    assert.equal((await undo(ann)).status, 200);
    assert.equal((await undo(ann)).status, 409);
    assert.equal(await countOf(1), 1);
  });

  test(
    "one of ten guests gets the last bottle",
    { skip: needsPostgres },
    async () => {
      const guests = await Promise.all(
        Array.from({ length: 10 }, (_, index) => cellar.addGuest(`G${index}`)),
      );
      const responses = await Promise.all(
        guests.map((session) => act("emptyBottle", { wine: 1 }, { session })),
      );
      const statuses = responses.map(({ status }) => status).sort();
      assert.deepEqual(statuses, [200, ...Array<number>(9).fill(409)]);
      assert.equal(await countOf(1), 0);
    },
  );

  test("a rating belongs to one visitor", async () => {
    const twin = await cellar.addGuest("Ann");
    const rate = (session: string, stars: number) =>
      act("saveRating", { wine: 1, stars, comment: "" }, { session });
    await rate(ann, 2);
    await rate(ann, 3);
    await rate(twin, 5);
    await rate(owner, 1);
    await rate(owner, 4);
    const { rows } = await cellar.query(
      "SELECT id, stars FROM ratings ORDER BY stars",
    );
    const ratings = rows as { id: number; stars: number }[];
    assert.deepEqual(
      ratings.map(({ stars }) => stars),
      [3, 4, 5],
    );

    const [annRating, ownerRating] = ratings;
    const remove = (session: string, { id }: { id: number }) =>
      act("removeRating", { rating: id }, { session });
    assert.equal((await remove(bo, annRating)).status, 409);
    assert.equal((await remove(ann, ownerRating)).status, 409);
    assert.equal((await remove(ann, annRating)).status, 200);
    assert.equal((await remove(owner, ratings[2])).status, 200);
  });

  test("a rating has stars, a comment, or both", async () => {
    const rate = async (stars: unknown, comment: unknown) => {
      const input = { wine: 1, stars, comment };
      return (await act("saveRating", input, { session: ann })).status;
    };
    assert.equal(await rate(5, ""), 200);
    assert.equal(await rate(null, "Nice"), 200);
    assert.equal(await rate(1, "x".repeat(1000)), 200);
    for (const [stars, comment] of [
      [null, "  "],
      [0, ""],
      [6, ""],
      [2.5, ""],
      [1, "x".repeat(1001)],
      ["5", "x"],
    ]) {
      assert.equal(await rate(stars, comment), 400, `${stars}, ${comment}`);
    }
  });
});

test("tokens are only stored as a hash", async () => {
  const { token } = await requestLink();
  const session = sessionIn(await submit("/en/login/open", { token: token! }))!;
  const { rows } = await cellar.query("SELECT hash FROM owner_tokens");
  assert.deepEqual(rows, [{ hash: hash(session) }]);
});

test("the pages have the security headers", async () => {
  const session = await cellar.addOwner();
  const { headers } = await open("/en", { session });
  assert.match(headers.get("Content-Security-Policy")!, /default-src 'self'/);
  assert.match(
    headers.get("Content-Security-Policy")!,
    /frame-ancestors 'none'/,
  );
  assert.equal(headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(headers.get("Cache-Control"), "private, no-store");
});
