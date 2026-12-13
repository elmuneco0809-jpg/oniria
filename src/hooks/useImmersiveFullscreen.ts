import { useCallback, useEffect, useState } from 'react';

export interface ImmersiveFullscreenState {
  isFullscreen: boolean;
  isNativeFullscreen: boolean;
  isFallbackImmersive: boolean;
  enterFullscreen: () => Promise<void>;
  exitFullscreen: () => Promise<void>;
  toggleFullscreen: () => Promise<void>;
}

/**
 * Manages true fullscreen mode for ONIRIA 3D Explorer:
 * - Uses native Fullscreen API when supported and permitted.
 * - Automatically falls back to CSS immersive full-viewport (`fixed inset-0 h-dvh w-dvw`)
 *   on iPhone / Safari or restricted iframes so users ALWAYS get an unobstructed fullscreen stage.
 */
export function useImmersiveFullscreen(
  targetRef: React.RefObject<HTMLElement | null>,
  onStateChange?: (active: boolean) => void
): ImmersiveFullscreenState {
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(false);
  const [isFallbackImmersive, setIsFallbackImmersive] = useState(false);

  const isFullscreen = isNativeFullscreen || isFallbackImmersive;

  useEffect(() => {
    onStateChange?.(isFullscreen);
  }, [isFullscreen, onStateChange]);

  useEffect(() => {
    const handleFsChange = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const active = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      setIsNativeFullscreen(active);
      if (!active) {
        setIsFallbackImmersive(false);
      }
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    document.addEventListener('webkitfullscreenchange', handleFsChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFsChange);
      document.removeEventListener('webkitfullscreenchange', handleFsChange);
    };
  }, []);

  // Lock body scroll only while CSS fallback immersive mode is active
  useEffect(() => {
    if (!isFallbackImmersive) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFallbackImmersive]);

  const enterFullscreen = useCallback(async () => {
    const el = targetRef.current as
      | (HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;

    if (!el) {
      setIsFallbackImmersive(true);
      return;
    }

    const isIOS =
      typeof navigator !== 'undefined' &&
      (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

    // iOS Safari does not support Fullscreen API on div elements reliably; go directly to CSS immersive mode
    if (isIOS) {
      setIsFallbackImmersive(true);
      return;
    }

    try {
      if (typeof el.requestFullscreen === 'function') {
        await el.requestFullscreen();
        setIsNativeFullscreen(true);
        setIsFallbackImmersive(false);
        return;
      }
      if (typeof el.webkitRequestFullscreen === 'function') {
        await el.webkitRequestFullscreen();
        setIsNativeFullscreen(true);
        setIsFallbackImmersive(false);
        return;
      }
    } catch {
      // Blocked by iframe sandbox or browser policy -> seamlessly engage CSS immersive fallback
    }
    setIsFallbackImmersive(true);
  }, [targetRef]);

  const exitFullscreen = useCallback(async () => {
    const doc = document as Document & {
      webkitExitFullscreen?: () => Promise<void> | void;
      webkitFullscreenElement?: Element | null;
    };
    try {
      if (document.fullscreenElement && typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && typeof doc.webkitExitFullscreen === 'function') {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore exit errors
    }
    setIsNativeFullscreen(false);
    setIsFallbackImmersive(false);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    if (isFullscreen) {
      await exitFullscreen();
    } else {
      await enterFullscreen();
    }
  }, [isFullscreen, enterFullscreen, exitFullscreen]);

  return {
    isFullscreen,
    isNativeFullscreen,
    isFallbackImmersive,
    enterFullscreen,
    exitFullscreen,
    toggleFullscreen,
  };
}
