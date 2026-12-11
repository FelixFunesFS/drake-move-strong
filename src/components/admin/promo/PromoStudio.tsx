import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { CalendarDays, Camera, Copy, ImagePlus, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InfoTip, WithTip } from "@/components/ui/info-tip";
import { EXPORT_SIZES, exportNodeToBlob, getExportSize, getFormatExtension, uploadPromoAsset, type ExportFormat } from "@/lib/graphics/export";
import { checkPresetContrast, getPreset, PALETTE_PRESETS } from "@/lib/graphics/palette";
import { cn } from "@/lib/utils";
import { buildClassCarousel, buildWeekCarousel } from "./carousels";
import type { PromoDeck } from "./deck";
import { ExportBar } from "./ExportBar";
import { readPhotoFiles } from "./photos";
import { PromoCanvas } from "./PromoCanvas";
import { ScheduleRows } from "./ScheduleRows";
import { createSlide, getTemplate, MAX_SLIDES, PHOTO_TREATMENTS, PROMO_TEMPLATES } from "./types";
import { STYLE_TREATMENTS } from "./packageDesign";

const chip = (on: boolean) =>
  cn(
    "rounded-lg border px-3 py-2 text-xs font-semibold transition-colors",
    on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:border-tide hover:bg-highlight hover:text-highlight-foreground",
  );

function Section({ step, title, tip, action, children }: { step: number; title: string; tip: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4 text-foreground sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-highlight text-xs font-bold text-highlight-foreground">{step}</span>
        <h2 className="font-sans text-sm font-semibold normal-case tracking-normal">{title}</h2>
        <InfoTip tip={tip} label={`About ${title.toLowerCase()}`} />
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {children}
    </section>
  );
}

