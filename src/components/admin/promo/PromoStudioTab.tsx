import { useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_PHOTOS } from "@/components/admin/social/types";
import { EXPORT_SIZES, getExportSize } from "@/lib/graphics/export";
import { PALETTE_PRESETS } from "@/lib/graphics/palette";
import { PromoCanvas } from "./PromoCanvas";
import { ExportBar } from "./ExportBar";
import {
  DEFAULT_PROMO_CONFIG,
  PHOTO_TREATMENTS,
  PROMO_TEMPLATES,
  type PromoConfig,
} from "./types";

export function PromoStudioTab() {
  const [config, setConfig] = useState<PromoConfig>(DEFAULT_PROMO_CONFIG);
  const canvasRef = useRef<HTMLDivElement>(null);

  const update = (patch: Partial<PromoConfig>) =>
    setConfig((prev) => ({ ...prev, ...patch }));

  const spec = getExportSize(config.sizeId);
  const preset = PALETTE_PRESETS.find((p) => p.id === config.presetId) ?? PALETTE_PRESETS[0];
  const photo = DEFAULT_PHOTOS[config.photoIndex] ?? DEFAULT_PHOTOS[0];

  const maxPreviewWidth = 540;
  const maxPreviewHeight = 520;
  const previewScale = Math.min(
    maxPreviewWidth / spec.width,
    maxPreviewHeight / spec.height,
    1
  );

  return (
    <div className="flex flex-col lg:flex-row gap-6 items-start">
      {/* Left: Live Preview & Export */}
      <div className="w-full lg:w-[560px] flex-shrink-0 lg:sticky lg:top-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {EXPORT_SIZES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => update({ sizeId: s.id })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                config.sizeId === s.id
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-foreground border-border hover:bg-muted"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-center rounded-xl border border-border bg-muted/40 p-4 overflow-hidden">
          <PromoCanvas ref={canvasRef} config={config} photoSrc={photo.src} previewScale={previewScale} />
        </div>

        <ExportBar
          canvasRef={canvasRef}
          sizeId={config.sizeId}
          preset={preset}
          slug={config.template}
        />
      </div>

      {/* Right: Controls */}
      <div className="flex-1 w-full space-y-5">
        {/* Templates */}
        <section className="rounded-lg border border-border bg-card p-4 text-foreground space-y-3">
          <h3 className="text-sm font-semibold">1. Template</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {PROMO_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => update({ template: tpl.id, ...tpl.defaults })}
                className={`px-3 py-2 text-xs font-medium rounded-md border text-left transition-colors ${
                  config.template === tpl.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-foreground border-border hover:bg-muted"
                }`}
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </section>

        {/* Palette Presets */}
        <section className="rounded-lg border border-border bg-card p-4 text-foreground space-y-3">
          <h3 className="text-sm font-semibold">2. Graphics Palette Preset</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PALETTE_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => update({ presetId: p.id })}
                className={`flex items-center justify-between gap-2 px-3 py-2 rounded-md border text-left transition-colors ${
                  config.presetId === p.id
                    ? "border-primary bg-primary/10"
                    : "border-border bg-background hover:bg-muted"
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold">{p.name}</div>
                  <div className="text-[11px] text-muted-foreground truncate">{p.description}</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {[p.ground, p.support, p.headline, p.focal].map((hex, i) => (
                    <span
                      key={i}
                      className="h-4 w-4 rounded-full border border-border"
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Photo Treatment & Studio Photo */}
        <section className="rounded-lg border border-border bg-card p-4 text-foreground space-y-3">
          <h3 className="text-sm font-semibold">3. Studio Photo & Treatment</h3>
          <div className="flex flex-wrap gap-1.5">
            {PHOTO_TREATMENTS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => update({ treatment: t.id })}
                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors ${
                  config.treatment === t.id
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-background text-foreground border-border hover:bg-muted"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-44 overflow-y-auto pr-1">
            {DEFAULT_PHOTOS.map((p, idx) => (
              <button
                key={p.label}
                type="button"
                onClick={() => update({ photoIndex: idx })}
                className={`relative aspect-[4/3] rounded overflow-hidden border-2 transition-all ${
                  config.photoIndex === idx ? "border-primary ring-2 ring-primary/30" : "border-transparent"
                }`}
                title={p.label}
              >
                <img src={p.src} alt={p.label} className="h-full w-full object-cover" loading="lazy" />
              </button>
            ))}
          </div>
        </section>

        {/* Copy */}
        <section className="rounded-lg border border-border bg-card p-4 text-foreground space-y-3">
          <h3 className="text-sm font-semibold">4. Copy</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="promo-focal" className="text-xs">Focal Badge (1 focal element)</Label>
              <Input id="promo-focal" value={config.focalBadge} onChange={(e) => update({ focalBadge: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-kicker" className="text-xs">Kicker (Support)</Label>
              <Input id="promo-kicker" value={config.kicker} onChange={(e) => update({ kicker: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="promo-headline" className="text-xs">Headline</Label>
              <Input id="promo-headline" value={config.headline} onChange={(e) => update({ headline: e.target.value })} />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="promo-subtitle" className="text-xs">Subtitle</Label>
              <Input id="promo-subtitle" value={config.subtitle} onChange={(e) => update({ subtitle: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-stat" className="text-xs">Price / Stat</Label>
              <Input id="promo-stat" value={config.priceOrStat} onChange={(e) => update({ priceOrStat: e.target.value })} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="promo-footer" className="text-xs">Footer Note</Label>
              <Input id="promo-footer" value={config.footerNote} onChange={(e) => update({ footerNote: e.target.value })} />
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}