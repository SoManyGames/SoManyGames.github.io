import { PointFilter, videoFrames } from '../tracking.js?v=1';

export const reach = sensitivity => .24 - .016 * sensitivity;

export class FingerCalibration {
  reset() {
    this.start = null;
  }
  measure(y, now) {
    if (y == null) {
      this.reset();
      return { progress: 0 };
    }
    // Let the player settle their elbow anywhere in the frame.
    if (this.start == null || now - this.last > 350 || Math.abs(y - this.anchor) > .025) {
      this.start = now;
      this.anchor = y;
      this.samples = 0;
      this.mean = 0;
    }
    this.last = now;
    this.mean += (y - this.mean) / ++this.samples;
    const progress = Math.min(1, (now - this.start) / 650, this.samples / 4);
    return { progress, zero: this.mean };
  }
}

export function fingerHeight(y, zero, sensitivity) {
  const delta = zero - y;
  // Reserve some room at the edge for fingers starting near the bottom of the frame.
  const span = Math.min(reach(sensitivity), Math.max(.035, (delta > 0 ? zero : 1 - zero) * .85));
  const rest = .005;
  if (Math.abs(delta) <= rest) return 0;
  const fraction = Math.min(1, (Math.abs(delta) - rest) / (span - rest));
  // Preserve the fine control near neutral. The last part of the gesture
  // moves the pen into the scrolling part of the screen.
  const outer = Math.min(1, Math.max(0, (fraction - .72) / .28));
  return Math.sign(delta) * (2.8 * fraction + 2.3 * outer * outer);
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
