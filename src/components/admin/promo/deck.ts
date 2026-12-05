import { useCallback, useMemo, useState } from "react";
import type { ExportSizeId } from "@/lib/graphics/export";
import { STUDIO_PHOTOS, type PhotoItem } from "./photos";
import { createSlide, getTemplate, MAX_SLIDES, type PromoSlide } from "./types";

const SWAPPABLE = ["kicker", "headline", "subtitle", "focal", "stat", "statLabel", "footer", "ghostWord", "presetId", "treatment"] as const;

/**
 * Changing layout keeps everything the owner typed or chose. Only values still showing the old layout's
 * sample are replaced by the new layout's sample.
 */
export function switchTemplate(slide: PromoSlide, templateId: string): PromoSlide {
  const previous = getTemplate(slide.template).defaults;
  const next = createSlide(templateId, slide.photo, slide.photo2, { rows: slide.rows });
  const kept: Record<string, string> = {};
  for (const key of SWAPPABLE) {
    const value = slide[key];
    if (value && value !== (previous[key] ?? "")) kept[key] = value;
  }
  return { ...next, ...kept };
}

/** What an AI content package hands to the designer. */
export interface IncomingPost {
  suggested_template: string;
  headline: string;
  detail: string;
  cta: string;
}

export function usePromoDeck() {
  const [photos, setPhotos] = useState<PhotoItem[]>(STUDIO_PHOTOS);
  const [sizeId, setSizeId] = useState<ExportSizeId>("ig-post");
  const [slides, setSlides] = useState<PromoSlide[]>(() => [createSlide("floating-card", STUDIO_PHOTOS[0].src, STUDIO_PHOTOS[8].src)]);
  const [active, setActiveIndex] = useState(0);

  const index = Math.min(active, slides.length - 1);
  const slide = slides[index];

  const patchActive = useCallback((change: (current: PromoSlide) => PromoSlide) => {
    setSlides((all) => all.map((item, i) => (i === Math.min(active, all.length - 1) ? change(item) : item)));
  }, [active]);

  const update = useCallback((patch: Partial<PromoSlide>) => patchActive((current) => ({ ...current, ...patch })), [patchActive]);
  const chooseTemplate = useCallback((templateId: string) => patchActive((current) => switchTemplate(current, templateId)), [patchActive]);
  const resetCopy = useCallback(() => patchActive((current) => createSlide(current.template, current.photo, current.photo2)), [patchActive]);

  const setActive = useCallback((next: number) => setActiveIndex(Math.max(0, next)), []);

  const addSlide = useCallback(() => {
    setSlides((all) => {
      if (all.length >= MAX_SLIDES) return all;
      const at = Math.min(active, all.length - 1);
      setActiveIndex(at + 1);
      return [...all.slice(0, at + 1), { ...all[at] }, ...all.slice(at + 1)];
    });
  }, [active]);

  const removeSlide = useCallback(() => {
    setSlides((all) => {
      if (all.length <= 1) return all;
      const at = Math.min(active, all.length - 1);
      setActiveIndex(Math.max(0, at - 1));
      return all.filter((_, i) => i !== at);
    });
  }, [active]);

  const replaceSlides = useCallback((next: PromoSlide[]) => {
    if (!next.length) return;
    setSlides(next.slice(0, MAX_SLIDES));
    setActiveIndex(0);
  }, []);

  /** Newest uploads go first; the first one becomes the main photo of the slide being edited. */
  const addPhotos = useCallback((items: PhotoItem[]) => {
    if (!items.length) return;
    setPhotos((all) => [...items, ...all.filter((existing) => !items.some((item) => item.src === existing.src))]);
    patchActive((current) => ({ ...current, photo: items[0].src }));
  }, [patchActive]);

  const loadPost = useCallback((post: IncomingPost, imageUrl?: string) => {
    if (imageUrl && !photos.some((photo) => photo.src === imageUrl)) {
      setPhotos((all) => [{ src: imageUrl, label: `AI: ${post.headline}`, isCustom: true }, ...all]);
    }
    patchActive((current) => ({
      ...switchTemplate(current, post.suggested_template),
      headline: post.headline,
      subtitle: post.detail,
      focal: post.cta.replace(/\s*[→>]+\s*$/, "").slice(0, 24),
      photo: imageUrl ?? current.photo,
    }));
  }, [photos, patchActive]);

  return useMemo(
    () => ({ photos, sizeId, setSizeId, slides, active: index, setActive, slide, update, chooseTemplate, resetCopy, addSlide, removeSlide, replaceSlides, addPhotos, loadPost }),
    [photos, sizeId, slides, index, setActive, slide, update, chooseTemplate, resetCopy, addSlide, removeSlide, replaceSlides, addPhotos, loadPost],
  );
}

export type PromoDeck = ReturnType<typeof usePromoDeck>;
