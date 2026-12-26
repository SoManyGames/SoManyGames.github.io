import * as T from '../face-racing/vendor/three.module.min.js';
import { makeHusky } from './husky.js';
import { drawStage } from './stage.js?v=bar1';
import { makeTable } from './table.js';
import { makeCamera } from './camera.js?v=bar2';

const $ = id => document.getElementById(id);
const game = $('game'), touch = $('touch'), tip = $('tip');
const audio = arcadeAudio($('sound'), './dance.mp3');
const clamp = T.MathUtils.clamp;
const scene = new T.Scene();
const screen = new T.OrthographicCamera(0,1,1,0,1,14000);
screen.position.z = 7000;
const dog = makeHusky();
const root = dog.root;
scene.add(root, new T.HemisphereLight(0xfffaff, 0xead8ff, 1.65));
function lamp(x,y,z,color,intensity) {
  const light = new T.DirectionalLight(color,intensity);
  light.position.set(x,y,z);
  scene.add(light);
  return light;
}
lamp(-3,6,5,0xffeee0,2.1);
const rim = lamp(2,3,-4,0xff9af0,4.2);
const fill = lamp(-3,1,-2,0x68baff,3.8);

let renderer, table, stage, noticeTimer, xrSupported = false;
let mode = 'home', request = 0, placed = true, zoom = 1, style = 0;
let origin, feet, extent, box, drag, lastHand, pendingHands = false;
let fingerDown = false, stroke, happyUntil = 0, lastHeart = 0, jumpTime = -2;
let time = 0, previous = 0, beat = .5;
const pointers = new Map();
const pose = { pet:0, held:0, lift:0, jump:0, look:0, tilt:0 };
const camera = makeCamera($('feed'), handInput, () => home('Камера отключилась. Попробуй снова.'));

function notice(text) {
  clearTimeout(noticeTimer);
  $('notice').textContent = text;
  $('notice').hidden = !text;
  if (text) noticeTimer = setTimeout(() => $('notice').hidden = true, 4900);
}

function layout() {
  const w = game.clientWidth, h = game.clientHeight;
  if (!renderer.xr.isPresenting) {
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w,h,false);
  }
  screen.right = w;
  screen.top = h;
  screen.updateProjectionMatrix();
  if (mode === 'xr') return;
  if (mode === 'camera') {
    extent = Math.min(w * .64, h * .39);
    if (placed) {
      feet = {x:feet.x*w/stage.w,y:feet.y*h/stage.h};
      remember();
    }
  } else {
    stage = drawStage($('decor'), mode === 'home');
    feet = {x:stage.x,y:stage.y};
    extent = stage.size;
  }
  stage.w = w;
  stage.h = h;
}

function controls() {
  const live = mode === 'camera' || mode === 'xr';
  $('controls').hidden = mode === 'home';
  $('feed').hidden = mode !== 'camera';
  $('place').hidden = !live || placed;
  $('place').disabled = mode === 'xr' && !table.marker.visible;
  $('spot').hidden = mode !== 'camera' || placed;
  $('dance').hidden = !placed;
  $('reset').hidden = !placed || mode === 'home';
  $('hands').hidden = mode !== 'camera' || !placed;
  $('hands').setAttribute('aria-pressed',String(camera.detecting));
  $('hands').disabled = pendingHands;
  $('fallback').hidden = mode !== 'xr' || placed;
  root.visible = placed;
}

function changeMode(next) {
  mode = game.dataset.mode = next;
  placed = mode === 'demo' || mode === 'home';
  zoom = 1;
  style = 0;
  pointers.clear();
  drag = stroke = lastHand = box = null;
  fingerDown = false;
  happyUntil = jumpTime = -2;
  $('cursor').hidden = true;
  root.rotation.set(mode === 'camera' ? .32 : .16,0,0);
  pose.tilt = mode === 'camera' ? .2 : 0;
  rim.intensity = placed ? 4.2 : 1.3;
  fill.intensity = placed ? 3.8 : 1;
  if (mode !== 'xr') layout();
  controls();
  tip.textContent = {
    loading:'Подключаем камеру…', camera:'Наведи камеру на стол и коснись места для хаски',
    xr:'Медленно двигай телефон над столом до появления кольца', demo:'Погладь хаски или коснись его, чтобы он подпрыгнул'
  }[mode] || '';
  audio.run(mode === 'demo');
}

