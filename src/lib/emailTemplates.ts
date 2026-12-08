// The admin preview and delivery use the same email definition and renderer.
import { NURTURE_EMAILS, renderNurtureEmail } from '../../supabase/functions/_shared/nurtureEmails';
export function getEmailPreviewHtml(sequence: 'new-lead' | 'win-back', dayLabel: string): string | null {
  const email = NURTURE_EMAILS.find(item => item.sequence === sequence && item.dayLabel === dayLabel);
  return email ? renderNurtureEmail(email) : null;
}
