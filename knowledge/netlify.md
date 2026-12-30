# Netlify

## Settings that matter

- **Deploy previews and branch deploys are off.** Each preview gets a copy of the production database, so a pull request from a stranger could run its own code on it.
- The site needs the variables `OWNER_EMAIL`, `SMTP_URL` and `MAIL_FROM`, for builds and functions. [`.env.example`](../.env.example) explains them.
- `.node-version` sets the Node version of the build, and must match `engines` in `package.json`.
- The database takes its region from the functions region in the settings of the Netlify project when it is created, and cannot move later. The function gets its own region from [`astro.config.mjs`](../astro.config.mjs); keep both in Frankfurt.
- The database sleeps after 5 minutes without queries. "Always on" uses about 7,200 credits a month.

## The database

- Netlify applies the files in `netlify/database/migrations/` at every deploy. Never change a file that is applied; add a new one.
- When the database goes to sleep, it closes its connections. The pool reports that as an `error` event, and without a listener the process stops.
- The Netlify CLI and API only give a read-only user for the production database, so writing with it fails with `permission denied`. Only a team owner can copy the read-write connection string, from Data & Storage > Database in the dashboard. `pnpm data:push --production` reads it from `DATABASE_URL` in `.env`, or asks for it. Only that command uses `DATABASE_URL`: the site reads `NETLIFY_DB_URL`, so `pnpm dev` never reaches the live database. Do not choose to rotate the credentials there: that makes a new password.
- Netlify makes a backup every day and keeps it for 14 days. The number of bottles and the ratings exist nowhere else.

## Caching

- A new deploy empties the CDN cache, so the first visitor after it loads the labels from the database.
