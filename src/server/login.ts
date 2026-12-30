import { MAIL_FROM, OWNER_EMAIL, SMTP_URL } from "astro:env/server";
import { createTransport } from "nodemailer";
import { type Lang, TEXTS } from "../i18n";
import { sql, transaction } from "./database";
import { createToken, hashToken } from "./tokens";

const LINK_MINUTES = 15;
const MAILS_PER_PERIOD = 3;
const SESSION_DAYS = 30;

/**
 * Save a login token, unless there are too many already.
 *
 * Locks the table first. Otherwise a burst of requests would all count the same
 * tokens, and each of them would send a mail.
 *
 * @param token the token
 * @returns whether it was saved
 */
function saveLoginToken(token: string) {
  return transaction(async (client) => {
    await client.query("LOCK TABLE owner_tokens IN SHARE ROW EXCLUSIVE MODE");
    await client.query("DELETE FROM owner_tokens WHERE expires_at < now()");
    const { rowCount } = await client.query(
      `INSERT INTO owner_tokens (hash, purpose, expires_at)
       SELECT $1, 'login', now() + make_interval(mins => $2)
       WHERE (
         SELECT count(*) FROM owner_tokens WHERE purpose = 'login'
       ) < $3`,
      [hashToken(token), LINK_MINUTES, MAILS_PER_PERIOD],
    );
    return rowCount === 1;
  });
}

/**
 * Mail a login link, but only to the owner.
 *
 * @param email the address that someone typed
 * @param origin the address of the site
 * @param lang the language of the login page
 */
export async function sendLoginLink(email: string, origin: string, lang: Lang) {
  if (email.trim().toLowerCase() !== OWNER_EMAIL.toLowerCase()) {
    return;
  }
  const token = createToken();
  if (!(await saveLoginToken(token))) {
    return;
  }
  const link = `${origin}/${lang}/login/open?token=${token}`;

  if (!SMTP_URL) {
    console.log(`Login link: ${link}`);
    return;
  }
  const { mail } = TEXTS[lang];
  const isLocal = new URL(SMTP_URL).hostname === "localhost";
  const transport = createTransport({ url: SMTP_URL, requireTLS: !isLocal });
  await transport.sendMail({
    from: MAIL_FROM,
    to: OWNER_EMAIL,
    subject: mail.subject,
    text: mail.text(link, LINK_MINUTES),
  });
}

/**
 * Trade a login link for a session.
 *
 * Deleting the token in the same query makes sure that a link works only once,
 * also when it is opened twice at the same moment.
 *
 * @param token the token from the link
 * @returns the session, or nothing when the link is old or used
 */
export async function openLoginLink(token: string) {
  const used = await sql`
    DELETE FROM owner_tokens
    WHERE hash = ${hashToken(token)} AND purpose = 'login'
      AND expires_at > now()
    RETURNING hash`;
  if (!used.length) {
    return undefined;
  }
  const session = createToken();
  await sql`
    INSERT INTO owner_tokens (hash, purpose, expires_at)
    VALUES (${hashToken(session)}, 'session',
      now() + make_interval(days => ${SESSION_DAYS}))`;
  return {
    token: session,
    expires: new Date(Date.now() + SESSION_DAYS * 86_400_000),
  };
}
