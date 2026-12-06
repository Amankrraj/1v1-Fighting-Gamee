import { useCallback, useEffect, useState } from 'react';

export interface ViewportState {
  width: number;
  height: number;
  isLandscape: boolean;
  isTouchDevice: boolean;
  isCompactLandscape: boolean; // Phones / small tablets in landscape (height <= 540)
  isTabletOrMobile: boolean;
  isFullscreen: boolean;
  canFullscreen: boolean;
}

function readViewport(): ViewportState {
  if (typeof window === 'undefined') {
    return {
      width: 1280,
      height: 720,
      isLandscape: true,
      isTouchDevice: false,
      isCompactLandscape: false,
      isTabletOrMobile: false,
      isFullscreen: false,
      canFullscreen: false,
    };
  }

  const width = window.visualViewport?.width ?? window.innerWidth;
  const height = window.visualViewport?.height ?? window.innerHeight;
  const isLandscape = width >= height;
  const isTouchDevice =
    window.matchMedia('(pointer: coarse)').matches ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;
  const isCompactLandscape = isLandscape && height <= 540;
  const isTabletOrMobile = isTouchDevice || Math.min(width, height) <= 900;
  const isFullscreen = Boolean(
    document.fullscreenElement ||
      (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement
  );
  const el = document.documentElement as unknown as {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => Promise<void>;
  };
  const canFullscreen = Boolean(el.requestFullscreen || el.webkitRequestFullscreen);

  return {
    width,
    height,
    isLandscape,
    isTouchDevice,
    isCompactLandscape,
    isTabletOrMobile,
    isFullscreen,
    canFullscreen,
  };
}

export function useViewport() {
  const [viewport, setViewport] = useState<ViewportState>(() => readViewport());
  const [orientationNotice, setOrientationNotice] = useState<string | null>(null);

  useEffect(() => {
    const update = () => setViewport(readViewport());

    update();
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    document.addEventListener('fullscreenchange', update);
    window.visualViewport?.addEventListener('resize', update);

    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
      document.removeEventListener('fullscreenchange', update);
      window.visualViewport?.removeEventListener('resize', update);
    };
  }, []);

  const enterLandscapeFullscreen = useCallback(async () => {
    setOrientationNotice(null);
    const docEl = document.documentElement as unknown as {
      requestFullscreen?: () => Promise<void>;
      webkitRequestFullscreen?: () => Promise<void>;
    };

    try {
      if (!document.fullscreenElement) {
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        }
      }
    } catch {
      // Fullscreen may be blocked on some iOS Safari views; continue to orientation attempt
    }

    try {
      const orientation = screen.orientation as unknown as {
        lock?: (mode: 'landscape' | 'landscape-primary') => Promise<void>;
      };
      if (orientation && typeof orientation.lock === 'function') {
        await orientation.lock('landscape');
        setViewport(readViewport());
        return;
      }
    } catch {
      // Orientation lock is only allowed on supported mobile browsers in fullscreen
    }

    const current = readViewport();
    setViewport(current);
    if (!current.isLandscape) {
      setOrientationNotice('Rotate your Android or tablet sideways for Landscape Mode.');
    }
  }, []);

  const exitFullscreen = useCallback(async () => {
    setOrientationNotice(null);
    try {
      const orientation = screen.orientation as unknown as { unlock?: () => void };
      orientation?.unlock?.();
    } catch {
      // ignore
    }
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        await document.exitFullscreen();
      }
    } catch {
      // ignore
    }
    setViewport(readViewport());
  }, []);

  return {
    viewport,
    orientationNotice,
    clearOrientationNotice: () => setOrientationNotice(null),
    enterLandscapeFullscreen,
    exitFullscreen,
  };
}
