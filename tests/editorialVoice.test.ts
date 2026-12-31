import { describe, it, expect } from 'bun:test';
import { voiceIssues, pitchIssues, keepEvidence, keepChartData } from '../supabase/functions/_shared/editorialVoice';
import { editorialHtml, editorialNewsletterHtml, compactEditorialDraft, normalizeEditorialPayload, type EditorialDraft } from '../supabase/functions/_shared/editorialPolicy';
import { isEditionWeek, nextPublishDate, planNext, planPitches, TOPICS } from '../supabase/functions/editorial-approval/schedule';

const draft = (o: Partial<EditorialDraft> = {}): EditorialDraft => ({
  title: 'Close the car door with your hips', seoTitle: '', excerpt: 'You already know this move.', angle: '',
  sections: [{ heading: 'You know the one', paragraphs: ['Both arms full, one hip, door shut.'] }],
  newsletter: { subject: 'You did a hinge today', preheader: 'Probably in a parking lot.', heading: 'Close the car door with your hips', paragraphs: ['Both arms full, one hip, door shut.'] },
  floorFact: { text: '', source: '', sourceUrl: '' }, research: { title: '', finding: '', citation: '', sourceUrl: '', takeaway: '' },
  infographic: { kind: 'none', title: '', caption: '', source: '', items: [] }, checklist: [], mailbag: '', photoDirection: '', checks: [], ...o,
});
const research = { title: 'Walking', finding: 'Closer groups showed up more.', citation: 'Izumi 2015', sourceUrl: 'https://example.com/a', takeaway: 'Say hello.', note: 'Observational study of walkers' };

describe('Drake voice checks', () => {
  it('passes warm copy and flags hedges, hype, promises and invented quotes', () => {
    expect(voiceIssues(draft())).toEqual([]);
    const flagged = (text: string) => voiceIssues(draft({ sections: [{ heading: 'A', paragraphs: ['Both arms full.', text] }] })).join();
    expect(flagged('Try it; results will vary.')).toContain('hedge');
    expect(flagged('Unlock your strength.')).toContain('Banned');
    expect(flagged('This prevents injuries.')).toContain('promise');
    expect(flagged('David says to slow down.')).toContain('attributed');
  });
  it('flags a studio-fact opening', () => expect(voiceIssues(draft({ sections: [{ heading: 'A', paragraphs: ['Drake Fitness classes stay at 8–12 people.'] }] })).join()).toContain('studio fact'));
});
describe('second read cannot change evidence', () => {
  it('keeps the finding, citation and link but allows removal', () => {
    const edited = keepEvidence(draft({ research }), draft({ research: { ...research, finding: 'Groups guarantee attendance.', sourceUrl: 'https://made-up.example' } }));
    expect(edited.research.finding).toBe(research.finding);
    expect(edited.research.sourceUrl).toBe(research.sourceUrl);
    expect(keepEvidence(draft({ research }), draft()).research.finding).toBe('');
  });
  it('never lets a rewrite introduce chart numbers', () => {
    const bars: EditorialDraft['infographic'] = { kind: 'bars', title: '', caption: '', source: 'x', items: [{ label: 'a', detail: '', value: 90, valueLabel: '90%' }] };
    expect(keepChartData(draft(), draft({ infographic: bars })).infographic.kind).toBe('none');
  });
});
describe('reading experience', () => {
  it('drops web-search link syntax from the research sentence', () => {
    const raw = draft({ research: { ...research, finding: 'Closer groups showed up more. ([pubmed.gov](https://pubmed.gov/1/))' } });
    expect(normalizeEditorialPayload(raw).draft.research.finding).toBe('Closer groups showed up more.');
  });
  it('keeps the study limit and next-up promise in the article, not the email', () => {
    const value = draft({ research, nextUp: 'What your grip knows before you do.' });
    expect(editorialHtml(value)).toContain('Izumi 2015</a> · Observational study of walkers');
    expect(editorialHtml(value)).toContain('What your grip knows');
    expect(editorialNewsletterHtml(value)).not.toContain('What your grip knows');
  });
  it('keeps a slightly long cue and a full short note instead of deleting them', () => {
    const cue = 'Set the bell down before your grip decides to do it for you';
    expect(compactEditorialDraft(draft({ checklist: [cue] })).checklist).toEqual([cue]);
    const text = `${'word '.repeat(34)}end.`;
    const html = editorialNewsletterHtml(draft({ newsletter: { subject: '', preheader: '', heading: '', paragraphs: [text, text] }, checklist: Array(3).fill('one two three four five six seven eight nine ten'), nextUp: 'Your grip quits first.' }));
    expect((html.match(/end\./g) ?? []).length).toBe(2);
  });
});
describe('edition ideas', () => {
  it('offers three different angles and always one that keeps the last promise', () => {
    const used: string[] = []; const seen: string[] = []; let promised: string | undefined;
    for (let round = 0; round < 8; round++) {
      const now = new Date(Date.UTC(2027, 0, 12 + round * 14, 12));
      const ideas = planPitches(now, used, seen, promised);
      expect(new Set(ideas.map(idea => idea.angle)).size).toBe(3);
      ideas.forEach(idea => expect(used).not.toContain(idea.topic));
      expect(ideas.filter(idea => idea.promised).map(idea => idea.topic)).toEqual(promised ? [promised] : []);
      seen.unshift(...ideas.map(idea => idea.topic));
      const pick = ideas[round % 3].topic;
      used.unshift(pick); seen.unshift(pick);
      promised = planNext(now, used, seen, pick);
      expect(promised).not.toBe(pick);
    }
  });
  it('rests passed-over ideas instead of repeating them next round', () => {
    const now = new Date('2027-01-12T12:00:00Z');
    const first = planPitches(now, [], []).map(idea => idea.topic);
    planPitches(now, [first[0]], first).forEach(idea => expect(first).not.toContain(idea.topic));
  });
  it('keeps seasonal ideas in season', () => {
    const july = planPitches(new Date('2027-07-06T12:00:00Z'), [], TOPICS.filter(t => !t.months).map(t => t.topic));
    expect(july[0].topic).toContain('Lowcountry heat');
  });
  it('flags hype in a pitch', () => {
    expect(pitchIssues({ title: 'Heavy bags, light hands', subject: 'The bag is slipping', hook: 'Ten steps from the door, the bag starts to slide.' })).toEqual([]);
    expect(pitchIssues({ title: 'Unlock your grip', subject: 'Grip', hook: 'Ten steps from the door.' }).join()).toContain('Banned');
  });
});
describe('every other week', () => {
  it('runs on alternate Tuesdays after Dec 29', () => {
    expect(['2027-01-05', '2027-01-12', '2027-01-19', '2027-01-26'].map(day => isEditionWeek(new Date(`${day}T11:00:00Z`)))).toEqual([false, true, false, true]);
  });
  it('keeps two weeks between published editions', () => {
    expect(nextPublishDate(new Date('2027-01-12T15:00:00Z'), ['2027-01-07'])).toBe('2027-01-21');
    expect(nextPublishDate(new Date('2027-01-12T15:00:00Z'), ['2026-12-31'])).toBe('2027-01-14');
  });
});

