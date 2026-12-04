import { forwardRef } from "react";
import { logo } from "@/components/admin/social/types";
import { getExportSize } from "@/lib/graphics/export";
import { PALETTE_PRESETS } from "@/lib/graphics/palette";
import { PhotoTreatment } from "./PhotoTreatment";
import type { PromoConfig } from "./types";

interface PromoCanvasProps {
  config: PromoConfig;
  photoSrc: string;
  previewScale: number;
}

export const PromoCanvas = forwardRef<HTMLDivElement, PromoCanvasProps>(
  ({ config, photoSrc, previewScale }, ref) => {
    const spec = getExportSize(config.sizeId);
    const preset = PALETTE_PRESETS.find((p) => p.id === config.presetId) ?? PALETTE_PRESETS[0];

    const isTall = spec.height > spec.width;
    const isCompact = spec.width <= 600;
    const pad = isCompact ? 32 : isTall ? 72 : 56;
    const logoW = isCompact ? 110 : isTall ? 180 : 164;
    const kickerSize = isCompact ? 12 : isTall ? 22 : 16;
    const headlineSize = isCompact
      ? config.template === "quote" ? 30 : 38
      : isTall
        ? config.template === "quote" ? 64 : 84
        : config.template === "quote" ? 48 : 64;
    const subtitleSize = isCompact ? 14 : isTall ? 28 : 20;
    const footerSize = isCompact ? 11 : isTall ? 20 : 14;
    const badgeSize = isCompact ? 12 : isTall ? 22 : 15;

    const showBigPrice = config.template === "price-offer" && config.priceOrStat.trim().length > 0;

    return (
      <div
        style={{
          width: spec.width * previewScale,
          height: spec.height * previewScale,
          overflow: "hidden",
          position: "relative",
          borderRadius: 8,
        }}
      >
        <div
          ref={ref}
          style={{
            width: spec.width,
            height: spec.height,
            transform: `scale(${previewScale})`,
            transformOrigin: "top left",
            position: "relative",
            overflow: "hidden",
            backgroundColor: preset.ground,
            color: preset.headline,
            fontFamily: "Montserrat, sans-serif",
          }}
        >
          <PhotoTreatment src={photoSrc} treatment={config.treatment} preset={preset} />

          <div
            style={{
              position: "relative",
              zIndex: 2,
              width: "100%",
              height: "100%",
              padding: pad,
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
            }}
          >
            {/* Top bar: Logo + single focal badge */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16 }}>
              <img
                src={logo}
                alt="Drake Fitness"
                crossOrigin="anonymous"
                style={{ width: logoW, height: "auto", objectFit: "contain" }}
              />
              {config.focalBadge.trim() && (
                <span
                  style={{
                    backgroundColor: preset.focal,
                    color: preset.focalText,
                    fontFamily: "Oswald, sans-serif",
                    fontWeight: 600,
                    fontSize: badgeSize,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                    padding: isCompact ? "6px 12px" : "8px 18px",
                    borderRadius: 4,
                    whiteSpace: "nowrap",
                  }}
                >
                  {config.focalBadge}
                </span>
              )}
            </div>

            {/* Main copy block */}
            <div
              style={{
                maxWidth: isTall ? "100%" : "74%",
                marginTop: isTall ? "auto" : 0,
                marginBottom: isTall ? 40 : 0,
              }}
            >
              {config.kicker.trim() && (
                <div
                  style={{
                    color: preset.support,
                    fontSize: kickerSize,
                    fontWeight: 600,
                    letterSpacing: "0.14em",
                    textTransform: "uppercase",
                    marginBottom: isCompact ? 8 : 14,
                  }}
                >
                  {config.kicker}
                </div>
              )}

              {showBigPrice && (
                <div
                  style={{
                    fontFamily: "Oswald, sans-serif",
                    fontWeight: 700,
                    fontSize: headlineSize * 1.25,
                    lineHeight: 0.95,
                    color: preset.focal,
                    marginBottom: isCompact ? 6 : 12,
                  }}
                >
                  {config.priceOrStat}
                </div>
              )}

              <h2
                style={{
                  fontFamily: "Oswald, sans-serif",
                  fontWeight: 600,
                  fontSize: headlineSize,
                  lineHeight: 1.04,
                  textTransform: "uppercase",
                  color: preset.headline,
                  margin: 0,
                  textWrap: "balance",
                }}
              >
                {config.headline}
              </h2>

              {config.subtitle.trim() && (
                <p
                  style={{
                    color: preset.body,
                    fontSize: subtitleSize,
                    lineHeight: 1.45,
                    fontWeight: 500,
                    marginTop: isCompact ? 10 : 16,
                    marginBottom: 0,
                    maxWidth: isTall ? "92%" : "88%",
                  }}
                >
                  {config.subtitle}
                </p>
              )}
            </div>

            {/* Footer signature */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                fontSize: footerSize,
                color: preset.body,
                borderTop: `1px solid ${preset.support}40`,
                paddingTop: isCompact ? 10 : 14,
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <span
                  style={{
                    display: "inline-block",
                    width: isCompact ? 22 : 34,
                    height: 3,
                    backgroundColor: preset.support,
                  }}
                />
                {config.footerNote}
              </span>
              {!showBigPrice && config.priceOrStat.trim() && (
                <span
                  style={{
                    fontFamily: "Oswald, sans-serif",
                    fontWeight: 600,
                    color: preset.headline,
                    letterSpacing: "0.06em",
                  }}
                >
                  {config.priceOrStat}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
);

PromoCanvas.displayName = "PromoCanvas";