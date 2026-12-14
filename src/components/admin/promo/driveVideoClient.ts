import { FunctionsHttpError } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export interface DriveVideo {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  modifiedTime: string;
  thumbnailLink?: string;
  durationMs: number;
  width: number;
  height: number;
  folderPath: string;
}

async function driveError(error: unknown) {
  if (error instanceof FunctionsHttpError) {
    const details = await error.context.text();
    try {
      const parsed = JSON.parse(details) as { error?: string; details?: string };
      return new Error(parsed.details || parsed.error || "Google Drive could not complete the request.");
    } catch { return new Error(details || "Google Drive could not complete the request."); }
  }
  return error instanceof Error ? error : new Error("Google Drive could not complete the request.");
}

export async function listDriveVideos(): Promise<DriveVideo[]> {
  const { data, error } = await supabase.functions.invoke("drive-video-assets", { body: { action: "list" } });
  if (error) throw await driveError(error);
  const files = (data as { files?: Array<Record<string, unknown>> })?.files ?? [];
  return files.map((file) => ({
    id: String(file.id), name: String(file.name), mimeType: String(file.mimeType),
    size: Number(file.size || 0), modifiedTime: String(file.modifiedTime || ""),
    thumbnailLink: typeof file.thumbnailLink === "string" ? file.thumbnailLink : undefined,
    durationMs: Number(file.durationMs || 0), width: Number(file.width || 0), height: Number(file.height || 0),
    folderPath: String(file.folderPath || "Footage"),
  })).filter((file) => file.id && file.name);
}

export async function fetchDriveVideo(id: string, mimeType: string): Promise<Blob> {
  const { data, error } = await supabase.functions.invoke("drive-video-assets", { body: { action: "media", id } });
  if (error) throw await driveError(error);
  if (!(data instanceof Blob) || !data.size) throw new Error("The selected Drive video was empty. Choose another clip or upload it from your device.");
  return new Blob([data], { type: mimeType });
}
