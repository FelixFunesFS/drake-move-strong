/** Consent, quiet-hours and frequency rules for every automated email and text. Pure functions: no I/O. */
export const STUDIO_TIMEZONE = "America/New_York";
export const QUIET_HOURS_START = 21; // 9:00 PM ET
export const QUIET_HOURS_END = 8; // 8:00 AM ET

export type MessageChannel = "email" | "sms";
/** essential: always sent (bookings, cancellations, billing). reminder: member can switch off. marketing: unsubscribe link, quiet hours and a daily cap. */
export type MessageCategory = "essential" | "reminder" | "marketing";

export interface MemberPreferences {
  email_opt_in?: boolean | null;
  email_marketing?: boolean | null;
  sms_opt_in?: boolean | null;
}

export interface SendDecision {
  allowed: boolean;
  reason?: string;
  /** Set when the message should be retried later instead of dropped. */
  retryAt?: Date;
}

function studioParts(date: Date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: STUDIO_TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(date).map(part => [part.type, part.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute) };
}

export function getStudioHour(date: Date): number {
  return studioParts(date).hour;
}

export function isInQuietHours(date: Date): boolean {
  const hour = getStudioHour(date);
  return hour >= QUIET_HOURS_START || hour < QUIET_HOURS_END;
}

/** The next 8:00 AM Eastern at or after `date`. */
export function nextQuietHoursEnd(date: Date): Date {
  const now = studioParts(date);
  const minutesUntil = ((QUIET_HOURS_END * 60 - (now.hour * 60 + now.minute)) + 24 * 60) % (24 * 60);
  return new Date(Math.ceil(date.getTime() / 60_000) * 60_000 + minutesUntil * 60_000);
}

/** Midnight Eastern that started the studio day containing `date`. */
export function studioDayStart(date: Date): Date {
  const now = studioParts(date);
  return new Date(Math.floor(date.getTime() / 60_000) * 60_000 - (now.hour * 60 + now.minute) * 60_000);
}

export function isValidE164(phone: string | null | undefined): boolean {
  if (!phone) return false;
  return /^\+[1-9]\d{9,14}$/.test(phone.trim());
}

export function canSendMessage(params: {
  channel: MessageChannel;
  category: MessageCategory;
  preferences: MemberPreferences | null | undefined;
  smsSendingEnabled: boolean;
  recipient: string | null | undefined;
  now?: Date;
}): SendDecision {
  const { channel, category, preferences, smsSendingEnabled, recipient, now = new Date() } = params;
  if (!recipient || !recipient.trim()) return { allowed: false, reason: "missing_recipient" };

  if (channel === "email") {
    if (category === "reminder" && preferences?.email_opt_in === false) return { allowed: false, reason: "email_reminders_off" };
    if (category === "marketing") {
      if (preferences?.email_marketing === false) return { allowed: false, reason: "email_marketing_unsubscribed" };
      if (isInQuietHours(now)) return { allowed: false, reason: "quiet_hours_et", retryAt: nextQuietHoursEnd(now) };
    }
    return { allowed: true };
  }

  // Text messages: registered sender, explicit opt-in, valid number, never marketing, never overnight.
  if (!smsSendingEnabled) return { allowed: false, reason: "sms_globally_disabled_a2p_pending" };
  if (category === "marketing") return { allowed: false, reason: "sms_marketing_not_sent" };
  if (!isValidE164(recipient)) return { allowed: false, reason: "invalid_e164_phone" };
  if (preferences?.sms_opt_in !== true) return { allowed: false, reason: "sms_not_opted_in" };
  if (isInQuietHours(now)) return { allowed: false, reason: "quiet_hours_et" };
  return { allowed: true };
}

/** Marketing emails already sent today count against the owner's daily cap. */
export function marketingCapReached(sentToday: number, dailyCap: number): boolean {
  return sentToday >= Math.max(1, dailyCap);
}

export function parseInboundSmsKeyword(body: string | null | undefined): "opt_out" | "opt_in" | "help" | "unknown" {
  const normalized = (body ?? "").trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(normalized)) return "opt_out";
  if (["START", "YES", "UNSTOP"].includes(normalized)) return "opt_in";
  if (["HELP", "INFO"].includes(normalized)) return "help";
  return "unknown";
}

/** Non-essential texts (first-class check-ins) are limited to one per member per rolling week; essential texts (waitlist spots, class changes, billing) are never capped. */
export const NON_ESSENTIAL_SMS_WINDOW_DAYS = 7;
export function smsFrequencyCapReached(category: MessageCategory, nonEssentialTextsInWindow: number): boolean {
  return category !== "essential" && nonEssentialTextsInWindow >= 1;
}
