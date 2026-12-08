import { useRef, useState } from "react";
import { Check, Copy, Download, Images, ShieldAlert, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { WithTip } from "@/components/ui/info-tip";
import { EXPORT_FORMATS, getExportSize, type ExportFormat, type ExportSizeId } from "@/lib/graphics/export";
import { checkPresetContrast, type GraphicsPalettePreset } from "@/lib/graphics/palette";
import { cn } from "@/lib/utils";

interface ExportBarProps {
  sizeId: ExportSizeId;
  preset: GraphicsPalettePreset;
  slideCount: number;
  /** Each action resolves when its work is done and rejects with a readable message. */
  onDownload: (format: ExportFormat) => Promise<number>;
  onDownloadAll: (format: ExportFormat) => Promise<void>;
  onUpload: (format: ExportFormat) => Promise<string>;
}

export function ExportBar({ sizeId, preset, slideCount, onDownload, onDownloadAll, onUpload }: ExportBarProps) {
  const [format, setFormat] = useState<ExportFormat>("image/jpeg");
  const [busy, setBusy] = useState<"download" | "all" | "upload" | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const pending = useRef(false);
  const spec = getExportSize(sizeId);
  const contrast = checkPresetContrast(preset);

  const run = async (kind: NonNullable<typeof busy>, work: () => Promise<void>) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(kind);
    try { await work(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "That did not work. Try again."); }
    finally { pending.current = false; setBusy(null); }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.info("Select the link and copy it by hand: your browser blocked the clipboard.");
    }
  };

  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 text-foreground sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <WithTip tip={contrast.passesAA
          ? `These colours pass the readability standard (WCAG AA). Headline ${contrast.headlineRatio}:1, small text ${Math.min(contrast.bodyRatio, contrast.supportRatio)}:1, focal ${contrast.focalRatio}:1.`
          : "This colour set falls below the readability standard. Choose another set before publishing."}>
          <span tabIndex={0} className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold", contrast.passesAA ? "bg-highlight text-highlight-foreground" : "bg-destructive/15 text-destructive")}>
            {contrast.passesAA ? <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> : <ShieldAlert className="h-3.5 w-3.5" aria-hidden />}
            {contrast.passesAA ? "Readable" : "Low contrast"}
          </span>
        </WithTip>
        <span className="text-muted-foreground">{spec.width * spec.scale}×{spec.height * spec.scale}px · up to {spec.budgetKb} KB</span>
        <div role="radiogroup" aria-label="File type" className="inline-flex rounded-lg border bg-muted p-0.5">
          {EXPORT_FORMATS.map((option) => (
            <WithTip key={option.id} tip={option.use}>
              <button
                type="button"
                role="radio"
                aria-checked={format === option.id}
                onClick={() => setFormat(option.id)}
                className={cn("!min-h-9 rounded-md px-3 text-xs font-semibold transition-colors", format === option.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}
              >
                {option.label}
              </button>
            </WithTip>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button loading={busy === "download"} loadingText="Preparing…"
          variant="gold"
          className="min-w-40 flex-1"
          disabled={busy !== null}
          onClick={() => run("download", async () => { const sizeKb = await onDownload(format); toast.success(`Saved to your downloads (${sizeKb} KB)`); })}
        >
          <Download className="h-4 w-4" />
          {slideCount > 1 ? "Download slide" : "Download graphic"}
        </Button>
        {slideCount > 1 && (
          <WithTip tip="Saves every slide as its own numbered file, in order, ready to upload as a carousel. Your browser may ask to allow several downloads.">
            <Button loading={busy === "all"} loadingText="Saving slides…" variant="outline" disabled={busy !== null} onClick={() => run("all", async () => { await onDownloadAll(format); toast.success(`Saved all ${slideCount} slides`); })}>
              <Images className="h-4 w-4" />
              {`All ${slideCount} slides`}
            </Button>
          </WithTip>
        )}
        <WithTip tip="Stores the graphic in the studio's image library and copies a web link you can paste into an email or a share-image field.">
          <Button loading={busy === "upload"} loadingText="Storing…" variant="outline" disabled={busy !== null} onClick={() => run("upload", async () => { const url = await onUpload(format); setUploadedUrl(url); await copy(url); toast.success("Stored. Link copied."); })}>
            <Upload className="h-4 w-4" />
            {"Get a link"}
          </Button>
        </WithTip>
      </div>

      {uploadedUrl && (
        <div className="flex items-center gap-2 rounded-lg bg-muted px-2.5 py-1.5 text-xs">
          <span className="min-w-0 flex-1 select-all truncate font-mono text-muted-foreground">{uploadedUrl}</span>
          <Button size="sm" variant="ghost" aria-label="Copy link" onClick={() => copy(uploadedUrl)}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          </Button>
        </div>
      )}
    </div>
  );
}
