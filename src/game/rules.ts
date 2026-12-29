import {
  OUTFITS,
  PHYSICS,
  type MissionDef,
  type MissionState,
  type OutfitId,
  type RunStats,
} from './types';

export const MISSION_CATALOG: MissionDef[] = [
  { id: 'kela-15', label: 'Collect 15 Kela in one run', metric: 'bananasRun', target: 15, rewardBananas: 15 },
  { id: 'dist-150', label: 'Run 150m in one run', metric: 'distanceRun', target: 150, rewardBananas: 20 },
  { id: 'score-300', label: 'Score 300 points in a run', metric: 'scoreRun', target: 300, rewardBananas: 20 },
  { id: 'bounce-2', label: 'Bounce on 2 mushrooms', metric: 'bouncesRun', target: 2, rewardBananas: 20 },
  { id: 'fever-1', label: 'Trigger Jungle Fever once', metric: 'feverRun', target: 1, rewardBananas: 25 },
  { id: 'stomp-1', label: 'Stomp a swooping bird', metric: 'stompsRun', target: 1, rewardBananas: 25 },
  { id: 'close-3', label: 'Score 3 close calls in a run', metric: 'closeCallsRun', target: 3, rewardBananas: 25 },
  { id: 'kela-35', label: 'Collect 35 Kela in one run', metric: 'bananasRun', target: 35, rewardBananas: 30 },
  { id: 'dist-240', label: 'Reach Temple Ruins (240m)', metric: 'distanceRun', target: 240, rewardBananas: 35 },
  { id: 'smash-3', label: 'Smash 3 obstacles', metric: 'smashesRun', target: 3, rewardBananas: 30 },
  { id: 'score-750', label: 'Score 750 points in a run', metric: 'scoreRun', target: 750, rewardBananas: 40 },
  { id: 'stomp-3', label: 'Stomp 3 birds in one run', metric: 'stompsRun', target: 3, rewardBananas: 45 },
  { id: 'dist-480', label: 'Reach Sunset Gorge (480m)', metric: 'distanceRun', target: 480, rewardBananas: 50 },
  { id: 'fever-2', label: 'Trigger Jungle Fever twice', metric: 'feverRun', target: 2, rewardBananas: 50 },
  { id: 'dist-720', label: 'Reach Monsoon Night (720m)', metric: 'distanceRun', target: 720, rewardBananas: 75 },
  { id: 'kela-70', label: 'Collect 70 Kela in one run', metric: 'bananasRun', target: 70, rewardBananas: 65 },
  { id: 'score-1500', label: 'Score 1500 points in a run', metric: 'scoreRun', target: 1500, rewardBananas: 80 },
];

export const ACTIVE_MISSION_SLOTS = 3;

export function getComboMultiplier(combo: number): number {
  if (combo >= 12) return 4;
  if (combo >= 6) return 3;
  if (combo >= 3) return 2;
  return 1;
}

export function calculateBananaPoints(combo: number, isFever: boolean): number {
  const base = 10 * getComboMultiplier(combo);
  return isFever ? base * 2 : base;
}

export function calculateBunchPoints(isFever: boolean): number {
  return isFever ? 100 : 50;
}

export function calculateGoldenPoints(isFever: boolean): number {
  return isFever ? 200 : 100;
}

export function computeFeverChargeGain(kind: 'banana' | 'bunch' | 'golden' | 'stomp' | 'smash'): number {
  switch (kind) {
    case 'banana':
      return 7;
    case 'bunch':
      return 22;
    case 'golden':
      return 38;
    case 'stomp':
      return 16;
    case 'smash':
      return 10;
  }
}

export function clampFeverCharge(charge: number): number {
  return Math.max(0, Math.min(PHYSICS.FEVER_MAX_CHARGE, charge));
}

export function computeSpeedLevel(speed: number): number {
  const ratio = (speed - PHYSICS.BASE_SPEED) / (PHYSICS.MAX_SPEED - PHYSICS.BASE_SPEED);
  return Math.min(5, Math.max(1, 1 + Math.floor(ratio * 4.2)));
}

export function computeBiomeIndex(distance: number, startOffsetIdx: number, totalBiomes: number): number {
  if (totalBiomes <= 0) return 0;
  const steps = Math.floor(Math.max(0, distance) / PHYSICS.BIOME_STEP_METERS);
  return (startOffsetIdx + steps) % totalBiomes;
}

