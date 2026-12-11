import { PRICING, buildPunchPassUrl } from '@/data/pricing';
import { STUDIO_LOCATION } from '@/data/studioLocation';
import { packageDesign, type IncomingPost } from './packageDesign';

export type CampaignId = 'studio-move' | 'free-intro';
export type CampaignChannel = 'instagram' | 'facebook' | 'story' | 'google' | 'email' | 'ads';
export interface CampaignCreative extends IncomingPost { id: string; photoIndex: number; designRevision: number }
export interface CampaignKit {
  id: CampaignId;
  name: string;
  goal: string;
  audience: string;
  cadence: string;
  offer: typeof PRICING.introExperience;
  creatives: CampaignCreative[];
  copy: Record<CampaignChannel, string>;
}

export const CAMPAIGN_CHANNELS: { id: CampaignChannel; label: string }[] = [
  { id: 'instagram', label: 'Instagram' }, { id: 'facebook', label: 'Facebook' },
  { id: 'story', label: 'Stories / Threads' }, { id: 'google', label: 'Google Business Profile' },
  { id: 'email', label: 'Email draft' }, { id: 'ads', label: 'Meta ad brief' },
];

/** Canonical public landing pages only. Checkout still follows the current public cutover policy. */
export function campaignLink(id: CampaignId, channel: CampaignChannel, content = 'main'): string {
  const source = channel === 'google' ? 'google' : channel === 'ads' ? 'meta' : channel === 'story' ? 'instagram' : channel;
  return buildPunchPassUrl('https://www.drake.fitness/intro', content, id, source, channel === 'ads' ? 'paid_social' : channel === 'email' ? 'email' : 'organic');
}

function creative(id: string, goal: string, index: number, headline: string, detail: string, cta: string, photoIndex: number): CampaignCreative {
  const design = packageDesign(goal, index);
  return { id, headline, detail, cta, photoIndex, designRevision: index, suggested_template: design.template, presetId: design.presetId, treatment: design.treatment };
}

export function createMoveKit(): CampaignKit {
  const address = STUDIO_LOCATION.streetAddress;
  return {
    id: 'studio-move', name: "We've moved", goal: 'Introduce the expanded studio and turn local interest into intro bookings.', offer: PRICING.introExperience,
    audience: 'Local prospects; past members only with confirmed marketing permission.',
    cadence: 'Suggested 3-week burst: announcement → same small classes → come try it.',
    creatives: [
      creative('new-chapter', 'awareness', 0, "WE'VE MOVED", 'Three times the space. The same small-class coaching.', 'COME SEE US', 19),
      creative('small-classes', 'awareness', 1, 'MORE ROOM. SAME FOCUS.', 'Our space has tripled. Classes stay small at 8–12 people.', 'SMALL GROUPS', 4),
      creative('come-try', 'awareness', 2, 'YOUR NEXT CHAPTER', `${PRICING.introExperience.classes} free classes. Strength and mobility in Avondale.`, 'TRY TWO CLASSES', 8),
    ],
    copy: {
      instagram: `We've moved—but we're still in the Avondale area.\n\nFind Drake Fitness at ${address}, Charleston. Our studio space has tripled, while classes stay small at 8–12 people. More room to move. The same personal attention.\n\nNew here? Try ${PRICING.introExperience.classes} classes free. Sign up and show up.\n\nLink in bio.\n#DrakeFitness #Avondale #WestAshley #CharlestonFitness`,
      facebook: `A new chapter for Drake Fitness: our studio space has tripled.\n\nWe're at ${address}, Charleston, still in the Avondale commercial area. Classes remain small at 8–12 people, with hands-on strength and mobility coaching.\n\nCome see the space. New to Drake? Your ${PRICING.introExperience.classes}-class intro is free. Sign up and show up.`,
      story: `We've moved. Three times the space. Still small classes.\n${address} · Avondale\nTry ${PRICING.introExperience.classes} classes free.\nStory: add a link sticker. Threads: use the campaign link.`,
      google: `Drake Fitness has moved to ${address}, Charleston, SC ${STUDIO_LOCATION.postalCode}, in the Avondale area of West Ashley. Our studio space has tripled, while classes remain small at 8–12 people. Join us for kettlebell strength and mobility coaching. New visitors can try the ${PRICING.introExperience.label} free. Sign up and show up.`,
      email: `Subject: We've moved. Come see your new Drake Fitness space.\n\nHi,\n\nOur studio space has tripled, and we're still right here in the Avondale area—now at ${address}.\n\nWhat hasn't changed: small classes of 8–12 people and personal attention to how you move.\n\nIf it's been a while, I'd love to welcome you back. If you're new, start with ${PRICING.introExperience.classes} free classes.\n\nDavid\nDrake Fitness`,
      ads: `Objective: local intro bookings.\nHeadline: We've moved. Come try Drake Fitness.\nPrimary text: Three times the space. Small classes of 8–12. Kettlebell strength and mobility in Avondale. Start with ${PRICING.introExperience.classes} free classes.\nCTA: Sign up.\nSuggested audience: nearby adults around the verified studio location; test a 3–5 mile radius rather than assuming one age or gender.\nBudget and dates: owner approval required.\nUse as a temporary creative within the intro acquisition campaign, not a competing offer.`,
    },
  };
}

