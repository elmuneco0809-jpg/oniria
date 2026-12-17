import type {
  CartoonLightingMood,
  CartoonPropKind,
  CartoonPropState,
  CartoonSceneId,
} from './types';

export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const DEFAULT_GROUND_Y = 602;

export interface CartoonSceneSeat {
  id: string;
  label: string;
  x: number; // world X
  groundY: number; // floor Y where actor feet touch
  seatHeight: number; // px above groundY where seat cushion/wood top sits
  width: number;
  kind: 'banco_madera' | 'silla' | 'sillon' | 'banca' | 'cama';
}

export interface CartoonSceneSpec {
  id: CartoonSceneId;
  label: string;
  description: string;
  groundY: number;
  /** Eye-level line used for 2.5D depth: an actor standing at y scales by (y - horizonY) / (groundY - horizonY). */
  horizonY: number;
  /** Where the back wall (or far ground) meets the walkable floor. */
  wallBaseY: number;
  defaultMood: CartoonLightingMood;
  seats: CartoonSceneSeat[];
  counterTopY?: number;
  counterXRange?: [number, number];
}

export const CARTOON_SCENE_SPECS: Record<CartoonSceneId, CartoonSceneSpec> = {
  restaurante: {
    id: 'restaurante',
    label: 'Restaurante ilustrado',
    description: 'Salón cálido con barra de madera, ventanal nocturno, lámparas colgantes y bancos.',
    groundY: 602,
    horizonY: 340,
    wallBaseY: 560,
    defaultMood: 'calido_restaurante',
    counterTopY: 468,
    counterXRange: [110, 1170],
    seats: [
      { id: 'banco_1', label: 'Banco izquierdo', x: 375, groundY: 602, seatHeight: 68, width: 64, kind: 'banco_madera' },
      { id: 'banco_2', label: 'Banco central', x: 525, groundY: 602, seatHeight: 68, width: 64, kind: 'banco_madera' },
      { id: 'banco_3', label: 'Banco derecho', x: 675, groundY: 602, seatHeight: 68, width: 64, kind: 'banco_madera' },
    ],
  },
  habitacion: {
    id: 'habitacion',
    label: 'Habitación onírica',
    description: 'Dormitorio íntimo con ventanal nocturno, lámpara de mesa, estantería y cama.',
    groundY: 602,
    horizonY: 340,
    wallBaseY: 560,
    defaultMood: 'noche_onirica',
    seats: [
      { id: 'cama_borde', label: 'Borde de cama', x: 360, groundY: 602, seatHeight: 64, width: 140, kind: 'cama' },
      { id: 'silla_escritorio', label: 'Silla', x: 860, groundY: 602, seatHeight: 66, width: 64, kind: 'silla' },
    ],
  },
  sala: {
    id: 'sala',
    label: 'Sala iluminada',
    description: 'Estancia acogedora con sillón amplio, cuadros enmarcados, lámpara de pie y ventanal.',
    groundY: 602,
    horizonY: 340,
    wallBaseY: 560,
    defaultMood: 'atardecer_dorado',
    seats: [
      { id: 'sillon_izq', label: 'Sillón izquierdo', x: 420, groundY: 602, seatHeight: 62, width: 110, kind: 'sillon' },
      { id: 'sillon_der', label: 'Sillón derecho', x: 560, groundY: 602, seatHeight: 62, width: 110, kind: 'sillon' },
    ],
  },
  cocina: {
    id: 'cocina',
    label: 'Cocina luminosa',
    description: 'Cocina con alacenas, mosaico claro, mesa central y luz de mañana.',
    groundY: 602,
    horizonY: 340,
    wallBaseY: 560,
    defaultMood: 'amanecer_suave',
    seats: [
      { id: 'silla_cocina_1', label: 'Silla izquierda', x: 430, groundY: 602, seatHeight: 66, width: 60, kind: 'silla' },
      { id: 'silla_cocina_2', label: 'Silla derecha', x: 640, groundY: 602, seatHeight: 66, width: 60, kind: 'silla' },
    ],
  },
  corredor: {
    id: 'corredor',
    label: 'Corredor profundo',
    description: 'Pasillo cinematográfico con puertas espaciadas, molduras y focos cálidos.',
    groundY: 604,
    horizonY: 340,
    wallBaseY: 562,
    defaultMood: 'penumbra_azul',
    seats: [
      { id: 'banca_pasillo', label: 'Banca lateral', x: 450, groundY: 604, seatHeight: 62, width: 110, kind: 'banca' },
    ],
  },
  patio: {
    id: 'patio',
    label: 'Patio al anochecer',
    description: 'Patio empedrado con plantas en maceta, barda cálida y guirnalda de luces.',
    groundY: 602,
    horizonY: 340,
    wallBaseY: 554,
    defaultMood: 'atardecer_dorado',
    seats: [
      { id: 'banca_patio_1', label: 'Banca izquierda', x: 410, groundY: 602, seatHeight: 62, width: 100, kind: 'banca' },
      { id: 'banca_patio_2', label: 'Banca derecha', x: 540, groundY: 602, seatHeight: 62, width: 100, kind: 'banca' },
    ],
  },
  calle: {
    id: 'calle',
    label: 'Calle urbana nocturna',
    description: 'Banqueta ilustrada con faroles encendidos, siluetas de edificios y reflejos suaves.',
    groundY: 604,
    horizonY: 340,
    wallBaseY: 556,
    defaultMood: 'noche_onirica',
    seats: [
      { id: 'banca_calle', label: 'Banca de parque', x: 460, groundY: 604, seatHeight: 62, width: 130, kind: 'banca' },
    ],
  },
  naturaleza: {
    id: 'naturaleza',
    label: 'Claro de bosque',
    description: 'Sendero entre árboles estilizados, colinas en neblina y cielo crepuscular.',
    groundY: 602,
    horizonY: 340,
    wallBaseY: 554,
    defaultMood: 'amanecer_suave',
    seats: [
      { id: 'tronco_1', label: 'Tronco caído', x: 460, groundY: 602, seatHeight: 56, width: 120, kind: 'banca' },
    ],
  },
};

export function getSceneSpec(sceneId: CartoonSceneId): CartoonSceneSpec {
  return CARTOON_SCENE_SPECS[sceneId] ?? CARTOON_SCENE_SPECS.restaurante;
}

export function getSceneSeat(sceneId: CartoonSceneId, seatId?: string | null): CartoonSceneSeat | null {
  if (!seatId) return null;
  const spec = getSceneSpec(sceneId);
  return spec.seats.find((s) => s.id === seatId) ?? null;
}

