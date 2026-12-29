export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type BiomeId = 'morning' | 'temple' | 'sunset' | 'monsoon';

export type OutfitId = 'classic' | 'ninja' | 'golden' | 'cool' | 'royal' | 'storm';

export type PowerUpType = 'magnet' | 'shield' | 'dash';

export type ObstacleKind = 'log' | 'bush' | 'boulder' | 'vine' | 'bird' | 'mushroom';

export type CollectibleKind = 'banana' | 'bunch' | 'golden' | 'magnet' | 'shield' | 'dash';

export interface OutfitConfig {
  id: OutfitId;
  name: string;
  unlockBananas: number;
  unlockHighScore: number;
  costBananas: number;
  furMain: string;
  furDark: string;
  belly: string;
  headbandColor: string | null;
  hasCap: boolean;
  hasGlasses: boolean;
  hasCrown: boolean;
  hasLeafMask: boolean;
  capeColor: string | null;
  glowColor: string | null;
}

export const OUTFITS: OutfitConfig[] = [
  {
    id: 'classic',
    name: 'Classic',
    unlockBananas: 0,
    unlockHighScore: 0,
    costBananas: 0,
    furMain: '#7c4322',
    furDark: '#4f2812',
    belly: '#e7c39c',
    headbandColor: null,
    hasCap: false,
    hasGlasses: false,
    hasCrown: false,
    hasLeafMask: false,
    capeColor: null,
    glowColor: null,
  },
  {
    id: 'ninja',
    name: 'Red Band',
    unlockBananas: 0,
    unlockHighScore: 0,
    costBananas: 0,
    furMain: '#6e3a1f',
    furDark: '#421f0e',
    belly: '#e6c199',
    headbandColor: '#dc2626',
    hasCap: false,
    hasGlasses: false,
    hasCrown: false,
    hasLeafMask: false,
    capeColor: null,
    glowColor: null,
  },
  {
    id: 'golden',
    name: 'Sun Gold',
    unlockBananas: 35,
    unlockHighScore: 250,
    costBananas: 35,
    furMain: '#c98817',
    furDark: '#87560b',
    belly: '#fce9a4',
    headbandColor: '#f59e0b',
    hasCap: false,
    hasGlasses: false,
    hasCrown: false,
    hasLeafMask: false,
    capeColor: null,
    glowColor: 'rgba(250, 204, 21, 0.35)',
  },
  {
    id: 'cool',
    name: 'Shades',
    unlockBananas: 90,
    unlockHighScore: 600,
    costBananas: 80,
    furMain: '#5e3c2c',
    furDark: '#382016',
    belly: '#e1bfa1',
    headbandColor: null,
    hasCap: true,
    hasGlasses: true,
    hasCrown: false,
    hasLeafMask: false,
    capeColor: null,
    glowColor: null,
  },
  {
    id: 'royal',
    name: 'Raja Crown',
    unlockBananas: 160,
    unlockHighScore: 950,
    costBananas: 140,
    furMain: '#6b3b24',
    furDark: '#3d1f11',
    belly: '#f3d4aa',
    headbandColor: null,
    hasCap: false,
    hasGlasses: false,
    hasCrown: true,
    hasLeafMask: false,
    capeColor: '#7e22ce',
    glowColor: 'rgba(192, 132, 252, 0.28)',
  },
  {
    id: 'storm',
    name: 'Storm Leaf',
    unlockBananas: 260,
    unlockHighScore: 1400,
    costBananas: 220,
    furMain: '#2d4a43',
    furDark: '#172b26',
    belly: '#b8e0d2',
    headbandColor: '#14b8a6',
    hasCap: false,
    hasGlasses: false,
    hasCrown: false,
    hasLeafMask: true,
    capeColor: null,
    glowColor: 'rgba(45, 212, 191, 0.30)',
  },
];

export type MissionMetric =
  | 'bananasRun'
  | 'distanceRun'
  | 'scoreRun'
  | 'stompsRun'
  | 'smashesRun'
  | 'feverRun'
  | 'closeCallsRun'
  | 'bouncesRun'
  | 'totalBananas';

export interface MissionDef {
  id: string;
  label: string;
  metric: MissionMetric;
  target: number;
  rewardBananas: number;
}

export interface MissionState {
  id: string;
  label: string;
  metric: MissionMetric;
  target: number;
  progress: number;
  rewardBananas: number;
  completed: boolean;
}

