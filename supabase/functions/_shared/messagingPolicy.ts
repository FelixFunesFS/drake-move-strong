export const STUDIO_TIMEZONE = "America/New_York";
export const QUIET_HOURS_START = 21; // 9:00 PM ET
export const QUIET_HOURS_END = 8; // 8:00 AM ET

export type MessageChannel = "email" | "sms";
export type MessageCategory = "transactional" | "marketing";

export interface MemberPreferences {
  email_transactional?: boolean | null;
  email_marketing?: boolean | null;
  sms_transactional?: boolean | null;
  sms_marketing?: boolean | null;
}

export interface SendDecision {
  allowed: boolean;
  reason?: string;
}

export function getStudioHour(date: Date): number {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone: STUDIO_TIMEZONE,
    hour: "numeric",
    hour12: false,
  }).format(date);
  const hour = Number(formatted);
  return hour === 24 ? 0 : hour;
}

export function isInQuietHours(date: Date): boolean {
  const hour = getStudioHour(date);
  return hour >= QUIET_HOURS_START || hour < QUIET_HOURS_END;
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

  if (!recipient || !recipient.trim()) {
    return { allowed: false, reason: "missing_recipient" };
  }

  if (channel === "email") {
    if (category === "marketing") {
      if (preferences?.email_marketing !== true) {
        return { allowed: false, reason: "email_marketing_opted_out" };
      }
    } else if (preferences?.email_transactional === false) {
      return { allowed: false, reason: "email_transactional_opted_out" };
    }
    return { allowed: true };
  }

  // SMS channel rules
  if (!smsSendingEnabled) {
    return { allowed: false, reason: "sms_globally_disabled_a2p_pending" };
  }
  if (!isValidE164(recipient)) {
    return { allowed: false, reason: "invalid_e164_phone" };
  }
  if (category === "marketing" && preferences?.sms_marketing !== true) {
    return { allowed: false, reason: "sms_marketing_opted_out" };
  }
  if (category === "transactional" && preferences?.sms_transactional !== true) {
    return { allowed: false, reason: "sms_transactional_opted_out" };
  }
  if (isInQuietHours(now)) {
    return { allowed: false, reason: "quiet_hours_et" };
  }
  return { allowed: true };
}

export function parseInboundSmsKeyword(body: string | null | undefined): "opt_out" | "opt_in" | "help" | "unknown" {
  const normalized = (body ?? "").trim().toUpperCase().replace(/[^A-Z]/g, "");
  if (["STOP", "STOPALL", "UNSUBSCRIBE", "CANCEL", "END", "QUIT"].includes(normalized)) {
    return "opt_out";
  }
  if (["START", "YES", "UNSTOP"].includes(normalized)) {
    return "opt_in";
  }
  if (["HELP", "INFO"].includes(normalized)) {
    return "help";
  }
  return "unknown";
}