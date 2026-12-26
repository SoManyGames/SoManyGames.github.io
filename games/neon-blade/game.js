import {videoFrames, filterSetting} from '../tracking.js?v=1';
import {cameraFrame, measure, Wrist, pointerPose, rest} from './wrist.js?v=4';
import {HandScan} from './preview.js?v=5';
import {createView} from './view.js?v=5';
import {Grip} from './grip.js?v=1';
import {loadPrior} from './prior.js?v=1';
import {Handle} from './handle.js?v=1';
import {Outline} from './outline.js?v=1';
import {power, swing} from './sound.js?v=2';

const $ = id => document.getElementById(id);
const feed = $('preview'), action = $('action'), stage = $('stage');
// Show the live video at camera speed, even when tracking skips frames.
const input = document.createElement('canvas'), frames = videoFrames(feed, 'Рука');
const wrist = new Wrist(), handScan = new HandScan();
const grip = new Grip(), handleScan = new Handle(), outlineScan = new Outline();
const cameraGuide = $('guide').innerHTML;
let camera = true, facing = 'environment', mirror, model, detector, view;
let mode = 'lobby', session = 0, animation, lastDraw = 0;
let pose = rest, previous, lastSwing, lastHand, signalSince, noticeUntil;
let cameraAspect, reacquiring;

function resetGrip(keepPose=false) {
  handleScan.reset();
  outlineScan.reset();
  if (keepPose) grip.reset();
  else grip.clear();
  wrist.reset(keepPose ? pose : null);
  previous = lastHand = null;
  reacquiring = keepPose;
  lastSwing = 0;
  if (!keepPose) pose = rest;
}
filterSetting($('adaptive'), 'dawn-blade-filter', () => resetGrip(true));

function resize() {
  const size = stage.getBoundingClientRect();
  if (!size.width || !size.height || !view) return;
  view.resize(size.width, size.height);
  view.draw(pose, performance.now()/1000);
}
new ResizeObserver(resize).observe(stage);

function control(useCamera) {
  camera = useCamera;
  $('camera').setAttribute('aria-pressed', camera);
  $('manual').setAttribute('aria-pressed', !camera);
  $('guide').innerHTML = camera ? cameraGuide : 'Веди мышью или пальцем по экрану,<br>чтобы направлять клинок.';
}
$('camera').onclick = () => control(true);
$('manual').onclick = () => control(false);

function stop() {
  session++;
  cancelAnimationFrame(animation);
  frames.reset();
  handScan.reset();
  for (const track of feed.srcObject?.getTracks() || []) track.stop();
  feed.srcObject = null;
  feed.hidden = true;
  input.width = 0;
  resetGrip();
  wrist.center();
  power(false);
  $('hud').hidden = $('signal').hidden = $('notice').hidden = true;
}

function panel(state, title, info, label, fallback = false) {
  mode = state;
  $('panel').hidden = false;
  $('heading').textContent = title;
  $('message').textContent = info;
  $('resume').hidden = !label;
  $('resume').textContent = label;
  $('alternative').hidden = !fallback;
  $('home').hidden = !view;
}

function home() {
  stop();
  mode = 'lobby';
  $('panel').hidden = true;
  $('lobby').hidden = false;
  animation = requestAnimationFrame(loop);
}
$('home').onclick = home;

function failure(message) {
  stop();
  panel('error', 'Камера недоступна', message, 'Повторить', true);
}

function pause() {
  if (mode !== 'live' && mode !== 'loading') return;
  stop();
  panel('pause', 'Пауза', camera ? 'Подними руку перед камерой при продолжении.' : 'Управление мышью или касанием.', 'Продолжить');
}
$('pause').onclick = pause;
$('help').onclick = () => {
  pause();
  $('rules').showModal();
};
$('rules').addEventListener('click', event => {
  if (event.target === $('rules') && !event.target.matches(':hover')) $('rules').close();
});
document.addEventListener('keydown', event => {
  if (event.code !== 'Space' || event.repeat || $('rules').open || event.target.closest('button')) return;
  if (mode === 'live') pause();
  else if (mode === 'pause') start();
  else return;
  event.preventDefault();
});

async function start() {
  stop();
  const token = session;
  power(true);
  $('lobby').hidden = true;
  if (camera) {
    panel('loading', 'Запуск камеры', 'Разреши доступ к камере для управления мечом.', '', true);
    if (!navigator.mediaDevices?.getUserMedia) {
      failure('Браузер не поддерживает камеру. Можно играть мышью или пальцем.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:false, video:{
        facingMode:{ideal:facing}, width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:60}
      }});
      if (token !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      feed.srcObject = stream;
      const track = stream.getVideoTracks()[0];
      track.onended = () => { if (token === session) failure('Камера отключилась. Проверь подключение.'); };
      mirror = (track.getSettings().facingMode || facing) === 'user';
      feed.classList.toggle('mirrored', mirror);
      $('message').textContent = 'Загружаем распознавание руки…';
      await feed.play();
      if (token !== session) return;
      model ??= import('../pautina/vision.js?v=3').then(m => m.makeTracker(1))
        .catch(error => { model = null; throw error; });
      // Fall back to the landmark-only control if the small refinement
      // model could not be fetched. Retry it on the next camera start.
      const [tracker,net] = await Promise.all([model,grip.net || loadPrior().catch(()=>null)]);
      if (token !== session) return;
      detector=tracker;
      grip.net=net;
    } catch (error) {
      if (token === session) failure(error.name === 'NotAllowedError'
        ? 'Разреши доступ к камере в браузере или выбери игру без камеры.'
        : 'Не удалось запустить камеру или распознавание руки. Попробуй ещё раз.');
      return;
    }
  }
  mode = 'live';
  $('hud').hidden = false;
  $('panel').hidden = true;
  feed.hidden = $('tools').hidden = !camera;
  $('center').disabled = true;
  document.activeElement?.blur();
  signalSince = performance.now();
  if (camera && !grip.net) {
    $('notice').textContent = 'Модель хвата не загрузилась. Включено базовое управление.';
    $('notice').hidden = false;
    noticeUntil = signalSince+3500;
  }
  animation = requestAnimationFrame(loop);
}

