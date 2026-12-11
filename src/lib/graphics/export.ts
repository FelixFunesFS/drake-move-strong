import { domToBlob } from "modern-screenshot";
import imageCompression from "browser-image-compression";
import { supabase } from "@/integrations/supabase/client";
import { embeddedFontCss, installGraphicFonts } from "./fonts";

export type ExportSizeId =
  | "ig-post"
  | "ig-square"
  | "ig-story"
  | "og"
  | "email-wide"
  | "email-card";

export type ExportFormat = "image/jpeg" | "image/png" | "image/webp";

export interface ExportSizeSpec {
  id: ExportSizeId;
  label: string;
  group: "Social" | "Link preview" | "Email";
  /** Where this size is meant to be used, shown as a tooltip. */
  use: string;
  width: number;
  height: number;
  /** Pixel multiplier: social platforms want the exact size, screens showing a banner small want 2x. */
  scale: 1 | 2;
  budgetKb: number;
}

export const EXPORT_SIZES: ExportSizeSpec[] = [
  { id: "ig-post", label: "Post 4:5", group: "Social", use: "Instagram and Facebook feed posts and carousels. The tallest size a feed shows, so it takes the most screen.", width: 1080, height: 1350, scale: 1, budgetKb: 800 },
  { id: "ig-square", label: "Square", group: "Social", use: "Square feed posts, Google Business Profile updates and profile grids.", width: 1080, height: 1080, scale: 1, budgetKb: 800 },
  { id: "ig-story", label: "Story", group: "Social", use: "Instagram and Facebook stories and Reels covers. Keep key words away from the top and bottom, where the app's own buttons sit.", width: 1080, height: 1920, scale: 1, budgetKb: 800 },
  { id: "og", label: "Link preview", group: "Link preview", use: "The image shown when a drake.fitness link is shared in a text, on Facebook, LinkedIn or X.", width: 1200, height: 630, scale: 2, budgetKb: 400 },
  { id: "email-wide", label: "Email banner", group: "Email", use: "The wide strip at the top of an email. Saved at double size so it stays sharp on phones.", width: 600, height: 300, scale: 2, budgetKb: 200 },
  { id: "email-card", label: "Email card", group: "Email", use: "A taller image inside an email, for one offer or class. Kept under 200 KB so it loads fast.", width: 600, height: 400, scale: 2, budgetKb: 200 },
];

export const EXPORT_FORMATS: { id: ExportFormat; label: string; ext: string; use: string }[] = [
  { id: "image/jpeg", label: "JPG", ext: "jpg", use: "Works everywhere: Instagram, Facebook, email and link previews. The safe choice." },
  { id: "image/png", label: "PNG", ext: "png", use: "Sharpest text, larger file. Use when a tool asks for PNG." },
  { id: "image/webp", label: "WebP", ext: "webp", use: "Smallest file for the website. Instagram and older Outlook do not accept it." },
];

export function getExportSize(sizeId: ExportSizeId): ExportSizeSpec {
  return EXPORT_SIZES.find((s) => s.id === sizeId) ?? EXPORT_SIZES[0];
}

export function getExportBudgetKb(sizeId: ExportSizeId): number {
  return getExportSize(sizeId).budgetKb;
}

export function getFormatExtension(format: ExportFormat): string {
  return EXPORT_FORMATS.find((f) => f.id === format)?.ext ?? "jpg";
}

export async function exportNodeToBlob(
  node: HTMLElement,
  options: { sizeId: ExportSizeId; format: ExportFormat; preserveDimensions?: boolean },
): Promise<{ blob: Blob; sizeKb: number }> {
  await installGraphicFonts();
  await document.fonts.ready;
  const fontCss = await embeddedFontCss();

  const spec = getExportSize(options.sizeId);
  // The preview is scaled down with a transform; the export always renders the graphic at its true size.
  const rawBlob = await domToBlob(node, {
    width: spec.width,
    height: spec.height,
    scale: spec.scale,
    type: options.format,
    quality: 0.92,
    style: { transform: "none" },
    font: { cssText: fontCss },
  });

  if (!rawBlob) {
    throw new Error("The graphic could not be rendered. Try again, or switch to PNG.");
  }

  const budgetBytes = spec.budgetKb * 1024;
  if (rawBlob.size <= budgetBytes || options.preserveDimensions) {
    return { blob: rawBlob, sizeKb: Math.round(rawBlob.size / 1024) };
  }

  const file = new File([rawBlob], `promo.${getFormatExtension(options.format)}`, { type: options.format });
  const compressed = await imageCompression(file, {
    maxSizeMB: spec.budgetKb / 1024,
    maxWidthOrHeight: Math.max(spec.width, spec.height) * spec.scale,
    fileType: options.format,
    useWebWorker: true,
  });

  return { blob: compressed, sizeKb: Math.round(compressed.size / 1024) };
}

export async function uploadPromoAsset(blob: Blob, slug: string, format: ExportFormat): Promise<string> {
  const safeSlug = slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || "promo";
  const path = `promo/${Date.now()}-${safeSlug}.${getFormatExtension(format)}`;

  const { error } = await supabase.storage.from("og-images").upload(path, blob, {
    contentType: format,
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from("og-images").getPublicUrl(path);
  return data.publicUrl;
}
