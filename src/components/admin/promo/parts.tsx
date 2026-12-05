import type { CSSProperties, ReactNode } from "react";
import { GRAPHIC_FONTS } from "@/lib/graphics/fonts";
import { withAlpha } from "@/lib/graphics/palette";
import { fitText, type Frame, type Rect } from "./frame";
import { logoOnDark, logoOnLight } from "./photos";
import type { PhotoTreatmentId, PromoSlide } from "./types";

export const DISPLAY = GRAPHIC_FONTS.display;
export const TEXT = GRAPHIC_FONTS.text;

export const abs = (rect: Rect): CSSProperties => ({ position: "absolute", left: rect.x, top: rect.y, width: rect.w, height: rect.h });

function photoFilter(treatment: PhotoTreatmentId, frame: Frame): string {
  switch (treatment) {
    case "natural": return "contrast(1.04) saturate(1.04)";
    case "duotone": return `${frame.fx.duotone} contrast(1.06)`;
    case "mono": return "grayscale(1) contrast(1.18) brightness(0.96)";
    default: return "contrast(1.12) saturate(0.84) brightness(0.92)";
  }
}

const cover: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", maxWidth: "none", objectFit: "cover" };

interface PhotoProps {
  frame: Frame;
  src: string;
  treatment: PhotoTreatmentId;
  rect: Rect;
  radius?: number | string;
  style?: CSSProperties;
  children?: ReactNode;
}

/** A graded photo in its own clipped plane. Children are drawn above the picture, inside the same clip. */
export function Photo({ frame, src, treatment, rect, radius = 0, style, children }: PhotoProps) {
  return (
    <div style={{ ...abs(rect), overflow: "hidden", borderRadius: radius, ...style }}>
      <img src={src} alt="" crossOrigin="anonymous" draggable={false} style={{ ...cover, filter: photoFilter(treatment, frame) }} />
      {treatment === "cinematic" && <div style={{ position: "absolute", inset: 0, background: frame.preset.tint, opacity: 0.2, mixBlendMode: "color" }} />}
      {children}
    </div>
  );
}

/** A gradient plane. Fades are drawn in the ground colour, so they export identically everywhere (no CSS masks). */
export function Fade({ rect, background }: { rect: Rect; background: string }) {
  return <div style={{ ...abs(rect), background, pointerEvents: "none" }} />;
}

/** Fine film grain over the whole canvas: ties photo and flat colour into one surface. */
export function Grain({ frame, opacity = 0.08 }: { frame: Frame; opacity?: number }) {
  return (
    <svg width={frame.w} height={frame.h} aria-hidden style={{ position: "absolute", inset: 0, opacity, mixBlendMode: "overlay", pointerEvents: "none" }}>
      <rect width="100%" height="100%" filter={frame.fx.grain} />
    </svg>
  );
}

export function Logo({ frame, x, y }: { frame: Frame; x?: number; y?: number }) {
  const width = Math.max(92, 150 * frame.u);
  return (
    <img
      src={frame.preset.isLight ? logoOnLight : logoOnDark}
      alt="Drake Fitness"
      crossOrigin="anonymous"
      draggable={false}
      style={{ position: "absolute", left: x ?? frame.pad, top: y ?? frame.safe.top + frame.pad * 0.7, width, height: "auto", maxWidth: "none" }}
    />
  );
}

interface GlassProps {
  frame: Frame;
  rect: Rect;
  radius?: number;
  /** The photo underneath, so its blurred copy lines up exactly with what the plate covers. */
  photo?: { src: string; rect: Rect; treatment: PhotoTreatmentId };
  /** How much of the surface colour covers the blur: 1 is solid. */
  tone?: number;
  /** Treat the rect's height as a minimum and let the plate grow downward with its content. */
  grow?: boolean;
  style?: CSSProperties;
  children?: ReactNode;
}

/** A frosted plate: blurred photo, a wash of the surface colour, a hairline edge and a deep soft shadow. */
export function Glass({ frame, rect, radius, photo, tone = 0.76, grow = false, style, children }: GlassProps) {
  const { u, preset: p } = frame;
  return (
    <div
      style={{
        ...abs(rect),
        ...(grow ? { height: "auto", minHeight: rect.h, display: "flex", flexDirection: "column", justifyContent: "center" } : null),
        overflow: "hidden",
        borderRadius: radius ?? 18 * u,
        border: `${Math.max(1, 1.2 * u)}px solid ${withAlpha(p.headline, 0.16)}`,
        boxShadow: `0 ${34 * u}px ${70 * u}px -${20 * u}px rgba(4, 12, 14, ${p.isLight ? 0.3 : 0.62})`,
        ...style,
      }}
    >
      {photo && (
        <img
          src={photo.src}
          alt=""
          crossOrigin="anonymous"
          draggable={false}
          style={{
            position: "absolute",
            left: photo.rect.x - rect.x,
            top: photo.rect.y - rect.y,
            width: photo.rect.w,
            height: photo.rect.h,
            maxWidth: "none",
            objectFit: "cover",
            filter: `${photoFilter(photo.treatment, frame)} blur(${Math.max(8, 26 * u)}px)`,
            transform: "scale(1.08)",
          }}
        />
      )}
      <div style={{ position: "absolute", inset: 0, background: withAlpha(p.surface, tone) }} />
      <div style={{ position: "relative", width: "100%", height: grow ? "auto" : "100%" }}>{children}</div>
    </div>
  );
}

