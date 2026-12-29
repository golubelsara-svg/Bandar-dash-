import { soundEngine } from './audio';
import { BIOMES, blendBiomes, getBiomeIndex } from './biomes';
import { renderScene } from './renderer';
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
import {
  OUTFITS,
  PHYSICS,
  STORAGE_KEY,
  type AmbientDot,
  type BiomeId,
  type Collectible,
  type FloatingText,
  type GameState,
  type HudSnapshot,
  type MissionState,
  type MonkeyState,
  type Obstacle,
  type OutfitId,
  type Particle,
  type RunStats,
  type SavedProgress,
} from './types';

function emptyRunStats(): RunStats {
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

function loadProgress(): SavedProgress {
  const defaultMissions = pickInitialMissionIds();
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem('bandar_dash_progress_v1');
    if (!raw) {
      return {
        highScore: 0,
        totalBananas: 0,
        selectedOutfit: 'ninja',
        unlockedOutfits: ['classic', 'ninja'],
        soundEnabled: true,
        musicEnabled: true,
        missionIds: defaultMissions,
        completedMissionCount: 0,
      };
    }
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const validOutfit = OUTFITS.some((o) => o.id === parsed.selectedOutfit)
      ? (parsed.selectedOutfit as OutfitId)
      : 'ninja';
    const validUnlocked: OutfitId[] = Array.isArray(parsed.unlockedOutfits)
      ? parsed.unlockedOutfits.filter((id): id is OutfitId => OUTFITS.some((o) => o.id === id))
      : ['classic', 'ninja'];
    if (!validUnlocked.includes('classic')) validUnlocked.push('classic');
    if (!validUnlocked.includes('ninja')) validUnlocked.push('ninja');
    const missionIds =
      Array.isArray(parsed.missionIds) && parsed.missionIds.length > 0
        ? parsed.missionIds.filter((id): id is string => typeof id === 'string')
        : defaultMissions;

    return {
      highScore:
        typeof parsed.highScore === 'number' ? Math.max(0, Math.floor(parsed.highScore)) : 0,
      totalBananas:
        typeof parsed.totalBananas === 'number' ? Math.max(0, Math.floor(parsed.totalBananas)) : 0,
      selectedOutfit: validOutfit,
      unlockedOutfits: validUnlocked,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : true,
      missionIds,
      completedMissionCount:
        typeof parsed.completedMissionCount === 'number'
          ? Math.max(0, Math.floor(parsed.completedMissionCount))
          : 0,
    };
  } catch {
    return {
      highScore: 0,
      totalBananas: 0,
      selectedOutfit: 'ninja',
      unlockedOutfits: ['classic', 'ninja'],
      soundEnabled: true,
      musicEnabled: true,
      missionIds: defaultMissions,
      completedMissionCount: 0,
    };
  }
}

function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

function mapBodyState(gameState: GameState): string {
  switch (gameState) {
    case 'TITLE_MENU':
      return 'title';
    case 'PLAYING':
      return 'playing';
    case 'PAUSED':
      return 'paused';
    case 'GAME_OVER':
      return 'gameover';
  }
}

