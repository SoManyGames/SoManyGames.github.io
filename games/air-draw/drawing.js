// Store strokes in centred, resolution-independent coordinates. Only replay on edits or resize.
export class Drawing {
  history = [];
  future = [];
  active = null;
  color = '#ffdb35';
  size = 10;
  erasing = false;

  constructor(canvas, onChange) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onChange = onChange;
  }

  resize(width, height, dpr) {
    if (!width || !height) return;
    this.finish();
    this.canvas.width = Math.round(width*dpr);
    this.canvas.height = Math.round(height*dpr);
    this.width = width;
    this.height = height;
    // Keep the entire drawing in view on rotation, without stretching circles into ovals.
    let scale = Math.min(width, height);
    for (const stroke of this.history) {
      if (stroke.clear) continue;
      for (const p of stroke.points) {
        scale = Math.min(scale, width/(2*Math.abs(p.x)+stroke.width), height/(2*Math.abs(p.y)+stroke.width));
      }
    }
    this.scale = scale;
    this.ctx.setTransform(dpr*scale,0,0,dpr*scale,this.canvas.width/2,this.canvas.height/2);
    this.ctx.lineJoin = this.ctx.lineCap = 'round';
    this.replay();
  }

  point(x,y) {
    return {x:(x-this.width/2)/this.scale, y:(y-this.height/2)/this.scale};
  }

  trace(point) {
    if (point === undefined) return;
    if (!point?.down) this.finish();
    else if (point.start) this.begin(point.x,point.y);
    else this.move(point.x,point.y);
  }

  add(stroke) {
    this.history.push(stroke);
    this.future.length = 0;
    this.onChange();
  }

  begin(x,y) {
    this.finish();
    this.active = {
      color: this.erasing ? null : this.color,
      width: this.size/this.scale,
      points: [this.point(x,y)]
    };
    this.add(this.active);
    this.dot(this.active);
  }

  move(x,y) {
    if (!this.active) return;
    const points = this.active.points;
    const p = this.point(x,y), last = points.at(-1);
    if (Math.hypot(last.x-p.x,last.y-p.y)*this.scale < .6) return;
    points.push(p);
    this.segment(points, points.length-1);
  }

  finish() {
    if (!this.active) return;
    const points = this.active.points;
    if (points.length > 1) this.segment(points, points.length);
    this.active = null;
  }

  dot(stroke) {
    const ctx = this.ctx, p = stroke.points[0];
    ctx.globalCompositeOperation = stroke.color ? 'source-over' : 'destination-out';
    ctx.fillStyle = ctx.strokeStyle = stroke.color || '#000';
    ctx.lineWidth = stroke.width;
    ctx.beginPath();
    ctx.arc(p.x,p.y,stroke.width/2,0,Math.PI*2);
    ctx.fill();
  }

  // Join neighbouring midpoints with a quadratic curve. The last half ends at the tip.
  segment(points, i) {
    const ctx = this.ctx;
    const b = points[i-1], a = points[i-2] || b, c = points[i] || b;
    ctx.beginPath();
    ctx.moveTo((a.x+b.x)/2,(a.y+b.y)/2);
    ctx.quadraticCurveTo(b.x,b.y,(b.x+c.x)/2,(b.y+c.y)/2);
    ctx.stroke();
  }

  replay() {
    const ctx = this.ctx;
    ctx.save();
    ctx.resetTransform();
    ctx.clearRect(0,0,this.canvas.width,this.canvas.height);
    ctx.restore();
    for (let i = this.history.findLastIndex(s => s.clear)+1; i < this.history.length; i++) {
      const stroke = this.history[i];
      this.dot(stroke);
      if (stroke.points.length > 1) {
        for (let j = 1; j <= stroke.points.length; j++) this.segment(stroke.points,j);
      }
    }
  }

  edit(action) {
    this.finish();
    if (action === 'clear') this.add({clear:true});
    if (action === 'undo' && this.history.length) this.future.push(this.history.pop());
    if (action === 'redo' && this.future.length) this.history.push(this.future.pop());
    this.replay();
    this.onChange();
  }

  save() {
    this.finish();
    const image = document.createElement('canvas');
    image.width = this.canvas.width;
    image.height = this.canvas.height;
    const ctx = image.getContext('2d');
    ctx.fillStyle = '#13162f';
    ctx.fillRect(0,0,image.width,image.height);
    ctx.drawImage(this.canvas,0,0);
    image.toBlob(blob => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'Рисунок.png';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    });
  }
}
