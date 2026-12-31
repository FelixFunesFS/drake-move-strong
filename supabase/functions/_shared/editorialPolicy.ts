export const EDITORIAL_ANGLES = ['educational', 'longevity', 'nutrition', 'community', 'seasonal', 'mailbag'] as const;
export const EDITORIAL_FEATURES = ['fact', 'research', 'infographic', 'checklist', 'mailbag'] as const;

export const EDITORIAL_LENGTH = { article: { min: 225, max: 350 }, newsletter: { min: 75, max: 110 } } as const;
export const editorialWords = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

export interface EditorialVisual { url: string; alt: string; caption: string }
export interface EditorialDraft {
  title: string; seoTitle: string; excerpt: string; angle: string;
  quickTakeaways?: string[];
  sections: { heading: string; paragraphs: string[] }[];
  newsletter: { subject: string; preheader: string; heading: string; paragraphs: string[] };
  floorFact: { text: string; source: string; sourceUrl: string };
  research: { title: string; finding: string; citation: string; sourceUrl: string; takeaway: string; /** Study limit, shown quietly beside the source. */ note?: string };
  infographic: {
    kind: 'none' | 'comparison' | 'sequence' | 'bars'; title: string; caption: string; source: string;
    items: { label: string; detail: string; value: number; valueLabel: string }[];
  };
  checklist: string[];
  mailbag: string;
  /** One honest line opening a loop to the next planned topic. */
  nextUp?: string;
  photoDirection: string; checks: string[];
}
type UnknownRecord = Record<string, unknown>;
const asRecord = (value: unknown): UnknownRecord => value && typeof value === 'object' && !Array.isArray(value) ? value as UnknownRecord : {};
const asArray = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

function boundedText(value: unknown, limit: number, path: string, repairs: string[]): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (trimmed.length > limit) repairs.push(`${path}.truncated`);
  return trimmed.slice(0, limit);
}
function boundedStrings(value: unknown, itemLimit: number, textLimit: number, path: string, repairs: string[]): string[] {
  const input = asArray(value);
  if (input.length > itemLimit) repairs.push(`${path}.truncated`);
  return input.slice(0, itemLimit).map((item, index) => boundedText(item, textLimit, `${path}.${index}`, repairs)).filter(Boolean);
}
const cleanSourceLabel = (value: string) => value.replace(/\[([^\]]+)\]\(https?:\/\/[^)\s]+\)/g, '$1').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ').trim();
const boundedSourceText = (value: unknown, limit: number, path: string, repairs: string[]) => cleanSourceLabel(boundedText(value, limit, path, repairs));

/** Web search appends inline citations to prose; the structured source already carries the link. */
const withoutInlineCitations = (text: string) => text.replace(/\s*\(\s*\[[^\]]+\]\(https?:\/\/[^)\s]+\)\s*\)/g, '').trim();

/** Convert common scholarly reference formats into safe, directly clickable citations. */
export function normalizeEditorialSourceUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  let raw = value.trim().replace(/[.,;]+$/g, '').replace(/^\[([^\]]*)\]\((.+)\)$/, '$2').replace(/^<|>$/g, '').trim();
  const pmid = raw.match(/^(?:PMID:\s*)(\d{1,9})$/i);
  if (pmid) raw = `https://pubmed.ncbi.nlm.nih.gov/${pmid[1]}/`;
  const doi = raw.match(/^(?:doi:\s*)?(10\.\d{4,9}\/\S+)$/i);
  if (doi) raw = `https://doi.org/${doi[1]}`;
  raw = raw.replace(/[.,;]+$/g, '');
  if (raw.startsWith('//')) raw = `https:${raw}`;
  if (/^http:\/\//i.test(raw)) raw = raw.replace(/^http:/i, 'https:');
  if (!/^https:\/\//i.test(raw) && /^(?:www\.)?[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?::\d+)?(?:[/?#]|$)/i.test(raw)) raw = `https://${raw}`;
  if (raw.length > 2000) return '';
  try {
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password) return '';
    return url.toString();
  } catch { return ''; }
}

