import { describe, test, expect } from 'bun:test';
import { EDITORIAL_LENGTH, editorialArticleWordCount, editorialWords, compactEditorialDraft, editorialNewsletterHtml, editorialHtml, editorialEmailModules, finalizeEditorialDraft, normalizeEditorialPayload, normalizeEditorialSourceUrl, parseEditorialJson, type EditorialDraft, type EditorialVisual } from '../supabase/functions/_shared/editorialPolicy';

const draft = (overrides: Partial<EditorialDraft> = {}): EditorialDraft => ({
  title: 'A useful strength edition', seoTitle: 'A useful strength edition', excerpt: 'A practical edition.', angle: 'Educational',
  sections: [
    { heading: 'Start with position', paragraphs: ['Own the setup before adding speed.'] },
    { heading: 'Practice the skill', paragraphs: ['Use a crisp repeat and stop while the movement is clean.'] },
  ],
  newsletter: { subject: 'A useful strength edition', preheader: 'One practical cue.', heading: 'Start with position', paragraphs: ['A distinct newsletter adaptation.'] },
  floorFact: { text: '', source: '', sourceUrl: '' },
  research: { title: '', finding: '', citation: '', sourceUrl: '', takeaway: '' },
  infographic: { kind: 'none', title: '', caption: '', source: '', items: [] },
  checklist: [], mailbag: '', photoDirection: 'Authentic studio coaching.', checks: ['Owner review'], ...overrides,
});

