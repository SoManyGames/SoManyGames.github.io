const knuckles = [5, 9, 13, 17];
const clamp = value => Math.max(0, Math.min(1, value));

// Coordinates stay in the camera frame. Mirror and crop once, together with the video.
export function readHand(result, width, height) {
  const points = result?.landmarks?.[0];
  if (points?.length !== 21 || !(width > 0 && height > 0)) return null;
  for (const point of points) {
    if (!Number.isFinite(point?.x) || !Number.isFinite(point.y) || !Number.isFinite(point.z ?? 0)) return null;
  }
  const wrist = points[0];
  const distance = (i, j) => {
    const a = points[i], b = points[j];
    return Math.hypot((a.x - b.x) * width, (a.y - b.y) * height,
      ((a.z ?? 0) - (b.z ?? 0)) * width);
  };

  // The wrist and knuckles remain visible when the thumb rises and the fingers curl.
  let dx = 0, dy = 0, size = 0, extended = 0;
  for (const i of knuckles) {
    dx += (points[i].x - wrist.x) / 4;
    dy += (points[i].y - wrist.y) / 4;
    const base = distance(0, i);
    size += base / 4;
    // Measure reach in 3D so fingers pointing away from the camera still count.
    const length = distance(i, i + 1) + distance(i + 1, i + 2) + distance(i + 2, i + 3);
    if (distance(i, i + 3) > .8 * length && distance(0, i + 3) > 1.2 * base) extended++;
  }
  if (!(size > 0) || !Number.isFinite(size)) return null;

  let pose = 'aim';
  if (extended >= 3) {
    // The projected palm normal changes sign both with wrist rotation and handedness.
    // Ignore an edge-on hand while the player is turning it.
    const hand = (result.handednesses ?? result.handedness)?.[0]?.[0];
    const side = hand?.categoryName === 'Right' ? 1 : hand?.categoryName === 'Left' ? -1 : 0;
    const a = points[5], b = points[17];
    const normal = ((a.x - wrist.x) * (b.y - wrist.y) - (a.y - wrist.y) * (b.x - wrist.x))
      * width * height * side / (size * size);
    if (Math.abs(normal) > .16 && (hand?.score ?? 1) > .58) pose = normal > 0 ? 'push' : 'pull';
  } else if (extended <= 1) {
    // In profile the model sometimes places the index tip on the raised thumb.
    const rise = (points[2].y - points[4].y) * height;
    const sideways = (points[2].x - points[4].x) * width;
    const above = (wrist.y + dy - points[4].y) * height;
    if (rise > .34 * size && rise > .8 * Math.abs(sideways) && above > .25 * size) {
      pose = 'lock';
    }
  }
  return {
    x: clamp(wrist.x + dx * 1.65), y: clamp(wrist.y + dy * 1.65),
    palmX: clamp(wrist.x + dx * .6), palmY: clamp(wrist.y + dy * .6),
    pose
  };
}