describe('clarity-first newsletter', () => {
  it('aligns the email heading with the article title', () => {
    const value = draft();
    value.newsletter.heading = 'Save a little space';
    expect(voiceIssues(value).join()).toContain('heading must match');
    expect(compactEditorialDraft(value).newsletter.heading).toBe(value.title);
  });
  it('allows a clear subject to repeat the title', () => {
    const value = draft(); value.newsletter.subject = value.title;
    expect(voiceIssues(value)).toEqual([]);
  });
  it('flags withholding the answer instead of giving advice', () => {
    const value = draft(); value.newsletter.paragraphs = ["There’s a way to keep a crowded week from becoming a restart."];
    expect(voiceIssues(value).join()).toContain('withholds the answer');
  });
  it('keeps a connected 100-word note without appending competing asks', () => {
    const value = draft({ checklist: ['Put a backup class in your calendar.'], mailbag: 'What interrupts your week?', nextUp: 'What soreness means.' });
    value.newsletter.paragraphs = [Array(10).fill('Choose two class days that fit your ordinary working week.').join(' ')];
    const html = editorialNewsletterHtml(value);
    expect((html.match(/ordinary working week/g) ?? []).length).toBe(10);
    expect(html).not.toContain('What interrupts'); expect(html).not.toContain('What soreness');
    expect(html).not.toContain('backup class');
    expect(editorialHtml(value)).toContain('backup class');
  });
});

it('does not silently cut the final takeaway from a newsletter paragraph over forty words', () => {
  const value = draft();
  const paragraph = Array(5).fill('Choose class days that fit your ordinary working week.').join(' ') + ' After a miss, return without guilt.';
  value.newsletter.paragraphs = [paragraph];
  expect(compactEditorialDraft(value).newsletter.paragraphs).toEqual([paragraph]);
});
