import { kitten, paw } from './kitten.js?v=1';

function gradient(g, y, end, ...colors) {
  const grad = g.createLinearGradient(0,y,0,end);
  colors.forEach((c,i) => grad.addColorStop(i / (colors.length-1),c));
  return grad;
}

function sparkle(g,x,y,r,color) {
  g.save();
  g.translate(x,y);
  g.scale(r,r);
  g.fillStyle = color;
  g.fill(new Path2D('M0 -1 C.12 -.23 .2 -.14 .83 0 C.2 .14 .12 .23 0 1 C-.12 .23 -.2 .14 -.83 0 C-.2 -.14 -.12 -.23 0 -1Z'));
  g.restore();
}

function star(g,x,y,size,tilt,heart = false) {
  g.save();
  g.translate(x,y);
  g.scale(size/40,size/40);
  g.rotate(tilt);
  const path = new Path2D(heart
    ? 'M0 -21 C-24 -58 -70 -12 0 34 C70 -12 24 -58 0 -21'
    : 'M-8 -31 Q0 -47 8 -31 L16 -16 L34 -12 Q49 -9 36 4 L24 16 L25 31 Q26 46 12 38 L0 31 L-19 38 Q-31 42 -27 26 L-24 13 L-37 -2 Q-47 -15 -31 -16 L-16 -17Z');
  g.lineJoin = g.lineCap = 'round';
  g.lineWidth = 6;
  g.strokeStyle = '#fff9ee';
  g.translate(0,5);
  g.stroke(path);
  g.fillStyle = heart ? '#eb437d' : '#f78b32';
  g.fill(path);
  g.translate(0,-5);
  g.stroke(path);
  g.fillStyle = heart ? gradient(g,-29,28,'#ffb8d7','#ff5792') : gradient(g,-29,28,'#fff797','#ffb125');
  g.fill(path);
  g.strokeStyle = '#fffce4';
  g.stroke(new Path2D(heart ? 'M-23 -10 Q-22 -21 -13 -20' : 'M-6 -15 L0 -27'));
  g.restore();
}

function cloud(g,x,y,r) {
  g.save();
  g.translate(x,y);
  g.scale(r,r);
  const path = new Path2D('M-7 2 Q-6 -.2 -4 .36 Q-3.6 -.04 -2.91 .36 Q-2.6 -.14 -2 -.04 Q-1.6 -.58 -1 -.43 C-.8 -1.24 .5 -1.32 .81 -.56 Q1.55 -.91 2 -.15 Q2.85 -.33 3.1 .35 Q4.1 -.45 5.2 .18 Q6.5 -.2 7 2 V12 H-7Z');
  g.fillStyle = gradient(g,-1,.45,'#fffae8','#ffd5df','#d3acfa');
  g.fill(path);
  g.translate(.05,.16);
  g.fillStyle = gradient(g,-1,.7,'#ffdded','#debaff','#ae99f2');
  g.fill(path);
  g.restore();
}

function sky(g,w,h,portrait) {
  g.fillStyle = gradient(g,0,h,'#5030b1','#7754e3','#b774ec','#ffabd2','#ffddaa');
  g.fillRect(0,0,w,h);
  const unit = Math.min(w,h);
  const halo = g.createRadialGradient(w*.68,h*.55,0,w*.68,h*.55,w*.55);
  halo.addColorStop(0,'#ffd3eaaa');
  halo.addColorStop(1,'#ffb4f000');
  g.fillStyle = halo;
  g.fillRect(0,0,w,h);
  let seed = 12;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i=0;i<165;i++) {
    const x = rand()*w, y = rand()*h;
    if (portrait ? Math.abs(x/w-.5)<.37 && y/h>.48 : x/w>.12 && x/w<.48 && y/h>.26 && y/h<.73) continue;
    const r = (rand()*.004+.001)*unit;
    if (i%6 === 0) sparkle(g,x,y,3.8*r,'#fffbeeac');
    else {
      g.fillStyle = i%2 ? '#fff5d982' : '#fedcff59';
      g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
    }
  }
  g.save();
  g.globalAlpha = .4;
  cloud(g,-.06*w,.66*h,.24*unit);
  cloud(g,1.05*w,.47*h,.21*unit);
  g.restore();
  for (let i=0;i<8;i++) cloud(g,(i-.2)*w/6, h*1.04, (.21+rand()*.08)*unit);
  cloud(g,-.08*w,.88*h,unit*.29);
  cloud(g,w*1.05,.82*h,unit*.32);
  cloud(g,w*.75,1.06*h,unit*.19);
  cloud(g,w*.09,1.06*h,unit*.18);
  if (!portrait) {
    star(g,w*.087,h*.19,unit*.04,-.35);
    star(g,w*.48,h*.75,unit*.037,.25);
    star(g,w*.925,h*.105,unit*.045,.32);
    sparkle(g,w*.46,h*.13,.027*unit,'#fff9c5');
    sparkle(g,w*.071,h*.63,.023*unit,'white');
  } else star(g,w*.84,h*.069,unit*.045,.32);
}

// The menu and catalog cover use the same animated character as the camera.
export function portrait(g,x,y,size,t,coat,cover = false) {
  g.save();
  g.translate(x,y);
  g.scale(size/550,size/550);
  const beat = Math.sin(t*2);
  const pulse = (a,b) => Math.max(0,1-Math.abs(t%6-a)/b);
  const wink = cover ? 1 : pulse(1.7,.32);
  const blink = pulse(4.9,.15);
  g.save();
  g.translate(0,beat*5);
  g.rotate(.095+Math.sin(t*1.6)*.035);
  kitten(g,coat,{open:.72+.08*beat,smileL:1,smileR:1,blinkL:blink,blinkR:blink+wink,
    browR:.14+wink*.8,lookX:-.22+.16*Math.cos(t*2),yaw:-.12});
  g.restore();
  cloud(g,0,264,114);
  for (const sign of [-1,1]) {
    g.save();
    g.translate(121*sign,180+sign*3*beat);
    g.rotate(sign*.14);
    paw(g);
    g.restore();
  }
  star(g,-246,-171+beat*6,39,-.33,true);
  star(g,250,-82-beat*7,31,.38,true);
  sparkle(g,-254,-118-beat*5,18,'#fffcc6');
  sparkle(g,260,-142+beat*5,15,'#fffcc6');
  sparkle(g,197,173,22,'#fff');
  g.restore();
}

export function paintMenu(back,front,coat,time,resize) {
  const w = front.width, h = front.height;
  const vertical = w < h*1.03;
  if (resize) sky(back.getContext('2d'),w,h,vertical);
  const g = front.getContext('2d');
  g.clearRect(0,0,w,h);
  const size = vertical ? Math.min(w*.85,h*.49) : Math.min(w*.455,h*.95);
  const x = vertical ? w*.5 : w*.5 + Math.min(.208*w,.43*h);
  const y = vertical ? h*.27 : h*.545;
  portrait(g,x,y,size,time,coat);
  if (vertical) {
    cloud(g,0,h*1.09,w*.22);
    cloud(g,w,h*1.07,w*.23);
    star(g,w*.099,h*.855,size*.061,-.28);
    sparkle(g,w*.897,h*.807,size*.043,'#fff8dd');
    sparkle(g,w*.85,h*.853,size*.022,'#fff');
    sparkle(g,w*.08,h*.5,size*.033,'white');
  }
}

export function cover(canvas) {
  const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  sky(g,w,h,false);
  portrait(g,.5*w,.547*h,1.035*h,0,0,true);
  star(g,w*.14,h*.57,h*.08,-.2);
  star(g,w*.86,h*.68,h*.063,.22);
}
