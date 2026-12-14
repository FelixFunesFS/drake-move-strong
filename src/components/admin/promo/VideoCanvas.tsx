import { forwardRef, useEffect, useRef } from "react";
import { installGraphicFonts } from "@/lib/graphics/fonts";
import { drawVideoFrame } from "./videoRenderer";
import { getVideoFormat, type VideoDesign } from "./videoTypes";

interface VideoCanvasProps {
  video: HTMLVideoElement | null;
  design: VideoDesign;
  safeZones: boolean;
  timeOffset?: number;
  cutStart?: number; cutEnd?: number; hasPrevious?: boolean; hasNext?: boolean;
}

export const VideoCanvas = forwardRef<HTMLCanvasElement, VideoCanvasProps>(function VideoCanvas({ video, design, safeZones, timeOffset = 0, cutStart = 0, cutEnd = 15, hasPrevious = false, hasNext = false }, ref) {
  const localRef = useRef<HTMLCanvasElement | null>(null);
  const format = getVideoFormat(design.format);

  useEffect(() => {
    let active = true;
    let frame = 0;
    const render = () => {
      if (!active) return;
      const canvas = localRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) drawVideoFrame(ctx, video, design, canvas.width, canvas.height, (video?.currentTime ?? design.trimStart) + timeOffset, safeZones, { localTime: (video?.currentTime ?? cutStart) - cutStart, length: cutEnd - cutStart, hasPrevious, hasNext });
      frame = requestAnimationFrame(render);
    };
    render();
    void installGraphicFonts().catch(() => undefined);
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [video, design, safeZones, timeOffset, format.width, format.height, cutStart, cutEnd, hasPrevious, hasNext]);

  return (
    <canvas
      ref={(node) => {
        localRef.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      width={format.width}
      height={format.height}
      className="block h-full w-full"
      role="img"
      aria-label={`${format.label} preview using the ${design.recipe} motion recipe. Your footage stays unchanged; branded words and motion are layered on top.`}
    />
  );
});
