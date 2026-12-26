import { PointFilter, videoFrames } from '../tracking.js?v=1';

// The feed uses object-fit: cover, with the rear camera left unmirrored.
export function fingerPosition(points, vw, vh, w, h, pinching) {
  const scale = Math.max(w/vw,h/vh);
  const x = p => w/2 + (p.x-.5)*scale*vw;
  const y = p => h/2 + (p.y-.5)*scale*vh;
  const distance = (a,b) => Math.hypot(x(points[a])-x(points[b]),y(points[a])-y(points[b]));
  const pinch = distance(4,8) < (pinching ? .55 : .32) * distance(0,9);
  return {x:x(points[8]),y:y(points[8]),pinch};
}

export function makeCamera(video, onFinger, onFailure) {
  let stream, surface, patches = [], tracker, detecting = false;
  const frames = videoFrames(video, 'Рука'), cursor = new PointFilter();
  let sampled, lastSurfaceFrame, pinching = false;
  async function start(current) {
    const input = await navigator.mediaDevices.getUserMedia({
      audio:false, video:{ facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:960}, frameRate:{ideal:60} }
    });
    if (!current()) {
      input.getTracks().forEach(t => t.stop());
      return;
    }
    stream = input;
    input.getVideoTracks()[0].onended = onFailure;
    video.hidden = false;
    video.srcObject = stream;
    sampled = -Infinity;
    lastSurfaceFrame = -1;
    await video.play();
    const { Surface } = await import('../pautina/vision.js?v=3');
    if (current()) surface = new Surface();
  }
  function stop() {
    frames.reset(); cursor.reset();
    detecting = pinching = false;
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    stream = surface = null;
    video.srcObject = null;
    video.hidden = true;
    patches = [];
  }
  async function hands(enable) {
    if (enable && !tracker) {
      const { makeTracker } = await import('../pautina/vision.js?v=3');
      tracker = await makeTracker();
    }
    frames.reset(); cursor.reset();
    detecting = !!stream && enable;
    pinching = false;
  }
  function anchor(x,y) {
    patches = [];
    if (!surface) return;
    surface.sample(video, video.clientWidth, video.clientHeight, false);
    const step = Math.min(video.clientWidth,video.clientHeight)*.09;
    for (const [dx,dy] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]) {
      const patch = surface.patch(x+step*dx,y+step*dy);
      if (patch) patches.push(patch);
    }
  }
  function update(time, follow) {
    if (!surface || video.readyState < 2) return;
    if (detecting) {
      try {
        const result = frames.scan(time, () => tracker.detectForVideo(video,time));
        if (result) {
          const points = result.landmarks[0];
          const w = video.clientWidth, h = video.clientHeight;
          const hand = points && fingerPosition(points,video.videoWidth,video.videoHeight,w,h,pinching);
          if (!hand) cursor.reset();
          pinching = !!hand?.pinch;
          onFinger(hand ? cursor.sample(hand,time,Math.min(w,h)) : null);
        }
      } catch {
        tracker = null;
        frames.reset();
        detecting = false;
        onFinger(null);
      }
    }
    // Surface anchors have a separate, slower budget than the gesture cursor.
    if (!follow || !patches.length || time-sampled < 48 || video.currentTime === lastSurfaceFrame) return;
    lastSurfaceFrame = video.currentTime;
    sampled = time;
    surface.sample(video, video.clientWidth, video.clientHeight, false);
    for (const patch of patches) surface.move(patch);
    const median = key => patches.map(p => p[key]).sort((a,b) => a-b)[Math.floor(patches.length/2)];
    return { x:median('dx'), y:median('dy') };
  }
  return { start, stop, hands, anchor, update, get detecting() { return detecting; } };
}
