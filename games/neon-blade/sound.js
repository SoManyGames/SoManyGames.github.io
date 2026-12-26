// The continuous motor changes pitch with blade speed. Transients use filtered noise.
let context, master, motor, hum, noise;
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
  motor = context.createOscillator();
  motor.type = 'triangle';
  hum = context.createGain();
  hum.gain.value = 0;
  motor.connect(hum).connect(master);
  motor.start();
  noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
  const channel = noise.getChannelData(0);
  for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1;
}

export function buzz(speed) {
  if (!context) return;
  const amount = Math.min(1, speed / 3);
  motor.frequency.setTargetAtTime(82 + amount * 138, context.currentTime, .052);
  hum.gain.setTargetAtTime(speed < 0 ? 0 : .045 + amount * .095, context.currentTime, .045);
}

export function sound(event) {
  if (!context || !enabled) return;
  const damage = event === 'damage', swing = event === 'swing';
  const time = context.currentTime, length = damage ? .5 : swing ? .18 : .28;
  const source = context.createBufferSource(), gain = context.createGain(), filter = context.createBiquadFilter();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(damage ? 400 : swing ? 360 : 5600, time);
  filter.frequency.exponentialRampToValueAtTime(swing ? 2450 : 95, time + length);
  gain.gain.setValueAtTime(.001, time);
  gain.gain.exponentialRampToValueAtTime(swing ? .25 : .85, time + .017);
  gain.gain.exponentialRampToValueAtTime(.001, time + length);
  source.connect(filter).connect(gain).connect(master);
  source.start();
  source.stop(time + length);
  if (swing) return;
  const pulse = context.createOscillator(), envelope = context.createGain();
  pulse.type = damage ? 'sawtooth' : 'triangle';
  pulse.frequency.setValueAtTime(damage ? 130 : 790, time);
  pulse.frequency.exponentialRampToValueAtTime(damage ? 34 : 64, time + length*.7);
  envelope.gain.setValueAtTime(.16, time);
  envelope.gain.exponentialRampToValueAtTime(.001, time + length);
  pulse.connect(envelope).connect(master);
  pulse.start();
  pulse.stop(time + length);
}
