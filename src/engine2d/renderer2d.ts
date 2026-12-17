import type {
  CartoonAnimationId,
  CartoonAspectRatio,
  CartoonCharacterProfile,
  CartoonExpressionId,
  CartoonLightingMood,
  CartoonPerspective,
  CartoonViseme,
  EvaluatedCartoonActor,
  EvaluatedCartoonFrame,
} from './types';
import { drawCartoonCharacter } from './characterRenderer';
import {
  depthScaleAt,
  drawCartoonProp,
  drawForegroundAndAtmosphere,
  drawSceneBackgroundLayers,
  getSceneSpec,
  parallaxShift,
  SceneLayerCache,
  STAGE_HEIGHT,
  STAGE_WIDTH,
  wallParallax,
} from './sceneRenderer';
import { clamp, solveCartoonPose, type SolvedCartoonPose } from './skeleton';
import { stepTime } from './toonStyle';

export interface RendererQualityConfig {
  quality: 'low' | 'medium' | 'high';
  reducedEffects: boolean;
}

export interface StudioPreviewRenderInput {
  profile: CartoonCharacterProfile;
  perspective: CartoonPerspective;
  facing: 1 | -1;
  animation: CartoonAnimationId;
  expression: CartoonExpressionId;
  viseme: CartoonViseme;
  time: number;
  animationProgress?: number;
  lightingMood?: CartoonLightingMood;
  showGuideGrid?: boolean;
}

interface SpriteEntry {
  key: string;
  canvas: HTMLCanvasElement;
  x0: number;
  y0: number;
  w: number;
  h: number;
}

/** Largest sprite edge in pixels; bigger close-ups are drawn directly as vectors instead. */
const MAX_SPRITE_EDGE = 2048;

/**
 * Character sprite cache. Characters are posed on twos (12 fps), so each one is rasterized at
 * most 12 times per second; the 60 fps camera in between only moves the cached bitmap.
 */
class CharacterSpriteCache {
  private entries = new Map<string, SpriteEntry>();

  get(actorId: string, key: string): SpriteEntry | null {
    const e = this.entries.get(actorId);
    return e && e.key === key ? e : null;
  }

  render(
    actorId: string,
    key: string,
    bounds: { x0: number; y0: number; w: number; h: number },
    pxPerUnit: number,
    draw: (ctx: CanvasRenderingContext2D) => void
  ): SpriteEntry | null {
    if (typeof document === 'undefined') return null;
    const pw = Math.ceil(bounds.w * pxPerUnit);
    const ph = Math.ceil(bounds.h * pxPerUnit);
    if (pw < 2 || ph < 2 || pw > MAX_SPRITE_EDGE || ph > MAX_SPRITE_EDGE) return null;
    let entry = this.entries.get(actorId);
    let canvas = entry?.canvas;
    if (!canvas) {
      canvas = document.createElement('canvas');
    }
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    ctx.setTransform(pxPerUnit, 0, 0, pxPerUnit, -bounds.x0 * pxPerUnit, -bounds.y0 * pxPerUnit);
    draw(ctx);
    entry = { key, canvas, ...bounds };
    this.entries.set(actorId, entry);
    return entry;
  }

  retain(ids: Set<string>): void {
    for (const [id, e] of this.entries) {
      if (!ids.has(id)) {
        e.canvas.width = 1;
        e.canvas.height = 1;
        this.entries.delete(id);
      }
    }
  }

  clear(): void {
    this.retain(new Set());
  }
}

/**
 * HTML5 Canvas 2D renderer for ONIRIA Dream Cartoon (v0.6 "2.5D Toon").
 *
 * - Multiplane 2.5D: far sky (0.18× parallax, foggy, soft), perspective floor drawn per frame,
 *   back wall at its depth's parallax, actors scaled and parallaxed by how deep they stand,
 *   and a dark out-of-focus foreground at 1.45×.
 * - Rack focus without `ctx.filter` (unsupported in iOS Safari): close-ups cross-fade the wall
 *   to a low-resolution copy of itself.
 * - Characters posed at 12 fps and cached as sprites; the camera glides at display rate.
 * - Line weight compensates for zoom so ink stays almost constant on screen.
 */
