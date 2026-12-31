import { describe, it, expect } from 'bun:test';
import { voiceIssues, keepEvidence, keepChartData } from '../supabase/functions/_shared/editorialVoice';
import { editorialHtml, editorialNewsletterHtml, compactEditorialDraft, normalizeEditorialPayload, type EditorialDraft } from '../supabase/functions/_shared/editorialPolicy';
import { planWeek, TOPICS } from '../supabase/functions/editorial-approval/schedule';

const draft = (o: Partial<EditorialDraft> = {}): EditorialDraft => ({
  title: 'Close the car door with your hips', seoTitle: '', excerpt: 'You already know this move.', angle: '',
  sections: [{ heading: 'You know the one', paragraphs: ['Both arms full, one hip, door shut.'] }],
  newsletter: { subject: 'You did a hinge today', preheader: 'Probably in a parking lot.', heading: 'Hips first', paragraphs: ['Both arms full, one hip, door shut.'] },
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
  it('shows the study limit beside the source, and next up in both formats', () => {
    const value = draft({ research, nextUp: 'What your grip knows before you do.' });
    expect(editorialHtml(value)).toContain('Izumi 2015</a> · Observational study of walkers');
    expect(editorialHtml(value)).toContain('What your grip knows');
    expect(editorialNewsletterHtml(value)).toContain('What your grip knows');
  });
  it('keeps a slightly long cue and a full short note instead of deleting them', () => {
    const cue = 'Set the bell down before your grip decides to do it for you';
    expect(compactEditorialDraft(draft({ checklist: [cue] })).checklist).toEqual([cue]);
    const text = `${'word '.repeat(34)}end.`;
    const html = editorialNewsletterHtml(draft({ newsletter: { subject: '', preheader: '', heading: '', paragraphs: [text, text] }, checklist: Array(3).fill('one two three four five six seven eight nine ten'), nextUp: 'Your grip quits first.' }));
    expect((html.match(/end\./g) ?? []).length).toBe(2);
  });
});
describe('topic plan', () => {
  it('keeps the promise made in Next up and never repeats until the bank is used', () => {
    const used: string[] = []; let promised: string | undefined;
    for (let week = 0; week < 20; week++) {
      const plan = planWeek(new Date(Date.UTC(2027, 0, 5 + week * 7, 12)), used, promised);
      if (promised) expect(plan.topic).toBe(promised);
      expect(used).not.toContain(plan.topic);
      expect(plan.nextTopic).not.toBe(plan.topic);
      used.unshift(plan.topic); promised = plan.nextTopic;
    }
  });
  it('keeps seasonal ideas in season', () => {
    const july = planWeek(new Date('2027-07-06T12:00:00Z'), TOPICS.filter(t => !t.months).map(t => t.topic));
    expect(july.topic).toContain('Lowcountry heat');
  });
});
