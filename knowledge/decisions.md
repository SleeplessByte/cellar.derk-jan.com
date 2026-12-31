# Decisions

## The collection

- The repository is public, and a list of what is in the cellar would invite burglars. Regions, map sheets, photos and the names in tests count as part of the collection too.
- The spreadsheet is the source for everything about a wine. The number of bottles, the ratings and the comments exist only in the database.
- The number of bottles is the sum of a list of changes (+1 and −1), not a stored number. That way, people who click at the same moment do not overwrite each other, and the page can show who emptied a bottle.
- The `Bottles` column of the spreadsheet counts only when a wine is new in a database. The local and the production database each start from it, and then keep their own count.
- When the owner takes a bottle away with the minus button, an addition is deleted instead of a −1 added. It corrects a mistake, so nobody emptied that bottle.
- The archive is for wines that people drank, so a wine whose bottles were all taken away is not in it. Only the owner can find that wine, with the search in the cellar, to add a bottle again.
- The dates come from the spreadsheet, and the days left are counted in Dutch time, because the server runs in UTC.

## Access

- One share link serves a whole group, and a new link ends the old one. A guest has access only while the link of that guest is active.
- The share link is short and its token has only capitals and digits, because a QR code stores those in fewer squares and is then easier to scan. That is also why the address has a capital `S`, and why the QR code has the whole link in capitals. `/S/<token>` leads to the share page, `/share/<token>`.
- The share token is stored as it is, because the owner can show the QR code again. All other tokens are stored as a hash.
- Label images have no login check. Their address is a hash that nobody can guess, and the CDN serves them, so that guests do not each cost a database query per label. Someone who saved an address can still open that image after the access ends.
- `SameSite` cookies also come along from other derk-jan.com subdomains, so the middleware compares the `Origin` header of every change.
- `Referrer-Policy: no-referrer` would break the forms, because browsers then send `Origin: null`.
- At most three login mails go out per 15 minutes, so that nobody can flood the mailbox of the owner.
- The login page answers before the mail is sent. Otherwise the waiting time would show which address is right.
- The login link opens a page with a button, because mail scanners open links and would use it up.

## Languages

- The texts of the site are in `src/i18n/`. The texts about the wines are in `nl.json` in the private folder and in the database, because a translation tells what is in the cellar too.
- `nl.json` is a dictionary from English to Dutch, not a second spreadsheet, because many wines share the same text. A text that is not in it stays in English.
- The code compares the English values of the spreadsheet, such as the group and the condition. Only the shown texts are translated.
- The share link has no language in it, so every guest gets the language of their own browser.

## The page

- A finished bottle stays on its shelf for 24 hours, in grey and at the end, so that a group sees what it opened. Its place is counted on the server too; otherwise it would jump when the page has loaded.
- While the wine window is open, the shelves do not change, because nobody would see the bottles slide.
- The outline before a bottle has loaded comes from the same profile as the 3D model. The numbers in its `viewBox` follow the 3D camera, so change them together.
- Three.js stays at 0.128.0. Later versions calculate light and colours in another way, so every bottle would look different.
- The page asks for changes every 10 seconds. Server events would keep a server busy for every open page, and a delay of 10 seconds is fine here.
- It pauses when it is hidden, and after 10 minutes without a touch, because each request keeps the database awake.
- All requests of a page wait for each other. Otherwise an old answer could replace a newer one.