/** Depth scale for something standing on the floor at stage Y (1 = reference plane at groundY). */
export function depthScaleAt(sceneId: CartoonSceneId, y: number): number {
  const spec = getSceneSpec(sceneId);
  const span = Math.max(40, spec.groundY - spec.horizonY);
  const s = (y - spec.horizonY) / span;
  return Math.max(0.55, Math.min(1.55, s));
}

/** Parallax factor of the back wall / far ground plane. */
export function wallParallax(sceneId: CartoonSceneId): number {
  const spec = getSceneSpec(sceneId);
  return depthScaleAt(sceneId, spec.wallBaseY);
}

/** Horizontal shift that places something at parallax `p` relative to the reference plane. */
export function parallaxShift(cameraFocusX: number, p: number): number {
  return (cameraFocusX - STAGE_WIDTH * 0.5) * (1 - p);
}

// ============================================================================
// MOOD PALETTES
// ============================================================================

interface MoodColors {
  skyTop: string;
  skyBottom: string;
  wallTop: string;
  wallBottom: string;
  floorTop: string;
  floorBottom: string;
  lampGlow: string;
  ambientOverlay: string;
  vignetteColor: string;
}

function getMoodColors(mood: CartoonLightingMood): MoodColors {
  switch (mood) {
    case 'calido_restaurante':
      return {
        skyTop: '#161b33',
        skyBottom: '#2d375c',
        wallTop: '#efe4d0',
        wallBottom: '#d8c5a8',
        floorTop: '#dcd6cb',
        floorBottom: '#b8aea0',
        lampGlow: 'rgba(255, 214, 138, 0.34)',
        ambientOverlay: 'rgba(255, 198, 120, 0.07)',
        vignetteColor: 'rgba(18, 13, 28, 0.42)',
      };
    case 'noche_onirica':
      return {
        skyTop: '#080c1d',
        skyBottom: '#1c264a',
        wallTop: '#242c4a',
        wallBottom: '#181e36',
        floorTop: '#1f253d',
        floorBottom: '#121629',
        lampGlow: 'rgba(130, 195, 255, 0.28)',
        ambientOverlay: 'rgba(92, 132, 230, 0.12)',
        vignetteColor: 'rgba(6, 8, 20, 0.56)',
      };
    case 'amanecer_suave':
      return {
        skyTop: '#4c5787',
        skyBottom: '#f2b79f',
        wallTop: '#f3e7dc',
        wallBottom: '#dfc7ba',
        floorTop: '#d7cbc2',
        floorBottom: '#b2a39b',
        lampGlow: 'rgba(255, 210, 178, 0.28)',
        ambientOverlay: 'rgba(255, 196, 170, 0.08)',
        vignetteColor: 'rgba(30, 20, 38, 0.32)',
      };
    case 'atardecer_dorado':
      return {
        skyTop: '#2c254a',
        skyBottom: '#e3845d',
        wallTop: '#ebd5bc',
        wallBottom: '#cfa885',
        floorTop: '#c4ab93',
        floorBottom: '#937863',
        lampGlow: 'rgba(255, 178, 92, 0.36)',
        ambientOverlay: 'rgba(245, 148, 78, 0.11)',
        vignetteColor: 'rgba(26, 14, 28, 0.45)',
      };
    case 'penumbra_azul':
      return {
        skyTop: '#0c1226',
        skyBottom: '#213154',
        wallTop: '#2b3650',
        wallBottom: '#1c243a',
        floorTop: '#222b42',
        floorBottom: '#151b2d',
        lampGlow: 'rgba(164, 212, 255, 0.25)',
        ambientOverlay: 'rgba(64, 108, 188, 0.14)',
        vignetteColor: 'rgba(8, 11, 24, 0.58)',
      };
    default: // luz_dia
      return {
        skyTop: '#64a2d9',
        skyBottom: '#c9e4f5',
        wallTop: '#f5f1e8',
        wallBottom: '#dfd9cc',
        floorTop: '#d9d4c9',
        floorBottom: '#b7b0a4',
        lampGlow: 'rgba(255, 246, 214, 0.24)',
        ambientOverlay: 'rgba(255, 248, 224, 0.04)',
        vignetteColor: 'rgba(22, 24, 38, 0.25)',
      };
  }
}

// ============================================================================
// OFFSCREEN STATIC LAYER CACHE (Smooth iPhone/Safari Performance!)
// ============================================================================

export class SceneLayerCache {
  private cache = new Map<string, HTMLCanvasElement>();

  /**
   * Returns a cached offscreen layer. `resolution` < 1 renders the layer smaller so that, once
   * scaled up on screen, it reads as out of focus — the cheap depth-of-field that also works in
   * Safari on iPhone (where `ctx.filter = 'blur()'` is not available).
   */
  getOrCreate(
    key: string,
    width: number,
    height: number,
    drawFn: (ctx: CanvasRenderingContext2D) => void,
    resolution = 1
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const fullKey = `${key}@${resolution.toFixed(2)}`;
    const existing = this.cache.get(fullKey);
    if (existing) {
      // refresh LRU order
      this.cache.delete(fullKey);
      this.cache.set(fullKey, existing);
      return existing;
    }

    // Limit cache size to prevent memory bloat on iPhone 11
    while (this.cache.size > 14) {
      const oldestKey = this.cache.keys().next().value;
      if (!oldestKey) break;
      const old = this.cache.get(oldestKey);
      if (old) {
        old.width = 1;
        old.height = 1;
      }
      this.cache.delete(oldestKey);
    }

    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(width * resolution));
    off.height = Math.max(1, Math.round(height * resolution));
    const ctx = off.getContext('2d');
    if (!ctx) return null;
    ctx.scale(resolution, resolution);
    drawFn(ctx);
    this.cache.set(fullKey, off);
    return off;
  }

  clear(): void {
    for (const c of this.cache.values()) {
      c.width = 1;
      c.height = 1;
    }
    this.cache.clear();
  }
}

// ============================================================================
// LAYER 1 & 2: FAR BACKGROUND & MID ARCHITECTURE
// ============================================================================

