import { brandedEmail, emailButton } from "./emailDesign.ts";
/** Alert emails for schedule sync health, sent via the Resend connector gateway. */

const ALERT_RECIPIENTS = ['envision@mkqconsulting.com'];
const ALERT_FROM = 'Drake Fitness Alerts <intake@drake.fitness>';
const GATEWAY_URL = 'https://connector-gateway.lovable.dev/resend';

export async function sendScheduleAlert(subject: string, bodyHtml: string) {
  const lovableKey = Deno.env.get('LOVABLE_API_KEY');
  const resendKey = Deno.env.get('RESEND_API_KEY');
  if (!lovableKey || !resendKey) {
    console.warn('Alert email skipped: email keys not configured');
    return;
  }

  try {
    const res = await fetch(`${GATEWAY_URL}/emails`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${lovableKey}`,
        'X-Connection-Api-Key': resendKey,
      },
      body: JSON.stringify({
        from: ALERT_FROM,
        to: ALERT_RECIPIENTS,
        subject,
        html: brandedEmail({ title: subject, preheader: "The studio has an update that needs your attention.", heading: subject, eyebrow: "Studio operations", contentHtml: bodyHtml + emailButton("Open the owner dashboard", "https://www.drake.fitness/admin/dashboard") }),
      }),
    });
    if (!res.ok) {
      console.error(`Alert email failed [${res.status}]: ${await res.text()}`);
    }
  } catch (e) {
    console.error('Alert email error:', e);
  }
}
