import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ArrowDown, Trash2, Check, Cloud, Download, Film, FolderSearch, Pause, Play, RefreshCw, Search, ShieldCheck, Upload, Volume2, VolumeX, X } from "lucide-react";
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
import { installGraphicFonts } from "@/lib/graphics/fonts";
import { DRIVE_SIZE_MESSAGE, exceedsDriveVideoLimit, MAX_LOCAL_VIDEO_BYTES } from "./videoLimits";
import { VideoImpactAudio } from "./videoImpactAudio";
import { VideoCanvas } from "./VideoCanvas";
import { VideoWorkoutImport } from "./VideoWorkoutImport";
import {
  DEFAULT_VIDEO_DESIGN, VIDEO_FORMATS, VIDEO_RECIPES, formatVideoTime, getVideoFormat,
  normalizeVideoDesign, importVideoWorkout, removeVideoWorkout, pickRecipeCopy, preferredVideoMimeType, randomizeVideoEffects,
  autoVideoCuts, montageSeconds, montagePosition, MAX_MONTAGE_CLIPS,
  CUT_DESIGN_KEYS, resolveCutDesign, editCutDesign, freshVideoCuts, actionVideoCuts, type CutDesign, type VideoDesign, type VideoFormatId, type VideoRecipeId, type VideoCut,
} from "./videoTypes";

const STORAGE_KEY = "drake-video-design-v1";
const MAX_LOCAL_BYTES = MAX_LOCAL_VIDEO_BYTES;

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
    if (!video.seeking && Math.abs(video.currentTime - time) < 0.02 && video.readyState >= 2) {
      video.removeEventListener("seeked", done);
      resolve();
    }
  });
}

async function scanSeek(video: HTMLVideoElement, time: number) {
  let timer: number;
  try { await Promise.race([seek(video, time), new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error("Scanning stalled. Browse this source to select a moment manually.")), 8000); })]); }
  finally { window.clearTimeout(timer); }
}

interface LoadedClip { id: string; url: string; name: string; kind: "drive" | "device"; video: HTMLVideoElement; duration: number }