function drawFarLayer(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood
): void {
  const c = getMoodColors(mood);
  const skyGrad = ctx.createLinearGradient(0, 0, 0, STAGE_HEIGHT);
  skyGrad.addColorStop(0, c.skyTop);
  skyGrad.addColorStop(1, c.skyBottom);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

  // Subtle illustrated moon / clouds / distant city silhouettes visible through windows or exteriors
  const isNight = mood === 'noche_onirica' || mood === 'penumbra_azul' || mood === 'calido_restaurante';
  if (isNight) {
    // Soft glowing crescent/full moon + scattered star specks
    ctx.fillStyle = 'rgba(255, 246, 214, 0.85)';
    ctx.beginPath();
    ctx.arc(980, 128, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 246, 214, 0.12)';
    ctx.beginPath();
    ctx.arc(980, 128, 66, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(232, 240, 255, 0.65)';
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 197 + 43) % 1240) + 20;
      const sy = ((i * 89 + 21) % 240) + 18;
      const sr = (i % 3 === 0 ? 1.8 : 1.1);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Painterly layered clouds
    ctx.fillStyle = 'rgba(255, 250, 244, 0.36)';
    for (const [cx, cy, rw, rh] of [
      [260, 130, 120, 32],
      [680, 108, 150, 36],
      [1040, 154, 110, 28],
    ]) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, rw, rh, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - rw * 0.45, cy + 8, rw * 0.55, rh * 0.72, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + rw * 0.48, cy + 6, rw * 0.5, rh * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Distant horizon silhouettes (city skyline for urban/restaurant/room, rolling hills for nature/patio)
  if (sceneId === 'naturaleza' || sceneId === 'patio') {
    ctx.fillStyle = isNight ? '#152038' : '#4a647a';
    ctx.beginPath();
    ctx.moveTo(0, 440);
    ctx.quadraticCurveTo(280, 310, 620, 385);
    ctx.quadraticCurveTo(960, 455, 1280, 330);
    ctx.lineTo(1280, 720);
    ctx.lineTo(0, 720);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = isNight ? '#11162b' : '#485a78';
    const buildings = [
      [40, 250, 95, 240],
      [148, 200, 110, 290],
      [280, 270, 88, 220],
      [410, 185, 125, 305],
      [560, 240, 96, 250],
      [710, 210, 130, 280],
      [880, 255, 105, 235],
      [1010, 195, 115, 295],
      [1150, 245, 100, 245],
    ];
    for (const [bx, by, bw, bh] of buildings) {
      ctx.fillRect(bx, by, bw, bh);
      if (isNight) {
        ctx.fillStyle = 'rgba(255, 216, 132, 0.34)';
        for (let wy = by + 22; wy < by + bh - 40; wy += 28) {
          for (let wx = bx + 16; wx < bx + bw - 18; wx += 24) {
            if ((wx + wy) % 3 !== 0) {
              ctx.fillRect(wx, wy, 10, 14);
            }
          }
        }
        ctx.fillStyle = '#11162b';
      }
    }
  }

  // Atmospheric perspective: far planes fade toward the mood's fog color
  ctx.fillStyle = withFog(mood, 0.32);
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
}

