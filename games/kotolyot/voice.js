'use strict';

// YIN: find the first clear minimum of the normalized difference function.
// Downsample once per window and reuse the buffers, including on mobile.
function makeDetector(rate, size) {
  const stride = Math.max(1, Math.round(rate / 12000));
  const hz = rate / stride;
  const samples = new Float32Array(Math.floor(size / stride));
  const first = Math.floor(hz / 900), last = Math.ceil(hz / 60);
  const error = new Float32Array(last + 2);
  const count = samples.length - last - 1;
  function detect(input) {
    // Measure the incoming level independently from pitch confidence.
    // A constant offset from the sound card is not an audible signal.
    let sum = 0, power = 0;
    for (let i = 0; i < input.length; i++) {
      sum += input[i];
      power += input[i] * input[i];
    }
    detect.rms = Math.sqrt(Math.max(0, power / input.length - (sum / input.length) ** 2));
    if (detect.rms < .00018) return 0;
    for (let i = 0, k = 0; i < samples.length; i++) {
      let a = 0;
      for (let j = 0; j < stride; j++) a += input[k++];
      samples[i] = a / stride;
    }
    // Suppress high-frequency hiss before comparing periods. Four passes of a
    // two-sample moving average implement the [1,4,6,4,1] / 16 low-pass filter.
    for (let pass = 0; pass < 4; pass++) {
      for (let i = samples.length - 1; i > 0; i--) samples[i] = (samples[i] + samples[i-1]) / 2;
    }
    let total = 0;
    for (let lag = 1; lag <= last + 1; lag++) {
      let diff = 0;
      for (let i = 0; i < count; i++) diff += (samples[i] - samples[i + lag]) ** 2;
      total += diff;
      error[lag] = total ? lag * diff / total : 1;
      const t = lag - 1;
      if (t < first || error[t] > .26 || error[t] > error[lag] || error[t] >= error[t-1]) continue;
      const offset = (error[t-1] - error[lag]) / (2 * (error[t-1] + error[lag] - 2 * error[t]));
      const f = hz / (t + offset);
      return f >= 60 && f <= 900 ? f : 0;
    }
    return 0;
  }
  detect.rms = 0;
  return detect;
}

const median = values => [...values].sort((a,b) => a - b)[Math.floor(values.length / 2)];

class VoicePitch {
  constructor(center = 0) {
    this.center = center;
    this.notes = [];
    this.lastTone = -Infinity;
    this.progress = 0;
    this.hz = 0;
  }

  update(hz, now) {
    if (now - this.lastTone > (this.center ? 220 : 400)) {
      this.notes.length = 0;
      this.progress = 0;
      this.hz = 0;
    }
    if (!hz) return null;
    this.lastTone = now;
    this.notes.push(hz);
    if (!this.center) {
      if (this.notes.length > 26) this.notes.shift();
      this.hz = median(this.notes.slice(-3));
      const mid = median(this.notes);
      const stable = this.notes.filter(f => Math.abs(Math.log2(f / mid)) < .15);
      this.progress = Math.min(1, stable.length / 16);
      if (this.progress < 1) return null;
      this.center = median(stable);
      this.notes = [this.center, this.center, this.center];
    }
    if (this.notes.length > 3) this.notes.shift();
    if (this.notes.length < 2) return null;
    // Continuous log-frequency offset. Four semitones reach either edge.
    this.hz = median(this.notes);
    return Math.max(-1, Math.min(1, 3 * Math.log2(this.hz / this.center)));
  }
}

class VoiceInput {
  constructor(center, onDisconnect) {
    this.pitch = new VoicePitch(center);
    this.onDisconnect = onDisconnect;
    this.lastRead = -Infinity;
    this.lastSound = -Infinity;
    this.level = 0;
    this.closed = false;
  }

  async open(deviceId) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || !navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
    this.ctx = new Context();
    this.ctx.resume().catch(() => {});
    const audio = { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    if (deviceId) audio.deviceId = { exact: deviceId };
    const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
    if (this.closed) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    this.stream = stream;
    this.track = stream.getAudioTracks()[0];
    this.track.onended = () => { if (!this.closed) this.onDisconnect(); };
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    this.source = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2 ** Math.ceil(Math.log2(this.ctx.sampleRate * .042));
    this.source.connect(this.analyser);
    // Keep the graph rendering even on devices that suspend unconnected nodes.
    const silent = this.ctx.createGain();
    silent.gain.value = 0;
    this.analyser.connect(silent).connect(this.ctx.destination);
    this.wave = new Float32Array(this.analyser.fftSize);
    this.detect = makeDetector(this.ctx.sampleRate, this.wave.length);
  }

  get muted() {
    return this.track.muted || !this.track.enabled || this.ctx.state !== 'running';
  }

  read(now) {
    if (now - this.lastRead < 20) return null;
    this.lastRead = now;
    if (this.muted) this.wave.fill(0);
    else this.analyser.getFloatTimeDomainData(this.wave);
    const hz = this.detect(this.wave);
    const rms = this.detect.rms;
    if (rms >= .00018) this.lastSound = now;
    const level = Math.min(1, Math.max(0, (20 * Math.log10(rms) + 85) / 70));
    this.level = Math.max(level, this.level * .84);
    return this.pitch.update(hz, now);
  }

  close() {
    this.closed = true;
    this.stream?.getTracks().forEach(t => t.stop());
    this.source?.disconnect();
    this.ctx?.close().catch(() => {});
  }
}

if (typeof module !== 'undefined') module.exports = { makeDetector, VoicePitch };
