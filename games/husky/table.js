import * as T from '../face-racing/vendor/three.module.min.js';

export function makeTable(renderer, overlay) {
  const view = new T.PerspectiveCamera(60, 1, .01, 30);
  const marker = new T.Mesh(new T.RingGeometry(.066,.072,48),
    new T.MeshBasicMaterial({ color:0xd9ff50, side:T.DoubleSide }));
  marker.visible = false;
  marker.rotation.x = -Math.PI/2;
  const ray = new T.Raycaster();
  const plane = new T.Plane(new T.Vector3(0,1,0),0);
  const xr = renderer.xr;
  xr.enabled = true;
  xr.setReferenceSpaceType('local');
  overlay.addEventListener('beforexrselect', e => e.preventDefault());
  let session, source;

  async function start(current, onEnd) {
    // All gestures use the DOM overlay, including a second finger.
    const active = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test', 'dom-overlay'],
      domOverlay: { root:overlay }
    });
    if (!current()) {
      await active.end();
      return;
    }
    session = active;
    active.addEventListener('end', () => {
      if (session !== active) return;
      session = source = null;
      marker.visible = false;
      onEnd();
    }, { once:true });
    const space = await active.requestReferenceSpace('viewer');
    if (active !== session) return;
    const hits = await active.requestHitTestSource({ space });
    if (active !== session) return;
    source = hits;
    await xr.setSession(active);
  }

  async function stop() {
    const active = session;
    session = null;
    source?.cancel();
    source = null;
    marker.visible = false;
    await active?.end().catch(() => {});
  }

  function scan(frame) {
    marker.visible = false;
    if (!frame || !source) return;
    const space = xr.getReferenceSpace();
    for (const hit of frame.getHitTestResults(source)) {
      const pose = hit.getPose(space);
      // The hit's Y axis is the surface normal. Reject walls and sloped planes.
      if (!pose || pose.transform.matrix[5] < .94) continue;
      marker.position.copy(pose.transform.position);
      marker.visible = true;
      return;
    }
  }

  function place(root) {
    root.position.copy(marker.position);
    plane.constant = -root.position.y;
    const eye = xr.getCamera().cameras[0].position;
    root.rotation.set(0, Math.atan2(eye.x-root.position.x, eye.z-root.position.z), 0);
    marker.visible = false;
  }

  function move(root, x, y) {
    ray.setFromCamera({x:2*x/overlay.clientWidth-1,y:1-2*y/overlay.clientHeight}, xr.getCamera().cameras[0]);
    const target = ray.ray.intersectPlane(plane, new T.Vector3());
    if (target && target.distanceTo(root.position) < .55) root.position.copy(target);
  }

  return { view, marker, start, stop, scan, place, move };
}
