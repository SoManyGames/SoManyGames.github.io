// Central crop in source coordinates. Keep the same field of view on both sides.
export function crop(width, height, targetWidth, targetHeight) {
  const scale = Math.min(width / targetWidth, height / targetHeight);
  const w = targetWidth * scale, h = targetHeight * scale;
  return [(width - w) / 2, (height - h) / 2, w, h];
}

// Canvas fallback for browsers with WebGL disabled. Reuse the luma buffer between frames.
export function softwareFilter() {
  let luma = new Uint8Array();
  return ({ data, width: w, height: h }, mode, amount, radius, split) => {
    if (luma.length !== w * h) luma = new Uint8Array(w * h);
    const first = Math.round(split * w);
    const r = Math.max(1, Math.round(radius));
    const threshold = 10 + (1 - amount) ** 2 * 125;
    if (mode === 4) {
      const source = data.slice();
      const size = Math.max(3, Math.round(Math.max(w, h) * (.009 + amount * .046)));
      for (let y = 0; y < h; y++) {
        const row = Math.floor(y / size);
        const offset = (row % 2) * Math.floor(size / 2);
        for (let x = first; x < w; x++) {
          const dx = (x + offset) % size, dy = y % size;
          const t = dx > dy ? 2 / 3 : 1 / 3;
          const sx = Math.max(0, Math.min(w - 1, x - dx + Math.round(size * t)));
          const sy = Math.min(h - 1, y - dy + Math.round(size * (1 - t)));
          const dest = 4 * (y * w + x), src = 4 * (sy * w + sx);
          for (let k = 0; k < 3; k++) data[dest + k] = source[src + k];
        }
      }
      return;
    }
    for (let i = 0; i < luma.length; i++) {
      luma[i] = (data[4*i] * 77 + data[4*i+1] * 150 + data[4*i+2] * 29) >> 8;
    }
    for (let y = 0; y < h; y++) {
      const top = Math.max(0, y - r) * w, bottom = Math.min(h - 1, y + r) * w;
      const mid = y * w;
      for (let x = first; x < w; x++) {
        const a = Math.max(0, x - r), b = Math.min(w - 1, x + r);
        const gx = luma[top+b] + 2*luma[mid+b] + luma[bottom+b] - luma[top+a] - 2*luma[mid+a] - luma[bottom+a];
        const gy = luma[top+a] + 2*luma[top+x] + luma[top+b] - luma[bottom+a] - 2*luma[bottom+x] - luma[bottom+b];
        const edge = Math.min(1, Math.max(0, (Math.sqrt(gx*gx + gy*gy) / 4 - threshold * .5) / threshold));
        const i = 4 * (mid + x), value = luma[mid + x];
        if (mode === 3) {
          const pink = data[i] > data[i+1];
          data[i] = 9 + (pink ? 246 : 52) * edge;
          data[i+1] = 7 + (pink ? 60 : 248) * edge;
          data[i+2] = 32 + 223 * edge;
        } else if (mode === 2) {
          const shade = (198 + value * .23) * (1 - .93 * edge);
          data[i] = shade; data[i+1] = shade * .98; data[i+2] = shade * .93;
        } else {
          for (let k = i; k < i + 3; k++) {
            const c = mode === 1 ? Math.round(data[k] / 42) * 42 : data[k];
            data[k] = c * (1 - edge * .96) + 8 * edge;
          }
        }
      }
    }
  };
}
