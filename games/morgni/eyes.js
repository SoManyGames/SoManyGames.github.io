// Both the classifier and the relative eyelid opening are measured independently per eye.
function signals(res,w,h){
 const p=res.faceLandmarks[0],cats=res.faceBlendshapes?.[0]?.categories||[];
 const dist=(i,j)=>Math.hypot((p[i].x-p[j].x)*w,(p[i].y-p[j].y)*h);
 const gap=(a,b,c,d,e,f,g,h)=>(dist(a,b)+dist(c,d)+dist(e,f))/(3*Math.max(1,dist(g,h)));
 return [cats.find(k=>k.categoryName==='eyeBlinkLeft')?.score||0,cats.find(k=>k.categoryName==='eyeBlinkRight')?.score||0,
   gap(385,380,386,374,387,373,362,263),gap(160,144,159,145,158,153,33,133)];
}
function median(a){a.sort((x,y)=>x-y);return a[a.length>>1]}
function meter(v){$('meter').firstElementChild.style.transform='scaleX('+clamp(v,0,1)+')'}
class BlinkTracker{
 constructor(){
  this.phase='open';this.base=[];this.samples=[];this.peak=[0,0,0,0];this.count=0;this.armed=false;this.last=-1e4;
  this.phaseStart=null;this.noise=[];this.resetLatch();
 }
 resetLatch(){this.armed=false;this.count=0;this.strong=0;this.lastOpen=-Infinity;this.power=0;this.singleEye=-1;this.hitAt=-Infinity}
 lost(){
  this.resetLatch();
  if(this.phase!=='play'){this.phase='open';this.samples=[];this.phaseStart=null;this.peak.fill(0)}
 }
 update(v,t,active=true){
  if(v.length!==4||!v.every(Number.isFinite))return;
  if(this.phaseStart===null)this.phaseStart=t;
  if(this.phase==='open'){
   this.samples.push(v);
   this.power=Math.min(1,(t-this.phaseStart)/1150);
   if(this.power<1||this.samples.length<7)return;
   this.base=v.map((_,i)=>median(this.samples.map(s=>s[i])));
   this.noise=v.map((_,i)=>median(this.samples.map(s=>Math.abs(s[i]-this.base[i])))/(i<2?1:Math.max(.09,this.base[i])));
   this.samples=[];this.phase='learn';this.phaseStart=t;this.lastOpen=t;this.power=0;
   return 'sample';
  }
  const rel=v.map((q,i)=>Math.max(0,i<2?q-this.base[i]:(this.base[i]-q)/Math.max(.09,this.base[i])));
  const training=this.phase!=='play';
  const ratios=rel.map((s,i)=>{
   const noise=Math.min(.13,this.noise[i]*4.3);
   const min=i<2?.085:.115;
   const target=training?Math.max(min*1.25,noise):clamp(this.peak[i]*.54,Math.max(min,noise),i<2?.36:.32);
   return Math.min(3,s/target)
  });
  const eye=[0,1].map(i=>.72*Math.max(ratios[i],ratios[i+2])+.28*Math.min(ratios[i],ratios[i+2]));
  const goodEye=Math.max(...eye),other=Math.min(...eye);
  const confidence=.64*goodEye+.36*other;
  const opened=confidence<.44;
  if(opened)this.lastOpen=t;
  // A fast blink through lenses can peak well below the slow calibration blink.
  // Require support from both eyes or from both measurements of the same eye.
  const paired=other>=.32 || [0,1].some(i=>Math.min(ratios[i],ratios[i+2])>=.55);
  // When one lens hides an eye, wait for a second frame on the visible side.
  const side=eye[0]>eye[1]?0:1;
  const repeated=side===this.singleEye;
  this.singleEye=confidence>=.65 && goodEye>=.95 && (training||this.weakEye)?side:-1;
  const threshold=(paired||repeated) && t-this.lastOpen<=250 ? .65 : 1;
  const oneEye=goodEye>=1.28 && (other>.34 || (training?goodEye>1.65:this.weakEye));
  const closed=confidence>=threshold || oneEye;
  this.power=closed?1:confidence;
  if(training){
   if(this.phase==='learn'&&t-this.phaseStart<180)return;
   if(closed||this.phase==='reopen'){
    this.peak=rel.map((v,i)=>Math.max(v,this.peak[i]));
   }
   if(this.phase==='learn'){
    this.strong=closed?this.strong+1:0;
    if(this.strong>=2||(closed&&repeated)||confidence>1.7){this.phase='reopen';this.phaseStart=t;this.count=0}
   }else{
    this.count=opened?this.count+1:0;
    if(this.count>=2){
     this.weakEye=[0,1].some(i=>this.peak[i]<.095&&this.peak[i+2]<.13);
     this.phase='play';this.resetLatch();this.last=t;return 'ready';
    }
    if(t-this.phaseStart>3400)this.lost();
   }
   return;
  }
  if(opened){
   this.count++;if(this.count>=2)this.armed=true;
   if(this.count>5){
    // Adapt the open-eye baseline at the same rate on 30 and 60 Hz cameras.
    const weight=1-Math.pow(1-.042,Math.min(100,t-this.lastBaseline)*.03);
    this.base=this.base.map((b,i)=>b+weight*(v[i]-b));
   }
   this.lastBaseline=t;
  }else this.count=0;
  // A blink between drops is consumed, never carried into the next drop.
  const ready=this.armed && active && t-this.last>350;
  if(closed)this.armed=false;
  if(!ready){this.power=t-this.hitAt<130?1:0;return null}
  if(closed){this.last=this.hitAt=t;return 'blink'}
  return null
 }
}
let savedShot=null;
function calibrate(){
 setMode('selfie');tracker=new BlinkTracker();lastSeen=0;savedShot=null;
 controls('','Назад','');
 $('meter').hidden=false;meter(0);$('status').textContent='Настраиваю камеру';
 message('Посмотри в камеру');
}
function snapshotAt(pts,angle){
 const shot=newCtx(vid.videoWidth,vid.videoHeight);
 shot.translate(vid.videoWidth,0);shot.scale(-1,1);shot.drawImage(vid,0,0);
 return snapshot(shot.canvas,pts,angle)
}
function captureEyes(t){
 const w=vid.videoWidth,h=vid.videoHeight,factor=Math.min(1,960/Math.max(w,h)),sw=Math.round(factor*w),sh=Math.round(factor*h);
 if(feed.canvas.width!==sw||feed.canvas.height!==sh){feed.canvas.width=sw;feed.canvas.height=sh}
 feed.setTransform(-1,0,0,1,sw,0);feed.drawImage(vid,0,0,sw,sh);feed.resetTransform();
 return model.detectForVideo(feed.canvas,t);
}
function analyze(t){
 if(!model||!stream)return;
 const res=frames.scan(t,()=>captureEyes(t));
 if(!res)return;
 const pts=res.faceLandmarks[0],sw=feed.canvas.width,sh=feed.canvas.height;
 const valid=pts && Math.abs(pts[454].x-pts[234].x)*sw>Math.min(sw,sh)*.2 && [10,152,234,454].every(i=>pts[i].x>.01&&pts[i].x<.99&&pts[i].y>.005&&pts[i].y<.995);
 if(mode==='selfie'){
  const ratio=Math.max(W/sw,H/sh),dw=sw*ratio,dh=sh*ratio;
  const x=clamp(W/2-(pts?.[1].x??.5)*dw,W-dw,0);
  ctx.drawImage(feed.canvas,x,(H-dh)/2,dw,dh);
 }
 if(!valid){
  if(t-lastSeen>270){tracker.lost();meter(0);message(!pts?'Посмотри в камеру':'Помести лицо целиком в кадр')}
  return;
 }
 lastSeen=t;
 const active=mode==='play'&&t>=stopUntil&&tick>0;
 const reading=signals(res,sw,sh),ev=tracker.update(reading,t,active);meter(tracker.power);
 if(mode==='selfie'){
  if(ev==='sample'){
   const roll=headRoll(res,sw,sh);
   savedShot=snapshotAt(pts,roll===null?undefined:roll*Math.PI/180);
   $('flash').animate([{opacity:.85},{opacity:0}],{duration:245});
  }
  if(ev==='ready'){round(savedShot);savedShot=null;return}
  const phase=tracker.phase;
  $('status').textContent=phase==='open'?'1 / 2   Смотри прямо':'2 / 2   Проверка моргания';
  message(phase==='open'?'Держи глаза открытыми для селфи':phase==='reopen'?'Теперь открой глаза':t-tracker.phaseStart>4600?'Убери блики и медленно моргни':'Один раз медленно моргни');
 }else if(mode==='play'){
  message('');
  if(ev==='blink')lock(t);
 }
}
