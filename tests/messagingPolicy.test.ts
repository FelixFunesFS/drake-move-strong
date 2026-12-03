import { describe, expect, test } from "bun:test";
import {
  canSendMessage,
  isInQuietHours,
  parseInboundSmsKeyword,
} from "../supabase/functions/_shared/messagingPolicy";

describe("Phase 3 messaging policy", () => {
  test("enforces 9 PM to 8 AM Eastern quiet hours", () => {
    // Dec 3, 2026 is EST (UTC-5)
    expect(isInQuietHours(new Date("2026-12-04T01:59:00Z"))).toBe(false); // 8:59 PM ET
    expect(isInQuietHours(new Date("2026-12-04T02:00:00Z"))).toBe(true); // 9:00 PM ET
    expect(isInQuietHours(new Date("2026-12-04T12:59:00Z"))).toBe(true); // 7:59 AM ET
    expect(isInQuietHours(new Date("2026-12-04T13:00:00Z"))).toBe(false); // 8:00 AM ET
  });

  test("blocks SMS when global A2P sending toggle is off", () => {
    const res = canSendMessage({
      channel: "sms",
      category: "transactional",
      preferences: { sms_transactional: true },
      smsSendingEnabled: false,
      recipient: "+18435551234",
      now: new Date("2026-12-04T15:00:00Z"), // 10:00 AM ET
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("sms_globally_disabled_a2p_pending");
  });

  test("blocks SMS during quiet hours even when enabled and opted in", () => {
    const res = canSendMessage({
      channel: "sms",
      category: "transactional",
      preferences: { sms_transactional: true },
      smsSendingEnabled: true,
      recipient: "+18435551234",
      now: new Date("2026-12-04T03:30:00Z"), // 10:30 PM ET
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("quiet_hours_et");
  });

  test("allows transactional email by default unless member opted out", () => {
    expect(
      canSendMessage({
        channel: "email",
        category: "transactional",
        preferences: null,
        smsSendingEnabled: false,
        recipient: "member@example.com",
      }).allowed,
    ).toBe(true);

    const optedOut = canSendMessage({
      channel: "email",
      category: "transactional",
      preferences: { email_transactional: false },
      smsSendingEnabled: false,
      recipient: "member@example.com",
    });
    expect(optedOut.allowed).toBe(false);
    expect(optedOut.reason).toBe("email_transactional_opted_out");
  });

  test("parses Twilio STOP, START, and HELP keywords", () => {
    expect(parseInboundSmsKeyword("stop")).toBe("opt_out");
    expect(parseInboundSmsKeyword("  UNSUBSCRIBE! ")).toBe("opt_out");
    expect(parseInboundSmsKeyword("START")).toBe("opt_in");
    expect(parseInboundSmsKeyword("help")).toBe("help");
    expect(parseInboundSmsKeyword("See you at 6am")).toBe("unknown");
  });
});