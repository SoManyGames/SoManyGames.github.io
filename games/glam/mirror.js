import { PointFilter, faceTracker, videoFrames, filterSetting } from '../tracking.js?v=1';
import { paintMakeup } from './makeup.js?v=1';
import { createSalon, hairPoint } from './hair.js?v=1';
import { portrait } from './portrait.js?v=1';

const $ = id=>document.getElementById(id);
const model=$('model'), video=$('feed'), view=$('view'), stage=$('stage');
const ctx=view.getContext('2d',{alpha:false});
const scan=document.createElement('canvas'), frame=document.createElement('canvas');
const small=scan.getContext('2d',{alpha:false}), raw=frame.getContext('2d',{alpha:false});
const timer=videoFrames(video,'Лицо');
const filters=Array.from({length:478},()=>new PointFilter());
const reference=filters.map((_,i)=>({x:portrait[i*3]/10000,y:portrait[i*3+1]/10000,z:portrait[i*3+2]/10000}));
const wigs=Array.from({length:4},(_,i)=>{
  const img=new Image();
  img.src='wig'+(i+1)+'.webp';
  return img;
});
const hair=createSalon(wigs);
let look, before=false, landmarks, tracker, loop, run=0, notice, visiblePoints;
const clearFilters=()=>filters.forEach(f=>f.reset());
filterSetting($('smooth'),'glam-smoothing-v1',clearFilters);

function setMode(mode,text='') {
  if(stage.dataset.state===mode && !text)return;
  stage.dataset.state=mode;
  $('start').hidden=mode!=='model';
  $('stop').hidden=mode==='model';
  $('snap').disabled=mode==='lost'||mode==='loading';
  $('before').disabled=$('snap').disabled;
  clearTimeout(notice);
  const message=$('message');
  message.textContent=text;
  message.hidden=!text;
  if(mode==='model' && text)notice=setTimeout(()=>message.hidden=true,5500);
}

// Extend only the studio backdrop outside the square portrait.
function drawPortrait(w,h) {
  const size=Math.round(Math.min(w*1.38,h*.89));
  const x=Math.floor((w-size)/2),y=h-size;
  const n=model.naturalWidth;
  ctx.drawImage(model,0,0,n,12,x,0,size,y+1);
  ctx.drawImage(model,x,y,size,size);
  if(x>0) {
    // Continue the shoulder slope outside the crop.
    for (const sign of [-1,1]) {
      ctx.save();
      ctx.setTransform(sign,.58,0,1,sign<0?x:x+size,0);
      const start=sign<0?0:n-8;
      ctx.drawImage(model,start,0,8,16,0,-w,x+1,y+w+1);
      ctx.drawImage(model,start,0,8,n,0,y,x+1,size);
      ctx.restore();
    }
  }
  return {x,y,width:size,height:size};
}

function draw() {
  if(!look)return;
  const live=['live','lost'].includes(stage.dataset.state);
  if(!live && !model.naturalWidth)return;
  const w=view.width,h=view.height;
  let rect;
  if(live) {
    const scale=Math.max(w/frame.width,h/frame.height);
    const width=frame.width*scale,height=frame.height*scale;
    rect={x:(w-width)/2,y:(h-height)/2,width,height};
    ctx.drawImage(frame,rect.x,rect.y,width,height);
  } else rect=drawPortrait(w,h);
  const source=live ? landmarks : reference;
  visiblePoints=null;
  if(!source || before)return;
  const points=source.map(p=>({x:p.x*rect.width+rect.x,y:p.y*rect.height+rect.y,z:p.z*rect.width}));
  visiblePoints=points;
  paintMakeup(ctx,points,look);
  hair(ctx,points,look);
}

export function strandPoint(event) {
  if(!visiblePoints || !look.hair || stage.dataset.state==='loading')return;
  const rect=view.getBoundingClientRect();
  return hairPoint(visiblePoints,look,
    (event.clientX-rect.x)*view.width/rect.width,(event.clientY-rect.y)*view.height/rect.height);
}

