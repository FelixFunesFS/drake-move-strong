import { describe, test, expect } from 'bun:test';
import { editorialHtml, editorialEmailModules, type EditorialDraft, type EditorialVisual } from '../supabase/functions/generate-editorial/policy';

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
    expect(editorialHtml(value)).toContain('Next edition mailbag');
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
});
