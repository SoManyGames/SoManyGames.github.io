import { raisedTips } from './round.js?v=3';

const feed = document.getElementById('feed');
const marks = document.getElementById('marks');
const ctx = marks.getContext('2d');
let tracker, stream, frame, session = 0;

export function stopCamera() {
  session++;
  cancelAnimationFrame(frame);
  stream?.getTracks().forEach(track => track.stop());
  stream = null;
  feed.srcObject = null;
  ctx.clearRect(0, 0, marks.width, marks.height);
}

function drawHands(result) {
  if (marks.width !== feed.videoWidth || marks.height !== feed.videoHeight) {
    marks.width = feed.videoWidth;
    marks.height = feed.videoHeight;
  }
  const { width, height } = marks;
  ctx.clearRect(0, 0, width, height);
  let count = 0;
  result.landmarks.forEach((points, i) => {
    const tips = raisedTips(result.worldLandmarks[i]);
    count += tips.length;
    for (const index of tips) {
      const {x, y} = points[index];
      ctx.beginPath();
      ctx.arc(x * width, y * height, Math.min(width, height) * .017, 0, 2 * Math.PI);
      ctx.fillStyle = '#d5fa58';
      ctx.fill();
      ctx.lineWidth = Math.max(2, height / 230);
      ctx.strokeStyle = '#22183e';
      ctx.stroke();
    }
  });
  return count;
}

export async function startCamera(ready, onCount, fail) {
  const token = ++session;
  if (!navigator.mediaDevices?.getUserMedia) {
    fail('Камера недоступна. Открой игру по HTTPS или выбери режим без камеры.');
    return;
  }
  try {
    const active = await navigator.mediaDevices.getUserMedia({
      audio: false, video: { facingMode: 'user', width: { ideal: 960 }, height: { ideal: 720 } }
    });
    if (session !== token) {
      active.getTracks().forEach(track => track.stop());
      return;
    }
    stream = active;
    stream.getVideoTracks()[0].onended = () => {
      if (session === token) fail('Камера отключилась. Подключи её и попробуй снова.');
    };
    feed.srcObject = stream;
    await feed.play();
    if (session !== token) return;
    tracker ??= import('../pautina/vision.js?v=2').then(module => module.makeTracker(2))
      .catch(error => { tracker = null; throw error; });
    const detector = await tracker;
    if (session !== token) return;
    ready();
    let last = -Infinity, time = -1;
    function detect(t) {
      if (session !== token) return;
      if (feed.readyState >= 2 && feed.currentTime !== time && t - last >= 30) {
        time = feed.currentTime;
        last = t;
        try {
          const result = detector.detectForVideo(feed, t);
          onCount(drawHands(result), t);
        } catch {
          fail('Не удалось распознать руки. Попробуй снова или играй без камеры.');
          return;
        }
      }
      frame = requestAnimationFrame(detect);
    }
    frame = requestAnimationFrame(detect);
  } catch (error) {
    if (session !== token) return;
    const reasons = {
      NotAllowedError: 'Нет доступа к камере. Разреши доступ в браузере или играй без камеры.',
      NotFoundError: 'Камера не найдена. Попробуй режим без камеры.',
      NotReadableError: 'Камера занята. Закрой другие приложения с камерой.'
    };
    fail(reasons[error.name] || 'Не удалось запустить камеру. Попробуй снова или играй без камеры.');
  }
}
