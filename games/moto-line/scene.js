import { axle, cursorHeight, gateWidth, pen, projection, radius, spacing } from './ride.js?v=5';
import { paintBike } from './bike.js?v=1';
import { polygon, valley } from './valley.js?v=2';

const ink = '#10212b', lime = '#d7ff45', cream = '#fff8d5';
const tau = Math.PI * 2;
function disc(c, x, y, r, color) {
  c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, tau); c.fill();
}
function stroke(c, path, color, width, offset = 0) {
  c.save();
  c.translate(0, offset);
  c.strokeStyle = color; c.lineWidth = width; c.stroke(path);
  c.restore();
}
function sparkle(c, x, y, r, color) {
  polygon(c, color, [x,y-r,x+r*.23,y-r*.2,x+r*.68,y,x+r*.2,y+r*.2,x,y+r,x-r*.2,y+r*.2,x-r*.68,y,x-r*.2,y-r*.2]);
}

function pickup(c, x, y, r, kind, t) {
  c.save(); c.translate(x, y + Math.sin(t*4)*r*.08); c.scale(r/40, r/40);
  const gold = kind === 'bolt';
  const color = gold ? '#ffe73e' : '#56feff';
  const halo = c.createRadialGradient(0,0,20,0,0,76);
  halo.addColorStop(0, gold ? '#ffee47bb' : '#3ffcffbb'); halo.addColorStop(1, '#fff57100');
  disc(c,0,0,76,halo);
  const hex = new Path2D('M0 -43L37 -21L37 21L0 43L-37 21L-37 -21Z');
  stroke(c,hex,ink,8,2);
  c.fillStyle = gold ? '#ff9d14' : '#168eda'; c.fill(hex);
  stroke(c,hex,cream,3.8);
  c.scale(.83,.83);
  c.fillStyle = color; c.fill(hex);
  polygon(c, '#ffffff78', [-37,-21,0,-43,37,-21,-37,13]);
  if (gold) {
    polygon(c, ink, [6,-34,-22,5,-3,5,-8,34,23,-7,4,-7,15,-34]);
  } else {
    polygon(c, ink, [0,-26,24,-17,20,9,13,20,0,29,-13,20,-20,9,-24,-17]);
    polygon(c, color, [0,-17,15,-11,11,8,0,19]);
  }
  sparkle(c, 44,-31,10+Math.sin(4*t)*5,'white');
  sparkle(c, -50,21,9-Math.sin(4*t)*4,cream);
  c.restore();
}

// Reflect the same steel barrier for hanging obstacles. The striped lip is
// the collision edge. The flashing chevrons point into the open space.
function barrier(c, x, y, width, up, height, time, hit, span = Infinity) {
  c.save(); c.translate(x,y);
  const k = width/100, floating = Number.isFinite(span);
  const length = floating ? span/k - 28 : height/k + 80;
  c.scale(k, up ? k : -k);
  if (hit) c.globalAlpha = .32;
  c.fillStyle = ink; c.fillRect(-42,14,84,length);
  c.fillStyle = '#384857'; c.fillRect(-36,14,72,length);
  c.fillStyle = '#53626a'; c.fillRect(-36,14,7,length);
  c.fillStyle = '#203342'; c.fillRect(22,14,14,length);
  for (let i=100; i+70<length; i+=85) {
    polygon(c, ink, [-33,i,30,i+58,30,i+70,-33,i+12]);
    polygon(c, '#283741', [30,i,-33,i+58,-33,i+70,30,i+12]);
    c.fillStyle = ink; c.fillRect(-40,i-10,80,10);
    disc(c,-33,i-5,2.4,'#a4a8a3'); disc(c,33,i-5,2.4,'#a4a8a3');
  }
  for (const end of floating ? [0,length-4] : [0]) {
    c.fillStyle = ink; c.fillRect(-51,end,102,32);
    c.fillStyle = '#f93328'; c.fillRect(-47,end+4,94,23);
    for (let i=-46; i<38; i+=31) polygon(c, cream, [i,end+27,i+14,end+4,i+29,end+4,i+15,end+27]);
  }
  c.fillStyle = '#ffa754'; c.fillRect(-47,4,94,3);
  c.fillStyle = '#ec492c'; c.fillRect(-42,33,6,54); c.fillRect(36,33,6,54);
  c.fillStyle = ink; c.fillRect(-28,37,56,46);
  for (let i=0; i<2; i++) {
    const v = 41+i*17;
    polygon(c, Math.sin(time*7-i) > 0 ? '#ffef82' : '#ff9130', [0,v,20,v+10,20,v+19,0,v+9,-20,v+19,-20,v+10]);
  }
  for (const sign of [-1,1]) {
    disc(c,42*sign,-2,7,ink);
    disc(c,42*sign,-3,4.4,Math.sin(time*7) > 0 ? '#fff47e' : '#ff4330');
  }
  c.restore();
}

