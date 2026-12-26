import { Match, beatMs, outcome, matchResultMs } from './match.js?v=4';

// Use the referee's schedule, mapped to performance.now(). No local random choice.
export class FriendMatch extends Match {
  constructor(seat, send) {
    super();
    this.seat = seat;
    this.send = send;
    this.wait();
  }

  receive(msg, now, localTime) {
    if (msg.type === 'pause') {
      this.paused = msg.paused;
      this.scheduled = null;
      this.announced = false;
      this.seen = -Infinity;
      if (!this.showingResult) this.wait();
    } else if (msg.type === 'start') {
      this.scheduled = { ...msg, at: localTime(msg.at) };
    } else if (msg.type === 'retry' && msg.id === this.id) {
      this.wait();
      this.announced = false;
      this.phase = 'retry';
      this.until = now + 1250;
    } else if (msg.type === 'score' && msg.id === this.id && this.phase === 'locked') {
      this.hand = msg.moves[this.seat];
      this.choice = msg.moves[1 - this.seat];
      this.you = msg.scores[this.seat];
      this.bot = msg.scores[1 - this.seat];
      this.result = outcome(this.hand, this.choice);
      this.phase = 'reveal';
      this.until = localTime(msg.next);
      this.announced = false;
      this.ready = null;
    }
  }

  get showingResult() { return this.phase === 'reveal' || this.phase === 'final' }

  step(now, hand, connected) {
    if (this.showingResult || this.phase === 'retry') {
      if (now >= this.until) {
        if (this.over) {
          this.you = this.bot = 0;
          this.round = 1;
        } else if (this.phase !== 'retry') this.round++;
        this.wait();
      } else if (this.phase === 'reveal' && this.over && this.until - now <= matchResultMs) {
        this.phase = 'final';
      }
    }
    if (this.phase === 'waiting') this.observe(now, hand);
    if (!connected || this.paused || this.phase === 'locked') return;
    if (this.scheduled && now >= this.scheduled.at) {
      const { id, round, at } = this.scheduled;
      this.scheduled = null;
      this.wait();
      this.id = id;
      this.round = round;
      this.phase = 'count';
      this.at = at + beatMs * 2;
    }
    if (this.phase === 'count') {
      this.observe(now, hand);
      this.beat = now >= this.at ? 3 : now >= this.at - beatMs ? 2 : 1;
      if (now - this.at < 2300 && this.captured(now, hand)) {
        this.phase = 'locked';
        this.send({ type: 'move', hand, id: this.id });
      }
      return;
    }
    // Prepare the next countdown during the recap, keeping the scored hand on screen.
    if (this.scheduled || (this.phase !== 'waiting' && this.until - now > 950)) return;
    if (hand !== undefined) this.seen = hand ? now : -Infinity;
    if (!(now - this.seen < 320)) this.ready = null;
    else this.ready ??= now;
    const ready = this.ready !== null && now - this.ready >= (this.id ? 0 : 500);
    if (ready !== !!this.announced) {
      this.announced = ready;
      this.send({ type: 'ready', value: ready });
    }
  }
}
