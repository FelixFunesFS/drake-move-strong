import type { CSSProperties } from "react";
import { withAlpha } from "@/lib/graphics/palette";
import { fitText, type Rect, type TemplateProps } from "../frame";
import { DISPLAY, Fade, Footer, Grain, Kicker, Logo, Photo, Pill, TEXT, TextStack } from "../parts";

/** One giant word behind an arched photo, continuing across it as an outline. */
export function TypeInterlock({ frame: f, slide: s }: TemplateProps) {
  const { w, h, u, pad } = f;
  const p = f.preset;
  const wide = f.orient === "wide";
  const story = f.safe.top > 0;
  const word = (s.ghostWord.trim() || "STRONG").toUpperCase();
  const win: Rect = wide
    ? { x: w * 0.56, y: pad, w: w * 0.44 - pad, h: h - 2 * pad }
    : { x: w * 0.16, y: f.safe.top + h * (story ? 0.085 : 0.115), w: w * 0.68, h: h * (story ? 0.4 : 0.43) };
  const size = wide ? Math.min(h * 0.56, (w * 0.94) / (word.length * 0.5)) : Math.min(w * 0.36, (w * 1.02) / (word.length * 0.5));
  const top = wide ? h * 0.46 - size * 0.6 : win.y + win.h - size * 0.62;
  const arch = `${win.w / 2}px ${win.w / 2}px ${16 * u}px ${16 * u}px`;
  // The same word is set twice at one position: filled behind the photo, outlined on top of it.
  const wordStyle: CSSProperties = {
    position: "absolute", top, fontFamily: DISPLAY, fontWeight: 700, fontSize: size, lineHeight: 1, letterSpacing: "0.01em", whiteSpace: "nowrap",
    ...(wide ? { left: pad * 0.5 } : { left: 0, width: w, textAlign: "center" }),
  };
  return (
    <>
      <Fade rect={{ x: 0, y: 0, w, h }} background={`radial-gradient(ellipse at ${wide ? "72% 40%" : "50% 34%"}, ${withAlpha(p.tint, p.isLight ? 0.22 : 0.5)} 0%, ${withAlpha(p.tint, 0)} 62%)`} />
      <div style={{ ...wordStyle, color: withAlpha(p.headline, p.isLight ? 0.1 : 0.11) }}>{word}</div>
      <Photo frame={f} src={s.photo} treatment={s.treatment} rect={win} radius={arch} style={{ boxShadow: `0 ${30 * u}px ${70 * u}px -${24 * u}px rgba(4, 12, 14, ${p.isLight ? 0.35 : 0.7})` }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(0deg, rgba(4, 12, 14, 0.45) 0%, rgba(4, 12, 14, 0) 45%)" }} />
        <div style={{ ...wordStyle, top: top - win.y, left: (wide ? pad * 0.5 : 0) - win.x, color: "transparent", WebkitTextStroke: `${Math.max(1.2, 2.2 * u)}px rgba(255, 255, 255, 0.88)` }}>{word}</div>
      </Photo>
      <Grain frame={f} opacity={0.06} />
      <Logo frame={f} />
      <TextStack
        frame={f}
        slide={s}
        headlineScale={0.92}
        style={{ position: "absolute", left: pad, bottom: f.safe.bottom + pad * 1.75, width: wide ? w * 0.5 : w - 2 * pad }}
      />
      <Footer frame={f} text={s.footer} />
    </>
  );
}

/** One number read first: the price overlaps the photo edge inside thin rings. */
export function OfferSpotlight({ frame: f, slide: s }: TemplateProps) {
  const { w, h, u, pad } = f;
  const p = f.preset;
  const wide = f.orient === "wide";
  const photo: Rect = wide ? { x: w * 0.48, y: 0, w: w * 0.52, h } : { x: 0, y: 0, w, h: h * 0.5 };
  const stat = s.stat.trim();
  const size = wide ? Math.min(h * 0.34, (w * 0.46) / (Math.max(stat.length, 2) * 0.52)) : Math.min(h * 0.2, (w * 0.8) / (Math.max(stat.length, 2) * 0.52));
  const centre = wide ? { x: w * 0.46, y: h * 0.44 } : { x: w * 0.3, y: h * 0.5 };
  const reach = wide ? h : w;
  return (
    <>
      <Photo frame={f} src={s.photo} treatment={s.treatment} rect={photo} />
      <Fade
        rect={photo}
        background={wide
          ? `linear-gradient(90deg, ${p.ground} 0%, ${withAlpha(p.ground, 0.6)} 26%, ${withAlpha(p.ground, 0)} 62%), linear-gradient(0deg, ${withAlpha(p.ground, 0.55)} 0%, ${withAlpha(p.ground, 0)} 35%)`
          : `linear-gradient(0deg, ${p.ground} 0%, ${withAlpha(p.ground, 0.5)} 28%, ${withAlpha(p.ground, 0)} 55%), linear-gradient(180deg, ${withAlpha(p.ground, 0.7)} 0%, ${withAlpha(p.ground, 0)} 26%)`}
      />
      {[0.3, 0.44, 0.6].map((ratio) => (
        <div
          key={ratio}
          style={{
            position: "absolute", left: centre.x - reach * ratio, top: centre.y - reach * ratio, width: reach * ratio * 2, height: reach * ratio * 2,
            borderRadius: "50%", border: `${Math.max(1, 1.2 * u)}px solid ${withAlpha(p.support, 0.3)}`,
          }}
        />
      ))}
      <Grain frame={f} opacity={0.06} />
      <Logo frame={f} />
      <div
        style={{
          position: "absolute", left: pad, width: wide ? w * 0.56 : w - 2 * pad,
          top: wide ? h * 0.22 : h * 0.36, bottom: f.safe.bottom + pad * 1.7,
          display: "flex", flexDirection: "column", justifyContent: "center",
        }}
      >
        <Kicker frame={f} text={s.kicker} />
        <div style={{ display: "flex", alignItems: "flex-end", gap: 14 * u, marginTop: Math.max(4, 8 * u) }}>
          <span style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: size, lineHeight: 0.95, letterSpacing: "-0.01em", color: p.focal, textShadow: `0 ${8 * u}px ${30 * u}px ${withAlpha(p.ground, 0.55)}` }}>{stat}</span>
          {s.statLabel.trim() && (
            <span style={{ paddingBottom: size * 0.13, fontFamily: TEXT, fontWeight: 600, fontSize: f.type.kicker * 1.05, lineHeight: 1.25, letterSpacing: "0.14em", textTransform: "uppercase", color: p.headline, maxWidth: "9em" }}>{s.statLabel}</span>
          )}
        </div>
        <TextStack frame={f} slide={s} kicker={false} pill="outline" headlineScale={0.6} comfortable={26} style={{ marginTop: Math.max(6, 12 * u) }} />
      </div>
      <Footer frame={f} text={s.footer} />
    </>
  );
}

