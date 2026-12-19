/** What is built, what is switched off until launch and what is waiting on a person. Edited by hand when status changes; live numbers on the Status page come from the database. */
export type FeatureStatus = 'ready' | 'held' | 'person';
export interface StatusFeature { name: string; status: FeatureStatus; summary: string; detail: string; who?: 'David' | 'Margery'; next?: string }
export interface StatusArea { name: string; summary: string; features: StatusFeature[] }

export const STATUS_LABEL: Record<FeatureStatus, string> = { ready: 'Working', held: 'Off until launch', person: 'Needs a person' };

export const STATUS_AREAS: StatusArea[] = [
  {
    name: 'Public website', summary: 'What visitors and Google see at drake.fitness.',
    features: [
      { name: 'Pages and local search pages', status: 'ready', summary: 'Home, classes, coaching, pricing, schedule, about, FAQ and the Charleston search pages.', detail: 'Titles, descriptions, share previews and the site map were aligned in the last search review. Studio hours are still published three different ways until David confirms them.' },
      { name: 'Free 2-class intro page', status: 'ready', summary: 'The main sign-up page for new people, linked from Google and Instagram.', detail: 'Rewritten for West Ashley searches with a first-visit FAQ. Changes reach Google only after the site is published.' },
      { name: 'Contact form and spam filter', status: 'ready', summary: 'Real inquiries email David at once; sales pitches are set aside quietly.', detail: 'Filters on speed, links and sales wording. Set-aside messages stay in Needs attention → Spam and can be restored. The chat assistant’s lead capture is not filtered yet.' },
      { name: 'Chat assistant', status: 'ready', summary: 'Answers common questions and passes on leads.', detail: 'Reads only the studio facts saved for it. Its contact email was corrected to david@drake.fitness.' },
      { name: 'Insights articles', status: 'ready', summary: 'Published articles with their own share previews.', detail: 'New editions appear only after David approves them.' },
    ],
  },
  {
    name: 'Member app', summary: 'What a member uses on their phone.',
    features: [
      { name: 'Sign-in and account emails', status: 'ready', summary: 'Six branded account emails: confirm, reset password, sign-in link, invite, email change, security code.', detail: 'Designed and switched on. Layout was checked on desktop and phone sizes; delivery to a real inbox has not been tested yet.' },
      { name: 'Waiver and agreements', status: 'ready', summary: 'A drawn signature is required before booking or buying.', detail: 'Each signed copy is frozen with its version and time, so later edits never rewrite it.' },
      { name: 'Booking, waitlist and class sizes', status: 'held', summary: 'Built for 12 in studio and 10 on Zoom, with automatic waitlist promotion.', detail: 'The public schedule still follows PunchPass. Spots already taken in PunchPass are counted so nobody is double-booked. Switches over in Schedule once the pilot is verified.', next: 'Run the pilot, then switch the schedule source.' },
      { name: 'Memberships, credits and checkout', status: 'held', summary: 'Plans, class packs, holds, plan changes and receipts.', detail: 'Works in test mode only: every payment so far is a test, not a sale. Carried-over members start billing on their existing renewal date so nobody pays twice.', next: 'Needs the live Stripe connection.' },
      { name: 'Videos, workouts and challenges', status: 'ready', summary: 'On-demand videos by plan, workout history, free member challenges, milestones and weekly streaks.', detail: 'Milestones at 5, 25, 50, 100 and every 50 after. Past PunchPass visits are counted. No leaderboards.' },
    ],
  },
  {
    name: 'Coach tools', summary: 'What a coach uses before and during class.',
    features: [
      { name: 'Today, rosters and check-in', status: 'ready', summary: 'Class list, roster with first-class and health heads-up, check-in.', detail: 'Studio and Zoom versions of the same class show as one card. During the transition a roster can list fewer names than the spots shown as taken, because PunchPass bookings have no names here.' },
      { name: 'Workout builder', status: 'ready', summary: 'Rounds, complexes, ladders and warm-ups, with AI help to draft or change a workout.', detail: 'Published workouts are frozen so class history never changes. Drafting from pasted slides has not been verified.' },
      { name: 'Studio screen', status: 'ready', summary: 'Big-screen timer with coach-led or self-paced mode and live adjustments.', detail: 'P switches pacing, C opens the coaching shelf, Esc closes it. Live changes affect only that class.', who: 'David', next: 'One run-through on the studio TV (on David’s checklist).' },
    ],
  },
  {
    name: 'Owner tools', summary: 'What David and the owner team use to run the studio.',
    features: [
      { name: 'Today and Needs attention', status: 'ready', summary: 'Classes, studio overview and anything that needs a decision.', detail: 'Inquiries can be marked handled, spam or ignored, with Undo.' },
      { name: 'Studio Pulse reports', status: 'ready', summary: 'Attendance by week and month from the PunchPass export.', detail: 'Uses the last uploaded export. Prices, capacity and subscription history are not in that export, so they are shown as unavailable rather than estimated.' },
      { name: 'Members and current clients', status: 'ready', summary: 'Everyone with a current pass or membership, with expiry and transfer status.', detail: '505 past members and 12,020 visits are loaded for history. 42 transfers and 594 return-campaign contacts are staged. Nobody has been contacted.' },
      { name: 'Launch and migration', status: 'ready', summary: 'Import, pilot group, test accounts and a live readiness list.', detail: 'Importing never creates a membership or a charge.' },
    ],
  },
  {
    name: 'Marketing studio', summary: 'Tools that make content. Nothing here posts or sends by itself.',
    features: [
      { name: 'Social graphics', status: 'ready', summary: 'Branded graphics from real studio photos, exported as images.', detail: 'Natural and Cinematic photo finishes only.' },
      { name: 'Video studio', status: 'ready', summary: 'Reels from studio footage with titles, workout cues and a closing card.', detail: 'Export was checked in Chrome. Export in Safari has not been checked.' },
      { name: 'Campaign kits', status: 'ready', summary: '“We’ve moved” and the 2-class intro, with copy, tracked links and exports.', detail: 'Drafts and downloads only. Posting and ads are done by hand.' },
      { name: 'Weekly article and newsletter', status: 'ready', summary: 'A draft every Tuesday; goes live Thursday only if David approves.', detail: 'Approving publishes the article on the site. It does not email members.' },
      { name: 'Facebook and Instagram ads account', status: 'person', who: 'Margery', summary: 'Not connected.', detail: 'Meta’s setup stops at a WhatsApp step the studio does not use.', next: 'Reconnect and skip WhatsApp when asked.' },
      { name: 'Google Ads account', status: 'person', who: 'Margery', summary: 'Not connected.', detail: 'The connection was started but not finished.', next: 'Finish connecting from chat.' },
    ],
  },
  {
    name: 'Messages to members', summary: 'Emails and texts. All member messages are held until launch.',
    features: [
      { name: 'Emails and sequences', status: 'held', summary: 'Saved and scheduled, but only staff and test accounts receive anything.', detail: 'The full list is under Campaigns below and is edited in Messaging. Quiet hours are 9 PM to 8 AM Eastern.', next: 'Release the hold when the pilot starts.' },
      { name: 'Text messages', status: 'held', summary: 'Four short service texts. No marketing texts, no routine reminders.', detail: 'The studio number is registered and a test text was delivered. At most one non-urgent text per member per week, and only to people who agreed to texts.', next: 'David approves the first-class text wording.' },
      { name: 'Owner alerts and weekly summary', status: 'ready', summary: 'New inquiries by email at once; a studio summary every Monday at 8 AM.', detail: 'These go to the owner, so the member hold does not affect them.' },
    ],
  },
  {
    name: 'Payments', summary: 'Built and tested in test mode. Not yet taking real money.',
    features: [
      { name: 'Live Stripe connection', status: 'person', who: 'David', summary: 'Needs one invitation from David’s Stripe account.', detail: 'PunchPass keeps charging members until each one moves over. Cards cannot be copied across, so each member adds a card once.', next: 'David invites Margery as a Developer (on his checklist).' },
      { name: 'Late-cancel rule', status: 'person', who: 'David', summary: 'Not decided. Today a cancel returns the credit.', detail: 'The switch exists in Membership Settings once the rule is chosen.', next: 'David picks the window (on his checklist).' },
    ],
  },
  {
    name: 'Listings outside the site', summary: 'Places people find the studio that we cannot edit from here.',
    features: [
      { name: 'Google Business Profile', status: 'ready', summary: 'Pin and photos confirmed at 95 Tall Oak Ave, Suite 102.', detail: 'Confirmed by the owner team; it could not be checked from inside the app.' },
      { name: 'Yelp, Bing, Apple Maps and ClassPass', status: 'person', who: 'David', summary: 'Still need the new address.', detail: 'Only David can sign in to these.', next: 'On David’s checklist, each with a link and steps.' },
    ],
  },
];

export function statusCounts(areas: StatusArea[] = STATUS_AREAS) {
  const counts: Record<FeatureStatus, number> = { ready: 0, held: 0, person: 0 };
  for (const area of areas) for (const feature of area.features) counts[feature.status] += 1;
  return counts;
}
