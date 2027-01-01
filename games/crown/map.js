import {TAU,sites,ground,dist} from './world.js?v=1';

function disk(c,x,y,r,fill,line,width=1){
  c.beginPath();c.arc(x,y,r,0,TAU);
  if(fill){c.fillStyle=fill;c.fill()}
  if(line){c.lineWidth=width;c.strokeStyle=line;c.stroke()}
}
export class Chart{
  constructor(world){
    this.base=document.createElement('canvas');
    this.base.width=this.base.height=900;
    const c=this.base.getContext('2d');
    c.translate(450,450);c.scale(2.7,2.7);
    disk(c,0,0,165,'#193438','#c7a466',1.3);
    disk(c,0,0,161,null,'#bfdbcb55',.5);
    c.save();
    disk(c,0,0,157,'#797847','#eed188',2);
    c.clip();
    for(let i=-157;i<157;i+=2)for(let j=-157;j<157;j+=2){
      const h=ground(i,j);
      c.fillStyle='hsl('+(82-h*3)+' 22% '+(39+h*1.6)+'%)';
      c.fillRect(i,j,2.2,2.2);
    }
    for(const [x,z] of sites){
      c.strokeStyle='#c1a467';c.lineWidth=2;
      c.beginPath();c.moveTo(0,0);c.lineTo(x,z);c.stroke();
      disk(c,x,z,12,'#ba9b5b88');
    }
    for(const o of world.objects){
      const tree=o.type==='oak'||o.type==='pine';
      disk(c,o.x,o.z,tree?2:o.r,tree?'#243f30a6':o.type==='rock'?'#514c40':'#4b3225');
    }
    c.restore();
    for(let i=0;i<60;i++){
      c.rotate(TAU/60);c.fillStyle=i%5?'#bc9956':'#ffe99b';c.fillRect(0,-164,.7,i%5?2:4);
    }
    c.textAlign='center';c.font='800 8px Manrope,Arial';c.lineWidth=2.2;c.lineJoin='round';
    for(const [x,z,name] of sites){
      c.strokeStyle='#142421';c.fillStyle='#ffeab7';
      c.strokeText(name,x,z-6);c.fillText(name,x,z-6);
    }
    c.fillText('С',0,-148);
  }
  draw(canvas,actors,me,ring,select=false,zoom=false){
    const c=canvas.getContext('2d'),size=canvas.width;
    const span=zoom?146:333,scale=size/span;
    c.clearRect(0,0,size,size);
    c.save();c.translate(size/2,size/2);
    if(zoom){disk(c,0,0,size/2,'#152729');c.clip()}
    c.scale(scale,scale);
    if(zoom)c.translate(-me.x,-me.z);
    c.drawImage(this.base,-166.5,-166.5,333,333);
    if(ring){
      c.beginPath();c.arc(0,0,159,0,TAU);
      c.arc(ring.x,ring.z,ring.r,0,TAU,true);
      c.fillStyle='#d5351696';c.fill('evenodd');
      disk(c,ring.x,ring.z,ring.r,null,'#ffb265',1.4);
      if(!select){
        c.setLineDash([3,3]);
        disk(c,ring.nx,ring.nz,ring.radius,null,'#fffada',1);
        c.setLineDash([]);
        if(dist(me,ring)>ring.r*.73){
          c.beginPath();c.moveTo(me.x,me.z);c.lineTo(ring.x,ring.z);c.strokeStyle='#ffeecd';c.stroke();
        }
      }
    }
    for(const p of actors)if(p!==me && p.hp!==0)disk(c,p.x,p.z,3.8,'#66e7ec','#14212a',1.4);
    c.translate(me.x,me.z);
    if(select){
      disk(c,0,0,8,'#ffcd5222','#fff2c9',.9);
      disk(c,0,0,4.4,'#ffc038','#422511',1.4);
    }else{
      c.rotate(me.a);
      c.fillStyle='#fff7ce';c.strokeStyle='#402510';c.lineWidth=1.6;
      c.beginPath();c.moveTo(0,-8);c.lineTo(5,5);c.lineTo(0,3);c.lineTo(-5,5);c.closePath();c.stroke();c.fill();
    }
    c.restore();
  }
}