/** Waits until the canvas has painted the slide just selected and its pictures are decoded. */
async function settled(node: HTMLElement) {
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  await Promise.all(Array.from(node.querySelectorAll("img")).map((image) => image.decode().catch(() => undefined)));
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function PromoStudio({ deck }: { deck: PromoDeck }) {
  const { slide, slides, active, sizeId, photos, update } = deck;
  const canvasRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const [stageWidth, setStageWidth] = useState(520);
  const [slot, setSlot] = useState<"photo" | "photo2">("photo");
  const [dragging, setDragging] = useState(false);
  const [building, setBuilding] = useState<"week" | "classes" | null>(null);

  const template = getTemplate(slide.template);
  const preset = getPreset(slide.presetId);
  const spec = getExportSize(sizeId);
  const activeSlot = template.photos === 2 ? slot : "photo";

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => setStageWidth(entry.contentRect.width));
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  const scale = Math.min((stageWidth - 24) / spec.width, 540 / spec.height, 1);

  // Layout previews follow the selected style; typing does not redraw the gallery.
  const thumbnails = useMemo(
    () => PROMO_TEMPLATES.map((item) => ({ item, sample: createSlide(item.id, slide.photo, slide.photo2, { presetId: slide.presetId, treatment: slide.treatment }) })),
    [slide.photo, slide.photo2, slide.presetId, slide.treatment],
  );

  const fileName = (index: number, format: ExportFormat) =>
    `drake-${slide.template}-${sizeId}${slides.length > 1 ? `-${String(index + 1).padStart(2, "0")}` : ""}.${getFormatExtension(format)}`;

  const render = async (format: ExportFormat) => {
    const node = canvasRef.current;
    if (!node) throw new Error("The preview is not ready yet. Try again in a moment.");
    await settled(node);
    return exportNodeToBlob(node, { sizeId, format });
  };

  const download = async (format: ExportFormat) => {
    const { blob, sizeKb } = await render(format);
    saveBlob(blob, fileName(active, format));
    return sizeKb;
  };

  const downloadAll = async (format: ExportFormat) => {
    const start = active;
    try {
      for (let index = 0; index < slides.length; index += 1) {
        deck.setActive(index);
        const { blob } = await render(format);
        saveBlob(blob, fileName(index, format));
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    } finally {
      deck.setActive(start);
    }
  };

  const upload = async (format: ExportFormat) => {
    const { blob } = await render(format);
    return uploadPromoAsset(blob, `${slide.template}-${sizeId}`, format);
  };

  const addFiles = async (files: FileList | File[] | null) => {
    if (!files || !files.length) return;
    const { photos: added, errors } = await readPhotoFiles(files);
    errors.forEach((message) => toast.error(message));
    if (!added.length) return;
    deck.addPhotos(added);
    if (activeSlot === "photo2") update({ photo2: added[0].src });
    toast.success(`${added.length} photo${added.length === 1 ? "" : "s"} added for this session`);
  };

  const buildCarousel = async (kind: "week" | "classes") => {
    setBuilding(kind);
    try {
      const sources = photos.filter((photo) => !photo.isCustom).map((photo) => photo.src);
      const next = kind === "week" ? await buildWeekCarousel(sources) : await buildClassCarousel(sources);
      deck.replaceSlides(next);
      toast.success(`Built a ${Math.min(next.length, MAX_SLIDES)}-slide carousel. Review each slide, then download all.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "The carousel could not be built.");
    } finally {
      setBuilding(null);
    }
  };

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)]">
      {/* Preview, slides and export */}
      <div className="space-y-3 lg:sticky lg:top-4">
        <div role="radiogroup" aria-label="Size" className="flex flex-wrap gap-1.5">
          {EXPORT_SIZES.map((size) => (
            <WithTip key={size.id} tip={`${size.width}×${size.height}. ${size.use}`} side="bottom">
              <button type="button" role="radio" aria-checked={sizeId === size.id} onClick={() => deck.setSizeId(size.id)} className={chip(sizeId === size.id)}>
                {size.label}
              </button>
            </WithTip>
          ))}
        </div>

        <div ref={stageRef} className="flex min-h-[18rem] items-center justify-center overflow-hidden rounded-xl border bg-surface-2 p-3 [background-image:radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:16px_16px]">
          <div className="shadow-[0_18px_40px_-16px_hsl(187_40%_12%/0.45)]">
            <PromoCanvas ref={canvasRef} slide={slide} sizeId={sizeId} scale={scale} />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" aria-label="Slides">
          {slides.map((item, index) => (
            <WithTip key={index} tip={`Slide ${index + 1}: ${getTemplate(item.template).label}`}>
              <button type="button" aria-label={`Slide ${index + 1} of ${slides.length}`} aria-current={index === active ? "true" : undefined} onClick={() => deck.setActive(index)} className={cn(chip(index === active), "min-w-11 px-0 text-center")}>
                {index + 1}
              </button>
            </WithTip>
          ))}
          <WithTip tip={slides.length >= MAX_SLIDES ? `A carousel holds up to ${MAX_SLIDES} slides.` : "Adds a copy of this slide after it, so a carousel keeps one look. Then change its words or photo."}>
            <Button type="button" size="sm" variant="outline" onClick={deck.addSlide} disabled={slides.length >= MAX_SLIDES}><Copy className="h-4 w-4" />Add slide</Button>
          </WithTip>
          {slides.length > 1 && (
            <WithTip tip="Removes the slide you are looking at. The others keep their order.">
              <Button type="button" size="sm" variant="ghost" onClick={deck.removeSlide} className="text-muted-foreground"><Trash2 className="h-4 w-4" />Remove</Button>
            </WithTip>
          )}
        </div>

        <ExportBar sizeId={sizeId} preset={preset} slideCount={slides.length} onDownload={download} onDownloadAll={downloadAll} onUpload={upload} />
      </div>

      {/* Controls, in the order a graphic is built */}
      <div className="min-w-0 space-y-4">
        <Section step={1} title="Layout" tip="Each layout stacks its photo, colour and type in a different way. Hover one to see what it is best for. Your words and photo carry over when you switch.">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(9.25rem,1fr))] gap-2">
            {thumbnails.map(({ item, sample }) => (
              <WithTip key={item.id} tip={<><strong className="block font-semibold">{item.bestFor}</strong>{item.layers}</>}>
                <button
                  type="button"
                  aria-pressed={slide.template === item.id}
                  onClick={() => deck.chooseTemplate(item.id)}
                  className={cn(
                    "group flex flex-col items-center gap-1.5 rounded-lg border p-1.5 text-xs font-semibold transition-[border-color,background-color,transform] hover:-translate-y-0.5",
                    slide.template === item.id ? "border-primary bg-highlight text-highlight-foreground ring-2 ring-primary/30" : "border-border bg-card hover:border-tide hover:bg-highlight/60",
                  )}
                >
                  <span aria-hidden className="pointer-events-none overflow-hidden rounded"><PromoCanvas slide={sample} sizeId="og" scale={0.11} /></span>
                  {item.label}
                </button>
              </WithTip>
            ))}
          </div>
        </Section>

        <Section step={2} title="Style" tip="The four newest styles pair a colour set with a photo finish. Your words and layout stay unchanged; you can still adjust the photo finish below.">
          <div className="grid gap-2 sm:grid-cols-2">
            {PALETTE_PRESETS.map((option) => {
              const check = checkPresetContrast(option);
              return (
                <WithTip key={option.id} tip={`${option.description} Headline contrast ${check.headlineRatio}:1.`}>
                  <Button variant="outline"
                    type="button"
                    aria-pressed={slide.presetId === option.id}
                    onClick={() => update({ presetId: option.id, ...(STYLE_TREATMENTS[option.id] ? { treatment: STYLE_TREATMENTS[option.id] } : {}) })}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors",
                      slide.presetId === option.id ? "border-primary bg-highlight text-highlight-foreground ring-2 ring-primary/30" : "border-border bg-card hover:border-tide hover:bg-highlight/60",
                    )}
                  >
                    {option.name}
                    <span aria-hidden className="flex shrink-0 overflow-hidden rounded-full border border-border">
                      {[option.ground, option.headline, option.support, option.focal].map((color, index) => <span key={index} className="h-4 w-4" style={{ backgroundColor: color }} />)}
                    </span>
                  </Button>
                </WithTip>
              );
            })}
          </div>
        </Section>

        <Section
          step={3}
          title="Photo"
          tip="Use real studio photos. Uploads stay on this device for this visit only; nothing is stored until you choose Get a link."
          action={
            <div className="flex gap-1.5">
              <WithTip tip="Add up to 10 photos from this device. Large phone photos are resized automatically.">
                <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}><ImagePlus className="h-4 w-4" />Upload</Button>
              </WithTip>
              <WithTip tip="Open the camera and use the picture straight away (phones and tablets).">
                <Button type="button" size="sm" variant="outline" onClick={() => cameraRef.current?.click()} aria-label="Take a photo"><Camera className="h-4 w-4" /></Button>
              </WithTip>
            </div>
          }
        >
          <input ref={fileRef} type="file" accept="image/*" multiple className="hidden" onChange={(event) => { void addFiles(event.target.files); event.target.value = ""; }} />
          <input ref={cameraRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => { void addFiles(event.target.files); event.target.value = ""; }} />
          <div role="radiogroup" aria-label="Photo finish" className="mb-3 flex flex-wrap gap-1.5">
            {PHOTO_TREATMENTS.map((option) => (
              <WithTip key={option.id} tip={option.use}>
                <button type="button" role="radio" aria-checked={slide.treatment === option.id} onClick={() => update({ treatment: option.id })} className={chip(slide.treatment === option.id)}>{option.label}</button>
              </WithTip>
            ))}
          </div>
          {template.photos === 2 && (
            <div role="radiogroup" aria-label="Which photo to change" className="mb-3 inline-flex rounded-lg border bg-muted p-0.5">
              {([["photo", "Main photo"], ["photo2", "Small framed photo"]] as const).map(([key, label]) => (
                <button key={key} type="button" role="radio" aria-checked={slot === key} onClick={() => setSlot(key)} className={cn("!min-h-9 rounded-md px-3 text-xs font-semibold", slot === key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{label}</button>
              ))}
            </div>
          )}
          <div
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); void addFiles(event.dataTransfer.files); }}
            className={cn("grid max-h-56 grid-cols-4 gap-2 overflow-y-auto rounded-lg p-1 sm:grid-cols-5", dragging && "bg-highlight outline-dashed outline-2 outline-tide")}
          >
            {photos.map((photo) => {
              const chosen = slide[activeSlot] === photo.src;
              return (
                <button
                  key={photo.src}
                  type="button"
                  title={photo.label}
                  aria-label={`Use photo: ${photo.label}`}
                  aria-pressed={chosen}
                  onClick={() => update({ [activeSlot]: photo.src })}
                  className={cn("relative aspect-[4/3] overflow-hidden rounded-md border-2 transition-[border-color,transform] hover:scale-[1.03]", chosen ? "border-primary ring-2 ring-primary/30" : "border-transparent")}
                >
                  <img src={photo.src} alt="" loading="lazy" className="h-full w-full object-cover" />
                  {photo.isCustom && <span className="absolute left-1 top-1 rounded bg-primary px-1 text-[9px] font-bold uppercase text-primary-foreground">New</span>}
                </button>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">Drag photos onto the grid to add them.</p>
        </Section>

        <Section
          step={4}
          title="Words"
          tip="Only the fields this layout uses are shown. Text that runs past the guide length is shrunk to fit, so shorter always reads stronger."
          action={
            <WithTip tip="Puts this layout's sample words and colours back. Your photo stays.">
              <Button type="button" size="sm" variant="ghost" onClick={deck.resetCopy} className="text-muted-foreground"><RotateCcw className="h-4 w-4" />Reset</Button>
            </WithTip>
          }
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {template.fields.map((field) => {
              const value = slide[field.key];
              const over = value.length > field.max;
              const id = `promo-${field.key}`;
              const shared = { id, value, "aria-describedby": `${id}-count`, onChange: (event: { target: { value: string } }) => update({ [field.key]: event.target.value }) };
              return (
                <div key={field.key} className={cn("space-y-1", field.wide && "sm:col-span-2")}>
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor={id} className="flex items-center gap-1 text-xs font-semibold">{field.label}<InfoTip tip={field.hint} label={`About ${field.label.toLowerCase()}`} /></Label>
                    <span id={`${id}-count`} className={cn("text-[11px] tabular-nums", over ? "font-semibold text-warning" : "text-muted-foreground")}>
                      {value.length}/{field.max}{over && <span className="sr-only"> — longer than the guide length; the text will be shrunk</span>}
                    </span>
                  </div>
                  {field.max > 60 ? <Textarea rows={2} {...shared} /> : <Input {...shared} />}
                </div>
              );
            })}
          </div>
          {template.usesRows && <div className="mt-3"><ScheduleRows rows={slide.rows} onChange={(rows) => update({ rows })} /></div>}
        </Section>

        <Section step={5} title="Ready-made carousels" tip="Builds a full swipe-through post from the live schedule: a cover, the content slides and a closing intro offer. This replaces the slides you have now.">
          <div className="flex flex-wrap gap-2">
            <WithTip tip="Cover, one timetable per six classes for the next 7 days, then the 2-class intro offer.">
              <Button loading={building === "week"} loadingText="Preparing…" type="button" variant="outline" size="sm" disabled={building !== null} onClick={() => buildCarousel("week")}>
                <CalendarDays className="h-4 w-4" />This week's schedule
              </Button>
            </WithTip>
            <WithTip tip="Cover, one card for each class on this week's schedule with its description, then the 2-class intro offer.">
              <Button loading={building === "classes"} loadingText="Preparing…" type="button" variant="outline" size="sm" disabled={building !== null} onClick={() => buildCarousel("classes")}>
                <Sparkles className="h-4 w-4" />Class spotlight
              </Button>
            </WithTip>
          </div>
        </Section>
      </div>
    </div>
  );
}
