import {PointFilter} from '../tracking.js?v=1';

// Distances are measured before cropping the mirrored video to the stage.
export function readPinch(hand, w, h, down) {
  const tips = [hand?.[4], hand?.[8]];
  if (![...tips, hand?.[0], hand?.[5], hand?.[9], hand?.[17]]
    .every(p => Number.isFinite(p?.x) && Number.isFinite(p?.y))) return null;
  const distance = (a,b) => Math.hypot((hand[a].x-hand[b].x)*w, (hand[a].y-hand[b].y)*h);
  const palm = Math.max(distance(0,9), distance(5,17));
  if (!palm) return null;
  // Wider release threshold keeps landmark jitter from breaking a continuous line.
  return {
    x: (tips[0].x + tips[1].x) / 2,
    y: (tips[0].y + tips[1].y) / 2,
    down: distance(4,8) < palm * (down ? .35 : .26)
  };
}

export class AirPen {
  filter = new PointFilter();

  reset() {
    this.filter.reset();
    this.last = null;
  }

  update(sample, now, width, height, smooth) {
    if (this.last && now - this.last.time > 250) {
      this.reset();
      if (sample === undefined) return null;
    }
    if (sample === undefined) return;
    const hand = readPinch(sample.points, sample.w, sample.h, this.last?.down);
    if (!hand) {
      this.reset();
      return null;
    }
    const scale = Math.max(width/sample.w, height/sample.h);
    const x = width/2 + (hand.x - .5)*sample.w*scale;
    const y = height/2 + (hand.y - .5)*sample.h*scale;
    if (x < 0 || x > width || y < 0 || y > height) {
      this.reset();
      return null;
    }
    const extent = Math.min(width, height);
    // A hand can be reacquired on the other side of the frame without a missed detection.
    if (this.last && Math.hypot(x-this.last.x, y-this.last.y) > extent*.45) this.reset();
    const start = hand.down && !this.last?.down;
    if (start) this.filter.reset();
    this.last = {x, y, down:hand.down, time:now};
    const point = {x, y, down:hand.down, start};
    return smooth ? this.filter.sample(point, now, extent) : point;
  }
}