export function Kicker({ frame, text, color }: { frame: Frame; text: string; color?: string }) {
  if (!text.trim()) return null;
  const tone = color ?? frame.preset.support;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 * frame.u, fontFamily: TEXT, fontWeight: 600, fontSize: frame.type.kicker, lineHeight: 1.25, letterSpacing: "0.16em", textTransform: "uppercase", color: tone }}>
      <span style={{ flex: "none", width: 26 * frame.u, height: Math.max(2, 2 * frame.u), background: tone }} />
      <span>{text}</span>
    </div>
  );
}

export function Pill({ frame, text, variant = "focal" }: { frame: Frame; text: string; variant?: "focal" | "outline" }) {
  if (!text.trim()) return null;
  const { u, preset: p } = frame;
  const filled = variant === "focal";
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        alignSelf: "flex-start",
        fontFamily: DISPLAY,
        fontWeight: 600,
        fontSize: frame.type.pill,
        lineHeight: 1.2,
        letterSpacing: "0.1em",
        textTransform: "uppercase",
        whiteSpace: "nowrap",
        padding: "0.55em 1.15em",
        borderRadius: 999,
        background: filled ? p.focal : "transparent",
        color: filled ? p.focalText : p.headline,
        border: filled ? "none" : `${Math.max(1, 1.5 * u)}px solid ${withAlpha(p.headline, 0.55)}`,
        boxShadow: filled ? `0 ${10 * u}px ${24 * u}px -${8 * u}px ${withAlpha(p.focal, 0.6)}` : "none",
      }}
    >
      {text}
    </span>
  );
}

interface TextStackProps {
  frame: Frame;
  slide: PromoSlide;
  /** Multiplier on the canvas headline size, for layouts with a narrower text column. */
  headlineScale?: number;
  /** Headline length that still sets at full size. */
  comfortable?: number;
  pill?: "focal" | "outline" | false;
  kicker?: boolean;
  style?: CSSProperties;
}

/** Kicker, headline, supporting line and pill in the same rhythm on every layout. */
export function TextStack({ frame, slide, headlineScale = 1, comfortable = 22, pill = "focal", kicker = true, style }: TextStackProps) {
  const { u, preset: p } = frame;
  const size = fitText(slide.headline, frame.type.headline * headlineScale, comfortable);
  return (
    <div style={{ display: "flex", flexDirection: "column", ...style }}>
      {kicker && <Kicker frame={frame} text={slide.kicker} />}
      <div
        style={{
          marginTop: kicker && slide.kicker.trim() ? Math.max(6, 14 * u) : 0,
          fontFamily: DISPLAY,
          fontWeight: 600,
          fontSize: size,
          lineHeight: 1.03,
          letterSpacing: "0.005em",
          textTransform: "uppercase",
          color: p.headline,
          textWrap: "balance",
        } as CSSProperties}
      >
        {slide.headline}
      </div>
      {frame.showBody && slide.subtitle.trim() && (
        <div style={{ marginTop: Math.max(6, 14 * u), fontFamily: TEXT, fontWeight: 400, fontSize: frame.type.body, lineHeight: 1.45, color: p.body, maxWidth: "34em" }}>
          {slide.subtitle}
        </div>
      )}
      {pill && slide.focal.trim() && (
        <div style={{ marginTop: Math.max(10, 22 * u), display: "flex" }}>
          <Pill frame={frame} text={slide.focal} variant={pill} />
        </div>
      )}
    </div>
  );
}

/** The signature line along the bottom edge. */
export function Footer({ frame, text }: { frame: Frame; text: string }) {
  if (!text.trim()) return null;
  const { u, pad, preset: p } = frame;
  return (
    <div
      style={{
        position: "absolute",
        left: pad,
        right: pad,
        bottom: frame.safe.bottom + pad * 0.72,
        display: "flex",
        alignItems: "center",
        gap: 12 * u,
        fontFamily: TEXT,
        fontWeight: 600,
        fontSize: frame.type.footer,
        lineHeight: 1.2,
        letterSpacing: "0.05em",
        color: p.body,
        whiteSpace: "nowrap",
        overflow: "hidden",
      }}
    >
      <span style={{ flex: "none", width: 34 * u, height: Math.max(2, 2.5 * u), background: p.support }} />
      <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{text}</span>
    </div>
  );
}
