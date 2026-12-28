import {filterSetting, videoFrames} from '../tracking.js?v=1';
import {AirPen} from './gesture.js?v=1';
import {Drawing} from './drawing.js?v=1';

const $ = id => document.getElementById(id);
const stage = $('stage'), studio = $('studio'), paper = $('paper'), video = $('feed');
const cursor = $('cursor'), status = $('status'), rules = $('rules');
const pen = new AirPen();
const drawing = new Drawing(paper, updateTools);
const frames = videoFrames(video, 'Рука');
const input = document.createElement('canvas'), ctx = input.getContext('2d',{alpha:false});
let camera = true, session = 0, animation, model, pending, pointer;
let mode = 'lobby';

function updateTools() {
  $('undo').disabled = !drawing.history.length;
  $('redo').disabled = !drawing.future.length;
  $('clear').disabled = $('save').disabled = !drawing.history.length || drawing.history.at(-1).clear === true;
}

function control(value) {
  camera = value;
  $('camera').setAttribute('aria-pressed', camera);
  $('manual').setAttribute('aria-pressed', !camera);
  $('guide').textContent = camera
    ? 'Соедини большой и указательный пальцы и веди рукой. Разомкни пальцы, чтобы закончить линию.'
    : 'Веди пальцем по экрану или зажми левую кнопку мыши. Отпусти, чтобы закончить линию.';
}

function showCursor(point) {
  cursor.hidden = !point;
  if (point) {
    cursor.style.left = point.x + 'px';
    cursor.style.top = point.y + 'px';
  }
  studio.classList.toggle('drawing', !!point?.down);
  const label = point?.down ? (drawing.erasing ? 'Стираю' : 'Рисую')
    : !camera ? 'Без камеры' : point ? 'Сомкни пальцы' : 'Покажи руку';
  if (status.textContent !== label) status.textContent = label;
}

function reset() {
  drawing.finish();
  pointer = null;
  pen.reset();
  showCursor(null);
}

function resize() {
  const {width,height} = stage.getBoundingClientRect();
  if (studio.hidden || !width || !height) return;
  reset();
  drawing.resize(width,height,Math.min(2,window.devicePixelRatio || 1));
}
new ResizeObserver(resize).observe(stage);
filterSetting($('adaptive'), 'air-draw-filter', reset);

function stop() {
  session++;
  cancelAnimationFrame(animation);
  frames.reset();
  reset();
  for (const track of video.srcObject?.getTracks() || []) track.stop();
  video.srcObject = null;
  video.hidden = true;
}

function panel(state, title, info) {
  mode = state;
  $('panel').hidden = false;
  $('heading').textContent = title;
  $('message').textContent = info;
  $('resume').hidden = state === 'loading';
  $('resume').textContent = state === 'error' ? 'Повторить' : 'Продолжить';
}

function fail(message) {
  stop();
  panel('error','Камера недоступна',message);
}

async function start(useCamera) {
  stop();
  const token = session;
  camera = useCamera;
  $('lobby').hidden = true;
  studio.hidden = false;
  studio.classList.toggle('manual', !camera);
  $('toggle').setAttribute('aria-pressed', camera);
  $('toggle').title = camera ? 'Выключить камеру' : 'Рисовать жестами';
  resize();
  if (camera) {
    panel('loading','Запуск камеры','Разреши доступ к камере, чтобы рисовать рукой.');
    if (!navigator.mediaDevices?.getUserMedia) {
      fail('Этот браузер не поддерживает камеру. Можно рисовать мышью или пальцем.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:{ideal:'user'}, width:{ideal:1280}, height:{ideal:960}, frameRate:{ideal:60}
      }});
      if (token !== session) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      stream.getVideoTracks()[0].onended = () => {
        if (token === session) fail('Камера отключилась. Проверь подключение.');
      };
      video.hidden = false;
      video.srcObject = stream;
      await video.play();
      if (token !== session) return;
      $('message').textContent = 'Загружаем распознавание руки…';
      pending ??= import('../pautina/vision.js?v=3').then(m => m.makeTracker(1))
        .catch(error => { pending = null; throw error });
      model = await pending;
      if (token !== session) return;
    } catch (error) {
      if (token === session) fail(error.name === 'NotAllowedError'
        ? 'Разреши доступ к камере в браузере или рисуй без неё.'
        : 'Не удалось запустить камеру или распознавание руки. Попробуй ещё раз.');
      return;
    }
  }
  $('panel').hidden = true;
  mode = 'live';
  if (camera) animation = requestAnimationFrame(loop);
}