/** Accept harmless model formatting variations while preserving strict validation for the actual article. */
export function normalizeEditorialPayload(input: unknown): { draft: EditorialDraft; repairs: string[] } {
  const repairs: string[] = [];
  let root = asRecord(input);
  if (!root.title) {
    for (const key of ['draft', 'edition', 'output']) {
      if (Object.keys(asRecord(root[key])).length) { root = asRecord(root[key]); repairs.push(`root.${key}.unwrapped`); break; }
    }
  }
  const rawSections = asArray(root.sections);
  if (rawSections.length > 8) repairs.push('sections.truncated');
  const sections = rawSections.slice(0, 8).map((value, index) => {
    const section = asRecord(value);
    return {
      heading: boundedText(section.heading, 180, `sections.${index}.heading`, repairs),
      paragraphs: boundedStrings(section.paragraphs, 8, 4000, `sections.${index}.paragraphs`, repairs),
    };
  });
  const newsletter = asRecord(root.newsletter);
  const floorFact = asRecord(root.floorFact);
  const research = asRecord(root.research);
  const rawInfographic = asRecord(root.infographic);
  const rawItems = asArray(rawInfographic.items);
  if (rawItems.length > 8) repairs.push('infographic.items.truncated');
  const rawKind = boundedText(rawInfographic.kind, 20, 'infographic.kind', repairs);
  const kind = (['none', 'comparison', 'sequence', 'bars'] as const).find(value => value === rawKind) ?? 'none';
  const title = boundedText(root.title, 160, 'title', repairs);
  const excerpt = boundedText(root.excerpt, 600, 'excerpt', repairs);
  const normalizeUrl = (value: unknown, path: string) => {
    const url = normalizeEditorialSourceUrl(value);
    if (typeof value === 'string' && value.trim() && url && url !== value.trim()) repairs.push(`${path}.normalized`);
    return url;
  };
  const draft: EditorialDraft = {
    title,
    seoTitle: boundedText(root.seoTitle, 160, 'seoTitle', repairs) || title,
    excerpt,
    angle: boundedText(root.angle, 1000, 'angle', repairs),
    sections,
    quickTakeaways: boundedStrings(root.quickTakeaways, 2, 200, 'quickTakeaways', repairs),
    newsletter: {
      subject: boundedText(newsletter.subject, 160, 'newsletter.subject', repairs) || title,
      preheader: boundedText(newsletter.preheader, 250, 'newsletter.preheader', repairs) || excerpt.slice(0, 250),
      heading: boundedText(newsletter.heading, 180, 'newsletter.heading', repairs) || title,
      paragraphs: boundedStrings(newsletter.paragraphs, 8, 3000, 'newsletter.paragraphs', repairs),
    },
    floorFact: {
      text: withoutInlineCitations(boundedText(floorFact.text, 1200, 'floorFact.text', repairs)),
      source: boundedSourceText(floorFact.source, 500, 'floorFact.source', repairs),
      sourceUrl: normalizeUrl(floorFact.sourceUrl, 'floorFact.sourceUrl'),
    },
    research: {
      title: boundedText(research.title, 300, 'research.title', repairs),
      finding: withoutInlineCitations(boundedText(research.finding, 1600, 'research.finding', repairs)),
      citation: boundedSourceText(research.citation, 700, 'research.citation', repairs),
      sourceUrl: normalizeUrl(research.sourceUrl, 'research.sourceUrl'),
      takeaway: withoutInlineCitations(boundedText(research.takeaway, 1000, 'research.takeaway', repairs)),
      note: boundedText(research.note, 200, 'research.note', repairs),
    },
    infographic: {
      kind,
      title: boundedText(rawInfographic.title, 300, 'infographic.title', repairs),
      caption: boundedText(rawInfographic.caption, 1000, 'infographic.caption', repairs),
      source: boundedText(rawInfographic.source, 500, 'infographic.source', repairs),
      items: rawItems.slice(0, 8).map((value, index) => {
        const item = asRecord(value);
        const numeric = typeof item.value === 'number' ? item.value : typeof item.value === 'string' && item.value.trim() ? Number(item.value) : -1;
        return {
          label: boundedText(item.label, 240, `infographic.items.${index}.label`, repairs),
          detail: boundedText(item.detail, 800, `infographic.items.${index}.detail`, repairs),
          value: Number.isFinite(numeric) ? Math.max(-1, Math.min(100000000, numeric)) : -1,
          valueLabel: boundedText(item.valueLabel, 100, `infographic.items.${index}.valueLabel`, repairs),
        };
      }),
    },
    checklist: boundedStrings(root.checklist, 6, 500, 'checklist', repairs),
    mailbag: boundedText(root.mailbag, 1000, 'mailbag', repairs),
    nextUp: boundedText(root.nextUp, 300, 'nextUp', repairs).replace(/^next(?: up| time| week)?\s*[:,–—-]\s*/i, '').replace(/^./, c => c.toUpperCase()),
    photoDirection: boundedText(root.photoDirection, 1500, 'photoDirection', repairs),
    checks: boundedStrings(root.checks, 3, 500, 'checks', repairs),
  };
  return { draft, repairs: [...new Set(repairs)] };
}

