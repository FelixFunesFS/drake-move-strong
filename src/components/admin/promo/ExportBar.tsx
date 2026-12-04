import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, Upload, Copy, Check, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import {
  exportNodeToBlob,
  getExportSize,
  uploadPromoAsset,
  type ExportFormat,
  type ExportSizeId,
} from "@/lib/graphics/export";
import { checkPresetContrast, type GraphicsPalettePreset } from "@/lib/graphics/palette";

interface ExportBarProps {
  canvasRef: React.RefObject<HTMLDivElement>;
  sizeId: ExportSizeId;
  preset: GraphicsPalettePreset;
  slug: string;
}

export function ExportBar({ canvasRef, sizeId, preset, slug }: ExportBarProps) {
  const [format, setFormat] = useState<ExportFormat>("image/webp");
  const [busy, setBusy] = useState<"download" | "upload" | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const spec = getExportSize(sizeId);
  const contrast = checkPresetContrast(preset);

  const handleDownload = async () => {
    if (!canvasRef.current) return;
    setBusy("download");
    try {
      const { blob, sizeKb } = await exportNodeToBlob(canvasRef.current, { sizeId, format });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const ext = format === "image/webp" ? "webp" : "png";
      a.href = url;
      a.download = `drake-${slug || "promo"}-${sizeId}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported ${ext.toUpperCase()} (${sizeKb} KB · budget ${spec.budgetKb} KB)`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(null);
    }
  };

  const handleUpload = async () => {
    if (!canvasRef.current) return;
    setBusy("upload");
    try {
      const { blob, sizeKb } = await exportNodeToBlob(canvasRef.current, { sizeId, format });
      const url = await uploadPromoAsset(blob, slug || sizeId, format);
      setUploadedUrl(url);
      await navigator.clipboard.writeText(url).catch(() => {});
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      toast.success(`Uploaded (${sizeKb} KB) & copied URL`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-3 rounded-lg border border-border bg-card p-3 text-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Badge variant={contrast.passesAA ? "secondary" : "destructive"} className="gap-1">
            <ShieldCheck className="h-3.5 w-3.5" />
            AA {contrast.headlineRatio}:1 / {contrast.focalRatio}:1
          </Badge>
          <span className="text-muted-foreground">
            {spec.width}×{spec.height} @2× · max {spec.budgetKb} KB
          </span>
        </div>

        <div className="inline-flex rounded-md border border-border p-0.5">
          {(["image/webp", "image/png"] as ExportFormat[]).map((fmt) => (
            <button
              key={fmt}
              type="button"
              onClick={() => setFormat(fmt)}
              className={`px-2.5 py-1 text-xs font-medium rounded ${
                format === fmt
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {fmt === "image/webp" ? "WebP" : "PNG"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button onClick={handleDownload} disabled={busy !== null} variant="gold" className="flex-1">
          <Download className="mr-2 h-4 w-4" />
          {busy === "download" ? "Exporting…" : "Download Graphic"}
        </Button>
        <Button onClick={handleUpload} disabled={busy !== null} variant="outline">
          <Upload className="mr-2 h-4 w-4" />
          {busy === "upload" ? "Uploading…" : "Upload & Copy URL"}
        </Button>
      </div>

      {uploadedUrl && (
        <div className="flex items-center gap-2 rounded bg-muted px-2.5 py-1.5 text-xs">
          <span className="truncate flex-1 font-mono text-muted-foreground">{uploadedUrl}</span>
          <Button
            size="sm"
            variant="ghost"
            className="h-7 px-2"
            onClick={async () => {
              await navigator.clipboard.writeText(uploadedUrl);
              setCopied(true);
              setTimeout(() => setCopied(false), 2000);
            }}
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </Button>
        </div>
      )}
    </div>
  );
}