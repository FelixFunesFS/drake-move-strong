import { getPreset, withAlpha } from "@/lib/graphics/palette";
import { GRAPHIC_FONTS } from "@/lib/graphics/fonts";
import { videoTransitionAmount, selectedVideoSeconds, type VideoDesign } from "./videoTypes";

const easeOut = (value: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, value)), 3);

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
}

export function wrapVideoText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines = 4): string[] {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    const words = paragraph.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { lines.push(""); continue; }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
  }
  if (lines.length <= maxLines) return lines;
  const clipped = lines.slice(0, maxLines);
  clipped[maxLines - 1] = `${clipped[maxLines - 1].replace(/[.,;:]?$/, "")}…`;
  return clipped;
}

function drawSource(ctx: CanvasRenderingContext2D, video: HTMLVideoElement | null, design: VideoDesign, width: number, height: number, ground: string, progress: number) {
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
  const fill = design.framing === "fill";
  const scale = fill ? Math.max(width / video.videoWidth, height / video.videoHeight) : Math.min(width / video.videoWidth, height / video.videoHeight);
  const push = design.motion && design.framing === "fill" ? 1 + progress * 0.025 : 1;
  const drawWidth = video.videoWidth * scale * push;
  const drawHeight = video.videoHeight * scale * push;
  ctx.drawImage(video, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
}

function drawGroundFade(ctx: CanvasRenderingContext2D, width: number, height: number, ground: string) {
  const bottom = ctx.createLinearGradient(0, height * 0.32, 0, height);
  bottom.addColorStop(0, withAlpha(ground, 0));
  bottom.addColorStop(0.48, withAlpha(ground, 0.18));
  bottom.addColorStop(1, withAlpha(ground, 0.97));
  ctx.fillStyle = bottom;
  ctx.fillRect(0, 0, width, height);
  const top = ctx.createLinearGradient(0, 0, 0, height * 0.24);
  top.addColorStop(0, withAlpha(ground, 0.72));
  top.addColorStop(1, withAlpha(ground, 0));
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, width, height * 0.24);
}

function drawHeadline(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, color: string, unit: number, alpha: number, offset: number, compact = false) {
  let size = (compact ? 68 : 92) * unit;
  let lines: string[] = [];
  while (size >= 48 * unit) {
    ctx.font = `700 ${size}px ${GRAPHIC_FONTS.display}`;
    lines = wrapVideoText(ctx, text.toUpperCase(), maxWidth, 3);
    const widest = Math.max(...lines.map((line) => ctx.measureText(line).width), 0);
    if (widest <= maxWidth && lines.length <= 3) break;
    size -= 4 * unit;
  }
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.textBaseline = "top";
  ctx.shadowColor = "rgba(0,0,0,0.25)";
  ctx.shadowBlur = 18 * unit;
  ctx.shadowOffsetY = 5 * unit;
  lines.forEach((line, index) => ctx.fillText(line, x, y + offset + index * size * 0.98));
  ctx.restore();
  return y + offset + lines.length * size * 0.98;
}

function drawEndCard(ctx: CanvasRenderingContext2D, design: VideoDesign, width: number, height: number, unit: number, enter: number, video: HTMLVideoElement | null) {
  const preset = getPreset(design.presetId);
  ctx.save();
  ctx.globalAlpha = enter;
  const stamp = design.closing === "stamp";
  const split = design.closing === "split";
  const plaque = design.closing === "plaque";
  if (stamp) {
    ctx.fillStyle = withAlpha(preset.ground, 0.82); ctx.fillRect(0, 0, width, height);
    ctx.translate(width / 2, height / 2);
    const scale = design.motion ? 1 + (1 - enter) * 0.22 : 1;
    ctx.scale(scale, scale); ctx.translate(-width / 2, -height / 2);
    ctx.strokeStyle = preset.focal; ctx.lineWidth = 3 * unit;
    ctx.strokeRect(width * 0.08, height * 0.32, width * 0.84, height * 0.34);
  } else if (split) {
    drawSource(ctx, video, design, width, height * 0.42, preset.ground, 0);
    ctx.translate(0, design.motion ? (1 - enter) * height * 0.18 : 0);
    ctx.fillStyle = preset.ground; ctx.fillRect(0, height * 0.42, width, height * 0.58);
    ctx.translate(0, height * 0.11);
  } else {
    ctx.fillStyle = preset.ground; ctx.fillRect(0, 0, width, height);
    if (plaque) {
      ctx.fillStyle = preset.surface; roundedRect(ctx, width * 0.07, height * 0.29, width * 0.86, height * 0.42, 16 * unit); ctx.fill();
      ctx.fillStyle = preset.focal; ctx.fillRect(width * 0.07, height * 0.29, 8 * unit, height * 0.42);
    }
  }
  ctx.fillStyle = preset.focal;
  ctx.fillRect(width * 0.12, height * 0.39 - 12 * unit, 56 * unit * enter, 5 * unit);
  ctx.fillStyle = preset.headline;
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  ctx.font = `400 ${72 * unit}px ${GRAPHIC_FONTS.wordmark}`;
  const wordmarkWidth = ctx.measureText("DRAKE FITNESS").width;
  if (wordmarkWidth > width * 0.82) ctx.font = `400 ${72 * unit * width * 0.82 / wordmarkWidth}px ${GRAPHIC_FONTS.wordmark}`;
  ctx.fillText("DRAKE FITNESS", width / 2, height * 0.43);
  if (design.cta.trim()) {
    ctx.font = `600 ${24 * unit}px ${GRAPHIC_FONTS.text}`;
    const cta = design.cta.toUpperCase();
    const pillWidth = Math.min(width * 0.76, ctx.measureText(cta).width + 64 * unit);
    roundedRect(ctx, (width - pillWidth) / 2, height * 0.49, pillWidth, 64 * unit, 32 * unit);
    ctx.fillStyle = preset.focal;
    ctx.fill();
    ctx.fillStyle = preset.focalText;
    ctx.fillText(cta, width / 2, height * 0.49 + 33 * unit);
  }
  ctx.font = `400 ${22 * unit}px ${GRAPHIC_FONTS.text}`;
  ctx.fillStyle = preset.body;
  ctx.fillText(split ? "@drakefitnesschs · drake.fitness" : "drake.fitness  ·  Sign up and show up", width / 2, height * 0.61);
  if (plaque) { ctx.font = `400 ${18 * unit}px ${GRAPHIC_FONTS.text}`; ctx.fillText("95 Tall Oak Ave · Charleston, SC", width / 2, height * 0.66); }
  ctx.restore();
}