export function isOutfitUnlocked(
  outfitId: OutfitId,
  unlockedOutfits: OutfitId[],
  totalBananas: number,
  highScore: number
): boolean {
  const cfg = OUTFITS.find((o) => o.id === outfitId);
  if (!cfg) return false;
  if (cfg.unlockBananas === 0 && cfg.unlockHighScore === 0) return true;
  if (unlockedOutfits.includes(outfitId)) return true;
  return highScore >= cfg.unlockHighScore || totalBananas >= cfg.unlockBananas;
}

export function canBuyOutfit(
  outfitId: OutfitId,
  unlockedOutfits: OutfitId[],
  totalBananas: number,
  highScore: number
): boolean {
  const cfg = OUTFITS.find((o) => o.id === outfitId);
  if (!cfg || cfg.costBananas <= 0) return false;
  if (isOutfitUnlocked(outfitId, unlockedOutfits, totalBananas, highScore)) return false;
  return totalBananas >= cfg.costBananas;
}

export function pickInitialMissionIds(): string[] {
  return MISSION_CATALOG.slice(0, ACTIVE_MISSION_SLOTS).map((m) => m.id);
}

export function createMissionState(id: string): MissionState {
  const def = MISSION_CATALOG.find((m) => m.id === id) ?? MISSION_CATALOG[0];
  return {
    id: def.id,
    label: def.label,
    metric: def.metric,
    target: def.target,
    progress: 0,
    rewardBananas: def.rewardBananas,
    completed: false,
  };
}

export function buildMissionsFromIds(ids: string[]): MissionState[] {
  const valid = ids.filter((id) => MISSION_CATALOG.some((m) => m.id === id));
  const result = valid.slice(0, ACTIVE_MISSION_SLOTS).map(createMissionState);
  let cursor = 0;
  while (result.length < ACTIVE_MISSION_SLOTS && cursor < MISSION_CATALOG.length) {
    const candidate = MISSION_CATALOG[cursor++];
    if (!result.some((m) => m.id === candidate.id)) {
      result.push(createMissionState(candidate.id));
    }
  }
  return result;
}

export function evaluateMissions(
  missions: MissionState[],
  stats: RunStats,
  totalBananas: number
): { missions: MissionState[]; newlyCompleted: MissionState[] } {
  const newlyCompleted: MissionState[] = [];
  const next = missions.map((m) => {
    if (m.completed) return m;
    let raw = 0;
    switch (m.metric) {
      case 'bananasRun':
        raw = stats.bananasRun;
        break;
      case 'distanceRun':
        raw = Math.floor(stats.distance);
        break;
      case 'scoreRun':
        raw = stats.score;
        break;
      case 'stompsRun':
        raw = stats.stomps;
        break;
      case 'smashesRun':
        raw = stats.smashes;
        break;
      case 'feverRun':
        raw = stats.feversTriggered;
        break;
      case 'closeCallsRun':
        raw = stats.closeCalls;
        break;
      case 'bouncesRun':
        raw = stats.bounces;
        break;
      case 'totalBananas':
        raw = totalBananas;
        break;
    }
    const progress = Math.min(m.target, raw);
    const completed = raw >= m.target;
    const updated: MissionState = { ...m, progress, completed };
    if (completed) {
      newlyCompleted.push(updated);
    }
    return updated;
  });
  return { missions: next, newlyCompleted };
}

export function replaceCompletedMissions(
  missions: MissionState[],
  completedOffset: number
): string[] {
  const kept = missions.filter((m) => !m.completed).map((m) => m.id);
  const used = new Set(kept);
  const total = MISSION_CATALOG.length;
  let idx = completedOffset % total;
  let guard = 0;
  while (kept.length < ACTIVE_MISSION_SLOTS && guard < total * 2) {
    const candidate = MISSION_CATALOG[idx % total];
    idx += 1;
    guard += 1;
    if (!used.has(candidate.id)) {
      kept.push(candidate.id);
      used.add(candidate.id);
    }
  }
  return kept;
}

export interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
}

/**
 * Determines whether the monkey is landing cleanly on top of a bird (or mushroom)
 * rather than colliding side-on or from beneath.
 */
export function isTopStomp(monkeyVy: number, monkeyBottomPrev: number, obstacleTop: number, tolerance = 24): boolean {
  return monkeyVy > 60 && monkeyBottomPrev <= obstacleTop + tolerance;
}
