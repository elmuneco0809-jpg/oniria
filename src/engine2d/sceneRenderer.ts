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

  getOrCreate(
    key: string,
    width: number,
    height: number,
    drawFn: (ctx: CanvasRenderingContext2D) => void
  ): HTMLCanvasElement | null {
    if (typeof document === 'undefined') return null;
    const existing = this.cache.get(key);
    if (existing) return existing;

    // Limit cache size to prevent memory bloat on iPhone 11
    if (this.cache.size > 16) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) this.cache.delete(oldestKey);
    }

    const off = document.createElement('canvas');
    off.width = width;
    off.height = height;
    const ctx = off.getContext('2d');
    if (!ctx) return null;
    drawFn(ctx);
    this.cache.set(key, off);
    return off;
  }

  clear(): void {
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
}

function drawMidLayer(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood
): void {
  const c = getMoodColors(mood);
  const spec = getSceneSpec(sceneId);
  const groundY = spec.groundY;
  const ink = '#241d31';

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

    // Floor perspective plane with subtle ceramic/wood tile lines
    const floorGrad = ctx.createLinearGradient(0, groundY - 42, 0, STAGE_HEIGHT);
    floorGrad.addColorStop(0, c.floorTop);
    floorGrad.addColorStop(1, c.floorBottom);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, groundY - 42, STAGE_WIDTH, STAGE_HEIGHT - (groundY - 42));

    // Perspective tile grid
    ctx.strokeStyle = 'rgba(44, 34, 48, 0.14)';
    ctx.lineWidth = 1.4;
    for (let y = groundY - 22; y < STAGE_HEIGHT; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(STAGE_WIDTH, y);
      ctx.stroke();
    }
    for (let x = -120; x <= STAGE_WIDTH + 120; x += 110) {
      ctx.beginPath();
      ctx.moveTo(x, groundY - 42);
      ctx.lineTo(640 + (x - 640) * 1.42, STAGE_HEIGHT);
      ctx.stroke();
    }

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
    // EXTERIOR SCENES: patio, calle, naturaleza
    const groundGrad = ctx.createLinearGradient(0, groundY - 48, 0, STAGE_HEIGHT);
    if (sceneId === 'naturaleza') {
      groundGrad.addColorStop(0, '#3e6a4f');
      groundGrad.addColorStop(1, '#264434');
    } else if (sceneId === 'patio') {
      groundGrad.addColorStop(0, '#968273');
      groundGrad.addColorStop(1, '#68584d');
    } else {
      groundGrad.addColorStop(0, '#383f54');
      groundGrad.addColorStop(1, '#232838');
    }
    ctx.fillStyle = groundGrad;
    ctx.fillRect(0, groundY - 48, STAGE_WIDTH, STAGE_HEIGHT - (groundY - 48));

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
        ctx.fillRect(tx - 12, groundY - 120, 24, 92);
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
  sceneId: CartoonSceneId
): void {
  const spec = getSceneSpec(sceneId);
  const ink = '#241b2e';

  for (const seat of spec.seats) {
    const topY = seat.groundY - seat.seatHeight;
    ctx.save();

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
  const ink = '#241b2e';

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
// LAYER 5 & 6: FOREGROUND DEPTH PARALLAX & ATMOSPHERIC LIGHTING OVERLAY
// ============================================================================

export function drawForegroundAndAtmosphere(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood,
  time: number,
  cameraOffsetX: number,
  options: { reducedEffects: boolean; quality: 'low' | 'medium' | 'high' }
): void {
  const c = getMoodColors(mood);

  // Foreground soft framing silhouettes (1.16x parallax for subtle cinematic depth)
  const fgShift = -cameraOffsetX * 0.16;
  ctx.save();
  ctx.translate(fgShift, 0);
  if (sceneId === 'restaurante') {
    // Subtle dark foreground potted plant edge on far left & warm corner pillar on far right
    ctx.fillStyle = 'rgba(24, 18, 34, 0.42)';
    ctx.beginPath();
    ctx.ellipse(-18, 690, 92, 68, -0.25, 0, Math.PI * 2);
    ctx.ellipse(42, 712, 74, 54, 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (sceneId === 'naturaleza') {
    ctx.fillStyle = 'rgba(16, 30, 24, 0.48)';
    ctx.beginPath();
    ctx.ellipse(20, 710, 120, 62, 0, 0, Math.PI * 2);
    ctx.ellipse(1255, 710, 130, 65, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Warm overhead lamp light cones (restaurante / sala / calle)
  if (!options.reducedEffects) {
    ctx.save();
    if (sceneId === 'restaurante') {
      for (const lx of [280, 560, 840]) {
        const coneGrad = ctx.createRadialGradient(lx, 122, 12, lx, 360, 290);
        coneGrad.addColorStop(0, c.lampGlow);
        coneGrad.addColorStop(1, 'rgba(255, 214, 138, 0)');
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(lx - 34, 114);
        ctx.lineTo(lx + 34, 114);
        ctx.lineTo(lx + 215, 620);
        ctx.lineTo(lx - 215, 620);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Subtle floating dust motes / fireflies (count scaled by graphics quality!)
    const moteCount = options.quality === 'high' ? 24 : options.quality === 'medium' ? 14 : 6;
    ctx.fillStyle =
      sceneId === 'naturaleza' || mood === 'noche_onirica'
        ? 'rgba(176, 232, 255, 0.42)'
        : 'rgba(255, 238, 198, 0.34)';
    for (let i = 0; i < moteCount; i++) {
      const mx = ((i * 137 + time * (10 + (i % 4) * 4)) % (STAGE_WIDTH + 60)) - 30;
      const my = 140 + ((i * 83) % 420) + Math.sin(time * 0.9 + i) * 16;
      const mr = 1.2 + (i % 3) * 0.7;
      ctx.beginPath();
      ctx.arc(mx, my, mr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Subtle mood color grade wash
  ctx.fillStyle = c.ambientOverlay;
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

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
  ctx.fillRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);
}

// ============================================================================
// PUBLIC SCENE COMPOSITOR (Uses Offscreen Layer Cache + Parallax)
// ============================================================================

export function drawSceneBackgroundLayers(
  ctx: CanvasRenderingContext2D,
  sceneId: CartoonSceneId,
  mood: CartoonLightingMood,
  cameraFocusX: number,
  cache: SceneLayerCache
): void {
  const camOffset = cameraFocusX - STAGE_WIDTH * 0.5;

  // Layer 1: Far Background (0.15x parallax)
  const farCanvas = cache.getOrCreate(`far:${sceneId}:${mood}`, STAGE_WIDTH, STAGE_HEIGHT, (c) =>
    drawFarLayer(c, sceneId, mood)
  );
  ctx.save();
  ctx.translate(-camOffset * 0.15, 0);
  if (farCanvas) {
    ctx.drawImage(farCanvas, 0, 0);
  } else {
    drawFarLayer(ctx, sceneId, mood);
  }
  ctx.restore();

  // Layer 2: Mid Architecture & Floor (1.0x world plane so feet & counter align seamlessly)
  const midCanvas = cache.getOrCreate(`mid:${sceneId}:${mood}`, STAGE_WIDTH, STAGE_HEIGHT, (c) =>
    drawMidLayer(c, sceneId, mood)
  );
  if (midCanvas) {
    ctx.drawImage(midCanvas, 0, 0);
  } else {
    drawMidLayer(ctx, sceneId, mood);
  }

  // Layer 3: Grounded Interactive Seats & Furniture
  drawSceneSeats(ctx, sceneId);
}
