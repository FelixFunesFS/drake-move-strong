import { emailButton, htmlEscape, EMAIL_STYLE } from '../_shared/emailDesign.ts';
import type { PitchIdea } from './schedule.ts';

export interface Pitch extends PitchIdea { title: string; subject: string; hook: string }
export const ANGLE_LABEL: Record<PitchIdea['angle'], string> = {
  educational: 'Coaching cue', longevity: 'Strong for life', nutrition: 'Food', community: 'Studio life', seasonal: 'In season', mailbag: 'Member question',
};
export const pitchLabel = (pitch: PitchIdea) => `${ANGLE_LABEL[pitch.angle]}${pitch.promised ? ' · Follows the last edition' : ''}`;
/** Three equal choices. Links only open the choice; mail scanners follow links, so choosing needs a tap on the page. */
export function pitchEmailContent(pitches: Pitch[], pickUrl: string, tasteNote = ''): string {
  const s = EMAIL_STYLE;
  const options = pitches.map((pitch, index) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid ${s.line};padding:24px 0 16px">
<p style="margin:0 0 6px;font-size:13px;line-height:20px;color:${s.muted}">Option ${index + 1} &middot; ${htmlEscape(pitchLabel(pitch))}</p>
<h2 style="margin:0 0 10px;font-family:${s.font};font-size:21px;line-height:28px;color:${s.ink}">${htmlEscape(pitch.title)}</h2>
<p style="margin:0 0 10px">${htmlEscape(pitch.hook)}</p>
<p style="margin:0;font-size:13px;line-height:20px;color:${s.muted}">Email subject: ${htmlEscape(pitch.subject)}</p>
${emailButton(`Choose option ${index + 1}`, `${pickUrl}&choice=${index + 1}`, 'system')}</td></tr></table>`).join('');
  return `<p style="margin:0 0 24px">Tap the one you would open first. Confirm on the next screen and the full article and newsletter get written, then emailed to you to review.</p>
${options}<p style="margin:0;padding-top:20px;border-top:1px solid ${s.line}">None of these? <a href="${htmlEscape(pickUrl)}" style="color:${s.teal}">Ask for three new ones</a>.</p>
${tasteNote ? `<p style="margin:20px 0 0;font-size:14px;line-height:22px;color:${s.muted}">What your choices suggest so far: ${htmlEscape(tasteNote)} If that is off, say so in a note when you choose.</p>` : ''}`;
}
