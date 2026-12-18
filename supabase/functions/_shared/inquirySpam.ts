// Decides whether a website inquiry is a sales pitch or bot, so it is stored as spam
// (still visible to the owner, restorable) and never triggers an owner alert.
export type InquiryInput = { message: string; email?: string; firstName?: string; lastName?: string; elapsedMs?: number | null };
export type InquiryVerdict = { spam: boolean; reasons: string[] };

export const MIN_FILL_MS = 3500;

const LINK = /(https?:\/\/|www\.|\b[a-z0-9-]+\.(?:com|net|org|io|co|eu|biz|info|ai|app|dev|xyz|online|site|agency|studio)\/)/i;
// Phrases that sell to the studio. A prospective member asking about classes does not use them.
const PITCH = [
  /working capital/i, /\b(business|commercial|merchant) (loans?|funding|cash advance)\b/i, /\bline of credit\b/i,
  /\bseo\b/i, /\bbacklinks?\b/i, /\bguest post/i, /\b(rank|ranking)s? (on|in) google\b/i,
  /\bweb ?(site)? ?(design|redesign|development)\b/i, /\b(built|made|created|designed) you a (new )?(website|site|app)\b/i,
  /\breviews? (expert|team|service)/i, /\blocal guides?\b/i, /\b(buy|offer|provide) (google )?reviews\b/i,
  /\bapparel shops?\b/i, /\bfranchis(e|ing) (your|creator|development|consult)/i, /\bwikipedia\b/i,
  /\blead generation\b/i, /\b(our|my|an?) (marketing )?agency\b/i, /\bvirtual assistants?\b/i,
  /\b(chat|phone|voice|whatsapp) (assistant|bot)s?\b/i, /\bautomations?\b/i, /\bnew customers\b/i,
  /\bi (do business|work) with (fitness|gyms|studios)/i, /\bfitness (centers|businesses|studios) (like yours|to help)/i,
  /\b(noticed|saw|there may (also )?be) an opportunity\b/i, /\bwould you be open to\b/i, /\bwhile reviewing your\b/i,
  /\bfully done for you\b/i, /\bfree (audit|mockup|demo)\b/i, /\bbook a (quick )?(call|demo)\b/i,
];
// Cold-outreach compliance lines.
const OPT_OUT = [/\bunsubscribe\b/i, /\bopt(ing)?[- ]out\b/i, /\breply (with )?(stop|no)\b/i, /\b(not|isn'?t|if it'?s not) (of interest|relevant|interested)\b/i, /won'?t hear from me again/i];

export function classifyInquiry(input: InquiryInput): InquiryVerdict {
  const reasons: string[] = [];
  const text = `${input.firstName ?? ''} ${input.lastName ?? ''} ${input.message ?? ''}`;
  if (typeof input.elapsedMs === 'number' && Number.isFinite(input.elapsedMs) && input.elapsedMs < MIN_FILL_MS) reasons.push('submitted_too_fast');
  if (LINK.test(text)) reasons.push('contains_link');
  if (PITCH.some((p) => p.test(text))) reasons.push('sales_pitch');
  if (OPT_OUT.some((p) => p.test(text))) reasons.push('outreach_opt_out');
  return { spam: reasons.length > 0, reasons };
}