export function createIntroKit(): CampaignKit {
  const intro = PRICING.introExperience;
  return {
    id: 'free-intro', name: intro.label, goal: 'Keep one clear, evergreen path from first visit to a booked intro.', offer: intro,
    audience: 'New local visitors; existing members are not the intro audience.',
    cadence: 'Always-on acquisition. Rotate these three creative angles; review bookings before increasing spend.',
    creatives: [
      creative('two-free', 'conversion', 0, '2 CLASSES. YOUR START.', 'Strength and mobility coaching. Your first two classes are free.', 'TRY TWO FREE', 8),
      creative('show-up', 'conversion', 1, 'SIGN UP AND SHOW UP', 'Small-group coaching in Avondale. Start at your own level.', 'START FREE', 4),
      creative('move-better', 'conversion', 2, 'MOVE BETTER. LIVE STRONGER.', 'Kettlebell strength and mobility. Two classes to find your rhythm.', 'YOUR FREE INTRO', 11),
    ],
    copy: {
      instagram: `Your first step doesn't need to be a big one.\n\nTry ${intro.classes} classes free at Drake Fitness. Small-group kettlebell strength and mobility coaching in Avondale, Charleston.\n\n${intro.description}. Start at your own level. Sign up and show up.\n\nLink in bio.\n#DrakeFitness #WestAshley #Avondale #CharlestonFitness`,
      facebook: `Move better. Live stronger. Start with ${intro.classes} free classes.\n\nThe ${intro.label} gives you ${intro.description.toLowerCase()}. Get hands-on strength and mobility coaching at ${STUDIO_LOCATION.streetAddress}, Charleston.\n\nSign up and show up.`,
      story: `${intro.classes} classes. $${intro.price}.\nSmall-group strength + mobility in Avondale.\nSign up and show up.\nStory: add a link sticker. Threads: use the campaign link.`,
      google: `Try ${intro.classes} free classes at Drake Fitness in Avondale, West Ashley. The ${intro.label} includes ${intro.description.toLowerCase()}. Join small-group kettlebell strength and mobility classes at ${STUDIO_LOCATION.streetAddress}, Charleston, SC ${STUDIO_LOCATION.postalCode}. Start at your own level. Sign up and show up.`,
      email: `Subject: Your first two classes at Drake Fitness are free\n\nHi,\n\nIf you've been thinking about getting started, here's a simple first step: ${intro.classes} free classes over ${intro.duration.toLowerCase()}.\n\nWe'll coach you through kettlebell strength and mobility in a small group. You don't need to have it all figured out before you arrive.\n\nWe're at ${STUDIO_LOCATION.streetAddress}, in Avondale.\n\nSign up and show up.\n\nDavid\nDrake Fitness`,
      ads: `Objective: intro bookings.\nHeadlines: Try two classes free / Sign up and show up / Move better. Live stronger.\nPrimary text: ${intro.description}. Small-group kettlebell strength and mobility coaching in Avondale, Charleston.\nCTA: Sign up.\nSuggested audience: nearby adults around the verified studio address. Test broad local targeting before adding narrow interests.\nBudget and dates: owner approval required.\nKeep the first-month ${intro.upsell.discount} offer ($${intro.upsell.price}, normally $${intro.upsell.originalPrice}) in the follow-up after the intro—not a competing cold offer. Eligibility: ${intro.upsell.window}.`,
    },
  };
}

export function campaignText(kit: CampaignKit): string {
  return `${kit.name}\n\nGoal: ${kit.goal}\nAudience: ${kit.audience}\nCadence: ${kit.cadence}\n\nDRAFT ONLY — No publication, enrollment or sending. Confirm photo accuracy and marketing permission before use.\n\n` + CAMPAIGN_CHANNELS.map(channel => `${channel.label}\n${kit.copy[channel.id]}\n\nCampaign link: ${campaignLink(kit.id, channel.id)}\n`).join('\n---\n\n');
}