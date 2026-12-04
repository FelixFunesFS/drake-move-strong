import { domToBlob } from "modern-screenshot";
import imageCompression from "browser-image-compression";
import { supabase } from "@/integrations/supabase/client";

export type ExportSizeId =
  | "email-wide"
  | "email-card"
  | "og"
  | "ig-post"
  | "ig-story";

export type ExportFormat = "image/png" | "image/webp";

export interface ExportSizeSpec {
  id: ExportSizeId;
  label: string;
  width: number;
  height: number;
  budgetKb: number;
  isEmail?: boolean;
}

export const EXPORT_SIZES: ExportSizeSpec[] = [
  { id: "email-wide", label: "Email 600×300", width: 600, height: 300, budgetKb: 200, isEmail: true },
  { id: "email-card", label: "Email 600×400", width: 600, height: 400, budgetKb: 200, isEmail: true },
  { id: "og", label: "OG 1200×630", width: 1200, height: 630, budgetKb: 400 },
  { id: "ig-post", label: "IG Post 1080×1350", width: 1080, height: 1350, budgetKb: 800 },
  { id: "ig-story", label: "Story 1080×1920", width: 1080, height: 1920, budgetKb: 800 },
];

export function getExportSize(sizeId: ExportSizeId): ExportSizeSpec {
  return EXPORT_SIZES.find((s) => s.id === sizeId) ?? EXPORT_SIZES[0];
}

export function getExportBudgetKb(sizeId: ExportSizeId): number {
  return getExportSize(sizeId).budgetKb;
}

export async function exportNodeToBlob(
  node: HTMLElement,
  options: { sizeId: ExportSizeId; format: ExportFormat; scale?: number }
): Promise<{ blob: Blob; sizeKb: number }> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const spec = getExportSize(options.sizeId);
  const scale = options.scale ?? 2;
  const rawBlob = await domToBlob(node, {
    scale,
    type: options.format,
    quality: 0.92,
  });

  if (!rawBlob) {
    throw new Error("Could not render graphic from preview");
  }

  const budgetBytes = spec.budgetKb * 1024;
  if (rawBlob.size <= budgetBytes) {
    return { blob: rawBlob, sizeKb: Math.round(rawBlob.size / 1024) };
  }

  const ext = options.format === "image/webp" ? "webp" : "png";
  const file = new File([rawBlob], `promo.${ext}`, { type: options.format });
  const compressed = await imageCompression(file, {
    maxSizeMB: spec.budgetKb / 1024,
    maxWidthOrHeight: Math.max(spec.width, spec.height) * scale,
    fileType: options.format,
    useWebWorker: true,
  });

  return { blob: compressed, sizeKb: Math.round(compressed.size / 1024) };
}

export async function uploadPromoAsset(
  blob: Blob,
  slug: string,
  format: ExportFormat
): Promise<string> {
  const ext = format === "image/webp" ? "webp" : "png";
  const safeSlug = slug.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "") || "promo";
  const path = `promo/${Date.now()}-${safeSlug}.${ext}`;

  const { error } = await supabase.storage.from("og-images").upload(path, blob, {
    contentType: format,
    upsert: false,
  });
  if (error) throw error;

  const { data } = supabase.storage.from("og-images").getPublicUrl(path);
  return data.publicUrl;
}