# Local development

## The dev server

- `pnpm dev` serves http://localhost:4322. Do not stop or replace a running one without asking.
- The local database is in `.netlify/db`. Only one process can open it, so `pnpm data:push` uses the connection of the dev server when that runs. To start again, stop the dev server, delete that folder, and run `pnpm data:push`.
- The local database shares one session between all connections. It cannot run two transactions at the same moment.
- A [patch](../patches/@netlify__vite-plugin@3.2.0.patch) keeps the local database reachable when the dev server restarts itself. When `MissingDatabaseConnectionError` still appears, for example after a change in `node_modules`, restart the dev server by hand.
- `504 (Outdated Optimize Dep)`: Vite found a new dependency on the first visit. Add it to `optimizeDeps.include` in [`astro.config.mjs`](../astro.config.mjs).

## Building

- `pnpm build` also runs the type checker, and stops when `SMTP_URL` or `MAIL_FROM` is missing.
- On Windows, only administrators may create symbolic links, and the Netlify adapter needs them. A [patch](../patches/@astrojs__internal-helpers@0.14.1.patch) makes a junction or a copy instead.
- Both patches belong to an exact version. When pnpm reports that a patch no longer applies, check whether the new version still needs it.
- The build and the dev server share `.netlify/v1`, and the dev server empties it when it starts or restarts. `pnpm check` does the same, so do not run it during the tests. When the tests cannot find `ssr.mjs` or a file in `chunks`, that is why: run `pnpm test` again.

## Tests

- The tests use the production build, because the content security policy and the caching only exist there.
- `docker compose up -d --wait` starts a real Postgres. With `TEST_DATABASE_URL=postgres://postgres@localhost:55432/postgres`, the tests use it, and the tests with several requests at the same moment run too. Do this after a change to a query that changes something.
- Tests with a stopped clock (`hasClock`) also stop animations.
