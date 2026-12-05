import communityGroupPhoto from "@/assets/community-group-photo-large.jpg";
import communityPlankRows from "@/assets/community-plank-rows-kettlebells-new.jpg";
import groupOverheadPress from "@/assets/group-overhead-press-class.jpg";
import groupTurkishGetup from "@/assets/group-turkish-getup-class.jpg";
import studioGroupGoblet from "@/assets/studio-group-goblet-squats.jpg";
import studioGroupOverhead from "@/assets/studio-group-overhead.jpg";
import studioLargeGroup from "@/assets/studio-large-group.jpg";
import membersOverheadLunge from "@/assets/members-overhead-lunge-natural-light.jpg";
import membersKettlebellSwing from "@/assets/members-kettlebell-swing-pair.jpg";
import membersTurkishGetupPair from "@/assets/members-turkish-getup-pair.jpg";
import heroGroupTurkishGetup from "@/assets/hero-group-turkish-getup.jpg";
import heroKettlebellTraining from "@/assets/hero-kettlebell-training.jpg";
import communityTurkishGetup from "@/assets/community-turkish-getup-class.jpg";
import ctaGroupTurkishGetup from "@/assets/cta-group-turkish-getup.jpg";
import groupPlankRowsKettlebells from "@/assets/group-plank-rows-kettlebells.jpg";
import studioKettlebellClass from "@/assets/studio-kettlebell-class.jpg";
import membersOverheadPressGroup from "@/assets/members-overhead-press-group.jpg";
import membersPlankRowsStudio from "@/assets/members-plank-rows-studio.jpg";
import outdoorTraining from "@/assets/outdoor-training.jpg";
import davidDoubleKb from "@/assets/david-double-kb-storefront-new.jpg";

/** Logo for dark grounds and for light grounds. */
export { default as logoOnDark } from "@/assets/drake-fitness-logo-social.png";
export { default as logoOnLight } from "@/assets/drake-fitness-logo2.png";

export interface PhotoItem {
  src: string;
  label: string;
  isCustom?: boolean;
}

/** Real studio photos only; no stock imagery. */
export const STUDIO_PHOTOS: PhotoItem[] = [
  { src: communityGroupPhoto, label: "Community Group" },
  { src: communityPlankRows, label: "Plank Rows" },
  { src: groupOverheadPress, label: "Overhead Press Class" },
  { src: groupTurkishGetup, label: "Turkish Getup Class" },
  { src: studioGroupGoblet, label: "Goblet Squats" },
  { src: studioGroupOverhead, label: "Studio Overhead" },
  { src: studioLargeGroup, label: "Large Group" },
  { src: membersOverheadLunge, label: "Overhead Lunge" },
  { src: membersKettlebellSwing, label: "KB Swing Pair" },
  { src: membersTurkishGetupPair, label: "TGU Pair" },
  { src: heroGroupTurkishGetup, label: "Hero TGU" },
  { src: heroKettlebellTraining, label: "Hero KB Training" },
  { src: communityTurkishGetup, label: "Community TGU" },
  { src: ctaGroupTurkishGetup, label: "CTA Group TGU" },
  { src: groupPlankRowsKettlebells, label: "Group Plank Rows" },
  { src: studioKettlebellClass, label: "Studio KB Class" },
  { src: membersOverheadPressGroup, label: "Overhead Press Group" },
  { src: membersPlankRowsStudio, label: "Plank Rows Studio" },
  { src: outdoorTraining, label: "Outdoor Training" },
  { src: davidDoubleKb, label: "David Storefront" },
];

const MAX_EDGE = 2048;
export const MAX_UPLOADS_AT_ONCE = 10;

function readOne(file: File): Promise<PhotoItem> {
  return new Promise((resolve, reject) => {
    if (file.type && !file.type.startsWith("image/")) {
      reject(new Error(`${file.name} is not an image.`));
      return;
    }
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      // Phone photos are far larger than any export; shrinking them keeps the editor quick and exports small.
      const ratio = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.width * ratio);
      canvas.height = Math.round(image.height * ratio);
      canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve({ src: canvas.toDataURL("image/jpeg", 0.85), label: file.name.replace(/\.[^.]+$/, ""), isCustom: true });
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`${file.name} could not be opened. Save it as JPG or PNG and try again.`));
    };
    image.src = url;
  });
}

/** Turns chosen files into photos the editor can use; unreadable files are reported, not dropped silently. */
export async function readPhotoFiles(files: FileList | File[]): Promise<{ photos: PhotoItem[]; errors: string[] }> {
  const list = Array.from(files);
  const errors: string[] = [];
  if (list.length > MAX_UPLOADS_AT_ONCE) errors.push(`Only the first ${MAX_UPLOADS_AT_ONCE} photos were added.`);
  const results = await Promise.allSettled(list.slice(0, MAX_UPLOADS_AT_ONCE).map(readOne));
  const photos: PhotoItem[] = [];
  for (const result of results) {
    if (result.status === "fulfilled") photos.push(result.value);
    else errors.push(result.reason instanceof Error ? result.reason.message : "A photo could not be read.");
  }
  return { photos, errors };
}
