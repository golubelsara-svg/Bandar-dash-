import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMissionsFromIds,
  calculateBananaPoints,
  calculateBunchPoints,
  calculateGoldenPoints,
  canBuyOutfit,
  clampFeverCharge,
  computeBiomeIndex,
  computeFeverChargeGain,
  computeSpeedLevel,
  evaluateMissions,
  getComboMultiplier,
  isOutfitUnlocked,
  isTopStomp,
  pickInitialMissionIds,
  rectsOverlap,
  replaceCompletedMissions,
} from './rules';
import { PHYSICS, type RunStats } from './types';

function emptyStats(): RunStats {
  return {
    bananasRun: 0,
    distance: 0,
    score: 0,
    maxCombo: 0,
    stomps: 0,
    smashes: 0,
    feversTriggered: 0,
    closeCalls: 0,
    bounces: 0,
    missionsCompletedRun: 0,
    bonusKelaEarned: 0,
  };
}

test('combo multiplier scales at thresholds 3, 6, and 12', () => {
  assert.equal(getComboMultiplier(0), 1);
  assert.equal(getComboMultiplier(2), 1);
  assert.equal(getComboMultiplier(3), 2);
  assert.equal(getComboMultiplier(5), 2);
  assert.equal(getComboMultiplier(6), 3);
  assert.equal(getComboMultiplier(11), 3);
  assert.equal(getComboMultiplier(12), 4);
  assert.equal(getComboMultiplier(25), 4);
});

test('banana, bunch, and golden scoring double during Fever mode', () => {
  assert.equal(calculateBananaPoints(1, false), 10);
  assert.equal(calculateBananaPoints(1, true), 20);
  assert.equal(calculateBananaPoints(6, false), 30);
  assert.equal(calculateBananaPoints(12, true), 80);
  assert.equal(calculateBunchPoints(false), 50);
  assert.equal(calculateBunchPoints(true), 100);
  assert.equal(calculateGoldenPoints(false), 100);
  assert.equal(calculateGoldenPoints(true), 200);
});

test('fever charge gain clamps within 0..100', () => {
  assert.ok(computeFeverChargeGain('golden') > computeFeverChargeGain('bunch'));
  assert.ok(computeFeverChargeGain('bunch') > computeFeverChargeGain('banana'));
  assert.equal(clampFeverCharge(-12), 0);
  assert.equal(clampFeverCharge(140), PHYSICS.FEVER_MAX_CHARGE);
  assert.equal(clampFeverCharge(45), 45);
});

test('biome index wraps cleanly every BIOME_STEP_METERS with start offset', () => {
  assert.equal(computeBiomeIndex(0, 0, 4), 0);
  assert.equal(computeBiomeIndex(239, 0, 4), 0);
  assert.equal(computeBiomeIndex(240, 0, 4), 1);
  assert.equal(computeBiomeIndex(480, 0, 4), 2);
  assert.equal(computeBiomeIndex(960, 0, 4), 0);
  assert.equal(computeBiomeIndex(240, 2, 4), 3);
});

test('speed level climbs monotonically from 1 to 5', () => {
  assert.equal(computeSpeedLevel(PHYSICS.BASE_SPEED), 1);
  assert.equal(computeSpeedLevel(PHYSICS.MAX_SPEED), 5);
  assert.ok(computeSpeedLevel(650) >= 2 && computeSpeedLevel(650) <= 4);
});

test('outfit unlock checks saved unlock list, high score, and kela threshold', () => {
  assert.equal(isOutfitUnlocked('classic', [], 0, 0), true);
  assert.equal(isOutfitUnlocked('ninja', [], 0, 0), true);
  assert.equal(isOutfitUnlocked('golden', [], 0, 0), false);
  assert.equal(isOutfitUnlocked('golden', ['golden'], 0, 0), true);
  assert.equal(isOutfitUnlocked('golden', [], 35, 0), true);
  assert.equal(isOutfitUnlocked('golden', [], 0, 250), true);
  assert.equal(isOutfitUnlocked('royal', [], 10, 100), false);
  assert.equal(isOutfitUnlocked('royal', [], 160, 0), true);
  assert.equal(isOutfitUnlocked('royal', [], 0, 950), true);
  assert.equal(canBuyOutfit('royal', [], 140, 0), true);
  assert.equal(canBuyOutfit('royal', ['royal'], 500, 0), false);
});

test('missions track progress, complete once, and rotate replacements', () => {
  const initialIds = pickInitialMissionIds();
  assert.equal(initialIds.length, 3);
  const missions = buildMissionsFromIds(initialIds);
  const stats = emptyStats();
  stats.bananasRun = 15;
  stats.distance = 80;

  const first = evaluateMissions(missions, stats, 15);
  assert.equal(first.newlyCompleted.length, 1);
  assert.equal(first.newlyCompleted[0].id, 'kela-15');
  assert.equal(first.missions.find((m) => m.id === 'dist-150')?.progress, 80);

  // Second pass should not re-trigger already completed mission
  const second = evaluateMissions(first.missions, stats, 15);
  assert.equal(second.newlyCompleted.length, 0);

  const nextIds = replaceCompletedMissions(first.missions, 3);
  assert.equal(nextIds.length, 3);
  assert.equal(nextIds.includes('kela-15'), false);
  assert.equal(new Set(nextIds).size, 3);
});

test('AABB overlap and top stomp math work accurately', () => {
  assert.equal(rectsOverlap({ x1: 0, y1: 0, x2: 20, y2: 20 }, { x1: 10, y1: 10, x2: 30, y2: 30 }), true);
  assert.equal(rectsOverlap({ x1: 0, y1: 0, x2: 10, y2: 10 }, { x1: 15, y1: 0, x2: 25, y2: 10 }), false);

  assert.equal(isTopStomp(320, 95, 90), true);
  assert.equal(isTopStomp(-100, 95, 90), false);
  assert.equal(isTopStomp(320, 140, 90), false);
});
