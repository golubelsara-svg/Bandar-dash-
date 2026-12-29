/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Lock,
  Magnet,
  Music,
  Music2,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Target,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BananaIcon, FeverIcon } from './components/Icons';
import { TitleEmblem } from './components/TitleEmblem';
import { BIOMES } from './game/biomes';
import { BandarGameEngine } from './game/engine';
import {
  canBuyOutfit,
  getComboMultiplier,
  isOutfitUnlocked,
} from './game/rules';
import { OUTFITS, type BiomeId, type HudSnapshot } from './game/types';

type TitleTab = 'style' | 'world' | 'missions';

const INITIAL_HUD: HudSnapshot = {
  gameState: 'TITLE_MENU',
  score: 0,
  highScore: 0,
  isNewBest: false,
  bananasRun: 0,
  totalBananas: 0,
  distance: 0,
  combo: 0,
  maxCombo: 0,
  comboTimerRatio: 0,
  speedLevel: 1,
  biomeId: 'morning',
  biomeName: 'Jungle Morning',
  biomeSubtitle: 'Sunlit Canopy',
  biomeNotice: null,
  toastNotice: null,
  shieldActive: false,
  magnetRatio: 0,
  dashRatio: 0,
  feverChargeRatio: 0,
  feverActiveRatio: 0,
  feverReady: false,
  selectedOutfit: 'ninja',
  unlockedOutfits: ['classic', 'ninja'],
  soundEnabled: true,
  musicEnabled: true,
  startBiome: 'auto',
  missions: [],
  runStats: {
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
  },
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BandarGameEngine | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [titleTab, setTitleTab] = useState<TitleTab>('style');
  const gameStateRef = useRef<HudSnapshot['gameState']>('TITLE_MENU');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new BandarGameEngine(canvas, (snapshot) => {
      gameStateRef.current = snapshot.gameState;
      setHud(snapshot);
    });
    engineRef.current = engine;
    engine.startLoop();

    // Support ?autostart=1 to jump straight into active play
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (e.repeat) return;
        const current = engineRef.current;
        if (!current) return;
        const state = gameStateRef.current;
        if (state === 'PLAYING') {
          current.pressJump();
        } else if (state === 'TITLE_MENU' || state === 'GAME_OVER') {
          current.startGame();
        } else if (state === 'PAUSED') {
          current.togglePause();
        }
      } else if (e.code === 'Enter') {
        const state = gameStateRef.current;
        if (state === 'TITLE_MENU' || state === 'GAME_OVER') {
          e.preventDefault();
          engine.startGame();
        } else if (state === 'PAUSED') {
          e.preventDefault();
          engine.togglePause();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        engine.setDuck(true);
      } else if (
        e.code === 'ShiftLeft' ||
        e.code === 'ShiftRight' ||
        e.code === 'KeyE' ||
        e.code === 'KeyF'
      ) {
        if (!e.repeat && gameStateRef.current === 'PLAYING') {
          engine.activateFever();
        }
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        engine.togglePause();
      } else if (e.code === 'KeyM') {
        e.preventDefault();
        engine.toggleSound();
      } else if (e.code === 'KeyR' && gameStateRef.current === 'PAUSED') {
        e.preventDefault();
        engine.startGame();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        engine.releaseJump();
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        engine.setDuck(false);
      }
    };

    const onBlur = () => {
      engine.setDuck(false);
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hud.gameState !== 'PLAYING') return;
    touchStartYRef.current = e.clientY;
    engineRef.current?.pressJump();
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (hud.gameState !== 'PLAYING' || touchStartYRef.current === null) return;
    const dy = e.clientY - touchStartYRef.current;
    if (dy > 38) {
      engineRef.current?.setDuck(true);
    }
  };

  const handleCanvasPointerUp = () => {
    touchStartYRef.current = null;
    engineRef.current?.releaseJump();
    engineRef.current?.setDuck(false);
  };

  const comboMult = getComboMultiplier(hud.combo);
  const completedMissionsCount = hud.missions.filter((m) => m.completed).length;

  return (
    <div className="relative h-dvh w-screen overflow-hidden bg-[#102a1d] select-none">
      {/* Live full-viewport game canvas */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        className="block h-full w-full cursor-pointer touch-none"
        aria-label="Bandar Dash endless runner game canvas"
      />

      {/* Active HUD — compact corner clusters, zero backdrop-blur */}
      <div
        className={`pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-4 px-4 pt-3.5 sm:px-6 ${
          hud.gameState === 'TITLE_MENU'
            ? 'pb-4'
            : 'bg-gradient-to-b from-black/60 via-black/22 to-transparent pb-10'
        }`}
      >
        <div className="flex flex-col gap-1.5">
          {hud.gameState !== 'TITLE_MENU' && (
            <>
              <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">
                <div className="flex items-baseline gap-2">
                  <span className="text-[11px] font-semibold text-amber-100/80">Score</span>
                  <span
                    data-testid="hud-score"
                    className="font-mono-nums text-2xl font-bold leading-none sm:text-3xl"
                  >
                    {hud.score}
                  </span>
                </div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[11px] font-semibold text-amber-200/85">Best</span>
                  <span className="font-mono-nums text-lg font-bold leading-none text-amber-300 sm:text-xl">
                    {hud.highScore}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <BananaIcon className="h-4 w-4 shrink-0" />
                  <span className="font-mono-nums text-lg font-bold leading-none text-yellow-200 sm:text-xl">
                    {hud.bananasRun}
                  </span>
                </div>
                {hud.combo >= 3 && (
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
                    <span>x{comboMult}</span>
                    <div className="h-1.5 w-12 overflow-hidden rounded-full bg-white/25">
                      <div
                        className="h-full origin-left bg-amber-300 transition-transform duration-75"
                        style={{ transform: `scaleX(${hud.comboTimerRatio})` }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {hud.gameState === 'PLAYING' && (
                <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-white/88 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
                  <span>{hud.biomeName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-nums">{hud.distance}m</span>
                  <span aria-hidden="true">·</span>
                  <span>Speed {hud.speedLevel}</span>
                </div>
              )}

              {/* Fever Meter + Trigger Button */}
              {hud.gameState === 'PLAYING' && (
                <div className="pointer-events-auto mt-0.5 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    tabIndex={-1}
                    disabled={!hud.feverReady}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      engineRef.current?.activateFever();
                    }}
                    aria-label={
                      hud.feverActiveRatio > 0
                        ? 'Jungle Fever active'
                        : hud.feverReady
                        ? 'Activate Jungle Fever'
                        : 'Jungle Fever charge'
                    }
                    className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-bold transition-colors ${
                      hud.feverActiveRatio > 0
                        ? 'bg-amber-400 text-[#261308]'
                        : hud.feverReady
                        ? 'cursor-pointer bg-amber-400 text-[#261308] hover:bg-amber-300'
                        : 'cursor-default bg-[#1a2e22]/85 text-amber-100/90'
                    }`}
                  >
                    <FeverIcon className="h-3.5 w-3.5 shrink-0" />
                    <div className="h-1.5 w-20 overflow-hidden rounded-full bg-black/30">
                      <div
                        className={`h-full origin-left transition-transform duration-75 ${
                          hud.feverActiveRatio > 0 ? 'bg-[#261308]' : 'bg-amber-300'
                        }`}
                        style={{
                          transform: `scaleX(${
                            hud.feverActiveRatio > 0
                              ? hud.feverActiveRatio
                              : hud.feverChargeRatio
                          })`,
                        }}
                      />
                    </div>
                    <span className="whitespace-nowrap text-[11px]">
                      {hud.feverActiveRatio > 0
                        ? 'Fever 2x'
                        : hud.feverReady
                        ? 'Shift: Fever'
                        : 'Fever'}
                    </span>
                  </button>

                  {hud.shieldActive && (
                    <span className="flex items-center gap-1 text-xs font-semibold text-emerald-300 drop-shadow">
                      <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                      Shield
                    </span>
                  )}
                  {hud.magnetRatio > 0 && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-300 drop-shadow">
                      <Magnet className="h-3.5 w-3.5" aria-hidden="true" />
                      <div className="h-1.5 w-12 overflow-hidden rounded-full bg-white/25">
                        <div
                          className="h-full origin-left bg-rose-400"
                          style={{ transform: `scaleX(${hud.magnetRatio})` }}
                        />
                      </div>
                    </div>
                  )}
                  {hud.dashRatio > 0 && (
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300 drop-shadow">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                      <div className="h-1.5 w-12 overflow-hidden rounded-full bg-white/25">
                        <div
                          className="h-full origin-left bg-amber-400"
                          style={{ transform: `scaleX(${hud.dashRatio})` }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right utility controls (square icon buttons, blur on click) */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.toggleMusic();
            }}
            aria-label={hud.musicEnabled ? 'Mute music' : 'Unmute music'}
            title={hud.musicEnabled ? 'Music on' : 'Music off'}
            className={`flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${
              hud.musicEnabled
                ? 'bg-[#1a2e22]/85 text-amber-200 hover:bg-[#243d2e]'
                : 'bg-[#1a2e22]/75 text-white/50 hover:bg-[#243d2e]'
            }`}
          >
            {hud.musicEnabled ? <Music2 className="h-4.5 w-4.5" /> : <Music className="h-4.5 w-4.5" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              engineRef.current?.toggleSound();
            }}
            aria-label={hud.soundEnabled ? 'Mute sound' : 'Unmute sound'}
            title="Toggle sound (M)"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#1a2e22]/85 text-white transition-colors hover:bg-[#243d2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            {hud.soundEnabled ? <Volume2 className="h-4.5 w-4.5" /> : <VolumeX className="h-4.5 w-4.5" />}
          </button>
          {(hud.gameState === 'PLAYING' || hud.gameState === 'PAUSED') && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.togglePause();
              }}
              aria-label={hud.gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
              title="Pause (P / Esc)"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#1a2e22]/85 text-white transition-colors hover:bg-[#243d2e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
            >
              {hud.gameState === 'PAUSED' ? (
                <Play className="h-4.5 w-4.5 fill-current" />
              ) : (
                <Pause className="h-4.5 w-4.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Dynamic biome change banner */}
      {hud.gameState === 'PLAYING' && hud.biomeNotice && (
        <div
          key={hud.biomeNotice.key}
          className="animate-slide-banner pointer-events-none fixed left-1/2 top-16 z-20 text-center"
        >
          <p className="font-display text-2xl font-extrabold tracking-tight text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)] sm:text-3xl">
            {hud.biomeNotice.name}
          </p>
          <p className="text-xs font-medium tracking-wide text-amber-200 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
            {hud.biomeNotice.subtitle}
          </p>
        </div>
      )}

      {/* Event toast (Mission clear, Fever ready, Speed up) */}
      {hud.gameState === 'PLAYING' && hud.toastNotice && (
        <div
          key={hud.toastNotice.key}
          className="animate-pop-in pointer-events-none fixed right-5 top-16 z-20 rounded-lg border border-white/15 bg-[#16291e]/92 px-3.5 py-2 text-xs font-bold shadow-lg"
          style={{ color: hud.toastNotice.accent }}
        >
          {hud.toastNotice.text}
        </div>
      )}

      {/* Title menu overlay — calm sky negative space with monkey running below */}
      {hud.gameState === 'TITLE_MENU' && (
        <main className="pointer-events-none fixed inset-0 z-10 flex flex-col items-center justify-between bg-gradient-to-b from-black/28 via-black/14 to-black/48 px-4 pt-10 pb-5 sm:pt-12">
          <div className="animate-pop-in pointer-events-auto flex w-full max-w-xl flex-col items-center text-center">
            <TitleEmblem />

            {/* Unboxed saved record readout */}
            <div className="mt-2 flex items-center gap-3 text-sm font-semibold text-amber-100 drop-shadow-[0_2px_3px_rgba(0,0,0,0.85)]">
              <span className="font-mono-nums">Best {hud.highScore}</span>
              <span aria-hidden="true" className="text-white/50">·</span>
              <span className="flex items-center gap-1 font-mono-nums">
                <BananaIcon className="h-4 w-4" />
                {hud.totalBananas} Kela
              </span>
              {completedMissionsCount > 0 && (
                <>
                  <span aria-hidden="true" className="text-white/50">·</span>
                  <span className="text-emerald-300">{completedMissionsCount} mission ready</span>
                </>
              )}
            </div>

            {/* Primary Start CTA */}
            <button
              type="button"
              data-start="true"
              onClick={() => engineRef.current?.startGame()}
              className="mt-5 flex min-h-12 items-center gap-2.5 rounded-xl bg-amber-400 px-12 py-3 font-display text-lg font-extrabold text-[#231405] shadow-[0_6px_0_#b45309] transition-transform duration-150 hover:bg-amber-300 active:translate-y-1 active:shadow-[0_2px_0_#b45309] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white whitespace-nowrap"
            >
              <Play className="h-5 w-5 fill-current" aria-hidden="true" />
              Play
            </button>

            {/* Compact tabbed jungle-wood panel for Style, World, and Missions */}
            <div className="mt-5 w-full rounded-xl border border-amber-200/20 bg-[#1a2c21]/90 p-3.5 shadow-2xl">
              <div
                role="tablist"
                aria-label="Game options"
                className="mb-3 grid grid-cols-3 gap-1 rounded-lg bg-black/30 p-1"
              >
                {([
                  { id: 'style', label: 'Monkey Style' },
                  { id: 'world', label: 'Starting World' },
                  { id: 'missions', label: `Missions (${hud.missions.length})` },
                ] as const).map((tab) => {
                  const active = titleTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setTitleTab(tab.id)}
                      className={`min-h-9 rounded-md px-2 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                        active
                          ? 'bg-amber-400 text-[#231405]'
                          : 'text-amber-50/80 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {titleTab === 'style' && (
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {OUTFITS.map((outfit) => {
                    const unlocked = isOutfitUnlocked(
                      outfit.id,
                      hud.unlockedOutfits,
                      hud.totalBananas,
                      hud.highScore
                    );
                    const affordable = canBuyOutfit(
                      outfit.id,
                      hud.unlockedOutfits,
                      hud.totalBananas,
                      hud.highScore
                    );
                    const active = hud.selectedOutfit === outfit.id;
                    return (
                      <button
                        key={outfit.id}
                        type="button"
                        disabled={!unlocked && !affordable}
                        onClick={() => engineRef.current?.buyOrSelectOutfit(outfit.id)}
                        className={`flex min-h-12 flex-col items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-amber-300 ${
                          active
                            ? 'bg-amber-400 text-[#231405]'
                            : unlocked
                            ? 'bg-white/12 text-white hover:bg-white/22'
                            : affordable
                            ? 'border border-amber-300/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/35'
                            : 'cursor-not-allowed bg-white/5 text-white/55'
                        }`}
                      >
                        <span className="flex items-center gap-1.5 whitespace-nowrap">
                          {!unlocked && <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />}
                          {outfit.name}
                        </span>
                        {!unlocked && (
                          <span className="font-mono-nums text-[11px] leading-tight opacity-90">
                            {affordable ? `Buy ${outfit.costBananas} Kela` : `${outfit.unlockBananas} Kela`}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {titleTab === 'world' && (
                <div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {(['auto', ...BIOMES.map((b) => b.id)] as Array<BiomeId | 'auto'>).map(
                      (zone) => {
                        const active = hud.startBiome === zone;
                        const label =
                          zone === 'auto'
                            ? 'Auto'
                            : zone === 'morning'
                            ? 'Jungle'
                            : zone === 'temple'
                            ? 'Temple'
                            : zone === 'sunset'
                            ? 'Sunset'
                            : 'Monsoon';
                        return (
                          <button
                            key={zone}
                            type="button"
                            onClick={() => engineRef.current?.setStartBiome(zone)}
                            className={`min-h-11 rounded-lg px-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
                              active
                                ? 'bg-white text-[#14261d]'
                                : 'bg-white/12 text-white/90 hover:bg-white/22'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      }
                    )}
                  </div>
                  <p className="mt-2 text-[11px] font-medium text-amber-100/70">
                    Worlds shift automatically every 240m during a run.
                  </p>
                </div>
              )}

              {titleTab === 'missions' && (
                <ul className="space-y-2 text-left">
                  {hud.missions.map((m) => {
                    const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
                    return (
                      <li
                        key={m.id}
                        className="rounded-lg bg-black/28 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 font-semibold text-amber-50">
                            {m.completed ? (
                              <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                            ) : (
                              <Target className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                            )}
                            {m.label}
                          </span>
                          <span className="font-mono-nums whitespace-nowrap text-amber-300">
                            +{m.rewardBananas} Kela
                          </span>
                        </div>
                        <div className="mt-1.5 flex items-center gap-2">
                          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
                            <div
                              className={`h-full origin-left transition-transform duration-150 ${
                                m.completed ? 'bg-emerald-400' : 'bg-amber-400'
                              }`}
                              style={{ transform: `scaleX(${pct / 100})` }}
                            />
                          </div>
                          <span className="font-mono-nums text-[10px] text-white/70">
                            {m.progress}/{m.target}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* Flat borderless inline control hint in bottom safe margin */}
          <p className="text-xs font-medium text-amber-50/88 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)]">
            Space / Up Jump (Double Jump) · Down / S Duck · Shift Fever · P Pause · M Mute
          </p>
        </main>
      )}

      {/* Pause modal — warm jungle wood surface, no backdrop-blur */}
      {hud.gameState === 'PAUSED' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/62 px-4">
          <div className="animate-pop-in flex w-full max-w-xs flex-col items-center rounded-2xl border border-amber-200/25 bg-[#162b1f] p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold text-amber-50">Paused</h2>
            <p className="mt-1 text-xs font-medium text-amber-100/75">
              {hud.biomeName} · {hud.distance}m
            </p>
            <div className="mt-6 flex w-full flex-col gap-2.5">
              <button
                type="button"
                onClick={() => engineRef.current?.togglePause()}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 font-display text-base font-bold text-[#231405] transition-colors hover:bg-amber-300"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startGame()}
                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-white/12 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Restart
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="min-h-10 w-full rounded-xl px-4 py-2 text-sm font-medium text-white/75 transition-colors hover:text-white"
              >
                Back to Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over summary modal */}
      {hud.gameState === 'GAME_OVER' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/68 px-4">
          <div className="animate-pop-in flex w-full max-w-sm flex-col items-center rounded-2xl border border-amber-200/25 bg-[#162b1f] p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold text-amber-50">
              {hud.isNewBest ? 'New High Score!' : 'Run Complete'}
            </h2>
            <p className="mt-1 text-xs font-medium text-amber-200/85">
              Reached {hud.biomeName} · {hud.distance}m
            </p>

            <div className="mt-4 grid w-full grid-cols-3 divide-x divide-white/15 border-y border-white/15 py-3.5">
              <div>
                <p className="text-xs font-medium text-white/65">Score</p>
                <p className="font-mono-nums mt-0.5 text-2xl font-bold text-white">{hud.score}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-amber-200/80">Best</p>
                <p className="font-mono-nums mt-0.5 text-2xl font-bold text-amber-300">
                  {hud.highScore}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-white/65">Kela</p>
                <p className="font-mono-nums mt-0.5 text-2xl font-bold text-yellow-200">
                  {hud.bananasRun}
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs font-medium text-amber-50/75">
              <span>Max combo {hud.maxCombo}</span>
              {hud.runStats.stomps > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{hud.runStats.stomps} stomps</span>
                </>
              )}
              {hud.runStats.smashes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{hud.runStats.smashes} smashes</span>
                </>
              )}
              {hud.runStats.bounces > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{hud.runStats.bounces} bounces</span>
                </>
              )}
              {hud.runStats.bonusKelaEarned > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-emerald-300">+{hud.runStats.bonusKelaEarned} mission bonus</span>
                </>
              )}
            </div>

            <p className="mt-2 font-mono-nums text-[11px] text-white/55">
              {hud.totalBananas} total Kela saved
            </p>

            <div className="mt-5 flex w-full flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={() => engineRef.current?.startGame()}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-3 font-display text-base font-extrabold text-[#231405] shadow-[0_4px_0_#b45309] transition-transform duration-150 hover:bg-amber-300 active:translate-y-0.5 active:shadow-[0_1px_0_#b45309]"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Play Again
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.returnToTitle()}
                className="min-h-10 w-full rounded-xl px-4 py-2 text-sm font-medium text-white/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                Style, World & Missions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Touch controls during active gameplay */}
      {hud.gameState === 'PLAYING' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-5 z-20 flex items-end justify-between px-5 sm:hidden">
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.setDuck(true);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              engineRef.current?.setDuck(false);
            }}
            onPointerCancel={() => engineRef.current?.setDuck(false)}
            onPointerLeave={() => engineRef.current?.setDuck(false)}
            aria-label="Duck"
            className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-white/15 bg-[#162b1f]/88 text-white active:bg-amber-400 active:text-[#231405]"
          >
            <ArrowDown className="h-6 w-6" />
          </button>

          {hud.feverReady && (
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                engineRef.current?.activateFever();
              }}
              aria-label="Activate Jungle Fever"
              className="pointer-events-auto flex h-14 items-center gap-1.5 rounded-2xl bg-amber-400 px-4 font-display text-sm font-extrabold text-[#231405] shadow-lg active:bg-amber-300"
            >
              <FeverIcon className="h-5 w-5" />
              Fever
            </button>
          )}

          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              engineRef.current?.pressJump();
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              engineRef.current?.releaseJump();
            }}
            aria-label="Jump"
            className="pointer-events-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400 text-[#231405] shadow-lg active:bg-amber-300"
          >
            <ArrowUp className="h-6 w-6" />
          </button>
        </div>
      )}
    </div>
  );
}
