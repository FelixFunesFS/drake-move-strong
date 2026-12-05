import { Backpack, Footprints, Repeat, Target, Timer, Weight, type LucideIcon } from 'lucide-react';
import type { ChallengeKind } from '@/lib/challenges';

export const CHALLENGE_ICONS: Record<ChallengeKind, LucideIcon> = {
  swings: Weight,
  ruck: Backpack,
  distance: Footprints,
  minutes: Timer,
  reps: Repeat,
  custom: Target,
};
