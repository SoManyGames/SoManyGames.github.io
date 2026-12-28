import {videoFrames, PointFilter, filterSetting} from '../tracking.js?v=1';
import {readHand} from './gestures.js?v=1';
import {World, screenHand} from './world.js?v=1';
import {Scene} from './scene.js?v=1';

const $ = id => document.getElementById(id);
const stage = $('stage'), canvas = $('scene'), video = $('feed');
const frames = videoFrames(video, 'Рука');
const aimFilter = new PointFilter(), palmFilter = new PointFilter();
const input = document.createElement('canvas'), ctx = input.getContext('2d',{alpha:false});
const audio = arcadeAudio($('sound'));
let scene, world, mode = 'lobby', camera = true, facing = 'environment', mirror;
let tracker, pending, session = 0, animation, last, lastHand, dragging, cursor;
let noticeUntil = 0;

function resetTracking() {
  aimFilter.reset();
  palmFilter.reset();
  world?.resetHand();
  lastHand = -Infinity;
}
filterSetting($('adaptive'), 'telekinesis-filter', resetTracking);

function control(useCamera) {
  camera = useCamera;
  $('camera').setAttribute('aria-pressed', camera);
  $('manual').setAttribute('aria-pressed', !camera);
  $('guide').hidden = !camera;
  $('touchGuide').hidden = camera;
  $('tagline').textContent = camera ? 'Управляй реликвиями движениями руки' : 'Управляй реликвиями мышью или касанием';
}
$('camera').onclick = () => control(true);
$('manual').onclick = () => control(false);

function effect(type,item) {
  scene.burst(type,item,world.time);
  audio.effect({lock:'tap',push:'laser',pull:'near',catch:'good',hit:'great'}[type]);
  if (type === 'hit') {
    $('hits').textContent = world.hits;
    $('feedback').textContent = '+1';
    noticeUntil = world.time + .75;
  }
}

function resize() {
  const {width,height} = stage.getBoundingClientRect();
  if (!width || !height || !world) return;
  resetTracking();
  world.resize(width,height);
  scene.resize(width,height);
}
new ResizeObserver(resize).observe(stage);

function stop() {
  session++;
  cancelAnimationFrame(animation);
  frames.reset();
  resetTracking();
  for (const track of video.srcObject?.getTracks() || []) track.stop();
  video.srcObject = null;
  input.width = 0;
  video.hidden = canvas.hidden = $('hud').hidden = true;
  cursor = dragging = null;
  audio.pause(true);
}
function home() {
  stop();
  mode = 'lobby';
  world = scene = null;
  $('panel').hidden = true;
  $('lobby').hidden = false;
}
function panel(state, title, info, resume) {
  mode = state;
  $('panel').hidden = false;
  $('heading').textContent = title;
  $('message').textContent = info;
  $('resume').hidden = !resume;
  $('resume').textContent = resume || '';
  $('alternative').hidden = !camera || state === 'pause';
}
function fail(message) {
  stop();
  panel('error','Камера недоступна',message,'Повторить');
}
function pause() {
  if (mode !== 'live' && mode !== 'loading') return;
  stop();
  panel('pause','Пауза', 'Попаданий в кольцо — ' + world.hits, 'Продолжить');
}

async function start() {
  stop();
  const token = session;
  audio.activate();
  audio.pause(false);
  $('lobby').hidden = true;
  if (!world) {
    scene = new Scene(canvas);
    world = new World(stage.clientWidth,stage.clientHeight,effect);
    $('hits').textContent = '0';
    $('feedback').textContent = '';
    noticeUntil = 0;
  }
  resize();
  if (camera) {
    panel('loading','Запуск камеры','Разреши доступ к камере, чтобы управлять рукой.');
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('Браузер не поддерживает камеру. Можно играть мышью или пальцем.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:{ideal:facing}, width:{ideal:1280}, height:{ideal:960}, frameRate:{ideal:60}
      }});
      if (token !== session) {
        stream.getTracks().forEach(t=>t.stop());
        return;
      }
      const track = stream.getVideoTracks()[0];
      track.onended = () => {
        if (token === session) fail('Камера отключилась. Проверь подключение.');
      };
      mirror = (track.getSettings().facingMode || facing) === 'user';
      video.classList.toggle('mirrored',mirror);
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      if (token !== session) return;
      $('message').textContent = 'Загружаем распознавание руки…';
      pending ??= import('../pautina/vision.js?v=3').then(m=>m.makeTracker(1))
        .catch(error=>{ pending=null; throw error });
      tracker = await pending;
      if (token !== session) return;
    } catch (error) {
      if (token === session) fail(error.name === 'NotAllowedError'
        ? 'Разреши доступ к камере в браузере или выбери игру без камеры.'
        : 'Не удалось запустить камеру или распознавание руки. Попробуй ещё раз.');
      return;
    }
  }
  mode = 'live';
  canvas.classList.toggle('manual', !camera);
  $('switch').hidden = !camera;
  canvas.hidden = $('hud').hidden = false;
  $('panel').hidden = true;
  document.activeElement?.blur();
  last = performance.now();
  animation = requestAnimationFrame(loop);
}

