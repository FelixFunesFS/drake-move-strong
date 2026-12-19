// David's launch checklist: the one list of items, shared by the private-link page, the owner status page and the tests.
// Only facts the studio has confirmed appear here; anything David must decide is offered as a choice, never pre-answered.

export const STUDIO_FACTS = {
  address: '95 Tall Oak Ave, Suite 102, Charleston, SC 29407',
  phone: '(843) 817-5420',
  website: 'https://www.drake.fitness',
  email: 'david@drake.fitness',
};
export const HELP_CONTACT = { name: 'Margery', email: 'envision@mkqconsulting.com', phone: '+18438703550', phoneDisplay: '(843) 870-3550' };

export type ChecklistKind = 'task' | 'choice' | 'text';
export interface ChecklistItem {
  key: string;
  section: string;
  title: string;
  why: string;
  kind: ChecklistKind;
  link?: { label: string; url: string };
  steps?: string[];
  copy?: { label: string; value: string }[];
  options?: string[];
  prompt?: string;
}
export interface ChecklistAnswer { item_key: string; done: boolean; choice: string | null; note: string | null; updated_at?: string }

export const OTHER = 'Something else';
const listingCopy = [
  { label: 'Business name', value: 'Drake Fitness' },
  { label: 'Address', value: STUDIO_FACTS.address },
  { label: 'Phone', value: STUDIO_FACTS.phone },
  { label: 'Website', value: STUDIO_FACTS.website },
  { label: 'Public email', value: STUDIO_FACTS.email },
];

export const CHECKLIST_SECTIONS = [
  { name: 'Listings', intro: 'Check the same business facts on each listing. Google’s corrected pin and new photos are complete; do not redo them. Margery handles Google and Facebook; David handles the other accounts.' },
  { name: 'Payments', intro: 'One invitation lets the new app take payments through your existing Stripe account.' },
  { name: 'Decisions', intro: 'Pick the answer that is true today. The website and the app will be matched to what you choose.' },
  { name: 'Try it in the studio', intro: 'A quick hands-on check before members see anything.' },
];

