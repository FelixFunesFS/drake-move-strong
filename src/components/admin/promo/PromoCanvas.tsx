import { forwardRef, useEffect, useId, useMemo } from "react";
import { installGraphicFonts } from "@/lib/graphics/fonts";
import { getExportSize, type ExportSizeId } from "@/lib/graphics/export";
import { buildDuotoneMatrix, getPreset } from "@/lib/graphics/palette";
import { buildFrame } from "./frame";
import { TEXT } from "./parts";
import { TEMPLATE_RENDERERS } from "./templates";
import type { PromoSlide } from "./types";

interface PromoCanvasProps {
  slide: PromoSlide;
  sizeId: ExportSizeId;
  /** Display scale only; the ref always points at the full-size graphic that is exported. */
  scale: number;
}

export const PromoCanvas = forwardRef<HTMLDivElement, PromoCanvasProps>(({ slide, sizeId, scale }, ref) => {
  const uid = useId().replace(/:/g, "");
  const spec = getExportSize(sizeId);
  const preset = getPreset(slide.presetId);
  const frame = useMemo(
    () => buildFrame(spec, preset, { duotone: `url(#duo-${uid})`, grain: `url(#grain-${uid})` }),
    [spec, preset, uid],
  );
  const Template = TEMPLATE_RENDERERS[slide.template] ?? TEMPLATE_RENDERERS["floating-card"];

  // If the font files cannot be fetched the graphic still draws in the site fonts; export reports the failure.
  useEffect(() => { installGraphicFonts().catch(() => undefined); }, []);

  return (
    <div style={{ width: spec.width * scale, height: spec.height * scale, position: "relative", overflow: "hidden", borderRadius: 6, flex: "none" }}>
      <div
        ref={ref}
        role="img"
        aria-label={`${slide.headline || "Graphic"} — ${spec.label} preview`}
        style={{
          width: spec.width,
          height: spec.height,
          transform: `scale(${scale})`,
          transformOrigin: "top left",
          position: "relative",
          overflow: "hidden",
          backgroundColor: preset.ground,
          color: preset.headline,
          fontFamily: TEXT,
          lineHeight: 1.2,
          textAlign: "left",
          letterSpacing: "normal",
        }}
      >
        <svg width="0" height="0" aria-hidden style={{ position: "absolute" }}>
          <defs>
            <filter id={`duo-${uid}`} colorInterpolationFilters="sRGB">
              <feColorMatrix type="saturate" values="0" />
              <feColorMatrix type="matrix" values={buildDuotoneMatrix(preset.duotoneShadow, preset.duotoneHighlight)} />
            </filter>
            <filter id={`grain-${uid}`}>
              <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" stitchTiles="stitch" />
              <feColorMatrix type="saturate" values="0" />
            </filter>
          </defs>
        </svg>
        <Template frame={frame} slide={slide} />
      </div>
    </div>
  );
});

PromoCanvas.displayName = "PromoCanvas";