async function prepareClip(blob: Blob, id: string, name: string, kind: LoadedClip["kind"]): Promise<LoadedClip> {
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.playsInline = true; video.preload = "auto";
  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error("This footage took too long to load. Try a smaller MP4 or WebM.")), 30000);
      video.onloadeddata = () => { window.clearTimeout(timeout); resolve(); };
      video.onerror = () => { window.clearTimeout(timeout); reject(new Error("This clip could not be played. Try an MP4 or WebM copy.")); };
      video.src = url; video.load();
    });
    // MediaRecorder WebM often omits duration metadata; seek to its end to discover it.
    if (!Number.isFinite(video.duration)) {
      await new Promise<void>((resolve, reject) => {
        const timeout = window.setTimeout(() => { cleanup(); reject(new Error("This clip has no readable duration. Try an MP4 copy.")); }, 10000);
        const cleanup = () => { window.clearTimeout(timeout); video.removeEventListener("durationchange", check); video.removeEventListener("timeupdate", check); };
        const check = () => { if (Number.isFinite(video.duration) && video.duration > 0) { cleanup(); resolve(); } };
        video.addEventListener("durationchange", check); video.addEventListener("timeupdate", check);
        video.currentTime = 1e10;
      });
      await seek(video, 0);
    }
    if (video.duration <= 0) throw new Error("This clip has no readable duration.");
    video.onloadeddata = null; video.onerror = null;
    return { id, url, name, kind, video, duration: video.duration };
  } catch (error) { video.removeAttribute("src"); video.load(); URL.revokeObjectURL(url); throw error; }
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
  const [clips, setClips] = useState<LoadedClip[]>([]);
  const clipsRef = useRef<LoadedClip[]>([]);
  const transitioningRef = useRef(false);
  const [cuts, setCuts] = useState<VideoCut[]>([]);
  const [cutLength, setCutLength] = useState(5);
  const [editScope, setEditScope] = useState<"cut" | "all">("cut");
  const [notifyAdded, setNotifyAdded] = useState(true);
  const [browsingId, setBrowsingId] = useState<string | null>(null);
  const [scanProgress, setScanProgress] = useState<number | null>(null);
  const sourceBrowserRef = useRef<HTMLVideoElement>(null);
  const cutHistory = useRef<VideoCut[]>([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const source = clips.find((clip) => clip.id === cuts[activeIndex]?.id) ?? null;
  const video = source?.video ?? null;
  const duration = source?.duration ?? 0;
  const activeCut = cuts[activeIndex];
  const totalSeconds = montageSeconds(cuts);
  const offset = montageSeconds(cuts.slice(0, activeIndex));
  const editorDesign = editScope === "cut" ? resolveCutDesign(design, activeCut) : design;
  const renderDesign = { ...resolveCutDesign(design, activeCut), trimStart: 0, trimEnd: totalSeconds || 15 };
  const openingDesignKey = JSON.stringify([{ ...design, trimStart: 0, trimEnd: totalSeconds }, cuts.map(cut => [cut.cutId, cut.start, cut.end, cut.design])]);
  const [safeZones, setSafeZones] = useState(false);
  const [library, setLibrary] = useState<DriveVideo[]>([]);
  const [libraryState, setLibraryState] = useState<"loading" | "ready" | "error">("loading");
  const [libraryError, setLibraryError] = useState("");
  const [query, setQuery] = useState("");
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [sourceError, setSourceError] = useState("");
  const [oversizedDriveId, setOversizedDriveId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const cancelExportRef = useRef(false);
  const audioRef = useRef<{ context: AudioContext; nodes: Map<HTMLVideoElement, MediaElementAudioSourceNode> } | null>(null);
  const impactRef = useRef<VideoImpactAudio | null>(null);
  const impactCueRef = useRef("");
  const browsing = clips.find(clip => clip.id === browsingId);
  const busy = exporting || scanProgress !== null;
  const preset = getPreset(editorDesign.presetId);
  const format = getVideoFormat(design.format);
  const exportSupport = preferredVideoMimeType();

  const update = <K extends keyof VideoDesign>(key: K, value: VideoDesign[K]) => {
    if (CUT_DESIGN_KEYS.includes(key as (typeof CUT_DESIGN_KEYS)[number]) && cuts.length) {
      setCuts(current => editCutDesign(current, activeIndex, { [key]: value } as Partial<CutDesign>, editScope === "all"));
      if (editScope === "all") setDesign(current => ({ ...current, [key]: value }));
    } else setDesign((current) => ({ ...current, [key]: value }));
    if ((key === "trimStart" || key === "trimEnd") && activeCut) {
      video?.pause(); setPlaying(false);
      setCuts((current) => current.map((cut, index) => index === activeIndex ? { ...cut, [key === "trimStart" ? "start" : "end"]: Number(value) } : cut));
    }
  };

  const patchWords = (patch: Partial<CutDesign>) => {
    if (cuts.length) setCuts(current => editCutDesign(current, activeIndex, patch, editScope === "all"));
    if (!cuts.length || editScope === "all") setDesign(current => ({ ...current, ...patch }));
  };
  const removeWorkout = () => {
    const previousDesign = design; const previousCuts = cuts;
    // Each cut restores its own pre-import words when the whole reel is selected.
    if (editScope === "all" && cuts.length) {
      setCuts(current => current.map(cut => {
        const resolved = resolveCutDesign(design, cut);
        return resolved.recipe === "workout-spec" || resolved.workoutBase ? { ...cut, design: { ...cut.design, ...removeVideoWorkout(resolved) } } : cut;
      }));
      setDesign(current => current.recipe === "workout-spec" || current.workoutBase ? { ...current, ...removeVideoWorkout(current) } : current);
    } else patchWords(removeVideoWorkout(editorDesign));
    toast.success("Workout removed. Clips, trims and effects are unchanged.", { duration: 8000, action: { label: "Undo", onClick: () => { setDesign(previousDesign); setCuts(previousCuts); } } });
  };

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

  const randomizeEffects = () => {
    const previous = cuts;
    setCuts(randomizeVideoEffects(cuts, design, activeIndex, editScope === "all"));
    toast.success(editScope === "all" ? "Fresh effects applied across your reel." : `Fresh effects applied to Cut ${activeIndex + 1}.`, {
      description: "Words, footage and trims are unchanged.",
      action: { label: "Undo", onClick: () => setCuts(previous) },
    });
  };

  useEffect(() => { void loadLibrary(); }, [loadLibrary]);
  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(design)); } catch { /* Design persistence is optional in private browsing. */ }
  }, [design]);
  useEffect(() => { clipsRef.current = clips; }, [clips]);
  useEffect(() => () => { clipsRef.current.forEach((clip) => { clip.video.pause(); clip.video.removeAttribute("src"); clip.video.load(); URL.revokeObjectURL(clip.url); }); void audioRef.current?.context.close(); impactRef.current?.close(); }, []);
  useEffect(() => { clips.forEach((clip) => { clip.video.volume = design.volume; clip.video.muted = design.muted; }); }, [clips, design.volume, design.muted]);
  useEffect(() => {
    if (!activeCut || !video) return;
    setDesign((current) => ({ ...current, trimStart: activeCut.start, trimEnd: activeCut.end }));
    if (!exporting && (video.currentTime < activeCut.start || video.currentTime > activeCut.end)) { video.currentTime = activeCut.start; setCurrentTime(offset); }
  }, [activeIndex, activeCut, video, exporting, offset]);

  const activate = useCallback(async (index: number, resume = false) => {
    video?.pause(); setPlaying(false);
    const cut = cuts[index]; const next = clips.find((clip) => clip.id === cut?.id);
    if (!cut || !next) return;
    transitioningRef.current = true;
    try {
      await seek(next.video, cut.start);
      setActiveIndex(index); setCurrentTime(montageSeconds(cuts.slice(0, index)));
      if (resume) { await next.video.play(); setPlaying(true); }
    } finally { transitioningRef.current = false; }
  }, [video, clips, cuts]);
  useEffect(() => {
    if (!video || !activeCut) return;
    const tick = () => {
      setCurrentTime(offset + Math.min(activeCut.end - activeCut.start, Math.max(0, video.currentTime - activeCut.start)));
      if (!exporting && playing && !transitioningRef.current && (video.currentTime >= activeCut.end - 0.04 || video.ended)) {
        video.pause();
        if (activeIndex < cuts.length - 1) void activate(activeIndex + 1, true).catch(() => { setPlaying(false); toast.error("Tap Play to continue the next clip."); });
        else setPlaying(false);
      }
    };
    video.addEventListener("timeupdate", tick);
    return () => video.removeEventListener("timeupdate", tick);
  }, [video, activeCut, offset, exporting, activeIndex, cuts, activate, playing]);

  useEffect(() => {
    if (!playing || exporting || !design.impactAudio || design.muted) return;
    const closing = design.endCard && currentTime >= totalSeconds - Math.min(1.8, totalSeconds * 0.24);
    const cue = closing ? "closing" : `cut-${activeIndex}`;
    if (impactCueRef.current !== cue) { impactCueRef.current = cue; impactRef.current?.hit(closing); }
  }, [playing, exporting, design.impactAudio, design.muted, design.endCard, currentTime, totalSeconds, activeIndex]);

  const addClip = (clip: LoadedClip) => {
    setClips((current) => [...current, clip]);
    setCuts((current) => [...current, { id: clip.id, cutId: crypto.randomUUID(), start: 0, end: Math.min(cutLength, clip.duration) }]);
    setSourceError("");
    setOversizedDriveId(null);
    if (notifyAdded) toast.success(`Added “${clip.name}” to your reel.`);
  };
  const openDriveVideo = async (file: DriveVideo) => {
    if (exporting || loadingId) return;
    if (clips.some((clip) => clip.id === file.id)) { setBrowsingId(file.id); clips.forEach(clip => clip.video.pause()); setPlaying(false); return; }
    if (cuts.length >= MAX_MONTAGE_CLIPS) { toast.info("Use up to 8 clips per reel. Remove one to add another."); return; }
    if (exceedsDriveVideoLimit(file.size)) { setSourceError(DRIVE_SIZE_MESSAGE); setOversizedDriveId(file.id); return; }
    setOversizedDriveId(null);
    setLoadingId(file.id); setSourceError("");
    try { addClip(await prepareClip(await fetchDriveVideo(file.id, file.mimeType), file.id, file.name, "drive")); }
    catch (error) { const message = error instanceof Error ? error.message : "The clip could not be loaded."; setSourceError(message); if (/over 200 MB/i.test(message)) setOversizedDriveId(file.id); toast.error(message); }
    finally { setLoadingId(null); }
  };
  const upload = async (files: File[]) => {
    if (exporting || loadingId) return;
    setLoadingId("upload");
    try {
      for (const file of files.slice(0, MAX_MONTAGE_CLIPS - cuts.length)) {
        if ((!file.type.startsWith("video/") && !/\.(mov|mp4|webm|m4v)$/i.test(file.name)) || file.size > MAX_LOCAL_BYTES) { toast.error(`${file.name}: choose a video under 250 MB.`); continue; }
        try { addClip(await prepareClip(file, crypto.randomUUID(), file.name, "device")); }
        catch (error) { toast.error(error instanceof Error ? error.message : "The clip could not be played."); }
      }
      if (files.length > MAX_MONTAGE_CLIPS - cuts.length) toast.info("A reel can contain up to 8 clips.");
    } finally { setLoadingId(null); }
  };
  const removeClip = (index: number) => {
    const removed = clips.find((clip) => clip.id === cuts[index]?.id);
    clips.forEach((clip) => clip.video.pause()); setPlaying(false);
    cutHistory.current.push(...cuts);
    setCuts((current) => current.filter((_, i) => i !== index));
    const stillUsed = cuts.some((cut, i) => i !== index && cut.id === removed?.id);
    if (!stillUsed) setClips((current) => current.filter((clip) => clip !== removed)); setActiveIndex(0);
    if (removed && !stillUsed) { removed.video.removeAttribute("src"); removed.video.load(); URL.revokeObjectURL(removed.url); }
  };
  const addSourceCuts = (index: number, count: number) => {
    const sourceCut = cuts[index]; const clip = clips.find(item => item.id === sourceCut?.id);
    if (!clip || exporting) return;
    const room = MAX_MONTAGE_CLIPS - cuts.length;
    if (!room) { toast.info("Use up to 8 cuts per reel. Remove a cut to make room."); return; }
    clips.forEach(item => item.video.pause()); setPlaying(false);
    const moments = freshVideoCuts(clip.id, clip.duration, Math.min(room, count), cutLength, [...cuts, ...cutHistory.current]);
    insertMoments(index, moments);
  };
  const insertMoments = (index: number, moments: VideoCut[]) => {
    if (!moments.length) { toast.info("No unused stretch fits. Browse the source to choose or reuse a moment yourself."); return; }
    cutHistory.current.push(...cuts, ...moments);
    clips.forEach(item => item.video.pause()); setPlaying(false);
    setCuts(current => [...current.slice(0, index + 1), ...moments, ...current.slice(index + 1)]);
    setActiveIndex(index + 1);
    if (notifyAdded) toast.success(`${moments.length} cut${moments.length === 1 ? "" : "s"} added. Review the selected moments.`);
  };
  const shuffleReel = () => {
    const next = autoVideoCuts(cuts.map(cut => ({ id: cut.id, duration: clips.find(clip => clip.id === cut.id)!.duration })), cutLength, [...cuts, ...cutHistory.current]);
    if (next.length !== cuts.length) { toast.info("Not enough unused footage for a full shuffle. Browse a source or add more footage."); return; }
    cutHistory.current.push(...cuts, ...next);
    clips.forEach(clip => clip.video.pause()); setPlaying(false); setActiveIndex(0); setCuts(next.map((cut, index) => ({ ...cut, design: cuts[index]?.design })));
  };
  const scanSource = async () => {
    if (!browsing || busy) return;
    const scout = document.createElement("video"); scout.src = browsing.url; scout.muted = true; scout.preload = "auto";
    setScanProgress(0);
    const canvas = document.createElement("canvas"); canvas.width = 48; canvas.height = 27;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    try {
      await new Promise<void>((resolve, reject) => { const timer = window.setTimeout(() => reject(new Error("Scanning could not load this footage. Try browsing it manually.")), 15000); scout.onloadeddata = () => { window.clearTimeout(timer); resolve(); }; scout.onerror = () => { window.clearTimeout(timer); reject(new Error("This footage could not be scanned.")); }; scout.load(); });
      const samples: { time: number; score: number }[] = [];
      const count = Math.min(80, Math.max(6, Math.ceil(browsing.duration / 2)));
      for (let i = 0; i < count; i++) {
        const time = Math.min(browsing.duration - 0.3, browsing.duration * (i + 0.5) / count);
        await scanSeek(scout, Math.max(0, time - 0.2)); ctx!.drawImage(scout, 0, 0, 48, 27);
        const before = ctx!.getImageData(0, 0, 48, 27).data;
        await scanSeek(scout, Math.max(0, time)); ctx!.drawImage(scout, 0, 0, 48, 27);
        const after = ctx!.getImageData(0, 0, 48, 27).data;
        let score = 0; for (let pixel = 0; pixel < before.length; pixel += 4) score += Math.abs(before[pixel] - after[pixel]) + Math.abs(before[pixel + 1] - after[pixel + 1]) + Math.abs(before[pixel + 2] - after[pixel + 2]);
        samples.push({ time, score }); setScanProgress(Math.round((i + 1) / count * 100));
      }
      const moments = actionVideoCuts(browsing.id, browsing.duration, samples, Math.min(3, MAX_MONTAGE_CLIPS - cuts.length), cutLength, [...cuts, ...cutHistory.current]);
      insertMoments(activeIndex, moments);
    } catch (error) { toast.error(error instanceof Error ? error.message : "Try browsing this footage manually."); }
    finally { scout.pause(); scout.removeAttribute("src"); scout.load(); setScanProgress(null); }
  };
  const moveClip = (index: number, direction: number) => {
    clips.forEach((clip) => clip.video.pause()); setPlaying(false); setActiveIndex(0);
    setCuts((current) => { const next = [...current]; [next[index], next[index + direction]] = [next[index + direction], next[index]]; return next; });
  };

  const filteredLibrary = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return library.filter((file) => !needle || `${file.name} ${file.folderPath}`.toLowerCase().includes(needle));
  }, [library, query]);

  const chooseRecipe = (recipe: VideoRecipeId) => {
    update("recipe", recipe);
    const hasStartingWords = VIDEO_RECIPES.some(item => item.id === editorDesign.recipe && item.headline === editorDesign.headline && item.support === editorDesign.support && item.cta === editorDesign.cta);
    if (hasStartingWords) {
      const copy = pickRecipeCopy(recipe);
      update("headline", copy.headline); update("support", copy.support); update("kicker", copy.kicker);
    }
  };

  const togglePlayback = async () => {
    if (!video || exporting) return;
    if (playing) { video.pause(); setPlaying(false); return; }
    try {
      if (design.impactAudio && !design.muted) {
        if (!impactRef.current) impactRef.current = new VideoImpactAudio();
        await impactRef.current.resume(); impactCueRef.current = "";
      }
      if (currentTime >= totalSeconds - 0.1) await activate(0, true);
      else { if (video.currentTime < activeCut.start || video.currentTime >= activeCut.end) await seek(video, activeCut.start); await video.play(); setPlaying(true); }
    } catch { toast.error("Tap Play again or try an MP4/WebM clip."); }
  };

  const exportVideo = async () => {
    const canvas = canvasRef.current; const mime = preferredVideoMimeType();
    if (!canvas || !clips.length || !mime || exporting) return;
    setExporting(true); setExportProgress(0); cancelExportRef.current = false;
    clips.forEach((clip) => clip.video.pause()); setPlaying(false);
    let stream: MediaStream | null = null;
    let destination: MediaStreamAudioDestinationNode | null = null;
    const connected: MediaElementAudioSourceNode[] = [];
    let impactDestination: MediaStreamAudioDestinationNode | null = null;
    let connectedMix: MediaStreamAudioSourceNode | null = null;
    try {
      await installGraphicFonts();
      setSafeZones(false);
      stream = canvas.captureStream(30);
      if (design.impactAudio && !design.muted) {
        try {
          if (!impactRef.current) impactRef.current = new VideoImpactAudio();
          await impactRef.current.resume();
          impactDestination = impactRef.current.context.createMediaStreamDestination(); impactRef.current.connect(impactDestination);
        } catch { toast.warning("Impact audio is unavailable; your visual effects will still export."); }
      }
      if (!design.muted && design.volume > 0) {
        try {
          if (!audioRef.current) audioRef.current = { context: new AudioContext(), nodes: new Map() };
          const { context, nodes } = audioRef.current; await context.resume();
          destination = context.createMediaStreamDestination();
          for (const clip of clips) {
            let node = nodes.get(clip.video);
            if (!node) { node = context.createMediaElementSource(clip.video); nodes.set(clip.video, node); node.connect(context.destination); }
            node.connect(destination); connected.push(node);
          }
          destination.stream.getAudioTracks().forEach((track) => stream!.addTrack(track));
        } catch { toast.warning("Your reel will export without audio on this browser."); }
      }
      if (impactDestination) {
        const originalTrack = stream.getAudioTracks()[0];
        if (originalTrack) {
          const mixed = impactRef.current!.context.createMediaStreamDestination();
          const original = impactRef.current!.context.createMediaStreamSource(new MediaStream([originalTrack]));
          original.connect(mixed); impactRef.current!.connect(mixed);
          impactRef.current!.disconnect(impactDestination); impactDestination = mixed;
          stream.removeTrack(originalTrack);
          // Releasing the source destination in finally releases this temporary audio graph.
          connectedMix = original;
        }
        impactDestination.stream.getAudioTracks().forEach(track => stream!.addTrack(track));
      }
      const recorder = new MediaRecorder(stream, { mimeType: mime.mimeType, videoBitsPerSecond: 8_000_000 });
      recorderRef.current = recorder; const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
      const finished = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mime.mimeType.split(";")[0] }));
        recorder.onerror = () => reject(new Error("Video export stopped unexpectedly."));
      });
      // Sources are already decoded. Seek each occurrence independently, including reused footage.
      let elapsed = 0; let closingHit = false;
      for (let index = 0; index < cuts.length && !cancelExportRef.current; index++) {
        const cut = cuts[index]; const clip = clips.find((item) => item.id === cut.id)!;
        await seek(clip.video, cut.start);
        setActiveIndex(index); setCurrentTime(elapsed);
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
        if (index === 0) recorder.start(250);
        await clip.video.play(); setPlaying(true);
        if (impactDestination) impactRef.current?.hit(index === 0);
        await new Promise<void>((resolve, reject) => {
          let frame = 0; const deadline = performance.now() + (cut.end - cut.start + 15) * 1000;
          const tick = () => {
            const time = Math.min(cut.end - cut.start, Math.max(0, clip.video.currentTime - cut.start));
            setExportProgress(Math.round((elapsed + time) / totalSeconds * 100));
            if (!closingHit && design.endCard && elapsed + time >= totalSeconds - Math.min(1.8, totalSeconds * 0.24)) { closingHit = true; if (impactDestination) impactRef.current?.hit(true); }
            if (cancelExportRef.current || clip.video.currentTime >= cut.end - 0.04 || clip.video.ended) { clip.video.pause(); cancelAnimationFrame(frame); resolve(); }
            else if (performance.now() > deadline) { clip.video.pause(); reject(new Error("Footage playback stalled. Try a shorter cut or another clip.")); }
            else frame = requestAnimationFrame(tick);
          }; tick();
        });
        elapsed += cut.end - cut.start;
      }
      if (recorder.state !== "inactive") recorder.stop();
      const blob = await finished;
      if (!cancelExportRef.current && blob.size) {
        saveBlob(blob, `drake-${clips.length > 1 ? "studio-montage" : "studio-story"}-${design.recipe}.${mime.extension}`);
        setExportProgress(100); toast.success("Your reel downloaded. Review it before posting.");
      }
    } catch (error) { if (!cancelExportRef.current) toast.error(error instanceof Error ? error.message : "The reel could not export. Your edits are unchanged."); }
    finally {
      clips.forEach((clip) => clip.video.pause()); setPlaying(false);
      if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop(); recorderRef.current = null;
      connectedMix?.disconnect();
      if (impactDestination) { impactRef.current?.disconnect(impactDestination); impactDestination.stream.getTracks().forEach(track => track.stop()); }
      stream?.getTracks().forEach((track) => track.stop());
      for (const node of connected) { try { node.disconnect(destination!); } catch { /* Already disconnected. */ } }
      setExporting(false); await activate(0).catch(() => undefined);
    }
  };

  const cancelExport = () => {
    cancelExportRef.current = true;
    video?.pause();
    if (recorderRef.current?.state !== "inactive") recorderRef.current?.stop();
  };

  const sourceLabel = source ? `${source.kind === "drive" ? "Google Drive" : "This device"} · ${source.name}` : "No footage selected";
  const selectedSeconds = totalSeconds;

  return (
    <div className="grid min-w-0 items-start gap-6 xl:grid-cols-[minmax(20rem,0.9fr)_minmax(28rem,1.1fr)]">
      <div className="min-w-0 space-y-4 xl:sticky xl:top-4">
        <div className="flex min-h-[24rem] items-center justify-center overflow-hidden rounded-xl border bg-surface-2 p-3 [background-image:radial-gradient(hsl(var(--border))_1px,transparent_1px)] [background-size:16px_16px] sm:min-h-[34rem]">
          <div className={cn("w-full overflow-hidden rounded-lg bg-drake-dark shadow-card", design.format === "vertical" ? "max-w-[310px]" : design.format === "square" ? "max-w-[480px]" : "max-w-[580px]")} style={{ aspectRatio: `${format.width} / ${format.height}` }}>
            <VideoCanvas ref={canvasRef} video={video} design={renderDesign} openingDesignKey={openingDesignKey} timeOffset={offset - (activeCut?.start ?? 0)} safeZones={safeZones} cutStart={activeCut?.start ?? 0} cutEnd={activeCut?.end ?? 15} hasPrevious={activeIndex > 0} hasNext={activeIndex < cuts.length - 1} cutIndex={activeIndex} cutCount={cuts.length} />
          </div>
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold" title={sourceLabel}>{sourceLabel}</p>
          <p className="mt-1 text-xs text-muted-foreground">{source ? `${format.width}×${format.height} · ${formatVideoTime(selectedSeconds)} selected · ${exportSupport ? `${exportSupport.extension.toUpperCase()} export on this browser` : "Export not supported"}` : "Choose Drive footage or upload a short clip to begin."}</p>
        </div>
        {sourceError && <div role="alert" className="space-y-3 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-foreground"><p>{oversizedDriveId ? DRIVE_SIZE_MESSAGE : sourceError}</p>{oversizedDriveId && <div className="flex flex-wrap gap-2"><Button asChild variant="outline" size="sm"><a href={`https://drive.google.com/file/d/${encodeURIComponent(oversizedDriveId)}/view`} target="_blank" rel="noopener noreferrer">Open original in Google Drive</a></Button><Button type="button" variant="outline" size="sm" disabled={busy || loadingId !== null} onClick={() => uploadRef.current?.click()}>Upload smaller copy</Button></div>}</div>}
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="icon" aria-label={playing ? "Pause preview" : "Play preview"} disabled={!source || !duration || exporting} onClick={() => void togglePlayback()}>{playing ? <Pause /> : <Play />}</Button>
          <Button type="button" variant="ghost" size="icon" aria-label={design.muted ? "Unmute clip audio" : "Mute clip audio"} disabled={!source || exporting} onClick={() => update("muted", !design.muted)}>{design.muted ? <VolumeX /> : <Volume2 />}</Button>
          <input aria-label="Preview position" type="range" min={0} max={totalSeconds} step={0.05} value={Math.min(totalSeconds, Math.max(0, currentTime))} disabled={!source || !duration || exporting} onChange={(event) => { const time = Number(event.target.value); video?.pause(); setPlaying(false); const position = montagePosition(cuts, time); if (position) { setActiveIndex(position.index); const target = clips.find((clip) => clip.id === cuts[position.index].id); if (target) target.video.currentTime = position.sourceTime; } setCurrentTime(time); }} className="h-11 min-w-32 flex-1 accent-primary" />
          <span className="min-w-20 text-right text-xs tabular-nums text-muted-foreground">{formatVideoTime(currentTime)} / {formatVideoTime(selectedSeconds)}</span>
        </div>
        {exporting && <div className="space-y-2" role="status" aria-live="polite"><div className="flex items-center justify-between gap-3 text-xs"><span>Rendering in real time—keep this tab open.</span><span className="font-semibold tabular-nums">{exportProgress}%</span></div><Progress value={exportProgress} className="h-2" /><Button type="button" size="sm" variant="ghost" onClick={cancelExport}><X />Cancel export</Button></div>}
        <Button type="button" variant="gold" size="lg" className="w-full" disabled={!source || !duration || busy || !!loadingId || !exportSupport} loading={exporting} loadingText={`Exporting ${exportProgress}%`} onClick={() => void exportVideo()}><Download />{exporting ? "Rendering video" : `Download ${exportSupport?.extension.toUpperCase() ?? "video"}`}</Button>
        <p className="text-xs leading-5 text-muted-foreground">Exports include your words, motion and original clip audio when allowed. Downloads run on this device and use no Lovable chat credits.</p>
      </div>

      <fieldset disabled={busy} className="min-w-0 space-y-5 rounded-xl border bg-card p-4 text-foreground shadow-card sm:p-5">
        <Section step={1} title="Footage" description="Build up to 8 cuts from any combination of sources. Choose the pace; originals stay unchanged.">
          <input ref={uploadRef} type="file" multiple aria-label="Upload video clips" accept="video/mp4,video/quicktime,video/webm,video/x-m4v,.mov,.m4v" className="hidden" onChange={(event) => { void upload(Array.from(event.target.files ?? [])); event.target.value = ""; }} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={exporting || loadingId !== null} onClick={() => uploadRef.current?.click()}><Upload />Upload clips</Button>
            <Button type="button" size="sm" variant="ghost" loading={libraryState === "loading"} loadingText="Finding clips…" disabled={exporting} onClick={() => void loadLibrary()}><RefreshCw />Refresh Drive</Button>
          </div>
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={notifyAdded} onChange={event => setNotifyAdded(event.target.checked)} className="h-4 w-4 accent-primary" />Show confirmation when a clip is added</label>
          <div className="space-y-2"><Label htmlFor="cut-length">Suggested cut length</Label><Input id="cut-length" type="number" min={2} max={30} value={cutLength} onChange={event => setCutLength(Math.min(30, Math.max(2, Number(event.target.value) || 2)))} /><p className="text-xs text-muted-foreground">Suggested: 5 seconds. Fresh cuts vary around this length; trim any cut up to 60 seconds.</p></div>
          <p className="text-xs leading-5 text-muted-foreground">Drive imports: up to 200 MB per original. Device uploads: up to 250 MB. Larger originals need a compressed copy before editing.</p>
          <div className="relative"><Search aria-hidden className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" /><Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search footage" aria-label="Search Drive footage" className="pl-9" /></div>
          {libraryState === "error" && <div role="alert" className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm"><p>{libraryError}</p><Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => void loadLibrary()}>Try Drive again</Button></div>}
          {libraryState === "ready" && !filteredLibrary.length && <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">No videos match this search. Upload a clip or try another name.</p>}
          {libraryState === "loading" && !library.length && <div role="status" className="grid grid-cols-2 gap-2"><div className="h-28 animate-pulse rounded-lg bg-muted" /><div className="h-28 animate-pulse rounded-lg bg-muted" /></div>}
          {!!filteredLibrary.length && <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {filteredLibrary.map((file) => <button key={file.id} type="button" aria-pressed={clips.some((clip) => clip.id === file.id)} disabled={exporting || loadingId !== null} onClick={() => void openDriveVideo(file)} className={cn("group flex min-w-0 items-center gap-3 rounded-lg border p-2 text-left transition-colors hover:border-tide hover:bg-highlight", clips.some((clip) => clip.id === file.id) && "border-primary bg-highlight")}>
              <span className="relative h-20 w-16 shrink-0 overflow-hidden rounded-md bg-muted"><Film className="absolute inset-0 m-auto h-6 w-6 text-muted-foreground" />{file.thumbnailLink && <img src={file.thumbnailLink} alt="" className="absolute inset-0 h-full w-full object-cover" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} />}<span className="absolute bottom-1 right-1 rounded bg-drake-dark/85 px-1 text-[10px] text-drake-light">{formatVideoTime(file.durationMs / 1000)}</span></span>
              <span className="min-w-0 flex-1"><span className="block truncate text-xs font-semibold" title={file.name}>{loadingId === file.id ? "Loading clip…" : file.name}</span><span className="mt-1 block truncate text-[11px] text-muted-foreground" title={file.folderPath}>{file.folderPath}</span><span className="mt-1 block text-[11px] text-muted-foreground">{file.width && file.height ? `${file.width}×${file.height} · ` : ""}{(file.size / 1024 / 1024).toFixed(1)} MB</span>{exceedsDriveVideoLimit(file.size) && <span className="mt-1 block text-[11px] font-semibold text-foreground">Over Drive limit · view upload options</span>}</span>
            </button>)}
          </div>}
          {!!cuts.length && <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">Your reel · {cuts.length} clips · {formatVideoTime(totalSeconds)}</h3><Button type="button" size="sm" variant="outline" disabled={busy} onClick={shuffleReel}>Shuffle fresh cuts</Button></div>
            <p className="text-xs leading-5 text-muted-foreground">Fresh suggestions skip cuts already used during this editing session. Browse a source to watch any point or intentionally reuse footage.</p>
            {cuts.map((cut, index) => { const clip = clips.find((item) => item.id === cut.id)!; return <div key={cut.cutId ?? index} className={cn("flex min-w-0 flex-wrap items-center gap-1 rounded-lg border p-2", activeIndex === index && "border-primary bg-highlight")}>
              <button type="button" aria-pressed={activeIndex === index} disabled={exporting} onClick={() => void activate(index).catch(() => toast.error("This cut could not open. Try another moment."))} className="min-h-11 min-w-0 flex-1 basis-24 text-left"><span className="block truncate text-xs font-semibold">{index + 1}. {clip.name}</span><span className="text-xs text-muted-foreground">{formatVideoTime(cut.start)}–{formatVideoTime(cut.end)} · {formatVideoTime(cut.end - cut.start)} cut</span></button>
              <Button type="button" variant="ghost" size="icon" aria-label={`Move clip ${index + 1} earlier`} disabled={!index || exporting} onClick={() => moveClip(index, -1)}><ArrowUp className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label={`Move clip ${index + 1} later`} disabled={index === cuts.length - 1 || exporting} onClick={() => moveClip(index, 1)}><ArrowDown className="h-4 w-4" /></Button>
              <Button type="button" variant="ghost" size="icon" aria-label={`Remove clip ${index + 1}`} disabled={exporting} onClick={() => removeClip(index)}><Trash2 className="h-4 w-4" /></Button>
              <div className="flex w-full flex-wrap gap-2 border-t border-border/60 pt-2"><Button type="button" size="sm" variant="outline" disabled={exporting || cuts.length >= MAX_MONTAGE_CLIPS} onClick={() => addSourceCuts(index, 1)}>Add another cut</Button><Button type="button" size="sm" variant="ghost" disabled={exporting || cuts.length > MAX_MONTAGE_CLIPS - 3} onClick={() => addSourceCuts(index, 3)}>Find 3 moments</Button><Button type="button" size="sm" variant="ghost" onClick={() => { clips.forEach(item => item.video.pause()); setPlaying(false); setBrowsingId(clip.id); }}>Browse source</Button></div>
            </div>; })}
          </div>}
          {browsing && <div className="space-y-3 rounded-lg border border-primary/40 bg-highlight/40 p-3">
            <div className="flex items-center justify-between gap-2"><h3 className="min-w-0 truncate text-sm font-semibold">Browse original · {browsing.name}</h3><Button type="button" size="icon" variant="ghost" aria-label="Close source browser" onClick={() => setBrowsingId(null)}><X /></Button></div>
            <video key={browsing.id} ref={sourceBrowserRef} src={browsing.url} controls muted playsInline preload="auto" aria-label="Original footage browser" className="max-h-72 w-full rounded-lg bg-drake-dark" />
            <p className="text-xs leading-5 text-muted-foreground">Watch and scrub the entire original, then add the moment you want. Scan looks for visual movement—not named exercises or guaranteed best reps. Camera movement can also score highly.</p>
            <div className="flex flex-wrap gap-2"><Button type="button" size="sm" variant="outline" disabled={cuts.length >= MAX_MONTAGE_CLIPS} onClick={() => { const start = Math.max(0, Math.min(browsing.duration - Math.min(2, browsing.duration), sourceBrowserRef.current?.currentTime ?? 0)); sourceBrowserRef.current?.pause(); insertMoments(activeIndex, [{ id: browsing.id, cutId: crypto.randomUUID(), start, end: Math.min(browsing.duration, start + cutLength) }]); }}>Add cut at playhead</Button><Button type="button" size="sm" variant="outline" loading={scanProgress !== null} loadingText={`Scanning ${scanProgress}%`} disabled={cuts.length >= MAX_MONTAGE_CLIPS} onClick={() => void scanSource()}>Find action moments</Button></div>
          </div>}
          <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />Owner-only access. The design is remembered on this device; private footage and Drive identifiers are not saved.</p>
        </Section>

        <div className="space-y-2 rounded-lg border border-primary/30 bg-highlight/40 p-3">
          <Label>Apply words and motion to</Label>
          <Select value={editScope} onValueChange={value => setEditScope(value as "cut" | "all")}><SelectTrigger aria-label="Apply words and motion to"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cut">Selected cut</SelectItem><SelectItem value="all">Entire reel</SelectItem></SelectContent></Select>
          <p role="status" className="text-xs leading-5 text-muted-foreground">{editScope === "cut" && activeCut ? `Editing Cut ${activeIndex + 1}. Select another cut above to give it different words and motion.` : "Changes apply across every cut, replacing that setting’s individual edits."} Text entrances replay at each cut; the closing and audio stay reel-wide.</p>
          {editScope === "cut" && activeCut?.design && Object.keys(activeCut.design).length > 0 && <Button type="button" size="sm" variant="ghost" onClick={() => setCuts(current => current.map((cut, index) => index === activeIndex ? { ...cut, design: undefined } : cut))}>Reset this cut to reel defaults</Button>}
        </div>

        <Section step={2} title="Motion recipe" description="Focused compositions, plus a saved-workout showcase. No endless template library.">
          <div className="space-y-2"><Button type="button" variant="outline" disabled={!cuts.length || busy || loadingId !== null} onClick={randomizeEffects}><RefreshCw className="h-4 w-4" />Randomize effects</Button><p className="text-xs leading-5 text-muted-foreground">Mix transitions, headline motion and graphic layers for {editScope === "all" ? "every cut" : "the selected cut"}. Enables animation; keeps your words, colours and trims. Choices stay fixed for playback and download. Click again for a fresh mix or fine-tune below.</p></div>
          <div className="grid gap-2 sm:grid-cols-2">{VIDEO_RECIPES.map((recipe) => <button key={recipe.id} type="button" aria-pressed={editorDesign.recipe === recipe.id} onClick={() => chooseRecipe(recipe.id)} className={cn("rounded-lg border p-3 text-left transition-colors", editorDesign.recipe === recipe.id ? "border-primary bg-highlight ring-1 ring-primary/30" : "hover:border-tide hover:bg-highlight/60")}><span className="flex items-center justify-between gap-2 text-xs font-semibold">{recipe.name}{editorDesign.recipe === recipe.id && <Check className="h-4 w-4 text-primary" />}</span><span className="mt-1 block text-[11px] leading-4 text-muted-foreground">{recipe.description}</span></button>)}</div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-2"><Label>Between cuts</Label><Select value={editorDesign.transition} onValueChange={value => update("transition", value as VideoDesign["transition"])} disabled={exporting}><SelectTrigger aria-label="Between cuts"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="cut">Clean cut</SelectItem><SelectItem value="dip">Ink dip</SelectItem><SelectItem value="push">Whip slide</SelectItem><SelectItem value="zoom">Zoom punch</SelectItem><SelectItem value="wipe">Colour sweep</SelectItem><SelectItem value="shutter">Athletic shutter</SelectItem></SelectContent></Select></div><div className="flex items-center justify-between gap-3"><Label htmlFor="video-motion">Animated graphics</Label><Switch id="video-motion" checked={editorDesign.motion} disabled={exporting} onCheckedChange={checked => update("motion", checked)} /></div></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2"><Label>Headline motion</Label><Select value={editorDesign.textEffect} onValueChange={value => update("textEffect", value as VideoDesign["textEffect"])}><SelectTrigger aria-label="Headline motion"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="stagger">Word-by-word impact</SelectItem><SelectItem value="snap">Snap and settle</SelectItem><SelectItem value="wipe">Masked reveal</SelectItem></SelectContent></Select></div>
            <div className="space-y-2"><Label>Graphic layers</Label><Select value={editorDesign.overlay} onValueChange={value => update("overlay", value as VideoDesign["overlay"])}><SelectTrigger aria-label="Graphic layers"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="glass">Glass and depth</SelectItem><SelectItem value="outline">Athletic outline</SelectItem><SelectItem value="clean">Clean focus</SelectItem></SelectContent></Select></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between gap-3"><Label htmlFor="video-drift">Camera drift<span className="block text-xs font-normal text-muted-foreground">Slow push-in on each cut. Fill framing only.</span></Label><Switch id="video-drift" checked={editorDesign.cameraDrift} disabled={exporting} onCheckedChange={value => update("cameraDrift", value)} /></div>
            <div className="flex items-center justify-between gap-3"><Label htmlFor="video-hud">Studio technical overlay<span className="block text-xs font-normal text-muted-foreground">Brand, city and cut number. No invented stats.</span></Label><Switch id="video-hud" checked={editorDesign.technicalHud} disabled={exporting} onCheckedChange={value => update("technicalHud", value)} /></div>
          </div>
          <div className="flex items-center justify-between gap-3"><Label htmlFor="video-impact-audio">Impact sound accents <span className="block text-xs font-normal text-muted-foreground">Quiet hits on cuts and closing. No music license needed.</span></Label><Switch id="video-impact-audio" checked={design.impactAudio} onCheckedChange={checked => update("impactAudio", checked)} /></div>
          <p className="text-xs leading-5 text-muted-foreground">Opening zoom, kinetic words, moving outline type and staggered cue cards. Highlights follow the story—not measured reps. Motion off also disables transitions. Sound is optional and respects mute.</p>
          <div role="radiogroup" aria-label="Video format" className="flex flex-wrap gap-2">{VIDEO_FORMATS.map((item) => <WithTip key={item.id} tip={`${item.width}×${item.height}. ${item.use}`}><button type="button" role="radio" aria-checked={design.format === item.id} onClick={() => update("format", item.id as VideoFormatId)} className={cn("rounded-lg border px-3 py-2 text-xs font-semibold", design.format === item.id ? "border-primary bg-primary text-primary-foreground" : "hover:border-tide hover:bg-highlight")}>{item.label}</button></WithTip>)}</div>
        </Section>

        <VideoWorkoutImport disabled={exporting} activeWorkout={editorDesign.recipe === "workout-spec" || editorDesign.workoutBase ? editorDesign.headline || "Workout cards" : undefined} onRemove={removeWorkout} onImport={(copy) => {
          if (editScope === "all" && cuts.length) {
            setCuts(current => current.map(cut => ({ ...cut, design: { ...cut.design, ...importVideoWorkout(resolveCutDesign(design, cut), copy) } })));
            setDesign(current => ({ ...current, ...importVideoWorkout(current, copy) }));
          } else patchWords(importVideoWorkout(editorDesign, copy));
          toast.success("Workout added to your story. All words are editable; programming is unchanged.");
        }} />

        <Section step={3} title="Colour story" description="The complete generated-media palette: white and near-black, signature teal and gold, plus restrained complementary tones.">
          <Select value={editorDesign.presetId} onValueChange={(value) => update("presetId", value as PalettePresetId)}>
            <SelectTrigger aria-label="Video colour story"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectGroup><SelectLabel>Light and neutral</SelectLabel>{PALETTE_PRESETS.filter((item) => item.isLight || item.id === "raw-charcoal").map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectGroup>
              <SelectGroup><SelectLabel>Brand and expressive</SelectLabel>{PALETTE_PRESETS.filter((item) => !item.isLight && item.id !== "raw-charcoal").map((item) => <SelectItem key={item.id} value={item.id}>{item.name}</SelectItem>)}</SelectGroup>
            </SelectContent>
          </Select>
          <div className="flex items-center gap-3"><span aria-hidden className="flex overflow-hidden rounded-full border border-border">{[preset.ground, preset.headline, preset.support, preset.focal].map((color, index) => <span key={`${color}-${index}`} className="h-6 w-8" style={{ backgroundColor: color }} />)}</span><p className="text-xs leading-5 text-muted-foreground">{preset.description}</p></div>
        </Section>

        <Section step={4} title="Words and timing" description="Trim the selected cut and edit its words, or choose Entire reel above. The branded closing appears once.">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="video-kicker">Small label</Label><Input id="video-kicker" value={editorDesign.kicker} maxLength={52} onChange={(event) => update("kicker", event.target.value)} placeholder="Small label" /></div>
            <div className="space-y-2"><Label htmlFor="video-cta">End-card action</Label><Input id="video-cta" value={design.cta} maxLength={30} onChange={(event) => update("cta", event.target.value)} placeholder="Call to action" /></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="video-headline">Headline</Label><Textarea id="video-headline" rows={2} value={editorDesign.headline} maxLength={90} onChange={(event) => update("headline", event.target.value)} placeholder="Headline" /><p className="text-right text-[11px] text-muted-foreground">{editorDesign.headline.length}/90</p></div>
            <div className="space-y-2 sm:col-span-2"><Label htmlFor="video-support">Supporting line {editorDesign.recipe === "coach-cue" && <span className="font-normal text-muted-foreground">— separate up to 3 cues with ·</span>}</Label><Textarea id="video-support" rows={2} value={editorDesign.support} maxLength={150} onChange={(event) => update("support", event.target.value)} placeholder="Supporting line" /></div>
          </div>
          {editorDesign.recipe === "workout-spec" && <div className="space-y-2"><div className="flex flex-wrap items-center justify-between gap-2"><Label htmlFor="video-specs">Workout cards — one per line, up to 3</Label><Button type="button" variant="ghost" size="sm" disabled={exporting} onClick={removeWorkout}>Clear workout cards</Button></div><Textarea id="video-specs" rows={3} maxLength={240} value={editorDesign.specs} onChange={event => update("specs", event.target.value)} placeholder="Workout details" /><p className="text-xs text-muted-foreground">Programmed targets, not a live timer or an athlete’s measured reps.</p></div>}
          <div className="grid gap-4 rounded-lg bg-muted/60 p-3 sm:grid-cols-2">
            <div><div className="flex justify-between gap-2"><Label htmlFor="trim-start">Trim start</Label><span className="text-xs tabular-nums text-muted-foreground">{formatVideoTime(design.trimStart)}</span></div><input id="trim-start" type="range" min={0} max={Math.max(0, duration - Math.min(2, duration))} step={0.1} value={design.trimStart} disabled={!duration || exporting} onChange={(event) => { const start = Math.min(Number(event.target.value), design.trimEnd - Math.min(2, duration)); update("trimStart", Math.max(0, start)); if (video) video.currentTime = Math.max(0, start); }} className="mt-2 h-8 w-full accent-primary" /></div>
            <div><div className="flex justify-between gap-2"><Label htmlFor="trim-end">Trim end</Label><span className="text-xs tabular-nums text-muted-foreground">{formatVideoTime(design.trimEnd)}</span></div><input id="trim-end" type="range" min={Math.min(duration, design.trimStart + Math.min(2, duration))} max={Math.min(duration, design.trimStart + 60)} step={0.1} value={design.trimEnd} disabled={!duration || exporting} onChange={(event) => update("trimEnd", Math.min(duration, Math.max(design.trimStart + Math.min(2, duration), Number(event.target.value))))} className="mt-2 h-8 w-full accent-primary" /></div>
          </div>
          <div className="space-y-2"><Label>Closing style</Label><Select value={design.closing} onValueChange={value => update("closing", value as VideoDesign["closing"])}><SelectTrigger aria-label="Closing style"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="stamp">Action stamp</SelectItem><SelectItem value="split">Kinetic split</SelectItem><SelectItem value="plaque">Editorial plaque</SelectItem><SelectItem value="minimal">Classic minimal</SelectItem><SelectItem value="loop">Loop back to opening</SelectItem></SelectContent></Select><p className="text-xs text-muted-foreground">Animated brand slam, split, plaque or a return to your actual opening frame. Appears once when Branded end card is on.</p></div>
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
      </fieldset>
    </div>
  );
}
