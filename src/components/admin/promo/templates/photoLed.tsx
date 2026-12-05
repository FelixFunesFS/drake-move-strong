import { withAlpha } from "@/lib/graphics/palette";
import type { Rect, TemplateProps } from "../frame";
import { DISPLAY, Fade, Footer, Glass, Grain, Logo, Photo, Pill, TEXT, TextStack } from "../parts";

/** Photo and colour field split, with a frosted card floating over the seam. */
export function FloatingCard({ frame: f, slide: s }: TemplateProps) {
  const { w, h, u, pad, preset: p } = f;
  const wide = f.orient === "wide";
  const story = f.safe.top > 0;
  const photo: Rect = wide ? { x: w * 0.36, y: 0, w: w * 0.64, h } : { x: 0, y: 0, w, h: h * 0.6 };
  const card: Rect = wide
    ? { x: pad, y: h * 0.2, w: w * 0.52, h: h * 0.62 }
    : { x: pad, y: h * (story ? 0.43 : f.orient === "square" ? 0.46 : 0.47), w: w - 2 * pad, h: h * (story ? 0.26 : f.orient === "square" ? 0.3 : 0.28) };
  const inset = Math.max(16, 38 * u);
  return (
    <>
      <Photo frame={f} src={s.photo} treatment={s.treatment} rect={photo} />
      <Fade
        rect={photo}
        background={wide
          ? `linear-gradient(90deg, ${p.ground} 0%, ${withAlpha(p.ground, 0.55)} 16%, ${withAlpha(p.ground, 0)} 46%), linear-gradient(0deg, ${withAlpha(p.ground, 0.5)} 0%, ${withAlpha(p.ground, 0)} 30%)`
          : `linear-gradient(0deg, ${p.ground} 0%, ${withAlpha(p.ground, 0)} 42%), linear-gradient(180deg, ${withAlpha(p.ground, 0.72)} 0%, ${withAlpha(p.ground, 0)} 26%)`}
      />
      <Grain frame={f} />
      <Logo frame={f} />
      <Glass frame={f} rect={card} grow={!wide} photo={{ src: s.photo, rect: photo, treatment: s.treatment }}>
        <div style={{ position: "absolute", left: inset, top: 0, width: 64 * u, height: Math.max(2, 3 * u), background: p.support }} />
        <TextStack frame={f} slide={s} headlineScale={wide ? 0.86 : 0.95} style={{ height: wide ? "100%" : "auto", justifyContent: "center", padding: inset }} />
      </Glass>
      <Footer frame={f} text={s.footer} />
    </>
  );
}

/** A full-bleed scene with a framed detail photo pinned over it. */
export function DuoFrame({ frame: f, slide: s }: TemplateProps) {
  const { w, h, u, pad, preset: p } = f;
  const wide = f.orient === "wide";
  const full: Rect = { x: 0, y: 0, w, h };
  const tileW = wide ? h * 0.44 : w * (f.orient === "square" ? 0.36 : 0.4);
  const tile: Rect = {
    x: w - (wide ? pad * 1.5 : pad) - tileW,
    y: wide ? h * 0.16 : f.safe.top + h * (f.orient === "square" ? 0.15 : 0.13),
    w: tileW,
    h: tileW * 1.25,
  };
  const edge = Math.max(4, 7 * u);
  return (
    <>
      <Photo frame={f} src={s.photo} treatment={s.treatment} rect={full} />
      <Fade
        rect={full}
        background={wide
          ? `linear-gradient(75deg, ${p.ground} 0%, ${withAlpha(p.ground, 0.84)} 30%, ${withAlpha(p.ground, 0)} 68%), linear-gradient(0deg, ${withAlpha(p.ground, 0.85)} 0%, ${withAlpha(p.ground, 0)} 45%)`
          : `linear-gradient(0deg, ${p.ground} 0%, ${withAlpha(p.ground, 0.9)} 30%, ${withAlpha(p.ground, 0)} 62%), linear-gradient(180deg, ${withAlpha(p.ground, 0.7)} 0%, ${withAlpha(p.ground, 0)} 24%)`}
      />
      <div
        style={{
          position: "absolute", left: tile.x, top: tile.y, width: tile.w, height: tile.h,
          transform: "rotate(3deg)",
          border: `${edge}px solid ${p.isLight ? "#FFFFFF" : p.headline}`,
          borderRadius: 6 * u,
          boxShadow: `0 ${30 * u}px ${60 * u}px -${14 * u}px rgba(4, 12, 14, 0.65)`,
          overflow: "hidden",
          background: p.surface,
        }}
      >
        <Photo frame={f} src={s.photo2 || s.photo} treatment={s.treatment} rect={{ x: 0, y: 0, w: tile.w - edge * 2, h: tile.h - edge * 2 }} />
      </div>
      <Grain frame={f} />
      {s.focal.trim() && (
        <div style={{ position: "absolute", left: tile.x - 22 * u, top: tile.y + tile.h - 30 * u }}>
          <Pill frame={f} text={s.focal} />
        </div>
      )}
      <Logo frame={f} />
      <TextStack
        frame={f}
        slide={s}
        pill={false}
        headlineScale={wide ? 0.92 : 1}
        style={{ position: "absolute", left: pad, bottom: f.safe.bottom + pad * 1.75, width: wide ? w * 0.5 : w - 2 * pad }}
      />
      <Footer frame={f} text={s.footer} />
    </>
  );
}