export interface RunStats {
  bananasRun: number;
  distance: number;
  score: number;
  maxCombo: number;
  stomps: number;
  smashes: number;
  feversTriggered: number;
  closeCalls: number;
  bounces: number;
  missionsCompletedRun: number;
  bonusKelaEarned: number;
}

export interface BiomePalette {
  id: BiomeId;
  name: string;
  subtitle: string;
  distanceStart: number;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  sunGlow: string;
  isNight: boolean;
  hasRain: boolean;
  hasFireflies: boolean;
  hasPollen: boolean;
  mountainFar: string;
  mountainMid: string;
  foliageBack: string;
  foliageFront: string;
  groundTop: string;
  groundEdge: string;
  groundBody: string;
  accentPlant: string;
  cloudColor: string;
  trunkColor: string;
  stoneStyle: boolean;
}

export interface MonkeyState {
  x: number;
  y: number;
  vy: number;
  width: number;
  height: number;
  ducking: boolean;
  grounded: boolean;
  jumpsLeft: number;
  coyoteTimer: number;
  jumpBufferTimer: number;
  runCycle: number;
  squashX: number;
  squashY: number;
  blinkTimer: number;
  expression: 'normal' | 'happy' | 'shock' | 'dash';
  expressionTimer: number;
  invulnTimer: number;
  shieldActive: boolean;
  magnetTimer: number;
  dashTimer: number;
  feverCharge: number; // 0..100
  feverTimer: number;
  scarfPoints: Array<{ x: number; y: number }>;
}

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  animPhase: number;
  smashed: boolean;
  passed: boolean;
  vxOffset: number;
  // KO topple physics for stomped birds / smashed obstacles
  koTimer: number;
  koVx: number;
  koVy: number;
  koVRot: number;
  bounceAnim: number;
}

export interface Collectible {
  id: number;
  kind: CollectibleKind;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  phase: number;
  collected: boolean;
  magnetized: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  gravity: number;
  shape: 'circle' | 'leaf' | 'spark' | 'confetti' | 'ring' | 'feather';
  rotation: number;
  vRot: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  scale: number;
}

export interface AmbientDot {
  x: number;
  y: number;
  size: number;
  speed: number;
  phase: number;
  alpha: number;
}

export interface HudSnapshot {
  gameState: GameState;
  score: number;
  highScore: number;
  isNewBest: boolean;
  bananasRun: number;
  totalBananas: number;
  distance: number;
  combo: number;
  maxCombo: number;
  comboTimerRatio: number;
  speedLevel: number;
  biomeId: BiomeId;
  biomeName: string;
  biomeSubtitle: string;
  biomeNotice: { name: string; subtitle: string; key: number } | null;
  toastNotice: { text: string; accent: string; key: number } | null;
  shieldActive: boolean;
  magnetRatio: number;
  dashRatio: number;
  feverChargeRatio: number;
  feverActiveRatio: number;
  feverReady: boolean;
  selectedOutfit: OutfitId;
  unlockedOutfits: OutfitId[];
  soundEnabled: boolean;
  musicEnabled: boolean;
  startBiome: BiomeId | 'auto';
  missions: MissionState[];
  runStats: RunStats;
}

export interface SavedProgress {
  highScore: number;
  totalBananas: number;
  selectedOutfit: OutfitId;
  unlockedOutfits: OutfitId[];
  soundEnabled: boolean;
  musicEnabled: boolean;
  missionIds: string[];
  completedMissionCount: number;
}

export const STORAGE_KEY = 'bandar_dash_progress_v2';

export const PHYSICS = {
  GRAVITY: 2550,
  JUMP_VELOCITY: -860,
  DOUBLE_JUMP_VELOCITY: -775,
  BOUNCE_VELOCITY: -1120,
  STOMP_BOUNCE_VELOCITY: -740,
  JUMP_CUT_MULTIPLIER: 0.48,
  FAST_DROP_VELOCITY: 1180,
  COYOTE_TIME: 0.11,
  JUMP_BUFFER: 0.12,
  BASE_SPEED: 430,
  MAX_SPEED: 900,
  SPEED_ACCEL: 9.5,
  DASH_SPEED_BONUS: 340,
  FEVER_SPEED_BONUS: 210,
  GROUND_HEIGHT_RATIO: 0.78,
  COMBO_WINDOW: 2.35,
  BIOME_STEP_METERS: 240,
  MAGNET_DURATION: 7.5,
  DASH_DURATION: 3.4,
  FEVER_DURATION: 6.2,
  FEVER_MAX_CHARGE: 100,
} as const;
