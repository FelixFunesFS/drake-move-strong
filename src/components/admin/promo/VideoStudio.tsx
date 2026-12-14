import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, Cloud, Download, Film, FolderSearch, Pause, Play, RefreshCw, Search, ShieldCheck, Upload, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { WithTip } from "@/components/ui/info-tip";
import { PALETTE_PRESETS, getPreset, type PalettePresetId } from "@/lib/graphics/palette";
import { cn } from "@/lib/utils";
import { fetchDriveVideo, listDriveVideos, type DriveVideo } from "./driveVideoClient";
import { VideoCanvas } from "./VideoCanvas";
import {
  DEFAULT_VIDEO_DESIGN, VIDEO_FORMATS, VIDEO_RECIPES, clampVideoTrim, formatVideoTime, getVideoFormat,
  normalizeVideoDesign, pickRecipeCopy, preferredVideoMimeType, selectedVideoSeconds,
  type VideoDesign, type VideoFormatId, type VideoRecipeId,
} from "./videoTypes";

const STORAGE_KEY = "drake-video-design-v1";
const MAX_LOCAL_BYTES = 250 * 1024 * 1024;

function savedDesign(): VideoDesign {
  try { return normalizeVideoDesign(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") ?? DEFAULT_VIDEO_DESIGN); }
  catch { return DEFAULT_VIDEO_DESIGN; }
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function seek(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve) => {
    const done = () => { video.removeEventListener("seeked", done); resolve(); };
    video.addEventListener("seeked", done, { once: true });
    video.currentTime = time;
    if (Math.abs(video.currentTime - time) < 0.02 && video.readyState >= 2) {
      video.removeEventListener("seeked", done);
      resolve();
    }
  });
}

function Section({ step, title, description, children }: { step: number; title: string; description: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-b border-border pb-5 last:border-0 last:pb-0">
      <div className="flex items-start gap-3">
        <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-highlight text-xs font-bold text-highlight-foreground">{step}</span>
        <div><h2 className="text-sm font-semibold">{title}</h2><p className="mt-0.5 text-xs leading-5 text-muted-foreground">{description}</p></div>
      </div>
      {children}
    </section>
  );
}

export default function VideoStudio() {
  const [design, setDesign] = useState<VideoDesign>(savedDesign);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const [source, setSource] = useState<{ url: string; name: string; kind: "drive" | "device" } | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [safeZones, setSafeZones] = useState(false);
  const [library, setLibrary] = useState<DriveVideo[]>([]);
  const [libraryState, setLibraryState] = useState<"loading" | "ready" | "error">("loading");
  const [libraryError, setLibraryError] = useState("");
  const [query, setQuery] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const cancelExportRef = useRef(false);
  const audioRef = useRef<{ context: AudioContext; source: MediaElementAudioSourceNode } | null>(null);
  const preset = getPreset(design.presetId);
  const format = getVideoFormat(design.format);
  const exportSupport = preferredVideoMimeType();

  const update = <K extends keyof VideoDesign>(key: K, value: VideoDesign[K]) => setDesign((current) => ({ ...current, [key]: value }));

  const loadLibrary = useCallback(async () => {
    setLibraryState("loading");
    setLibraryError("");
    try {
      setLibrary(await listDriveVideos());
      setLibraryState("ready");
    } catch (error) {
      setLibraryError(error instanceof Error ? error.message : "The Drive footage library could not be loaded.");
      setLibraryState("error");
    }
  }, []);

  useEffect(() => { void loadLibrary(); }, [loadLibrary]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(design)); } catch { /* Design persistence is optional in private browsing. */ }
  }, [design]);
  useEffect(() => {
    if (!video) return;
    video.volume = design.volume;
    video.muted = design.muted;
  }, [video, design.volume, design.muted]);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source.url); }, [source]);
  useEffect(() => () => { void audioRef.current?.context.close(); }, []);

  const selectSource = (url: string, name: string, kind: "drive" | "device") => {
    video?.pause();
    setPlaying(false);
    setSourceError("");
    setDuration(0);
    setCurrentTime(0);
    setSource({ url, name, kind });
    setDesign((current) => ({ ...current, trimStart: 0, trimEnd: 15 }));
  };

  const openDriveVideo = async (file: DriveVideo) => {
    if (exporting) return;
    setLoadingId(file.id);
    setSourceError("");
    try {
      const blob = await fetchDriveVideo(file.id, file.mimeType);
      selectSource(URL.createObjectURL(blob), file.name, "drive");
      toast.success(`Loaded ${file.name}. Choose a recipe and make it yours.`);
    } catch (error) {
      const message = error instanceof Error ? error.message : "The video could not be loaded.";
      setSourceError(message);
      toast.error(message);
    } finally { setLoadingId(null); }
  };

  const upload = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("video/") && !/\.(mov|mp4|webm|m4v)$/i.test(file.name)) {
      toast.error("Choose an MP4, MOV, M4V or WebM video."); return;
    }
    if (file.size > MAX_LOCAL_BYTES) { toast.error("Choose a video under 250 MB, preferably a short vertical clip."); return; }
    selectSource(URL.createObjectURL(file), file.name, "device");
  };

  const filteredLibrary = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return library.filter((file) => !needle || `${file.name} ${file.folderPath}`.toLowerCase().includes(needle));
  }, [library, query]);

  const chooseRecipe = (recipe: VideoRecipeId) => {
    setDesign((current) => {
      const hasStartingWords = VIDEO_RECIPES.some((item) => item.id === current.recipe && item.headline === current.headline && item.support === current.support && item.cta === current.cta);
      return { ...current, recipe, ...(hasStartingWords ? pickRecipeCopy(recipe) : {}) };
    });
  };

  const togglePlayback = async () => {
    if (!video || !duration || exporting) return;
    if (playing) { video.pause(); setPlaying(false); return; }
    if (video.currentTime < design.trimStart || video.currentTime >= design.trimEnd - 0.05) await seek(video, design.trimStart);
    try { await video.play(); setPlaying(true); }
    catch { toast.error("Your browser paused playback. Tap Play again or try another video format."); }
  };

  const exportVideo = async () => {
    const canvas = canvasRef.current;
    if (!video || !canvas || !source || !duration || exporting) return;
    const mime = preferredVideoMimeType();
    if (!mime || typeof canvas.captureStream !== "function") {
      toast.error("This browser cannot export canvas video. Use current Chrome, Edge or Safari, or try another device."); return;
    }
    setExporting(true);
    setExportProgress(0);
    cancelExportRef.current = false;
    video.pause();
    setPlaying(false);
    const chunks: Blob[] = [];
    let monitor = 0;
    let stream: MediaStream | null = null;
    let audioDestination: MediaStreamAudioDestinationNode | null = null;
    try {
      await seek(video, design.trimStart);
      stream = canvas.captureStream(30);
      if (!design.muted && design.volume > 0) {
        try {
          if (!audioRef.current) {
            const context = new AudioContext();
            audioRef.current = { context, source: context.createMediaElementSource(video) };
          }
          const { context, source: audioSource } = audioRef.current;
          await context.resume();
          audioDestination = context.createMediaStreamDestination();
          audioSource.connect(audioDestination);
          audioSource.connect(context.destination);
          audioDestination.stream.getAudioTracks().forEach((track) => stream!.addTrack(track));
        } catch { toast.warning("Exporting without sound because this browser could not read the clip’s audio."); }
      }
      const recorder = new MediaRecorder(stream, { mimeType: mime.mimeType, videoBitsPerSecond: 8_000_000 });
      recorderRef.current = recorder;
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime.mimeType.split(";")[0] }));
        recorder.onerror = (event) => reject((event as Event & { error?: DOMException }).error ?? new Error("Video export stopped unexpectedly."));
      });
      recorder.start(250);
      await video.play();
      setPlaying(true);
      monitor = window.setInterval(() => {
        const progress = Math.min(1, Math.max(0, (video.currentTime - design.trimStart) / selectedVideoSeconds(design)));
        setExportProgress(Math.round(progress * 100));
        if (video.currentTime >= design.trimEnd - 0.04 || video.ended) {
          video.pause();
          if (recorder.state !== "inactive") recorder.stop();
        }
      }, 100);
      const blob = await finished;
      if (!cancelExportRef.current && blob.size) {
        const cleanName = source.name.replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "studio-story";
        saveBlob(blob, `drake-${cleanName}-${design.recipe}.${mime.extension}`);
        setExportProgress(100);
        toast.success(`${mime.extension.toUpperCase()} downloaded. Review it once before posting.`);
      }
    } catch (error) {
      if (!cancelExportRef.current) toast.error(error instanceof Error ? error.message : "The video could not be exported. Your footage and words are unchanged.");
    } finally {
      window.clearInterval(monitor);
      video.pause();
      setPlaying(false);
      if (recorderRef.current && recorderRef.current.state !== "inactive") recorderRef.current.stop();
      recorderRef.current = null;
      stream?.getTracks().forEach((track) => track.stop());
      if (audioDestination && audioRef.current) {
        try { audioRef.current.source.disconnect(audioDestination); } catch { /* The browser may already have disconnected it. */ }
      }
      setExporting(false);
      await seek(video, design.trimStart).catch(() => undefined);
    }
  };

  const cancelExport = () => {
    cancelExportRef.current = true;
    video?.pause();
    if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
  };

  const sourceLabel = source ? `${source.kind === "drive" ? "Google Drive" : "This device"} · ${source.name}` : "No footage selected";
  const selectedSeconds = selectedVideoSeconds(design);

  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(20rem,0.9fr)_minmax(28rem,1.1fr)]">
      <div className="min-w-0 space-y-4 xl:sticky xl:top-4">
        <div className="flex min-h-[24rem] items-center justify-center overflow-hidden rounded-xl border bg-surface-2 p-3 [background-image:radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:16px_16px] sm:min-h-[34rem]">
          <div className={cn("w-full overflow-hidden rounded-lg bg-drake-dark shadow-card", design.format === "vertical" ? "max-w-[310px]" : design.format === "square" ? "max-w-[480px]" : "max-w-[580px]")} style={{ aspectRatio: `${format.width} / ${format.height}` }}>
            <VideoCanvas ref={canvasRef} video={video} design={design} safeZones={safeZones} />
          </div>
        </div>
        <video
          ref={setVideo}
          src={source?.url}
          playsInline
          preload="auto"
          className="hidden"
          onLoadedMetadata={(event) => {
            const nextDuration = Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0;
            if (!nextDuration) { setSourceError("This clip has no readable duration. Try an MP4 or WebM copy."); return; }
            setDuration(nextDuration);
            setDesign((current) => clampVideoTrim({ ...current, trimStart: 0, trimEnd: Math.min(15, nextDuration) }, nextDuration));
            event.currentTarget.currentTime = 0;
          }}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(event) => {
            const time = event.currentTarget.currentTime;
            setCurrentTime(time);
            if (!exporting && time >= design.trimEnd) { event.currentTarget.pause(); setPlaying(false); }
          }}
          onError={() => { if (source) setSourceError("This browser could not play the clip. MP4 (H.264) is the most reliable choice; some MOV files need converting first."); }}
        />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" title={sourceLabel}>{sourceLabel}</p>
          <p className="mt-1 text-xs text-muted-foreground">{source ? `${format.width}×${format.height} · ${formatVideoTime(selectedSeconds)} selected · ${exportSupport ? `${exportSupport.extension.toUpperCase()} export on this browser` : "Export not supported"}` : "Choose Drive footage or upload a short clip to begin."}</p>
        </div>
        {sourceError && <p role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground">{sourceError}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="icon" aria-label={playing ? "Pause preview" : "Play preview"} disabled={!source || !duration || exporting} onClick={() => void togglePlayback()}>{playing ? <Pause /> : <Play />}</Button>
          <Button type="button" variant="ghost" size="icon" aria-label={design.muted ? "Unmute clip audio" : "Mute clip audio"} disabled={!source || exporting} onClick={() => update("muted", !design.muted)}>{design.muted ? <VolumeX /> : <Volume2 />}</Button>
          <input aria-label="Preview position" type="range" min={design.trimStart} max={design.trimEnd} step={0.05} value={Math.min(design.trimEnd, Math.max(design.trimStart, currentTime))} disabled={!source || !duration || exporting} onChange={(event) => { const time = Number(event.target.value); if (video) video.currentTime = time; setCurrentTime(time); }} className="h-11 min-w-32 flex-1 accent-primary" />
          <span className="min-w-20 text-right text-xs tabular-nums text-muted-foreground">{formatVideoTime(Math.max(0, currentTime - design.trimStart))} / {formatVideoTime(selectedSeconds)}</span>
        </div>
        {exporting && <div className="space-y-2" role="status" aria-live="polite"><div className="flex items-center justify-between gap-3 text-xs"><span>Rendering in real time—keep this tab open.</span><span className="font-semibold tabular-nums">{exportProgress}%</span></div><Progress value={exportProgress} className="h-2" /><Button type="button" size="sm" variant="ghost" onClick={cancelExport}><X />Cancel export</Button></div>}
        <Button type="button" variant="gold" size="lg" className="w-full" disabled={!source || !duration || exporting || !exportSupport} loading={exporting} loadingText={`Exporting ${exportProgress}%`} onClick={() => void exportVideo()}><Download />{exporting ? "Rendering video" : `Download ${exportSupport?.extension.toUpperCase() ?? "video"}`}</Button>
        <p className="text-xs leading-5 text-muted-foreground">Exports include your words, motion and original clip audio when allowed. Downloads run on this device and use no Lovable chat credits.</p>
      </div>

      <div className="min-w-0 space-y-5 rounded-xl border bg-card p-4 text-foreground shadow-card sm:p-5">
        <Section step={1} title="Footage" description="Real clips from your Drake Fitness Drive folder or this device. Nothing is posted or shared automatically.">
          <input ref={uploadRef} type="file" accept="video/mp4,video/quicktime,video/webm,video/x-m4v,.mov,.m4v" className="hidden" onChange={(event) => { upload(event.target.files?.[0]); event.target.value = ""; }} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={exporting} onClick={() => uploadRef.current?.click()}><Upload />Upload clip</Button>
            <Button type="button" size="sm" variant="ghost" loading={libraryState === "loading"} loadingText="Finding clips…" disabled={exporting} onClick={() => void loadLibrary()}><RefreshCw />Refresh Drive</Button>
          </div>
          <div className="relative"><Search aria-hidden className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search footage" aria-label="Search Drive footage" className="pl-9" /></div>
          {libraryState === "error" && <div role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"><p>{libraryError}</p><Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => void loadLibrary()}>Try Drive again</Button></div>}
          {libraryState === "ready" && !filteredLibrary.length && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">No videos match this search. Upload a clip or try another name.</p>}
          {libraryState === "loading" && !library.length && <div role="status" className="grid grid-cols-2 gap-2"><div className="h-28 animate-pulse rounded-lg bg-muted" /><div className="h-28 animate-pulse rounded-lg bg-muted" /></div>}
          {!!filteredLibrary.length && <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredLibrary.map((file) => <button key={file.id} type="button" disabled={exporting || loadingId !== null} onClick={() => void openDriveVideo(file)} className={cn("group flex min-w-0 items-center gap-3 rounded-lg border p-2 text-left transition-colors hover:border-tide hover:bg-highlight", source?.name === file.name && "border-primary bg-highlight")}>
              <span className="relative h-20 w-16 shrink-0 overflow-hidden rounded-md bg-muted"><Film className="absolute inset-0 m-auto h-6 w-6 text-muted-foreground" />{file.thumbnailLink && <img src={file.thumbnailLink} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} />}<span className="absolute bottom-1 right-1 rounded bg-drake-dark/85 px-1 text-[10px] text-drake-light">{formatVideoTime(file.durationMs / 1000)}</span></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold" title={file.name}>{loadingId === file.id ? "Loading clip…" : file.name}</span><span className="mt-1 block truncate text-[11px] text-muted-foreground" title={file.folderPath}>{file.folderPath}</span><span className="mt-1 block text-[11px] text-muted-foreground">{file.width && file.height ? `${file.width}×${file.height} · ` : ""}{(file.size / 1024 / 1024).toFixed(1)} MB</span></span>
            </button>)}
          </div>}
          <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Owner-only access. The design is remembered on this device; private footage and Drive identifiers are not saved.</p>
        </Section>

        <Section step={2} title="Motion recipe" description="Three repeatable compositions provide variety without creating another template library.">
          <div className="grid gap-2 sm:grid-cols-3">{VIDEO_RECIPES.map((recipe) => <button key={recipe.id} type="button" aria-pressed={design.recipe === recipe.id} onClick={() => chooseRecipe(recipe.id)} className={cn("rounded-lg border p-3 text-left transition-colors", design.recipe === recipe.id ? "border-primary bg-highlight ring-1 ring-primary/30" : "hover:border-tide hover:bg-highlight/60")}><span className="flex items-center justify-between gap-2 text-xs font-semibold">{recipe.name}{design.recipe === recipe.id && <Check className="h-4 w-4 text-primary" />}</span><span className="mt-1 block text-[11px] leading-4 text-muted-foreground">{recipe.description}</span></button>)}</div>
          <div role="radiogroup" aria-label="Video format" className="flex flex-wrap gap-2">{VIDEO_FORMATS.map((item) => <WithTip key={item.id} tip={`${item.width}×${item.height}. ${item.use}`}><button type="button" role="radio" aria-checked={design.format === item.id} onClick={() => update("format", item.id as VideoFormatId)} className={cn("rounded-lg border px-3 py-2 text-xs font-semibold", design.format === item.id ? "border-primary bg-primary text-primary-foreground" : "hover:border-tide hover:bg-highlight")}>{item.label}</button></WithTip>)}</div>
        </Section>

        <Section step={3} title="Colour story" description="The complete generated-media palette: white and near-black, signature teal and gold, plus restrained complementary tones.">
          <Select value={design.presetId} onValueChange={(value) => update("presetId", value as PalettePresetId)}>
            <SelectTrigger aria-label="Video colour story"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup><SelectLabel>Light and neutral</SelectLabel>{PALETTE_PRESETS.filter((item) => item.isLight || item.id === "raw-charcoal").map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectGroup>
              <SelectGroup><SelectLabel>Brand and expressive</SelectLabel>{PALETTE_PRESETS.filter((item) => !item.isLight && item.id !== "raw-charcoal").map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectGroup>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-3"><span aria-hidden className="flex overflow-hidden rounded-full border border-border">{[preset.ground, preset.headline, preset.support, preset.focal].map((color, index) => <span key={`${color}-${index}`} className="h-6 w-8" style={{ backgroundColor: color }} />)}</span><p className="text-xs leading-5 text-muted-foreground">{preset.description}</p></div>
        </Section>

        <Section step={4} title="Words and timing" description="Short lines read best on a phone. Your edits stay when you switch recipes or colour stories.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="video-kicker">Small label</Label><Input id="video-kicker" value={design.kicker} maxLength={52} onChange={(event) => update("kicker", event.target.value)} placeholder="Small label" /></div>
            <div className="space-y-2"><Label htmlFor="video-cta">End-card action</Label><Input id="video-cta" value={design.cta} maxLength={30} onChange={(event) => update("cta", event.target.value)} placeholder="Call to action" /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="video-headline">Headline</Label><Textarea id="video-headline" rows={2} value={design.headline} maxLength={90} onChange={(event) => update("headline", event.target.value)} placeholder="Headline" /><p className="text-right text-[11px] text-muted-foreground">{design.headline.length}/90</p></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="video-support">Supporting line {design.recipe === "coach-cue" && <span className="font-normal text-muted-foreground">— separate up to 3 cues with ·</span>}</Label><Textarea id="video-support" rows={2} value={design.support} maxLength={150} onChange={(event) => update("support", event.target.value)} placeholder="Supporting line" /></div>
          </div>
          <div className="grid gap-4 rounded-lg bg-muted/60 p-3 sm:grid-cols-2">
            <div><div className="flex justify-between gap-2"><Label htmlFor="trim-start">Trim start</Label><span className="text-xs tabular-nums text-muted-foreground">{formatVideoTime(design.trimStart)}</span></div><input id="trim-start" type="range" min={0} max={Math.max(0, duration - 2)} step={0.1} value={design.trimStart} disabled={!duration || exporting} onChange={(event) => { const start = Math.min(Number(event.target.value), design.trimEnd - 2); setDesign((current) => ({ ...current, trimStart: Math.max(0, start) })); if (video) video.currentTime = Math.max(0, start); }} className="mt-2 h-8 w-full accent-primary" /></div>
            <div><div className="flex justify-between gap-2"><Label htmlFor="trim-end">Trim end</Label><span className="text-xs tabular-nums text-muted-foreground">{formatVideoTime(design.trimEnd)}</span></div><input id="trim-end" type="range" min={Math.min(duration, design.trimStart + 2)} max={Math.min(duration, design.trimStart + 60)} step={0.1} value={design.trimEnd} disabled={!duration || exporting} onChange={(event) => update("trimEnd", Math.max(design.trimStart + 2, Number(event.target.value)))} className="mt-2 h-8 w-full accent-primary" /></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3"><Label htmlFor="video-framing">Fill the frame</Label><Switch id="video-framing" checked={design.framing === "fill"} onCheckedChange={(checked) => update("framing", checked ? "fill" : "fit")} /></div>
            <div className="flex items-center justify-between gap-3"><Label htmlFor="video-end-card">Branded end card</Label><Switch id="video-end-card" checked={design.endCard} onCheckedChange={(checked) => update("endCard", checked)} /></div>
            <div className="flex items-center justify-between gap-3"><Label htmlFor="video-texture">Subtle film texture</Label><Switch id="video-texture" checked={design.texture} onCheckedChange={(checked) => update("texture", checked)} /></div>
            <div className="flex items-center justify-between gap-3"><Label htmlFor="video-safe">Preview safe area</Label><Switch id="video-safe" checked={safeZones} onCheckedChange={setSafeZones} /></div>
          </div>
          <div><div className="flex justify-between gap-2"><Label htmlFor="video-volume">Original clip volume</Label><span className="text-xs tabular-nums text-muted-foreground">{Math.round(design.volume * 100)}%</span></div><input id="video-volume" type="range" min={0} max={1} step={0.05} value={design.volume} disabled={design.muted} onChange={(event) => update("volume", Number(event.target.value))} className="mt-2 h-8 w-full accent-primary" /></div>
        </Section>

        <div className="flex items-start gap-2 rounded-lg bg-highlight/60 p-3 text-xs leading-5 text-highlight-foreground"><FolderSearch className="mt-0.5 h-4 w-4 shrink-0" /><p>Built for short, authentic studio stories. Review member photo consent and the finished export before posting; no social account is connected and nothing publishes from this screen.</p></div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground"><Cloud className="h-4 w-4" />Drive footage is loaded only when you choose a clip.</div>
      </div>
    </div>
  );
}