export class BandarGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private onHudUpdate: (snapshot: HudSnapshot) => void;

  private rafId: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private lastTs = 0;
  private hudEmitTimer = 0;

  private width = 1280;
  private height = 720;
  private groundY = 560;
  private dpr = 1;

  private gameState: GameState = 'TITLE_MENU';
  private time = 0;
  private scrollX = 0;
  private distance = 0;
  private score = 0;
  private highScore = 0;
  private isNewBest = false;
  private celebratedBest = false;
  private bananasRun = 0;
  private totalBananas = 0;
  private selectedOutfit: OutfitId = 'ninja';
  private unlockedOutfits: OutfitId[] = ['classic', 'ninja'];
  private soundEnabled = true;
  private musicEnabled = true;
  private startBiome: BiomeId | 'auto' = 'auto';

  private speed: number = PHYSICS.BASE_SPEED;
  private lastSpeedLevel = 1;
  private combo = 0;
  private maxCombo = 0;
  private comboTimer = 0;

  private missions: MissionState[] = [];
  private completedMissionCount = 0;
  private runStats: RunStats = emptyRunStats();

  private activeBiomeIdx = 0;
  private prevBiomeIdx = 0;
  private biomeBlend = 1;
  private biomeNotice: { name: string; subtitle: string; key: number } | null = null;
  private biomeNoticeTimer = 0;
  private toastNotice: { text: string; accent: string; key: number } | null = null;
  private toastNoticeTimer = 0;
  private noticeCounter = 0;

  private shakeTimer = 0;
  private shakeIntensity = 0;
  private hitStopTimer = 0;
  private lightningFlash = 0;
  private lightningCooldown = 5.5;

  private nextId = 1;
  private obstacleTimer = 1.9;
  private collectibleTimer = 0.7;
  private powerUpTimer = 9.0;
  private dustTimer = 0;

  private duckHeld = false;
  private prevMonkeyBottom = 0;

  private monkey: MonkeyState;
  private obstacles: Obstacle[] = [];
  private collectibles: Collectible[] = [];
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private ambientDots: AmbientDot[] = [];
  private rainDrops: Array<{ x: number; y: number; len: number; speed: number }> = [];

  constructor(canvas: HTMLCanvasElement, onHudUpdate: (snapshot: HudSnapshot) => void) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.onHudUpdate = onHudUpdate;

    const saved = loadProgress();
    this.highScore = saved.highScore;
    this.totalBananas = saved.totalBananas;
    this.selectedOutfit = saved.selectedOutfit;
    this.unlockedOutfits = saved.unlockedOutfits;
    this.soundEnabled = saved.soundEnabled;
    this.musicEnabled = saved.musicEnabled;
    this.completedMissionCount = saved.completedMissionCount;
    this.missions = buildMissionsFromIds(saved.missionIds);

    soundEngine.setEnabled(this.soundEnabled);
    soundEngine.setMusicEnabled(this.musicEnabled);

    this.monkey = this.createMonkey();
    this.prevMonkeyBottom = this.monkey.y + this.monkey.height;
    this.handleResize();
    this.seedAmbient();

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(canvas);
    }

    document.body.dataset.state = mapBodyState(this.gameState);
    this.emitHud();
  }

  private createMonkey(): MonkeyState {
    const startX = Math.max(92, Math.min(220, this.width * 0.19));
    return {
      x: startX,
      y: this.groundY - 72,
      vy: 0,
      width: 48,
      height: 72,
      ducking: false,
      grounded: true,
      jumpsLeft: 2,
      coyoteTimer: PHYSICS.COYOTE_TIME,
      jumpBufferTimer: 0,
      runCycle: 0,
      squashX: 1,
      squashY: 1,
      blinkTimer: 2.2,
      expression: 'normal',
      expressionTimer: 0,
      invulnTimer: 0,
      shieldActive: false,
      magnetTimer: 0,
      dashTimer: 0,
      feverCharge: 0,
      feverTimer: 0,
      scarfPoints: Array.from({ length: 5 }, (_, i) => ({
        x: startX - i * 9,
        y: this.groundY - 64,
      })),
    };
  }

  private seedAmbient(): void {
    this.ambientDots = Array.from({ length: 28 }, () => ({
      x: Math.random() * this.width,
      y: 40 + Math.random() * (this.groundY - 60),
      size: 1.8 + Math.random() * 2.4,
      speed: 0.18 + Math.random() * 0.42,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.55,
    }));

    this.rainDrops = Array.from({ length: 90 }, () => ({
      x: Math.random() * (this.width + 160),
      y: Math.random() * this.height,
      len: 16 + Math.random() * 20,
      speed: 620 + Math.random() * 340,
    }));
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTs = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTs) / 1000;
      this.lastTs = now;
      const dt = Math.min(0.05, Math.max(0.001, rawDt));
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    soundEngine.stopMusic();
  }

  public handleResize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.floor(rect.width || window.innerWidth));
    const h = Math.max(320, Math.floor(rect.height || window.innerHeight));
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.width = w;
    this.height = h;
    this.canvas.width = Math.floor(w * this.dpr);
    this.canvas.height = Math.floor(h * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    const prevGround = this.groundY;
    this.groundY = Math.round(h * PHYSICS.GROUND_HEIGHT_RATIO);
    const deltaY = this.groundY - prevGround;

    if (this.monkey) {
      this.monkey.x = Math.max(72, Math.min(220, w * 0.19));
      if (this.monkey.grounded) {
        this.monkey.y = this.groundY - this.monkey.height;
      } else {
        this.monkey.y += deltaY;
      }
      this.prevMonkeyBottom = this.monkey.y + this.monkey.height;
    }

    for (const obs of this.obstacles) {
      if (obs.kind !== 'vine' && obs.kind !== 'bird') {
        obs.y = this.groundY - obs.height;
      } else {
        obs.y += deltaY;
      }
    }
    for (const col of this.collectibles) {
      col.y += deltaY;
      col.baseY += deltaY;
    }
  }

  public startGame(): void {
    soundEngine.unlock();
    this.gameState = 'PLAYING';
    document.body.dataset.state = 'playing';

    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    // Rotate any completed missions from previous run
    if (this.missions.some((m) => m.completed)) {
      const nextIds = replaceCompletedMissions(this.missions, this.completedMissionCount + 3);
      this.missions = buildMissionsFromIds(nextIds);
      this.persist();
    } else {
      this.missions = this.missions.map((m) => ({ ...m, progress: 0, completed: false }));
    }

    this.distance = 0;
    this.score = 0;
    this.isNewBest = false;
    this.celebratedBest = false;
    this.bananasRun = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.speed = PHYSICS.BASE_SPEED;
    this.lastSpeedLevel = 1;
    this.runStats = emptyRunStats();
    this.obstacles = [];
    this.collectibles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.toastNotice = null;
    this.toastNoticeTimer = 0;
    this.shakeTimer = 0;
    this.hitStopTimer = 0;
    this.lightningFlash = 0;
    this.duckHeld = false;
    // Generous opening so the player survives comfortably for the first few seconds
    this.obstacleTimer = 2.0;
    this.collectibleTimer = 0.65;
    this.powerUpTimer = 8.5;

    if (this.startBiome === 'auto') {
      this.activeBiomeIdx = 0;
      this.prevBiomeIdx = 0;
    } else {
      const idx = getBiomeIndex(this.startBiome);
      this.activeBiomeIdx = idx;
      this.prevBiomeIdx = idx;
    }
    this.biomeBlend = 1;
    this.triggerBiomeNotice(BIOMES[this.activeBiomeIdx]);

    this.monkey = this.createMonkey();
    this.prevMonkeyBottom = this.monkey.y + this.monkey.height;
    this.spawnBananaArc(this.width + 80, this.groundY - 96, 4);

    if (this.soundEnabled && this.musicEnabled) {
      soundEngine.startMusic(220);
    }
    this.emitHud();
  }

  public togglePause(): void {
    if (this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
      document.body.dataset.state = 'paused';
      this.duckHeld = false;
      soundEngine.stopMusic();
      this.emitHud();
    } else if (this.gameState === 'PAUSED') {
      soundEngine.unlock();
      this.gameState = 'PLAYING';
      document.body.dataset.state = 'playing';
      this.lastTs = performance.now();
      if (this.soundEnabled && this.musicEnabled) {
        soundEngine.startMusic(this.computeTempoMs());
      }
      this.emitHud();
    }
  }

  public returnToTitle(): void {
    this.gameState = 'TITLE_MENU';
    document.body.dataset.state = 'title';
    soundEngine.stopMusic();
    this.obstacles = [];
    this.collectibles = [];
    this.floatingTexts = [];
    this.toastNotice = null;
    this.duckHeld = false;
    this.monkey = this.createMonkey();
    this.emitHud();
  }

  public buyOrSelectOutfit(id: OutfitId): void {
    const outfit = OUTFITS.find((o) => o.id === id);
    if (!outfit) return;
    const unlocked = isOutfitUnlocked(id, this.unlockedOutfits, this.totalBananas, this.highScore);
    if (unlocked) {
      if (!this.unlockedOutfits.includes(id)) {
        this.unlockedOutfits = [...this.unlockedOutfits, id];
      }
      this.selectedOutfit = id;
      this.persist();
      this.emitHud();
      return;
    }
    if (canBuyOutfit(id, this.unlockedOutfits, this.totalBananas, this.highScore)) {
      this.totalBananas -= outfit.costBananas;
      this.unlockedOutfits = [...this.unlockedOutfits, id];
      this.selectedOutfit = id;
      soundEngine.playMissionComplete();
      this.persist();
      this.emitHud();
    }
  }

  public setStartBiome(id: BiomeId | 'auto'): void {
    this.startBiome = id;
    if (this.gameState === 'TITLE_MENU') {
      const idx = id === 'auto' ? 0 : getBiomeIndex(id);
      if (idx !== this.activeBiomeIdx) {
        this.prevBiomeIdx = this.activeBiomeIdx;
        this.activeBiomeIdx = idx;
        this.biomeBlend = 0;
      }
    }
    this.emitHud();
  }

  public toggleSound(): void {
    this.soundEnabled = !this.soundEnabled;
    soundEngine.setEnabled(this.soundEnabled);
    if (this.soundEnabled) {
      soundEngine.unlock();
      if (this.gameState === 'PLAYING' && this.musicEnabled) {
        soundEngine.startMusic(this.computeTempoMs());
      }
    }
    this.persist();
    this.emitHud();
  }

  public toggleMusic(): void {
    this.musicEnabled = !this.musicEnabled;
    soundEngine.setMusicEnabled(this.musicEnabled);
    if (this.musicEnabled && this.soundEnabled && this.gameState === 'PLAYING') {
      soundEngine.unlock();
      soundEngine.startMusic(this.computeTempoMs());
    }
    this.persist();
    this.emitHud();
  }

  public pressJump(): void {
    soundEngine.unlock();
    if (this.gameState !== 'PLAYING') return;
    this.monkey.jumpBufferTimer = PHYSICS.JUMP_BUFFER;
  }

  public releaseJump(): void {
    if (this.gameState !== 'PLAYING') return;
    if (this.monkey.vy < -180) {
      this.monkey.vy *= PHYSICS.JUMP_CUT_MULTIPLIER;
    }
  }

  public activateFever(): void {
    if (this.gameState !== 'PLAYING') return;
    const m = this.monkey;
    if (m.feverTimer > 0 || m.feverCharge < PHYSICS.FEVER_MAX_CHARGE) return;

    m.feverCharge = 0;
    m.feverTimer = PHYSICS.FEVER_DURATION;
    m.expression = 'dash';
    m.expressionTimer = PHYSICS.FEVER_DURATION;
    this.runStats.feversTriggered += 1;
    soundEngine.playFeverStart();
    this.triggerShake(0.24, 9);
    this.spawnRing(m.x + m.width * 0.5, m.y + m.height * 0.5, '#facc15');
    this.spawnConfettiBurst(m.x + m.width * 0.5, m.y + 12, 24);
    this.spawnFloatingText(m.x + 28, m.y - 24, 'JUNGLE FEVER! 2x', '#fde047', 1.3);
    this.triggerToast('Jungle Fever! 2x Points', '#facc15');
    this.checkMissions();
    this.emitHud();
  }

  public setDuck(active: boolean): void {
    if (this.gameState !== 'PLAYING') {
      this.duckHeld = false;
      return;
    }
    this.duckHeld = active;
    if (active && !this.monkey.grounded && this.monkey.vy < PHYSICS.FAST_DROP_VELOCITY) {
      this.monkey.vy = PHYSICS.FAST_DROP_VELOCITY;
      this.monkey.squashX = 0.84;
      this.monkey.squashY = 1.22;
    }
  }

  private computeTempoMs(): number {
    const base = 220 - ((this.speed - PHYSICS.BASE_SPEED) / (PHYSICS.MAX_SPEED - PHYSICS.BASE_SPEED)) * 55;
    return this.monkey.feverTimer > 0 ? base - 20 : base;
  }

  private persist(): void {
    saveProgress({
      highScore: this.highScore,
      totalBananas: this.totalBananas,
      selectedOutfit: this.selectedOutfit,
      unlockedOutfits: this.unlockedOutfits,
      soundEnabled: this.soundEnabled,
      musicEnabled: this.musicEnabled,
      missionIds: this.missions.map((m) => m.id),
      completedMissionCount: this.completedMissionCount,
    });
  }

  private triggerBiomeNotice(biome: { name: string; subtitle: string }): void {
    this.noticeCounter += 1;
    this.biomeNotice = { name: biome.name, subtitle: biome.subtitle, key: this.noticeCounter };
    this.biomeNoticeTimer = 2.6;
  }

  private triggerToast(text: string, accent: string): void {
    this.noticeCounter += 1;
    this.toastNotice = { text, accent, key: this.noticeCounter };
    this.toastNoticeTimer = 2.4;
  }

  private checkMissions(): void {
    this.runStats.bananasRun = this.bananasRun;
    this.runStats.distance = this.distance;
    this.runStats.score = this.score;
    this.runStats.maxCombo = this.maxCombo;

    const evaluated = evaluateMissions(
      this.missions,
      this.runStats,
      this.totalBananas + this.bananasRun
    );
    this.missions = evaluated.missions;
    if (evaluated.newlyCompleted.length > 0) {
      for (const done of evaluated.newlyCompleted) {
        this.runStats.missionsCompletedRun += 1;
        this.runStats.bonusKelaEarned += done.rewardBananas;
        this.totalBananas += done.rewardBananas;
        this.completedMissionCount += 1;
        soundEngine.playMissionComplete();
        this.triggerToast(`Mission Clear! +${done.rewardBananas} Kela`, '#34d399');
        this.spawnConfettiBurst(this.width * 0.5, 110, 18);
      }
      this.persist();
    }
  }

  private addFeverCharge(amount: number): void {
    if (this.monkey.feverTimer > 0) return;
    const prev = this.monkey.feverCharge;
    this.monkey.feverCharge = clampFeverCharge(prev + amount);
    if (prev < PHYSICS.FEVER_MAX_CHARGE && this.monkey.feverCharge >= PHYSICS.FEVER_MAX_CHARGE) {
      this.triggerToast('Fever Ready! Press Shift or Tap', '#facc15');
      this.spawnRing(this.monkey.x + this.monkey.width * 0.5, this.monkey.y + 32, '#facc15');
    }
  }

  private update(dt: number): void {
    this.time += dt;

    if (this.gameState === 'PAUSED') {
      return;
    }

    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= dt;
      this.updateShake(dt);
      return;
    }

    this.updateShake(dt);

    if (this.biomeBlend < 1) {
      this.biomeBlend = Math.min(1, this.biomeBlend + dt * 0.42);
    }
    if (this.biomeNoticeTimer > 0) {
      this.biomeNoticeTimer -= dt;
      if (this.biomeNoticeTimer <= 0) {
        this.biomeNotice = null;
      }
    }
    if (this.toastNoticeTimer > 0) {
      this.toastNoticeTimer -= dt;
      if (this.toastNoticeTimer <= 0) {
        this.toastNotice = null;
      }
    }

    const currentBiome = BIOMES[this.activeBiomeIdx];
    if (currentBiome.hasRain || BIOMES[this.prevBiomeIdx].hasRain) {
      for (const drop of this.rainDrops) {
        drop.x -= drop.speed * 0.26 * dt;
        drop.y += drop.speed * dt;
        if (drop.y > this.height + 24 || drop.x < -30) {
          drop.x = Math.random() * (this.width + 180);
          drop.y = -20 - Math.random() * 80;
        }
      }
      if (currentBiome.hasRain) {
        this.lightningCooldown -= dt;
        if (this.lightningCooldown <= 0) {
          this.lightningFlash = 1;
          this.lightningCooldown = 5 + Math.random() * 7;
        }
      }
    }
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.5);
    }

    if (this.gameState === 'TITLE_MENU') {
      const idleSpeed = 240;
      this.scrollX += idleSpeed * dt;
      this.monkey.runCycle += dt * 11;
      this.monkey.grounded = true;
      this.monkey.y = this.groundY - this.monkey.height;
      this.monkey.blinkTimer -= dt;
      if (this.monkey.blinkTimer <= 0) {
        this.monkey.blinkTimer = 2.6 + Math.random() * 2.5;
      }
      this.updateScarf(dt, idleSpeed);
      this.updateParticles(dt);
      return;
    }

    if (this.gameState === 'GAME_OVER') {
      this.updateParticles(dt);
      this.updateFloatingTexts(dt);
      return;
    }

    // --- ACTIVE PLAYING ---
    const targetSpeed = Math.min(PHYSICS.MAX_SPEED, PHYSICS.BASE_SPEED + this.distance * 0.36);
    this.speed = Math.min(
      PHYSICS.MAX_SPEED,
      this.speed + (targetSpeed - this.speed) * Math.min(1, dt * 4)
    );

    const speedLevel = computeSpeedLevel(this.speed);
    if (speedLevel > this.lastSpeedLevel) {
      this.lastSpeedLevel = speedLevel;
      this.triggerToast(`Speed Level ${speedLevel}!`, '#38bdf8');
    }

    const activeSpeed =
      this.speed +
      (this.monkey.dashTimer > 0 ? PHYSICS.DASH_SPEED_BONUS : 0) +
      (this.monkey.feverTimer > 0 ? PHYSICS.FEVER_SPEED_BONUS : 0);

    soundEngine.setMusicTempo(this.computeTempoMs());

    this.scrollX += activeSpeed * dt;
    const prevMeter = Math.floor(this.distance);
    this.distance += (activeSpeed * dt) / 28;
    const newMeter = Math.floor(this.distance);
    if (newMeter > prevMeter) {
      const gain = newMeter - prevMeter;
      this.score += this.monkey.feverTimer > 0 ? gain * 2 : gain;
    }

    // Dynamic biome transitions
    const offsetIdx = this.startBiome === 'auto' ? 0 : getBiomeIndex(this.startBiome);
    const computedBiomeIdx = computeBiomeIndex(this.distance, offsetIdx, BIOMES.length);
    if (computedBiomeIdx !== this.activeBiomeIdx) {
      this.prevBiomeIdx = this.activeBiomeIdx;
      this.activeBiomeIdx = computedBiomeIdx;
      this.biomeBlend = 0;
      const nb = BIOMES[this.activeBiomeIdx];
      this.triggerBiomeNotice(nb);
      soundEngine.playBiomeChange();
      this.spawnConfettiBurst(this.width * 0.5, 92, 16);
    }

    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewBest = true;
      if (!this.celebratedBest && this.highScore >= 30) {
        this.celebratedBest = true;
        soundEngine.playNewBest();
        this.spawnFloatingText(
          this.monkey.x + 20,
          this.monkey.y - 26,
          'NEW BEST!',
          '#fde047',
          1.25
        );
        this.spawnConfettiBurst(this.monkey.x + 24, this.monkey.y, 20);
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    this.updateMonkey(dt, activeSpeed);
    this.updateSpawners(dt, activeSpeed);
    this.updateObstacles(dt, activeSpeed);
    this.updateCollectibles(dt, activeSpeed);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);

    // Emit HUD at ~20Hz
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.05) {
      this.hudEmitTimer = 0;
      this.checkMissions();
      this.emitHud();
    }
  }

  private updateMonkey(dt: number, activeSpeed: number): void {
    const m = this.monkey;
    this.prevMonkeyBottom = m.y + m.height;

    if (m.invulnTimer > 0) m.invulnTimer = Math.max(0, m.invulnTimer - dt);
    if (m.magnetTimer > 0) m.magnetTimer = Math.max(0, m.magnetTimer - dt);
    if (m.feverTimer > 0) {
      m.feverTimer = Math.max(0, m.feverTimer - dt);
      if (Math.random() < 0.72) {
        this.particles.push({
          x: m.x + Math.random() * 14,
          y: m.y + Math.random() * m.height,
          vx: -activeSpeed * 0.42,
          vy: (Math.random() - 0.5) * 80,
          size: 4 + Math.random() * 5,
          color: Math.random() > 0.35 ? '#fde047' : '#f59e0b',
          alpha: 0.9,
          life: 0.28,
          maxLife: 0.28,
          gravity: -40,
          shape: 'spark',
          rotation: Math.random() * Math.PI,
          vRot: 6,
        });
      }
    }
    if (m.dashTimer > 0) {
      m.dashTimer = Math.max(0, m.dashTimer - dt);
      if (Math.random() < 0.6) {
        this.particles.push({
          x: m.x,
          y: m.y + Math.random() * m.height,
          vx: -activeSpeed * 0.45,
          vy: (Math.random() - 0.5) * 60,
          size: 4 + Math.random() * 5,
          color: Math.random() > 0.4 ? '#fbbf24' : '#fef08a',
          alpha: 0.85,
          life: 0.25,
          maxLife: 0.25,
          gravity: 0,
          shape: 'circle',
          rotation: 0,
          vRot: 0,
        });
      }
    }

    if (m.expressionTimer > 0) {
      m.expressionTimer -= dt;
      if (m.expressionTimer <= 0) {
        m.expression = m.dashTimer > 0 || m.feverTimer > 0 ? 'dash' : 'normal';
      }
    }

    m.blinkTimer -= dt;
    if (m.blinkTimer <= 0) {
      m.blinkTimer = 2.4 + Math.random() * 2.8;
    }

    const desiredDuck = this.duckHeld && m.grounded;
    if (desiredDuck !== m.ducking) {
      const bottom = m.y + m.height;
      m.ducking = desiredDuck;
      m.height = desiredDuck ? 42 : 72;
      m.y = bottom - m.height;
      if (desiredDuck) {
        m.squashX = 1.18;
        m.squashY = 0.84;
      }
    }

    if (m.grounded) {
      m.coyoteTimer = PHYSICS.COYOTE_TIME;
    } else {
      m.coyoteTimer = Math.max(0, m.coyoteTimer - dt);
    }

    if (m.jumpBufferTimer > 0) {
      m.jumpBufferTimer = Math.max(0, m.jumpBufferTimer - dt);
      if (m.coyoteTimer > 0) {
        if (m.ducking) {
          m.ducking = false;
          m.height = 72;
        }
        m.vy = PHYSICS.JUMP_VELOCITY;
        m.grounded = false;
        m.jumpsLeft = 1;
        m.coyoteTimer = 0;
        m.jumpBufferTimer = 0;
        m.squashX = 0.82;
        m.squashY = 1.22;
        soundEngine.playJump(false);
        this.spawnDustBurst(m.x + m.width * 0.5, this.groundY, 6);
      } else if (m.jumpsLeft > 0) {
        m.vy = PHYSICS.DOUBLE_JUMP_VELOCITY;
        m.jumpsLeft -= 1;
        m.jumpBufferTimer = 0;
        m.squashX = 0.85;
        m.squashY = 1.2;
        soundEngine.playJump(true);
        this.spawnRing(m.x + m.width * 0.5, m.y + m.height, '#fef08a');
        this.spawnDustBurst(m.x + m.width * 0.5, m.y + m.height, 5);
      }
    }

    const wasGrounded = m.grounded;
    m.vy += PHYSICS.GRAVITY * dt;
    m.y += m.vy * dt;

    const maxTop = this.groundY - m.height;
    if (m.y >= maxTop) {
      m.y = maxTop;
      if (!wasGrounded && m.vy > 180) {
        m.squashX = 1.22;
        m.squashY = 0.78;
        soundEngine.playLand();
        this.spawnDustBurst(m.x + m.width * 0.5, this.groundY, 7);
      }
      m.vy = 0;
      m.grounded = true;
      m.jumpsLeft = 2;
    } else {
      m.grounded = false;
    }

    m.squashX += (1 - m.squashX) * Math.min(1, dt * 14);
    m.squashY += (1 - m.squashY) * Math.min(1, dt * 14);

    m.runCycle += dt * (11 + (activeSpeed - PHYSICS.BASE_SPEED) * 0.015);

    if (m.grounded) {
      this.dustTimer -= dt;
      if (this.dustTimer <= 0) {
        this.dustTimer = m.ducking ? 0.06 : 0.14;
        this.particles.push({
          x: m.x + 8,
          y: this.groundY - 2,
          vx: -activeSpeed * 0.25 - Math.random() * 40,
          vy: -20 - Math.random() * 40,
          size: 4 + Math.random() * 4,
          color: BIOMES[this.activeBiomeIdx].accentPlant,
          alpha: 0.45,
          life: 0.32,
          maxLife: 0.32,
          gravity: 120,
          shape: 'circle',
          rotation: 0,
          vRot: 0,
        });
      }
    }

    this.updateScarf(dt, activeSpeed);
  }

  private updateScarf(dt: number, activeSpeed: number): void {
    const m = this.monkey;
    const anchorX = m.x + m.width * 0.5 - 12;
    const anchorY = m.y + (m.ducking ? 12 : 16);
    if (m.scarfPoints.length === 0) return;
    m.scarfPoints[0].x = anchorX;
    m.scarfPoints[0].y = anchorY;

    for (let i = 1; i < m.scarfPoints.length; i++) {
      const prev = m.scarfPoints[i - 1];
      const pt = m.scarfPoints[i];
      const targetX = prev.x - 10;
      const targetY =
        prev.y + Math.sin(this.time * 16 + i * 1.1) * (3.5 + activeSpeed * 0.004);
      pt.x += (targetX - pt.x) * Math.min(1, dt * 24);
      pt.y += (targetY - pt.y) * Math.min(1, dt * 20);
    }
  }

  private updateSpawners(dt: number, activeSpeed: number): void {
    this.obstacleTimer -= dt;
    if (this.obstacleTimer <= 0) {
      this.spawnObstacle();
      const difficulty = Math.min(1, this.distance / 1100);
      const minGap = 1.05 - difficulty * 0.36;
      const maxGap = 1.88 - difficulty * 0.58;
      this.obstacleTimer = minGap + Math.random() * (maxGap - minGap);
      this.obstacleTimer *= Math.max(0.76, (PHYSICS.BASE_SPEED / activeSpeed) * 1.05);
    }

    this.collectibleTimer -= dt;
    if (this.collectibleTimer <= 0) {
      const r = Math.random();
      if (r < 0.08) {
        // Rare Golden Star Banana!
        this.spawnSingleCollectible('golden', this.width + 60, this.groundY - 165 - Math.random() * 50);
      } else if (r < 0.22) {
        this.spawnSingleCollectible('bunch', this.width + 60, this.groundY - 125 - Math.random() * 55);
      } else if (r < 0.6) {
        this.spawnBananaArc(
          this.width + 60,
          this.groundY - 105 - Math.random() * 35,
          3 + Math.floor(Math.random() * 3)
        );
      } else {
        this.spawnBananaLine(
          this.width + 60,
          this.groundY - 46,
          3 + Math.floor(Math.random() * 3)
        );
      }
      this.collectibleTimer = 1.32 + Math.random() * 1.05;
    }

    this.powerUpTimer -= dt;
    if (this.powerUpTimer <= 0) {
      const pool: Array<'magnet' | 'shield' | 'dash'> = ['magnet', 'shield', 'dash'];
      const pick = pool[Math.floor(Math.random() * pool.length)];
      this.spawnSingleCollectible(pick, this.width + 70, this.groundY - 140 - Math.random() * 50);
      this.powerUpTimer = 10.5 + Math.random() * 7.5;
    }
  }

  private spawnObstacle(): void {
    const r = Math.random();
    const d = this.distance;
    const x = this.width + 70;

    if (d > 25 && r < 0.13) {
      // Bouncy Jungle Mushroom with reward arc high overhead!
      const w = 62;
      const h = 42;
      this.obstacles.push({
        id: this.nextId++,
        kind: 'mushroom',
        x,
        y: this.groundY - h,
        width: w,
        height: h,
        rotation: 0,
        animPhase: Math.random() * 6,
        smashed: false,
        passed: false,
        vxOffset: 0,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        koVRot: 0,
        bounceAnim: 0,
      });
      this.spawnBananaArc(x + 120, this.groundY - 235, 5);
      return;
    }

    if (d < 45 || r < 0.34) {
      const w = 52 + Math.random() * 24;
      const h = 42 + Math.random() * 10;
      this.obstacles.push({
        id: this.nextId++,
        kind: 'log',
        x,
        y: this.groundY - h,
        width: w,
        height: h,
        rotation: 0,
        animPhase: Math.random() * 6,
        smashed: false,
        passed: false,
        vxOffset: 0,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        koVRot: 0,
        bounceAnim: 0,
      });
    } else if (r < 0.54) {
      const w = 54 + Math.random() * 16;
      const h = 48 + Math.random() * 10;
      this.obstacles.push({
        id: this.nextId++,
        kind: 'bush',
        x,
        y: this.groundY - h,
        width: w,
        height: h,
        rotation: 0,
        animPhase: Math.random() * 6,
        smashed: false,
        passed: false,
        vxOffset: 0,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        koVRot: 0,
        bounceAnim: 0,
      });
    } else if (r < 0.72) {
      const size = 48 + Math.random() * 12;
      this.obstacles.push({
        id: this.nextId++,
        kind: 'boulder',
        x,
        y: this.groundY - size,
        width: size,
        height: size,
        rotation: 0,
        animPhase: 0,
        smashed: false,
        passed: false,
        vxOffset: 90 + Math.random() * 55,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        koVRot: 0,
        bounceAnim: 0,
      });
    } else if (r < 0.85) {
      const w = 78 + Math.random() * 34;
      const h = 34;
      const clearance = 50;
      this.obstacles.push({
        id: this.nextId++,
        kind: 'vine',
        x,
        y: this.groundY - clearance - h,
        width: w,
        height: h,
        rotation: 0,
        animPhase: Math.random() * 6,
        smashed: false,
        passed: false,
        vxOffset: 0,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        koVRot: 0,
        bounceAnim: 0,
      });
    } else {
      const heightChoice = Math.random() > 0.45 ? 74 : 114;
      this.obstacles.push({
        id: this.nextId++,
        kind: 'bird',
        x,
        y: this.groundY - heightChoice,
        width: 52,
        height: 28,
        rotation: 0,
        animPhase: Math.random() * 6,
        smashed: false,
        passed: false,
        vxOffset: 75 + Math.random() * 45,
        koTimer: 0,
        koVx: 0,
        koVy: 0,
        koVRot: 0,
        bounceAnim: 0,
      });
    }
  }

  private spawnBananaArc(startX: number, peakY: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const y = peakY + Math.pow((t - 0.5) * 2, 2) * 58;
      this.spawnSingleCollectible('banana', startX + i * 52, y);
    }
  }

  private spawnBananaLine(startX: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      this.spawnSingleCollectible('banana', startX + i * 48, y);
    }
  }

  private spawnSingleCollectible(kind: Collectible['kind'], x: number, y: number): void {
    this.collectibles.push({
      id: this.nextId++,
      kind,
      x,
      y,
      baseY: y,
      radius: kind === 'banana' ? 18 : kind === 'golden' ? 24 : 22,
      phase: Math.random() * Math.PI * 2,
      collected: false,
      magnetized: false,
    });
  }

  private updateObstacles(dt: number, activeSpeed: number): void {
    const m = this.monkey;
    const mRect = {
      x1: m.x + 10,
      y1: m.y + 8,
      x2: m.x + m.width - 8,
      y2: m.y + m.height - 4,
    };

    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];

      if (obs.bounceAnim > 0) {
        obs.bounceAnim = Math.max(0, obs.bounceAnim - dt * 3.4);
      }

      if (obs.smashed) {
        obs.koTimer -= dt;
        obs.x += obs.koVx * dt;
        obs.y += obs.koVy * dt;
        obs.koVy += 1100 * dt;
        obs.rotation += obs.koVRot * dt;
        if (obs.koTimer <= 0) {
          this.obstacles.splice(i, 1);
        }
        continue;
      }

      obs.x -= (activeSpeed + obs.vxOffset) * dt;
      if (obs.kind === 'boulder') {
        obs.rotation -= dt * 7.5;
      }

      const padX = obs.kind === 'boulder' ? 8 : 6;
      const padY = obs.kind === 'vine' ? 4 : obs.kind === 'mushroom' ? 4 : 6;
      const oRect = {
        x1: obs.x + padX,
        y1: obs.y + padY,
        x2: obs.x + obs.width - padX,
        y2: obs.y + obs.height - padY,
      };

      if (obs.kind === 'mushroom') {
        if (!obs.passed && rectsOverlap(mRect, oRect)) {
          obs.passed = true;
          obs.bounceAnim = 1;
          m.vy = PHYSICS.BOUNCE_VELOCITY;
          m.grounded = false;
          m.jumpsLeft = 2;
          m.squashX = 0.78;
          m.squashY = 1.28;
          m.expression = 'happy';
          m.expressionTimer = 0.55;
          this.runStats.bounces += 1;
          this.score += this.monkey.feverTimer > 0 ? 40 : 20;
          soundEngine.playBounce();
          this.spawnRing(obs.x + obs.width / 2, obs.y + 8, '#fb7185');
          this.spawnSparkBurst(obs.x + obs.width / 2, obs.y + 6, '#fde047', 10);
          this.spawnFloatingText(obs.x + obs.width / 2, obs.y - 12, 'BOING! +20', '#fda4af', 1.12);
        }
      } else if (rectsOverlap(mRect, oRect)) {
        // Check clean Bird Stomp!
        if (obs.kind === 'bird' && isTopStomp(m.vy, this.prevMonkeyBottom, obs.y, 26)) {
          this.handleBirdStomp(obs);
        } else {
          this.handleObstacleHit(obs);
        }
      } else if (!obs.passed && obs.x + obs.width < m.x) {
        obs.passed = true;
        // Close-call detection (barely jumped over or ducked right beneath)
        const verticalClear = Math.min(Math.abs(mRect.y2 - obs.y), Math.abs(obs.y + obs.height - mRect.y1));
        if (verticalClear < 38) {
          this.runStats.closeCalls += 1;
          const bonus = this.monkey.feverTimer > 0 ? 30 : 15;
          this.score += bonus;
          soundEngine.playCloseCall();
          this.spawnFloatingText(m.x + 26, m.y - 10, `CLOSE CALL! +${bonus}`, '#7dd3fc', 0.98);
        } else {
          this.score += 2;
        }
      }

      if (obs.x + obs.width < -140) {
        this.obstacles.splice(i, 1);
      }
    }
  }

  private handleBirdStomp(obs: Obstacle): void {
    const m = this.monkey;
    obs.smashed = true;
    obs.koTimer = 0.48;
    obs.koVx = 160;
    obs.koVy = -180;
    obs.koVRot = 11;

    m.vy = PHYSICS.STOMP_BOUNCE_VELOCITY;
    m.grounded = false;
    m.jumpsLeft = 2;
    m.squashX = 1.24;
    m.squashY = 0.78;
    m.expression = 'happy';
    m.expressionTimer = 0.45;

    const pts = m.feverTimer > 0 ? 60 : 30;
    this.score += pts;
    this.runStats.stomps += 1;
    this.addFeverCharge(computeFeverChargeGain('stomp'));
    soundEngine.playStomp();
    this.hitStopTimer = 0.04;
    this.triggerShake(0.14, 6);
    this.spawnFeatherBurst(obs.x + obs.width / 2, obs.y + obs.height / 2, 12);
    this.spawnRing(obs.x + obs.width / 2, obs.y + obs.height / 2, '#fde047');
    this.spawnFloatingText(obs.x + obs.width / 2, obs.y - 12, `STOMP! +${pts}`, '#fde047', 1.18);
  }

  private startKoObstacle(obs: Obstacle): void {
    obs.smashed = true;
    obs.koTimer = 0.45;
    obs.koVx = 240 + Math.random() * 140;
    obs.koVy = -320 - Math.random() * 140;
    obs.koVRot = (Math.random() > 0.5 ? 1 : -1) * (8 + Math.random() * 6);
  }

  private handleObstacleHit(obs: Obstacle): void {
    const m = this.monkey;
    if (m.dashTimer > 0 || m.feverTimer > 0) {
      this.startKoObstacle(obs);
      const pts = m.feverTimer > 0 ? 50 : 25;
      this.score += pts;
      this.runStats.smashes += 1;
      if (m.feverTimer <= 0) {
        this.addFeverCharge(computeFeverChargeGain('smash'));
      }
      soundEngine.playSmash();
      this.hitStopTimer = 0.03;
      this.triggerShake(0.14, 7);
      this.spawnLeafBurst(obs.x + obs.width / 2, obs.y + obs.height / 2, '#f59e0b', 14);
      this.spawnFloatingText(obs.x + obs.width / 2, obs.y, `+${pts} SMASH!`, '#fde047', 1.12);
      return;
    }

    if (m.invulnTimer > 0) return;

    if (m.shieldActive) {
      m.shieldActive = false;
      m.invulnTimer = 1.2;
      this.startKoObstacle(obs);
      soundEngine.playShieldBreak();
      this.hitStopTimer = 0.06;
      this.triggerShake(0.24, 10);
      this.spawnRing(m.x + m.width * 0.5, m.y + m.height * 0.5, '#34d399');
      this.spawnLeafBurst(obs.x + obs.width / 2, obs.y + obs.height / 2, '#34d399', 16);
      this.spawnFloatingText(m.x + 24, m.y - 12, 'SHIELD SAVED!', '#6ee7b7', 1.1);
      this.emitHud();
      return;
    }

    // Defeat -> Game Over
    m.expression = 'shock';
    m.expressionTimer = 2;
    this.hitStopTimer = 0.09;
    this.triggerShake(0.32, 13);
    soundEngine.playGameOver();
    this.spawnLeafBurst(m.x + m.width * 0.5, m.y + m.height * 0.4, '#ef4444', 18);

    this.gameState = 'GAME_OVER';
    document.body.dataset.state = 'gameover';
    this.duckHeld = false;
    this.totalBananas += this.bananasRun;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewBest = true;
    }
    this.checkMissions();
    this.persist();
    this.emitHud();
  }

  private updateCollectibles(dt: number, activeSpeed: number): void {
    const m = this.monkey;
    const mcx = m.x + m.width * 0.5;
    const mcy = m.y + m.height * 0.5;
    const magnetActive = m.magnetTimer > 0 || m.feverTimer > 0;

    for (let i = this.collectibles.length - 1; i >= 0; i--) {
      const c = this.collectibles[i];

      if (magnetActive && (c.kind === 'banana' || c.kind === 'bunch' || c.kind === 'golden')) {
        const dx = mcx - c.x;
        const dy = mcy - c.y;
        if (Math.hypot(dx, dy) < 320) {
          c.magnetized = true;
        }
      }

      if (c.magnetized) {
        const dx = mcx - c.x;
        const dy = mcy - c.y;
        const dist = Math.max(1, Math.hypot(dx, dy));
        const pull = 840;
        c.x += (dx / dist) * pull * dt;
        c.y += (dy / dist) * pull * dt;
      } else {
        c.x -= activeSpeed * dt;
      }

      const dist = Math.hypot(mcx - c.x, mcy - c.y);
      if (dist < c.radius + 32) {
        this.collectItem(c);
        this.collectibles.splice(i, 1);
        continue;
      }

      if (c.x < -80) {
        this.collectibles.splice(i, 1);
      }
    }
  }

  private collectItem(c: Collectible): void {
    const m = this.monkey;
    const isFever = m.feverTimer > 0;

    if (c.kind === 'banana') {
      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = PHYSICS.COMBO_WINDOW;
      const mult = getComboMultiplier(this.combo);
      const pts = calculateBananaPoints(this.combo, isFever);
      this.bananasRun += 1;
      this.score += pts;
      this.addFeverCharge(computeFeverChargeGain('banana'));
      m.expression = 'happy';
      m.expressionTimer = 0.25;
      soundEngine.playBanana(this.combo);
      this.spawnSparkBurst(c.x, c.y, '#fde047', 6);
      this.spawnFloatingText(
        c.x,
        c.y - 10,
        mult > 1 || isFever ? `+${pts}${mult > 1 ? ` x${mult}` : ''}` : `+${pts}`,
        isFever || mult > 1 ? '#fbbf24' : '#fef08a',
        mult > 1 || isFever ? 1.1 : 0.92
      );
    } else if (c.kind === 'bunch') {
      this.combo += 3;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = PHYSICS.COMBO_WINDOW;
      const pts = calculateBunchPoints(isFever);
      this.bananasRun += 5;
      this.score += pts;
      this.addFeverCharge(computeFeverChargeGain('bunch'));
      m.expression = 'happy';
      m.expressionTimer = 0.6;
      soundEngine.playBunch();
      this.spawnSparkBurst(c.x, c.y, '#facc15', 16);
      this.spawnRing(c.x, c.y, '#fde047');
      this.spawnFloatingText(c.x, c.y - 16, `+${pts} BUNCH!`, '#fde047', 1.25);
    } else if (c.kind === 'golden') {
      this.combo += 5;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.comboTimer = PHYSICS.COMBO_WINDOW;
      const pts = calculateGoldenPoints(isFever);
      this.bananasRun += 10;
      this.score += pts;
      this.addFeverCharge(computeFeverChargeGain('golden'));
      m.expression = 'happy';
      m.expressionTimer = 0.8;
      soundEngine.playGoldenBanana();
      this.spawnConfettiBurst(c.x, c.y, 16);
      this.spawnRing(c.x, c.y, '#fef08a');
      this.spawnFloatingText(c.x, c.y - 18, `STAR +${pts}!`, '#fef08a', 1.32);
    } else if (c.kind === 'magnet') {
      m.magnetTimer = PHYSICS.MAGNET_DURATION;
      m.expression = 'happy';
      m.expressionTimer = 0.5;
      soundEngine.playPowerUp();
      this.spawnRing(c.x, c.y, '#fb7185');
      this.spawnFloatingText(c.x, c.y - 14, 'MAGNET!', '#fda4af', 1.2);
    } else if (c.kind === 'shield') {
      m.shieldActive = true;
      m.expression = 'happy';
      m.expressionTimer = 0.5;
      soundEngine.playPowerUp();
      this.spawnRing(c.x, c.y, '#34d399');
      this.spawnFloatingText(c.x, c.y - 14, 'SHIELD!', '#6ee7b7', 1.2);
    } else if (c.kind === 'dash') {
      m.dashTimer = PHYSICS.DASH_DURATION;
      m.expression = 'dash';
      m.expressionTimer = PHYSICS.DASH_DURATION;
      soundEngine.playPowerUp();
      this.triggerShake(0.18, 6);
      this.spawnRing(c.x, c.y, '#f59e0b');
      this.spawnFloatingText(c.x, c.y - 14, 'SUPER DASH!', '#fde047', 1.25);
    }
    this.emitHud();
  }

  private spawnDustBurst(x: number, y: number, count: number): void {
    const color = BIOMES[this.activeBiomeIdx].accentPlant;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 18,
        y: y - 4,
        vx: (Math.random() - 0.65) * 130,
        vy: -40 - Math.random() * 90,
        size: 4 + Math.random() * 5,
        color,
        alpha: 0.72,
        life: 0.35 + Math.random() * 0.16,
        maxLife: 0.45,
        gravity: 260,
        shape: 'circle',
        rotation: 0,
        vRot: 0,
      });
    }
  }

  private spawnSparkBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 70 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 40,
        size: 4 + Math.random() * 4,
        color: i % 2 === 0 ? color : '#ffffff',
        alpha: 1,
        life: 0.38 + Math.random() * 0.22,
        maxLife: 0.55,
        gravity: 220,
        shape: 'spark',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 8,
      });
    }
  }

  private spawnFeatherBurst(x: number, y: number, count: number): void {
    const colors = ['#1e293b', '#fef08a', '#fb923c', '#818cf8'];
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 85 + Math.random() * 200;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 80,
        size: 5 + Math.random() * 4,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0.55 + Math.random() * 0.25,
        maxLife: 0.8,
        gravity: 340,
        shape: 'feather',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private spawnLeafBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 110 + Math.random() * 240;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 90,
        size: 5 + Math.random() * 5,
        color: i % 3 === 0 ? '#84cc16' : color,
        alpha: 1,
        life: 0.5 + Math.random() * 0.3,
        maxLife: 0.8,
        gravity: 480,
        shape: 'leaf',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 12,
      });
    }
  }

  private spawnConfettiBurst(x: number, y: number, count: number): void {
    const colors = ['#facc15', '#34d399', '#fb7185', '#38bdf8', '#fde047'];
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
      const spd = 120 + Math.random() * 220;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 60,
        size: 5 + Math.random() * 3,
        color: colors[i % colors.length],
        alpha: 1,
        life: 0.85 + Math.random() * 0.45,
        maxLife: 1.3,
        gravity: 340,
        shape: 'confetti',
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 14,
      });
    }
  }

  private spawnRing(x: number, y: number, color: string): void {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      size: 16,
      color,
      alpha: 0.9,
      life: 0.35,
      maxLife: 0.35,
      gravity: 0,
      shape: 'ring',
      rotation: 0,
      vRot: 0,
    });
  }

  private spawnFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1
  ): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -78,
      text,
      color,
      life: 0.78,
      maxLife: 0.78,
      scale,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      if (p.shape === 'ring') {
        p.size += dt * 190;
        p.alpha = p.life / p.maxLife;
      } else {
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rotation += p.vRot * dt;
        p.alpha = p.life / p.maxLife;
      }
    }
  }

  private updateFloatingTexts(dt: number): void {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      ft.y += ft.vy * dt;
      ft.vy *= 0.94;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  private triggerShake(duration: number, intensity: number): void {
    this.shakeTimer = duration;
    this.shakeIntensity = intensity;
  }

  private updateShake(dt: number): void {
    if (this.shakeTimer > 0) {
      this.shakeTimer = Math.max(0, this.shakeTimer - dt);
    }
  }

  private render(): void {
    const trauma = this.shakeTimer > 0 ? Math.min(1, this.shakeTimer / 0.3) : 0;
    const shakeFactor = trauma * trauma * this.shakeIntensity;
    const shakeX = shakeFactor > 0 ? (Math.random() - 0.5) * 2 * shakeFactor : 0;
    const shakeY = shakeFactor > 0 ? (Math.random() - 0.5) * 2 * shakeFactor : 0;

    const biome = blendBiomes(
      BIOMES[this.prevBiomeIdx],
      BIOMES[this.activeBiomeIdx],
      this.biomeBlend
    );
    const outfit = OUTFITS.find((o) => o.id === this.selectedOutfit) ?? OUTFITS[0];
    const speedRatio = Math.max(
      0,
      Math.min(1, (this.speed - PHYSICS.BASE_SPEED) / (PHYSICS.MAX_SPEED - PHYSICS.BASE_SPEED))
    );

    renderScene({
      ctx: this.ctx,
      width: this.width,
      height: this.height,
      groundY: this.groundY,
      time: this.time,
      scrollX: this.scrollX,
      biome,
      lightningFlash: this.lightningFlash,
      shakeX,
      shakeY,
      monkey: this.monkey,
      outfit,
      obstacles: this.obstacles,
      collectibles: this.collectibles,
      particles: this.particles,
      floatingTexts: this.floatingTexts,
      ambientDots: this.ambientDots,
      rainDrops: this.rainDrops,
      speedRatio,
    });
  }

  private emitHud(): void {
    const currentBiome = BIOMES[this.activeBiomeIdx];
    this.onHudUpdate({
      gameState: this.gameState,
      score: Math.round(this.score),
      highScore: Math.round(this.highScore),
      isNewBest: this.isNewBest,
      bananasRun: this.bananasRun,
      totalBananas: this.totalBananas,
      distance: Math.floor(this.distance),
      combo: this.combo,
      maxCombo: this.maxCombo,
      comboTimerRatio: Math.max(0, Math.min(1, this.comboTimer / PHYSICS.COMBO_WINDOW)),
      speedLevel: computeSpeedLevel(this.speed),
      biomeId: currentBiome.id,
      biomeName: currentBiome.name,
      biomeSubtitle: currentBiome.subtitle,
      biomeNotice: this.biomeNotice,
      toastNotice: this.toastNotice,
      shieldActive: this.monkey.shieldActive,
      magnetRatio: Math.max(0, Math.min(1, this.monkey.magnetTimer / PHYSICS.MAGNET_DURATION)),
      dashRatio: Math.max(0, Math.min(1, this.monkey.dashTimer / PHYSICS.DASH_DURATION)),
      feverChargeRatio: Math.max(
        0,
        Math.min(1, this.monkey.feverCharge / PHYSICS.FEVER_MAX_CHARGE)
      ),
      feverActiveRatio: Math.max(
        0,
        Math.min(1, this.monkey.feverTimer / PHYSICS.FEVER_DURATION)
      ),
      feverReady:
        this.monkey.feverTimer <= 0 && this.monkey.feverCharge >= PHYSICS.FEVER_MAX_CHARGE,
      selectedOutfit: this.selectedOutfit,
      unlockedOutfits: this.unlockedOutfits,
      soundEnabled: this.soundEnabled,
      musicEnabled: this.musicEnabled,
      startBiome: this.startBiome,
      missions: this.missions,
      runStats: { ...this.runStats },
    });
  }
}