export function parseEditorialJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try { return JSON.parse(trimmed); } catch (original) {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw original;
  }
}

/** Keep copy short without cutting a sentence in half; citations and numeric values are never shortened. */
function shortText(text: string, budget: number): string {
  if (editorialWords(text) <= budget) return text;
  const sentences = text.match(/[^.!?]+[.!?]+(?:[”"']|$)?|[^.!?]+$/g) ?? [text];
  let result = '';
  for (const sentence of sentences) {
    const next = `${result} ${sentence.trim()}`.trim();
    if (editorialWords(next) > budget) break;
    result = next;
  }
  return result;
}
/** Prefer whole sentences; keep a slightly long single sentence rather than silently deleting the thought. */
const fit = (text: string, budget: number) => shortText(text, budget) || (editorialWords(text) <= budget * 1.6 ? text : '');
export function editorialArticleWordCount(draft: EditorialDraft): number {
  return editorialWords([
    draft.excerpt, ...(draft.quickTakeaways ?? []), ...draft.sections.flatMap(section => section.paragraphs),
    draft.floorFact.text, draft.research.finding, draft.research.takeaway, draft.infographic.caption,
    ...draft.infographic.items.flatMap(item => [item.label, item.detail, item.valueLabel]), ...draft.checklist, draft.mailbag, draft.nextUp ?? '',
  ].join(' '));
}
export function compactEditorialDraft(input: EditorialDraft): EditorialDraft {
  const draft = structuredClone(input);
  draft.excerpt = fit(draft.excerpt, 25) || draft.excerpt;
  draft.quickTakeaways = (draft.quickTakeaways ?? []).slice(0, 2).map(text => fit(text, 12)).filter(Boolean);
  draft.floorFact.text = fit(draft.floorFact.text, 25);
  draft.research.finding = fit(draft.research.finding, 30);
  draft.research.takeaway = fit(draft.research.takeaway, 18);
  draft.infographic.caption = fit(draft.infographic.caption, 12);
  draft.infographic.items = draft.infographic.items.slice(0, 4).map(item => ({ ...item, detail: fit(item.detail, 12) }));
  draft.checklist = draft.checklist.slice(0, 4).map(text => fit(text, 10)).filter(Boolean);
  draft.mailbag = fit(draft.mailbag, 18);
  draft.nextUp = fit(draft.nextUp ?? '', 18);
  const sections = draft.sections.slice(0, 4).map(section => ({ ...section, paragraphs: section.paragraphs.slice(0, 2).map(text => fit(text, 40)).filter(Boolean) }));
  draft.sections = [];
  const omitForBudget = (remove: () => void) => {
    if (editorialArticleWordCount(draft) <= EDITORIAL_LENGTH.article.max - 64) return;
    remove();
    const check = 'An oversized optional module was omitted to keep the edition concise; review the original topic before approving.';
    if (!draft.checks.includes(check)) draft.checks = [...draft.checks, check].slice(0, 12);
  };
  omitForBudget(() => { draft.checklist = []; });
  omitForBudget(() => { draft.mailbag = ''; });
  omitForBudget(() => { draft.research = { ...emptyResearch }; });
  omitForBudget(() => { draft.floorFact = { ...emptyFact }; });
  omitForBudget(() => { draft.infographic = { kind: 'none', title: '', caption: '', source: '', items: [] }; });
  let remaining = Math.max(0, EDITORIAL_LENGTH.article.max - editorialArticleWordCount(draft));
  for (const section of sections) {
    const paragraphs = section.paragraphs.map(text => {
      const shortened = shortText(text, remaining);
      remaining -= editorialWords(shortened);
      return shortened;
    }).filter(Boolean);
    if (paragraphs.length) draft.sections.push({ ...section, paragraphs });
  }
  let emailBudget = EDITORIAL_LENGTH.newsletter.max;
  draft.newsletter.paragraphs = draft.newsletter.paragraphs.slice(0, 3).map(text => {
    const shortened = shortText(fit(text, 40), emailBudget);
    emailBudget -= editorialWords(shortened);
    return shortened;
  }).filter(Boolean);
  return draft;
}

const emptyFact = { text: '', source: '', sourceUrl: '' };
const emptyResearch = { title: '', finding: '', citation: '', sourceUrl: '', takeaway: '', note: '' };
/** Remove unsupported modules but leave an explicit owner-review trail. */
export function finalizeEditorialDraft(draft: EditorialDraft): EditorialDraft {
  const finalized = structuredClone(draft);
  const checks = [...finalized.checks];
  const addCheck = (check: string) => { if (!checks.includes(check)) checks.push(check); };
  if (finalized.floorFact.text && (!finalized.floorFact.source || !finalized.floorFact.sourceUrl)) {
    finalized.floorFact = { ...emptyFact };
    addCheck('The floor fact was omitted because its named source or direct link was incomplete.');
  }
  if (finalized.research.finding && (!finalized.research.citation || !finalized.research.sourceUrl)) {
    finalized.research = { ...emptyResearch };
    addCheck('The research capsule was omitted because its citation or direct link was incomplete.');
  }
  if (finalized.infographic.kind === 'bars' && (!finalized.infographic.source || !finalized.infographic.items.length || finalized.infographic.items.some(item => item.value < 0))) {
    finalized.infographic = { kind: 'none', title: '', caption: '', source: '', items: [] };
    addCheck('Numerical bars were omitted because their source or values were incomplete.');
  }
  const compact = compactEditorialDraft(finalized);
  if (editorialArticleWordCount(compact) < editorialArticleWordCount(finalized)) addCheck('Copy was shortened to the bite-sized reading budget. Review the remaining cues for completeness.');
  compact.checks = [...new Set([...checks, ...compact.checks])].slice(0, 12);
  return compact;
}

const string = { type: 'string' };
const strings = { type: 'array', items: string };
const number = { type: 'number' };
const object = (properties: Record<string, unknown>) => ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const source = { sourceUrl: string };
export const EDITORIAL_SCHEMA = object({ title: string, seoTitle: string, excerpt: string, angle: string,
  quickTakeaways: strings,
  sections: { type: 'array', items: object({ heading: string, paragraphs: strings }) },
  newsletter: object({ subject: string, preheader: string, heading: string, paragraphs: strings }),
  floorFact: object({ text: string, source: string, ...source }),
  research: object({ title: string, finding: string, citation: string, ...source, takeaway: string, note: string }),
  infographic: object({
    kind: { type: 'string', enum: ['none', 'comparison', 'sequence', 'bars'] }, title: string, caption: string, source: string,
    items: { type: 'array', items: object({ label: string, detail: string, value: number, valueLabel: string }) },
  }),
  checklist: strings, mailbag: string, nextUp: string, photoDirection: string, checks: strings,
});
export const escapeEditorial = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const safeHttpUrl = (value: string) => {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.toString() : ''; } catch { return ''; }
};
const sourceLink = (label: string, value: string) => {
  const url = safeHttpUrl(value);
  const cleanLabel = cleanSourceLabel(label);
  return url ? `<a href="${escapeEditorial(url)}" target="_blank" rel="noopener noreferrer nofollow">${escapeEditorial(cleanLabel || 'Source')}</a>` : escapeEditorial(cleanLabel);
};
const inlineEditorial = (text: string) => text.split(/(\[[^\]]+\]\(https:\/\/[^)\s]+\))/g).map(part => {
  const match = part.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/);
  return match ? sourceLink(match[1], match[2]) : escapeEditorial(part).replace(/\n/g, '<br>');
}).join('');
const factHtml = (draft: EditorialDraft) => draft.floorFact?.text ? `<aside class="editorial-fact"><p class="editorial-kicker">Did you know?</p><p>${escapeEditorial(draft.floorFact.text)}</p>${draft.floorFact.source ? `<p class="editorial-source">${sourceLink(draft.floorFact.source, draft.floorFact.sourceUrl)}</p>` : ''}</aside>` : '';
const researchHtml = (draft: EditorialDraft) => draft.research?.finding ? `<aside class="editorial-research"><p class="editorial-kicker">Research, in plain English</p>${draft.research.title ? `<h3>${escapeEditorial(draft.research.title)}</h3>` : ''}<p>${escapeEditorial(draft.research.finding)}</p>${draft.research.takeaway ? `<p><strong>On the floor:</strong> ${escapeEditorial(draft.research.takeaway)}</p>` : ''}${draft.research.citation ? `<p class="editorial-source">${sourceLink(draft.research.citation, draft.research.sourceUrl)}${draft.research.note ? ` · ${escapeEditorial(draft.research.note)}` : ''}</p>` : ''}</aside>` : '';
function infographicHtml(draft: EditorialDraft) {
  const graphic = draft.infographic;
  if (!graphic || graphic.kind === 'none' || !graphic.items?.length) return '';
  const bars = graphic.kind === 'bars' && Boolean(graphic.source) && graphic.items.every(item => item.value >= 0);
  const max = bars ? Math.max(...graphic.items.map(item => item.value), 1) : 1;
  const items = graphic.items.map((item, index) => `<li class="editorial-graphic-item">${graphic.kind === 'sequence' ? `<span class="editorial-step">${index + 1}</span>` : ''}<div><strong>${escapeEditorial(item.label)}</strong>${item.detail ? `<p>${escapeEditorial(item.detail)}</p>` : ''}${bars ? `<div class="editorial-bar-track" aria-hidden="true"><span style="width:${Math.max(0, Math.min(100, item.value / max * 100))}%"></span></div><span class="editorial-bar-value">${escapeEditorial(item.valueLabel || String(item.value))}</span>` : ''}</div></li>`).join('');
  return `<figure class="editorial-infographic editorial-${escapeEditorial(graphic.kind)}"><figcaption>${escapeEditorial(graphic.title)}</figcaption><ol>${items}</ol>${graphic.caption ? `<p>${escapeEditorial(graphic.caption)}</p>` : ''}${graphic.source ? `<p class="editorial-source">Source: ${inlineEditorial(graphic.source)}</p>` : ''}</figure>`;
}
const checklistHtml = (draft: EditorialDraft) => draft.checklist?.length ? `<aside class="editorial-checklist"><p class="editorial-kicker">Try this on the floor</p><ul>${draft.checklist.map(item => `<li>${escapeEditorial(item)}</li>`).join('')}</ul></aside>` : '';
const mailbagHtml = (draft: EditorialDraft) => draft.mailbag ? `<aside class="editorial-mailbag"><p class="editorial-kicker">Your turn</p><p>${escapeEditorial(draft.mailbag)} <a href="https://www.drake.fitness/contact">Tell us</a></p></aside>` : '';
const nextUpHtml = (draft: EditorialDraft) => draft.nextUp ? `<aside class="editorial-mailbag"><p class="editorial-kicker">Next up</p><p>${escapeEditorial(draft.nextUp)}</p></aside>` : '';
const nextClassHtml = '<p class="editorial-next-class"><a href="https://www.drake.fitness/schedule">Try it in your next class</a></p>';
const visualHtml = (visual?: EditorialVisual) => visual?.url && safeHttpUrl(visual.url) ? `<figure class="editorial-visual"><img src="${escapeEditorial(safeHttpUrl(visual.url))}" alt="${escapeEditorial(visual.alt)}" loading="lazy" />${visual.caption ? `<figcaption>${escapeEditorial(visual.caption)}</figcaption>` : ''}</figure>` : '';
const takeawaysHtml = (draft: EditorialDraft) => draft.quickTakeaways?.length ? `<aside class="editorial-takeaways"><p class="editorial-kicker">The quick take</p><ul>${draft.quickTakeaways.map(text => `<li>${escapeEditorial(text)}</li>`).join('')}</ul></aside>` : '';
export function editorialHtml(draft: EditorialDraft, visual?: EditorialVisual): string {
  const modules = [infographicHtml(draft), visualHtml(visual) + factHtml(draft), researchHtml(draft) + checklistHtml(draft)];
  const sections = draft.sections.map((section, index) => `<section class="editorial-section"><h2>${escapeEditorial(section.heading)}</h2>${section.paragraphs.map(p => `<p>${inlineEditorial(p)}</p>`).join('')}</section>${modules[index] ?? ''}`).join('');
  return `<div class="editorial-body">${takeawaysHtml(draft)}${sections}${modules.slice(draft.sections.length).join('')}${nextClassHtml}${mailbagHtml(draft)}${nextUpHtml(draft)}</div>`;
}

