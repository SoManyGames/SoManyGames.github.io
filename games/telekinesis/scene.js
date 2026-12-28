import {colors, drawRelic, glow, line} from './relics.js?v=1';

const {sin, cos, PI} = Math;
const tau = PI * 2;

function arc(c, r, color, width, start = 0, end = tau) {
  c.beginPath();
  c.arc(0,0,r,start,end);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function star(c, x, y, r, color) {
  c.beginPath();
  for(let i=0; i<8; i++) {
    const s = i%2 ? r*.24 : r;
    c.lineTo(x + cos(i*PI/4)*s, y + sin(i*PI/4)*s);
  }
  c.fillStyle = color;
  c.fill();
}

function portal(c, time, lit) {
  const edge = lit ? '#73fff4' : '#ffc761';
  c.save();
  glow(c,0,0,144,edge,lit ? .56 : .17);
  arc(c,100,'#3f190ead',14);
  arc(c,100,edge,10);
  arc(c,101,'#91481d',6);
  arc(c,97,'#fffed5',3);
  arc(c,88,edge,1.3);
  arc(c,114,edge,1);
  c.rotate(time*.31);
  for (let i=0;i<48;i++) {
    c.rotate(tau/48);
    line(c,[[0,99],[0, i%3 ? 103 : 110]],'#fffcd0',i%3 ? 1.8 : 3);
    if (i%6===0) {
      line(c,[[0,88],[9,100],[0,119],[-9,100]],'#fffbc6',2,'#63351a');
      star(c,0,101,6,edge);
    }
  }
  c.rotate(-time*.83);
  for (let i=0;i<4;i++) {
    c.rotate(PI/2);
    arc(c,121,'#fff4c9',2,0,.62);
    glow(c,0,99,36,edge);
    star(c,0,99,13,'#fffde6');
  }
  c.restore();
}

function halo(c, t, locked) {
  const color = locked ? '#66fff9' : '#fff1aa';
  glow(c,0,0,177,color,.74);
  c.save();
  c.rotate(t*(locked ? .9 : .4));
  arc(c,121,'#062b38aa',6);
  arc(c,121,color,2);
  for (let i=0; i<4; i++) {
    c.rotate(PI/2);
    arc(c,132,color,3,.18,1.38);
    line(c,[[0,114],[9,130],[0,146],[-9,130]],'#ffffff',2,color);
  }
  c.restore();
}

function mote(c, x, y, r, color) {
  c.fillStyle=color;
  c.beginPath();
  c.arc(x,y,r,0,tau);
  c.fill();
}

function thread(c, hand, to, w, h, color, t) {
  const x = hand.palmX*w, y = hand.palmY*h;
  glow(c,x,y,Math.min(w,h)*.081,color,.72);
  for(let i=0;i<3;i++) {
    const angle=t*5+i*tau/3;
    c.beginPath();
    c.moveTo(x,y);
    c.quadraticCurveTo((x+to.x*w)*.5+cos(angle)*24,(y+to.y*h)*.5+sin(angle)*16,to.x*w,to.y*h);
    c.strokeStyle=color+'aa';
    c.lineWidth=i ? 1 : 2;
    c.stroke();
  }
}

export class Scene {
  bursts = [];
  trail = [];

  constructor(canvas) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d');
  }

  resize(w,h) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2, 2200 / Math.max(w,h));
    this.canvas.width = Math.round(w*dpr);
    this.canvas.height = Math.round(h*dpr);
    this.c.setTransform(dpr,0,0,dpr,0,0);
  }

  burst(event, item, time) {
    this.bursts.push({time, x:item.x, y:item.y, color:colors[item.shape], event});
  }

  draw(world, camera, cursor) {
    const {w,h,time,gate,held,hover,hand,radius} = world;
    const c = this.c;
    c.clearRect(0,0,w,h);
    c.save();
    c.translate(gate.x*w,gate.y*h);
    const scale = world.gateRadius / 100;
    c.scale(scale,scale);
    portal(c,time,world.inRing);
    c.restore();

    if (camera && hand) thread(c,hand,held || hover || hand,w,h,held ? '#75ffff' : '#fff0ac',time);
    if (held && (held.state !== 'held' || held === this.lastHeld)) {
      this.trail.push({x:held.x,y:held.y,time});
    }
    this.lastHeld = held;
    this.trail = this.trail.filter(p=>time-p.time<.21);
    for(const p of this.trail) {
      glow(c,p.x*w,p.y*h,radius*.98,'#28eee9',.22*(1-(time-p.time)/.21));
    }

    const order = [...world.items].sort((a,b)=>a.z-b.z);
    for (const item of order) {
      if (!item.opacity) continue;
      const r = radius * item.z;
      const x = item.x*w, y = item.y*h;
      const color = colors[item.shape];
      if (!camera) {
        c.save();
        c.translate(x,.84*h);
        c.scale(1,.17);
        glow(c,0,0,r*1.35,'#000611',item.opacity*.73);
        glow(c,0,0,r*.82,color,item.opacity*.32);
        c.restore();
      }
      c.save();
      c.globalAlpha = item.opacity;
      c.translate(x,y);
      c.scale(r/100,r/100);
      glow(c,0,6,171,'#050611',.86);
      glow(c,0,0,142,color,.54);
      if (item === held || item === hover) halo(c,time,item === held);
      if (item.state === 'flying') {
        c.save();
        c.scale(1/item.z,1/item.z);
        arc(c,100+90*item.z,color+'99',2.2);
        c.restore();
      }
      drawRelic(c,item);
      for (let i=0;i<16;i++) {
        const a = i*2.39+time*(.21+.06*(i%4));
        const d = 121 + 18*sin(i+time);
        const s = .4+.6*Math.abs(sin(i+time*2));
        if (i%4) mote(c,d*cos(a),d*sin(a),s*2.4,color);
        else star(c,d*cos(a),d*sin(a),s*7,'#fffce7');
      }
      c.restore();
    }

    const point = camera ? hand : cursor;
    if (point && !held) {
      c.save();
      c.translate(point.x*w,point.y*h);
      const r = hover ? 7 : 12;
      arc(c,r,'#082935bd',4);
      arc(c,r,'#fffce5',1.8);
      mote(c,0,0,2.4,'#ffffff');
      c.restore();
    }

    this.bursts = this.bursts.filter(b=>time-b.time<.64);
    for (const b of this.bursts) {
      const t = (time-b.time)/.64;
      const hit = b.event === 'hit';
      const color = hit ? '#ffdf78' : b.color;
      c.save();
      c.translate(b.x*w,b.y*h);
      c.globalAlpha = (1-t)**2;
      const d = Math.sqrt(t)*radius*(hit ? 3.8 : 2.4);
      glow(c,0,0,d+1,color,.7);
      arc(c,d,color,3);
      for(let i=0;i<(hit ? 46 : 20);i++) {
        const a = i*2.4;
        const len = d*(.5+.64*Math.abs(sin(i*11)));
        star(c,len*cos(a),len*sin(a)+t*t*62,i%3 ? 4 : 8,i%2 ? '#fffbde' : color);
      }
      c.restore();
    }
  }
}