/** The single renderer used by both the live preview and the downloaded video. */
export function drawVideoFrame(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement | null,
  design: VideoDesign,
  width: number,
  height: number,
  absoluteTime: number,
  showSafeZones = false,
  cut?: { localTime: number; length: number; hasPrevious: boolean; hasNext: boolean },
) {
  const preset = getPreset(design.presetId);
  const duration = Math.max(1, selectedVideoSeconds(design));
  const time = Math.min(duration, Math.max(0, absoluteTime - design.trimStart));
  const progress = time / duration;
  const unit = Math.min(width, height) / 1080;
  const margin = Math.max(48 * unit, width * 0.075);
  const top = design.format === "vertical" ? 150 * unit : 64 * unit;
  const endSeconds = Math.min(1.8, duration * 0.24);
  const inEndCard = design.endCard && duration - time <= endSeconds;

  ctx.clearRect(0, 0, width, height);
  const transition = cut && design.transition !== "cut" ? videoTransitionAmount(cut.localTime, cut.length, cut.hasPrevious, cut.hasNext) : 0;
  ctx.save();
  if (design.transition === "push") ctx.translate(transition * width * 0.22 * (cut && cut.localTime < cut.length / 2 ? -1 : 1), 0);
  if (design.transition === "zoom") { ctx.translate(width / 2, height / 2); ctx.scale(1 + transition * 0.2, 1 + transition * 0.2); ctx.translate(-width / 2, -height / 2); }
  drawSource(ctx, video, design, width, height, preset.ground, progress);
  ctx.restore();
  if (transition && design.transition === "wipe") {
    ctx.fillStyle = preset.focal; const sweep = width * transition;
    ctx.fillRect(cut && cut.localTime < cut.length / 2 ? width - sweep : 0, 0, sweep, height);
  } else if (transition) { ctx.fillStyle = withAlpha(preset.ground, transition * (design.transition === "dip" ? 0.92 : 0.3)); ctx.fillRect(0, 0, width, height); }
  drawGroundFade(ctx, width, height, preset.ground);

  if (design.texture && !inEndCard) {
    ctx.save();
    ctx.globalAlpha = 0.055;
    ctx.fillStyle = preset.headline;
    const frame = Math.floor(time * 8);
    for (let index = 0; index < 90; index += 1) {
      const x = ((index * 7919 + frame * 37) % 1009) / 1009 * width;
      const y = ((index * 6271 + frame * 61) % 997) / 997 * height;
      ctx.fillRect(x, y, 1.5 * unit, 1.5 * unit);
    }
    ctx.restore();
  }

  // A paused opening frame still communicates the design; playback retains a short kinetic settle.
  const exit = design.motion && inEndCard ? 1 - easeOut((time - (duration - endSeconds)) / 0.3) : 1;
  const enter = (design.motion ? easeOut((time + 0.12) / 0.8) : 1) * exit;
  const bodyEnter = (design.motion ? easeOut(time / 0.9) : 1) * exit;
  ctx.save();
  ctx.globalAlpha = enter;
  ctx.fillStyle = preset.focal;
  ctx.fillRect(margin, top + 3 * unit, 34 * unit * enter, 4 * unit);
  ctx.fillStyle = preset.support;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.font = `600 ${20 * unit}px ${GRAPHIC_FONTS.text}`;
  ctx.fillText(design.kicker.toUpperCase(), margin + 48 * unit, top - 7 * unit, width - margin * 2 - 48 * unit);
  ctx.restore();

  const baseY = design.format === "vertical" ? height * (design.recipe === "workout-spec" ? 0.47 : 0.57) : height * (design.recipe === "workout-spec" ? 0.37 : 0.48);
  if (design.recipe === "client-win") {
    const plateY = baseY - 46 * unit;
    ctx.fillStyle = withAlpha(preset.surface, 0.82);
    roundedRect(ctx, margin * 0.72, plateY, width - margin * 1.44, height - plateY - 70 * unit, 24 * unit);
    ctx.fill();
    ctx.fillStyle = preset.focal;
    ctx.font = `700 ${100 * unit}px ${GRAPHIC_FONTS.display}`;
    ctx.fillText("“", margin, plateY - 16 * unit);
  }

  const afterHeadline = drawHeadline(ctx, design.headline, margin, baseY, width - margin * 2, preset.headline, unit, enter, (1 - enter) * 34 * unit, design.recipe === "workout-spec");
  ctx.save();
  ctx.globalAlpha = bodyEnter;
  ctx.fillStyle = preset.body;
  ctx.font = `400 ${27 * unit}px ${GRAPHIC_FONTS.text}`;
  ctx.textBaseline = "top";
  const supportItems = design.recipe === "coach-cue" ? design.support.split(/[·|]/).map((item) => item.trim()).filter(Boolean).slice(0, 3) : [];
  if (design.recipe === "workout-spec") {
    const specs = design.specs.split("\n").map(line => line.trim()).filter(Boolean).slice(0, 3);
    const cardY = afterHeadline + 24 * unit;
    const cardHeight = 65 * unit;
    specs.forEach((line, index) => {
      const reveal = (design.motion ? easeOut((time - index * 0.12) / 0.65) : 1) * exit;
      const y = cardY + index * (cardHeight + 10 * unit);
      ctx.save(); ctx.globalAlpha = reveal; ctx.translate((1 - reveal) * 26 * unit, 0);
      ctx.fillStyle = withAlpha(preset.surface, 0.94);
      roundedRect(ctx, margin, y, width - margin * 2, cardHeight, 9 * unit); ctx.fill();
      ctx.fillStyle = preset.focal; ctx.fillRect(margin, y + 14 * unit, 4 * unit, cardHeight - 28 * unit);
      ctx.fillStyle = preset.body; ctx.font = `600 ${24 * unit}px ${GRAPHIC_FONTS.text}`;
      ctx.fillText(line, margin + 20 * unit, y + 21 * unit, width - margin * 2 - 40 * unit); ctx.restore();
    });
    ctx.font = `400 ${22 * unit}px ${GRAPHIC_FONTS.text}`;
    wrapVideoText(ctx, design.support, width - margin * 2, 2).forEach((line, index) => ctx.fillText(line, margin, cardY + specs.length * (cardHeight + 10 * unit) + 12 * unit + index * 30 * unit));
  } else if (supportItems.length) {
    supportItems.forEach((item, index) => {
      const y = afterHeadline + 30 * unit + index * 50 * unit;
      ctx.fillStyle = preset.focal;
      ctx.beginPath();
      ctx.arc(margin + 7 * unit, y + 13 * unit, 5 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = preset.body;
      ctx.fillText(item, margin + 28 * unit, y, width - margin * 2 - 28 * unit);
    });
  } else {
    const lines = wrapVideoText(ctx, design.support, width - margin * 2, 3);
    lines.forEach((line, index) => ctx.fillText(line, margin, afterHeadline + 26 * unit + index * 38 * unit));
  }
  ctx.restore();

  if (!inEndCard) {
    ctx.fillStyle = withAlpha(preset.headline, 0.2);
    ctx.fillRect(0, height - 7 * unit, width, 7 * unit);
    ctx.fillStyle = preset.focal;
    ctx.fillRect(0, height - 7 * unit, width * progress, 7 * unit);
  }
  if (design.endCard) drawEndCard(ctx, design, width, height, unit, inEndCard ? (design.motion ? easeOut((time - (duration - endSeconds)) / 0.35) : 1) : 0, video);

  if (showSafeZones && design.format === "vertical") {
    ctx.save();
    ctx.strokeStyle = withAlpha(preset.headline, 0.5);
    ctx.lineWidth = 2 * unit;
    ctx.setLineDash([10 * unit, 10 * unit]);
    ctx.strokeRect(28 * unit, 220 * unit, width - 56 * unit, height - 540 * unit);
    ctx.setLineDash([]);
    ctx.fillStyle = withAlpha(preset.ground, 0.78);
    ctx.fillRect(28 * unit, 220 * unit, 180 * unit, 34 * unit);
    ctx.fillStyle = preset.headline;
    ctx.font = `600 ${16 * unit}px ${GRAPHIC_FONTS.text}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("SAFE AREA", 40 * unit, 238 * unit);
    ctx.restore();
  }
}
