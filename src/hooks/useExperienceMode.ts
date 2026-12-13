import { useEffect, useState } from 'react';
import type { ExperienceMode, ExperienceModePreference } from '../types/oniria';
import { resolveExperienceMode } from '../utils/experienceLogic';

export function useExperienceMode(preference: ExperienceModePreference) {
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800,
  }));

  useEffect(() => {
    const syncViewport = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
      });
    };

    window.addEventListener('resize', syncViewport, { passive: true });
    window.addEventListener('orientationchange', syncViewport, { passive: true });
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
    };
  }, []);

  const isLandscape = viewport.width > viewport.height;
  const mode: ExperienceMode = resolveExperienceMode(viewport.width, viewport.height, preference);

  return {
    mode,
    isLandscape,
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
  };
}
