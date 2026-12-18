import * as THREE from 'three';
import { ClothPreset } from './types';

const BALL_COLORS: Record<number, string> = {
  1: '#EAB308', // Yellow
  2: '#1D4ED8', // Blue
  3: '#DC2626', // Red
  4: '#6D28D9', // Purple
  5: '#EA580C', // Orange
  6: '#15803D', // Green
  7: '#7F1D1D', // Maroon
  8: '#14161A', // Black
  9: '#EAB308',
  10: '#1D4ED8',
  11: '#DC2626',
  12: '#6D28D9',
  13: '#EA580C',
  14: '#15803D',
  15: '#7F1D1D',
};

export const CLOTH_PALETTES: Record<
  ClothPreset,
  { base: string; dark: string; accent: string; label: string }
> = {
  emerald: {
    base: '#166343',
    dark: '#0E4830',
    accent: '#23825B',
    label: '经典祖母绿',
  },
  sapphire: {
    base: '#164E82',
    dark: '#0E3760',
    accent: '#2269AC',
    label: '锦标赛星蓝',
  },
  burgundy: {
    base: '#6F1E2E',
    dark: '#4D121E',
    accent: '#8E2A3D',
    label: '酒红复古绒',
  },
};

export function createFeltTexture(
  preset: ClothPreset,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const palette = CLOTH_PALETTES[preset];
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Base cloth radial shading (slightly brighter under overhead lamps)
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 40, w * 0.5, h * 0.5, w * 0.58);
  grad.addColorStop(0, palette.accent);
  grad.addColorStop(0.55, palette.base);
  grad.addColorStop(1, palette.dark);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle cushion overhang ambient occlusion along all 4 rails & pocket recesses
  const aoEdge = 28;
  const topAO = ctx.createLinearGradient(0, 0, 0, aoEdge);
  topAO.addColorStop(0, 'rgba(0,0,0,0.42)');
  topAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = topAO;
  ctx.fillRect(0, 0, w, aoEdge);

  const botAO = ctx.createLinearGradient(0, h, 0, h - aoEdge);
  botAO.addColorStop(0, 'rgba(0,0,0,0.42)');
  botAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = botAO;
  ctx.fillRect(0, h - aoEdge, w, aoEdge);

  const leftAO = ctx.createLinearGradient(0, 0, aoEdge, 0);
  leftAO.addColorStop(0, 'rgba(0,0,0,0.42)');
  leftAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = leftAO;
  ctx.fillRect(0, 0, aoEdge, h);

  const rightAO = ctx.createLinearGradient(w, 0, w - aoEdge, 0);
  rightAO.addColorStop(0, 'rgba(0,0,0,0.42)');
  rightAO.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rightAO;
  ctx.fillRect(w - aoEdge, 0, aoEdge, h);

  // Subtle worsted wool weave & fiber grain
  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let y = 0; y < h; y += 3) {
    ctx.fillRect(0, y, w, 1);
  }
  ctx.fillStyle = 'rgba(0,0,0,0.03)';
  for (let x = 0; x < w; x += 3) {
    ctx.fillRect(x, 0, 1, h);
  }
  for (let i = 0; i < 7500; i++) {
    const rx = Math.random() * w;
    const ry = Math.random() * h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.024)' : 'rgba(0,0,0,0.032)';
    ctx.fillRect(rx, ry, 2, 2);
  }

  // Head string (break line at 25% of table length = x = -0.635m)
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(w * 0.25, 10);
  ctx.lineTo(w * 0.25, h - 10);
  ctx.stroke();

  // Head spot, center spot, foot spot
  const spots = [w * 0.25, w * 0.5, w * 0.75];
  spots.forEach((sx, i) => {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.36)';
    ctx.beginPath();
    ctx.arc(sx, h * 0.5, i === 1 ? 3 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createFeltBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  for (let y = 0; y < size; y += 2) {
    ctx.fillStyle = y % 4 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let i = 0; i < 4200; i++) {
    const rx = Math.random() * size;
    const ry = Math.random() * size;
    const v = 100 + Math.floor(Math.random() * 56);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(rx, ry, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 7);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#3B1E13';
  ctx.fillRect(0, 0, w, h);

  // Rich mahogany wood streaks
  for (let y = 0; y < h; y++) {
    const wave = Math.sin(y * 0.09) * 14 + Math.cos(y * 0.03) * 8;
    const tone = Math.sin(y * 0.22 + wave * 0.05) * 0.5 + 0.5;
    const r = Math.round(48 + tone * 38);
    const g = Math.round(21 + tone * 18);
    const b = Math.round(12 + tone * 10);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.fillRect(0, y, w, 1);
  }

  for (let i = 0; i < 48; i++) {
    ctx.strokeStyle = 'rgba(18, 7, 4, 0.3)';
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    const y0 = Math.random() * h;
    ctx.moveTo(0, y0);
    ctx.bezierCurveTo(w * 0.33, y0 + (Math.random() - 0.5) * 14, w * 0.66, y0 + (Math.random() - 0.5) * 14, w, y0);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createWoodRoughnessTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  for (let y = 0; y < h; y++) {
    const tone = Math.sin(y * 0.35) * 0.5 + 0.5;
    const v = Math.round(52 + tone * 34);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0D1013';
  ctx.fillRect(0, 0, size, size);

  const plankW = 128;
  const plankH = 64;
  for (let y = 0; y < size; y += plankH) {
    const offset = ((y / plankH) % 2) * (plankW / 2);
    for (let x = -plankW; x < size + plankW; x += plankW) {
      const shade = 18 + Math.floor(Math.random() * 11);
      ctx.fillStyle = `rgb(${shade + 4}, ${shade + 2}, ${shade + 3})`;
      ctx.fillRect(x + offset + 1, y + 1, plankW - 2, plankH - 2);
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(x + offset + 2, y + 2, plankW - 4, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createBallTexture(id: number, maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  if (id === 0) {
    // Ivory cue ball with 6 subtle red spin calibration dots
    ctx.fillStyle = '#F6F3EA';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#C82333';
    const dots = [
      [w * 0.25, h * 0.5],
      [w * 0.75, h * 0.5],
      [w * 0.5, h * 0.5],
      [w * 0.0, h * 0.5],
      [w * 0.5, h * 0.16],
      [w * 0.5, h * 0.84],
    ];
    dots.forEach(([dx, dy]) => {
      ctx.beginPath();
      ctx.arc(dx, dy, 10, 0, Math.PI * 2);
      ctx.fill();
    });
  } else {
    const color = BALL_COLORS[id] || '#333333';
    const isStripe = id >= 9;

    if (isStripe) {
      ctx.fillStyle = '#F5F2E9';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = color;
      ctx.fillRect(0, h * 0.24, w, h * 0.52);
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(0, 0, w, h);
    }

    // Two opposing white number circles along the equator
    const centers = [w * 0.25, w * 0.75];
    centers.forEach((cx) => {
      ctx.fillStyle = '#FAF8F2';
      ctx.beginPath();
      ctx.arc(cx, h * 0.5, 42, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(0,0,0,0.12)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#14161A';
      ctx.font = 'bold 42px Outfit, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(id), cx, h * 0.5 + 2);
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich two-stage contact AO: tight dark umbra core + soft wide penumbra
  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.86)');
  grad.addColorStop(0.26, 'rgba(0, 0, 0, 0.58)');
  grad.addColorStop(0.62, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createLightBeamTexture(): THREE.CanvasTexture {
  const w = 64;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.55)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.2)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createImpactRingTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, size * 0.22, cx, cx, size * 0.49);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
  grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.85)');
  grad.addColorStop(0.82, 'rgba(255, 255, 255, 0.28)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export function createParticleDotTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 0, cx, cx, size * 0.5);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.3, 'rgba(255, 255, 255, 0.9)');
  grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.35)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
