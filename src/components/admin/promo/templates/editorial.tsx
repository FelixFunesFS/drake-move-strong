import { GRAPHIC_FONTS } from "@/lib/graphics/fonts";
import { withAlpha } from "@/lib/graphics/palette";
import type { TemplateProps } from "../frame";
import { Footer, Photo, TEXT, TextStack } from "../parts";

/** An athletic index sheet: photo and type remain separate, legible planes. */
export function TechnicalSpec({ frame: f, slide: s }: TemplateProps) {
  const { w, h, pad, u, preset: p } = f;
  const wide = f.orient === "wide";
  const top = f.safe.top + pad;
  const bottom = h - f.safe.bottom - pad * 1.7;
  const photo = wide
    ? { x: w * 0.57, y: top, w: w * 0.43 - pad, h: bottom - top }
    : { x: pad, y: top + 42 * u, w: w - pad * 2, h: (bottom - top) * 0.42 };
  return <>
    <div style={{ position: "absolute", left: pad, top: top - 16 * u, right: pad, height: 2 * u, background: p.support }} />
    <Photo frame={f} src={s.photo} treatment={s.treatment} rect={photo} />
    <div style={{ position: "absolute", left: photo.x, top: photo.y, width: photo.w, height: photo.h, border: `${Math.max(1, u)}px solid ${withAlpha(p.headline, 0.25)}` }} />
    <div style={{ position: "absolute", left: pad, top, color: p.support, fontFamily: TEXT, fontSize: f.type.kicker, fontWeight: 600 }}><span style={{ fontFamily: GRAPHIC_FONTS.wordmark }}>DRAKE FITNESS</span> / FIELD NOTES</div>
    <TextStack frame={f} slide={s} headlineScale={wide ? 0.83 : 0.86} comfortable={26}
      style={{ position: "absolute", left: pad, top: wide ? top + 66 * u : photo.y + photo.h + 26 * u, width: wide ? w * 0.51 - pad : w - pad * 2 }} />
    <Footer frame={f} text={s.footer} />
  </>;
}

/** Magazine hierarchy without placing essential text on an unpredictable photo. */
export function EditorialCover({ frame: f, slide: s }: TemplateProps) {
  const { w, h, pad, u, preset: p } = f;
  const wide = f.orient === "wide";
  const top = f.safe.top + pad * 0.65;
  const mastheadH = 66 * u;
  const bottom = h - f.safe.bottom - pad * 1.65;
  const photo = wide
    ? { x: w * 0.49, y: top + mastheadH, w: w * 0.51 - pad, h: bottom - top - mastheadH }
    : { x: pad, y: top + mastheadH, w: w - pad * 2, h: (bottom - top - mastheadH) * 0.53 };
  return <>
    <div style={{ position: "absolute", left: pad, top, right: pad, fontFamily: GRAPHIC_FONTS.wordmark, fontWeight: 400, fontSize: Math.min(48 * u, (w - pad * 2) / 10.5), lineHeight: 1, color: p.headline, whiteSpace: "nowrap" }}>DRAKE FITNESS</div>
    <div style={{ position: "absolute", left: pad, top: top + mastheadH - 12 * u, right: pad, height: 3 * u, background: p.focal }} />
    <Photo frame={f} src={s.photo} treatment={s.treatment} rect={photo} />
    <TextStack frame={f} slide={s} headlineScale={wide ? 0.82 : 0.8} comfortable={28}
      style={{ position: "absolute", left: pad, top: wide ? top + mastheadH + 12 * u : photo.y + photo.h + 22 * u, width: wide ? w * 0.45 - pad : w - pad * 2 }} />
    <Footer frame={f} text={s.footer} />
  </>;
}