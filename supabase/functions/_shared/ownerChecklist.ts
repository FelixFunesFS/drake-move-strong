// David's launch checklist: the one list of items, shared by the private-link page, the owner status page and the tests.
// Only facts the studio has confirmed appear here; anything David must decide is offered as a choice, never pre-answered.
// It runs in three steps: a step opens when the one before it is finished, and what David confirms in step 1 (hours)
// becomes the reference copied onto every listing, so no fact is typed twice.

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
  /** Label for the detail box when "Something else" is picked. */
  otherPrompt?: string;
  /** Show the confirmed studio facts (address, phone, hours) to copy; the server fills `copy` from David's answers. */
  facts?: boolean;
  /** A saved member message to approve; the server fills `sms` and `email` from the live template, so the preview is what will send. */
  preview?: { templateKey: string; when: string; sms?: string | null; email?: { subject: string; heading: string; body: string; cta: string | null } };
}
export interface ChecklistAnswer { item_key: string; done: boolean; choice: string | null; note: string | null; updated_at?: string }

export const OTHER = 'Something else';
const APPROVE = ['Approved as written', OTHER];
const TEAM_SECTION = 'Margery’s follow-through';
const listingCopy = [
  { label: 'Business name', value: 'Drake Fitness' },
  { label: 'Address', value: STUDIO_FACTS.address },
  { label: 'Phone', value: STUDIO_FACTS.phone },
  { label: 'Website', value: STUDIO_FACTS.website },
  { label: 'Public email', value: STUDIO_FACTS.email },
];

/** The three steps David works through in order. */
export const CHECKLIST_PHASES = [
  { id: 1, name: 'Studio basics', summary: 'Hours, policies, payments and your listings.' },
  { id: 2, name: 'First-class messages', summary: 'Approve what a new person receives after their first class.' },
  { id: 3, name: 'Try it and launch', summary: 'A studio run-through and your first test group.' },
];
/** `phase: 0` is the owner team's own follow-through; it never appears on David's page or holds up his steps. */
export const CHECKLIST_SECTIONS = [
  { name: 'Hours and policies', phase: 1, intro: 'Start here: five quick taps. Your confirmed answers are the reference for every listing. Website and app updates still need to be applied and checked.' },
  { name: 'Payments', phase: 1, intro: 'One invitation lets the new app take payments through your existing Stripe account.' },
  { name: 'Listings', phase: 1, intro: 'Check the same facts on each listing you manage. The hours you confirmed above appear under each one, ready to copy. Margery handles Facebook only. If you cannot access a listing, use Ask a question; do not mark it done until the details are correct.' },
  { name: 'First-class messages', phase: 2, intro: 'Exactly what a new person receives after their first class, in order. Approving here sends nothing; members hear nothing until launch.' },
  { name: 'Try it in the studio', phase: 3, intro: 'A quick hands-on check before members see anything.' },
  { name: TEAM_SECTION, phase: 0, intro: 'Done by the owner team once David has confirmed his hours.' },
];

