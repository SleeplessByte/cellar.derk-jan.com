import { createHash, randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join } from "node:path";
import { NetlifyDB } from "@netlify/database-dev";
import pg from "pg";
import { startMailbox } from "./mailbox.ts";
import { DUTCH, LABELS, MAP, STOCK, WINES } from "./wines.ts";

type Handler = (request: Request, context: object) => Promise<Response>;

const MIGRATION = "netlify/database/migrations/0001_cellar.sql";
const TYPES: Record<string, string> = {
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
  ".txt": "text/plain",
  ".woff2": "font/woff2",
};

export const hash = (text: string) =>
  createHash("sha256").update(text).digest("hex");

/**
 * Start a database: a real Postgres when TEST_DATABASE_URL names one.
 *
 * Every test file gets its own schema there, because the files run at the same
 * time.
 *
 * @returns its address and a function to stop it
 */
async function startDatabase() {
  const server = process.env.TEST_DATABASE_URL;
  if (!server) {
    const database = new NetlifyDB({ logger: () => {} });
    const url = await database.start();
    return { url, stop: () => database.stop() };
  }
  const name = `test_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Client({ connectionString: server });
  await admin.connect();
  await admin.query(`CREATE DATABASE ${name}`);
  const url = new URL(server);
  url.pathname = name;
  return {
    url: url.href,
    async stop() {
      await admin.query(`DROP DATABASE ${name} WITH (FORCE)`);
      await admin.end();
    },
  };
}

async function readBody(message: IncomingMessage) {
  const parts: Buffer[] = [];
  for await (const part of message) {
    parts.push(part as Buffer);
  }
  return Buffer.concat(parts);
}

/**
 * Serve the production build the way Netlify does: files first, then the function.
 *
 * @returns the address, the mails, the database and functions to use them
 */
export async function startCellar() {
  const database = await startDatabase();
  const mailbox = await startMailbox();
  Object.assign(process.env, {
    NETLIFY_DB_URL: database.url,
    NETLIFY_DB_DRIVER: "server",
    SMTP_URL: mailbox.url,
  });
  const client = new pg.Client({ connectionString: database.url });
  client.on("error", () => {});
  await client.connect();
  await client.query(readFileSync(MIGRATION, "utf8"));

  const entry = "../../.netlify/v1/functions/ssr/ssr.mjs";
  const { default: handle } = (await import(entry)) as { default: Handler };
  const pending = new Set<Promise<unknown>>();
  const context = {
    ip: "127.0.0.1",
    waitUntil: (work: Promise<unknown>) => pending.add(work),
  };

  const server = createServer((message, answer) => {
    void (async () => {
      const url = new URL(message.url!, `http://${message.headers.host}`);
      const file = join("dist", url.pathname);
      if (extname(file) in TYPES && existsSync(file)) {
        answer.setHeader("Content-Type", TYPES[extname(file)]);
        answer.end(readFileSync(file));
        return;
      }
      const hasBody = message.method !== "GET" && message.method !== "HEAD";
      const response = await handle(
        new Request(url, {
          method: message.method,
          headers: message.headers as Record<string, string>,
          body: hasBody ? new Uint8Array(await readBody(message)) : undefined,
        }),
        context,
      );
      answer.statusCode = response.status;
      for (const [name, value] of response.headers) {
        answer.appendHeader(name, value);
      }
      answer.end(Buffer.from(await response.arrayBuffer()));
    })();
  });
  await new Promise<void>((resolve) => {
    server.listen(0, "localhost", resolve);
  });
  const { port } = server.address() as AddressInfo;
  const origin = `http://localhost:${port}`;

  async function reset() {
    await client.query(
      "TRUNCATE wines, files, owner_tokens, shares, guests, bottle_changes, ratings RESTART IDENTITY",
    );
    for (const [position, wine] of WINES.entries()) {
      await client.query("INSERT INTO wines VALUES ($1, $2, $3)", [
        wine.id,
        position,
        JSON.stringify(wine),
      ]);
      await client.query(
        "INSERT INTO bottle_changes (wine_id, change) SELECT $1, 1 FROM generate_series(1, $2)",
        [wine.id, STOCK[wine.id]],
      );
    }
    for (const { name, data } of LABELS) {
      await client.query("INSERT INTO files VALUES ($1, $2)", [name, data]);
    }
    for (const [name, data] of Object.entries({
      "map.json": MAP,
      "nl.json": DUTCH,
    })) {
      await client.query("INSERT INTO files VALUES ($1, $2)", [
        name,
        Buffer.from(JSON.stringify(data)),
      ]);
    }
    mailbox.mails.length = 0;
  }
  await reset();

  /** Add a session of the owner, without the login. */
  async function addOwner(token: string = randomUUID()) {
    await client.query(
      "INSERT INTO owner_tokens (hash, purpose, expires_at) VALUES ($1, 'session', now() + interval '1 day')",
      [hash(token)],
    );
    return token;
  }

  async function addShare(token: string = randomUUID()) {
    await client.query(
      "INSERT INTO shares (token, expires_at) VALUES ($1, now() + interval '1 day')",
      [token],
    );
    return token;
  }

  /** Add a guest to the newest share, without the form. */
  async function addGuest(name: string, token: string = randomUUID()) {
    await client.query(
      "INSERT INTO guests (share_id, name, token_hash) SELECT max(id), $1, $2 FROM shares",
      [name, hash(token)],
    );
    return token;
  }

  return {
    origin,
    mails: mailbox.mails,
    query: (sql: string, values?: unknown[]) => client.query(sql, values),
    reset,
    addOwner,
    addShare,
    addGuest,
    /** Wait for the work that the function does after its answer. */
    async settle() {
      await Promise.all(pending);
      pending.clear();
    },
    async stop() {
      server.closeAllConnections();
      server.close();
      mailbox.stop();
      await client.end();
      await database.stop();
    },
  };
}

export type Cellar = Awaited<ReturnType<typeof startCellar>>;
