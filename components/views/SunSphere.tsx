'use client';

import { memo, useEffect, useRef, useState, type RefObject } from 'react';
import type { SunSettings } from '@/lib/customize';
import { createLiquidSun } from '@/lib/liquidSun';
import { createSunGlobe, type SunGlobe } from '@/lib/sunGlobe';

type Props = {
  sun: SunSettings;
  globeRef: RefObject<SunGlobe | null>;
};

/**
 * The star's face: liquid metal, or the plain burning ball when that is switched off or this
 * device can't draw it. The stage turns it as the camera moves.
 * The heavy setup (WebGL program, surface texture) waits until the star is first shown. It is only rebuilt
 * when something that changes the painted surface changes, not for size or pulse.
 */
export const SunSphere = memo(function SunSphere({ sun, globeRef }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sunRef = useRef(sun);
  sunRef.current = sun;
  const [cannot, setCannot] = useState(false);
  const { core, mid, edge, glow, churn, glowStrength } = sun;
  const liquid = sun.liquid && !cannot;
  const shine = liquid ? glowStrength : 0; // the plain ball's glow is drawn by the page instead

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let globe: SunGlobe | null = null;
    let disposed = false;
    let failed = false;
    const proxy: SunGlobe = {
      update(...args) {
        if (disposed || failed) return;
        if (!globe) {
          globe = liquid
            ? createLiquidSun(canvas, sunRef.current, () => setCannot(true))
            : createSunGlobe(canvas, sunRef.current);
          if (!globe) {
            failed = true;
            if (liquid) setCannot(true);
            return;
          }
        }
        globe.update(...args);
      },
      dispose() {
        disposed = true;
        globe?.dispose();
        globe = null;
      },
    };
    globeRef.current = proxy;
    return () => {
      if (globeRef.current === proxy) globeRef.current = null;
      proxy.dispose();
    };
    // The ref above always holds the latest sun; only surface changes need a rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, mid, edge, glow, churn, shine, liquid, globeRef]);

  // Each kind needs its own canvas, because a canvas can't change how it is drawn on.
  return liquid ? (
    <canvas key="liquid" ref={canvasRef} className="stage-sun-liquid" aria-hidden="true" />
  ) : (
    <canvas key="ball" ref={canvasRef} className="stage-sun-sphere" aria-hidden="true" />
  );
});