export const CHECKLIST_ITEMS: ChecklistItem[] = [
  {
    key: 'listing_yelp', section: 'Listings', kind: 'task', title: 'Check business details on Yelp',
    why: 'Confirm what visitors see before changing anything; the current listing has not been independently verified.',
    link: { label: 'Open Yelp for Business', url: 'https://biz.yelp.com' },
    steps: ['Sign in with the account that manages Drake Fitness.', 'Open Business information.', 'Match the name, full address including Suite 102, public phone, website and email where supported.', 'Use David’s confirmed hours, including split hours or appointment-only periods where appropriate. Add holiday exceptions.', 'Check the entrance pin, category, current photos and any old duplicate listing.', 'Save. Yelp may take a day or two to approve the change.'],
    facts: true,
  },
  {
    key: 'listing_bing', section: 'Listings', kind: 'task', title: 'Check business details on Bing',
    why: 'Bing also feeds some voice assistants and in-car maps.',
    link: { label: 'Open Bing Places', url: 'https://www.bingplaces.com' },
    steps: ['Sign in, or choose “Import from Google Business Profile” if it is offered — that copies the corrected Google listing.', 'Otherwise open the Drake Fitness listing and edit the address.', 'Match the business name, Suite 102 address, phone, website and public email where available.', 'Match confirmed regular and holiday hours, check the entrance pin and current photos, then submit.'],
    facts: true,
  },
  {
    key: 'listing_apple', section: 'Listings', kind: 'task', title: 'Check business details and pin on Apple Maps',
    why: 'iPhone users get directions from Apple Maps, not Google.',
    link: { label: 'Open Apple Business Connect', url: 'https://businessconnect.apple.com' },
    steps: ['Sign in with your Apple ID and claim or open Drake Fitness.', 'Edit the address and drag the pin to the Suite 102 entrance.', 'Match the business name, phone, website, public email and confirmed regular/holiday hours where supported.', 'Check current photos and duplicate locations, then submit for review.'],
    facts: true,
  },
  {
    key: 'listing_classpass', section: 'Listings', kind: 'task', title: 'Check business details on ClassPass',
    why: 'ClassPass visitors follow the address shown in their app.',
    link: { label: 'Open ClassPass for partners', url: 'https://partners.classpass.com' },
    steps: ['Sign in to the partner dashboard.', 'Open your venue or location details.', 'Match the name, full address, entrance directions, phone and website where supported.', 'Keep actual class times accurate; ClassPass class schedules are not the same as studio opening hours.', 'Check current venue photos and save.'],
    facts: true,
  },
  {
    key: 'listing_mapquest', section: 'Listings', kind: 'task', title: 'Correct MapQuest business details',
    why: 'The old address was reported in search. Check MapQuest separately; this checklist does not sync external services.',
    link: { label: 'Open MapQuest update guide', url: 'https://help.mapquest.com/hc/en-us/articles/47545314828941-How-to-Claim-and-Edit-Your-Business-Listing-on-MapQuest' },
    steps: ['Find Drake Fitness on MapQuest and open the existing listing, rather than creating a duplicate.', 'Follow the official guide to claim or correct that listing.', 'MapQuest currently requires a $150/year Business Suite plan for self-service claiming and editing. Do not subscribe unless you want that cost; use Ask a question if you need help choosing a correction route.', 'Match the confirmed details and hours below, then check the public listing after the change. Mark done only when it is correct.'], facts: true,
  },
  {
    key: 'listing_waze', section: 'Listings', kind: 'task', title: 'Correct Waze business details and entrance',
    why: 'Drivers need directions to the current studio entrance. Check Waze separately from Google.',
    link: { label: 'Open Waze editing guide', url: 'https://support.google.com/waze/answer/6262592?hl=en' },
    steps: ['In Waze, search for Drake Fitness and open the existing result.', 'Tap More, then Edit. Correct the name, address, entrance location and supported details using the reference below.', 'Submit the change. Community map editors may need to approve it.', 'If the place is locked, suggest the correction through Waze Map Editor. Check the public result before marking done.'], facts: true,
  },
  {
    key: 'listing_nextdoor', section: 'Listings', kind: 'task', title: 'Update Nextdoor business details',
    why: 'Neighbors should see the current studio address and the same confirmed hours.',
    link: { label: 'Open Nextdoor Business', url: 'https://nextdoor.com/business' },
    steps: ['Sign in with the account that manages Drake Fitness, or claim its existing Business Page.', 'Review the business details and correct the address, phone, website and supported hours using the reference below.', 'Check the public page after saving. If you cannot access it, use Ask a question instead of marking it done.'], facts: true,
  },
  {
    key: 'listing_instagram', section: 'Listings', kind: 'task', title: 'Check Instagram profile details',
    why: 'Margery has Facebook access only. Check this profile with the account that manages it.',
    link: { label: 'Open Drake Fitness Instagram', url: 'https://www.instagram.com/drakefitnesschs/' },
    steps: ['Open @drakefitnesschs using the account that manages it.', 'Remove any old address and check the website and booking link.', 'Match supported contact details to the reference below. If you cannot access the profile, use Ask a question.'], facts: true,
  },
  {
    key: 'listing_google', section: 'Listings', kind: 'task', title: 'Confirm Google business details',
    why: 'The corrected Google pin and new studio photos are already complete. This is a consistency check, not a relocation task.',
    link: { label: 'Open Google Business Profile', url: 'https://business.google.com' },
    steps: ['Keep the verified pin and photos.', 'Check name, Suite 102 address, phone, website and David’s confirmed regular and holiday hours.', 'Check the class/appointment link and category; remove old-address references only if found.'], facts: true,
  },
  {
    key: 'listing_facebook', section: TEAM_SECTION, kind: 'task', title: 'Margery: update Facebook',
    why: 'Margery has Facebook access. Visitors should see the same studio details in Facebook page information.',
    link: { label: 'Open Facebook page', url: 'https://www.facebook.com/profile.php?id=100063722011333' },
    steps: ['Margery: match the page name, address, phone, website, public email and confirmed hours where supported.', 'Use authentic current studio photos and accurate class descriptions.'], facts: true,
  },
  {
    key: 'listing_alignment', section: TEAM_SECTION, kind: 'task', title: 'Confirm the final facts match everywhere',
    why: 'One accurate reference avoids visitors reaching an old entrance or expecting walk-in access between classes.',
    link: { label: 'Review the public website', url: 'https://www.drake.fitness/contact' },
    steps: ['Use the same business name, full Suite 102 address, public phone, canonical website and public email where each service supports them.', 'Give Margery confirmed hours for each weekday, Saturday and Sunday, plus split/appointment-only periods and holiday exceptions. Do not publish guessed hours.', 'Margery: match the website, search descriptions/structured business information, chatbot, email footers and booking links to those confirmed facts.', 'Review Google, Facebook, Instagram, Yelp, Bing, Apple Maps, ClassPass, MapQuest, Waze and Nextdoor after changes are approved. Class schedules may differ from opening hours.', 'Use the closest truthful category offered by each service; descriptions and photos need not be word-for-word identical.'], facts: true,
  },
  {
    key: 'stripe_invite', section: 'Payments', kind: 'task', title: 'Invite Margery to Stripe as a Developer',
    why: 'Developer access lets Margery configure the integration in your existing account. Review Stripe’s displayed permissions before inviting; the invitation alone does not activate live payments.',
    link: { label: 'Open Stripe team settings', url: 'https://dashboard.stripe.com/settings/team' },
    steps: ['Sign in to the Stripe account PunchPass uses today.', 'Choose “+ New member” (or “Invite”).', 'Paste the email below.', 'Select the Developer role and send the invitation.'],
    copy: [{ label: 'Email to invite', value: HELP_CONTACT.email }],
  },
  {
    key: 'hours_weekday', section: 'Hours and policies', kind: 'choice', title: 'Weekday hours',
    why: 'Confirm actual staffed hours, not just the first and last class. Choose Something else to give different hours by weekday or split opening periods.',
    options: ['5:30 AM – 7:00 PM', '6:00 AM – 7:00 PM', '6:00 AM – 8:00 PM', OTHER],
  },
  {
    key: 'hours_saturday', section: 'Hours and policies', kind: 'choice', title: 'Saturday hours',
    why: 'Confirm Saturday’s actual opening window or appointment-only availability; do not copy an estimate.',
    options: ['8:00 AM – 12:00 PM', '8:00 AM – 11:00 AM', OTHER],
  },
  {
    key: 'hours_sunday', section: 'Hours and policies', kind: 'choice', title: 'Sunday',
    why: 'Confirm Sunday’s actual availability, including appointment-only sessions if applicable.',
    options: ['Closed', 'Private sessions by appointment', OTHER],
  },
  {
    key: 'cancel_window', section: 'Hours and policies', kind: 'choice', title: 'How late can a member cancel a class?',
    why: 'Today a member can cancel up to 15 minutes before class and keeps the credit.',
    options: ['15 minutes before class', '2 hours before class', '12 hours before class', OTHER],
  },
  {
    key: 'cancel_penalty', section: 'Hours and policies', kind: 'choice', title: 'What happens after a late cancel or no-show?',
    why: 'Nothing happens today; the credit is returned.',
    options: ['Nothing — keep it friendly', 'The class credit is used', OTHER],
  },
  {
    key: 'msg_checkin', section: 'First-class messages', kind: 'choice', title: 'Same day: a personal check-in',
    why: 'The text goes only to people who agreed to texts, and never during quiet hours; everyone gets the email. When someone texts back, you get an alert in the app and by email with their name and number. A reply to the email lands in your inbox.',
    preview: { templateKey: 'intro.class1_followup', when: 'About 2 hours after class' }, options: APPROVE, otherPrompt: 'What should change?',
  },
  {
    key: 'msg_recovery', section: 'First-class messages', kind: 'choice', title: 'Next day: two practice videos',
    why: 'Email only, with your Pressing Reset and Spidey videos. It does not assume they are sore, and it makes no health promises.',
    preview: { templateKey: 'intro.class1_recovery', when: 'About 36 hours after class' }, options: APPROVE, otherPrompt: 'What should change?',
  },
  {
    key: 'msg_rebook', section: 'First-class messages', kind: 'choice', title: 'Day three: an invitation back',
    why: 'Email only, with no fixed weekday. It is skipped if they have already booked again or become a paying member.',
    preview: { templateKey: 'intro.class1_nudge', when: 'About 72 hours after class' }, options: APPROVE, otherPrompt: 'What should change?',
  },
  {
    key: 'pilot_members', section: 'Try it in the studio', kind: 'text', title: 'Name 5–10 members to try the app first',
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

const SECTION_BY_NAME = new Map(CHECKLIST_SECTIONS.map(section => [section.name, section]));
/** 1–3 for David's steps, 0 for the owner team's follow-through. */
export const itemPhase = (item: ChecklistItem) => SECTION_BY_NAME.get(item.section)?.phase ?? 0;
export const DAVID_ITEMS = CHECKLIST_ITEMS.filter(item => itemPhase(item) > 0);
type DoneAnswer = Pick<ChecklistAnswer, 'item_key' | 'done'>;
export interface PhaseState { id: number; name: string; summary: string; done: number; total: number; complete: boolean; unlocked: boolean }

/** Where David is. A step opens when the one before it is finished; `reached` (the last step already announced) keeps
 * an opened step open if he later changes an earlier answer. */
export function phaseStates(answers: DoneAnswer[], reached = 0): PhaseState[] {
  const doneKeys = new Set(answers.filter(a => a.done).map(a => a.item_key));
  let open = true;
  return CHECKLIST_PHASES.map(phase => {
    const items = DAVID_ITEMS.filter(item => itemPhase(item) === phase.id);
    const done = items.filter(item => doneKeys.has(item.key)).length;
    const state = { ...phase, done, total: items.length, complete: done === items.length, unlocked: open || phase.id <= reached + 1 };
    open = open && state.complete;
    return state;
  });
}
/** The step to work on now: the first open one that is not finished. */
export const currentPhase = (phases: PhaseState[]) => phases.find(p => p.unlocked && !p.complete) ?? phases[phases.length - 1];
/** The last step finished with every step before it also finished (0 when step 1 is still open). */
export function finishedThrough(phases: PhaseState[]) { let through = 0; for (const p of phases) { if (!p.complete) break; through = p.id; } return through; }
/** David answers only items in a step that is open; the owner team answers only its own follow-through. */
export function canAnswer(item: ChecklistItem, phases: PhaseState[], actor: 'david' | 'team') {
  const phase = itemPhase(item);
  return actor === 'team' ? phase === 0 : phase > 0 && Boolean(phases[phase - 1]?.unlocked);
}

export function checklistProgress(answers: DoneAnswer[]) {
  const phases = phaseStates(answers);
  const done = phases.reduce((sum, p) => sum + p.done, 0);
  return { done, total: DAVID_ITEMS.length, complete: done === DAVID_ITEMS.length };
}

const HOURS: [string, string][] = [['hours_weekday', 'Weekday hours'], ['hours_saturday', 'Saturday hours'], ['hours_sunday', 'Sunday']];
/** The one reference copied onto every listing: fixed studio facts plus the hours David confirmed (blank until he answers). */
export function studioFacts(answers: Pick<ChecklistAnswer, 'item_key' | 'done' | 'choice' | 'note'>[]) {
  const byKey = new Map(answers.map(a => [a.item_key, a]));
  return [...listingCopy, ...HOURS.map(([key, label]) => {
    const answer = byKey.get(key);
    return { label, value: answer?.done ? (answer.choice === OTHER ? answer.note ?? '' : answer.choice ?? '') : '' };
  })];
}

/** A one-line, plain-text version of an answer for emails and the owner status page. */
export function answerSummary(item: ChecklistItem, answer?: Pick<ChecklistAnswer, 'done' | 'choice' | 'note'> | null): string {
  if (!answer) return 'Not started';
  if (item.kind === 'task') return answer.done ? `Done${answer.note ? ` — ${answer.note}` : ''}` : answer.note ? `Not done — ${answer.note}` : 'Not started';
  if (item.kind === 'text') return answer.note || 'Not started';
  if (!answer.choice) return 'Not started';
  return answer.choice === OTHER ? (answer.note ? `Other: ${answer.note}` : 'Other (no detail yet)') : `${answer.choice}${answer.note ? ` — ${answer.note}` : ''}`;
}

/** Presentation groups: basics stay together; directory tasks and message approvals appear one at a time. */
export function checklistGroups(items: ChecklistItem[], sections: { name: string; phase: number; intro: string }[], phaseId: number) {
  return sections.filter(s => s.phase === phaseId).flatMap(section => {
    const rows = items.filter(i => i.section === section.name);
    if (!rows.length) return [];
    return section.name === 'Listings' || section.name === 'First-class messages'
      ? rows.map(item => ({ key: item.key, title: item.title, intro: section.intro, items: [item] }))
      : [{ key: section.name, title: section.name, intro: section.intro, items: rows }];
  });
}
/** First unfinished group; all done leaves only review summaries, never a wall of completed content. */
export function nextChecklistGroup(groups: { key: string; items: ChecklistItem[] }[], answers: Pick<ChecklistAnswer, 'item_key' | 'done'>[]) {
  const done = new Set(answers.filter(a => a.done).map(a => a.item_key));
  return groups.find(g => g.items.some(i => !done.has(i.key)))?.key ?? null;
}