/** Words lead: a quote beside a tall photo slab with a proof chip overlapping its corner. */
export function QuoteMonolith({ frame: f, slide: s }: TemplateProps) {
  const { w, h, u, pad } = f;
  const p = f.preset;
  const wide = f.orient === "wide";
  const slab: Rect = wide
    ? { x: w - pad - w * 0.24, y: pad, w: w * 0.24, h: h - 2 * pad }
    : { x: pad, y: f.safe.top + pad * 2.3, w: w - 2 * pad, h: h * (f.orient === "square" ? 0.27 : 0.3) };
  const chipW = Math.max(84, 158 * u);
  const chip = wide ? { x: slab.x - chipW * 0.36, y: slab.y + slab.h - Math.max(62, 128 * u) } : { x: slab.x + slab.w - chipW - 26 * u, y: slab.y + slab.h - Math.max(34, 62 * u) };
  const quoteSize = fitText(s.headline, Math.max(17, 46 * u), wide ? 64 : 80, 0.62);
  return (
    <>
      <Fade rect={{ x: 0, y: 0, w, h }} background={`radial-gradient(ellipse at 12% 8%, ${withAlpha(p.tint, p.isLight ? 0.2 : 0.42)} 0%, ${withAlpha(p.tint, 0)} 60%)`} />
      <div style={{ position: "absolute", left: pad * 0.55, top: wide ? h * 0.1 : slab.y + slab.h - 20 * u, fontFamily: "Georgia, 'Times New Roman', serif", fontWeight: 700, fontSize: (wide ? h : w) * 0.78, lineHeight: 0.8, color: withAlpha(p.support, 0.2) }}>“</div>
      <Photo frame={f} src={s.photo} treatment={s.treatment} rect={slab} radius={16 * u} style={{ boxShadow: `0 ${30 * u}px ${60 * u}px -${22 * u}px rgba(4, 12, 14, ${p.isLight ? 0.35 : 0.7})` }} />
      <Grain frame={f} opacity={0.06} />
      <Logo frame={f} />
      {(s.stat.trim() || s.statLabel.trim()) && (
        <div
          style={{
            position: "absolute", left: chip.x, top: chip.y, width: chipW, padding: `${Math.max(8, 16 * u)}px ${Math.max(10, 18 * u)}px`,
            background: p.surface, borderRadius: 12 * u, border: `${Math.max(1, 1.2 * u)}px solid ${withAlpha(p.headline, 0.14)}`,
            boxShadow: `0 ${22 * u}px ${44 * u}px -${14 * u}px rgba(4, 12, 14, ${p.isLight ? 0.3 : 0.7})`,
          }}
        >
          <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: Math.max(20, 44 * u), lineHeight: 1, color: p.headline }}>{s.stat}</div>
          <div style={{ marginTop: 4 * u, fontFamily: TEXT, fontWeight: 600, fontSize: Math.max(7.5, 11 * u), lineHeight: 1.25, letterSpacing: "0.14em", textTransform: "uppercase", color: p.support }}>{s.statLabel}</div>
        </div>
      )}
      <div
        style={{
          position: "absolute", left: pad, bottom: f.safe.bottom + pad * 1.7,
          ...(wide ? { top: h * 0.24, width: w - 3 * pad - slab.w - chipW * 0.2 } : { top: slab.y + slab.h + Math.max(34, 70 * u), width: w - 2 * pad }),
          display: "flex", flexDirection: "column", justifyContent: "center",
        }}
      >
        <Kicker frame={f} text={s.kicker} />
        <div style={{ marginTop: Math.max(6, 14 * u), fontFamily: DISPLAY, fontWeight: 600, fontSize: quoteSize, lineHeight: 1.16, color: p.headline, textWrap: "pretty" } as CSSProperties}>{s.headline}</div>
        <div style={{ marginTop: Math.max(8, 20 * u), display: "flex", alignItems: "center", gap: 12 * u }}>
          <span style={{ flex: "none", width: 36 * u, height: Math.max(2.5, 4 * u), background: p.focal, borderRadius: 2 }} />
          <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: f.type.kicker * 1.05, letterSpacing: "0.12em", textTransform: "uppercase", color: p.headline, whiteSpace: "nowrap" }}>{s.focal}</span>
          {f.showBody && s.subtitle.trim() && <span style={{ fontFamily: TEXT, fontSize: f.type.footer * 1.1, color: p.body }}>{s.subtitle}</span>}
        </div>
      </div>
      <Footer frame={f} text={s.footer} />
    </>
  );
}

