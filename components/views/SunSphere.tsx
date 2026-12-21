'use client';

import { memo, useEffect, useRef, type RefObject } from 'react';
import type { SunSettings } from '@/lib/customize';
import { createSunGlobe, type SunGlobe } from '@/lib/sunGlobe';

type Props = {
  sun: SunSettings;
  index: number;
  registry: RefObject<Array<SunGlobe | null>>;
};

/** The star's face: a WebGL sphere that the stage turns as the camera moves. */
export const SunSphere = memo(function SunSphere({ sun, index, registry }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const globe = createSunGlobe(canvas, sun);
    registry.current[index] = globe;
    return () => {
      if (registry.current[index] === globe) registry.current[index] = null;
      globe?.dispose();
    };
  }, [sun, index, registry]);

  return <canvas ref={canvasRef} className="stage-sun-sphere" aria-hidden="true" />;
});
