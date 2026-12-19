/** Owner alerts have no member account; recipients come only from protected studio settings. */
export function ownerRecipients(settings: { lead_alert_email?: string | null; lead_alert_cc?: string | null }) {
  const to = settings.lead_alert_email?.trim() || 'david@drake.fitness';
  const cc = settings.lead_alert_cc?.trim() || '';
  const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!valid.test(to) || (cc && !valid.test(cc))) throw new Error('Owner email settings are invalid');
  return { to, cc: cc && cc.toLowerCase() !== to.toLowerCase() ? [cc] : undefined };
}

export function isOwnerInquiry(event: { event_type: string; entity_type: string }) {
  return event.event_type === 'owner.inquiry' && ['contact_submissions', 'leads'].includes(event.entity_type);
}

/** Never accept a display name, multiple recipients or header characters from an inquiry. */
export function inquiryReplyTo(email?: string | null): string | undefined {
  const address = email?.trim();
  return address && /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+$/.test(address) && !/[\r\n]/.test(email ?? '') ? address : undefined;
}

/** Topic given to a member's text reply, which is filed with website inquiries so it reaches the owner the same way. */
export const TEXT_REPLY = 'Text reply';

export interface InquiryRow {
  id: string; first_name?: string; last_name?: string; name?: string | null; email?: string | null;
  phone?: string | null; interest?: string | null; message?: string; conversation_summary?: string | null;
  created_at: string; status: string;
}

export function inquiryVars(row: InquiryRow, source: 'website' | 'chat') {
  return {
    client_name: source === 'website' ? `${row.first_name ?? ''} ${row.last_name ?? ''}`.trim() : row.name || row.email || 'Website visitor',
    recipient_email: row.email || 'Not provided', client_phone: row.phone || 'Not provided',
    interest: row.interest || 'General inquiry', inquiry_source: source === 'chat' ? 'Website chatbot' : row.interest === TEXT_REPLY ? 'Reply to a Drake Fitness text' : 'Website contact form',
    submitted_at: new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', dateStyle: 'medium', timeStyle: 'short' }).format(new Date(row.created_at)),
    inquiry_message: (source === 'website' ? row.message : row.conversation_summary) || 'No message provided',
  };
}

/** Delivery is best-effort after the atomic insert; the persisted event retries independently. */
export async function flushOwnerAlerts(url: string, serviceKey: string) {
  try {
    const response = await fetch(`${url}/functions/v1/process-messaging-outbox`, {
      method: 'POST', headers: { Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'process' }), signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) console.error('Owner alert processing deferred', response.status);
  } catch { console.error('Owner alert processing deferred to scheduled worker'); }
}