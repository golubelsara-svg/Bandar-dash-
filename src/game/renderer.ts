import type { BlendedBiome } from './biomes';
import type {
  AmbientDot,
  Collectible,
  FloatingText,
  MonkeyState,
  Obstacle,
  OutfitConfig,
  Particle,
} from './types';

export interface RenderSceneInput {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  groundY: number;
  time: number;
  scrollX: number;
  biome: BlendedBiome;
  lightningFlash: number;
  shakeX: number;
  shakeY: number;
  monkey: MonkeyState;
  outfit: OutfitConfig;
  obstacles: Obstacle[];
  collectibles: Collectible[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  ambientDots: AmbientDot[];
  rainDrops: Array<{ x: number; y: number; len: number; speed: number }>;
  speedRatio: number;
}

export function renderScene(input: RenderSceneInput): void {
  const {
    ctx,
    width,
    height,
    groundY,
    time,
    scrollX,
    biome,
    lightningFlash,
    shakeX,
    shakeY,
    monkey,
    outfit,
    obstacles,
    collectibles,
    particles,
    floatingTexts,
    ambientDots,
    rainDrops,
    speedRatio,
  } = input;

  ctx.save();
  ctx.translate(shakeX, shakeY);

  // 1. Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, groundY);
  skyGrad.addColorStop(0, biome.skyTop);
  skyGrad.addColorStop(0.56, biome.skyMid);
  skyGrad.addColorStop(1, biome.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(-16, -16, width + 32, height + 32);

  // Warm golden wash during active Jungle Fever
  const isFever = monkey.feverTimer > 0;
  if (isFever) {
    const pulse = 0.08 + Math.sin(time * 9) * 0.035;
    ctx.fillStyle = `rgba(251, 191, 36, ${pulse})`;
    ctx.fillRect(-16, -16, width + 32, height + 32);
  }

  // 2. Night stars when transitioning to or in monsoon
  const nightFactor = biome.to.isNight ? biome.blend : biome.from.isNight ? 1 - biome.blend : 0;
  if (nightFactor > 0.05) {
    ctx.save();
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 197.3 + scrollX * 0.015) % (width + 40)) - 20;
      const sy = ((i * 83.7) % (groundY * 0.62)) + 14;
      const twinkle = 0.45 + 0.55 * Math.sin(time * 2.2 + i * 1.9);
      ctx.fillStyle = `rgba(235, 245, 255, ${nightFactor * twinkle * 0.85})`;
      const r = i % 5 === 0 ? 2.2 : 1.3;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3. Sun / Moon + subtle glow
  const sunX = width * 0.77;
  const sunY = Math.max(76, groundY * 0.25);
  const sunRadius = Math.min(width, height) * 0.068;
  const glowGrad = ctx.createRadialGradient(
    sunX,
    sunY,
    sunRadius * 0.2,
    sunX,
    sunY,
    sunRadius * 3.4
  );
  glowGrad.addColorStop(
    0,
    nightFactor > 0.5 ? 'rgba(210, 232, 255, 0.45)' : 'rgba(255, 240, 170, 0.55)'
  );
  glowGrad.addColorStop(
    0.45,
    nightFactor > 0.5 ? 'rgba(130, 175, 220, 0.16)' : 'rgba(255, 200, 110, 0.18)'
  );
  glowGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glowGrad;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunRadius * 3.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = biome.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
  ctx.fill();

  if (nightFactor > 0.35) {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (nightFactor - 0.35) / 0.5) * 0.22;
    ctx.fillStyle = '#9bb5cf';
    ctx.beginPath();
    ctx.arc(sunX - sunRadius * 0.28, sunY - sunRadius * 0.18, sunRadius * 0.22, 0, Math.PI * 2);
    ctx.arc(sunX + sunRadius * 0.3, sunY + sunRadius * 0.24, sunRadius * 0.16, 0, Math.PI * 2);
    ctx.arc(sunX + sunRadius * 0.08, sunY - sunRadius * 0.36, sunRadius * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Soft diagonal sunlit shafts (morning / temple)
  if (nightFactor < 0.7) {
    ctx.save();
    ctx.globalAlpha = (1 - nightFactor) * 0.085;
    ctx.fillStyle = '#fff9d6';
    for (let i = 0; i < 4; i++) {
      const rx =
        (((i * width * 0.32 - scrollX * 0.04) % (width + 260)) + (width + 260)) % (width + 260) -
        130;
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 95, 0);
      ctx.lineTo(rx - 140, groundY);
      ctx.lineTo(rx - 220, groundY);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // 4. Clouds & distant sky birds
  drawClouds(ctx, width, groundY, scrollX, biome.to.cloudColor);
  drawDistantFlock(ctx, width, groundY, time, scrollX, nightFactor > 0.5);

  // 5. Far parallax mountains
  drawMountainRange(ctx, width, groundY, scrollX * 0.08, biome.mountainFar, 130, 0.0032, 0.5);

  // 6. Mid parallax hills + occasional temple ruins silhouette
  drawMountainRange(ctx, width, groundY, scrollX * 0.16, biome.mountainMid, 92, 0.005, 1.9);

  const stoneFactor = biome.to.stoneStyle ? biome.blend : biome.from.stoneStyle ? 1 - biome.blend : 0;
  if (stoneFactor > 0.08) {
    drawTempleSilhouettes(ctx, width, groundY, scrollX * 0.22, stoneFactor * 0.52);
  }

  // 7. Background jungle trees & canopy
  drawTreeLine(ctx, width, groundY, scrollX * 0.32, biome.foliageBack, biome.trunkColor, 175, 118, 0.55);

  // 8. Closer parallax trees & vines
  drawTreeLine(ctx, width, groundY, scrollX * 0.54, biome.foliageFront, biome.trunkColor, 240, 152, 0.9);

  // 9. Speed lines when dashing, Fever, or running very fast
  if (monkey.dashTimer > 0 || isFever || speedRatio > 0.72) {
    const intensity =
      monkey.dashTimer > 0 ? 0.44 : isFever ? 0.34 : (speedRatio - 0.72) * 0.6;
    ctx.save();
    ctx.strokeStyle =
      monkey.dashTimer > 0 || isFever
        ? `rgba(255, 224, 102, ${intensity})`
        : `rgba(255, 255, 255, ${intensity * 0.5})`;
    ctx.lineWidth = monkey.dashTimer > 0 || isFever ? 3 : 2;
    for (let i = 0; i < 12; i++) {
      const ly = ((i * 68 + time * 120) % (groundY - 40)) + 20;
      const lx = width - (((time * 1650 + i * 220) % (width + 200)) - 100);
      const len = monkey.dashTimer > 0 || isFever ? 105 + (i % 3) * 35 : 55;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx - len, ly);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 10. Ground plane (with monsoon puddles)
  const rainFactor = biome.to.hasRain ? biome.blend : biome.from.hasRain ? 1 - biome.blend : 0;
  drawGround(ctx, width, height, groundY, scrollX, biome, rainFactor, time);

  // 11. Collectibles
  for (const item of collectibles) {
    if (!item.collected) {
      drawCollectible(ctx, item, time);
    }
  }

  // 12. Obstacles (including KO topple spin-outs)
  for (const obs of obstacles) {
    drawObstacle(ctx, obs, groundY, time, nightFactor > 0.45);
  }

  // 13. Monkey character
  drawMonkey(ctx, monkey, outfit, groundY, time);

  // 14. Particles
  drawParticles(ctx, particles);

  // 15. Ambient pollen / fireflies
  const fireflyFactor = biome.to.hasFireflies
    ? biome.blend
    : biome.from.hasFireflies
    ? 1 - biome.blend
    : 0;
  for (const dot of ambientDots) {
    const dx =
      (((dot.x - scrollX * dot.speed) % (width + 40)) + (width + 40)) % (width + 40) - 20;
    const dy = dot.y + Math.sin(time * 2.1 + dot.phase) * 14;
    if (fireflyFactor > 0.25) {
      const glow = (0.4 + 0.6 * Math.sin(time * 4.5 + dot.phase)) * fireflyFactor;
      ctx.fillStyle = `rgba(255, 238, 120, ${glow * 0.28})`;
      ctx.beginPath();
      ctx.arc(dx, dy, dot.size * 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 249, 175, ${glow * 0.92})`;
      ctx.beginPath();
      ctx.arc(dx, dy, dot.size * 1.15, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = `rgba(255, 250, 220, ${dot.alpha * 0.55})`;
      ctx.beginPath();
      ctx.arc(dx, dy, dot.size * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 16. Rain streaks in Monsoon biome
  if (rainFactor > 0.05) {
    ctx.save();
    ctx.strokeStyle = `rgba(195, 226, 255, ${rainFactor * 0.42})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const drop of rainDrops) {
      ctx.moveTo(drop.x, drop.y);
      ctx.lineTo(drop.x - drop.len * 0.26, drop.y + drop.len);
    }
    ctx.stroke();
    ctx.restore();
  }

  // 17. Soft lightning flash
  if (lightningFlash > 0.01) {
    ctx.fillStyle = `rgba(220, 240, 255, ${lightningFlash * 0.24})`;
    ctx.fillRect(0, 0, width, height);
  }

  // 18. Floating score texts
  drawFloatingTexts(ctx, floatingTexts);

  ctx.restore();
}

function drawClouds(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  scrollX: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  const spacing = 310;
  const total = Math.ceil(width / spacing) + 3;
  const offset = (scrollX * 0.06) % spacing;

  for (let i = -1; i < total; i++) {
    const cx = i * spacing - offset;
    const cy = 62 + ((Math.abs(i * 53) % 4) * 34);
    const scale = 0.78 + ((Math.abs(i * 37) % 3) * 0.16);
    if (cy > groundY * 0.46) continue;
    ctx.beginPath();
    ctx.arc(cx, cy, 24 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 24 * scale, cy - 10 * scale, 30 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 54 * scale, cy - 2 * scale, 22 * scale, 0, Math.PI * 2);
    ctx.arc(cx - 22 * scale, cy + 5 * scale, 18 * scale, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawDistantFlock(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  time: number,
  scrollX: number,
  isNight: boolean
): void {
  ctx.save();
  ctx.strokeStyle = isNight ? 'rgba(180, 210, 240, 0.35)' : 'rgba(30, 58, 48, 0.28)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const bx =
      (((width + 120 - ((scrollX * 0.11 + i * 290 + time * 18) % (width + 240)))) +
        (width + 240)) %
        (width + 240) -
      100;
    const by = groundY * 0.2 + (i % 2) * 32 + Math.sin(time * 2 + i * 1.7) * 8;
    const flap = Math.sin(time * 7 + i * 2.1) * 4;
    ctx.beginPath();
    ctx.moveTo(bx - 8, by + flap);
    ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
    ctx.quadraticCurveTo(bx + 3, by - 4, bx + 8, by + flap);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMountainRange(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  offset: number,
  color: string,
  baseHeight: number,
  freq: number,
  seed: number
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, groundY);
  const step = 28;
  for (let x = 0; x <= width + step; x += step) {
    const wx = x + offset;
    const h =
      baseHeight +
      Math.sin(wx * freq + seed) * (baseHeight * 0.4) +
      Math.sin(wx * freq * 2.1 + seed * 1.7) * (baseHeight * 0.22);
    ctx.lineTo(x, groundY - h);
  }
  ctx.lineTo(width, groundY);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawTempleSilhouettes(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  offset: number,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#3d392d';
  const spacing = 520;
  const startIdx = Math.floor(offset / spacing) - 1;
  const endIdx = startIdx + Math.ceil(width / spacing) + 3;

  for (let i = startIdx; i < endIdx; i++) {
    const x = i * spacing - offset;
    const h = 115 + (Math.abs(i * 29) % 3) * 26;
    ctx.fillRect(x, groundY - h * 0.55, 110, h * 0.55);
    ctx.fillRect(x + 18, groundY - h * 0.78, 74, h * 0.25);
    ctx.fillRect(x + 36, groundY - h, 38, h * 0.24);
    ctx.beginPath();
    ctx.moveTo(x + 36, groundY - h);
    ctx.lineTo(x + 55, groundY - h - 22);
    ctx.lineTo(x + 74, groundY - h);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x + 135, groundY - 68, 16, 68);
    ctx.fillRect(x + 131, groundY - 75, 24, 9);
  }
  ctx.restore();
}

function drawTreeLine(
  ctx: CanvasRenderingContext2D,
  width: number,
  groundY: number,
  offset: number,
  leafColor: string,
  trunkColor: string,
  spacing: number,
  baseHeight: number,
  alpha: number
): void {
  ctx.save();
  ctx.globalAlpha = alpha;
  const startIdx = Math.floor(offset / spacing) - 1;
  const endIdx = startIdx + Math.ceil(width / spacing) + 3;

  for (let i = startIdx; i < endIdx; i++) {
    const jitter = Math.sin(i * 12.9898) * 26;
    const x = i * spacing - offset + jitter;
    const h = baseHeight + Math.abs(Math.sin(i * 4.7)) * 68;
    const trunkW = 14 + (Math.abs(i) % 3) * 5;

    ctx.fillStyle = trunkColor;
    ctx.fillRect(x - trunkW / 2, groundY - h, trunkW, h);

    ctx.fillStyle = leafColor;
    ctx.beginPath();
    ctx.arc(x, groundY - h, 42, 0, Math.PI * 2);
    ctx.arc(x - 28, groundY - h + 14, 30, 0, Math.PI * 2);
    ctx.arc(x + 30, groundY - h + 12, 32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGround(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  groundY: number,
  scrollX: number,
  biome: BlendedBiome,
  rainFactor: number,
  time: number
): void {
  ctx.fillStyle = biome.groundBody;
  ctx.fillRect(-16, groundY, width + 32, height - groundY + 24);

  ctx.fillStyle = biome.groundEdge;
  ctx.fillRect(-16, groundY + 12, width + 32, 12);

  ctx.fillStyle = biome.groundTop;
  ctx.fillRect(-16, groundY - 4, width + 32, 18);

  // Monsoon puddle reflections with ripple rings
  if (rainFactor > 0.15) {
    const puddleSpacing = 260;
    const startP = Math.floor(scrollX / puddleSpacing) - 1;
    const endP = startP + Math.ceil(width / puddleSpacing) + 3;
    ctx.save();
    for (let i = startP; i < endP; i++) {
      const px = i * puddleSpacing - scrollX;
      ctx.fillStyle = `rgba(148, 210, 255, ${rainFactor * 0.28})`;
      ctx.beginPath();
      ctx.ellipse(px, groundY + 5, 36, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const rip = (time * 2.2 + i * 0.7) % 1;
      ctx.strokeStyle = `rgba(219, 240, 255, ${(1 - rip) * rainFactor * 0.45})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(px, groundY + 5, 6 + rip * 24, 1 + rip * 2.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Scrolling surface tufts / stones
  const turfSpacing = 68;
  const startTurf = Math.floor(scrollX / turfSpacing) - 1;
  const endTurf = startTurf + Math.ceil(width / turfSpacing) + 3;

  ctx.fillStyle = biome.accentPlant;
  for (let i = startTurf; i < endTurf; i++) {
    const gx = i * turfSpacing - scrollX;
    const variant = Math.abs(i * 17) % 3;
    if (variant === 0) {
      ctx.beginPath();
      ctx.moveTo(gx, groundY - 2);
      ctx.lineTo(gx + 5, groundY - 11);
      ctx.lineTo(gx + 10, groundY - 2);
      ctx.lineTo(gx + 15, groundY - 9);
      ctx.lineTo(gx + 19, groundY - 2);
      ctx.closePath();
      ctx.fill();
    } else if (variant === 1) {
      ctx.beginPath();
      ctx.arc(gx + 10, groundY + 4, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  const pebbleSpacing = 110;
  const startPeb = Math.floor(scrollX / pebbleSpacing) - 1;
  const endPeb = startPeb + Math.ceil(width / pebbleSpacing) + 3;
  for (let i = startPeb; i < endPeb; i++) {
    const px = i * pebbleSpacing - scrollX;
    const py = groundY + 38 + (Math.abs(i * 43) % 45);
    ctx.beginPath();
    ctx.ellipse(px, py, 14 + (Math.abs(i) % 8), 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCollectible(ctx: CanvasRenderingContext2D, item: Collectible, time: number): void {
  const bob = Math.sin(time * 4.5 + item.phase) * 5;
  const x = item.x;
  const y = item.y + bob;

  ctx.save();
  ctx.translate(x, y);

  if (item.kind === 'banana') {
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    grad.addColorStop(0, 'rgba(255, 228, 77, 0.45)');
    grad.addColorStop(1, 'rgba(255, 228, 77, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(Math.sin(time * 3 + item.phase) * 0.16 - 0.25);
    drawSingleBanana(ctx, 1.0, false);
  } else if (item.kind === 'bunch') {
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 38);
    grad.addColorStop(0, 'rgba(255, 215, 50, 0.6)');
    grad.addColorStop(1, 'rgba(255, 215, 50, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 38, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(Math.sin(time * 3.5 + item.phase) * 0.12);
    ctx.save();
    ctx.translate(-9, 3);
    ctx.rotate(-0.35);
    drawSingleBanana(ctx, 0.92, false);
    ctx.restore();
    ctx.save();
    ctx.translate(9, 4);
    ctx.rotate(0.28);
    drawSingleBanana(ctx, 0.92, false);
    ctx.restore();
    drawSingleBanana(ctx, 1.04, false);
  } else if (item.kind === 'golden') {
    // Rare glowing Golden Star Banana
    const pulse = 1 + Math.sin(time * 7) * 0.1;
    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    grad.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
    grad.addColorStop(0.5, 'rgba(245, 158, 11, 0.4)');
    grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 46, 0, Math.PI * 2);
    ctx.fill();

    // Orbiting sparkles
    for (let i = 0; i < 3; i++) {
      const a = time * 4 + i * ((Math.PI * 2) / 3);
      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 24, Math.sin(a) * 18, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.scale(pulse, pulse);
    ctx.rotate(Math.sin(time * 4 + item.phase) * 0.15 - 0.18);
    drawSingleBanana(ctx, 1.32, true);
  } else {
    const pulse = 1 + Math.sin(time * 6) * 0.08;
    ctx.scale(pulse, pulse);

    const isMagnet = item.kind === 'magnet';
    const isShield = item.kind === 'shield';
    const mainColor = isMagnet ? '#e11d48' : isShield ? '#10b981' : '#f59e0b';
    const glowColor = isMagnet
      ? 'rgba(244, 63, 94, 0.45)'
      : isShield
      ? 'rgba(16, 185, 129, 0.45)'
      : 'rgba(245, 158, 11, 0.52)';

    const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 34);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 34, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#14261d';
    ctx.strokeStyle = mainColor;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isMagnet) {
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 5;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.arc(0, 1, 7, Math.PI, 0, false);
      ctx.lineTo(7, -8);
      ctx.moveTo(-7, 1);
      ctx.lineTo(-7, -8);
      ctx.stroke();
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(-9.5, -10, 5, 4);
      ctx.fillRect(4.5, -10, 5, 4);
    } else if (isShield) {
      ctx.fillStyle = '#34d399';
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(9, -6);
      ctx.lineTo(8, 3);
      ctx.lineTo(0, 11);
      ctx.lineTo(-8, 3);
      ctx.lineTo(-9, -6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(2, -11);
      ctx.lineTo(-7, 1);
      ctx.lineTo(-1, 1);
      ctx.lineTo(-3, 11);
      ctx.lineTo(7, -2);
      ctx.lineTo(1, -2);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.restore();
}

function drawSingleBanana(ctx: CanvasRenderingContext2D, scale: number, isGolden: boolean): void {
  ctx.save();
  ctx.scale(scale, scale);

  ctx.fillStyle = isGolden ? '#fef08a' : '#facc15';
  ctx.strokeStyle = isGolden ? '#b45309' : '#3f2908';
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.quadraticCurveTo(10, -2, 13, 12);
  ctx.quadraticCurveTo(0, 14, -10, 2);
  ctx.quadraticCurveTo(-15, -4, -12, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = isGolden ? '#ffffff' : '#fef9c3';
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6, -4);
  ctx.quadraticCurveTo(4, 2, 7, 9);
  ctx.stroke();

  ctx.fillStyle = isGolden ? '#f59e0b' : '#5c340d';
  ctx.fillRect(-14, -13, 4.5, 5);
  ctx.beginPath();
  ctx.arc(13, 12, 2.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawObstacle(
  ctx: CanvasRenderingContext2D,
  obs: Obstacle,
  groundY: number,
  time: number,
  isNight: boolean
): void {
  ctx.save();

  if (obs.smashed) {
    ctx.globalAlpha = Math.max(0, Math.min(1, obs.koTimer / 0.45));
    const cx = obs.x + obs.width / 2;
    const cy = obs.y + obs.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate(obs.rotation);
    ctx.translate(-cx, -cy);
  }

  if (obs.kind === 'mushroom') {
    const { x, y, width: w, height: h } = obs;
    const cx = x + w / 2;
    const bounceSquash = obs.bounceAnim > 0 ? 1 + Math.sin(obs.bounceAnim * Math.PI) * 0.34 : 1;
    const bounceY = obs.bounceAnim > 0 ? 1 - Math.sin(obs.bounceAnim * Math.PI) * 0.25 : 1;

    ctx.fillStyle = 'rgba(0,0,0,0.24)';
    ctx.beginPath();
    ctx.ellipse(cx, groundY + 2, w * 0.52, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, groundY);
    ctx.scale(bounceSquash, bounceY);

    // Stem
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 2.6;
    roundRect(ctx, -11, -h + 18, 22, h - 18, 6);
    ctx.fill();
    ctx.stroke();

    // Glowing bouncy cap
    const capGrad = ctx.createRadialGradient(0, -h + 12, 4, 0, -h + 16, w * 0.65);
    capGrad.addColorStop(0, '#fb7185');
    capGrad.addColorStop(1, '#e11d48');
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.ellipse(0, -h + 18, w * 0.54, 19, 0, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Creamy spots
    ctx.fillStyle = '#fff1f2';
    ctx.beginPath();
    ctx.arc(-14, -h + 10, 4.5, 0, Math.PI * 2);
    ctx.arc(4, -h + 4, 5.5, 0, Math.PI * 2);
    ctx.arc(16, -h + 12, 3.8, 0, Math.PI * 2);
    ctx.fill();

    // Subtle upward chevron hint
    const arrowY = -h - 8 + Math.sin(time * 6 + obs.animPhase) * 3;
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, arrowY + 4);
    ctx.lineTo(0, arrowY - 3);
    ctx.lineTo(7, arrowY + 4);
    ctx.stroke();
  } else if (obs.kind === 'log') {
    const { x, y, width: w, height: h } = obs;
    if (!obs.smashed) {
      ctx.fillStyle = 'rgba(0,0,0,0.28)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, groundY + 2, w * 0.56, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#754120';
    ctx.strokeStyle = '#2d1609';
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#4f2a13';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + h * 0.3);
    ctx.lineTo(x + w - 16, y + h * 0.3);
    ctx.moveTo(x + 10, y + h * 0.68);
    ctx.lineTo(x + w - 10, y + h * 0.68);
    ctx.stroke();

    ctx.fillStyle = '#d9a977';
    ctx.strokeStyle = '#2d1609';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(x + w - 6, y + h / 2, 8, h * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#9e6839';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(x + w - 6, y + h / 2, 4, h * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.ellipse(x + 16, y - 4, 8, 4.5, -0.5, 0, Math.PI * 2);
    ctx.ellipse(x + 24, y - 5, 7, 4, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (obs.kind === 'bush') {
    const cx = obs.x + obs.width / 2;
    const baseY = obs.y + obs.height;
    if (!obs.smashed) {
      ctx.fillStyle = 'rgba(0,0,0,0.26)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 2, obs.width * 0.55, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#1b4332';
    ctx.strokeStyle = '#0d231a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    const lobes = 6;
    ctx.moveTo(obs.x, baseY);
    for (let i = 0; i <= lobes; i++) {
      const lx = obs.x + (obs.width / lobes) * i;
      const ly = i % 2 === 0 ? obs.y + 18 : obs.y - 6;
      ctx.lineTo(lx, ly);
    }
    ctx.lineTo(obs.x + obs.width, baseY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2d6a4f';
    ctx.beginPath();
    ctx.arc(cx - 12, baseY - 22, 16, 0, Math.PI * 2);
    ctx.arc(cx + 12, baseY - 22, 16, 0, Math.PI * 2);
    ctx.arc(cx, baseY - 32, 18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ef4444';
    [
      [cx - 14, baseY - 26],
      [cx + 6, baseY - 38],
      [cx + 15, baseY - 20],
      [cx - 2, baseY - 16],
    ].forEach(([bx, by]) => {
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();
    });
  } else if (obs.kind === 'boulder') {
    const cx = obs.x + obs.width / 2;
    const cy = obs.y + obs.height / 2;
    const r = obs.width / 2;

    if (!obs.smashed) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.beginPath();
      ctx.ellipse(cx, groundY + 2, r * 0.9, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(cx, cy);
    ctx.rotate(obs.rotation);
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    const pts = 8;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2;
      const rr = r * (i % 2 === 0 ? 1.0 : 0.88);
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#44403c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.45, -r * 0.2);
    ctx.lineTo(0, r * 0.05);
    ctx.lineTo(r * 0.35, -r * 0.35);
    ctx.stroke();
    ctx.fillStyle = '#57534e';
    ctx.beginPath();
    ctx.arc(-r * 0.25, r * 0.28, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (obs.kind === 'vine') {
    const { x, y, width: w, height: h } = obs;
    if (!obs.smashed) {
      ctx.strokeStyle = '#3f5222';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x + 12, 0);
      ctx.lineTo(x + 12, y);
      ctx.moveTo(x + w - 12, 0);
      ctx.lineTo(x + w - 12, y);
      ctx.stroke();
    }

    ctx.fillStyle = '#59361e';
    ctx.strokeStyle = '#241207';
    ctx.lineWidth = 3;
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    for (let sx = x + 10; sx < x + w - 6; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx - 5, y + h);
      ctx.lineTo(sx, y + h + 10);
      ctx.lineTo(sx + 5, y + h);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = '#4d7c0f';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.3, y - 2, 16, 7, -0.2, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.72, y - 2, 14, 6.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (obs.kind === 'bird') {
    const cx = obs.x + obs.width / 2;
    const cy = obs.y + obs.height / 2 + (obs.smashed ? 0 : Math.sin(time * 8 + obs.animPhase) * 6);
    const wingY = obs.smashed ? 10 : Math.sin(time * 16 + obs.animPhase) * 14;

    ctx.translate(cx, cy);
    // Subtle stomp highlight ring above head when alive
    if (!obs.smashed) {
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10, -18);
      ctx.lineTo(10, -18);
      ctx.stroke();
    }

    ctx.fillStyle = isNight ? '#312e81' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(10, -18 + wingY, 22, -6 + wingY * 0.7);
    ctx.lineTo(6, 4);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = isNight ? '#4338ca' : '#1f2937';
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(2, 0, 22, 12, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isNight ? '#e0e7ff' : '#fb923c';
    ctx.strokeStyle = '#2c1306';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, -6);
    ctx.lineTo(-34, 1);
    ctx.lineTo(-16, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isNight ? '#818cf8' : '#fef08a';
    ctx.beginPath();
    ctx.ellipse(-6, 3, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = isNight ? '#fde047' : '#ffffff';
    ctx.beginPath();
    ctx.arc(-11, -3, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-12, -3, 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawMonkey(
  ctx: CanvasRenderingContext2D,
  m: MonkeyState,
  outfit: OutfitConfig,
  groundY: number,
  time: number
): void {
  const footX = m.x + m.width * 0.5;
  const footY = m.y + m.height;
  const heightAboveGround = Math.max(0, groundY - footY);
  const shadowScale = Math.max(0.32, 1 - heightAboveGround / 280);

  // Ground contact shadow
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(footX, groundY + 3, 28 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Flowing scarf OR royal cape trail behind monkey
  const trailColor = outfit.capeColor ?? outfit.headbandColor;
  if (trailColor && m.scarfPoints.length > 1) {
    ctx.save();
    ctx.strokeStyle = trailColor;
    ctx.lineWidth = outfit.capeColor ? 16 : 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    m.scarfPoints.forEach((pt, idx) => {
      const yOff = outfit.capeColor ? 12 + idx * 2.2 : 0;
      if (idx === 0) ctx.moveTo(pt.x, pt.y + yOff);
      else ctx.lineTo(pt.x, pt.y + yOff);
    });
    ctx.stroke();
    if (outfit.capeColor) {
      // Gold trim on royal cape
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Magnet field waves
  if (m.magnetTimer > 0 || m.feverTimer > 0) {
    ctx.save();
    const wave = (time * 3) % 1;
    ctx.strokeStyle =
      m.feverTimer > 0
        ? `rgba(250, 204, 21, ${(1 - wave) * 0.65})`
        : `rgba(244, 63, 94, ${(1 - wave) * 0.55})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(footX, m.y + m.height * 0.45, 28 + wave * 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  if (m.invulnTimer > 0 && Math.floor(m.invulnTimer * 16) % 2 === 0) {
    ctx.globalAlpha = 0.55;
  }

  ctx.translate(footX, footY);
  ctx.scale(m.squashX, m.squashY);

  // Fever golden aura OR outfit glow
  if (m.feverTimer > 0) {
    const r = 46 + Math.sin(time * 14) * 5;
    const fGrad = ctx.createRadialGradient(0, -m.height * 0.5, 8, 0, -m.height * 0.5, r);
    fGrad.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
    fGrad.addColorStop(0.55, 'rgba(245, 158, 11, 0.35)');
    fGrad.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.arc(0, -m.height * 0.5, r, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit.glowColor) {
    ctx.fillStyle = outfit.glowColor;
    ctx.beginPath();
    ctx.arc(0, -m.height * 0.5, 42, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fever ready shimmering ring
  if (m.feverTimer <= 0 && m.feverCharge >= 100) {
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.5 + Math.sin(time * 8) * 0.3})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -m.height * 0.5, 42, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dash flame trail
  if (m.dashTimer > 0 || m.feverTimer > 0) {
    ctx.save();
    ctx.fillStyle = m.feverTimer > 0 ? 'rgba(253, 224, 71, 0.65)' : 'rgba(251, 191, 36, 0.55)';
    ctx.beginPath();
    ctx.moveTo(-12, -m.height * 0.25);
    ctx.lineTo(-58 - Math.sin(time * 35) * 16, -m.height * 0.5);
    ctx.lineTo(-12, -m.height * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const runSwing = m.grounded ? Math.sin(m.runCycle) : 0.7;
  const bodyBob = m.grounded && !m.ducking ? Math.abs(Math.cos(m.runCycle)) * 4 : 0;
  const duckOffset = m.ducking ? 18 : 0;
  const lean = m.ducking ? 0.55 : m.dashTimer > 0 || m.feverTimer > 0 ? 0.25 : 0.14;

  ctx.translate(0, -bodyBob);

  // Curly tail
  ctx.strokeStyle = outfit.furDark;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, -22 + duckOffset * 0.5);
  const tailWave = Math.sin(time * 10 + m.runCycle * 0.5) * 8;
  ctx.bezierCurveTo(-38, -18 + duckOffset * 0.5, -46, -42 + tailWave, -30, -52 + tailWave);
  ctx.stroke();

  // Back leg
  ctx.save();
  ctx.translate(-4, -18 + duckOffset * 0.4);
  ctx.rotate(-runSwing * 0.7);
  ctx.fillStyle = outfit.furDark;
  roundRect(ctx, -6, 0, 12, 20, 6);
  ctx.fill();
  ctx.restore();

  // Back arm
  ctx.save();
  ctx.translate(6, -34 + duckOffset * 0.7);
  ctx.rotate(runSwing * 0.75);
  ctx.fillStyle = outfit.furDark;
  roundRect(ctx, -5, 0, 10, 20, 5);
  ctx.fill();
  ctx.restore();

  // Torso
  ctx.save();
  ctx.translate(0, -28 + duckOffset * 0.6);
  ctx.rotate(lean);

  ctx.fillStyle = outfit.furMain;
  ctx.strokeStyle = '#261308';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, 17, m.ducking ? 14 : 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = outfit.belly;
  ctx.beginPath();
  ctx.ellipse(5, 2, 10, m.ducking ? 9 : 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Front leg
  ctx.save();
  ctx.translate(4, -18 + duckOffset * 0.4);
  ctx.rotate(runSwing * 0.7);
  ctx.fillStyle = outfit.furMain;
  ctx.strokeStyle = '#261308';
  ctx.lineWidth = 2.4;
  roundRect(ctx, -6, 0, 12, 20, 6);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Head
  const headX = m.ducking ? 14 : 6;
  const headY = m.ducking ? -28 : -54;
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(m.ducking ? 0.18 : lean * 0.35);

  ctx.fillStyle = outfit.furDark;
  ctx.beginPath();
  ctx.arc(14, -2, 8.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = outfit.furMain;
  ctx.strokeStyle = '#261308';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(-17, -1, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = outfit.belly;
  ctx.beginPath();
  ctx.arc(-17, -1, 5.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = outfit.furMain;
  ctx.strokeStyle = '#261308';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, 19.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Tuft
  ctx.fillStyle = outfit.furMain;
  ctx.beginPath();
  ctx.moveTo(-5, -18);
  ctx.lineTo(1, -26);
  ctx.lineTo(7, -18);
  ctx.closePath();
  ctx.fill();

  // Face mask
  ctx.fillStyle = outfit.belly;
  ctx.beginPath();
  ctx.ellipse(5, -2, 9.5, 10, 0, 0, Math.PI * 2);
  ctx.ellipse(5, 6, 12.5, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  if (outfit.headbandColor) {
    ctx.fillStyle = outfit.headbandColor;
    ctx.strokeStyle = '#261308';
    ctx.lineWidth = 2;
    roundRect(ctx, -19, -12, 38, 7.5, 3);
    ctx.fill();
    ctx.stroke();
  }

  // Leaf mask accent for Storm Leaf outfit
  if (outfit.hasLeafMask) {
    ctx.fillStyle = '#0d9488';
    ctx.strokeStyle = '#134e4a';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-14, -7);
    ctx.lineTo(0, -11);
    ctx.lineTo(18, -7);
    ctx.lineTo(16, 1);
    ctx.lineTo(0, -2);
    ctx.lineTo(-12, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Royal golden crown for Raja Crown outfit
  if (outfit.hasCrown) {
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -16);
    ctx.lineTo(-14, -30);
    ctx.lineTo(-5, -22);
    ctx.lineTo(1, -33);
    ctx.lineTo(7, -22);
    ctx.lineTo(15, -29);
    ctx.lineTo(13, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Ruby jewel
    ctx.fillStyle = '#e11d48';
    ctx.beginPath();
    ctx.arc(1, -21, 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (outfit.hasCap) {
    ctx.fillStyle = '#0284c7';
    ctx.strokeStyle = '#082f49';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -6, 19, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    roundRect(ctx, -28, -9, 14, 5, 2.5);
    ctx.fill();
    ctx.stroke();
  }

  if (outfit.hasGlasses) {
    ctx.fillStyle = '#0f172a';
    roundRect(ctx, -1, -7, 11, 7, 2);
    ctx.fill();
    roundRect(ctx, 11, -7, 9, 7, 2);
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(1, -5);
    ctx.lineTo(5, -5);
    ctx.stroke();
  } else {
    const isBlinking = m.blinkTimer > 0 && m.blinkTimer < 0.13 && m.expression === 'normal';
    if (m.expression === 'happy') {
      ctx.strokeStyle = '#1f1209';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(2, -3, 3.8, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(11, -3, 3.2, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (isBlinking) {
      ctx.strokeStyle = '#1f1209';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(6, -3);
      ctx.moveTo(9, -3);
      ctx.lineTo(14, -3);
      ctx.stroke();
    } else {
      ctx.fillStyle = outfit.hasLeafMask ? '#5eead4' : '#ffffff';
      ctx.beginPath();
      ctx.arc(3, -3, 4.4, 0, Math.PI * 2);
      ctx.arc(12, -3, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a0e07';
      ctx.beginPath();
      ctx.arc(4.2, -3, 2.3, 0, Math.PI * 2);
      ctx.arc(13, -3, 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = '#402210';
  ctx.beginPath();
  ctx.ellipse(9, 4, 2.8, 2, 0, 0, Math.PI * 2);
  ctx.fill();

  if (m.expression === 'shock') {
    ctx.fillStyle = '#402210';
    ctx.beginPath();
    ctx.ellipse(8, 11, 4, 4.6, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#402210';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(7, 8, 5, 0.2, Math.PI * 0.85);
    ctx.stroke();
  }

  ctx.restore();

  // Front arm
  ctx.save();
  ctx.translate(-3, -32 + duckOffset * 0.7);
  ctx.rotate(-runSwing * 0.8);
  ctx.fillStyle = outfit.furMain;
  ctx.strokeStyle = '#261308';
  ctx.lineWidth = 2.4;
  roundRect(ctx, -5, 0, 10, 20, 5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Active Shield bubble
  if (m.shieldActive) {
    const pulse = 1 + Math.sin(time * 6) * 0.04;
    ctx.save();
    ctx.scale(pulse, pulse);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
    ctx.fillStyle = 'rgba(16, 185, 129, 0.16)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(4, -m.height * 0.48, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const oa = time * 4;
    ctx.fillStyle = '#6ee7b7';
    ctx.beginPath();
    ctx.arc(4 + Math.cos(oa) * 46, -m.height * 0.48 + Math.sin(oa) * 46, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
  for (const p of particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.alpha);
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    if (p.shape === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.shape === 'leaf' || p.shape === 'feather') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.5, p.size * (p.shape === 'feather' ? 0.5 : 0.65), 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.shape === 'confetti') {
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size, -p.size * 0.45, p.size * 2, p.size * 0.9);
    } else if (p.shape === 'spark') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.moveTo(0, -p.size * 1.4);
      ctx.lineTo(p.size * 0.45, -p.size * 0.45);
      ctx.lineTo(p.size * 1.4, 0);
      ctx.lineTo(p.size * 0.45, p.size * 0.45);
      ctx.lineTo(0, p.size * 1.4);
      ctx.lineTo(-p.size * 0.45, p.size * 0.45);
      ctx.lineTo(-p.size * 1.4, 0);
      ctx.lineTo(-p.size * 0.45, -p.size * 0.45);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(0, 0, p.size, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

function drawFloatingTexts(ctx: CanvasRenderingContext2D, texts: FloatingText[]): void {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const ft of texts) {
    const progress = 1 - ft.life / ft.maxLife;
    const alpha = progress < 0.7 ? 1 : (1 - progress) / 0.3;
    ctx.globalAlpha = Math.max(0, alpha);
    const size = Math.round(20 * ft.scale);
    ctx.font = `800 ${size}px "Bricolage Grotesque", system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(12, 24, 18, 0.85)';
    ctx.strokeText(ft.text, ft.x, ft.y);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, ft.x, ft.y);
  }
  ctx.restore();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