$('start').onclick = $('resume').onclick = start;
$('alternative').onclick = () => { control(false); start(); };
$('switch').onclick = () => {
  facing = mirror ? 'environment' : 'user';
  start();
};
$('center').onclick = () => {
  if (pose.fit && grip.last) pose = grip.center();
  else if (wrist.last) {
    const hand = wrist.last;
    wrist.center();
    pose = wrist.sample(hand,performance.now(),$('adaptive').checked);
  } else return;
  previous = null;
  $('notice').textContent = 'Стойка обновлена';
  $('notice').hidden = false;
  noticeUntil = performance.now()+1050;
  document.activeElement?.blur();
};

function move(next, now) {
  if (previous && now > previous.time && now-previous.time < 245) {
    const speed = (next.aim
      ? 2*Math.hypot(next.aim.x-previous.aim.x,next.aim.y-previous.aim.y)
      : Math.hypot(next.x-previous.x, next.y-previous.y, next.depth-previous.depth, next.rotation.angleTo(previous.rotation))
    ) * 1000 / Math.max(12,now-previous.time);
    if (speed > 4.5 && now-lastSwing > 235) {
      swing(speed);
      lastSwing = now;
    }
  }
  pose = next;
  previous = {...next,time:now};
}

function scan(now) {
  const hand = frames.scan(now, () => {
    cameraFrame(feed, input, mirror);
    const aspect = input.width / input.height;
    if (cameraAspect !== aspect) {
      cameraAspect = aspect;
      handScan.reset();
      resetGrip();
      wrist.center();
    }
    const result = handScan.detect(detector, input, now);
    if (!result) return;
    const points = result.landmarks[0];
    const measured = measure(points,result.worldLandmarks?.[0],input.width,input.height,handScan.arm);
    if (grip.net) {
      const handle = handleScan.read(input,points);
      const outline = outlineScan.read(input,points,handle);
      const fitted = grip.sample(input,points,measured,outline,handle,now,$('adaptive').checked);
      if (fitted) return fitted;
    }
    return measured;
  });
  // Don't restart on a single spurious detection after the hand leaves.
  if (hand && reacquiring && !hand.fit?.edge && handScan.hits < 2) return;
  if (hand) {
    reacquiring = false;
    lastHand = now;
    move(hand.fit ? hand : wrist.sample(hand,now,$('adaptive').checked,handScan.motion),now);
  } else if (lastHand && now-lastHand > (hand === null ? 160 : 420)) {
    // Drop tracking history, but keep the last rendered grip instead of
    // snapping to the lobby pose when a fist disappears for a few frames.
    resetGrip(true);
    signalSince = now;
  }
  $('center').disabled = !lastHand;
  $('signal').hidden = !!lastHand || now-signalSince < 210;
  if (!$('signal').hidden) {
    $('notice').hidden = true;
    const message = now-signalSince > 4500
      ? 'Покажи всю кисть при хорошем освещении' : 'Подними руку перед камерой';
    if ($('signal').textContent !== message) $('signal').textContent = message;
  }
}

function point(event) {
  if (mode !== 'live' || camera || !event.isPrimary) return;
  const r = action.getBoundingClientRect();
  move(pointerPose((event.clientX-r.left)/r.width,(event.clientY-r.top)/r.height), performance.now());
}
action.onpointerdown = event => {
  if (!camera && mode === 'live' && event.isPrimary) {
    action.setPointerCapture(event.pointerId);
    previous = null;
    point(event);
  }
};
action.onpointermove = point;
action.onpointercancel = () => { if (!camera) resetGrip(); };

function loop(now) {
  if (mode === 'live' && camera) {
    try { scan(now); }
    catch {
      model = null;
      failure('Сбой распознавания руки. Попробуй ещё раз.');
      return;
    }
    if (now > noticeUntil) $('notice').hidden = true;
  }
  if (mode === 'live' || now-lastDraw > 50) {
    view.draw(pose,now/1000);
    lastDraw = now;
  }
  animation = requestAnimationFrame(loop);
}

document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
window.addEventListener('pagehide', stop);
window.addEventListener('pageshow', event => { if (event.persisted) home(); });

try {
  view = createView(action);
  resize();
  home();
} catch (error) {
  console.error(error);
  $('lobby').hidden = true;
  panel('unsupported', 'Нет доступа к 3D', 'Для игры нужен WebGL 2. Проверь аппаратное ускорение браузера.', '');
}
