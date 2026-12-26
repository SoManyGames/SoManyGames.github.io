const endpoint = 'wss://smg-rps-rooms.k-akulin-official.workers.dev/v1/';
const closed = {
  full: 'В комнате уже двое. Попроси новую ссылку.',
  expired: 'Срок приглашения истёк. Создайте новую комнату.',
  left: 'Друг вышел из комнаты. Звонок завершён.'
};
const failed = 'Видеосвязь недоступна. Попробуйте другую сеть или отключите VPN.';

export function invitation() {
  return /^#room=([a-f0-9]{32})$/.exec(parent.location.hash)?.[1];
}

export class Call {
  muted = false;
  quiet = false;
  reported = false;
  away = false;
  offset = null;
  best = Infinity;
  lastPong = performance.now();
  incoming = Promise.resolve();

  constructor(code, stream, remote, notify, exit) {
    this.host = !code;
    this.stream = stream;
    this.remote = remote;
    this.notify = notify;
    this.exit = exit;
    const socket = this.socket = new WebSocket(endpoint + (code || 'new'));
    socket.onopen = () => {
      this.ping();
      this.sample = setTimeout(() => this.ping(), 600);
    };
    socket.onmessage = e => {
      if (this.closed) return;
      const msg = JSON.parse(e.data);
      if (msg.type === 'pong') {
        const now = this.lastPong = performance.now();
        const delay = now - msg.sent;
        if (delay < this.best) {
          this.best = delay;
          this.offset = msg.now - (msg.sent + now) / 2;
        }
        return;
      }
      if (msg.type === 'pair' || msg.type === 'signal') {
        // Process candidates in order, even while setRemoteDescription is pending.
        this.incoming = this.incoming.then(() => {
          if (!this.closed) return msg.type === 'pair' ? this.pair() : this.signal(msg);
        }).catch(() => this.fail(failed));
      } else this.notify(msg);
    };
    socket.onclose = e => this.fail(closed[e.reason] || 'Связь с комнатой потеряна. Попробуй ещё раз.');
    this.heartbeat = setInterval(() => {
      if (performance.now() - this.lastPong > 35000) this.fail('Нет связи с комнатой. Проверь интернет.');
      else this.ping();
    }, 10000);
  }

  ping() { this.send({ type: 'ping', sent: performance.now() }) }
  send(msg) {
    if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(msg));
  }

  async pair() {
    this.notify({ type: 'connecting' });
    const pc = this.pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }]
    });
    this.timeout = setTimeout(() => this.fail(failed), 22000);
    pc.onicecandidate = ({candidate}) => {
      if (candidate && !this.closed) this.send({ type: 'signal', candidate });
    };
    pc.ontrack = ({streams}) => {
      if (this.closed) return;
      this.remote.srcObject = streams[0];
      this.remote.play().catch(() => {
        if (!this.closed && this.remote.paused) this.notify({ type: 'play' });
      });
    };
    const stateChanged = () => {
      if (this.closed) return;
      const state = pc.connectionState || pc.iceConnectionState;
      if (state === 'connected' || state === 'completed') {
        clearTimeout(this.timeout);
        this.restarting = false;
        this.connected = true;
        this.notify({ type: 'connected' });
        this.sync();
      } else if (state === 'disconnected' || state === 'failed') {
        if (this.restarting) return;
        this.restarting = true;
        this.connected = false;
        this.sync();
        this.notify({ type: 'connecting' });
        clearTimeout(this.timeout);
        this.timeout = setTimeout(() => this.fail(failed), 12000);
        if (this.host) this.offer(true).catch(() => this.fail(failed));
      }
    };
    if ('connectionState' in pc) pc.onconnectionstatechange = stateChanged;
    else pc.oniceconnectionstatechange = stateChanged;
    for (const track of this.stream.getTracks()) pc.addTrack(track, this.stream);
    if (this.host) await this.offer(false);
  }

  async offer(iceRestart) {
    await this.pc.setLocalDescription(await this.pc.createOffer({iceRestart}));
    this.send({ type: 'signal', description: this.pc.localDescription });
  }

  async signal({candidate, description}) {
    if (candidate) return this.pc.addIceCandidate(candidate);
    if (description?.type !== (this.host ? 'answer' : 'offer')) return;
    await this.pc.setRemoteDescription(description);
    if (!this.host) {
      await this.pc.setLocalDescription(await this.pc.createAnswer());
      this.send({ type: 'signal', description: this.pc.localDescription });
    }
  }

  sync() {
    for (const track of this.stream.getTracks()) {
      track.enabled = !this.away && (track.kind === 'video' || !this.muted);
    }
    this.remote.muted = this.away || this.quiet;
    if (!this.pc) return;
    this.send({ type: 'mic', muted: this.muted });
    const away = this.away || !this.connected;
    if (away !== this.reported) {
      this.reported = away;
      this.send({ type: 'away', value: away });
    }
  }

  fail(reason) {
    if (!this.closed) this.exit(reason);
  }

  close() {
    this.closed = true;
    clearTimeout(this.timeout);
    clearTimeout(this.sample);
    clearInterval(this.heartbeat);
    this.socket.close(1000);
    this.pc?.close();
    this.remote.srcObject = null;
  }
}
