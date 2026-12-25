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
  return function detect(input) {
    let sum = 0;
    for (let i = 0, k = 0; i < samples.length; i++) {
      let a = 0;
      for (let j = 0; j < stride; j++) a += input[k++];
      samples[i] = a / stride;
      sum += samples[i] ** 2;
    }
    if (sum / samples.length < .003 ** 2) return 0;
    let total = 0;
    for (let lag = 1; lag <= last + 1; lag++) {
      let diff = 0;
      for (let i = 0; i < count; i++) diff += (samples[i] - samples[i + lag]) ** 2;
      total += diff;
      error[lag] = total ? lag * diff / total : 1;
      const t = lag - 1;
      if (t < first || error[t] > .16 || error[t] > error[lag] || error[t] >= error[t-1]) continue;
      const offset = (error[t-1] - error[lag]) / (2 * (error[t-1] + error[lag] - 2 * error[t]));
      const f = hz / (t + offset);
      return f >= 60 && f <= 900 ? f : 0;
    }
    return 0;
  };
}

const median = values => [...values].sort((a,b) => a - b)[Math.floor(values.length / 2)];

class VoicePitch {
  constructor(center = 0) {
    this.center = center;
    this.notes = [];
    this.lastTone = -Infinity;
    this.progress = 0;
  }

  update(hz, now) {
    if (now - this.lastTone > 220) {
      this.notes.length = 0;
      this.progress = 0;
    }
    if (!hz) return null;
    this.lastTone = now;
    this.notes.push(hz);
    if (!this.center) {
      if (this.notes.length > 22) this.notes.shift();
      const mid = median(this.notes);
      const stable = this.notes.filter(f => Math.abs(Math.log2(f / mid)) < .09);
      this.progress = Math.min(1, stable.length / 19);
      if (this.progress < 1) return null;
      this.center = median(stable);
      this.notes = [this.center, this.center, this.center];
    }
    if (this.notes.length > 3) this.notes.shift();
    if (this.notes.length < 2) return null;
    // Continuous log-frequency offset. Four semitones reach either edge.
    return Math.max(-1, Math.min(1, 3 * Math.log2(median(this.notes) / this.center)));
  }
}

class VoiceInput {
  constructor(center, onDisconnect) {
    this.pitch = new VoicePitch(center);
    this.onDisconnect = onDisconnect;
    this.lastRead = -Infinity;
    this.closed = false;
  }

  async open() {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || !navigator.mediaDevices?.getUserMedia) throw new Error('unsupported');
    this.ctx = new Context();
    await this.ctx.resume();
    if (this.closed) return;
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: false }, video: false
    });
    if (this.closed) {
      stream.getTracks().forEach(t => t.stop());
      return;
    }
    this.stream = stream;
    stream.getAudioTracks()[0].onended = () => { if (!this.closed) this.onDisconnect(); };
    this.source = this.ctx.createMediaStreamSource(stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2 ** Math.ceil(Math.log2(this.ctx.sampleRate * .042));
    this.source.connect(this.analyser);
    this.wave = new Float32Array(this.analyser.fftSize);
    this.detect = makeDetector(this.ctx.sampleRate, this.wave.length);
  }

  read(now) {
    if (now - this.lastRead < 20) return null;
    this.lastRead = now;
    this.analyser.getFloatTimeDomainData(this.wave);
    return this.pitch.update(this.detect(this.wave), now);
  }

  close() {
    this.closed = true;
    this.stream?.getTracks().forEach(t => t.stop());
    this.source?.disconnect();
    this.ctx?.close().catch(() => {});
  }
}

if (typeof module !== 'undefined') module.exports = { makeDetector, VoicePitch };
