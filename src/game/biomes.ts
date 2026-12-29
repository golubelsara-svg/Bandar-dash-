import type { BiomeId, BiomePalette } from './types';

export const BIOMES: BiomePalette[] = [
  {
    id: 'morning',
    name: 'Jungle Morning',
    subtitle: 'Sunlit Canopy',
    distanceStart: 0,
    skyTop: '#2c88b8',
    skyMid: '#7bc7d4',
    skyBottom: '#f8e6b4',
    sunColor: '#fff3be',
    sunGlow: 'rgba(255, 232, 130, 0.36)',
    isNight: false,
    hasRain: false,
    hasFireflies: false,
    hasPollen: true,
    mountainFar: '#54938c',
    mountainMid: '#37735e',
    foliageBack: '#265c40',
    foliageFront: '#1b472d',
    groundTop: '#5fa832',
    groundEdge: '#3e7a1f',
    groundBody: '#5c3b22',
    accentPlant: '#85cc3d',
    cloudColor: 'rgba(255, 252, 240, 0.85)',
    trunkColor: '#59361e',
    stoneStyle: false,
  },
  {
    id: 'temple',
    name: 'Temple Ruins',
    subtitle: 'Ancient Stones',
    distanceStart: 240,
    skyTop: '#4c798c',
    skyMid: '#c4b88d',
    skyBottom: '#f5d198',
    sunColor: '#ffe7a3',
    sunGlow: 'rgba(255, 210, 120, 0.35)',
    isNight: false,
    hasRain: false,
    hasFireflies: false,
    hasPollen: true,
    mountainFar: '#7d8a7a',
    mountainMid: '#686b58',
    foliageBack: '#46573b',
    foliageFront: '#334229',
    groundTop: '#9c925b',
    groundEdge: '#786e42',
    groundBody: '#594e3f',
    accentPlant: '#c7b86f',
    cloudColor: 'rgba(255, 243, 214, 0.72)',
    trunkColor: '#6d624d',
    stoneStyle: true,
  },
  {
    id: 'sunset',
    name: 'Sunset Gorge',
    subtitle: 'Golden Dusk',
    distanceStart: 480,
    skyTop: '#4a2852',
    skyMid: '#b84b44',
    skyBottom: '#f5a953',
    sunColor: '#ffd166',
    sunGlow: 'rgba(255, 145, 77, 0.45)',
    isNight: false,
    hasRain: false,
    hasFireflies: true,
    hasPollen: false,
    mountainFar: '#6e3447',
    mountainMid: '#4f2433',
    foliageBack: '#3b1d28',
    foliageFront: '#29141d',
    groundTop: '#945b2c',
    groundEdge: '#6b3e1c',
    groundBody: '#3d2219',
    accentPlant: '#d48633',
    cloudColor: 'rgba(255, 191, 138, 0.65)',
    trunkColor: '#40211c',
    stoneStyle: false,
  },
  {
    id: 'monsoon',
    name: 'Monsoon Night',
    subtitle: 'Moonlit Rain',
    distanceStart: 720,
    skyTop: '#0b1829',
    skyMid: '#18304d',
    skyBottom: '#2b526e',
    sunColor: '#eef6ff',
    sunGlow: 'rgba(186, 224, 255, 0.30)',
    isNight: true,
    hasRain: true,
    hasFireflies: true,
    hasPollen: false,
    mountainFar: '#162f42',
    mountainMid: '#112633',
    foliageBack: '#0e2426',
    foliageFront: '#091a19',
    groundTop: '#245e47',
    groundEdge: '#174031',
    groundBody: '#1e2426',
    accentPlant: '#3da87e',
    cloudColor: 'rgba(92, 122, 150, 0.55)',
    trunkColor: '#1a2426',
    stoneStyle: true,
  },
];

export function getBiomeIndex(id: BiomeId): number {
  const idx = BIOMES.findIndex((b) => b.id === id);
  return idx >= 0 ? idx : 0;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function lerpColor(hexA: string, hexB: string, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * clamped);
  const g = Math.round(g1 + (g2 - g1) * clamped);
  const b = Math.round(b1 + (b2 - b1) * clamped);
  return `rgb(${r}, ${g}, ${b})`;
}

export interface BlendedBiome {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  sunColor: string;
  mountainFar: string;
  mountainMid: string;
  foliageBack: string;
  foliageFront: string;
  groundTop: string;
  groundEdge: string;
  groundBody: string;
  accentPlant: string;
  trunkColor: string;
  from: BiomePalette;
  to: BiomePalette;
  blend: number;
}

export function blendBiomes(a: BiomePalette, b: BiomePalette, t: number): BlendedBiome {
  const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  return {
    skyTop: lerpColor(a.skyTop, b.skyTop, e),
    skyMid: lerpColor(a.skyMid, b.skyMid, e),
    skyBottom: lerpColor(a.skyBottom, b.skyBottom, e),
    sunColor: lerpColor(a.sunColor, b.sunColor, e),
    mountainFar: lerpColor(a.mountainFar, b.mountainFar, e),
    mountainMid: lerpColor(a.mountainMid, b.mountainMid, e),
    foliageBack: lerpColor(a.foliageBack, b.foliageBack, e),
    foliageFront: lerpColor(a.foliageFront, b.foliageFront, e),
    groundTop: lerpColor(a.groundTop, b.groundTop, e),
    groundEdge: lerpColor(a.groundEdge, b.groundEdge, e),
    groundBody: lerpColor(a.groundBody, b.groundBody, e),
    accentPlant: lerpColor(a.accentPlant, b.accentPlant, e),
    trunkColor: lerpColor(a.trunkColor, b.trunkColor, e),
    from: a,
    to: b,
    blend: e,
  };
}