function track(c, path, forecast, x, y, unit, time, boost) {
  c.lineJoin = 'round'; c.lineCap = 'round';
  const thickness = Math.max(7, unit*.194);
  stroke(c,path,'#08192377',thickness*1.25,thickness*.64);
  stroke(c,path,ink,thickness*1.25,thickness*.42);
  stroke(c,path,boost ? '#ff9420' : '#3197a2',thickness*.61,thickness*.55);
  stroke(c,path,boost ? '#fffd6e' : cream,thickness*.43,thickness*.1);
  if (forecast) {
    c.setLineDash([thickness*.36,thickness*.8]);
    c.lineDashOffset = -time * thickness*1.7;
    stroke(c,forecast,ink,thickness*.52);
    stroke(c,forecast,lime,thickness*.28);
    c.setLineDash([]);
  }
  disc(c,x,y,thickness*1.46,'#d7ff4533');
  disc(c,x,y,thickness*.94,ink); disc(c,x,y,thickness*.73,lime);
  disc(c,x,y,thickness*.3,'white');
  for (let i=0; i<5; i++) {
    const f = (time*1.8+i/5)%1, a = i*1.86;
    disc(c,x+Math.cos(a)*f*unit*.56,y+Math.sin(a)*f*unit*.51,thickness*.23*(1-f),lime);
  }
}

function rider(c, b, x, y, unit, t, boost, shield, blink) {
  c.save(); c.translate(x,y);
  if (shield) {
    disc(c,0,-unit*.13,unit*1.25,'#4efbff33');
    c.strokeStyle = '#99ffff'; c.lineWidth = unit*.044; c.stroke();
  }
  if (blink && t*10%1 < .45) c.globalAlpha = .52;
  const rear = b.wheels[0];
  if (rear.grounded || boost) {
    for (let i=0; i<16; i++) {
      const f = (t*2+i/16)%1, a = i*123;
      const dx = (rear.x-b.x-.12-f*1.67)*unit;
      const dy = (b.y-rear.y+radius+f*b.pitch*1.3-f*(.13+Math.abs(Math.sin(a))*.56))*unit;
      const size = unit*(1-f)*.056;
      polygon(c, i%3 ? '#ffb321' : cream, [dx,dy,dx-size*3,dy-size,dx+size,dy-size*1.4]);
    }
  }
  paintBike(c,b,unit,t,boost);
  c.restore();
}