function drawMidLayer(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood
): void {
  const c = getMoodColors(mood);
  const spec = getSceneSpec(sceneId);
  const groundY = spec.groundY;
  // Backgrounds never use the characters' black ink: softer, translucent lines keep sets behind actors.
  const ink = 'rgba(36, 29, 49, 0.5)';

  const isInterior =
    sceneId === 'restaurante' ||
    sceneId === 'habitacion' ||
    sceneId === 'sala' ||
    sceneId === 'cocina' ||
    sceneId === 'corredor';

  if (isInterior) {
    // Rich painted interior back wall with subtle warm vertical gradient
    const wallGrad = ctx.createLinearGradient(0, 0, 0, groundY - 40);
    wallGrad.addColorStop(0, c.wallTop);
    wallGrad.addColorStop(1, c.wallBottom);
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, STAGE_WIDTH, groundY - 42);

    // Subtle wainscot / molding trim band
    ctx.fillStyle = 'rgba(42, 30, 48, 0.08)';
    ctx.fillRect(0, groundY - 196, STAGE_WIDTH, 154);
    ctx.strokeStyle = 'rgba(42, 30, 48, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, groundY - 196);
    ctx.lineTo(STAGE_WIDTH, groundY - 196);
    ctx.stroke();

    // Baseboard trim
    ctx.fillStyle = '#735847';
    ctx.fillRect(0, groundY - 58, STAGE_WIDTH, 16);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-2, groundY - 58, STAGE_WIDTH + 4, 16);

    // (The walkable floor is drawn per frame in perspective by drawFloorLayer.)

    // Scene-specific architectural storytelling details!
    if (sceneId === 'restaurante') {
      // 1. Panoramic night window on the left showing the far night city skyline!
      ctx.clearRect(84, 118, 355, 215);
      // Warm window frame & mullions
      ctx.strokeStyle = '#5c4132';
      ctx.lineWidth = 10;
      ctx.strokeRect(84, 118, 355, 215);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(202, 118);
      ctx.lineTo(202, 333);
      ctx.moveTo(320, 118);
      ctx.lineTo(320, 333);
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.strokeRect(79, 113, 365, 225);

      // Glass diagonal specular reflections
      ctx.fillStyle = 'rgba(255, 245, 220, 0.08)';
      ctx.beginPath();
      ctx.moveTo(105, 123);
      ctx.lineTo(155, 123);
      ctx.lineTo(118, 328);
      ctx.lineTo(88, 328);
      ctx.closePath();
      ctx.fill();

      // 2. Illustrated menu board & framed culinary art in the center-back
      ctx.fillStyle = '#26303d';
      ctx.strokeStyle = '#6c4d38';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(496, 126, 260, 146, 8);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(493, 123, 266, 152);
      // Stylized chalk lines & little food icon on menu board
      ctx.fillStyle = '#f4ebd7';
      ctx.fillRect(524, 152, 112, 7);
      ctx.fillStyle = 'rgba(244, 235, 215, 0.65)';
      ctx.fillRect(524, 174, 165, 4);
      ctx.fillRect(524, 192, 142, 4);
      ctx.fillRect(524, 210, 178, 4);
      ctx.fillRect(524, 228, 126, 4);
      // Little illustrated golden lantern icon on menu
      ctx.fillStyle = '#f2b857';
      ctx.beginPath();
      ctx.arc(718, 176, 16, 0, Math.PI * 2);
      ctx.fill();

      // 3. Kitchen pass-through door on the right (where Chef Haneul emerges!)
      ctx.fillStyle = '#8b654c';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(968, 164, 174, 386, [10, 10, 0, 0]);
      ctx.fill();
      ctx.stroke();
      // Swinging kitchen door inner panel + round porthole glass
      ctx.fillStyle = '#a3785b';
      ctx.fillRect(982, 180, 146, 366);
      ctx.strokeRect(982, 180, 146, 366);
      ctx.fillStyle = '#f7e6c4';
      ctx.beginPath();
      ctx.arc(1055, 266, 32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Stainless kickplate & handle
      ctx.fillStyle = '#b9c0cc';
      ctx.fillRect(984, 488, 142, 56);
      ctx.fillRect(994, 358, 10, 46);
      ctx.strokeRect(994, 358, 10, 46);

      // 4. Warm wooden serving counter running along back mid-ground
      const barY = 420;
      ctx.fillStyle = '#6f4c36';
      ctx.fillRect(90, barY, 825, 134);
      // Vertical wood slats texture
      ctx.strokeStyle = 'rgba(28, 18, 14, 0.28)';
      ctx.lineWidth = 1.5;
      for (let sx = 120; sx < 910; sx += 36) {
        ctx.beginPath();
        ctx.moveTo(sx, barY + 14);
        ctx.lineTo(sx, barY + 132);
        ctx.stroke();
      }
      // Polished warm counter top slab
      ctx.fillStyle = '#b6855c';
      ctx.beginPath();
      ctx.roundRect(78, barY - 12, 850, 22, 6);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.stroke();
      // Subtle counter highlight edge
      ctx.fillStyle = 'rgba(255, 240, 210, 0.32)';
      ctx.fillRect(86, barY - 9, 834, 5);

      // Small condiment jars & ceramic cup on counter
      for (const [jx, jc] of [
        [240, '#c84b3c'],
        [264, '#e7d8c2'],
        [780, '#4f7a68'],
      ] as const) {
        ctx.fillStyle = jc;
        ctx.beginPath();
        ctx.roundRect(jx, barY - 34, 16, 22, 4);
        ctx.fill();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      // 5. Three warm hanging pendant lamps across ceiling
      for (const lx of [280, 560, 840]) {
        ctx.strokeStyle = '#2d2430';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, 88);
        ctx.stroke();

        // Lamp shade
        ctx.fillStyle = '#382c3f';
        ctx.beginPath();
        ctx.moveTo(lx - 10, 84);
        ctx.lineTo(lx + 10, 84);
        ctx.lineTo(lx + 36, 114);
        ctx.lineTo(lx - 36, 114);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Warm bulb glow
        ctx.fillStyle = '#ffe9ad';
        ctx.beginPath();
        ctx.arc(lx, 116, 11, 0, Math.PI);
        ctx.fill();
      }
    } else if (sceneId === 'habitacion') {
      // Night window + curtains + wooden bed + bookshelf
      ctx.clearRect(520, 110, 240, 210);
      ctx.strokeStyle = '#473d5e';
      ctx.lineWidth = 8;
      ctx.strokeRect(520, 110, 240, 210);
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(640, 110);
      ctx.lineTo(640, 320);
      ctx.moveTo(520, 215);
      ctx.lineTo(760, 215);
      ctx.stroke();

      // Draped curtains
      ctx.fillStyle = '#4e3f6e';
      ctx.beginPath();
      ctx.roundRect(496, 102, 42, 260, 8);
      ctx.roundRect(742, 102, 42, 260, 8);
      ctx.fill();
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Bookshelf on right
      ctx.fillStyle = '#5a4236';
      ctx.fillRect(940, 180, 180, 364);
      ctx.strokeRect(940, 180, 180, 364);
      for (let sy = 240; sy < 520; sy += 64) {
        ctx.fillStyle = '#3f2e25';
        ctx.fillRect(952, sy, 156, 10);
        // Colorful book spines
        const colors = ['#7c5cbf', '#3c8e7c', '#c96f55', '#d4a652', '#4c75a8'];
        for (let b = 0; b < 6; b++) {
          ctx.fillStyle = colors[(b + sy) % colors.length];
          ctx.fillRect(960 + b * 22, sy - 42 + (b % 2) * 6, 16, 42 - (b % 2) * 6);
        }
      }
    } else if (sceneId === 'sala') {
      // Framed art + window + floor lamp
      ctx.clearRect(860, 120, 260, 230);
      ctx.strokeStyle = '#6b4f3d';
      ctx.lineWidth = 8;
      ctx.strokeRect(860, 120, 260, 230);

      // Framed paintings
      for (const [px, py, pw, ph, fill] of [
        [200, 150, 130, 100, '#44637a'],
        [365, 135, 160, 125, '#6a4c78'],
        [560, 155, 120, 95, '#4c7a69'],
      ] as const) {
        ctx.fillStyle = fill;
        ctx.strokeStyle = '#6c503c';
        ctx.lineWidth = 6;
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeRect(px, py, pw, ph);
      }
    } else if (sceneId === 'cocina') {
      // Upper cabinets + backsplash tile + range hood
      ctx.fillStyle = '#e7dfd0';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      for (let x = 110; x < 980; x += 170) {
        ctx.fillRect(x, 120, 154, 150);
        ctx.strokeRect(x, 120, 154, 150);
        ctx.fillStyle = '#7e6352';
        ctx.fillRect(x + 128, 224, 8, 28);
        ctx.fillStyle = '#e7dfd0';
      }
      // Kitchen counter
      ctx.fillStyle = '#c8bfb0';
      ctx.fillRect(90, 412, 1040, 140);
      ctx.strokeRect(90, 412, 1040, 140);
    } else if (sceneId === 'corredor') {
      // Rhythmic corridor doors + architectural pilasters
      for (const dx of [160, 540, 920]) {
        ctx.fillStyle = '#3b4560';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(dx, 174, 162, 372, [8, 8, 0, 0]);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#e5bd6c';
        ctx.beginPath();
        ctx.arc(dx + 136, 372, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // EXTERIOR SCENES: patio, calle, naturaleza (ground plane is drawn per frame by drawFloorLayer)
    if (sceneId === 'patio') {
      // Warm adobe garden wall + string lights + potted plants
      ctx.fillStyle = '#c99c7c';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.fillRect(0, 320, STAGE_WIDTH, groundY - 368);
      ctx.strokeRect(-2, 320, STAGE_WIDTH + 4, groundY - 368);
      // Warm string lights catenary
      ctx.strokeStyle = '#30242d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 150);
      ctx.quadraticCurveTo(320, 225, 640, 160);
      ctx.quadraticCurveTo(960, 225, 1280, 150);
      ctx.stroke();
      for (let x = 80; x < 1240; x += 110) {
        const y = 162 + Math.sin((x / 640) * Math.PI) * 34;
        ctx.fillStyle = '#ffdf8c';
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sceneId === 'calle') {
      // Street curb + illustrated glowing streetlamps
      ctx.fillStyle = '#50586e';
      ctx.fillRect(0, groundY - 62, STAGE_WIDTH, 16);
      for (const lx of [220, 660, 1080]) {
        ctx.fillStyle = '#1f2436';
        ctx.fillRect(lx - 5, 160, 10, groundY - 210);
        ctx.fillStyle = '#ffe5a3';
        ctx.beginPath();
        ctx.arc(lx, 156, 18, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (sceneId === 'naturaleza') {
      // Stylized layered pine/oak forest silhouettes
      for (const [tx, tw, th, shade] of [
        [130, 110, 340, '#274739'],
        [310, 95, 290, '#2e5442'],
        [890, 120, 355, '#254437'],
        [1090, 105, 310, '#2d5240'],
      ] as const) {
        ctx.fillStyle = '#4e392d';
        ctx.fillRect(tx - 12, groundY - 120, 24, 74);
        ctx.fillStyle = shade;
        ctx.beginPath();
        ctx.ellipse(tx, groundY - th * 0.62, tw * 0.65, th * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#182b24';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
}

// ============================================================================
// LAYER 3: INTERACTIVE SEATS & FURNITURE (Drawn in world plane)
// ============================================================================

export function drawSceneSeats(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  cameraFocusX = STAGE_WIDTH * 0.5
): void {
  const spec = getSceneSpec(sceneId);
  const ink = 'rgba(27, 23, 20, 0.72)';

  for (const seat of spec.seats) {
    const topY = seat.groundY - seat.seatHeight;
    const depth = depthScaleAt(sceneId, seat.groundY);
    ctx.save();
    // Seats live on the floor: same parallax/scale as an actor standing at their base
    ctx.translate(seat.x + parallaxShift(cameraFocusX, depth), seat.groundY);
    ctx.scale(depth, depth);
    ctx.translate(-seat.x, -seat.groundY);

    // Ground contact shadow under furniture
    ctx.fillStyle = 'rgba(18, 12, 28, 0.24)';
    ctx.beginPath();
    ctx.ellipse(seat.x, seat.groundY + 2, seat.width * 0.58, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (seat.kind === 'banco_madera') {
      // Crisp illustrated wooden diner stool (4 tapered legs + footrest rung + rounded wooden top)
      const hw = seat.width * 0.48;
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;

      // Back legs (darker)
      ctx.fillStyle = '#6b4730';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(seat.x + dir * (hw * 0.48), topY + 8);
        ctx.lineTo(seat.x + dir * (hw * 0.72), seat.groundY);
        ctx.lineTo(seat.x + dir * (hw * 0.56), seat.groundY);
        ctx.lineTo(seat.x + dir * (hw * 0.34), topY + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Cross footrest bar
      ctx.fillStyle = '#7c5338';
      ctx.fillRect(seat.x - hw * 0.62, seat.groundY - 22, hw * 1.24, 6);
      ctx.strokeRect(seat.x - hw * 0.62, seat.groundY - 22, hw * 1.24, 6);

      // Front legs (warmer wood tone)
      ctx.fillStyle = '#8f6243';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(seat.x + dir * (hw * 0.68), topY + 8);
        ctx.lineTo(seat.x + dir * (hw * 0.92), seat.groundY + 1);
        ctx.lineTo(seat.x + dir * (hw * 0.74), seat.groundY + 1);
        ctx.lineTo(seat.x + dir * (hw * 0.52), topY + 8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Sculpted rounded wood seat top
      ctx.fillStyle = '#c58f5f';
      ctx.beginPath();
      ctx.roundRect(seat.x - hw, topY - 4, hw * 2, 14, 6);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 240, 212, 0.35)';
      ctx.fillRect(seat.x - hw + 6, topY - 2, hw * 2 - 12, 3.5);
      ctx.stroke();
    } else if (seat.kind === 'silla') {
      const hw = seat.width * 0.48;
      ctx.fillStyle = '#7e563e';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.8;
      // Backrest
      ctx.beginPath();
      ctx.roundRect(seat.x - hw, topY - 58, 12, 62, 4);
      ctx.fill();
      ctx.stroke();
      // Legs
      ctx.fillRect(seat.x - hw + 2, topY + 6, 8, seat.seatHeight - 6);
      ctx.strokeRect(seat.x - hw + 2, topY + 6, 8, seat.seatHeight - 6);
      ctx.fillRect(seat.x + hw - 10, topY + 6, 8, seat.seatHeight - 6);
      ctx.strokeRect(seat.x + hw - 10, topY + 6, 8, seat.seatHeight - 6);
      // Seat cushion
      ctx.fillStyle = '#b48058';
      ctx.beginPath();
      ctx.roundRect(seat.x - hw, topY - 4, hw * 2, 13, 5);
      ctx.fill();
      ctx.stroke();
    } else if (seat.kind === 'sillon' || seat.kind === 'cama') {
      const hw = seat.width * 0.5;
      ctx.fillStyle = seat.kind === 'cama' ? '#584b7a' : '#4f6d6c';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(seat.x - hw, topY - 34, hw * 2, seat.seatHeight + 34, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = seat.kind === 'cama' ? '#8678ad' : '#6f9290';
      ctx.beginPath();
      ctx.roundRect(seat.x - hw + 6, topY - 4, hw * 2 - 12, 22, 7);
      ctx.fill();
      ctx.stroke();
    } else {
      // Wooden bench / log
      const hw = seat.width * 0.5;
      ctx.fillStyle = '#6c4d3a';
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.9;
      ctx.fillRect(seat.x - hw + 10, topY + 8, 10, seat.seatHeight - 8);
      ctx.fillRect(seat.x + hw - 20, topY + 8, 10, seat.seatHeight - 8);
      ctx.fillStyle = '#a37552';
      ctx.beginPath();
      ctx.roundRect(seat.x - hw, topY - 4, hw * 2, 15, 6);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

// ============================================================================
// INTERACTIVE ILLUSTRATED PROPS (Dish with Steam, Cup, Book, Lantern, Bag)
// ============================================================================

export function drawCartoonProp(
  ctx: CanvasRenderingContext2D,
  prop: CartoonPropState,
  time: number
): void {
  if (!prop.visible) return;
  const s = prop.scale ?? 1;
  const ink = '#1b1714';

  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.scale(s, s);

  const kind: CartoonPropKind = prop.kind;
  if (kind === 'plato_comida' || kind === 'plato_vacio') {
    // Contact shadow beneath plate
    ctx.fillStyle = 'rgba(20, 14, 30, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 24, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ceramic white dish with subtle cel rim
    ctx.fillStyle = '#f6f3ee';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.ellipse(0, 0, 26, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#c8c0d4';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -0.5, 19, 5.2, 0, 0, Math.PI * 2);
    ctx.stroke();

    if (kind === 'plato_comida') {
      // Illustrated warm savory dish / sushi rolls + garnish
      const rolls = [
        { x: -9, y: -3, c: '#e87a56' },
        { x: 0, y: -5, c: '#f2b857' },
        { x: 9, y: -3, c: '#e87a56' },
      ];
      for (const r of rolls) {
        ctx.fillStyle = '#faf7f0';
        ctx.strokeStyle = ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(r.x - 5.5, r.y - 6, 11, 9, 3);
        ctx.fill();
        ctx.stroke();
        // Nori wrap & filling top
        ctx.fillStyle = '#25332d';
        ctx.fillRect(r.x - 5, r.y - 2, 10, 4.5);
        ctx.fillStyle = r.c;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y - 5.2, 4.2, 2.2, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle animated warm steam wisps rising smoothly
      ctx.strokeStyle = 'rgba(255, 250, 240, 0.56)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let i = -1; i <= 1; i++) {
        const phase = time * 2.2 + i * 1.4;
        const sy = -14 - ((phase * 8) % 14);
        const sx = i * 8 + Math.sin(phase) * 3.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy + 9);
        ctx.quadraticCurveTo(sx + 4, sy + 4, sx - 2, sy);
        ctx.stroke();
      }
    }
  } else if (kind === 'taza') {
    ctx.fillStyle = '#e8dfd1';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-8, -14, 16, 15, [2, 2, 5, 5]);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(8, -7, 4.5, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.stroke();
  } else if (kind === 'libro') {
    ctx.fillStyle = '#5e468a';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-14, -10, 28, 12, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3ebd8';
    ctx.fillRect(-12, -4, 24, 4);
  } else if (kind === 'linterna') {
    ctx.fillStyle = '#3c455c';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-14, -6, 24, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 236, 158, 0.34)';
    ctx.beginPath();
    ctx.moveTo(10, -5);
    ctx.lineTo(72, -26);
    ctx.lineTo(72, 24);
    ctx.lineTo(10, 4);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'bolsa') {
    ctx.fillStyle = '#b9895d';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-12, -20, 24, 22, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -20, 6, Math.PI, 0);
    ctx.stroke();
  }

  ctx.restore();
}

// ============================================================================
// DEPTH HELPERS
// ============================================================================

const FOG: Record<CartoonLightingMood, [number, number, number]> = {
  calido_restaurante: [233, 207, 162],
  noche_onirica: [39, 48, 106],
  amanecer_suave: [241, 197, 184],
  atardecer_dorado: [231, 154, 111],
  luz_dia: [207, 228, 244],
  penumbra_azul: [31, 43, 77],
};

function withFog(mood: CartoonLightingMood, alpha: number): string {
  const [r, g, b] = FOG[mood] ?? FOG.calido_restaurante;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function isInteriorScene(sceneId: CartoonSceneId): boolean {
  return (
    sceneId === 'restaurante' ||
    sceneId === 'habitacion' ||
    sceneId === 'sala' ||
    sceneId === 'cocina' ||
    sceneId === 'corredor'
  );
}

interface FloorLook {
  near: string;
  far: string;
  line: string;
  rows: number;
  columns: number;
}

function floorLook(sceneId: CartoonSceneId, mood: CartoonLightingMood): FloorLook {
  const c = getMoodColors(mood);
  if (isInteriorScene(sceneId)) {
    return { near: c.floorBottom, far: c.floorTop, line: 'rgba(44, 34, 48, 0.16)', rows: 7, columns: 110 };
  }
  const night = mood === 'noche_onirica' || mood === 'penumbra_azul';
  if (sceneId === 'naturaleza') {
    return { near: night ? '#1a3328' : '#2f5a40', far: night ? '#2a4a3a' : '#4f7d58', line: 'rgba(16, 34, 24, 0.18)', rows: 0, columns: 0 };
  }
  if (sceneId === 'patio') {
    return { near: night ? '#4a3f3c' : '#7d6a5c', far: night ? '#61544e' : '#a08b7b', line: 'rgba(40, 28, 24, 0.2)', rows: 6, columns: 74 };
  }
  return { near: night ? '#1c2131' : '#3a4152', far: night ? '#323a52' : '#59627a', line: 'rgba(14, 18, 30, 0.28)', rows: 5, columns: 160 };
}

/**
 * Walkable floor drawn every frame in true perspective: rows bunch up toward the back wall and
 * the board lines converge on a vanishing point that follows the camera (real parallax: the
 * front of the floor slides faster than the back).
 */
export function drawFloorLayer(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood,
  cameraFocusX: number
): void {
  const spec = getSceneSpec(sceneId);
  const top = spec.wallBaseY - 2;
  const bottom = STAGE_HEIGHT + 60;
  const look = floorLook(sceneId, mood);
  const H = spec.horizonY;
  const span = spec.groundY - H;
  const sAt = (y: number) => (y - H) / span;
  const yAt = (s: number) => H + s * span;
  const left = -STAGE_WIDTH * 0.6;
  const right = STAGE_WIDTH * 1.6;

  const g = ctx.createLinearGradient(0, top, 0, STAGE_HEIGHT);
  g.addColorStop(0, look.far);
  g.addColorStop(1, look.near);
  ctx.fillStyle = g;
  ctx.fillRect(left, top, right - left, bottom - top);

  // Soft contact darkening where the floor meets the wall
  const cg = ctx.createLinearGradient(0, top, 0, top + 34);
  cg.addColorStop(0, 'rgba(20, 14, 28, 0.28)');
  cg.addColorStop(1, 'rgba(20, 14, 28, 0)');
  ctx.fillStyle = cg;
  ctx.fillRect(left, top, right - left, 34);

  ctx.save();
  ctx.strokeStyle = look.line;
  ctx.lineWidth = 1.5;
  const sTop = sAt(top);
  const sBottom = sAt(bottom);
  if (look.rows > 0) {
    // rows evenly spaced in world depth (z = 1 / s)
    const zTop = 1 / sTop;
    const zBottom = 1 / sBottom;
    for (let i = 1; i <= look.rows * 2; i++) {
      const z = zTop + ((zBottom - zTop) * i) / (look.rows * 2);
      const y = yAt(1 / z);
      if (y <= top || y >= bottom) continue;
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(right, y);
      ctx.stroke();
    }
  }
  if (look.columns > 0) {
    for (let x = -STAGE_WIDTH; x <= STAGE_WIDTH * 2; x += look.columns) {
      // x(s) = X·s + camX·(1 − s): straight line converging on the camera's vanishing point
      const x0 = x * sTop + cameraFocusX * (1 - sTop);
      const x1 = x * sBottom + cameraFocusX * (1 - sBottom);
      ctx.beginPath();
      ctx.moveTo(x0, top);
      ctx.lineTo(x1, bottom);
      ctx.stroke();
    }
  }
  if (sceneId === 'naturaleza') {
    // grass tufts scattered in depth (deterministic)
    ctx.strokeStyle = 'rgba(18, 40, 26, 0.45)';
    for (let i = 0; i < 46; i++) {
      const s = sTop + ((i * 0.618) % 1) * (sBottom - sTop) * 0.92;
      const wx = ((i * 263) % 1700) - 210;
      const x = wx * s + cameraFocusX * (1 - s);
      const y = yAt(s);
      const h = 9 * s;
      ctx.lineWidth = 1.6 * s;
      ctx.beginPath();
      ctx.moveTo(x - 4 * s, y);
      ctx.lineTo(x - 6 * s, y - h);
      ctx.moveTo(x, y);
      ctx.lineTo(x + 1 * s, y - h * 1.3);
      ctx.moveTo(x + 4 * s, y);
      ctx.lineTo(x + 7 * s, y - h);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Close-to-camera silhouettes (drawn soft and dark, at 1.45× parallax). */
function drawForegroundLayer(ctx: CanvasRenderingContext2D, sceneId: CartoonSceneId, mood: CartoonLightingMood): void {
  const night = mood === 'noche_onirica' || mood === 'penumbra_azul';
  const dark = night ? '#0c0f1f' : '#21182a';
  const mid = night ? '#151a33' : '#33263a';
  const W = FG_WIDTH;
  const ox = (W - STAGE_WIDTH) * 0.5;
  ctx.save();
  ctx.translate(ox, 0);
  ctx.fillStyle = dark;
  const leaf = (x: number, y: number, rx: number, ry: number, rot: number) => {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  };
  switch (sceneId) {
    case 'restaurante':
    case 'sala':
    case 'habitacion': {
      // potted plant (left) + chair back / table corner (right)
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.roundRect(-170, 610, 150, 140, 18);
      ctx.fill();
      ctx.fillStyle = dark;
      for (let i = 0; i < 7; i++) leaf(-120 + i * 22, 560 - (i % 3) * 40, 26, 82, -0.6 + i * 0.2);
      ctx.fillStyle = mid;
      ctx.beginPath();
      ctx.roundRect(STAGE_WIDTH + 30, 520, 26, 230, 10);
      ctx.roundRect(STAGE_WIDTH + 150, 520, 26, 230, 10);
      ctx.roundRect(STAGE_WIDTH + 18, 500, 180, 44, 14);
      ctx.fill();
      break;
    }
    case 'cocina':
    case 'corredor': {
      ctx.fillStyle = mid;
      ctx.fillRect(-210, 0, 150, STAGE_HEIGHT);
      ctx.fillRect(STAGE_WIDTH + 70, 0, 150, STAGE_HEIGHT);
      ctx.fillStyle = dark;
      ctx.fillRect(-90, 0, 34, STAGE_HEIGHT);
      ctx.fillRect(STAGE_WIDTH + 60, 0, 34, STAGE_HEIGHT);
      break;
    }
    case 'calle': {
      ctx.fillRect(-60, 40, 30, STAGE_HEIGHT);
      leaf(-45, 36, 40, 22, 0);
      for (let i = 0; i < 6; i++) leaf(STAGE_WIDTH + 40 + i * 34, 700 - (i % 2) * 30, 60, 46, 0);
      break;
    }
    default: {
      // patio / naturaleza: ferns and tall grass at both edges
      for (let i = 0; i < 9; i++) {
        leaf(-110 + i * 24, 650 - (i % 3) * 30, 22, 110, -0.9 + i * 0.22);
        leaf(STAGE_WIDTH + 20 + i * 26, 660 - ((i + 1) % 3) * 30, 22, 110, -0.9 + i * 0.22);
      }
    }
  }
  ctx.restore();
}

const FG_WIDTH = STAGE_WIDTH + 520;

/** Soft glow sprite, rendered once (shadowBlur/gradients only at creation time). */
function drawOrbSprite(ctx: CanvasRenderingContext2D): void {
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(235, 245, 255, 0.95)');
  g.addColorStop(0.25, 'rgba(160, 220, 255, 0.55)');
  g.addColorStop(1, 'rgba(120, 90, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
}
const FG_PARALLAX = 1.45;

// ============================================================================
// LAYER 5 & 6: FOREGROUND DEPTH PARALLAX & ATMOSPHERIC LIGHTING OVERLAY
// ============================================================================

export function drawForegroundAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood,
  time: number,
  cameraFocusX: number,
  options: { reducedEffects: boolean; quality: 'low' | 'medium' | 'high' },
  cache?: SceneLayerCache,
  zoom = 1
): void {
  const c = getMoodColors(mood);
  const wallP = wallParallax(sceneId);

  // Warm overhead lamp light cones (they hang from the back wall's ceiling plane)
  if (!options.reducedEffects) {
    ctx.save();
    ctx.translate(parallaxShift(cameraFocusX, wallP), 0);
    ctx.globalCompositeOperation = 'lighter';
    if (sceneId === 'restaurante') {
      for (const lx of [280, 560, 840]) {
        const coneGrad = ctx.createRadialGradient(lx, 122, 12, lx, 360, 300);
        coneGrad.addColorStop(0, c.lampGlow.replace(/[\d.]+\)$/, '0.11)'));
        coneGrad.addColorStop(1, 'rgba(255, 214, 138, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(lx - 34, 114);
        ctx.lineTo(lx + 34, 114);
        ctx.lineTo(lx + 230, 640);
        ctx.lineTo(lx - 230, 640);
        ctx.closePath();
        ctx.fill();
      }
    } else if (sceneId === 'calle') {
      for (const lx of [220, 660, 1080]) {
        const glow = ctx.createRadialGradient(lx, 156, 6, lx, 156, 140);
        glow.addColorStop(0, 'rgba(255, 220, 150, 0.4)');
        glow.addColorStop(1, 'rgba(255, 220, 150, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(lx - 140, 16, 280, 280);
      }
    }
    ctx.restore();

    // Floating dust motes / fireflies (count scaled by graphics quality!)
    ctx.save();
    const moteCount = options.quality === 'high' ? 24 : options.quality === 'medium' ? 14 : 6;
    ctx.fillStyle =
      sceneId === 'naturaleza' || mood === 'noche_onirica'
        ? 'rgba(176, 232, 255, 0.5)'
        : 'rgba(255, 238, 198, 0.4)';
    for (let i = 0; i < moteCount; i++) {
      const depth = 0.8 + (i % 5) * 0.12;
      const mx = ((i * 137 + time * (10 + (i % 4) * 4)) % (STAGE_WIDTH + 60)) - 30 + parallaxShift(cameraFocusX, depth);
      const my = 140 + ((i * 83) % 420) + Math.sin(time * 0.9 + i) * 16;
      const mr = (1.2 + (i % 3) * 0.7) * depth;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Dream mood: glowing orbs drifting between the planes + a slow "breathing" violet edge
  if (mood === 'noche_onirica' && !options.reducedEffects) {
    const orb = cache?.getOrCreate('orb', 64, 64, drawOrbSprite, 1);
    if (orb) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const count = options.quality === 'low' ? 4 : 9;
      for (let i = 0; i < count; i++) {
        const depth = 0.75 + (i % 4) * 0.2;
        const ox = ((i * 211 + time * (6 + (i % 3) * 3)) % (STAGE_WIDTH + 200)) - 100 + parallaxShift(cameraFocusX, depth);
        const oy = 120 + ((i * 97) % 380) + Math.sin(time * 0.6 + i * 1.7) * 22;
        const size = (22 + (i % 3) * 14) * depth;
        ctx.globalAlpha = 0.35 + 0.25 * Math.sin(time * 1.3 + i);
        ctx.drawImage(orb, ox - size / 2, oy - size / 2, size, size);
      }
      ctx.restore();
    }
    const breath = 0.5 + 0.5 * Math.sin(time * 0.5);
    const dv = ctx.createRadialGradient(STAGE_WIDTH * 0.5, STAGE_HEIGHT * 0.5, STAGE_HEIGHT * 0.4, STAGE_WIDTH * 0.5, STAGE_HEIGHT * 0.5, STAGE_WIDTH * 0.75);
    dv.addColorStop(0, 'rgba(120, 80, 220, 0)');
    dv.addColorStop(1, `rgba(120, 80, 220, ${0.1 + breath * 0.08})`);
    ctx.fillStyle = dv;
    ctx.fillRect(-STAGE_WIDTH, -STAGE_HEIGHT, STAGE_WIDTH * 3, STAGE_HEIGHT * 3);
  }

  // Foreground plane: big, dark and out of focus. It fades out in close-ups so it never covers faces.
  const fgAlpha = Math.max(0, Math.min(1, 1.55 - zoom * 0.75));
  if (fgAlpha > 0.02 && !options.reducedEffects) {
    const fg = cache?.getOrCreate(`fg:${sceneId}:${mood}`, FG_WIDTH, STAGE_HEIGHT, (fc) => drawForegroundLayer(fc, sceneId, mood), 0.35);
    ctx.save();
    ctx.globalAlpha = fgAlpha * 0.92;
    ctx.translate(parallaxShift(cameraFocusX, FG_PARALLAX) - (FG_WIDTH - STAGE_WIDTH) * 0.5, 0);
    if (fg) ctx.drawImage(fg, 0, 0, FG_WIDTH, STAGE_HEIGHT);
    else drawForegroundLayer(ctx, sceneId, mood);
    ctx.restore();
  }

  // Subtle mood color grade wash
  ctx.fillStyle = c.ambientOverlay;
  ctx.fillRect(-STAGE_WIDTH, -STAGE_HEIGHT, STAGE_WIDTH * 3, STAGE_HEIGHT * 3);

  // Soft cinematic edge vignette (world-space)
  const vig = ctx.createRadialGradient(
    STAGE_WIDTH * 0.5,
    STAGE_HEIGHT * 0.48,
    STAGE_HEIGHT * 0.36,
    STAGE_WIDTH * 0.5,
    STAGE_HEIGHT * 0.5,
    STAGE_WIDTH * 0.72
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, c.vignetteColor);
  ctx.fillStyle = vig;
  ctx.fillRect(-STAGE_WIDTH, -STAGE_HEIGHT, STAGE_WIDTH * 3, STAGE_HEIGHT * 3);
}

// ============================================================================
// PUBLIC SCENE COMPOSITOR (Offscreen layer cache + multiplane parallax + cheap depth of field)
// ============================================================================

export function drawSceneBackgroundLayers(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood,
  cameraFocusX: number,
  cache: SceneLayerCache,
  zoom = 1,
  pixelScale = 1
): void {
  const FAR_P = 0.18;
  const wallP = wallParallax(sceneId);

  // Layer 1: sky / city / hills — far away, foggy and rendered small (soft focus)
  const farCanvas = cache.getOrCreate(`far:${sceneId}:${mood}`, STAGE_WIDTH, STAGE_HEIGHT, (c) => drawFarLayer(c, sceneId, mood), 0.5);
  ctx.save();
  ctx.translate(parallaxShift(cameraFocusX, FAR_P), 0);
  if (farCanvas) ctx.drawImage(farCanvas, -40, -20, STAGE_WIDTH + 80, STAGE_HEIGHT + 40);
  else drawFarLayer(ctx, sceneId, mood);
  ctx.restore();

  // Layer 2: perspective floor (per frame, cheap)
  drawFloorLayer(ctx, sceneId, mood, cameraFocusX);

  // Layer 3: back wall & architecture at the wall plane's parallax.
  // Rendered near screen resolution; in close-ups it cross-fades to a low-res copy (rack focus).
  const sharpRes = Math.max(1, Math.min(2, pixelScale));
  const wallCanvas = cache.getOrCreate(`mid:${sceneId}:${mood}`, STAGE_WIDTH, STAGE_HEIGHT, (c) => drawMidLayer(c, sceneId, mood), sharpRes);
  const blur = Math.max(0, Math.min(1, (zoom - 1.35) / 0.7));
  ctx.save();
  ctx.translate(parallaxShift(cameraFocusX, wallP), 0);
  if (wallCanvas) {
    ctx.drawImage(wallCanvas, 0, 0, STAGE_WIDTH, STAGE_HEIGHT);
    if (blur > 0.02) {
      const soft = cache.getOrCreate(`midsoft:${sceneId}:${mood}`, STAGE_WIDTH, STAGE_HEIGHT, (c) => drawMidLayer(c, sceneId, mood), 0.22);
      if (soft) {
        ctx.globalAlpha = blur;
        ctx.drawImage(soft, 0, 0, STAGE_WIDTH, STAGE_HEIGHT);
        ctx.globalAlpha = 1;
      }
    }
  } else {
    drawMidLayer(ctx, sceneId, mood);
  }
  ctx.restore();

  // Layer 4: seats & furniture on the floor (scaled by their depth)
  drawSceneSeats(ctx, sceneId, cameraFocusX);
}
