import React, { useEffect, useRef } from 'react';
import type { GraphicsQuality } from '../types/oniria';
import type { ArchiveStatistics } from '../utils/dreamLogic';
import { getGraphicsProfileConfig } from '../utils/experienceLogic';

interface AtmosphereBackgroundProps {
  mood: ArchiveStatistics['dominantMood'];
  dreamCount: number;
  paused?: boolean;
  reducedIntensity?: boolean;
  reducedEffects?: boolean;
  graphicsQuality?: GraphicsQuality;
}

interface Particle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  hue: 'violet' | 'emerald' | 'mist';
}

export const AtmosphereBackground: React.FC<AtmosphereBackgroundProps> = ({
  mood,
  dreamCount,
  paused = false,
  reducedIntensity = false,
  reducedEffects = false,
  graphicsQuality = 'medium',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (paused) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      reducedIntensity ||
      reducedEffects ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const profile = getGraphicsProfileConfig(graphicsQuality, false, prefersReduced);

    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const particleCount = prefersReduced
      ? profile.atmosphereParticles
      : Math.min(profile.atmosphereParticles, 12 + dreamCount * 2);

    const particles: Particle[] = Array.from({ length: particleCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.5,
      vx: (Math.random() - 0.5) * 0.14,
      vy: -0.07 - Math.random() * 0.14,
      alpha: 0.1 + Math.random() * 0.24,
      hue: idx % 3 === 0 ? 'emerald' : idx % 2 === 0 ? 'violet' : 'mist',
    }));

    const palettes: Record<ArchiveStatistics['dominantMood'], { glowA: string; glowB: string }> = {
      nocturnal: { glowA: 'rgba(109, 40, 217, 0.11)', glowB: 'rgba(16, 185, 129, 0.07)' },
      calm: { glowA: 'rgba(16, 185, 129, 0.11)', glowB: 'rgba(99, 102, 241, 0.09)' },
      lucid: { glowA: 'rgba(139, 92, 246, 0.14)', glowB: 'rgba(52, 211, 153, 0.10)' },
      intense: { glowA: 'rgba(124, 58, 237, 0.13)', glowB: 'rgba(30, 58, 138, 0.14)' },
    };

    const drawFrame = () => {
      const { glowA, glowB } = palettes[mood];
      ctx.clearRect(0, 0, width, height);

      const g1 = ctx.createRadialGradient(
        width * 0.18,
        height * 0.14,
        10,
        width * 0.18,
        height * 0.14,
        Math.max(width, height) * 0.55
      );
      g1.addColorStop(0, glowA);
      g1.addColorStop(1, 'rgba(6, 7, 13, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, width, height);

      const g2 = ctx.createRadialGradient(
        width * 0.84,
        height * 0.76,
        10,
        width * 0.84,
        height * 0.76,
        Math.max(width, height) * 0.52
      );
      g2.addColorStop(0, glowB);
      g2.addColorStop(1, 'rgba(6, 7, 13, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, width, height);

      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -10) p.y = height + 10;
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        const color =
          p.hue === 'emerald'
            ? `rgba(52, 211, 153, ${p.alpha})`
            : p.hue === 'violet'
              ? `rgba(167, 139, 250, ${p.alpha})`
              : `rgba(226, 232, 240, ${p.alpha * 0.65})`;
        ctx.fillStyle = color;
        ctx.fill();
      }
    };

    let rafId = 0;
    let lastTime = 0;
    const shouldAnimate = !prefersReduced && graphicsQuality !== 'low';

    const render = (now: number) => {
      if (document.hidden) return;
      if (now - lastTime >= 48) {
        lastTime = now;
        drawFrame();
      }
      if (shouldAnimate) {
        rafId = requestAnimationFrame(render);
      }
    };

    drawFrame();
    if (shouldAnimate) {
      rafId = requestAnimationFrame(render);
    }

    const onVisibility = () => {
      if (document.hidden) {
        cancelAnimationFrame(rafId);
      } else if (shouldAnimate) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(render);
      }
    };

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
      drawFrame();
    };

    window.addEventListener('resize', onResize, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [mood, dreamCount, paused, reducedIntensity, reducedEffects, graphicsQuality]);

  if (paused) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
};