export function preview(next) {
  look=next;
  before=false;
  $('before').setAttribute('aria-pressed','false');
  draw();
}

function resize() {
  const {width,height}=$('mirror').getBoundingClientRect();
  const scale=Math.min(2,Math.max(1.25,devicePixelRatio),1440/Math.max(1,width,height));
  view.width=Math.max(1,Math.round(width*scale));
  view.height=Math.max(1,Math.round(height*scale));
  draw();
}

function detect(now) {
  const w=video.videoWidth,h=video.videoHeight;
  const factor=Math.min(1,1280/Math.max(w,h)), down=Math.min(1,640/Math.max(w,h));
  if(frame.width!==Math.round(w*factor) || frame.height!==Math.round(h*factor)) {
    frame.width=Math.round(w*factor);
    frame.height=Math.round(h*factor);
    scan.width=Math.round(w*down);
    scan.height=Math.round(h*down);
    clearFilters();
  }
  raw.setTransform(-1,0,0,1,frame.width,0);
  raw.drawImage(video,0,0,frame.width,frame.height);
  small.drawImage(frame,0,0,scan.width,scan.height);
  const result=tracker.detectForVideo(scan,now);
  if(result)return result.faceLandmarks[0]??null;
}

function tick(now) {
  try {
    const points=timer.scan(now,()=>detect(now));
    if(points!==undefined) {
      if(points) {
        landmarks=$('smooth').checked ? points.map((p,i)=>filters[i].sample(p,now,.45)) : points;
        setMode('live');
      } else {
        clearFilters();
        landmarks=null;
        if(stage.dataset.state!=='lost')setMode('lost','Помести лицо в центр кадра');
      }
      draw();
    }
    loop=requestAnimationFrame(tick);
  } catch {
    tracker=null;
    stop('Не удалось распознать лицо. Попробуй ещё раз.');
  }
}

function stop(text='') {
  run++;
  cancelAnimationFrame(loop);
  timer.reset();
  clearFilters();
  landmarks=null;
  video.srcObject?.getTracks().forEach(t=>t.stop());
  video.srcObject=null;
  frame.width=scan.width=0;
  setMode('model',text);
  preview(look);
}

$('start').onclick=async()=>{
  const token=++run;
  setMode('loading','Включаем камеру…');
  preview(look);
  try {
    const stream=await navigator.mediaDevices.getUserMedia({
      audio:false,video:{facingMode:'user',width:{ideal:1280},height:{ideal:960},frameRate:{ideal:60}}
    });
    if(token!==run) {
      stream.getTracks().forEach(t=>t.stop());
      return;
    }
    video.srcObject=stream;
    stream.getVideoTracks()[0].onended=()=>{if(token===run)stop('Камера отключена')};
    setMode('loading','Настраиваем зеркало…');
    const [detector]=await Promise.all([tracker??faceTracker({pose:false}),video.play()]);
    if(token!==run)return;
    tracker=detector;
    loop=requestAnimationFrame(tick);
  } catch(error) {
    if(token!==run)return;
    stop(error.name==='NotAllowedError' ? 'Нет доступа к камере. Можно играть на модели.' :
      'Не удалось включить AR. Можно играть на модели.');
  }
};
$('stop').onclick=()=>stop();
$('before').onclick=()=>{
  before=!before;
  $('before').setAttribute('aria-pressed',String(before));
  draw();
};
$('snap').onclick=()=>{
  if(!model.naturalWidth && !landmarks)return;
  const link=document.createElement('a');
  link.href=view.toDataURL('image/jpeg',.94);
  link.download='glam-'+Date.now()+'.jpg';
  link.click();
  view.animate?.([{opacity:.25},{opacity:1}],{duration:280});
};
$('help').onclick=()=>$('guide').showModal();
window.addEventListener('pagehide',()=>stop());
document.addEventListener('visibilitychange',()=>{
  if(document.hidden && stage.dataset.state!=='model')stop();
});
new ResizeObserver(resize).observe($('mirror'));
for(const image of [model,...wigs])image.addEventListener('load',draw);
resize();