export const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    key: 'listing_yelp', section: 'Listings', kind: 'task', title: 'Check business details on Yelp',
    why: 'Confirm what visitors see before changing anything; the current listing has not been independently verified.',
    link: { label: 'Open Yelp for Business', url: 'https://biz.yelp.com' },
    steps: ['Sign in with the account that manages Drake Fitness.', 'Open Business information.', 'Match the name, full address including Suite 102, public phone, website and email where supported.', 'Use David’s confirmed hours, including split hours or appointment-only periods where appropriate. Add holiday exceptions.', 'Check the entrance pin, category, current photos and any old duplicate listing.', 'Save. Yelp may take a day or two to approve the change.'],
    copy: listingCopy,
  },
  {
    key: 'listing_bing', section: 'Listings', kind: 'task', title: 'Check business details on Bing',
    why: 'Bing also feeds some voice assistants and in-car maps.',
    link: { label: 'Open Bing Places', url: 'https://www.bingplaces.com' },
    steps: ['Sign in, or choose “Import from Google Business Profile” if it is offered — that copies the corrected Google listing.', 'Otherwise open the Drake Fitness listing and edit the address.', 'Match the business name, Suite 102 address, phone, website and public email where available.', 'Match confirmed regular and holiday hours, check the entrance pin and current photos, then submit.'],
    copy: listingCopy,
  },
  {
    key: 'listing_apple', section: 'Listings', kind: 'task', title: 'Check business details and pin on Apple Maps',
    why: 'iPhone users get directions from Apple Maps, not Google.',
    link: { label: 'Open Apple Business Connect', url: 'https://businessconnect.apple.com' },
    steps: ['Sign in with your Apple ID and claim or open Drake Fitness.', 'Edit the address and drag the pin to the Suite 102 entrance.', 'Match the business name, phone, website, public email and confirmed regular/holiday hours where supported.', 'Check current photos and duplicate locations, then submit for review.'],
    copy: listingCopy,
  },
  {
    key: 'listing_classpass', section: 'Listings', kind: 'task', title: 'Check business details on ClassPass',
    why: 'ClassPass visitors follow the address shown in their app.',
    link: { label: 'Open ClassPass for partners', url: 'https://partners.classpass.com' },
    steps: ['Sign in to the partner dashboard.', 'Open your venue or location details.', 'Match the name, full address, entrance directions, phone and website where supported.', 'Keep actual class times accurate; ClassPass class schedules are not the same as studio opening hours.', 'Check current venue photos and save.'],
    copy: listingCopy,
  },
  {
    key: 'listing_google', section: 'Listings', kind: 'task', title: 'Margery: confirm Google business details',
    why: 'The corrected Google pin and new studio photos are already complete. This is a consistency check, not a relocation task.',
    link: { label: 'Open Google Business Profile', url: 'https://business.google.com' },
    steps: ['Margery: keep the verified pin and photos.', 'Check name, Suite 102 address, phone, website and David’s confirmed regular and holiday hours.', 'Check the class/appointment link and category; remove old-address references only if found.'], copy: listingCopy,
  },
  {
    key: 'listing_facebook', section: 'Listings', kind: 'task', title: 'Margery: check Facebook and Instagram',
    why: 'Margery has Facebook access. Visitors should see the same studio details in page information and profile links.',
    link: { label: 'Open Facebook page', url: 'https://www.facebook.com/profile.php?id=100063722011333' },
    steps: ['Margery: match the page name, address, phone, website, public email and confirmed hours where supported.', 'Check Instagram @drakefitnesschs for an old address or outdated booking link.', 'Use authentic current studio photos and accurate class descriptions.'], copy: listingCopy,
  },
  {
    key: 'listing_alignment', section: 'Listings', kind: 'task', title: 'Confirm the final facts match everywhere',
    why: 'One accurate reference avoids visitors reaching an old entrance or expecting walk-in access between classes.',
    link: { label: 'Review the public website', url: 'https://www.drake.fitness/contact' },
    steps: ['Use the same business name, full Suite 102 address, public phone, canonical website and public email where each service supports them.', 'Give Margery confirmed hours for each weekday, Saturday and Sunday, plus split/appointment-only periods and holiday exceptions. Do not publish guessed hours.', 'Margery: match the website, search descriptions/structured business information, chatbot, email footers and booking links to those confirmed facts.', 'Review Google, Facebook/Instagram, Yelp, Bing, Apple Maps and ClassPass after changes are approved. Class schedules may differ from opening hours.', 'Use the closest truthful category offered by each service; descriptions and photos need not be word-for-word identical.'], copy: listingCopy,
  },
  {
    key: 'stripe_invite', section: 'Payments', kind: 'task', title: 'Invite Margery to Stripe as a Developer',
    why: 'Developer access lets Margery configure the integration in your existing account. Review Stripe’s displayed permissions before inviting; the invitation alone does not activate live payments.',
    link: { label: 'Open Stripe team settings', url: 'https://dashboard.stripe.com/settings/team' },
    steps: ['Sign in to the Stripe account PunchPass uses today.', 'Choose “+ New member” (or “Invite”).', 'Paste the email below.', 'Select the Developer role and send the invitation.'],
    copy: [{ label: 'Email to invite', value: HELP_CONTACT.email }],
  },
  {
    key: 'hours_weekday', section: 'Decisions', kind: 'choice', title: 'Weekday hours',
    why: 'Confirm actual staffed hours, not just the first and last class. Choose Something else to give different hours by weekday or split opening periods.',
    options: ['5:30 AM – 7:00 PM', '6:00 AM – 7:00 PM', '6:00 AM – 8:00 PM', OTHER],
  },
  {
    key: 'hours_saturday', section: 'Decisions', kind: 'choice', title: 'Saturday hours',
    why: 'Confirm Saturday’s actual opening window or appointment-only availability; do not copy an estimate.',
    options: ['8:00 AM – 12:00 PM', '8:00 AM – 11:00 AM', OTHER],
  },
  {
    key: 'hours_sunday', section: 'Decisions', kind: 'choice', title: 'Sunday',
    why: 'Confirm Sunday’s actual availability, including appointment-only sessions if applicable.',
    options: ['Closed', 'Private sessions by appointment', OTHER],
  },
  {
    key: 'cancel_window', section: 'Decisions', kind: 'choice', title: 'How late can a member cancel a class?',
    why: 'Today a member can cancel up to 15 minutes before class and keeps the credit.',
    options: ['15 minutes before class', '2 hours before class', '12 hours before class', OTHER],
  },
  {
    key: 'cancel_penalty', section: 'Decisions', kind: 'choice', title: 'What happens after a late cancel or no-show?',
    why: 'Nothing happens today; the credit is returned.',
    options: ['Nothing — keep it friendly', 'The class credit is used', OTHER],
  },
  {
    key: 'first_class_text', section: 'Decisions', kind: 'choice', title: 'Text after someone’s first class',
    why: 'About 2 hours after the first class, only with text consent and outside quiet hours: “Drake Fitness: Hi (first name), David here. Great work in your first class! How are you feeling? Call the studio or email david@drake.fitness with questions. Reply STOP to opt out.” Replies are not promised to reach David’s personal phone.',
    options: ['Approved as written', OTHER],
  },
  {
    key: 'first_class_email', section: 'Decisions', kind: 'choice', title: 'Approve the first-class email follow-ups',
    why: 'A short check-in at about 2 hours; a recovery email at about 36 hours with David’s Pressing Reset and Spidey videos; an email-only booking invitation at about 72 hours. No guessed Friday/Saturday, no assumption soreness has cleared. The sequence stops when they book again or become a paying member. Preview tests use Margery’s name, not real attendance.',
    options: ['Approved as written', OTHER],
  },
  {
    key: 'pilot_members', section: 'Decisions', kind: 'text', title: 'Name 5–10 members to try the app first',
    why: 'A small, friendly group across morning and evening classes finds problems before everyone moves over.',
    prompt: 'Names, with an email for each if you have it',
  },
  {
    key: 'studio_screen', section: 'Try it in the studio', kind: 'task', title: 'Run a workout on the studio TV',
    why: 'Confirms the timer reads clearly from across the floor.',
    link: { label: 'Open the studio screen', url: 'https://www.drake.fitness/coach/display' },
    steps: ['Sign in on the studio laptop and put it on the TV.', 'Start any saved workout.', 'Press P to switch between coach-led and self-paced.', 'Press C to open the coaching shelf, and Esc to close it.', 'Tell us anything that was hard to read.'],
  },
];