function home(message = '') {
  request++;
  camera.stop();
  table.stop();
  changeMode('home');
  notice(message);
}

async function startCamera(useXR) {
  const token = ++request;
  const current = () => token === request;
  notice('');
  changeMode('loading');
  if (useXR) {
    try {
      await table.start(current, () => { if (current()) home(); });
      if (!current()) return;
      changeMode('xr');
      return;
    } catch (e) {
      if (!current()) return;
      await table.stop();
      if (!current()) return;
      if (e.name === 'NotAllowedError' || e.name === 'SecurityError') {
        home('Доступ к AR закрыт. Разреши доступ или выбери «Играть без камеры» в меню «?».');
        return;
      }
    }
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    home('Камера недоступна. Открой сайт по HTTPS или выбери «Играть без камеры» в меню «?».');
    return;
  }
  try {
    await camera.start(current);
    if (current()) changeMode('camera');
  } catch (e) {
    if (current()) home(e.name === 'NotAllowedError' ?
      'Разреши доступ к камере в браузере или выбери «Играть без камеры» в меню «?».' :
      'Не удалось запустить камеру. Проверь подключение или выбери «Играть без камеры» в меню «?».');
  }
}

function remember() {
  origin = {...feet};
  if (mode === 'camera') camera.anchor(feet.x,feet.y);
}

function place(x,y) {
  if (placed) return;
  if (mode === 'xr') {
    if (!table.marker.visible) return;
    table.place(root);
  } else if (mode === 'camera') {
    feet = {x,y};
    zoom = clamp((y-30)/extent,.44,1);
    remember();
  } else return;
  placed = true;
  controls();
  tip.textContent = 'Погладь хаски или подними двумя пальцами';
  audio.activate();
  audio.run(true);
  audio.effect('go');
}

function resetPosition() {
  zoom = 1;
  drag = stroke = null;
  fingerDown = false;
  $('cursor').hidden = true;
  pointers.clear();
  if (mode === 'demo') layout();
  else {
    audio.run(false);
    placed = false;
    tip.textContent = mode === 'xr' ? 'Найди кольцо на столе' : 'Коснись нового места для хаски';
    controls();
  }
}

function project(point) {
  const view = mode === 'xr' ? renderer.xr.getCamera().cameras[0] : screen;
  const p = point.project(view);
  return {x:(1+p.x)*game.clientWidth/2, y:(1-p.y)*game.clientHeight/2};
}

function bounds() {
  const head = project(dog.head.getWorldPosition(new T.Vector3()));
  const base = project(root.position.clone());
  const side = project(dog.head.localToWorld(new T.Vector3(.92,0,0)));
  const radius = Math.max(22,Math.hypot(head.x-side.x,head.y-side.y));
  return {head, base, radius};
}

function hit({x,y}) {
  if (!placed || !box) return false;
  const {head,base,radius:r} = box;
  return x > Math.min(head.x,base.x)-r*1.35 && x < Math.max(head.x,base.x)+r*1.35 &&
    y > head.y-r*1.36 && y < base.y+r*.32;
}

function pet(p) {
  happyUntil = time+.55;
  pose.look = clamp((p.x-box.head.x)/box.radius,-1,1);
  if (time-lastHeart < .16) return;
  lastHeart = time;
  const heart = document.createElement('span');
  heart.className = 'heart';
  heart.textContent = '♥';
  heart.setAttribute('aria-hidden','true');
  heart.style.cssText = 'left:'+p.x+'px;top:'+p.y+'px;--dx:'+(Math.random()*74-54)+'px';
  touch.append(heart);
  heart.onanimationend = () => heart.remove();
  if (mode !== 'home' && pose.pet < .22) audio.effect('bonus');
}

