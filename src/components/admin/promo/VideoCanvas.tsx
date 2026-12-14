import { forwardRef, useEffect, useRef } from "react";
import { installGraphicFonts } from "@/lib/graphics/fonts";
import { drawVideoFrame } from "./videoRenderer";
import { getVideoFormat, type VideoDesign } from "./videoTypes";

interface VideoCanvasProps {
  video: HTMLVideoElement | null;
  design: VideoDesign;
  safeZones: boolean;
  timeOffset?: number;
  openingDesignKey?: string;
  cutStart?: number; cutEnd?: number; hasPrevious?: boolean; hasNext?: boolean; cutIndex?: number; cutCount?: number;
}

export const VideoCanvas = forwardRef<HTMLCanvasElement, VideoCanvasProps>(function VideoCanvas({ video, design, safeZones, timeOffset = 0, cutStart = 0, cutEnd = 15, hasPrevious = false, hasNext = false, cutIndex = 0, cutCount = 1, openingDesignKey }, ref) {
  const localRef = useRef<HTMLCanvasElement | null>(null);
  const openingRef = useRef<HTMLCanvasElement | null>(null);
  const openingKey = useRef("");
  const format = getVideoFormat(design.format);

  useEffect(() => { void installGraphicFonts().then(() => { openingRef.current = null; }).catch(() => undefined); }, []);

  useEffect(() => {
    let active = true;
    let frame = 0;
    const render = () => {
      if (!active) return;
      const canvas = localRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        const time = (video?.currentTime ?? design.trimStart) + timeOffset;
        const key = openingDesignKey ?? JSON.stringify(design);
        if (openingKey.current !== key) { openingKey.current = key; openingRef.current = null; }
        drawVideoFrame(ctx, video, design, canvas.width, canvas.height, time, false, { localTime: (video?.currentTime ?? cutStart) - cutStart, length: cutEnd - cutStart, hasPrevious, hasNext, index: cutIndex, count: cutCount }, openingRef.current);
        canvas.dataset.renderTime = String(time);
        canvas.dataset.cutIndex = String(cutIndex);
        canvas.dataset.headline = design.headline;
        canvas.dataset.textEffect = design.textEffect;
        canvas.dataset.overlay = design.overlay;
        canvas.dataset.transition = design.transition;
        if (video?.readyState >= 2 && !video.seeking && cutIndex === 0 && time < 0.1 && !openingRef.current) {
          const opening = document.createElement("canvas"); opening.width = canvas.width; opening.height = canvas.height;
          opening.getContext("2d")?.drawImage(canvas, 0, 0); openingRef.current = opening;
        }
        if (safeZones) drawVideoFrame(ctx, video, design, canvas.width, canvas.height, time, true, { localTime: (video?.currentTime ?? cutStart) - cutStart, length: cutEnd - cutStart, hasPrevious, hasNext, index: cutIndex, count: cutCount }, openingRef.current);
      }
      frame = requestAnimationFrame(render);
    };
    render();
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [video, design, safeZones, timeOffset, format.width, format.height, cutStart, cutEnd, hasPrevious, hasNext, cutIndex, cutCount, openingDesignKey]);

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
