import { beatMs, revealMs, roundResultMs, matchResultMs, outcome } from '../../games/rps/match.js';

// One referee per call. Only this object sees a move before both hands are locked.
export class Duel {
  id = 0;
  round = 1;
  scores = [0, 0];
  earliest = 0;
  ready = [false, false];
  away = [false, false];
  moves = [null, null];
  active = false;

  reset() {
    this.active = false;
    this.moves.fill(null);
    this.ready.fill(false);
  }

  expire(now) {
    if (!this.active || now < this.deadline) return;
    this.reset();
    this.earliest = now + 1250;
    return { type: 'retry', id: this.id };
  }

  receive(seat, msg, now) {
    if (msg.type === 'away' && typeof msg.value === 'boolean') {
      this.away[seat] = msg.value;
      this.reset();
      return { type: 'pause', paused: this.away.some(Boolean) };
    }
    if (this.away.some(Boolean)) return;
    if (msg.type === 'ready' && !this.active && typeof msg.value === 'boolean') {
      this.ready[seat] = msg.value;
      if (!this.ready.every(Boolean)) return;
      this.active = true;
      const at = Math.max(now + 400, this.earliest);
      this.fa = at + beatMs * 2;
      this.deadline = this.fa + 2700;
      return { type: 'start', id: ++this.id, at, round: this.round };
    }
    if (!this.active || msg.type !== 'move' || msg.id !== this.id) return;
    if (now >= this.deadline) return this.expire(now);
    if (this.moves[seat] || now < this.fa || !['rock', 'paper', 'scissors'].includes(msg.hand)) return;
    this.moves[seat] = msg.hand;
    if (!this.moves.every(Boolean)) return;
    const result = outcome(...this.moves);
    if (result !== 'draw') this.scores[result === 'win' ? 0 : 1]++;
    const score = { type: 'score', id: this.id, moves: [...this.moves], scores: [...this.scores] };
    this.reset();
    this.earliest = now + revealMs + roundResultMs;
    if (this.scores.includes(3)) {
      this.round = 1;
      this.scores.fill(0);
      this.earliest += matchResultMs;
    } else this.round++;
    return { ...score, next: this.earliest };
  }
}