/** A dated event: a focal date block breaks out of a frosted plate laid over the full photo. */
export function EventPlate({ frame: f, slide: s }: TemplateProps) {
  const { w, h, u, pad, preset: p } = f;
  const wide = f.orient === "wide";
  const story = f.safe.top > 0;
  const full: Rect = { x: 0, y: 0, w, h };
  const plate: Rect = wide
    ? { x: pad, y: h * (f.showBody ? 0.46 : 0.42), w: w - 2 * pad, h: h * (f.showBody ? 0.38 : 0.42) }
    : { x: pad, y: h * (story ? 0.5 : f.orient === "square" ? 0.5 : 0.53), w: w - 2 * pad, h: h * (story ? 0.3 : f.orient === "square" ? 0.33 : 0.3) };
  const blockW = Math.max(74, (wide ? 150 : 132) * u);
  const blockH = blockW * 1.1;
  const block: Rect = { x: plate.x + plate.w - blockW - Math.max(14, 28 * u), y: plate.y - blockH * (wide ? 0.42 : 0.72), w: blockW, h: blockH };
  const inset = Math.max(15, 32 * u);
  const stat = s.stat.trim();
  return (
    <>
      <Photo frame={f} src={s.photo} treatment={s.treatment} rect={full} />
      <Fade
        rect={full}
        background={`linear-gradient(0deg, ${withAlpha(p.ground, 0.94)} 0%, ${withAlpha(p.ground, 0.38)} 45%, ${withAlpha(p.ground, 0)} 70%), linear-gradient(180deg, ${withAlpha(p.ground, 0.66)} 0%, ${withAlpha(p.ground, 0)} 28%)`}
      />
      <Grain frame={f} />
      <Logo frame={f} />
      <Glass frame={f} rect={plate} photo={{ src: s.photo, rect: full, treatment: s.treatment }} tone={0.7}>
        <TextStack
          frame={f}
          slide={s}
          pill="outline"
          headlineScale={0.8}
          style={{
            height: "100%",
            justifyContent: "center",
            padding: inset,
            paddingRight: wide ? blockW + inset * 1.9 : inset,
            paddingTop: wide ? inset : blockH * 0.28 + inset,
          }}
        />
      </Glass>
      {(stat || s.statLabel.trim()) && (
        <div
          style={{
            position: "absolute", left: block.x, top: block.y, width: block.w, height: block.h,
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 2 * u,
            background: p.focal, color: p.focalText, borderRadius: 12 * u,
            boxShadow: `0 ${18 * u}px ${40 * u}px -${12 * u}px rgba(4, 12, 14, 0.7)`,
          }}
        >
          <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: Math.max(8.5, 13 * u), letterSpacing: "0.14em", textTransform: "uppercase", lineHeight: 1.2 }}>{s.statLabel}</span>
          <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: blockW * (stat.length > 3 ? 0.34 : 0.44), lineHeight: 1, textTransform: "uppercase" }}>{stat}</span>
        </div>
      )}
      <Footer frame={f} text={s.footer} />
    </>
  );
}
