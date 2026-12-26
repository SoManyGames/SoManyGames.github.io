import { faceTracker, videoFrames } from '../tracking.js?v=1';
import { coats, kitten } from './kitten.js?v=1';
import { paintMenu } from './sky.js?v=1';
import { measure, Motion, Round, tasks } from './motion.js?v=2';

const $ = id => document.getElementById(id);
const stage = $('stage'), video = $('video'), mirror = $('mirror');
const intro = $('intro'), hero = $('hero'), sky = $('sky');
const help = document.querySelector('dialog');
const motion = new Motion(), frames = videoFrames(video, 'Мимика');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const surface = mirror.getContext('2d', {alpha:false});
const backdrop = $('backdrop').getContext('2d',{alpha:false});
const source = document.createElement('canvas').getContext('2d', {alpha:false});
const small = document.createElement('canvas').getContext('2d', {alpha:false});
let coat = 0, round = null, stream, loader, model, session = 0;
let frame, lastFrame = 0, lastSeen = -Infinity;

function resize() {
  const box = stage.getBoundingClientRect();
  const scale = Math.min(devicePixelRatio, 1920 / Math.max(box.width, box.height));
  for (const canvas of [sky, hero]) {
    canvas.width = Math.max(1,Math.round(box.width * scale));
    canvas.height = Math.max(1,Math.round(box.height * scale));
  }
  // Limit cropping on tall phones and wide displays. The saved picture omits the blurred edges.
  mirror.width = Math.min(sky.width, Math.round(sky.height * 1.9));
  mirror.height = Math.min(sky.height, Math.round(sky.width * 1.6));
  paintMenu(sky,hero,coat,0,true);
  $('photo').disabled = true;
}

function choose(index) {
  coat = index;
  [...$('coats').children].forEach((el,i) => el.setAttribute('aria-pressed',String(i===index)));
}

coats.forEach(({name},i) => {
  const button = document.createElement('button');
  button.title = name;
  button.setAttribute('aria-label',name);
  const icon = document.createElement('canvas');
  icon.width = icon.height = 140;
  const g = icon.getContext('2d');
  g.translate(70,80);
  g.scale(.246,.246);
  kitten(g,i,{smileL:.7,smileR:.7,open:.45});
  button.append(icon);
  button.onclick = () => choose(i);
  $('coats').append(button);
});
choose(0);

function showTask() {
  $('task').hidden = !round;
  $('challenge').setAttribute('aria-pressed',String(!!round));
  $('challenge').querySelector('span').textContent = round?.done ? 'Ещё раз' : 'Задания';
  $('task').classList.toggle('won',!!round?.done);
  if (!round) return;
  $('goal').textContent = round.done ? 'Мур-р! Всё получилось!' : tasks[round.index][0];
  $('score').textContent = round.index + ' / ' + tasks.length;
}

$('challenge').onclick = () => {
  round = round && !round.done ? null : new Round();
  showTask();
};
$('closeTask').onclick = () => { round = null; showTask(); };

function showHint(message) {
  if ($('hint').textContent !== message) $('hint').textContent = message;
  $('hint').hidden = !message;
}

function stopTracks(feed) {
  feed?.getTracks().forEach(track => track.stop());
}

function menu(message = '') {
  session++;
  stopTracks(stream);
  stream = null;
  video.srcObject = null;
  frames.reset();
  lastSeen = -Infinity;
  motion.reset();
  round = null;
  showTask();
  showHint('');
  for (const g of [source,small,surface,backdrop]) {
    g.resetTransform();
    g.clearRect(0,0,g.canvas.width,g.canvas.height);
  }
  stage.dataset.state = 'menu';
  $('start').disabled = false;
  $('photo').disabled = true;
  $('stop').hidden = $('tools').hidden = mirror.hidden = backdrop.canvas.hidden = true;
  intro.hidden = hero.hidden = false;
  $('notice').textContent = message;
  paintMenu(sky,hero,coat,0,false);
}