function scan(now) {
  const sample = frames.scan(now, () => {
    const k = Math.min(1,640 / Math.max(video.videoWidth,video.videoHeight));
    const w = Math.round(k*video.videoWidth), h = Math.round(k*video.videoHeight);
    if (input.width !== w || input.height !== h) {
      input.width = w;
      input.height = h;
    }
    ctx.drawImage(video,0,0,w,h);
    const result = tracker.detectForVideo(input,now);
    if (result !== undefined) return readHand(result,w,h);
  });
  if (sample === undefined) return;
  if (!sample) {
    aimFilter.reset();
    palmFilter.reset();
    world.observe(null,now);
    return;
  }
  lastHand = now;
  const {w,h,unit} = world;
  const hand = screenHand(sample,input.width,input.height,w,h,mirror);
  if ($('adaptive').checked) {
    const target = aimFilter.sample({x:hand.x*w,y:hand.y*h},now,unit);
    const palm = palmFilter.sample({x:hand.palmX*w,y:hand.palmY*h},now,unit);
    hand.x = target.x/w;
    hand.y = target.y/h;
    hand.palmX = palm.x/w;
    hand.palmY = palm.y/h;
  }
  world.observe(hand,now);
}

function guide(now) {
  const {held,hover} = world;
  if (!camera) {
    if (!held) return 'Перетащи реликвию к золотому кольцу';
    if (world.inRing) return 'Отпусти реликвию и нажми «Бросить»';
    if (held.state === 'near') return 'Реликвия в руке. Перетащи её к кольцу';
    return 'Перемещай реликвию или примени силу';
  }
  if (now - lastHand > 550) return held ? 'Верни руку в кадр' : 'Покажи кулак в камеру';
  if (!held) return hover ? 'Подними большой палец для захвата' : 'Наведи кулак на реликвию';
  if (held.state === 'near') return 'В руке! Подними большой палец или раскрой руку ладонью вниз';
  if (world.inRing) return 'Раскрой руку ладонью вниз для броска';
  return 'Ладонью вверх — притянуть, вниз — бросить';
}

function loop(now) {
  const dt = Math.max(0,Math.min(.075,(now-last)/1000));
  last = now;
  if (camera) {
    try { scan(now); }
    catch {
      pending = null;
      fail('Не удалось распознать руку. Перезапусти камеру или играй без неё.');
      return;
    }
  }
  world.update(dt);
  scene.draw(world,camera,cursor);
  const held = world.held;
  const state = held?.state || (world.hover ? 'hover' :
    world.items.find(item => item.state !== 'free')?.state || 'free');
  if (state !== canvas.dataset.state) canvas.dataset.state = state;
  const hint = guide(now);
  if ($('hint').textContent !== hint) $('hint').textContent = hint;
  if (world.time > noticeUntil && $('feedback').textContent) $('feedback').textContent = '';
  $('spells').hidden = camera || !held;
  $('attract').disabled = held?.state !== 'held';
  $('throw').disabled = held?.state === 'pulling';
  animation = requestAnimationFrame(loop);
}

function pointer(e) {
  const {left,top,width,height} = stage.getBoundingClientRect();
  return {x:(e.clientX-left)/width,y:(e.clientY-top)/height};
}
canvas.onpointerdown = e => {
  if (camera || !e.isPrimary || e.button !== 0) return;
  cursor = pointer(e);
  if (!world.held) {
    world.aim(cursor);
    if (!world.hover) return;
    world.lock(world.hover);
  }
  canvas.setPointerCapture(e.pointerId);
  dragging = e.pointerId;
  world.move(cursor.x,cursor.y);
};
canvas.onpointermove = e => {
  if (camera || !e.isPrimary) return;
  cursor = pointer(e);
  if (e.pointerId === dragging) world.move(cursor.x,cursor.y);
  else world.aim(cursor);
};
canvas.onlostpointercapture = () => { dragging = cursor = null };
canvas.onpointerleave = () => {
  if (dragging == null) cursor = world.hover = null;
};
$('attract').onclick = () => world.cast('pull');
$('throw').onclick = () => world.cast('push');
$('pause').onclick = pause;
$('home').onclick = home;
$('start').onclick = $('resume').onclick = start;
$('alternative').onclick = () => { control(false); start() };
$('switch').onclick = () => {
  facing = mirror ? 'environment' : 'user';
  start();
};
$('help').onclick = $('guide').onclick = () => {
  pause();
  $('rules').showModal();
};
$('rules').addEventListener('click',e=>{
  if (e.target === $('rules') && !$('rules').matches(':hover')) $('rules').close();
});
document.addEventListener('keydown',e=>{
  if (e.repeat || $('rules').open || e.target.closest('button')) return;
  if (e.code === 'Space') {
    e.preventDefault();
    if (mode === 'live') pause();
    else if (mode === 'pause') start();
  }
});
document.addEventListener('visibilitychange',()=>{ if (document.hidden) pause() });
window.addEventListener('pagehide',home);
