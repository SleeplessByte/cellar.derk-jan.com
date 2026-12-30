// Sends the collection to the local database, or with --production to Netlify.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { parseArgs } from "node:util";
import { applyMigrations, NetlifyDB } from "@netlify/database-dev";
import pg from "pg";
import type { WineRecord } from "../src/components/Cellar/types.ts";
import { privatePath, readPrivateJson } from "./private-folder.ts";

const DATABASE = ".netlify/db";
const DEV_SERVER_STATE = ".netlify/state.json";
const TEXTS = ["map.json", "nl.json"];
const MIGRATIONS = "netlify/database/migrations";

async function connect(connectionString: string) {
  const client = new pg.Client({ connectionString });
  await client.connect();
  return client;
}

/**
 * Ask for the connection string of the production database.
 *
 * The text stays invisible, because it has a password in it.
 *
 * @returns what was pasted
 */
async function askConnectionString() {
  console.log(
    "In Netlify, open Data & Storage > Database and copy the read-write connection string of the production branch.\nPaste it here and press Enter. It stays invisible, and is not saved. To skip this question, set DATABASE_URL in .env:",
  );
  const output = new Writable({ write: (_chunk, _encoding, done) => done() });
  const prompt = createInterface({
    input: process.stdin,
    output,
    terminal: true,
  });
  const answer = await prompt.question("");
  prompt.close();
  return answer.trim();
}

/**
 * Get the address of the production database.
 *
 * It comes from the owner, because the Netlify CLI only gives a read-only one.
 *
 * @returns the connection string
 */
async function productionAddress() {
  const address = new URL(
    process.env.DATABASE_URL || (await askConnectionString()),
  );
  // Netlify writes "require", which pg 9 will check less strictly.
  address.searchParams.set("sslmode", "verify-full");
  return address.href;
}

/**
 * Connect to the database of the dev server.
 *
 * Only one process can open its files, so a running dev server has to share
 * its connection.
 *
 * @returns the client, or nothing when the dev server does not run
 */
async function connectToDevServer() {
  try {
    const state = JSON.parse(readFileSync(DEV_SERVER_STATE, "utf8")) as {
      dbConnectionString: string;
    };
    return await connect(state.dbConnectionString);
  } catch {
    return undefined;
  }
}

async function migrate(client: pg.Client) {
  const executor = {
    exec: (sql: string) => client.query(sql),
    query: async <T>(sql: string, params?: unknown[]) => {
      const { rows } = await client.query(sql, params);
      return { rows: rows as T[] };
    },
  };
  await applyMigrations(
    {
      ...executor,
      transaction: (run) => inTransaction(client, () => run(executor)),
    },
    MIGRATIONS,
  );
}

async function inTransaction<T>(client: pg.Client, run: () => Promise<T>) {
  await client.query("BEGIN");
  try {
    const result = await run();
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

/** A wine as it is in `data.json`, with the number of bottles it starts with. */
type NewWine = WineRecord & { bottles: number };

/**
 * Read the collection from the private folder.
 *
 * A label gets the hash of its image as its name, so that nobody can guess its
 * address and a new image gets a new address.
 *
 * @returns the wines, and the files by name
 */
function readCollection() {
  const wines = readPrivateJson("data.json") as NewWine[];
  const files = new Map(
    TEXTS.map((name) => [name, readFileSync(privatePath(name))]),
  );
  for (const { labels } of wines) {
    for (const label of Object.values(labels) as { image: string }[]) {
      const body = readFileSync(privatePath("labels", label.image));
      label.image = `${createHash("sha256").update(body).digest("hex")}.webp`;
      files.set(label.image, body);
    }
  }
  return { wines, files };
}

async function push(
  client: pg.Client,
  { wines, files }: ReturnType<typeof readCollection>,
) {
  const { rows: known } = await client.query<{ id: number; name: string }>(
    "SELECT id, record->>'name' AS name FROM wines",
  );
  const missing = known.filter(
    ({ id }) => !wines.some((wine) => wine.id === id),
  );
  if (missing.length) {
    const names = missing.map(({ id, name }) => `${id}, ${name}`).join("\n");
    throw new Error(
      `In the database, but not in the spreadsheet:\n${names}\nNothing was changed. A finished wine stays in the spreadsheet.`,
    );
  }

  for (const [position, { bottles, ...wine }] of wines.entries()) {
    await client.query(
      `INSERT INTO wines (id, position, record) VALUES ($1, $2, $3)
       ON CONFLICT (id) DO UPDATE
       SET position = excluded.position, record = excluded.record`,
      [wine.id, position, JSON.stringify(wine)],
    );
    if (!known.some(({ id }) => id === wine.id)) {
      await client.query(
        "INSERT INTO bottle_changes (wine_id, change) SELECT $1, 1 FROM generate_series(1, $2)",
        [wine.id, bottles],
      );
    }
  }

  const names = [...files.keys()];
  await client.query(
    "DELETE FROM files WHERE name <> ALL ($1::text[]) OR name = ANY ($2::text[])",
    [names, TEXTS],
  );
  const { rows: stored } = await client.query<{ name: string }>(
    "SELECT name FROM files",
  );
  for (const [name, body] of files) {
    if (!stored.some((file) => file.name === name)) {
      await client.query("INSERT INTO files (name, body) VALUES ($1, $2)", [
        name,
        body,
      ]);
    }
  }
  console.log(
    `${wines.length} wines (${wines.length - known.length} new), ${files.size - TEXTS.length} labels (${files.size - stored.length - TEXTS.length} new)`,
  );
}

const { values } = parseArgs({
  options: { production: { type: "boolean", default: false } },
});
const collection = readCollection();
let local: NetlifyDB | undefined;
let client: pg.Client | undefined;
try {
  if (values.production) {
    client = await connect(await productionAddress());
  } else {
    client = await connectToDevServer();
    if (!client) {
      local = new NetlifyDB({ directory: DATABASE });
      client = await connect(await local.start());
    }
    await migrate(client);
  }
  const target = client;
  await inTransaction(target, () => push(target, collection));
  console.log(
    `Sent to the ${values.production ? "production" : "local"} database.`,
  );
} catch (error) {
  // Not the whole error: for a wrong address, it holds the password. A failed
  // connection can have only a code.
  const { message, code } = error as NodeJS.ErrnoException;
  console.error(message || code);
  process.exitCode = 1;
} finally {
  await client?.end();
  await local?.stop();
}
