import { EMAIL_ASSETS } from './emailAssets.ts';

/** Email-only tokens: inboxes require literal inline colours, not app CSS variables. */
export const EMAIL_STYLE = {
  ink: '#1A1A1A', teal: '#0B4A52', gold: '#F2B544', white: '#FFFFFF',
  ground: '#FFFFFF', muted: '#4A5555', line: '#D8E2E2', inset: '#E4F0F0',
  font: 'Arial,Helvetica,sans-serif', display: 'Arial,Helvetica,sans-serif',
} as const;
export type EmailKind = 'system' | 'personal' | 'editorial' | 'promotion' | 'digest';
/** Visual treatment never changes delivery category, consent or sequence timing. */
export function emailKindFor(key: string, category: string): EmailKind {
  if (category === 'essential' || category === 'reminder') return 'system';
  if (/^(intro\.(class\d|check)|winback\.(step1|.*check)|welcome\.book)/.test(key)) return 'personal';
  if (/^(promo\.|winback\.|intro\.offer)/.test(key)) return 'promotion';
  if (/^(digest\.|schedule\.weekly)/.test(key)) return 'digest';
  return 'editorial';
}
export const htmlEscape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
export function emailButton(label: string, url: string, kind: EmailKind = 'promotion'): string {
  const s = EMAIL_STYLE;
  if (kind === 'personal') return `<p style="margin:24px 0;font-size:16px;line-height:24px"><a href="${htmlEscape(url)}" style="color:${s.teal};text-decoration:underline">${htmlEscape(label)} &rarr;</a></p>`;
  const bg = kind === 'promotion' ? s.gold : s.teal;
  const fg = kind === 'promotion' ? s.ink : s.white;
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px;max-width:100%"><tr><td bgcolor="${bg}" style="background:${bg};border-radius:4px;text-align:center;mso-padding-alt:14px 22px"><a class="email-cta" href="${htmlEscape(url)}" style="display:inline-block;padding:14px 22px;font-family:${s.font};font-size:15px;line-height:22px;font-weight:700;color:${fg};text-decoration:none">${htmlEscape(label)}</a></td></tr></table>`;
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
export interface EmailParts {
  title: string; preheader: string; heading: string; contentHtml: string;
  footerHtml?: string; eyebrow?: string; image?: { url: string; alt: string }; kind?: EmailKind;
}
/** Shared engineering, distinct compositions. Trusted renderers supply escaped content. */
export function brandedEmail(parts: EmailParts): string {
  const s = EMAIL_STYLE;
  const kind = parts.kind ?? (parts.image ? 'editorial' : 'system');
  const personal = kind === 'personal';
  const photo = parts.image && (kind === 'editorial' || kind === 'promotion')
    ? `<tr><td class="email-pad" style="padding:0 32px 28px"><img src="${htmlEscape(parts.image.url)}" width="536" alt="${htmlEscape(parts.image.alt)}" style="display:block;border:0;width:100%;height:auto"></td></tr>` : '';
  const mark = personal
    ? `<span style="font-size:14px;color:${s.muted}">David Drake &nbsp;/&nbsp; Drake Fitness</span>`
    : `<a href="https://www.drake.fitness"><img src="https://www.drake.fitness/images/drake-wordmark-black.png" width="200" alt="Drake Fitness" style="display:block;border:0;width:200px;height:auto;background:#FFFFFF;padding:8px"></a>`;
  const titleSize = kind === 'promotion' ? 38 : kind === 'editorial' ? 34 : kind === 'digest' ? 30 : 26;
  const heading = `<tr><td class="email-pad" style="padding:0 32px ${personal ? 12 : 26}px">
${!personal ? `<p style="margin:0 0 14px;font-family:${s.font};font-size:12px;line-height:18px;color:${s.muted};text-transform:uppercase">${htmlEscape(parts.eyebrow ?? (kind === 'system' ? 'Your account & classes' : 'From the studio'))}</p>` : ''}
<h1 class="email-title" style="margin:0;font-family:${personal ? 'Georgia,Times New Roman,serif' : s.display};font-size:${titleSize}px;line-height:${titleSize + 8}px;font-weight:${personal ? 400 : 700};color:${s.ink};overflow-wrap:anywhere">${htmlEscape(parts.heading)}</h1>
${kind === 'promotion' ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin-top:20px"><tr><td width="48" height="4" bgcolor="${s.gold}"></td></tr></table>` : ''}</td></tr>`;
  return `<!doctype html><html lang="en" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${htmlEscape(parts.title)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<style>@media screen and (max-width:600px){.email-pad{padding-left:24px!important;padding-right:24px!important}.email-title{font-size:28px!important;line-height:36px!important}.email-outside{padding-top:12px!important}}@media (prefers-color-scheme:dark){body,.email-canvas{background:#1A1A1A!important}.email-canvas h1,.email-canvas p,.email-canvas strong,.email-canvas td{color:#FFFFFF!important}.email-canvas a:not(.email-cta){color:#8CCFD0!important}.email-muted{color:#CBD5D5!important}}</style></head>
<body style="margin:0;padding:0;background:${s.white};-webkit-text-size-adjust:100%;font-family:${s.font}"><div style="display:none!important;font-size:1px;line-height:1px;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${htmlEscape(parts.preheader)}</div>
<table class="email-canvas" role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${s.white}"><tr><td class="email-outside" align="center" style="padding:24px 0">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:${personal ? 560 : 600}px">
<tr><td class="email-pad" style="padding:16px 32px ${personal ? 36 : 28}px">${mark}</td></tr>
${kind === 'editorial' ? photo + heading : heading + photo}
<tr><td class="email-pad" style="padding:0 32px 32px;font-family:${s.font};font-size:16px;line-height:26px;color:${s.ink}">${parts.contentHtml}</td></tr>
<tr><td class="email-pad email-muted" style="padding:20px 32px 24px;border-top:1px solid ${s.line};font-family:${s.font};font-size:12px;line-height:20px;color:${s.muted}">Drake Fitness &middot; Charleston, SC<br>95 Tall Oak Ave, Suite 102 &middot; Charleston, SC 29407<br><a href="tel:+18438175420" style="color:${s.muted}">(843) 817-5420</a> &middot; <a href="mailto:ddrake311@gmail.com" style="color:${s.muted}">Email David</a>${parts.footerHtml ? `<br>${parts.footerHtml}` : ''}</td></tr></table>
<!--[if mso]></td></tr></table><![endif]--></td></tr></table></body></html>`;
}

/** Auth-only composition: quiet white canvas, outlined brand identity, one secure action. */
export interface AuthenticationEmailParts {
  eyebrow: string; heading: string; message: string; note: string;
  action?: { label: string; url: string }; detail?: { label: string; value: string };
  token?: string;
}
export function authenticationEmailContent(parts: AuthenticationEmailParts): string {
  const s = EMAIL_STYLE;
  const detail = parts.detail ? `<p style="margin:24px 0 6px;font-size:12px;line-height:18px;letter-spacing:1px;text-transform:uppercase;color:${s.muted}">${htmlEscape(parts.detail.label)}</p><p style="margin:0 0 24px;font-size:16px;line-height:26px;color:${s.teal};overflow-wrap:anywhere;word-break:break-word">${htmlEscape(parts.detail.value)}</p>` : '';
  const code = parts.token ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:28px 0"><tr><td bgcolor="${s.inset}" style="padding:22px 20px;border-left:3px solid ${s.teal}"><p style="margin:0 0 8px;font-size:12px;line-height:18px;letter-spacing:1px;color:${s.muted}">YOUR VERIFICATION CODE</p><p class="auth-code" style="margin:0;font-family:Consolas,Courier,monospace;font-size:32px;line-height:44px;letter-spacing:6px;font-weight:700;color:${s.teal};overflow-wrap:anywhere">${htmlEscape(parts.token)}</p></td></tr></table>` : '';
  const action = parts.action ? `${emailButton(parts.action.label, parts.action.url, 'system')}<p style="margin:18px 0 0;font-size:13px;line-height:21px;color:${s.muted}">Button not opening? Copy this link into your browser:<br><a href="${htmlEscape(parts.action.url)}" style="color:${s.teal};text-decoration:underline;overflow-wrap:anywhere;word-break:break-all">${htmlEscape(parts.action.url)}</a></p>` : '';
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${s.white}"><tr><td align="center" style="padding:20px 0">
  <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%">
  <tr><td class="auth-pad" style="padding:24px 32px 32px"><a href="https://www.drake.fitness" style="text-decoration:none"><img src="${EMAIL_ASSETS['auth-wordmark']}" width="224" height="22" alt="DRAKE FITNESS" style="display:block;width:224px;max-width:100%;height:auto;border:0;opacity:0.88"></a></td></tr>
  <tr><td class="auth-pad" style="padding:0 32px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td height="1" bgcolor="${s.line}"></td></tr></table></td></tr>
  <tr><td class="auth-pad" style="padding:34px 32px 32px;font-family:${s.font}">
  <p style="margin:0 0 16px;font-size:12px;line-height:18px;letter-spacing:1.5px;text-transform:uppercase;color:${s.teal};font-weight:700">${htmlEscape(parts.eyebrow)}</p>
  <h1 class="auth-title" style="margin:0 0 22px;font-family:${s.display};font-size:34px;line-height:42px;letter-spacing:-0.7px;font-weight:700;color:${s.ink}">${htmlEscape(parts.heading)}</h1>
  <p style="margin:0;font-size:16px;line-height:27px;color:${s.muted}">${htmlEscape(parts.message)}</p>
  ${detail}${code}${action}
  <p style="margin:30px 0 0;padding-top:22px;border-top:1px solid ${s.line};font-size:14px;line-height:23px;color:${s.muted}">${htmlEscape(parts.note)}</p>
  </td></tr>
  <tr><td class="auth-pad" style="padding:0 32px 24px;font-family:${s.font}"><p style="margin:0 0 6px;font-size:14px;line-height:22px;color:${s.ink};font-weight:700">Drake Fitness <span style="color:${s.muted};font-weight:400">/ Charleston, SC</span></p><p style="margin:0;font-size:12px;line-height:20px;color:${s.muted}">95 Tall Oak Ave, Suite 102<br>Charleston, SC 29407</p><p style="margin:12px 0 0;font-size:13px;line-height:22px"><a href="mailto:david@drake.fitness" style="color:${s.teal};text-decoration:underline">Need a hand? Email David</a></p></td></tr>
  </table><!--[if mso]></td></tr></table><![endif]--></td></tr></table>`;
}