describe('editorial draft safety', () => {
  test('article reading budgets are reduced by exactly 50 percent', () => {
    expect(EDITORIAL_LENGTH.article.min).toBe(450 / 2);
    expect(EDITORIAL_LENGTH.article.max).toBe(700 / 2);
    const sentence = 'Keep each movement controlled and choose a comfortable range today.';
    const value = draft({ sections: Array.from({ length: 8 }, () => ({ heading: 'Practice', paragraphs: Array(8).fill(Array(10).fill(sentence).join(' ')) })) });
    expect(editorialArticleWordCount(value)).toBeGreaterThan(350);
    const shortened = compactEditorialDraft(value);
    expect(editorialArticleWordCount(shortened)).toBeLessThanOrEqual(350);
    expect(shortened.sections.length).toBeGreaterThan(0);
  });

  test('newsletter reading budgets are reduced by exactly 50 percent', () => {
    expect(EDITORIAL_LENGTH.newsletter.min).toBe(150 / 2);
    expect(EDITORIAL_LENGTH.newsletter.max).toBe(220 / 2);
    const value = compactEditorialDraft(draft({ newsletter: { subject: 'Practice', heading: 'Practice', preheader: 'One cue', paragraphs: Array(8).fill('Keep each movement controlled. '.repeat(30)) } }));
    expect(editorialWords(value.newsletter.paragraphs.join(' '))).toBeLessThanOrEqual(110);
    expect(editorialWords(value.newsletter.paragraphs.join(' '))).toBeGreaterThan(0);
  });

  test('shortening preserves sourced research wording and supplied chart numbers', () => {
    const value = draft({ research: { title: 'Practice', finding: 'Results apply only to the study population.', takeaway: 'Ask a coach about appropriate practice.', citation: 'Published source', sourceUrl: 'https://example.com/study' }, infographic: { kind: 'bars', title: 'Weekly visits', source: 'Owner figures', caption: '', items: [{ label: 'Studio', detail: 'Recorded visits.', value: 37, valueLabel: '37 visits' }] } });
    const shortened = compactEditorialDraft(value);
    expect(shortened.research.finding).toBe('Results apply only to the study population.');
    expect(shortened.research.sourceUrl).toBe('https://example.com/study');
    expect(shortened.infographic.items[0].value).toBe(37);
    expect(shortened.infographic.items[0].valueLabel).toBe('37 visits');
    expect(editorialNewsletterHtml(shortened)).not.toContain('37 visits');
    expect(editorialHtml(shortened)).toContain('37 visits');
  });

  test('newsletter keeps its prose within 110 words and leaves explanations in the article', () => {
    const value = draft({ newsletter: { subject: 'Practice', heading: 'Practice', preheader: 'One cue', paragraphs: Array(3).fill('Practice a controlled movement and ask a coach for feedback. '.repeat(8)) }, infographic: { kind: 'sequence', title: '', caption: '', source: '', items: [{ label: 'Set up', detail: 'Choose a comfortable stance.', value: -1, valueLabel: '' }, { label: 'Lower', detail: 'Move slowly and notice your position.', value: -1, valueLabel: '' }] }, mailbag: '' });
    const html = editorialNewsletterHtml(value);
    const visible = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\b\d+\./g, '');
    expect(editorialWords(visible)).toBeLessThanOrEqual(110);
    expect(html).not.toContain('Choose a comfortable stance.');
    expect(editorialHtml(value)).toContain('Choose a comfortable stance.');
  });

  test('infographic Markdown references become direct clickable source links', () => {
    const value = draft({ infographic: { kind: 'sequence', title: 'Practice', caption: '', source: 'Coaching guide [Original source](https://example.com/guide)', items: [{ label: 'Set up', detail: 'Choose a comfortable stance.', value: -1, valueLabel: '' }] } });
    for (const html of [editorialHtml(value), editorialEmailModules(value)]) {
      expect(html).toContain('href="https://example.com/guide"');
      expect(html).not.toContain('[Original source]');
    }
  });

  test('model content is escaped rather than executable article HTML', () => {
    const html = editorialHtml(draft({ sections: [{ heading: '<script>alert(1)</script>', paragraphs: ['<img src=x onerror=alert(1)>'] }] }));
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;script&gt;');
  });

  test('all structured module text is escaped in article and email renderers', () => {
    const value = draft({
      floorFact: { text: '<script>fact</script>', source: 'Journal <Unsafe>', sourceUrl: 'https://example.com/fact' },
      research: { title: '<img src=x>', finding: '<script>research</script>', citation: 'Study <One>', sourceUrl: 'https://example.com/study', takeaway: '<b>Do not inject</b>' },
      checklist: ['<svg onload=alert(1)>'], mailbag: '<script>mailbag</script>',
    });
    for (const html of [editorialHtml(value), editorialEmailModules(value)]) {
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<svg');
      expect(html).not.toContain('<img src=x>');
      expect(html).toContain('&lt;script&gt;');
    }
  });

  test('only https citation links are rendered', () => {
    const value = draft({ floorFact: { text: 'A sourced fact.', source: 'Unsafe source', sourceUrl: 'javascript:alert(1)' } });
    expect(editorialHtml(value)).not.toContain('javascript:');
    expect(editorialEmailModules(value)).not.toContain('href="javascript:');
    expect(editorialHtml(value)).toContain('Unsafe source');
  });

  test('numerical bars require a named source and preserve supplied values', () => {
    const items = [{ label: 'Three sessions', detail: '', value: 3, valueLabel: '3 sessions' }, { label: 'Two sessions', detail: '', value: 2, valueLabel: '2 sessions' }];
    const sourced = draft({ infographic: { kind: 'bars', title: 'Weekly rhythm', caption: '', source: 'Owner-supplied example', items } });
    const unsourced = draft({ infographic: { kind: 'bars', title: 'Weekly rhythm', caption: '', source: '', items } });
    expect(editorialHtml(sourced)).toContain('3 sessions');
    expect(editorialHtml(sourced)).toContain('width:100%');
    expect(editorialHtml(sourced)).toContain('Owner-supplied example');
    expect(editorialHtml(unsourced)).not.toContain('editorial-bar-track');
    expect(editorialEmailModules(unsourced)).not.toContain('height:7px;line-height:7px"><table');
  });

  test('supporting visual is inserted once with escaped metadata and safe URL', () => {
    const visual: EditorialVisual = { url: 'https://example.com/visual.webp', alt: 'Kettlebells <still life>', caption: 'A visual pause.' };
    const html = editorialHtml(draft(), visual);
    expect((html.match(/class="editorial-visual"/g) ?? []).length).toBe(1);
    expect(html).toContain('Kettlebells &lt;still life&gt;');
    expect(html).toContain('loading="lazy"');
    expect(editorialEmailModules(draft(), { ...visual, url: 'data:image/svg+xml,<svg/>' })).not.toContain('data:image');
  });

  test('reader question appears in both outputs without changing article sections', () => {
    const value = draft({ mailbag: 'What would you like David to explain next?' });
    expect(editorialHtml(value)).toContain('Your turn');
    expect(editorialEmailModules(value)).toContain('What would you like David to explain next?');
    expect(editorialHtml(value)).toContain('Own the setup before adding speed.');
  });

  test('Markdown source links become safe links instead of visible syntax', () => {
    const value = draft({ sections: [{ heading: 'Source', paragraphs: ['Read [the guideline](https://example.com/guide) and [unsafe](https://example.com/a<b>).'] }] });
    const html = editorialHtml(value);
    expect(html).toContain('<a href="https://example.com/guide"');
    expect(html).toContain('>the guideline</a>');
    expect(html).not.toContain('[the guideline]');
    expect(html).toContain('href="https://example.com/a%3Cb%3E"');
    expect(html).not.toContain('href="https://example.com/a<b>"');
  });

  test('scholarly URL variants become direct HTTPS links and unsafe protocols stay empty', () => {
    expect(normalizeEditorialSourceUrl('doi:10.1234/example.567')).toBe('https://doi.org/10.1234/example.567');
    expect(normalizeEditorialSourceUrl('doi.org/10.1234/example.567')).toBe('https://doi.org/10.1234/example.567');
    expect(normalizeEditorialSourceUrl('PMID: 12345678')).toBe('https://pubmed.ncbi.nlm.nih.gov/12345678/');
    expect(normalizeEditorialSourceUrl('[Paper](https://example.com/study).')).toBe('https://example.com/study');
    expect(normalizeEditorialSourceUrl('pubmed.ncbi.nlm.nih.gov/12345678/')).toBe('https://pubmed.ncbi.nlm.nih.gov/12345678/');
    expect(normalizeEditorialSourceUrl('http://example.com/study')).toBe('https://example.com/study');
    expect(normalizeEditorialSourceUrl('javascript:alert(1)')).toBe('');
  });

  test('source labels drop Markdown links and empty URL parentheses', () => {
    const normalized = normalizeEditorialPayload({
      ...draft(),
      floorFact: { text: 'A sourced fact.', source: 'Coach source ([acefitness.org](https://example.com/fact))', sourceUrl: 'https://example.com/fact' },
    });
    expect(normalized.draft.floorFact.source).toBe('Coach source (acefitness.org)');
    const html = editorialHtml(draft({ floorFact: { text: 'A sourced fact.', source: 'Source ([label](https://example.com/fact))', sourceUrl: 'https://example.com/fact' } }));
    expect(html).toContain('Source (label)</a>');
    expect(html).not.toContain('[label]');
  });

  test('fenced JSON and a wrapped draft are accepted without changing content', () => {
    const payload = parseEditorialJson(`Here is the edition:\n\`\`\`json\n${JSON.stringify({ draft: draft() })}\n\`\`\``);
    const normalized = normalizeEditorialPayload(payload);
    expect(normalized.draft.title).toBe('A useful strength edition');
    expect(normalized.repairs).toContain('root.draft.unwrapped');
  });

  test('oversized model arrays and text are clamped instead of rejecting the edition', () => {
    const normalized = normalizeEditorialPayload({
      ...draft({ title: 'T'.repeat(180) }),
      sections: Array.from({ length: 10 }, (_, section) => ({ heading: `Section ${section}`, paragraphs: Array.from({ length: 10 }, (_, paragraph) => `Paragraph ${paragraph}`) })),
      checklist: Array.from({ length: 9 }, (_, index) => `Cue ${index}`),
      infographic: { kind: 'bars', title: 'Rhythm', caption: '', source: 'Owner data', items: Array.from({ length: 10 }, (_, index) => ({ label: `Item ${index}`, detail: '', value: String(index + 1), valueLabel: `${index + 1}` })) },
    });
    expect(normalized.draft.title).toHaveLength(160);
    expect(normalized.draft.sections).toHaveLength(8);
    expect(normalized.draft.sections[0].paragraphs).toHaveLength(8);
    expect(normalized.draft.checklist).toHaveLength(6);
    expect(normalized.draft.infographic.items).toHaveLength(8);
    expect(normalized.draft.infographic.items[2].value).toBe(3);
    expect(normalized.repairs).toContain('sections.truncated');
    expect(normalized.repairs).toContain('checklist.truncated');
  });

  test('incomplete sourced modules are omitted with an explicit owner check', () => {
    const finalized = finalizeEditorialDraft(draft({
      floorFact: { text: 'Unsupported fact', source: '', sourceUrl: '' },
      research: { title: 'Study', finding: 'Unsupported finding', citation: '', sourceUrl: '', takeaway: '' },
      infographic: { kind: 'bars', title: 'Guess', caption: '', source: '', items: [{ label: 'Guess', detail: '', value: 50, valueLabel: '50%' }] },
    }));
    expect(finalized.floorFact.text).toBe('');
    expect(finalized.research.finding).toBe('');
    expect(finalized.infographic.kind).toBe('none');
    expect(finalized.checks.some(check => check.includes('floor fact'))).toBe(true);
    expect(finalized.checks.some(check => check.includes('research capsule'))).toBe(true);
    expect(finalized.checks.some(check => check.includes('Numerical bars'))).toBe(true);
  });
});