const ITEM_BY_KEY = new Map(CHECKLIST_ITEMS.map(item => [item.key, item]));
export const checklistItem = (key: string) => ITEM_BY_KEY.get(key);

export interface AnswerInput { done?: boolean; choice?: string | null; note?: string | null }
export type AnswerResult = { ok: true; value: { done: boolean; choice: string | null; note: string | null } } | { ok: false; error: string };

/** Decide what is stored for one item. "Done" is derived for choices and written answers, so it cannot be ticked without an answer. */
export function resolveAnswer(item: ChecklistItem, input: AnswerInput): AnswerResult {
  const note = (input.note ?? '').trim().slice(0, 2000) || null;
  if (item.kind === 'task') return { ok: true, value: { done: input.done === true, choice: null, note } };
  if (item.kind === 'text') return { ok: true, value: { done: Boolean(note && note.length >= 3), choice: null, note } };
  const choice = input.choice ?? null;
  if (choice !== null && !item.options?.includes(choice)) return { ok: false, error: 'Pick one of the listed answers.' };
  const done = choice !== null && (choice !== OTHER || Boolean(note && note.length >= 3));
  return { ok: true, value: { done, choice, note } };
}

export function checklistProgress(answers: Pick<ChecklistAnswer, 'item_key' | 'done'>[]) {
  const doneKeys = new Set(answers.filter(a => a.done && ITEM_BY_KEY.has(a.item_key)).map(a => a.item_key));
  return { done: doneKeys.size, total: CHECKLIST_ITEMS.length, complete: doneKeys.size === CHECKLIST_ITEMS.length };
}

/** A one-line, plain-text version of an answer for emails and the owner status page. */
export function answerSummary(item: ChecklistItem, answer?: Pick<ChecklistAnswer, 'done' | 'choice' | 'note'> | null): string {
  if (!answer) return 'Not started';
  if (item.kind === 'task') return answer.done ? `Done${answer.note ? ` — ${answer.note}` : ''}` : answer.note ? `Not done — ${answer.note}` : 'Not started';
  if (item.kind === 'text') return answer.note || 'Not started';
  if (!answer.choice) return 'Not started';
  return answer.choice === OTHER ? (answer.note ? `Other: ${answer.note}` : 'Other (no detail yet)') : `${answer.choice}${answer.note ? ` — ${answer.note}` : ''}`;
}
