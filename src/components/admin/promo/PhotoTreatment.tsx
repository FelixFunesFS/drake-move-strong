import { useId } from "react";
import { buildDuotoneMatrix, GRAPHICS_PALETTE, type GraphicsPalettePreset } from "@/lib/graphics/palette";
import type { PhotoTreatmentId } from "./types";

interface PhotoTreatmentProps {
  src: string;
  treatment: PhotoTreatmentId;
  preset: GraphicsPalettePreset;
}

export function PhotoTreatment({ src, treatment, preset }: PhotoTreatmentProps) {
  const uid = useId().replace(/:/g, "");
  const duotoneId = `duotone-${uid}`;
  const grainId = `grain-${uid}`;

  const isDuotoneTeal = treatment === "duotone-teal";
  const isDuotoneClay = treatment === "duotone-clay";
  const isDuotone = isDuotoneTeal || isDuotoneClay;

  const matrix = isDuotoneTeal
    ? buildDuotoneMatrix(GRAPHICS_PALETTE.ground.ink, GRAPHICS_PALETTE.ground.teal)
    : buildDuotoneMatrix(GRAPHICS_PALETTE.ground.ink, GRAPHICS_PALETTE.support.clay);

  const maskGradient =
    treatment === "mask-bottom"
      ? `linear-gradient(0deg, ${preset.ground}F5 0%, ${preset.ground}D9 38%, ${preset.ground}40 72%, ${preset.ground}1A 100%)`
      : treatment === "mask-left"
        ? `linear-gradient(90deg, ${preset.ground}F5 0%, ${preset.ground}E0 42%, ${preset.ground}4D 74%, ${preset.ground}14 100%), linear-gradient(0deg, ${preset.ground}D9 0%, transparent 55%)`
        : `linear-gradient(90deg, ${preset.ground}E6 0%, ${preset.ground}B3 45%, ${preset.ground}33 85%), linear-gradient(0deg, ${preset.ground}E6 0%, transparent 60%)`;

  return (
    <>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
        <defs>
          <filter id={duotoneId} colorInterpolationFilters="sRGB">
            <feColorMatrix type="saturate" values="0" />
            <feColorMatrix type="matrix" values={matrix} />
          </filter>
          <filter id={grainId}>
            <feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
        </defs>
      </svg>

      <img
        src={src}
        alt=""
        crossOrigin="anonymous"
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          filter: isDuotone
            ? `url(#${duotoneId}) contrast(1.08)`
            : "contrast(1.12) saturate(0.82) brightness(0.88)",
        }}
      />

      {!isDuotone && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: preset.tint,
            opacity: 0.22,
            mixBlendMode: "color",
          }}
        />
      )}

      <div style={{ position: "absolute", inset: 0, background: maskGradient }} />

      {treatment === "cinematic" && (
        <>
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `radial-gradient(ellipse at center, transparent 45%, ${preset.ground}CC 100%)`,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              filter: `url(#${grainId})`,
              opacity: 0.06,
              mixBlendMode: "overlay",
            }}
          />
        </>
      )}
    </>
  );
}