import { PointFilter, videoFrames } from '../tracking.js?v=1';
import { limit } from './ride.js?v=3';

// Keep space for the palm below an extended index finger.
export const center = .41;
export const reach = sensitivity => .36 - .02 * sensitivity;

export function fingerHeight(y, sensitivity) {
  const fraction = (center - y) / reach(sensitivity);
  return limit * Math.max(-1, Math.min(1, fraction));
}

export function fingerCamera(video, adaptive) {
  const frames = videoFrames(video, 'Рука');
  const filter = new PointFilter();
  return {
    reset() {
      frames.reset();
      filter.reset();
    },
    scan(model, now) {
      const result = frames.scan(now, () => model.detectForVideo(video, now));
      if (result === undefined) return;
      const tip = result?.landmarks[0]?.[8];
      if (!tip || !(tip.x >= 0 && tip.x <= 1 && tip.y >= 0 && tip.y <= 1)) {
        filter.reset();
        return null;
      }
      const point = { x: 1 - tip.x, y: tip.y };
      return adaptive() ? filter.sample(point, now, 1) : point;
    }
  };
}