function jump() {
  jumpTime = time;
  if (mode !== 'home') audio.effect('near');
}

const center = (a,b) => ({x:(a.x+b.x)/2, y:(a.y+b.y)/2});
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

function grab(point, span = 1) {
  drag = { start:point, base:box.base, zoom, span:Math.max(1,span) };
  stroke = null;
  if (mode !== 'home') tip.textContent = 'Отпусти, чтобы поставить хаски';
}

function move(point, span = 1) {
  const dx = point.x-drag.start.x, dy = point.y-drag.start.y;
  zoom = clamp(drag.zoom*span/drag.span,.42,1.65);
  const x = drag.base.x+dx, y = drag.base.y+dy;
  if (mode === 'xr') table.move(root,x,y);
  else {
    const size = extent*zoom;
    const edge = Math.min(size*.28, screen.right*.4);
    const bottom = $('controls').hidden ? screen.top-20 : $('controls').offsetTop-8;
    feet = {x:clamp(x,edge,screen.right-edge), y:clamp(y,Math.min(size,screen.top*.63),bottom)};
  }
  pose.look = clamp(dx/100,-1,1);
}

function drop() {
  drag = null;
  remember();
  if (mode !== 'home') {
    tip.textContent = 'Коснись хаски, чтобы он подпрыгнул';
    audio.effect('tap');
  }
}

function handInput(point) {
  const cursor = $('cursor');
  if (!camera.detecting) {
    notice('Жесты недоступны. Можно играть касаниями.');
    controls();
  }
  if (pointers.size || !placed || document.querySelector('dialog').open) point = null;
  cursor.hidden = !point;
  if (point) {
    cursor.style.left = point.x+'px';
    cursor.style.top = point.y+'px';
    cursor.classList.toggle('grab',point.pinch);
  }
  if (!point?.pinch && fingerDown) {
    drop();
    fingerDown = false;
  }
  if (point?.pinch && !fingerDown && hit(point)) {
    grab(point);
    fingerDown = true;
  }
  if (fingerDown) move(point);
  else if (point && hit(point) && lastHand && distance(point,lastHand) > 3) pet(point);
  lastHand = point;
}

function pointer(e) {
  const bounds = game.getBoundingClientRect();
  return {x:e.clientX-bounds.left,y:e.clientY-bounds.top};
}
touch.onpointerdown = e => {
  if (e.button !== 0 || pointers.size >= 2) return;
  const p = pointer(e);
  if (!placed) { place(p.x,p.y); return; }
  if (fingerDown) { drop(); fingerDown = false; }
  touch.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId,p);
  if (pointers.size === 2) {
    const [a,b] = pointers.values();
    const mid = center(a,b);
    if (stroke || hit(mid) || hit(p)) grab(mid,distance(a,b));
  } else if (hit(p)) {
    if (e.shiftKey) grab(p);
    else stroke = {start:p,moved:false};
  }
};
touch.onpointermove = e => {
  if (!pointers.has(e.pointerId)) return;
  const p = pointer(e);
  pointers.set(e.pointerId,p);
  if (drag) {
    const [a,b] = pointers.values();
    if (b) move(center(a,b),distance(a,b));
    else move(a);
  } else if (stroke && distance(stroke.start,p) > 5) {
    stroke.moved = true;
    if (hit(p)) pet(p);
  }
};
touch.onpointerup = touch.onpointercancel = e => {
  if (!pointers.delete(e.pointerId)) return;
  if (drag) drop();
  else if (stroke && !stroke.moved && e.type === 'pointerup') jump();
  stroke = null;
};
touch.onwheel = e => {
  if (!hit(pointer(e))) return;
  e.preventDefault();
  zoom = clamp(zoom*Math.exp(-e.deltaY*.001),.42,1.65);
};

