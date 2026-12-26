// A short sweep of filtered noise follows fast passes of the steel blade.
let context, master, noise;
let enabled = true;
const button = document.getElementById('sound');
try { enabled = localStorage.getItem('smg-audio') !== 'off'; } catch {}

function reflect() {
  button.setAttribute('aria-pressed', String(enabled));
  button.title = (enabled ? 'Выключить' : 'Включить') + ' звуки';
  button.setAttribute('aria-label', button.title);
  if (master) master.gain.value = +enabled;
}
reflect();
button.onclick = () => {
  enabled = !enabled;
  reflect();
  try { localStorage.setItem('smg-audio', enabled ? 'on' : 'off'); } catch {}
};

export function power(active) {
  if (!active) {
    context?.close().catch(() => {});
    context = master = undefined;
    return;
  }
  if (context) return;
  try { context = new (window.AudioContext || window.webkitAudioContext)(); }
  catch { return; }
  context.resume().catch(() => {});
  master = context.createGain();
  master.connect(context.destination);
  reflect();
  noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const channel = noise.getChannelData(0);
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
}

export function swing(speed) {
  if (!context || !enabled) return;
  const time = context.currentTime, length = .27;
  const source = context.createBufferSource(), gain = context.createGain(), filter = context.createBiquadFilter();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.Q.value = 1.6;
  filter.frequency.setValueAtTime(420, time);
  filter.frequency.exponentialRampToValueAtTime(Math.min(2300,800 + speed*120), time+.07);
  filter.frequency.exponentialRampToValueAtTime(190, time+length);
  gain.gain.setValueAtTime(.001, time);
  gain.gain.exponentialRampToValueAtTime(Math.min(.44,speed*.038), time+.055);
  gain.gain.exponentialRampToValueAtTime(.001, time+length);
  source.connect(filter).connect(gain).connect(master);
  source.start();
  source.stop(time+length);
}
