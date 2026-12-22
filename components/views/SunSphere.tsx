'use client';

import { memo, useEffect, useRef, type RefObject } from 'react';
import type { SunSettings } from '@/lib/customize';
import { createSunGlobe, type SunGlobe } from '@/lib/sunGlobe';

type Props = {
  sun: SunSettings;
  index: number;
  registry: RefObject<Array<SunGlobe | null>>;
};

/**
 * The star's face: a WebGL sphere that the stage turns as the camera moves.
 * The heavy setup (WebGL program, surface texture) waits until the star is first shown,
 * so the first screen does not build the faces of the six hidden stars. It is only rebuilt
 * when something that changes the painted surface changes, not for rays, size or pulse.
 */
export const SunSphere = memo(function SunSphere({ sun, index, registry }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sunRef = useRef(sun);
  sunRef.current = sun;
  const { core, mid, edge, glow, landColor, waterColor, land, water, clouds, storm, craters, churn } = sun;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let globe: SunGlobe | null = null;
    let disposed = false;
    let failed = false;
    const proxy: SunGlobe = {
      update(yaw, pitch, spin, cssSize) {
        if (disposed || failed) return;
        if (!globe) {
          globe = createSunGlobe(canvas, sunRef.current);
          if (!globe) {
            failed = true;
            return;
          }
        }
        globe.update(yaw, pitch, spin, cssSize);
      },
      dispose() {
        disposed = true;
        globe?.dispose();
        globe = null;
      },
    };
    registry.current[index] = proxy;
    // Stars that start hidden (every star except yours) get their face built one at a
    // time a little later, so pulling back to the galaxy view does not freeze.
    let warm = 0;
    if (index > 0) {
      warm = window.setTimeout(() => {
        if (!disposed && !document.hidden) proxy.update(0, 0.6, 0, 28);
      }, 1100 + (index - 1) * 520);
    }
    return () => {
      window.clearTimeout(warm);
      if (registry.current[index] === proxy) registry.current[index] = null;
      proxy.dispose();
    };
    // The ref above always holds the latest sun; only surface changes need a rebuild.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [core, mid, edge, glow, landColor, waterColor, land, water, clouds, storm, craters, churn, index, registry]);

  return <canvas ref={canvasRef} className="stage-sun-sphere" aria-hidden="true" />;
});