function scan(now) {
  const k = Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
  const w = Math.round(k*video.videoWidth), h = Math.round(k*video.videoHeight);
  if (input.width !== w || input.height !== h) {
    input.width = w;
    input.height = h;
    ctx.setTransform(-1,0,0,1,w,0);
  }
  ctx.drawImage(video,0,0,w,h);
  const result = model.detectForVideo(input,now);
  if (result !== undefined) return {points:result.landmarks[0],w,h};
}

function loop(now) {
  if (!rules.open) {
    let sample;
    try {
      sample = frames.scan(now, () => scan(now));
    } catch {
      pending = null;
      fail('Не удалось распознать руку. Перезапусти камеру или рисуй без неё.');
      return;
    }
    const point = pen.update(sample,now,drawing.width,drawing.height,$('adaptive').checked);
    if (point !== undefined) {
      drawing.trace(point);
      showCursor(point);
    }
  }
  animation = requestAnimationFrame(loop);
}

function pointerPoint(event) {
  const rect = paper.getBoundingClientRect();
  return {x:event.clientX-rect.left,y:event.clientY-rect.top,down:pointer === event.pointerId};
}
paper.onpointerdown = event => {
  if (camera || !event.isPrimary || event.button !== 0) return;
  paper.setPointerCapture(event.pointerId);
  pointer = event.pointerId;
  const point = pointerPoint(event);
  drawing.begin(point.x,point.y);
  showCursor(point);
};
paper.onpointermove = event => {
  if (camera || !event.isPrimary) return;
  const point = pointerPoint(event);
  if (point.down) drawing.move(point.x,point.y);
  showCursor(point);
};
paper.onpointerup = event => {
  if (event.pointerId !== pointer) return;
  const point = pointerPoint(event);
  drawing.move(point.x,point.y);
  reset();
  if (event.pointerType === 'mouse') showCursor({...point,down:false});
};
paper.onlostpointercapture = event => { if (pointer === event.pointerId) reset() };
paper.onpointerleave = () => { if (!camera && pointer === null) showCursor(null) };

function brush(color, erasing) {
  reset();
  drawing.erasing = erasing;
  drawing.color = color;
  studio.style.setProperty('--ink', erasing ? '#fff' : color);
  $('eraser').setAttribute('aria-pressed', erasing);
  for (const el of $('palette').children) {
    el.setAttribute('aria-pressed', !erasing && el.dataset.color === color);
  }
}
for (const [title,color] of Object.entries({
  Жёлтый:drawing.color, Коралловый:'#ff635d', Розовый:'#ff75cf', Фиолетовый:'#a892ff',
  Голубой:'#45caff', Мятный:'#38edbe', Белый:'#ffffff', Чёрный:'#05050b'
})) {
  const button = document.createElement('button');
  button.title = title;
  button.setAttribute('aria-label',title);
  button.dataset.color = color;
  button.style.setProperty('--swatch',color);
  button.onclick = () => brush(color,false);
  $('palette').append(button);
}
brush(drawing.color,false);
$('eraser').onclick = () => brush(drawing.color,!drawing.erasing);
$('size').oninput = () => {
  reset();
  drawing.size = Number($('size').value);
  studio.style.setProperty('--size',drawing.size + 'px');
};
for (const action of ['undo','redo','clear']) {
  $(action).onclick = () => { reset(); drawing.edit(action) };
}
$('save').onclick = () => { reset(); drawing.save() };
$('camera').onclick = () => control(true);
$('manual').onclick = () => control(false);
$('start').onclick = () => start(camera);
$('toggle').onclick = () => start(!camera);
$('resume').onclick = () => start(true);
$('alternative').onclick = () => start(false);
$('help').onclick = () => { reset(); rules.showModal() };

document.addEventListener('keydown', event => {
  if (mode !== 'live' || rules.open || !(event.ctrlKey || event.metaKey)) return;
  if (event.code === 'KeyZ' || event.code === 'KeyY') {
    event.preventDefault();
    $(event.shiftKey || event.code === 'KeyY' ? 'redo' : 'undo').click();
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) return;
  reset();
  if (camera && (mode === 'live' || mode === 'loading')) {
    stop();
    panel('pause','Камера на паузе','Рисунок остался на холсте.');
  }
});
window.addEventListener('pagehide',stop);
