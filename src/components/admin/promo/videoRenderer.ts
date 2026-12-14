import { getPreset, withAlpha } from "@/lib/graphics/palette";
import { GRAPHIC_FONTS } from "@/lib/graphics/fonts";
import { chapterPosition, kineticPose, expoOut, loopBlend, cameraDriftScale } from "./videoMotion";
import { cutMotionTime, videoTransitionAmount, selectedVideoSeconds, type VideoDesign } from "./videoTypes";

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

function drawSource(ctx: CanvasRenderingContext2D, video: HTMLVideoElement | null, design: VideoDesign, width: number, height: number, ground: string, progress: number, hook = 0) {
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
  const fill = design.framing === "fill";
  const scale = fill ? Math.max(width / video.videoWidth, height / video.videoHeight) : Math.min(width / video.videoWidth, height / video.videoHeight);
  const push = design.motion && design.framing === "fill" ? cameraDriftScale(progress, 1, design.cameraDrift) + hook * 0.09 : 1;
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

function drawHeadline(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, color: string, unit: number, alpha: number, time: number, design: VideoDesign, compact = false) {
  let size = (compact ? 68 : 92) * unit;
  let lines: string[] = [];
  while (size >= 48 * unit) {
    ctx.font = `700 ${size}px ${GRAPHIC_FONTS.display}`;
    lines = wrapVideoText(ctx, text.toUpperCase(), maxWidth, 3);
    if (Math.max(...lines.map(line => ctx.measureText(line).width), 0) <= maxWidth) break;
    size -= 4 * unit;
  }
  let wordIndex = 0;
  lines.forEach((line, index) => {
    const baseline = y + index * size * 1.02;
    ctx.save(); ctx.beginPath(); ctx.rect(x - 6 * unit, baseline - 8 * unit, maxWidth + 12 * unit, size * 1.12); ctx.clip();
    ctx.textBaseline = "top"; ctx.fillStyle = color;
    ctx.shadowColor = "rgba(0,0,0,0.25)"; ctx.shadowBlur = 14 * unit;
    if (design.textEffect === "stagger") {
      let left = x;
      for (const word of line.split(" ")) {
        const pose = kineticPose(time, wordIndex++ * 0.075, design.motion);
        ctx.save(); ctx.globalAlpha = alpha * pose.reveal;
        ctx.translate(left, baseline + pose.lift * unit); ctx.scale(pose.scale, pose.scale);
        ctx.fillText(word, 0, 0); ctx.restore();
        left += ctx.measureText(word + " ").width;
      }
    } else {
      const pose = kineticPose(time, index * 0.1, design.motion);
      ctx.globalAlpha = alpha * pose.reveal;
      if (design.textEffect === "wipe") { ctx.beginPath(); ctx.rect(x, baseline - 8 * unit, maxWidth * pose.reveal, size * 1.12); ctx.clip(); }
      ctx.translate(x, baseline + pose.lift * unit); if (design.textEffect === "snap") ctx.scale(pose.scale, pose.scale);
      ctx.fillText(line, 0, 0);
    }
    ctx.restore();
  });
  return y + lines.length * size * 1.02;
}

function drawGlass(ctx: CanvasRenderingContext2D, video: HTMLVideoElement | null, design: VideoDesign, width: number, height: number, x: number, y: number, w: number, h: number, unit: number, active = false) {
  const preset = getPreset(design.presetId);
  ctx.save(); roundedRect(ctx, x, y, w, h, 14 * unit); ctx.clip();
  if (design.overlay === "glass" && video?.readyState >= 2) {
    ctx.filter = `blur(${14 * unit}px)`; drawSource(ctx, video, design, width, height, preset.ground, 0); ctx.filter = "none";
  }
  ctx.fillStyle = withAlpha(preset.surface, design.overlay === "glass" ? 0.86 : design.overlay === "clean" ? 0.96 : 0.72); ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.save(); ctx.strokeStyle = withAlpha(active ? preset.focal : preset.headline, active ? 0.85 : 0.25); ctx.lineWidth = (active ? 2 : 1) * unit;
  roundedRect(ctx, x, y, w, h, 14 * unit); ctx.stroke(); ctx.restore();
}

function drawEndCard(ctx: CanvasRenderingContext2D, design: VideoDesign, width: number, height: number, unit: number, enter: number, video: HTMLVideoElement | null) {
  if (enter <= 0) return;
  const preset = getPreset(design.presetId);
  ctx.save();
  ctx.globalAlpha = enter;
  const stamp = design.closing === "stamp";
  const split = design.closing === "split";
  const plaque = design.closing === "plaque";
  if (stamp) {
    ctx.fillStyle = withAlpha(preset.ground, 0.82); ctx.fillRect(0, 0, width, height);
    ctx.translate(width / 2, height / 2);
    const scale = design.motion ? kineticPose(enter * 0.55).scale : 1;
    ctx.scale(scale, scale); ctx.translate(-width / 2, -height / 2);
    ctx.strokeStyle = preset.focal; ctx.lineWidth = 3 * unit;
    ctx.strokeRect(width * 0.08, height * 0.32, width * 0.84, height * 0.34);
    ctx.fillStyle = withAlpha(preset.focal, 0.15); ctx.fillRect(width * 0.08, height * 0.32, width * 0.84 * enter, 8 * unit);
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
    const cta = design.cta.toUpperCase() + " →";
    const pillWidth = Math.min(width * 0.76, ctx.measureText(cta).width + 64 * unit);
    const ctaY = height * 0.49 + (design.motion ? (1 - expoOut(Math.max(0, enter - 0.25) / 0.75)) * 45 * unit : 0);
    roundedRect(ctx, (width - pillWidth) / 2, ctaY, pillWidth, 64 * unit, 32 * unit);
    ctx.fillStyle = preset.focal;
    ctx.fill();
    ctx.fillStyle = preset.focalText;
    ctx.fillText(cta, width / 2, ctaY + 33 * unit);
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
  cut?: { localTime: number; length: number; hasPrevious: boolean; hasNext: boolean; index?: number; count?: number },
  openingFrame?: HTMLCanvasElement | null,
) {
  const preset = getPreset(design.presetId);
  const duration = Math.max(1, selectedVideoSeconds(design));
  const time = Math.min(duration, Math.max(0, absoluteTime - design.trimStart));
  const progress = time / duration;
  const motionTime = cutMotionTime(time, cut?.localTime);
  const unit = Math.min(width, height) / 1080;
  const margin = Math.max(48 * unit, width * 0.075);
  const top = design.format === "vertical" ? 150 * unit : 64 * unit;
  const endSeconds = Math.min(1.8, duration * 0.24);
  const inEndCard = design.endCard && duration - time <= endSeconds;

  ctx.clearRect(0, 0, width, height);
  const transition = design.motion && cut && design.transition !== "cut" ? videoTransitionAmount(cut.localTime, cut.length, cut.hasPrevious, cut.hasNext) : 0;
  ctx.save();
  if (design.transition === "push") ctx.translate(transition * width * 0.65 * (cut && cut.localTime < cut.length / 2 ? -1 : 1), 0);
  if (design.transition === "zoom") { ctx.translate(width / 2, height / 2); ctx.scale(1 + transition * 0.2, 1 + transition * 0.2); ctx.translate(-width / 2, -height / 2); }
  drawSource(ctx, video, design, width, height, preset.ground, cut ? Math.max(0, cut.localTime) / Math.max(0.1, cut.length) : progress, design.motion ? 1 - expoOut(motionTime / 0.5) : 0);
  ctx.restore();
  if (transition && design.transition === "shutter") {
    ctx.fillStyle = preset.ground; ctx.fillRect(0, 0, width, height * 0.5 * transition); ctx.fillRect(0, height * (1 - 0.5 * transition), width, height * 0.5 * transition);
    ctx.fillStyle = preset.focal; ctx.fillRect(0, height * 0.5 * transition, width, 5 * unit);
  } else if (transition && design.transition === "wipe") {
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

  if (design.motion && design.overlay !== "clean" && !inEndCard) {
    ctx.save(); ctx.globalAlpha = 0.12; ctx.strokeStyle = preset.headline; ctx.lineWidth = 2 * unit;
    ctx.font = `700 ${210 * unit}px ${GRAPHIC_FONTS.display}`; ctx.textBaseline = "middle";
    const drift = Math.sin(time * 0.35) * 60 * unit;
    ctx.strokeText(design.recipe === "workout-spec" ? "ON THE FLOOR" : "DRAKE", -40 * unit + drift, height * 0.35); ctx.restore();
  }

  // A paused opening frame still communicates the design; playback retains a short kinetic settle.
  const exit = design.motion && inEndCard ? 1 - easeOut((time - (duration - endSeconds)) / 0.3) : 1;
  const enter = (design.motion ? easeOut((motionTime + 0.12) / 0.8) : 1) * exit;
  const bodyEnter = (design.motion ? easeOut(motionTime / 0.9) : 1) * exit;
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

  ctx.save();
  if (design.motion) ctx.translate(0, -(1 - exit) * 70 * unit);
  const afterHeadline = drawHeadline(ctx, design.headline, margin, baseY, width - margin * 2, preset.headline, unit, exit, motionTime, design, design.recipe === "workout-spec");
  ctx.save();
  ctx.globalAlpha = bodyEnter;
  ctx.fillStyle = preset.body;
  ctx.font = `400 ${27 * unit}px ${GRAPHIC_FONTS.text}`;
  ctx.textBaseline = "top";
  const supportItems = design.recipe === "coach-cue" ? design.support.split(/[·|]/).map(item => item.trim()).filter(Boolean).slice(0, 3) : [];
  if (design.recipe === "workout-spec" || supportItems.length) {
    const specs = design.recipe === "workout-spec" ? design.specs.split("\n").map(line => line.trim()).filter(Boolean).slice(0, 3) : supportItems;
    const contentDuration = Math.max(1, duration - (design.endCard ? endSeconds : 0));
    const chapter = chapterPosition(time, contentDuration, specs.length);
    const cardY = afterHeadline + 24 * unit;
    const cardHeight = 65 * unit;
    specs.forEach((line, index) => {
      const active = design.motion && index === chapter.index;
      const reveal = kineticPose(motionTime, 0.25 + index * 0.15, design.motion).reveal * exit;
      const y = cardY + index * (cardHeight + 10 * unit);
      ctx.save(); ctx.globalAlpha = reveal; ctx.translate((1 - reveal) * 80 * unit, 0);
      drawGlass(ctx, video, design, width, height, margin, y, width - margin * 2, cardHeight, unit, active);
      ctx.fillStyle = active ? preset.focal : preset.support;
      ctx.font = `600 ${18 * unit}px ${GRAPHIC_FONTS.text}`; ctx.fillText(String(index + 1).padStart(2, "0"), margin + 18 * unit, y + 23 * unit);
      ctx.fillStyle = preset.body; ctx.font = `600 ${24 * unit}px ${GRAPHIC_FONTS.text}`;
      ctx.fillText(line, margin + 65 * unit, y + 21 * unit, width - margin * 2 - 85 * unit);
      if (active) { ctx.fillStyle = preset.focal; ctx.fillRect(margin + 14 * unit, y + cardHeight - 5 * unit, (width - margin * 2 - 28 * unit) * chapter.progress, 3 * unit); }
      ctx.restore();
    });
    if (design.recipe === "workout-spec") {
      ctx.font = `400 ${22 * unit}px ${GRAPHIC_FONTS.text}`; ctx.fillStyle = preset.body;
      wrapVideoText(ctx, design.support, width - margin * 2, 2).forEach((line, index) => ctx.fillText(line, margin, cardY + specs.length * (cardHeight + 10 * unit) + 12 * unit + index * 30 * unit));
    }
  } else {
    const lines = wrapVideoText(ctx, design.support, width - margin * 2, 3);
    lines.forEach((line, index) => {
      const pose = kineticPose(motionTime, 0.4 + index * 0.12, design.motion);
      ctx.save(); ctx.globalAlpha = pose.reveal * exit; ctx.fillText(line, margin + (1 - pose.reveal) * 40 * unit, afterHeadline + 26 * unit + index * 38 * unit); ctx.restore();
    });
  }
  ctx.restore();

  ctx.restore();

  if (!inEndCard && design.cta.trim() && time > 2.5) {
    const reveal = design.motion ? expoOut((time - 2.5) / 0.6) * exit : 1;
    ctx.save(); ctx.globalAlpha = reveal; ctx.translate((1 - reveal) * 90 * unit, 0);
    ctx.font = `600 ${20 * unit}px ${GRAPHIC_FONTS.text}`;
    const label = design.cta.toUpperCase() + " →";
    const w = Math.min(width - margin * 2, ctx.measureText(label).width + 48 * unit);
    const y = design.format === "vertical" ? height - 230 * unit : height - 95 * unit;
    ctx.fillStyle = preset.focal; roundedRect(ctx, margin, y, w, 50 * unit, 25 * unit); ctx.fill();
    ctx.fillStyle = preset.focalText; ctx.textBaseline = "middle"; ctx.fillText(label, margin + 24 * unit, y + 25 * unit, w - 48 * unit); ctx.restore();
  }

  if (!inEndCard) {
    ctx.fillStyle = withAlpha(preset.headline, 0.2);
    ctx.fillRect(0, height - 7 * unit, width, 7 * unit);
    ctx.fillStyle = preset.focal;
    ctx.fillRect(0, height - 7 * unit, width * progress, 7 * unit);
  }
  if (!inEndCard && cut && (cut.count ?? 0) > 1) {
    ctx.save(); ctx.font = `600 ${18 * unit}px ${GRAPHIC_FONTS.text}`; ctx.fillStyle = preset.support; ctx.textAlign = "right";
    ctx.fillText(`CUT ${String((cut.index ?? 0) + 1).padStart(2, "0")} / ${String(cut.count).padStart(2, "0")}`, width - margin, top + 38 * unit); ctx.restore();
  }
  if (design.technicalHud && !inEndCard) {
    ctx.save();
    const y = top + 76 * unit;
    const reveal = design.motion ? expoOut((motionTime + 0.1) / 0.6) * exit : 1;
    ctx.globalAlpha = reveal;
    ctx.fillStyle = withAlpha(preset.ground, 0.8);
    ctx.fillRect(margin, y, Math.min(width - margin * 2, 385 * unit), 66 * unit);
    ctx.fillStyle = preset.focal; ctx.fillRect(margin, y, 3 * unit, 66 * unit);
    ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.font = `600 ${16 * unit}px monospace`; ctx.fillStyle = preset.headline;
    ctx.fillText("DRAKE FITNESS / CHARLESTON", margin + 16 * unit, y + 12 * unit);
    ctx.font = `400 ${14 * unit}px monospace`; ctx.fillStyle = preset.body;
    ctx.fillText(`STUDIO STORY · CUT ${String((cut?.index ?? 0) + 1).padStart(2, "0")}`, margin + 16 * unit, y + 38 * unit);
    ctx.restore();
  }
  if (design.endCard) drawEndCard(ctx, design, width, height, unit, inEndCard ? (design.motion ? easeOut((time - (duration - endSeconds)) / 0.35) : 1) : 0, video);

  if (design.motion && design.closing === "loop" && design.endCard && openingFrame) {
    ctx.save(); ctx.globalAlpha = loopBlend(time, duration, true); ctx.drawImage(openingFrame, 0, 0, width, height); ctx.restore();
  }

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
