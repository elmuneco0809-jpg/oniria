import type {
  CartoonAnimationId,
  CartoonAspectRatio,
  CartoonCharacterProfile,
  CartoonExpressionId,
  CartoonLightingMood,
  CartoonPerspective,
  CartoonViseme,
  EvaluatedCartoonFrame,
} from './types';
import { drawCartoonCharacter } from './characterRenderer';
import {
  drawCartoonProp,
  drawForegroundAndAtmosphere,
  drawSceneBackgroundLayers,
  SceneLayerCache,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from './sceneRenderer';
import { clamp, solveCartoonPose } from './skeleton';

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

/**
 * High-DPI HTML5 Canvas 2D renderer for ONIRIA v0.5.0 Dream Cartoon Studio.
 *
 * Key architecture highlights:
 * - Adaptive resolution scaling (`low` 1.0x, `medium` 1.5x, `high` 2.0x DPR cap) for iPhone 11 stability.
 * - True 16:9 and 9:16 cinema camera projection without stretching or distorting characters or sets!
 * - Offscreen static scene layer caching (`SceneLayerCache`) to keep frame rendering crisp and fast.
 * - Depth-sorted actor & carried/resting prop compositing.
 */
export class DreamCartoonRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private layerCache = new SceneLayerCache();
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
   * supporting BOTH 16:9 horizontal and 9:16 vertical aspect ratios with ZERO stretching!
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

    // Compute exact uniform scale so 16:9 fills horizontally and 9:16 reframes vertically
    // around the camera focus point WITHOUT ever distorting aspect ratio!
    const baseScale =
      aspectRatio === '9:16'
        ? (h / STAGE_HEIGHT) * 1.05
        : Math.max(w / STAGE_WIDTH, h / STAGE_HEIGHT);
    const scale = baseScale * frame.camera.zoom;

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

    // 1. Multi-layer Scene Background + Parallax + Seats
    drawSceneBackgroundLayers(ctx, frame.sceneId, frame.lightingMood, camX, this.layerCache);

    // 2. Render uncarried props resting on counter/table BEFORE foreground actors if behind them
    const uncarriedProps = frame.props.filter((p) => p.visible && !p.carrierActorId);
    for (const pr of uncarriedProps) {
      drawCartoonProp(ctx, pr, frame.time);
    }

    // 3. Solve & depth-sort all actors (by Y ground plane, then seated behind walking)
    const sortedActors = [...frame.actors].sort((a, b) => {
      if (Math.abs(a.y - b.y) > 1) return a.y - b.y;
      return (a.seatY ? 0 : 1) - (b.seatY ? 0 : 1);
    });

    for (const actor of sortedActors) {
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

      // Convert world gaze target to actor-local unmirrored coordinates
      const gazeLocal = actor.gazeTarget
        ? {
            x: (actor.gazeTarget.x - actor.x) * actor.facing,
            y: actor.gazeTarget.y - actor.y,
          }
        : null;

      ctx.save();
      ctx.translate(actor.x, actor.y);
      drawCartoonCharacter(ctx, {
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
      });
      ctx.restore();

      // If actor is carrying a prop, render prop anchored accurately right onto their hands!
      if (actor.heldPropId) {
        const carried = frame.props.find((p) => p.id === actor.heldPropId);
        if (carried && carried.visible) {
          const handWorldX = actor.x + ((pose.nearArm.tip.x + pose.farArm.tip.x) * 0.5) * actor.facing;
          const handWorldY = actor.y + (pose.nearArm.tip.y + pose.farArm.tip.y) * 0.5 - 6;
          drawCartoonProp(
            ctx,
            { ...carried, x: handWorldX, y: handWorldY },
            frame.time
          );
        }
      }
    }

    // 4. Foreground Parallax + Warm Lamp Cones + Dust Motes + Vignette
    drawForegroundAndAtmosphere(
      ctx,
      frame.sceneId,
      frame.lightingMood,
      frame.time,
      camX - STAGE_WIDTH * 0.5,
      this.qualityConfig
    );

    ctx.restore();
  }

  /**
   * Renders a crisp studio spotlight inspection preview of a single character
   * (used in Character Editor & Inspection Mode across all 4 perspectives, 12 animations, 10 expressions).
   */
  renderCharacterPreview(input: StudioPreviewRenderInput): void {
    const rect = this.canvas.getBoundingClientRect();
    const cssW = rect.width > 10 ? rect.width : 360;
    const cssH = rect.height > 10 ? rect.height : 360;
    const { w, h } = this.syncCanvasResolution(cssW, cssH);

    const ctx = this.ctx;
    ctx.save();

    // Clean warm-indigo studio cyclorama backdrop
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.42, 16, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, '#232842');
    bg.addColorStop(0.65, '#131629');
    bg.addColorStop(1, '#0a0c18');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle studio floor horizon ellipse
    const groundScreenY = h * 0.85;
    ctx.fillStyle = 'rgba(255, 240, 210, 0.05)';
    ctx.beginPath();
    ctx.ellipse(w * 0.5, groundScreenY + 4, w * 0.34, h * 0.055, 0, 0, Math.PI * 2);
    ctx.fill();

    if (input.showGuideGrid) {
      ctx.strokeStyle = 'rgba(180, 195, 240, 0.1)';
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const y = groundScreenY - (h * 0.68 * i) / 4;
        ctx.beginPath();
        ctx.moveTo(w * 0.14, y);
        ctx.lineTo(w * 0.86, y);
        ctx.stroke();
      }
    }

    const pose = solveCartoonPose({
      profile: input.profile,
      time: input.time,
      animation: input.animation,
      animationProgress: input.animationProgress ?? ((input.time * 0.55) % 1),
      perspective: input.perspective,
      facing: input.facing,
      seatOffsetY: input.animation === 'sentarse' ? 68 : null,
      windStrength: 0.28,
    });

    // Fit character cleanly into studio viewport with generous headroom
    const fitScale = Math.min((h * 0.7) / Math.max(180, pose.metrics.totalHeight), (w * 0.62) / 145);

    ctx.translate(w * 0.5, groundScreenY);
    ctx.scale(fitScale, fitScale);

    // If previewing 'sentarse', draw a clean studio stool beneath the character so contact is verifiable!
    if (input.animation === 'sentarse') {
      ctx.save();
      ctx.fillStyle = '#7c5338';
      ctx.strokeStyle = '#1e1629';
      ctx.lineWidth = 1.8;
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
      time: input.time,
      showContactShadow: true,
    });

    ctx.restore();
  }

  dispose(): void {
    this.layerCache.clear();
  }
}
