import { brandedEmail, emailButton, emailKindFor, emailSignature, EMAIL_STYLE } from './emailDesign.ts';
import { EMAIL_ASSETS } from './emailAssets.ts';
/** Turns an admin-editable template plus member context into a branded email, a text message and a calendar invite. Pure functions: no I/O. */
export const APP_URL = "https://www.drake.fitness";
export const STUDIO_ADDRESS = "95 Tall Oak Ave, Suite 102, Charleston, SC 29407";
export const STUDIO_PHONE = "(843) 817-5420";

export interface MessageTemplate {
  key: string;
  category: "essential" | "reminder" | "marketing";
  subject: string;
  heading: string;
  body: string;
  cta_label: string | null;
  cta_path: string | null;
  sms_body: string | null;
}
export type TemplateVars = Record<string, string | number | null | undefined>;

export const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Replaces {{name}} placeholders; unknown or empty values become an empty string and leftover double spaces are tidied. */
export function fillTemplate(text: string, vars: TemplateVars): string {
  return text
    .replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (_match, name: string) => String(vars[name] ?? ""))
    .replace(/[ \t]{2,}/g, " ")
    .replace(/ +([.,!?])/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function resolveCtaUrl(ctaPath: string | null, vars: TemplateVars): string | null {
  if (!ctaPath) return null;
  if (ctaPath === "activate") return `${APP_URL}/auth?mode=signup${typeof vars.recipient_email === "string" ? `&email=${encodeURIComponent(vars.recipient_email)}` : ""}`;
  // Drake Fitness Google listing (verified Place ID) opened straight to the review box.
  if (ctaPath === "review") return "https://search.google.com/local/writereview?placeid=ChIJxVcMH1x5_ogR0ZGJ9vE38KA";
  if (ctaPath === "pay") return typeof vars.pay_url === "string" && vars.pay_url.startsWith("https://") ? vars.pay_url : `${APP_URL}/member/billing`;
  return ctaPath.startsWith("/") ? `${APP_URL}${ctaPath}` : null;
}

export interface RenderedEmail { subject: string; html: string; text: string }

/** The branded frame every email uses (member messages and the owner digest). `contentHtml` and `footerHtml` must already be safe HTML. */
export function emailShell(parts: Parameters<typeof brandedEmail>[0]): string {
  return brandedEmail(parts);
}

export function renderEmail(template: MessageTemplate, vars: TemplateVars, options: { unsubscribeUrl?: string | null } = {}): RenderedEmail {
  const subject = fillTemplate(template.subject, vars).replace(/\s+/g, " ");
  const heading = fillTemplate(template.heading, vars);
  const body = fillTemplate(template.body, vars);
  const ctaUrl = resolveCtaUrl(template.cta_path, vars);
  const ctaLabel = template.cta_label ? fillTemplate(template.cta_label, vars) : null;
  const paragraphs = body.split(/\n{2,}/).map(block => block.trim()).filter(Boolean);
  const linkify = (escaped: string) => escaped.replace(/https:\/\/[^\s<]+/g, url => `<a href="${url}" style="color:${EMAIL_STYLE.teal};font-weight:600;overflow-wrap:anywhere">${url}</a>`);
  const htmlBody = paragraphs
    .map(block => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#1A1A1A">${linkify(escapeHtml(block)).replace(/\n/g, "<br>")}</p>`)
    .join("");
  const kind = emailKindFor(template.key, template.category);
  const button = ctaUrl && ctaLabel ? emailButton(ctaLabel, ctaUrl, kind) : "";
  const preferences = options.unsubscribeUrl
    ? template.category === "essential"
      ? `This is a service message about your account. <a href="${APP_URL}/member/billing" class="email-footer-link" style="color:#4A5555">Manage email preferences</a>.`
      : `<a href="${escapeHtml(options.unsubscribeUrl)}" class="email-footer-link" style="color:#4A5555">Unsubscribe</a> or <a href="${APP_URL}/member/billing" class="email-footer-link" style="color:#4A5555">manage email preferences</a>.`
    : "";
  const html = emailShell({ title: subject, preheader: (paragraphs[1] ?? paragraphs[0] ?? heading).slice(0, 160), heading, kind, contentHtml: htmlBody + button + (kind === "personal" ? emailSignature() : ""), footerHtml: preferences, eyebrow: template.key.startsWith("owner.inquiry") ? "Studio inquiries" : template.category === "essential" ? "Your account & classes" : template.category === "reminder" ? "Your next visit" : "From the studio", image: (kind === "editorial" || kind === "promotion") ? { url: EMAIL_ASSETS[/^milestone\./.test(template.key) ? "community" : "training"], alt: "Training and community at Drake Fitness" } : undefined });
  const text = [heading.toUpperCase(), "", body, ...(ctaUrl && ctaLabel ? ["", `${ctaLabel}: ${ctaUrl}`] : []), "", `Drake Fitness · ${STUDIO_ADDRESS} · ${STUDIO_PHONE}`,
    ...(options.unsubscribeUrl && template.category !== "essential" ? [`Unsubscribe: ${options.unsubscribeUrl}`] : [])].join("\n");
  return { subject, html, text };
}

export function renderSms(template: MessageTemplate, vars: TemplateVars): string | null {
  if (!template.sms_body) return null;
  return `${fillTemplate(template.sms_body, vars).replace(/\s+/g, " ")} Reply STOP to opt out.`.slice(0, 320);
}

const icsStamp = (value: string | Date) => new Date(value).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const icsText = (value: string) => value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");

export function buildClassIcs(event: { uid: string; title: string; start: string | Date; end: string | Date; location: string; description?: string }, now: Date = new Date()): string {
  return [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Drake Fitness//Member App//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", `UID:${event.uid}@drake.fitness`, `DTSTAMP:${icsStamp(now)}`, `DTSTART:${icsStamp(event.start)}`, `DTEND:${icsStamp(event.end)}`,
    `SUMMARY:${icsText(event.title)}`, `LOCATION:${icsText(event.location)}`, ...(event.description ? [`DESCRIPTION:${icsText(event.description)}`] : []),
    "BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", "DESCRIPTION:Class reminder", "END:VALARM", "END:VEVENT", "END:VCALENDAR",
  ].join("\r\n");
}

export const formatStudio = (value: string | Date, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", ...options }).format(new Date(value));
export const formatUsd = (cents: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

/** Realistic values for admin previews and test sends. Never real member data. */
export const SAMPLE_VARS: TemplateVars = {
  first_name: "Alex", class_name: "KB Strong Group Fitness", class_day: "Sat, Dec 5", class_time: "9:00 AM", instructor: "David",
  class_location: `Where: ${STUDIO_ADDRESS}. Arrive a few minutes early.`, old_time: "Sat, Dec 5 at 8:00 AM", reason: "Reason: the studio is closed for the holiday.",
  refund_line: "Your class credit has been returned to your account.", amount_paid: "$250.00", amount_due: "$250.00", amount_line: " of $250.00",
  plan_line: " for Longevity / VIP Unlimited", plan_name: "Longevity / VIP Unlimited", price: "$250.00", renewal_date: "Thursday, December 31",
  credits: 2, expires_on: "June 30", milestone: 50, years: 1, pay_url: `${APP_URL}/member/billing`,
  hold_start: "Thursday, December 31", hold_end: "Thursday, January 28", effective_date: "Thursday, December 31", new_plan: "Foundation / Gold", note: "",
  transfer_line: "Your 5 remaining classes from PunchPass are waiting in your new account, good through Thursday, December 31.",
  billing_line: "Your Foundation / Gold membership continues at $225.00 every 4 weeks. Add your card in the app to keep it going. Your first payment here is on Thursday, December 31, your current renewal date, and not before.",
  recipient_email: "alex@example.com", client_name: "Alex Morgan", client_phone: "Not provided",
  interest: "1:1 coaching", inquiry_source: "Website contact form", submitted_at: "Dec 9, 2026, 8:00 PM",
  inquiry_message: "[Sample] I would like to learn about personal training and small-group classes.",
  inquiry_count: 1, backlog_entries: "[Sample] Alex Morgan · Website contact form · Dec 1, 2026, 10:00 AM ET\nEmail: alex@example.com\nInterested in personal training.",
};

export interface TransferSummary { email: string; credits: number; next_billing_date: string | null; credits_expire_on: string | null; billing_started_at: string | null }
/** The two sentences that tell a PunchPass member what came with them and when they are first charged here. */
export function transferVars(transfer: TransferSummary, plan: { name: string; price: number | string; unlimited_classes: boolean | null } | null, now = new Date()): TemplateVars {
  const day = (date: string) => formatStudio(`${date}T17:00:00Z`, { weekday: "long", month: "long", day: "numeric" });
  const goodThrough = transfer.credits_expire_on ?? transfer.next_billing_date;
  const transferLine = plan?.unlimited_classes ? "Your unlimited classes carry over, so you can keep booking as usual."
    : transfer.credits > 0 ? `Your ${transfer.credits} remaining class${transfer.credits === 1 ? "" : "es"} from PunchPass ${transfer.credits === 1 ? "is" : "are"} waiting in your new account${goodThrough ? `, good through ${day(goodThrough)}` : ""}.` : "";
  const upcoming = Boolean(transfer.next_billing_date) && Date.parse(`${transfer.next_billing_date}T17:00:00Z`) > now.getTime();
  const billingLine = plan && transfer.next_billing_date && !transfer.billing_started_at
    ? `Your ${plan.name} membership continues at ${formatUsd(Math.round(Number(plan.price) * 100))} every 4 weeks. Add your card in the app to keep it going.${upcoming ? ` Your first payment here is on ${day(transfer.next_billing_date)}, your current renewal date, and not before.` : ""}` : "";
  return { transfer_line: transferLine, billing_line: billingLine, recipient_email: transfer.email };
}