export function scene(canvas, finger = false) {
  const c = canvas.getContext('2d',{alpha:false});
  let width, height, baseUnit, background;
  let zoom = 1, lastTime = 0;
  function resize() {
    ({width, height} = canvas.getBoundingClientRect());
    if (!width || !height) return;
    const dpr = Math.min(2, devicePixelRatio, 2300/Math.max(width,height));
    canvas.width = Math.round(width*dpr); canvas.height = Math.round(height*dpr);
    c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    baseUnit = Math.min(height/15.5, width/17.8);
    background = valley(width,height,Math.min(1.35,dpr));
  }

  function intro(t, cover = false) {
    if (!background) return;
    const w = width, h = height;
    background(c,0);
    const scale = cover ? w*.246 : Math.min(w*.16,h*.222);
    const x = w*(cover ? .408 : .304), y = h*(cover ? .54 : .565);
    const pitch = .29, a = Math.cos(pitch), s = Math.sin(pitch);
    const tipX = w * (cover ? .752 : .566), tipY = h * (cover ? .656 : .583);
    const path = new Path2D(), ahead = new Path2D();
    const footX = x - scale*.635*s, footY = y + scale*.635*a;
    const rearX = footX - scale*axle*a, rearY = footY + scale*axle*s;
    const frontX = footX + scale*axle*a, frontY = footY - scale*axle*s;
    path.moveTo(-20,h*.681);
    path.bezierCurveTo(w*.069,h*.75,rearX-w*.095,rearY+w*.028,rearX,rearY);
    path.lineTo(frontX,frontY);
    path.bezierCurveTo(frontX+w*.051,frontY-w*.015,tipX-w*.073,tipY+Math.min(h*.065,w*.06),tipX,tipY);
    ahead.moveTo(tipX,tipY);
    ahead.bezierCurveTo(tipX+w*.12,tipY-h*.113,w*.77,h*.472,w*.855,h*.505);
    ahead.quadraticCurveTo(w*.96,h*.539,w*1.06,h*.38);
    if (!cover) barrier(c,w*.812,h*.601,Math.min(w*.092,h*.147),true,h*.4,t,false);
    track(c,path,finger ? null : ahead,tipX,tipY,scale,t,false);
    const wheels = [-axle,axle].map(v=>({x:v*a+.295*s,y:v*s-.295*a,grounded:true,rotation:t*3}));
    rider(c,{x:0,y:0,pitch,spin:Math.sin(t*5)*.8,wheels},x,y,scale,t,false,false,false);
    pickup(c, w * (cover ? .825 : .685), h * (cover ? .365 : .415), scale*.205, 'bolt', t);
  }

  function heightAt(clientY) {
    const y = clientY - canvas.getBoundingClientRect().top;
    const margin = Math.max(12, height * .05);
    return (height*.54 - Math.max(margin, Math.min(height-margin, y))) / baseUnit;
  }

  function draw(g, input) {
    if (!background) return;
    const {bike:b,path,time:t} = g;
    const x = Math.min(width*.2, baseUnit*5.6);
    const cameraY = finger ? g.cameraY : Math.max(0,b.y-3.5)*.75;
    if (finger) {
      // On a sudden reversal the rider can still be airborne far above the
      // new stroke. Keep both in frame, then ease back to the usual scale.
      const top = b.y + 1.65 - cameraY;
      const bottom = cameraY - Math.min(b.y - 1.1, g.cursor - .22);
      const clearance = x < 110 + baseUnit ? Math.max(.27, Math.min(.43, .54 - 112/height)) : .43;
      const fit = height / baseUnit / Math.max(top / clearance, (g.cursor + .22 - cameraY) / .52, bottom / .44);
      if (t <= 0) zoom = 1;
      zoom = Math.min(1, fit, zoom + Math.max(0, t - lastTime)*.52);
      lastTime = t;
    }
    const unit = baseUnit*zoom;
    const X = v => x + (v-b.x)*unit;
    const Y = v => height*.54 + (cameraY-v)*unit;
    background(c,b.x*baseUnit,finger ? cameraY*baseUnit : 0,finger);
    for (const item of g.objects) {
      const u = X(item.x);
      // On narrow screens hint at the next gate before it scrolls into view.
      if (item.kind === 'gate' && u > width+unit && item.x-b.x < 17) {
        const cy = Y(item.edge), dir = item.up ? -1 : 1;
        const r = Math.max(13,unit*.39);
        c.save(); c.translate(width-r-5,cy); c.scale(r,dir*r);
        disc(c,0,0,1,ink);
        polygon(c,lime,[-.62,0,0,.68,.62,0,.22,0,.22,-.56,-.22,-.56,-.22,0]);
        c.restore();
      }
      if (u < -unit || u > width+unit) continue;
      if (item.kind === 'gate') {
        barrier(c,u,Y(item.edge),gateWidth*unit,item.up,height,t,item.used,item.length*unit);
      } else if (!item.used) pickup(c,u,Y(item.y),unit*.405,item.kind,t);
    }
    const road = new Path2D(), tip = pen(path);
    path.heights.forEach((v,i)=>road.lineTo(X((path.first+i)*spacing),Y(v)));
    let forecast;
    if (finger) {
      // Show the live pen even during countdown or between simulation steps.
      tip.y = cursorHeight(g, input);
      road.lineTo(X(tip.x),Y(tip.y));
    } else {
      forecast = new Path2D();
      projection(path,input).forEach((v,i)=>forecast.lineTo(X(tip.x+i*spacing),Y(v)));
    }
    track(c,road,forecast,X(tip.x),Y(tip.y),unit,t,g.boost>0);
    rider(c,b,x,Y(b.y),unit,t,g.boost>0,g.shield,g.invincible>0);
  }
  return {resize, intro, draw, heightAt};
}
