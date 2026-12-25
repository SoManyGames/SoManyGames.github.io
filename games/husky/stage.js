// Stage dimensions are also the screen-space reference for the 3D camera.
export function drawStage(canvas, home) {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const portrait = w <= 1.1*h;
  const scale = Math.min(2, devicePixelRatio);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const c = canvas.getContext('2d');
  c.scale(scale, scale);
  const x = home && !portrait ? w * .71 : w * .5;
  const y = h * (home ? portrait ? .675 : .783 : h < 540 ? .715 : .665);
  const size = home ? portrait ? Math.min(h * .386, w * .868) : Math.min(h * .622, w * .493)
    : Math.min(h * .522, w * .842);
  let seed = 134;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }
  function gradient(grad, ...colors) {
    colors.forEach((v, i) => grad.addColorStop(i / (colors.length - 1), v));
    return grad;
  }
  function oval(cx, cy, rx, ry, fill, line, width = 1) {
    c.beginPath();
    c.ellipse(cx, cy, rx, ry, 0, 0, Math.PI*2);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (line) { c.lineWidth = width; c.strokeStyle = line; c.stroke(); }
  }
  function glow(cx, cy, r, color) {
    oval(cx, cy, r, r, gradient(c.createRadialGradient(cx, cy, 0, cx, cy, r), color, color.slice(0,7) + '00'));
  }
  function stroke(x1,y1,x2,y2,width,color) {
    c.beginPath();
    c.moveTo(x1,y1);
    c.lineTo(x2,y2);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  function sparkle(x,y,r,color) {
    c.save();
    c.translate(x,y);
    c.scale(r*.78,r);
    c.beginPath();
    c.moveTo(0,-1);
    for(let i=0;i<4;i++){
      c.quadraticCurveTo(.075,-.075,1,0);
      c.rotate(Math.PI/2);
    }
    c.fillStyle = color;
    c.fill();
    c.restore();
  }

  c.fillStyle = gradient(c.createLinearGradient(0,0,0,h), '#0e0828','#321067','#200749');
  c.fillRect(0,0,w,h);
  c.save();
  c.translate(x,y);
  c.scale(size/500,size/500);
  glow(0,-296,675,'#6326ea');
  glow(0,-165,368,'#e16dff');
  for(const s of [-1,1]) {
    c.save();
    c.scale(s,1);
    const top = -y*500/size;
    const beam = gradient(c.createLinearGradient(0,top,0,-80),'#38bcff88','#677cff39','#e971ff10');
    for (const [a,b,width] of [[225,-55,114],[300,106,65],[410,240,96]]) {
      c.beginPath();
      c.moveTo(a,top);c.lineTo(a+36,top);
      c.lineTo(b+width,-70);c.lineTo(b-width,-70);
      c.fillStyle = beam;
      c.fill();
    }
    glow(232,top,172,'#3cfbffb0');
    glow(427,-135,268,s===1?'#ff289faf':'#304bffb0');
    c.restore();
  }
  for(let i=0;i<220;i++){
    const a = random()*1330-665, b = -random()*939-104;
    oval(a,b,random()*2+.4,random()*2+.4,'#fff9');
  }

  // LED bars and their reflection on the dance floor.
  const horizon = -96, edge = Math.ceil(500*Math.max(x,w-x)/size);
  for(let a=-edge;a<edge;a+=15) {
    const n = Math.round((.25 + .75 * random())*(6+4*Math.sin(a/39)));
    for(let i=0;i<n;i++) {
      c.fillStyle = a<0 ? '#8bbcff68' : '#ff8ae468';
      c.fillRect(a,horizon-12-i*10,10,7);
      c.fillStyle = '#d499ff20';
      c.fillRect(a,horizon+8+i*12,10,8);
    }
  }
  c.fillStyle = gradient(c.createLinearGradient(0,horizon,0,235),'#8029dbc9','#321284dc','#160834');
  c.fillRect(-edge,horizon,edge*2,500*h/size);
  stroke(-edge,horizon,edge,horizon,2,'#ffb8ff85');
  for(let i=-44;i<=44;i++) stroke(i*30,horizon,i*245,335,1.8,'#b67bff62');
  for(let d=9;d<550;d*=1.53) stroke(-edge,horizon+d,edge,horizon+d,1.8,'#c384ff65');

  // Round platform with an illuminated lip and recessed speaker cabinets.
  for(const s of [-1,1]){
    c.save();
    c.translate(s*302,-144);
    c.rotate(s*.13);
    c.fillStyle = gradient(c.createLinearGradient(-55,0,55,0),'#3a2081','#281457','#180f36');
    c.lineWidth = 5;c.strokeStyle='#724ae2';
    c.beginPath();c.roundRect(-62,-116,124,224,17);c.fill();c.stroke();
    for(const [b,r] of [[-62,32],[39,51]]){
      const neon = s < 0 ? '#59dbff' : '#ff63c8';
      oval(0,b,r,r,'#100a29','#4c3292',4);
      oval(0,b,r*.86,r*.86,'#211243',neon,3);
      oval(0,b,r*.68,r*.68,gradient(c.createLinearGradient(0,b-r,0,b+r),'#513689','#0a0726'));
      oval(0,b,r*.36,r*.36,'#251346','#7047b5',3);
      glow(0,b,r*.51,neon+'7d');
    }
    c.restore();
  }
  glow(0,-40,324,'#ff56c4b8');
  oval(0,37,278,67,'#150b31ac');
  for(let b=24;b>0;b-=2) oval(0,b,268,62,b===12?'#fe55d3':'#351765');
  c.shadowBlur=14*scale;c.shadowColor='#fc40f2';
  oval(0,0,268,62,'#6730b1','#ffbcff',5);
  c.shadowBlur=0;
  oval(0,0,252,55,gradient(c.createLinearGradient(0,-55,0,55),'#9545fb','#d587ff','#7d35ed'),'#3c14aa',3);
  oval(0,0,227,48,null,'#ffc4ff99',2);
  oval(0,0,180,40,'#f3c7ff30');
  if(home&&!portrait){
    const dark = gradient(c.createLinearGradient(-x*500/size,0,-125,0),'#160931fa','#240d4cda','#210e4600');
    c.fillStyle=dark;
    c.fillRect(-edge,-h*500/size,edge*2,2*h*500/size);
  }

  function note(a,b,tilt,color,shadow) {
    c.save();
    c.translate(a,b);c.rotate(tilt);
    c.lineJoin='round';
    for (const [offset,tint] of [[6,'#240d52'],[3,shadow],[0,color]]) {
      c.save();c.translate(0,offset);
      oval(-10,16,16,12,tint);
      stroke(1,18,1,-29,10,tint);
      stroke(-4,-25,26,-32,13,tint);
      c.restore();
    }
    c.restore();
  }
  note(-203,-349,-.25,'#58eeff','#4a67de');
  note(191,-288,.33,'#ffce42','#f78429');
  note(143,-452,.23,'#ff6ab6','#b82894');
  for(const [a,b,r] of [[-144,-431,18],[211,-402,13],[-162,-232,10],[152,-170,18],[-206,-126,14],[223,-46,16],[-274,-472,9],[106,-526,9]]) {
    sparkle(a,b,r,'#fff3c9');
  }
  c.restore();
  return {x,y,size};
}
