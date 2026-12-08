import { EMAIL_ASSETS } from './emailAssets.ts';

/** Email-only tokens: inboxes require literal inline colours, not app CSS variables. */
export const EMAIL_STYLE = {
  ink: '#1A1A1A', teal: '#0B4A52', gold: '#F2B544', white: '#FFFFFF',
  ground: '#F4F7F7', muted: '#4A5555', line: '#D8E2E2', inset: '#E4F0F0',
  font: 'Arial,Helvetica,sans-serif', display: "'Arial Narrow',Arial,Helvetica,sans-serif",
} as const;
export const htmlEscape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export function emailButton(label: string, url: string): string {
  const s = EMAIL_STYLE;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px;max-width:100%"><tr><td bgcolor="${s.gold}" style="background:${s.gold};border-radius:4px;text-align:center;mso-padding-alt:16px 24px"><a class="email-cta" href="${htmlEscape(url)}" style="display:inline-block;padding:16px 24px;font-family:${s.font};font-size:16px;line-height:20px;font-weight:700;color:${s.ink};text-decoration:none;white-space:normal">${htmlEscape(label)}</a></td></tr></table>`;
}

export function emailParagraph(text: string): string {
  return `<p style="margin:0 0 18px;font-family:${EMAIL_STYLE.font};font-size:16px;line-height:26px;color:${EMAIL_STYLE.ink};overflow-wrap:anywhere">${htmlEscape(text).replace(/\n/g, '<br>')}</p>`;
}

export function emailSignature(): string {
  const url = EMAIL_ASSETS['david-portrait'];
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:28px 0 0"><tr><td width="48" style="padding-right:12px;vertical-align:middle">
<!--[if mso]><v:oval xmlns:v="urn:schemas-microsoft-com:vml" style="width:48px;height:48px" stroked="false"><v:fill type="frame" src="${url}" /></v:oval><![endif]-->
<!--[if !mso]><!--><img src="${url}" width="48" height="48" alt="David Drake" style="display:block;border:0;border-radius:50%;width:48px;height:48px" /><!--<![endif]-->
</td><td style="font-family:${EMAIL_STYLE.font};font-size:14px;line-height:21px;color:${EMAIL_STYLE.muted}"><strong style="color:${EMAIL_STYLE.ink}">David Drake</strong><br>Drake Fitness</td></tr></table>`;
}

/** All content/footer HTML comes from trusted renderers, never user-provided markup. */
export function brandedEmail(parts: { title: string; preheader: string; heading: string; contentHtml: string; footerHtml?: string; eyebrow?: string; image?: { url: string; alt: string } }): string {
  const s = EMAIL_STYLE;
  const logo = 'https://www.drake.fitness/images/drake-fitness-logo2.png';
  return `<!doctype html><html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${htmlEscape(parts.title)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>@media screen and (max-width:600px){.email-pad{padding-left:22px!important;padding-right:22px!important}.email-title{font-size:28px!important;line-height:34px!important}.email-outside{padding:12px 0!important}}@media (prefers-color-scheme:dark){.email-surface{background:#1A1A1A!important}.email-surface h1,.email-surface h2,.email-surface p,.email-surface strong,.email-surface td{color:#FFFFFF!important}.email-surface span{color:#CFC7B8!important}.email-surface a:not(.email-cta){color:#8CCFD0!important}.email-surface p[style*="background:"]{background:#0B4A52!important}.email-footer{background:#1A1A1A!important;color:#FFFFFF!important}.email-footer-link{color:#FFFFFF!important}}</style></head>
<body style="margin:0;padding:0;background:${s.white};-webkit-text-size-adjust:100%;font-family:${s.font}"><div style="display:none!important;font-size:1px;line-height:1px;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${htmlEscape(parts.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${s.ground}" style="background:${s.ground}"><tr><td class="email-outside" align="center" style="padding:32px 12px">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:${s.white}">
<tr><td class="email-pad" bgcolor="${s.teal}" style="background:${s.teal};padding:24px 36px"><a href="https://www.drake.fitness" style="text-decoration:none"><img src="${logo}" width="176" height="44" alt="Drake Fitness" style="display:block;border:0;width:176px;height:44px;max-width:100%"></a></td></tr>
${parts.image ? `<tr><td><img src="${htmlEscape(parts.image.url)}" width="600" alt="${htmlEscape(parts.image.alt)}" style="display:block;border:0;width:100%;max-width:600px;height:auto"></td></tr>` : ''}
<tr><td class="email-pad email-surface" bgcolor="${s.white}" style="padding:32px 36px 36px;font-family:${s.font};font-size:16px;line-height:26px;color:${s.ink}">
<p style="margin:0 0 12px;font-size:12px;line-height:18px;font-weight:700;color:${s.teal};text-transform:uppercase">${htmlEscape(parts.eyebrow ?? 'Drake Fitness')}</p>
<h1 class="email-title" style="margin:0 0 22px;font-family:${s.display};font-size:32px;line-height:38px;font-weight:700;color:${s.ink};overflow-wrap:anywhere">${htmlEscape(parts.heading)}</h1>${parts.contentHtml}</td></tr>
<tr><td class="email-pad email-footer" bgcolor="${s.white}" style="padding:24px 36px;border-top:1px solid ${s.line};font-family:${s.font};font-size:12px;line-height:20px;color:${s.muted}">
<strong>Drake Fitness</strong><br>95 Tall Oak Ave, Suite 102<br>Charleston, SC 29407<br><a class="email-footer-link" href="tel:+18438175420" style="color:${s.muted};text-decoration:underline">(843) 817-5420</a> · <a class="email-footer-link" href="mailto:ddrake311@gmail.com" style="color:${s.muted};text-decoration:underline">Email the studio</a>
${parts.footerHtml ? `<div style="margin-top:14px">${parts.footerHtml}</div>` : ''}</td></tr></table>
<!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}