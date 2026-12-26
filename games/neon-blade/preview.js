// MediaPipe indices, including the perimeter of the palm between the knuckles.
const chains = [
  [0,1,2,3,4], [0,5,6,7,8], [5,9,10,11,12],
  [9,13,14,15,16], [13,17,18,19,20], [17,0]
];

export function markHand(canvas, points) {
  if (points?.length !== 21) return;
  const {width:w, height:h} = canvas;
  const ctx = canvas.getContext('2d');
  const unit = Math.min(w,h)/120;
  // The tracking input already includes the front camera reflection.
  ctx.setTransform(1,0,0,1,0,0);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  for (const chain of chains) {
    const start = points[chain[0]];
    ctx.moveTo(start.x*w,start.y*h);
    for (let i=1;i<chain.length;i++) {
      const p = points[chain[i]];
      ctx.lineTo(p.x*w,p.y*h);
    }
  }
  ctx.strokeStyle = '#091524cc';
  ctx.lineWidth = 2.8*unit;
  ctx.stroke();
  ctx.strokeStyle = '#55ffe1';
  ctx.lineWidth = 1.4*unit;
  ctx.stroke();

  ctx.strokeStyle = '#0c1826';
  ctx.lineWidth = .85*unit;
  points.forEach(({x,y},i) => {
    const joint = i===0 || i%4===1;
    ctx.beginPath();
    ctx.arc(x*w,y*h,(joint ? 2.35 : 1.9)*unit,0,Math.PI*2);
    ctx.fillStyle = joint ? '#ffcc51' : '#ffffff';
    ctx.fill();
    ctx.stroke();
  });
}