export class DreamCartoonRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private layerCache = new SceneLayerCache();
  private sprites = new CharacterSpriteCache();
  private qualityConfig: RendererQualityConfig = { quality: 'medium', reducedEffects: false };

  constructor(canvas: HTMLCanvasElement, config?: Partial<RendererQualityConfig>) {
    this.canvas = canvas;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('No fue posible inicializar el contexto Canvas 2D.');
    }
    this.ctx = context;
    if (config) {
      this.setQuality(config);
    }
  }

  setQuality(config: Partial<RendererQualityConfig>): void {
    this.qualityConfig = {
      quality: config.quality ?? this.qualityConfig.quality,
      reducedEffects: config.reducedEffects ?? this.qualityConfig.reducedEffects,
    };
  }

  private syncCanvasResolution(cssWidth: number, cssHeight: number): { w: number; h: number } {
    const dprMax =
      this.qualityConfig.quality === 'high' ? 2.0 : this.qualityConfig.quality === 'medium' ? 1.5 : 1.0;
    const dpr = Math.min(window.devicePixelRatio || 1, dprMax);
    const targetW = Math.max(160, Math.round(cssWidth * dpr));
    const targetH = Math.max(120, Math.round(cssHeight * dpr));

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    return { w: targetW, h: targetH };
  }

  /**
   * Renders a full evaluated timeline frame with cinematic camera framing
   * supporting BOTH 16:9 horizontal and 9:16 vertical aspect ratios with no stretching.
   */
  renderFrame(frame: EvaluatedCartoonFrame, aspectRatio: CartoonAspectRatio): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width > 10 ? rect.width : aspectRatio === '9:16' ? 360 : 960;
    const cssH = rect.height > 10 ? rect.height : aspectRatio === '9:16' ? 640 : 540;
    const { w, h } = this.syncCanvasResolution(cssW, cssH);

    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = '#090b16';
    ctx.fillRect(0, 0, w, h);

    const baseScale =
      aspectRatio === '9:16'
        ? (h / STAGE_HEIGHT) * 1.05
        : Math.max(w / STAGE_WIDTH, h / STAGE_HEIGHT);
    const zoom = frame.camera.zoom;
    const scale = baseScale * zoom;

    // Clamp camera focus so we never expose blank void outside the 1280x720 world stage
    const halfViewW = w / (2 * scale);
    const halfViewH = h / (2 * scale);
    const minFocusX = Math.min(STAGE_WIDTH * 0.5, halfViewW);
    const maxFocusX = Math.max(STAGE_WIDTH * 0.5, STAGE_WIDTH - halfViewW);
    const minFocusY = Math.min(STAGE_HEIGHT * 0.5, halfViewH);
    const maxFocusY = Math.max(STAGE_HEIGHT * 0.5, STAGE_HEIGHT - halfViewH);

    const camX = clamp(frame.camera.focusX, minFocusX, maxFocusX);
    const camY = clamp(frame.camera.focusY, minFocusY, maxFocusY);

    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(scale, scale);
    ctx.translate(-camX, -camY);
    ctx.imageSmoothingEnabled = true;

    // 1. Far sky, perspective floor, back wall (with rack focus) and seats
    drawSceneBackgroundLayers(ctx, frame.sceneId, frame.lightingMood, camX, this.layerCache, zoom, scale);

    // 2. Props resting on the counter/table move with the wall plane; props on the floor with their depth
    const spec = getSceneSpec(frame.sceneId);
    const wallP = wallParallax(frame.sceneId);
    for (const pr of frame.props) {
      if (!pr.visible || pr.carrierActorId) continue;
      const onFloor = pr.y >= spec.wallBaseY;
      const p = onFloor ? depthScaleAt(frame.sceneId, pr.y) : wallP;
      ctx.save();
      ctx.translate(parallaxShift(camX, p), 0);
      if (onFloor && Math.abs(p - 1) > 0.01) {
        ctx.translate(pr.x, pr.y);
        ctx.scale(p, p);
        ctx.translate(-pr.x, -pr.y);
      }
      drawCartoonProp(ctx, pr, frame.time);
      ctx.restore();
    }

    // 3. Actors, back to front (deeper = smaller, slower parallax)
    const sortedActors = [...frame.actors].sort((a, b) => {
      if (Math.abs(a.y - b.y) > 1) return a.y - b.y;
      return (a.seatY ? 0 : 1) - (b.seatY ? 0 : 1);
    });
    const live = new Set<string>();
    for (const actor of sortedActors) {
      live.add(actor.id);
      this.drawActor(ctx, frame, actor, camX, scale);
    }
    this.sprites.retain(live);

    // 4. Light cones, motes, foreground plane, grade and vignette
    drawForegroundAndAtmosphere(
      ctx,
      frame.sceneId,
      frame.lightingMood,
      frame.time,
      camX,
      this.qualityConfig,
      this.layerCache,
      zoom
    );

    ctx.restore();
  }

  private drawActor(
    ctx: CanvasRenderingContext2D,
    frame: EvaluatedCartoonFrame,
    actor: EvaluatedCartoonActor,
    camX: number,
    worldScale: number
  ): void {
    const depth = depthScaleAt(frame.sceneId, actor.y);
    const screenX = actor.x + parallaxShift(camX, depth);
    const pose = solveCartoonPose({
      profile: actor.profile,
      time: frame.time,
      animation: actor.animation,
      animationProgress: actor.animationProgress,
      speed: actor.animationSpeed,
      intensity: actor.animationIntensity,
      perspective: actor.perspective,
      facing: actor.facing,
      velocityX: actor.velocityX,
      distanceWalked: actor.distanceWalked,
      seatOffsetY: actor.seatY,
      windStrength: frame.windStrength,
    });

    // World gaze target → actor-local, unmirrored and unscaled
    const gazeLocal = actor.gazeTarget
      ? {
          x: ((actor.gazeTarget.x - actor.x) * actor.facing) / depth,
          y: (actor.gazeTarget.y - actor.y) / depth,
        }
      : null;

    // Keep ink almost constant on screen between wide shots and close-ups
    const screenScale = frame.camera.zoom * depth;
    const inkScale = Math.pow(screenScale, -0.5);
    const options = {
      profile: actor.profile,
      pose,
      perspective: actor.perspective,
      facing: actor.facing,
      expression: actor.expression,
      viseme: actor.viseme,
      animation: actor.animation,
      gazeLocal,
      lightingMood: frame.lightingMood,
      time: frame.time,
      showContactShadow: true,
      inkScale,
      boil: frame.lightingMood === 'noche_onirica' ? 1 : 0,
    };

    ctx.save();
    ctx.translate(screenX, actor.y);
    ctx.scale(depth, depth);

    const pxPerUnitRaw = worldScale * depth;
    // Bucket the resolution (≈ 9 % steps, rounded up) so slow zooms do not re-rasterize every frame
    const bucket = Math.pow(2, Math.ceil(Math.log2(Math.max(0.05, pxPerUnitRaw)) * 8) / 8);
    const T = pose.metrics.totalHeight * 1.2;
    const bounds = { x0: -T * 0.85, y0: -T * 1.12, w: T * 1.7, h: T * 1.2 };
    const key = [
      frame.time.toFixed(4),
      bucket.toFixed(3),
      frame.lightingMood,
      actor.animation,
      actor.expression,
      actor.viseme,
      actor.perspective,
      actor.facing,
      actor.x.toFixed(1),
      actor.y.toFixed(1),
      Math.round(inkScale * 100),
      gazeLocal ? `${Math.round(gazeLocal.x)},${Math.round(gazeLocal.y)}` : '-',
    ].join('|');

    let sprite = this.sprites.get(actor.id, key);
    if (!sprite) {
      sprite = this.sprites.render(actor.id, key, bounds, bucket, (sctx) => {
        sctx.lineJoin = 'round';
        sctx.lineCap = 'round';
        drawCartoonCharacter(sctx, options);
      });
    }
    if (sprite) {
      ctx.drawImage(sprite.canvas, sprite.x0, sprite.y0, sprite.w, sprite.h);
    } else {
      drawCartoonCharacter(ctx, options);
    }
    ctx.restore();

    // Carried prop rides in the actor's hands (same depth as the actor)
    if (actor.heldPropId) {
      const carried = frame.props.find((p) => p.id === actor.heldPropId);
      if (carried && carried.visible) {
        const hand = handMidpoint(pose);
        const handWorldX = screenX + hand.x * actor.facing * depth;
        const handWorldY = actor.y + (hand.y - 6) * depth;
        ctx.save();
        ctx.translate(handWorldX, handWorldY);
        ctx.scale(depth, depth);
        drawCartoonProp(ctx, { ...carried, x: 0, y: 0 }, frame.time);
        ctx.restore();
      }
    }
  }

  /**
   * Renders a studio spotlight preview of a single character
   * (Character Editor & Inspection Mode across all perspectives, animations and expressions).
   */
  renderCharacterPreview(input: StudioPreviewRenderInput): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width > 10 ? rect.width : 360;
    const cssH = rect.height > 10 ? rect.height : 360;
    const { w, h } = this.syncCanvasResolution(cssW, cssH);

    const ctx = this.ctx;
    ctx.save();

    // Warm-indigo studio cyclorama backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 16, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#2a2f4d');
    bg.addColorStop(0.65, '#161a30');
    bg.addColorStop(1, '#0a0c18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const groundScreenY = h * 0.88;
    ctx.fillStyle = 'rgba(255, 240, 210, 0.06)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, groundScreenY + 4, w * 0.34, h * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();

    if (input.showGuideGrid) {
      ctx.strokeStyle = 'rgba(180, 195, 240, 0.1)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const y = groundScreenY - (h * 0.7 * i) / 4;
        ctx.beginPath();
        ctx.moveTo(w * 0.14, y);
        ctx.lineTo(w * 0.86, y);
        ctx.stroke();
      }
    }

    // Same "on twos" timing as the stage
    const t = stepTime(input.time);
    const pose = solveCartoonPose({
      profile: input.profile,
      time: t,
      animation: input.animation,
      animationProgress: input.animationProgress ?? ((t * 0.55) % 1),
      perspective: input.perspective,
      facing: input.facing,
      seatOffsetY: input.animation === 'sentarse' ? 68 : null,
      windStrength: 0.28,
    });

    const figureH = pose.metrics.totalHeight * 1.06;
    const fitScale = Math.min((h * 0.76) / Math.max(180, figureH), (w * 0.6) / 150);

    ctx.translate(w * 0.5, groundScreenY);
    ctx.scale(fitScale, fitScale);

    if (input.animation === 'sentarse') {
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.fillStyle = '#7c5338';
      ctx.strokeStyle = 'rgba(27, 23, 20, 0.8)';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-20, -60, 7, 60);
      ctx.fillRect(13, -60, 7, 60);
      ctx.fillStyle = '#c58f5f';
      ctx.beginPath();
      ctx.roundRect(-28, -70, 56, 12, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    drawCartoonCharacter(ctx, {
      profile: input.profile,
      pose,
      perspective: input.perspective,
      facing: input.facing,
      expression: input.expression,
      viseme: input.viseme,
      animation: input.animation,
      lightingMood: input.lightingMood ?? 'calido_restaurante',
      time: t,
      showContactShadow: true,
      inkScale: Math.pow(Math.max(0.5, fitScale / Math.max(1, window.devicePixelRatio || 1)), -0.35),
    });

    ctx.restore();
  }

  dispose(): void {
    this.layerCache.clear();
    this.sprites.clear();
  }
}

function handMidpoint(pose: SolvedCartoonPose): { x: number; y: number } {
  return {
    x: (pose.nearArm.tip.x + pose.farArm.tip.x) * 0.5,
    y: (pose.nearArm.tip.y + pose.farArm.tip.y) * 0.5,
  };
}