export const editorialEmailParagraph = (text: string) => `<p style="margin:0 0 14px;font-size:15px;line-height:24px;color:#1A1A1A;overflow-wrap:anywhere">${inlineEditorial(text)}</p>`;
const emailParagraph = editorialEmailParagraph;
const emailKicker = (text: string) => `<p style="margin:0 0 8px;font-size:12px;line-height:18px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#0B4A52">${escapeEditorial(text)}</p>`;
function emailInfographic(draft: EditorialDraft) {
  const graphic = draft.infographic;
  if (!graphic || graphic.kind === 'none' || !graphic.items?.length) return '';
  const bars = graphic.kind === 'bars' && Boolean(graphic.source) && graphic.items.every(item => item.value >= 0);
  const max = bars ? Math.max(...graphic.items.map(item => item.value), 1) : 1;
  const rows = graphic.items.map((item, index) => `<tr><td style="padding:12px 16px;border-bottom:4px solid #FFFFFF;border-left:4px solid ${index % 2 ? '#F2B544' : '#10757E'};background:${index % 2 ? '#F4F7F7' : '#E4F0F0'};vertical-align:top">${graphic.kind === 'sequence' ? `<span style="display:inline-block;width:28px;color:#0B4A52;font-size:20px;font-weight:700">${index + 1}.</span>` : ''}<strong style="font-size:14px;line-height:20px;color:#1A1A1A">${escapeEditorial(item.label)}</strong>${item.detail ? `<div style="font-size:13px;line-height:20px;color:#4A5555">${escapeEditorial(item.detail)}</div>` : ''}${bars ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:7px"><tr><td style="background:#E4F0F0;height:7px;line-height:7px"><table role="presentation" width="${Math.max(1, Math.min(100, item.value / max * 100))}%" cellpadding="0" cellspacing="0"><tr><td style="background:#0B4A52;height:7px;line-height:7px">&nbsp;</td></tr></table></td></tr></table><div style="margin-top:4px;font-size:12px;color:#4A5555">${escapeEditorial(item.valueLabel || String(item.value))}</div>` : ''}</td></tr>`).join('');
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td>${emailKicker(graphic.title)}<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>${graphic.caption ? `<p style="margin:12px 0 0;font-size:12px;line-height:19px;color:#4A5555">${escapeEditorial(graphic.caption)}</p>` : ''}${graphic.source ? `<p style="margin:6px 0 0;font-size:11px;line-height:17px;color:#4A5555">Source: ${inlineEditorial(graphic.source)}</p>` : ''}</td></tr></table>`;
}
export function editorialEmailModules(draft: EditorialDraft, visual?: EditorialVisual): string {
  const visualBlock = visual?.url && safeHttpUrl(visual.url) ? `<img src="${escapeEditorial(safeHttpUrl(visual.url))}" width="536" alt="${escapeEditorial(visual.alt)}" style="display:block;width:100%;height:auto;margin:24px 0 8px;border:0" />${visual.caption ? `<p style="margin:0 0 22px;font-size:12px;line-height:18px;color:#4A5555">${escapeEditorial(visual.caption)}</p>` : ''}` : '';
  const fact = draft.floorFact?.text ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="border-left:4px solid #F2B544;padding:2px 0 2px 18px">${emailKicker('Did you know?')}${emailParagraph(draft.floorFact.text)}${draft.floorFact.source ? `<p style="margin:0;font-size:11px;line-height:17px;color:#4A5555">${sourceLink(draft.floorFact.source, draft.floorFact.sourceUrl)}</p>` : ''}</td></tr></table>` : '';
  const research = draft.research?.finding ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0"><tr><td style="border-top:1px solid #D8E2E2;border-bottom:1px solid #D8E2E2;padding:18px 0">${emailKicker('Research, in plain English')}${draft.research.title ? emailParagraph(draft.research.title) : ''}${emailParagraph(draft.research.finding)}${draft.research.takeaway ? emailParagraph(`On the floor: ${draft.research.takeaway}`) : ''}${draft.research.citation ? `<p style="margin:0;font-size:11px;line-height:17px;color:#4A5555">${sourceLink(draft.research.citation, draft.research.sourceUrl)}${draft.research.note ? ` · ${escapeEditorial(draft.research.note)}` : ''}</p>` : ''}</td></tr></table>` : '';
  const checklist = draft.checklist?.length ? `<div style="margin:24px 0">${emailKicker('Try this on the floor')}${draft.checklist.map(item => `<p style="margin:0 0 9px;font-size:14px;line-height:22px;color:#1A1A1A"><span style="color:#0B4A52;font-weight:700">✓</span>&nbsp; ${escapeEditorial(item)}</p>`).join('')}</div>` : '';
  const mailbag = draft.mailbag ? `<div style="margin:26px 0 0;border-top:1px solid #D8E2E2;padding-top:20px">${emailKicker('Your turn')}${emailParagraph(`${draft.mailbag} Hit reply and tell us.`)}</div>` : '';
  const nextUp = draft.nextUp ? `<div style="margin:20px 0 0;border-top:1px solid #D8E2E2;padding-top:20px">${emailKicker('Next up')}${emailParagraph(draft.nextUp)}</div>` : '';
  return visualBlock + fact + research + emailInfographic(draft) + checklist + mailbag + nextUp;
}

