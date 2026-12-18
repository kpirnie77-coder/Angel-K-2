/**
 * One accessible HTML layout for every email (the plain-text part is always sent too).
 * Built as a string, not with React: react-dom/server can't be imported from App
 * Router server code, which is where emails are sent.
 *
 * Accessibility: lang and a <title>; the article is labelled with the subject;
 * 16 px text, dark-on-white contrast above 12:1, underlined links, no images
 * needed to understand anything, a single column that reflows on phones.
 */
export type EmailParts = {
  subject: string;
  /** Plain-text body: blank lines separate paragraphs, URLs become links. */
  text?: string;
  /** Already-safe HTML body, used instead of `text` when given. */
  bodyHtml?: string;
  /** One main button-style link, shown after the body. */
  action?: { label: string; url: string };
  /** Why the recipient got this email (shown in the footer). */
  reason?: string;
  /** Already-safe HTML added at the end of the footer (newsletter: unsubscribe link and postal address). */
  footerHtml?: string;
};

export const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const LINK = "color:#1d3f99;text-decoration:underline;";

/** Escape a line and turn bare http(s) URLs into links (trailing punctuation stays outside). */
function linkify(line: string) {
  return line
    .split(/(https?:\/\/[^\s<>"]+)/g)
    .map((part, i) => {
      if (i % 2 === 0) return escapeHtml(part);
      const m = part.match(/^(.*?)([.,;:!?)]*)$/)!;
      return `<a href="${escapeHtml(m[1])}" style="${LINK}word-break:break-all;">${escapeHtml(m[1])}</a>${escapeHtml(m[2])}`;
    })
    .join("");
}

export function textToHtml(text: string) {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((block) => `<p style="margin:0 0 16px;">${block.split("\n").map(linkify).join("<br>")}</p>`)
    .join("\n");
}

export function renderEmail(p: EmailParts) {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://idaholegal.org";
  const body = p.bodyHtml ?? textToHtml(p.text ?? "");
  const action = p.action
    ? `<p style="margin:24px 0;"><a href="${escapeHtml(p.action.url)}" style="display:inline-block;background:#1d3f99;color:#ffffff;font-weight:bold;text-decoration:underline;padding:12px 20px;border-radius:6px;">${escapeHtml(p.action.label)}</a></p>`
    : "";
  const reason = p.reason ?? "You're getting this email because of something you did on IdahoLegal.org, such as signing in, sending a form or managing a listing.";
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(p.subject)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f4f6;">
<div role="article" aria-roledescription="email" aria-label="${escapeHtml(p.subject)}" lang="en" style="font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#1a1a1a;padding:24px 12px;">
<div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d1d5db;border-radius:8px;">
<div style="padding:20px 24px;border-bottom:1px solid #d1d5db;">
<p style="margin:0;font-size:20px;font-weight:bold;"><a href="${escapeHtml(site)}" style="color:#1a1a1a;text-decoration:none;"><img src="${escapeHtml(site)}/brand/logo-email.png" width="260" height="76" alt="IdahoLegal.org, Idaho Legal Web Directory" style="display:block;border:0;width:260px;height:auto;max-width:100%;"></a></p>
</div>
<div style="padding:24px;">
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;">${escapeHtml(p.subject)}</h1>
${body}
${action}
</div>
<div style="padding:16px 24px;border-top:1px solid #d1d5db;font-size:14px;color:#374151;">
<p style="margin:0 0 8px;">${escapeHtml(reason)}</p>
<p style="margin:0;">IdahoLegal.org is a directory, not a law firm or lawyer referral service, and doesn't give legal advice. Questions? <a href="${escapeHtml(site)}/contact" style="${LINK}">Contact us</a>.</p>
${p.footerHtml ?? ""}
</div>
</div>
</div>
</body>
</html>`;
}