async function start() {
  if (stage.dataset.state !== 'menu') return;
  if (!navigator.mediaDevices?.getUserMedia) return menu('Открой игру в браузере с доступом к камере');
  const id = ++session;
  stage.dataset.state = 'loading';
  $('start').disabled = true;
  $('stop').hidden = false;
  $('notice').textContent = 'Разреши доступ к камере';
  try {
    const request = navigator.mediaDevices.getUserMedia({
      video:{ facingMode:'user', width:{ideal:1280}, height:{ideal:960}, frameRate:{ideal:60} }, audio:false
    });
    loader ??= faceTracker({expressions:true}).catch(() => { loader = null; return null; });
    const feed = await request;
    if (session !== id) return stopTracks(feed);
    stream = feed;
    stream.getVideoTracks()[0].addEventListener('ended', () => {
      if (id === session) menu('Камера отключилась. Нажми «Старт» ещё раз.');
    });
    $('notice').textContent = 'Готовлю маску…';
    video.srcObject = stream;
    await video.play();
    if (session !== id) return;
    model = await loader;
    if (session !== id) return;
    if (!model) return menu('Маска не загрузилась. Попробуй ещё раз.');
    stage.dataset.state = 'live';
    intro.hidden = hero.hidden = true;
    mirror.hidden = $('tools').hidden = false;
    showHint('Посмотри в камеру');
  } catch (e) {
    if (id !== session) return;
    menu(e.name === 'NotAllowedError' ? 'Разреши камеру в настройках браузера и нажми «Старт».' :
      e.name === 'NotFoundError' ? 'Камера не найдена' : 'Камера недоступна. Закрой другие приложения с камерой.');
  }
}

// Keep the mirrored pixels and mask on the same captured frame, even during a fast turn.
function capture(now) {
  const w = video.videoWidth, h = video.videoHeight;
  const k = Math.min(1,640 / Math.max(w,h));
  if (source.canvas.width !== w || source.canvas.height !== h) {
    source.canvas.width = w;
    source.canvas.height = h;
    small.canvas.width = Math.round(w*k);
    small.canvas.height = Math.round(h*k);
    motion.reset();
  }
  source.setTransform(-1,0,0,1,w,0);
  source.drawImage(video,0,0,w,h);
  source.resetTransform();
  small.drawImage(source.canvas,0,0,small.canvas.width,small.canvas.height);
  return model.detectForVideo(small.canvas,now);
}
function scan(now) {
  const result = frames.scan(now, () => capture(now));
  if (!result) return;
  const {width:w, height:h} = source.canvas;
  const pose = measure(result,w,h);
  if (pose) {
    const p = motion.update(pose,now);
    lastSeen = now;
    showHint('');
    $('photo').disabled = false;
    source.save();
    source.translate(p.x,p.y);
    source.rotate(p.angle);
    source.scale(p.size,p.size);
    kitten(source,coat,p);
    source.restore();
    if (!help.open && round?.update(p,now)) {
      showTask();
      if (!still.matches) $('task').animate([{scale:'1'},{scale:'1.1',background:'#794da8'},{scale:'1'}],{duration:420});
    }
  } else {
    round?.update(null,now);
    $('photo').disabled = true;
    if (now - lastSeen < 180) return;
    motion.reset();
    showHint('Помести лицо в кадр');
  }
  mirror.classList.toggle('searching',!pose);
  const W = mirror.width, H = mirror.height;
  const fit = Math.max(W/w,H/h);
  // On a portrait screen follow the face through the cropped sides of a wide camera feed.
  const pan = (view,frame,center) => Math.min(0,Math.max(view-frame*fit,view/2-center*fit));
  const x = pan(W,w,motion.pose?.x ?? w/2);
  const y = pan(H,h,motion.pose ? motion.pose.y - 28*motion.pose.size : h/2);
  surface.drawImage(source.canvas,x,y,w*fit,h*fit);
  const edges = W < sky.width || H < sky.height;
  backdrop.canvas.hidden = !edges;
  if (edges) backdrop.drawImage(mirror,0,0,32,32);
}

function tick(now) {
  frame = requestAnimationFrame(tick);
  if (stage.dataset.state !== 'live') {
    if (now - lastFrame < 26) return;
    lastFrame = now;
    if (!still.matches) paintMenu(sky,hero,coat,now/1000,false);
    return;
  }
  try {
    scan(now);
  } catch (e) {
    console.error(e);
    loader = model = null;
    menu('Не удалось распознать лицо. Попробуй ещё раз.');
  }
}

$('photo').onclick = () => {
  if ($('photo').disabled) return;
  const link = document.createElement('a');
  link.href = mirror.toDataURL('image/png');
  link.download = 'kitty-' + Date.now() + '.png';
  link.click();
  if (!still.matches) mirror.animate([{opacity:.55},{opacity:1}],{duration:230});
};
$('help').onclick = () => help.showModal();
$('start').onclick = start;
$('stop').onclick = () => menu();
document.addEventListener('visibilitychange',() => {
  if (document.hidden && stream) menu();
});
window.addEventListener('pagehide',() => {
  cancelAnimationFrame(frame);
  menu();
});
window.addEventListener('pageshow',() => {
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(tick);
});
new ResizeObserver(resize).observe(stage);
resize();
frame = requestAnimationFrame(tick);