/** Adapt the edition, rather than appending every article module to an email essay. */
export function editorialNewsletterHtml(input: EditorialDraft, visual?: EditorialVisual): string {
  const draft = structuredClone(input);
  draft.sections = [];
  draft.quickTakeaways = [];
  draft.research = { ...emptyResearch };
  draft.floorFact = { ...emptyFact };
  if (draft.infographic.kind !== 'none' && draft.infographic.items.length) {
    draft.infographic.items = draft.infographic.items.slice(0, 3);
    draft.infographic.caption = '';
    draft.checklist = [];
  } else if (draft.checklist.length) {
    draft.checklist = draft.checklist.slice(0, 3);
  } else if (input.floorFact.text) {
    draft.floorFact = { ...input.floorFact };
  } else if (input.research.finding) {
    draft.research = { ...input.research, title: '', takeaway: '' };
  }
  // A tight, well-written note keeps its words: simplify the visual before cutting the story.
  const prose = editorialWords(input.newsletter.paragraphs.join(' '));
  const over = () => prose <= 75 && prose + editorialArticleWordCount({ ...draft, excerpt: '' }) > EDITORIAL_LENGTH.newsletter.max;
  if (over() && draft.infographic.kind !== 'bars') draft.infographic.items = draft.infographic.items.map(item => ({ ...item, detail: '' }));
  if (over() || editorialArticleWordCount({ ...draft, excerpt: '' }) > EDITORIAL_LENGTH.newsletter.max - 30) {
    draft.infographic = { kind: 'none', title: '', caption: '', source: '', items: [] };
    draft.checklist = [];
    draft.floorFact = { ...emptyFact };
    draft.research = { ...emptyResearch };
  }
  const moduleWords = editorialArticleWordCount({ ...draft, excerpt: '' });
  let budget = Math.max(0, EDITORIAL_LENGTH.newsletter.max - moduleWords);
  const paragraphs = input.newsletter.paragraphs.map(text => {
    const shortened = shortText(text, budget);
    budget -= editorialWords(shortened);
    return shortened;
  }).filter(Boolean);
  return paragraphs.map(editorialEmailParagraph).join('') + editorialEmailModules(draft, visual);
}