function frame(ms,xrFrame) {
  const dt = Math.min(.09,Math.max(0,(ms-previous)/1000));
  previous = ms;
  time += dt;
  const elapsed = audio.elapsed();
  beat = elapsed == null ? beat+dt*2 : elapsed*2;
  if (mode === 'xr' && !placed) {
    const ready = table.marker.visible;
    table.scan(xrFrame);
    if (ready !== table.marker.visible) {
      tip.textContent = table.marker.visible ? 'Кольцо на столе? Ставь хаски!' : 'Медленно двигай телефон над столом';
      controls();
    }
  }
  if (mode === 'camera') {
    const delta = camera.update(ms,placed && !drag);
    if (delta && !drag) {
      feet.x += (origin.x+delta.x-feet.x)*.58;
      feet.y += (origin.y+delta.y-feet.y)*.58;
    }
  }
  if (placed) {
    const ease = 1 - Math.exp(-dt*14);
    pose.held += ((drag ? 1 : 0)-pose.held)*ease;
    pose.lift = pose.held*.52;
    pose.pet += ((time<happyUntil && !drag ? 1 : 0)-pose.pet)*ease;
    pose.jump = Math.max(0,1-((time-jumpTime-.235)/.235)**2);
    if (!drag && time>=happyUntil) pose.look *= 1-ease;
    if (mode === 'xr') {
      root.scale.setScalar(.059*zoom);
      const eye = renderer.xr.getCamera().cameras[0].position;
      const height = eye.y - root.position.y - .16*zoom;
      const distance = Math.hypot(eye.x-root.position.x,eye.z-root.position.z);
      pose.tilt = clamp(Math.atan2(height,distance),0,.87);
    }
    else {
      root.position.set(feet.x,screen.top-feet.y,0);
      root.scale.setScalar(extent*zoom/3.92);
    }
    dog.animate(beat,style,pose);
  }
  renderer.render(scene, mode === 'xr' ? table.view : screen);
  if (placed && (mode !== 'xr' || xrFrame)) box = bounds();
}

$('help').onclick = () => {
  $('manual').hidden = mode !== 'home';
  document.querySelector('dialog').showModal();
};
$('close').onclick = () => document.querySelector('dialog').close();
$('start').onclick = () => { audio.activate(); startCamera(xrSupported); };
$('manual').onclick = () => { document.querySelector('dialog').close(); notice(''); audio.activate(); changeMode('demo'); };
$('fallback').onclick = async () => {
  const token = ++request;
  await table.stop();
  if (token === request) startCamera(false);
};
$('leave').onclick = () => home();
$('place').onclick = () => place(screen.right*.5,screen.top*.61);
$('reset').onclick = resetPosition;
$('dance').onclick = () => {
  style = (style+1)%3;
  tip.textContent = ['Махи лапами','Диско','Прыжки с поворотом'][style];
  audio.effect('good');
};
$('hands').onclick = async () => {
  const token = request;
  pendingHands = true;
  controls();
  tip.textContent = 'Настраиваем жесты…';
  try {
    if (fingerDown) drop();
    fingerDown = false;
    $('cursor').hidden = true;
    await camera.hands(!camera.detecting);
    if (request !== token) { await camera.hands(false); return; }
    tip.textContent = camera.detecting ? 'Покажи руку и соедини два пальца на хаски' : 'Управляй касаниями экрана';
  } catch {
    if (token === request) tip.textContent = 'Не удалось включить жесты. Играй касаниями.';
  } finally {
    pendingHands = false;
    controls();
  }
};

try {
  renderer = new T.WebGLRenderer({canvas:$('scene'),alpha:true,antialias:true});
  table = makeTable(renderer,game);
  scene.add(table.marker);
  changeMode('home');
  renderer.setAnimationLoop(frame);
  $('start').disabled = $('manual').disabled = false;
  navigator.xr?.isSessionSupported('immersive-ar').then(supported => xrSupported = supported).catch(() => {});
  window.addEventListener('resize',layout);
  window.addEventListener('pagehide',() => home());
  document.addEventListener('visibilitychange',() => {
    if (document.hidden && (mode === 'camera' || mode === 'loading')) home('Камера выключена при сворачивании.');
  });
} catch (error) {
  console.error(error);
  $('notice').textContent = 'Для 3D нужен WebGL 2. Проверь аппаратное ускорение браузера.';
  $('notice').hidden = false;
}
