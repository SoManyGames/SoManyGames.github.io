import { Duel } from './duel.js';

export default {
  fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (request.headers.get('Origin') !== 'https://somanygames.github.io') {
      return new Response('Forbidden', { status: 403 });
    }
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket' ||
        !/^\/v1\/(new|[a-f0-9]{32})$/.test(path)) {
      return new Response('Invalid room', { status: 400 });
    }
    const create = path === '/v1/new';
    const code = create ? crypto.randomUUID().replaceAll('-', '') : path.slice(4);
    return env.ROOMS.getByName(code).fetch('https://room/' + (create ? code : 'join'), request);
  }
};

// The room lives only while its creator is connected. No recordings or stored messages.
export class Room {
  clients = [];
  game = new Duel();

  fetch(request) {
    const code = new URL(request.url).pathname.slice(1);
    const seat = code === 'join' ? 1 : 0;
    const [client, socket] = Object.values(new WebSocketPair());
    const response = new Response(null, { status: 101, webSocket: client });
    socket.accept();
    if (seat !== this.clients.length || this.closed) {
      socket.close(4001, this.clients.length === 2 ? 'full' : 'expired');
      return response;
    }
    const player = { socket, last: Date.now(), quota: 100 };
    this.clients.push(player);
    socket.addEventListener('close', () => this.end('left'));
    socket.addEventListener('error', () => this.end('left'));
    socket.addEventListener('message', e => {
      const now = Date.now();
      player.quota = Math.min(100, player.quota + (now - player.last) / 100) - 1;
      player.last = now;
      if (typeof e.data !== 'string' || e.data.length > 32768 || player.quota < 0) return this.end('invalid');
      try { this.message(seat, JSON.parse(e.data), now) }
      catch { this.end('invalid') }
    });
    if (!seat) {
      this.created = Date.now();
      this.check = setInterval(() => {
        const now = Date.now();
        if (this.clients.some(p => now - p.last > 90000) ||
            (this.clients.length === 1 && now - this.created > 900000)) this.end('expired');
      }, 15000);
      socket.send(JSON.stringify({ type: 'invite', code }));
    } else this.broadcast({ type: 'pair' });
    return response;
  }

  message(seat, msg, now) {
    if (this.closed) return;
    if (msg.type === 'ping') {
      this.clients[seat].socket.send(JSON.stringify({ type: 'pong', sent: msg.sent, now }));
      return;
    }
    const peer = this.clients[1 - seat];
    if (!peer) return;
    if (msg.type === 'signal' || msg.type === 'mic') {
      peer.socket.send(JSON.stringify(msg));
      return;
    }
    const update = this.game.receive(seat, msg, now);
    if (!update) return;
    clearTimeout(this.timeout);
    if (update.type === 'start') {
      this.timeout = setTimeout(() => this.broadcast(this.game.expire(Date.now())), this.game.deadline - now);
    }
    this.broadcast(update);
  }

  broadcast(msg) {
    if (msg && !this.closed) for (const {socket} of this.clients) socket.send(JSON.stringify(msg));
  }

  end(reason) {
    if (this.closed) return;
    this.closed = true;
    clearTimeout(this.timeout);
    clearInterval(this.check);
    for (const {socket} of this.clients) socket.close(4000, reason);
    this.clients = [];
  }
}