/** A raised timetable board over a toned photo band. Rows that do not fit are counted, never squeezed. */
export function ScheduleBoard({ frame: f, slide: s }: TemplateProps) {
  const { w, h, u, pad } = f;
  const p = f.preset;
  const wide = f.orient === "wide";
  const story = f.safe.top > 0;
  const band: Rect = wide ? { x: 0, y: 0, w: w * 0.46, h } : { x: 0, y: 0, w, h: h * 0.36 };
  const board: Rect = wide
    ? { x: w * 0.42, y: pad * 0.9, w: w * 0.58 - pad, h: h - pad * 1.8 }
    : { x: pad, y: h * (story ? 0.36 : 0.34), w: w - 2 * pad, h: h * (story ? 0.4 : f.orient === "square" ? 0.47 : 0.49) };
  const inset = Math.max(12, 22 * u);
  const rowH = Math.max(30, 54 * u);
  const capacity = Math.max(1, Math.floor((board.h - inset * 2) / rowH));
  const overflow = s.rows.length > capacity;
  const shown = overflow ? s.rows.slice(0, capacity - 1) : s.rows;
  const small = Math.max(9, 12 * u);
  return (
    <>
      <Photo frame={f} src={s.photo} treatment={s.treatment} rect={band} />
      <Fade
        rect={band}
        background={wide
          ? `linear-gradient(90deg, ${withAlpha(p.ground, 0.3)} 0%, ${p.ground} 100%), linear-gradient(0deg, ${withAlpha(p.ground, 0.9)} 0%, ${withAlpha(p.ground, 0)} 60%), linear-gradient(180deg, ${withAlpha(p.ground, 0.7)} 0%, ${withAlpha(p.ground, 0)} 30%)`
          : `linear-gradient(0deg, ${p.ground} 0%, ${withAlpha(p.ground, 0.72)} 50%, ${withAlpha(p.ground, 0.5)} 100%)`}
      />
      <Grain frame={f} opacity={0.06} />
      <Logo frame={f} />
      <TextStack
        frame={f}
        slide={s}
        pill={wide ? "focal" : false}
        headlineScale={wide ? 0.9 : 1}
        comfortable={12}
        style={wide
          ? { position: "absolute", left: pad, bottom: pad * 1.75, width: w * 0.34 }
          : { position: "absolute", left: pad, top: f.safe.top + pad * 2.3, width: w - 2 * pad }}
      />
      <div
        style={{
          position: "absolute", left: board.x, top: board.y, width: board.w, height: board.h, padding: inset,
          background: p.surface, borderRadius: 16 * u, border: `${Math.max(1, 1.2 * u)}px solid ${withAlpha(p.headline, 0.14)}`,
          boxShadow: `0 ${34 * u}px ${70 * u}px -${22 * u}px rgba(4, 12, 14, ${p.isLight ? 0.28 : 0.7})`,
          display: "flex", flexDirection: "column", justifyContent: "center",
        }}
      >
        {shown.map((row, index) => {
          const newDay = index === 0 || shown[index - 1].day !== row.day;
          return (
            <div
              key={`${row.day}-${row.time}-${row.name}-${index}`}
              style={{
                height: rowH, display: "grid", gridTemplateColumns: `${Math.max(30, 56 * u)}px ${Math.max(60, 112 * u)}px 1fr auto`, alignItems: "center", columnGap: Math.max(6, 12 * u),
                borderTop: index === 0 ? "none" : `1px solid ${withAlpha(p.headline, newDay ? 0.22 : 0.08)}`,
              }}
            >
              <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: small, letterSpacing: "0.14em", color: p.support }}>{newDay ? row.day : ""}</span>
              <span style={{ justifySelf: "start", fontFamily: DISPLAY, fontWeight: 600, fontSize: Math.max(11, 19 * u), lineHeight: 1, color: p.headline, background: withAlpha(p.headline, 0.09), borderRadius: 6 * u, padding: "0.32em 0.55em", whiteSpace: "nowrap" }}>{row.time}</span>
              <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: Math.max(11.5, 19 * u), color: p.headline, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{row.name}</span>
              {row.tag ? <span style={{ fontFamily: TEXT, fontWeight: 600, fontSize: Math.max(8, 11 * u), letterSpacing: "0.12em", textTransform: "uppercase", color: p.support, border: `1px solid ${withAlpha(p.support, 0.55)}`, borderRadius: 999, padding: "0.3em 0.75em" }}>{row.tag}</span> : <span />}
            </div>
          );
        })}
        {overflow && (
          <div style={{ height: rowH, display: "flex", alignItems: "center", borderTop: `1px solid ${withAlpha(p.headline, 0.22)}`, fontFamily: TEXT, fontWeight: 600, fontSize: small * 1.1, color: p.body }}>
            + {s.rows.length - shown.length} more classes · drake.fitness/schedule
          </div>
        )}
        {s.rows.length === 0 && <div style={{ fontFamily: TEXT, fontSize: f.type.body, color: p.body, textAlign: "center" }}>Add classes to fill the board.</div>}
      </div>
      {!wide && s.focal.trim() && (
        <div style={{ position: "absolute", left: pad, top: board.y + board.h + Math.max(12, 26 * u) }}>
          <Pill frame={f} text={s.focal} />
        </div>
      )}
      <Footer frame={f} text={s.footer} />
    </>
  );
}
