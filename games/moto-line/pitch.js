import { TiltFilter, videoFrames } from '../tracking.js?v=1';

// Face Landmarker scales depth like x. The forehead moves away from the
// camera when the chin rises. Use the projected length to cancel side roll.
const forehead = [109, 10, 338], jaw = [148, 152, 377];
export const pitchAngles = [20, 16, 13, 10, 8, 7, 6, 5, 4.5, 4];

export function pitch(points, width, height) {
  if (!points?.[33] || !points[263]) return null;
  const eyes = (points[263].x - points[33].x) * width;
  if (!(eyes >= Math.min(width, height) * .093) || points[33].x < .01 || points[263].x > .99) return null;
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < forehead.length; i++) {
    const top = points[forehead[i]], bottom = points[jaw[i]];
    if (!top || !bottom || top.y < 0 || bottom.y > 1) return null;
    x += bottom.x - top.x;
    y += bottom.y - top.y;
    z += top.z - bottom.z;
  }
  if (!(y > 0) || !Number.isFinite(x + y + z)) return null;
  return Math.atan2(z * width, Math.hypot(x * width, y * height)) * 180 / Math.PI;
}

export function pitchCamera(video, adaptive = () => true) {
  const frames = videoFrames(video, 'Кивок'), filter = new TiltFilter();
  let last = -Infinity, filtered = null;
  return {
    reset() { frames.reset(); filter.reset(); last = -Infinity; filtered = null },
    scan(model, now) {
      const result = frames.scan(now, () => model.detectForVideo(video, now));
      if (!result) return;
      const angle = pitch(result.faceLandmarks[0], video.videoWidth, video.videoHeight);
      const dt = now - last;
      last = now;
      if (angle === null || dt > 300) { filter.reset(); filtered = null }
      if (angle === null) return null;
      if (adaptive()) return filter.sample(angle, Math.max(.008, Math.min(.15, dt / 1000)));
      if (filtered === null) filtered = angle;
      else filtered += (angle - filtered) * (1 - Math.exp(-dt/65));
      return filtered;
    }
  };
}

// A phone below eye level and a laptop webcam have different neutral angles.
// Accept any steady pose, without constantly recentering a held slope.
export class PitchCalibration {
  constructor() { this.reset() }
  reset() { this.samples = [] }
  measure(angle, now) {
    if (!Number.isFinite(angle)) {
      this.reset();
      return { phase: 'missing', progress: 0 };
    }
    const last = this.samples.at(-1);
    if (last && (now - last.time > 300 || this.samples.some(s => Math.abs(s.angle - angle) > 3))) {
      this.reset();
    }
    this.samples.push({ angle, time: now });
    const elapsed = now - this.samples[0].time;
    const hold = 1800;
    if (elapsed >= hold && this.samples.length >= 12) {
      const angles = this.samples.map(s => s.angle).sort((a,b) => a - b);
      return { phase: 'ready', zero: angles[angles.length >> 1], progress: 1 };
    }
    return {
      phase: 'hold',
      seconds: Math.max(1, Math.ceil((hold - elapsed) / 1000)),
      progress: Math.min(1, elapsed / hold)
    };
  }
}

export function pitchInput(angle, fullTilt) {
  const deadZone = Math.min(1.8, fullTilt * .25);
  if (Math.abs(angle) <= deadZone) return 0;
  return Math.sign(angle) * Math.min(1, (Math.abs(angle) - deadZone) / (fullTilt - deadZone));
}
