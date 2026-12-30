# Wine cellar

A wine cellar to look through, with 3D bottles and a map. The owner logs in with a link by email, and can give a group of guests access for 24 hours with a link or a QR code. Guests can mark a bottle as empty, rate and comment. The site is in English (`/en`) and Dutch (`/nl`).

The collection itself is not in this repository. It lives in a private folder and in the database. Without that folder, you can only run the checks and the tests, which use invented wines.

[knowledge/](knowledge/README.md) explains why the cellar works the way it does, and what to know about local development and Netlify.

## Start

You need Node 24, [pnpm](https://pnpm.io) and [uv](https://docs.astral.sh/uv/).

1. Copy `.env.example` to `.env` and fill it in.
2. `pnpm install`
3. `pnpm data:push` fills the local database.
4. `pnpm dev` serves http://localhost:4322. Ask for a login link there. Without `SMTP_URL` in `.env`, the link appears in the terminal instead of in your mail.

## Commands

| Command                       | What it does                                                                |
| ----------------------------- | --------------------------------------------------------------------------- |
| `pnpm dev`                    | Starts the site, with the photo page at http://localhost:4322/dev/photos    |
| `pnpm data:labels 12f 12b`    | Cuts these labels out of their photos; without names, it does all of them   |
| `pnpm data:push`              | Builds the data and sends it to the local database                          |
| `pnpm data:push --production` | Sends it to the live site                                                   |
| `pnpm test`                   | Builds the site and tests that build, with invented wines                   |
| `pnpm check`, `pnpm lint`     | Checks the types and the code; `pnpm lint:python` checks the Python scripts |
| `pnpm format <files>`         | Formats files                                                               |

## Add a wine

All files are in the private folder.

1. Add a row to the `Wines` tab of `wines.xlsx` with the next free `ID`, and its sources to `sources.md`. An `ID` never changes, and a finished wine stays in the spreadsheet.
2. Add its look and region to `bottles.json`, and a new region to `regions.json`.
3. Add its photos at http://localhost:4322/dev/photos. The new wine is not in the list yet, so rename the photos in `photos/inbox/` to `photos/<ID>f.jpg` (front) and `photos/<ID>b.jpg` (back). The back may come later.
4. Describe where the labels are in `labels.json`, and run `pnpm data:labels <ID>f <ID>b`. The top of [`build_labels.py`](tools/build_labels.py) explains the fields.
5. Run `pnpm data:push`. It lists the texts that have no Dutch translation yet: add them to `nl.json`, with the English text on the left and the Dutch one on the right.
6. Run `pnpm data:push` again, look at the result, and run `pnpm data:push --production`. It uses the connection string of the live database from `DATABASE_URL` in `.env`, or asks for it. Only a team owner can copy that string in Netlify, under Data & Storage > Database.

A new wine starts with the number in the `Bottles` column. After that, the column has no effect: change the number with − and + in its window on the site. Pushing never changes the number of bottles or the ratings.

Use − only to correct the number. For a bottle that you drank, use “This bottle is empty”, so that the wine goes to the archive after its last bottle. A wine whose bottles were all taken away with − is not shown any more, but the owner still finds it with the search in the cellar.
