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
  let previousFrame, sampled, pinching = false;
  async function start(current) {
    const input = await navigator.mediaDevices.getUserMedia({
      audio:false, video:{ facingMode:{ideal:'environment'}, width:{ideal:1280}, height:{ideal:960} }
    });
    if (!current()) {
      input.getTracks().forEach(t => t.stop());
      return;
    }
    stream = input;
    input.getVideoTracks()[0].onended = onFailure;
    video.hidden = false;
    video.srcObject = stream;
    previousFrame = -1;
    sampled = -Infinity;
    await video.play();
    const { Surface } = await import('../pautina/vision.js?v=2');
    if (current()) surface = new Surface();
  }
  function stop() {
    detecting = pinching = false;
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    stream = surface = null;
    video.srcObject = null;
    video.hidden = true;
    patches = [];
  }
  async function hands(enable) {
    if (enable && !tracker) {
      const { makeTracker } = await import('../pautina/vision.js?v=2');
      tracker = await makeTracker();
    }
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
    if (!surface || video.readyState < 2 || video.currentTime === previousFrame || time-sampled < 48) return;
    previousFrame = video.currentTime;
    sampled = time;
    if (detecting) {
      try {
        const points = tracker.detectForVideo(video,time).landmarks[0];
        const hand = points && fingerPosition(points,video.videoWidth,video.videoHeight,video.clientWidth,video.clientHeight,pinching);
        pinching = hand?.pinch;
        onFinger(hand);
      } catch {
        detecting = false;
        onFinger(null);
      }
    }
    if (!follow || !patches.length) return;
    surface.sample(video, video.clientWidth, video.clientHeight, false);
    for (const patch of patches) surface.move(patch);
    const median = key => patches.map(p => p[key]).sort((a,b) => a-b)[Math.floor(patches.length/2)];
    return { x:median('dx'), y:median('dy') };
  }
  return { start, stop, hands, anchor, update, get detecting() { return detecting; } };
}
