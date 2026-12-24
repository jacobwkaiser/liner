/** Builds planets and skies in the background, so the solar system never stutters. */
import { buildWorld, paintSky, type SkyJob, type WorldJob } from './world';

export type Job = { id: number; world?: WorldJob; sky?: SkyJob };

const post = self as unknown as { postMessage(message: unknown, transfer: Transferable[]): void };
self.onmessage = ({ data }: MessageEvent<Job>) => {
  if (data.world) {
    const world = buildWorld(data.world);
    post.postMessage({ id: data.id, result: world }, [world.land.buffer, world.color.buffer, world.slope.buffer] as Transferable[]);
  } else if (data.sky) {
    const sky = paintSky(data.sky);
    post.postMessage({ id: data.id, result: sky }, [sky.buffer]);
  }
};
