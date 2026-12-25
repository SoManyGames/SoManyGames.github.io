'use strict';
const $=id=>document.getElementById(id), W=800,H=1000,board=$('board'),ctx=board.getContext('2d'),vid=$('webcam'),sample=$('sample');
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const btn=$('go'),extra=$('extra'),hint=$('hint'),foot=$('footer');
const sound=arcadeAudio($('sound'),'groove.mp3');
const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)), clock=()=>performance.now();
const newCtx=(w=W,h=H)=>{let c=document.createElement('canvas');c.width=w;c.height=h;return c.getContext('2d',{willReadFrequently:true})};
const demoPoints=[[0.49688,0.53103],[0.49265,0.51083],[0.49477,0.51769],[0.48682,0.46311],[0.49268,0.49695],[0.49353,0.47772],[0.49638,0.43086],[0.43055,0.41911],[0.49693,0.39619],[0.49697,0.3772],[0.4976,0.29797],[0.49709,0.53551],[0.49742,0.53965],[0.49748,0.54241],[0.49835,0.56697],[0.49828,0.57276],[0.49834,0.58045],[0.49819,0.58858],[0.49796,0.6032],[0.49318,0.51668],[0.48435,0.5138],[0.40358,0.35843],[0.45715,0.43215],[0.44808,0.43225],[0.43909,0.43099],[0.42721,0.42287],[0.46452,0.43094],[0.44083,0.39512],[0.45174,0.39808],[0.43108,0.39633],[0.42517,0.40092],[0.42078,0.42921],[0.46335,0.61756],[0.42711,0.41548],[0.40172,0.41906],[0.41186,0.41953],[0.44643,0.48233],[0.48168,0.52799],[0.48286,0.53786],[0.46794,0.52828],[0.45894,0.52927],[0.47121,0.53559],[0.46269,0.53466],[0.44883,0.55578],[0.48478,0.51021],[0.48428,0.49606],[0.41225,0.38604],[0.46797,0.45346],[0.46315,0.49568],[0.46293,0.48717],[0.41863,0.47631],[0.48526,0.47838],[0.43196,0.37746],[0.41953,0.3786],[0.40956,0.33535],[0.47421,0.39609],[0.46136,0.40484],[0.44049,0.53631],[0.41292,0.54263],[0.47002,0.50489],[0.47821,0.50992],[0.44774,0.53318],[0.45062,0.53427],[0.4154,0.36789],[0.46242,0.49837],[0.44967,0.38293],[0.44818,0.37007],[0.44219,0.30501],[0.41311,0.35163],[0.44659,0.33582],[0.40832,0.37803],[0.40631,0.36969],[0.48203,0.53308],[0.46965,0.5322],[0.46086,0.53177],[0.47227,0.50659],[0.44917,0.53366],[0.4552,0.54732],[0.45203,0.53513],[0.47497,0.50647],[0.46436,0.53634],[0.47293,0.53772],[0.48404,0.54051],[0.48263,0.60067],[0.48379,0.58606],[0.48406,0.5777],[0.48485,0.57042],[0.48597,0.56498],[0.46643,0.55427],[0.4646,0.55614],[0.46232,0.55993],[0.46084,0.56452],[0.45089,0.52236],[0.4047,0.47582],[0.4939,0.51827],[0.46003,0.54675],[0.45754,0.54685],[0.48115,0.51444],[0.46516,0.5039],[0.47967,0.51252],[0.45775,0.45843],[0.44158,0.46439],[0.46105,0.49098],[0.42151,0.3173],[0.42583,0.33989],[0.4291,0.3646],[0.45738,0.5739],[0.47088,0.37742],[0.46973,0.33545],[0.46691,0.29912],[0.43163,0.42799],[0.41253,0.43649],[0.46905,0.42883],[0.41773,0.40496],[0.47483,0.44728],[0.46923,0.49567],[0.40474,0.44505],[0.41721,0.44518],[0.42737,0.45049],[0.44469,0.45113],[0.45794,0.44816],[0.46751,0.44442],[0.48729,0.43395],[0.40372,0.47062],[0.41183,0.40186],[0.4883,0.51596],[0.46755,0.46648],[0.40197,0.41516],[0.4746,0.43923],[0.46023,0.48941],[0.4232,0.41542],[0.4693,0.485],[0.4075,0.50827],[0.46862,0.4249],[0.4774,0.4808],[0.42735,0.57646],[0.43157,0.59244],[0.40126,0.47506],[0.41596,0.55771],[0.40379,0.39242],[0.46314,0.63264],[0.48996,0.51773],[0.45849,0.47331],[0.40649,0.42054],[0.43957,0.4241],[0.44756,0.42529],[0.45348,0.5493],[0.40409,0.49754],[0.47953,0.6538],[0.45492,0.62867],[0.44465,0.61307],[0.49721,0.33529],[0.49742,0.6575],[0.45517,0.42498],[0.46227,0.42468],[0.46683,0.42518],[0.40725,0.39738],[0.45965,0.41409],[0.45139,0.409],[0.44349,0.40726],[0.43595,0.40824],[0.43142,0.41085],[0.40153,0.384],[0.43423,0.42181],[0.49562,0.52256],[0.46111,0.51905],[0.47007,0.50462],[0.48058,0.52052],[0.49703,0.41294],[0.44033,0.59679],[0.45167,0.61399],[0.47868,0.64478],[0.42151,0.57082],[0.46579,0.4208],[0.48055,0.45425],[0.49718,0.64949],[0.46589,0.64311],[0.40365,0.50454],[0.47537,0.56086],[0.47359,0.56434],[0.47203,0.5705],[0.47099,0.57827],[0.46807,0.59033],[0.45573,0.53406],[0.45384,0.53254],[0.45229,0.53088],[0.44324,0.52734],[0.41174,0.50478],[0.48122,0.44005],[0.47524,0.41508],[0.46956,0.41643],[0.45748,0.5355],[0.41374,0.537],[0.48373,0.41579],[0.46568,0.60247],[0.49461,0.46176],[0.48718,0.4492],[0.49536,0.44715],[0.47275,0.47275],[0.49717,0.63558],[0.49767,0.61831],[0.48101,0.61453],[0.44513,0.56396],[0.45279,0.49824],[0.45467,0.58524],[0.43019,0.49604],[0.44347,0.50978],[0.42291,0.5147],[0.47903,0.63122],[0.46663,0.47683],[0.44018,0.57856],[0.45214,0.59878],[0.43537,0.543],[0.40678,0.52076],[0.42564,0.55016],[0.40816,0.5326],[0.43566,0.52088],[0.4743,0.46046],[0.47206,0.50357],[0.46587,0.50162],[0.47638,0.49605],[0.46708,0.40326],[0.45101,0.39286],[0.43725,0.38886],[0.42635,0.38983],[0.41953,0.39509],[0.41848,0.41721],[0.40076,0.4473],[0.42539,0.43501],[0.43458,0.43957],[0.44662,0.44101],[0.45807,0.43978],[0.46676,0.43722],[0.47248,0.43434],[0.40336,0.44499],[0.46605,0.50266],[0.47963,0.46732],[0.4785,0.50711],[0.4834,0.51297],[0.47841,0.50852],[0.46826,0.50532],[0.48511,0.51475],[0.48669,0.51584],[0.47177,0.42568],[0.47689,0.42807],[0.47979,0.43056],[0.42889,0.41329],[0.42201,0.4069],[0.50284,0.46311],[0.56918,0.41954],[0.50412,0.51386],[0.60048,0.35851],[0.54139,0.43126],[0.55033,0.43181],[0.55968,0.43095],[0.57275,0.42345],[0.53371,0.43014],[0.55659,0.39311],[0.54549,0.39648],[0.56708,0.3946],[0.57407,0.39979],[0.57973,0.42979],[0.53402,0.61879],[0.57285,0.41591],[0.60365,0.41958],[0.5899,0.41983],[0.54959,0.48391],[0.51296,0.52813],[0.5129,0.53801],[0.52834,0.52876],[0.53916,0.53005],[0.52584,0.53638],[0.53588,0.53523],[0.55069,0.55785],[0.50082,0.51037],[0.50211,0.49648],[0.58726,0.38426],[0.527,0.45384],[0.52814,0.49662],[0.52902,0.48811],[0.58037,0.47837],[0.50221,0.47819],[0.56481,0.37333],[0.57863,0.37564],[0.59269,0.33516],[0.52058,0.39332],[0.53638,0.40358],[0.56006,0.53876],[0.59442,0.54526],[0.5206,0.50581],[0.5123,0.51007],[0.55231,0.53445],[0.54953,0.53553],[0.5833,0.36492],[0.52978,0.49942],[0.54587,0.37899],[0.54723,0.36603],[0.55528,0.30472],[0.58698,0.35049],[0.54977,0.33441],[0.59186,0.37645],[0.59549,0.36911],[0.51324,0.53335],[0.52711,0.53268],[0.53755,0.5327],[0.51892,0.50728],[0.5512,0.53497],[0.54435,0.54847],[0.54838,0.53641],[0.51375,0.50672],[0.53429,0.53688],[0.52464,0.53838],[0.51221,0.54092],[0.51395,0.60081],[0.51368,0.5861],[0.51334,0.57812],[0.51267,0.57058],[0.51145,0.56591],[0.53253,0.55543],[0.53426,0.55699],[0.53632,0.56066],[0.53782,0.56481],[0.54635,0.52452],[0.60386,0.47733],[0.53969,0.54791],[0.54186,0.54784],[0.50941,0.51452],[0.52757,0.50517],[0.51065,0.51279],[0.53793,0.45878],[0.55548,0.46558],[0.53174,0.4919],[0.57862,0.31686],[0.57274,0.33818],[0.56785,0.36077],[0.54114,0.57555],[0.52351,0.37398],[0.52545,0.33482],[0.52901,0.29888],[0.5679,0.42806],[0.58893,0.43746],[0.52933,0.42852],[0.58248,0.4046],[0.51967,0.44746],[0.5203,0.49636],[0.59808,0.44603],[0.58317,0.44615],[0.57149,0.45144],[0.55301,0.45154],[0.53884,0.44824],[0.52859,0.44412],[0.50595,0.43378],[0.59865,0.47274],[0.58861,0.40138],[0.49833,0.51585],[0.52653,0.46705],[0.60587,0.41552],[0.52127,0.43883],[0.53341,0.49055],[0.57711,0.41583],[0.52131,0.48555],[0.60079,0.5104],[0.52996,0.42457],[0.51175,0.48109],[0.57551,0.58007],[0.57256,0.59568],[0.60435,0.47656],[0.58809,0.56137],[0.59967,0.39246],[0.53417,0.63387],[0.49794,0.51748],[0.53634,0.47419],[0.59667,0.42075],[0.55914,0.42347],[0.55117,0.42428],[0.54618,0.5497],[0.59872,0.50045],[0.51618,0.65457],[0.54455,0.63067],[0.55713,0.61565],[0.54334,0.42388],[0.53646,0.4239],[0.53208,0.42446],[0.59465,0.39694],[0.53891,0.41349],[0.54688,0.40813],[0.55484,0.40663],[0.56252,0.4079],[0.56774,0.41107],[0.60432,0.38403],[0.56492,0.42186],[0.53392,0.52064],[0.51995,0.50542],[0.5119,0.52109],[0.56052,0.5991],[0.54773,0.61607],[0.51686,0.64565],[0.58444,0.57401],[0.53296,0.42027],[0.51171,0.45445],[0.53146,0.64452],[0.60191,0.50707],[0.52296,0.56169],[0.5245,0.5653],[0.52616,0.57122],[0.52697,0.57807],[0.52947,0.59132],[0.54402,0.53543],[0.54555,0.5335],[0.54706,0.53208],[0.55614,0.53036],[0.58914,0.50801],[0.51253,0.43997],[0.52167,0.41418],[0.52837,0.41581],[0.54223,0.53648],[0.58852,0.54102],[0.51111,0.41496],[0.53214,0.60355],[0.50427,0.44921],[0.5193,0.473],[0.5153,0.61535],[0.55514,0.56601],[0.54242,0.49967],[0.54437,0.58647],[0.56775,0.49856],[0.55398,0.51183],[0.57657,0.51765],[0.51682,0.63195],[0.52633,0.47748],[0.56,0.58077],[0.54711,0.60033],[0.56517,0.54521],[0.59638,0.52422],[0.57579,0.55356],[0.59711,0.53571],[0.56363,0.5236],[0.51882,0.46068],[0.51648,0.50393],[0.52463,0.50277],[0.5113,0.49637],[0.52961,0.40161],[0.54548,0.39033],[0.55974,0.38648],[0.57154,0.38797],[0.57949,0.39367],[0.58242,0.41769],[0.60465,0.44832],[0.57453,0.43576],[0.5642,0.43984],[0.55142,0.44094],[0.53949,0.4393],[0.53069,0.43674],[0.5244,0.43395],[0.60531,0.44581],[0.52535,0.50362],[0.51099,0.46725],[0.50848,0.50733],[0.50415,0.51298],[0.50919,0.5089],[0.52371,0.50641],[0.50182,0.51467],[0.50151,0.51618],[0.52629,0.42522],[0.51987,0.4276],[0.51584,0.43022],[0.57075,0.41375],[0.57817,0.40663],[0.44729,0.41498],[0.45709,0.41539],[0.4475,0.40249],[0.43758,0.41443],[0.44708,0.4276],[0.55304,0.41461],[0.56303,0.41426],[0.55282,0.402],[0.54315,0.41469],[0.55297,0.42707]].map(([x,y])=>({x,y}));
const pic=newCtx(),skin=newCtx(),feed=newCtx(640,480);
let original, demo, cameraGame=false, mode='init', step=0, drops=[], marks=[], positions=[], tick=0, stopUntil=0, py=0, prevTime=0;
let stream,model,loader,session=0,lastSeen=0,lastVideo=-1,lastDetect=0;
let toastTimer,finishTimer,tracker;
const names=['Левый глаз','Правый глаз','Нос','Рот'];
const controls=(go,second,footer,small=false)=>{
 btn.innerHTML=go;extra.innerHTML=second;extra.hidden=!second;foot.innerHTML=footer;
 btn.hidden=!go;$('readout').hidden=!!go;extra.title='';
 extra.classList.toggle('icon',small);btn.disabled=false;
 extra.setAttribute('aria-label',small?'Сначала':extra.innerText||'Назад');
};
function message(t){hint.textContent=t;hint.hidden=!t}
function setMode(m){
 sound.run(m==='play'||m==='finish');
 mode=m;$('intro').hidden=m!=='start';$('hud').hidden=!['play','finish'].includes(m);$('result').hidden=m!=='done';
 message('');$('toast').hidden=true;clearTimeout(toastTimer);clearTimeout(finishTimer);
}
function release(){
 if(stream)stream.getTracks().forEach(t=>t.stop());
 vid.srcObject=null;stream=null;lastVideo=-1;tracker=null;
 feed.clearRect(0,0,feed.canvas.width,feed.canvas.height);
}
function home(error=''){
 ++session;release();setMode('start');positions=[];original=demo;cameraGame=false;
 controls(icon('camera')+'Играть с камерой',icon('play')+'Демо',icon('lock')+'Фото остаётся на устройстве');
 if(error){message(error);hint.style.bottom='auto';hint.style.top='12px'}
 else{hint.style.bottom='';hint.style.top=''}
 drawCover(clock());
}
// Rotate to the eye line and crop around the face. The live video is mirrored before analysis.
function snapshot(src,points){
 const w=src.videoWidth||src.naturalWidth||src.width,h=src.videoHeight||src.naturalHeight||src.height;
 const v=points.map(p=>({x:p.x*w,y:p.y*h})),a=v[33],b=v[263];
 const tilt=Math.atan2(b.y-a.y,b.x-a.x),cs=Math.cos(tilt),sn=Math.sin(tilt);
 const cx=(v[234].x+v[454].x)*.5,cy=(v[10].y+v[152].y)*.5;
 const scale=Math.min(504/Math.hypot(v[234].x-v[454].x,v[234].y-v[454].y),645/Math.hypot(v[10].x-v[152].x,v[10].y-v[152].y));
 const points2=v.map(p=>({x:400+scale*((p.x-cx)*cs+(p.y-cy)*sn),y:493+scale*((p.y-cy)*cs-(p.x-cx)*sn)}));
 const c=newCtx();c.fillStyle='#cec4de';c.fillRect(0,0,W,H);
 c.save();c.translate(400,493);c.scale(scale,scale);c.rotate(-tilt);c.translate(-cx,-cy);
 c.imageSmoothingQuality='high';
 for(let i=-1;i<2;i++)for(let j=-1;j<2;j++){
 c.save();c.translate(i===1?2*w:0,j===1?2*h:0);c.scale(i?-1:1,j?-1:1);c.drawImage(src,0,0,w,h);c.restore()}
 c.restore();
 const p=points2, defs=[];
 function eye(left,right,top,bottom){
  const len=Math.abs(p[left].x-p[right].x);
  defs.push({x:(p[left].x+p[right].x)/2,y:(p[top].y+p[bottom].y)/2,rx:len*.83,ry:Math.max(len*.40,(p[bottom].y-p[top].y)*.94)});
 }
 eye(33,133,159,145);eye(362,263,386,374);
 // Cover both wings, even when the tip is off centre or one nostril sits lower.
 const wings=[49,64,98,279,294,327].map(i=>p[i].x);
 const left=Math.min(...wings),right=Math.max(...wings),nx=(left+right)/2;
 const width=Math.max(right-left,Math.abs(p[454].x-p[234].x)*.23);
 const base=Math.max(...[2,94,97,98,326,327].map(i=>p[i].y));
 const top=p[195].y-(base-p[195].y)*.32,bottom=base+width*.18;
 defs.push({x:nx,y:(top+bottom)/2,rx:width*.72,ry:(bottom-top)/2});
 // The lower edge is wider than an ellipse. Erase it separately from the movable crop.
 const noseBase={x:nx,y:base-width*.12,rx:width*.68,ry:width*.31};
 const lip=Math.max(base+4,Math.min(p[0].y,p[37].y,p[267].y));
 const split={y:(base+lip)/2,fade:clamp((lip-base)*.4,2,9)};
 const mw=Math.abs(p[291].x-p[61].x);
 defs.push({x:(p[61].x+p[291].x)/2,y:(p[0].y+p[17].y)/2-2,rx:mw*.64,ry:Math.max(46,(p[17].y-p[0].y)*.73,mw*.25)});
 defs.forEach(d=>{d.rx=Math.round(clamp(d.rx,45,192));d.ry=Math.round(clamp(d.ry,30,123));d.x=Math.round(d.x);d.y=Math.round(d.y)});
 return {image:c.canvas,defs,noseBase,split}
}
function prepare(s){
 pic.drawImage(s.image,0,0);skin.drawImage(s.image,0,0);
 // Diffuse surrounding skin inward, solving all four holes together on a coarse grid.
 const grid=newCtx(160,200),mask=newCtx(),tmp=newCtx(),masks=[...s.defs,s.noseBase];
 grid.imageSmoothingQuality='high';grid.drawImage(s.image,0,0,160,200);
 const px=grid.getImageData(0,0,160,200), buf=Float32Array.from(px.data),holes=[];
 for(let j=1;j<199;j++)for(let i=1;i<159;i++){
  if(masks.some(d=>((i*5+2-d.x)/(d.rx*1.08))**2+((j*5+2-d.y)/(d.ry*1.14))**2<1))holes.push(4*(j*160+i));
 }
 for(let pass=0;pass<70;pass++)for(let index of holes){
  for(let offset=index;offset<index+3;offset++){
   const mean=(buf[offset-4]+buf[offset+4]+buf[offset-640]+buf[offset+640])*.25;
   buf[offset]+=1.75*(mean-buf[offset]);
  }
 }
 px.data.set(buf);grid.putImageData(px,0,0);
 for(let d of masks){oval(mask,d.x,d.y,d.rx*.97,d.ry*.97);mask.fill()}
 tmp.filter='blur(8px)';tmp.drawImage(mask.canvas,0,0);tmp.filter='none';tmp.globalCompositeOperation='source-in';tmp.drawImage(grid.canvas,0,0,W,H);
 skin.drawImage(tmp.canvas,0,0);
 drops=s.defs.map(({x,y,rx,ry},i)=>{
  const sprite=newCtx(rx*2,ry*2), raw=pic.getImageData(x-rx,y-ry,rx*2,ry*2);
  for(let dy=-ry;dy<ry;dy++)for(let dx=-rx;dx<rx;dx++){
   const u=dx/rx,v=dy/ry,r=Math.hypot(u,v);
   const id=(dy+ry)*rx*8+(dx+rx)*4;
   let alpha=clamp((1-r)*(i===2?8:5.5),0,1);
   // Keep the nose out of the mouth sprite and vice versa, including during the fall.
   if(i>=2){
    const below=clamp(.5+(y+dy-s.split.y)/(2*s.split.fade),0,1);
    const central=clamp((s.noseBase.rx-Math.abs(x+dx-s.noseBase.x))/12,0,1);
    alpha*=i===2?1-below:1-central*(1-below);
   }
   raw.data[id+3]=255*alpha;
  }
  sprite.putImageData(raw,0,0);
  return {x,y,rx,ry,img:sprite.canvas};
 });
}
function oval(c,x,y,rx,ry){c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2)}
function piece(d,y,outline=false,ang=0,scale=1,shift=0){
 ctx.save();ctx.translate(d.x+shift,y);ctx.rotate(ang);ctx.scale(scale,scale);
 if(outline){
  ctx.fillStyle='#fffcf2';ctx.shadowColor='#210e37a0';ctx.shadowBlur=15;ctx.shadowOffsetY=9;
  oval(ctx,0,0,d.rx+5,d.ry+5);ctx.fill();ctx.shadowColor='transparent';
  ctx.save();oval(ctx,0,0,d.rx-4,d.ry-4);ctx.clip();
  ctx.drawImage(skin.canvas,d.x-d.rx,d.y-d.ry,2*d.rx,2*d.ry,-d.rx,-d.ry,d.rx*2,d.ry*2);
  ctx.drawImage(d.img,-d.rx,-d.ry);ctx.restore()
 }else ctx.drawImage(d.img,-d.rx,-d.ry);
 ctx.restore();
}
function shine(x,y,r,color){
 ctx.save();ctx.translate(x,y);ctx.fillStyle=color;ctx.strokeStyle='#251738';ctx.lineWidth=5;ctx.lineJoin='round';
 ctx.beginPath();ctx.moveTo(0,-r);
 for(let i=0;i<4;i++){ctx.quadraticCurveTo(r*.12,-r*.11,r,0);ctx.rotate(Math.PI/2)}
 ctx.fill();ctx.stroke();ctx.restore()
}
function drawCover(t){
 if(!demo)return;
 if(prepared!==demo){prepare(demo);prepared=demo}
 ctx.drawImage(skin.canvas,0,0);
 const wave=Math.sin(t/680);
 piece(drops[0],314+wave*8,true,-.22,1.3,-42);piece(drops[1],438-wave*7,true,.24,1.38,29);
 piece(drops[2],532+wave*5,false,.09,1.05);piece(drops[3],676-wave*6,true,-.155,1.16,-21);
 shine(665,209,46,'#e4fa60');shine(714,154,21,'#fff');shine(118,552,39,'#ffa6d8');shine(140,615,18,'#fff');
 ctx.save();ctx.translate(102,90);ctx.rotate(-.16);ctx.lineJoin=ctx.lineCap='round';ctx.strokeStyle='#281639';ctx.lineWidth=23;
 const arrow=new Path2D('M8 3 Q110 -1 137 105 M94 83 L138 108 L161 65');ctx.stroke(arrow);
 ctx.strokeStyle='#e4fa60';ctx.lineWidth=12;ctx.stroke(arrow);ctx.restore()
}
let prepared;
function setStep(){
 $('part').innerHTML='<i></i>'+names[step];$('count').innerHTML=names.map((n,i)=>'<b class="'+(i<step?'filled':i===step?'now':'')+'"></b>').join('');
 $('count').setAttribute('aria-label','Деталь '+(step+1)+' из 4');
}
function round(s,cam){
 hint.style.top='';hint.style.bottom='';original=s;cameraGame=cam;
 if(prepared!==s){prepare(s);prepared=s}
 positions=[];marks=[];step=0;setMode('play');setStep();tick=0;py=67;prevTime=clock();stopUntil=prevTime+380;
 controls('',cam?'':icon('camera')+'Играть','<button class="link" id="back">К началу</button>'+(cam?'·<button class="link" id="calibrate">Настроить заново</button>':'· Пример без камеры'));
 $('status').textContent=cam?'Моргни, чтобы поймать':'Демо · Автопоказ';
 $('meter').hidden=!cam;meter(0);
 paint()
}
function paint(){
 ctx.drawImage(skin.canvas,0,0);
 for(let i=0;i<positions.length;i++)piece(drops[i],positions[i]);
 if(mode!=='play'||step>=4)return;
 const d=drops[step];
 ctx.save();oval(ctx,d.x,d.y,d.rx+8,d.ry+8);ctx.lineWidth=6;ctx.strokeStyle='rgba(25,10,40,.64)';ctx.stroke();
 ctx.setLineDash([14,12]);ctx.strokeStyle='#fffbea';ctx.lineWidth=5;ctx.stroke();ctx.restore();
 piece(d,py,true,0,1);
 const good=Math.abs(py-d.y)<24;
 ctx.save();ctx.fillStyle=good?'#e4fa60':'#fff';ctx.strokeStyle='#29143a';ctx.lineWidth=4;ctx.lineJoin='round';
 for(const x of [30,770]){ctx.save();ctx.translate(x,d.y);ctx.scale(x===30?1:-1,1);ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(24,0);ctx.lineTo(0,15);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()}
 ctx.restore()
}
function feedback(val){
 const toast=$('toast'),great=val>=94,good=val>=80,near=val>=55;
 const tier=great?'great':good?'good':near?'near':'miss';
 const labels={great:['В яблочко!','Снайпер!','Идеально!','Вот это да!'],good:['Класс!','Ловко!','Отлично!','Красота!'],
  near:['Чуть-чуть!','Почти!','Рядом!','Так близко!'],miss:['Упс!','Мимо!','Ой-ой!','Вот это рот!']};
 toast.className=tier;toast.firstElementChild.textContent=labels[tier][step-1];
 toast.lastElementChild.textContent=val+'%';toast.hidden=false;
 sound.effect(tier);
 const dir=step%2?-1:1,quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
 const frames=quiet?[{opacity:0},{opacity:1,offset:.12},{opacity:1,offset:.88},{opacity:0}]:[
  {transform:'translateX('+(-50+190*dir)+'%) rotate('+(dir*24)+'deg) scale(.6)',opacity:0},
  {transform:'translateX(-50%) rotate(-7deg) scale(1.13)',opacity:1,offset:.21},
  {transform:'translateX(-50%) rotate(-3deg) scale(1)',opacity:1,offset:.34},
  {transform:'translateX(-50%) rotate(-4deg) scale(1)',opacity:1,offset:.81},
  {transform:'translate(-50%,-26px) rotate(4deg) scale(.88)',opacity:0}];
 toast.getAnimations().forEach(a=>a.cancel());
 toast.animate(frames,{duration:910,easing:'ease-out',fill:'forwards'});
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,920);
}
function lock(time){
 if(mode!=='play'||time<stopUntil||step>=4||$('info').open)return;
 const d=drops[step],y=clamp(py-(cameraGame?10:0),d.ry+6,H-d.ry-6);
 positions.push(y);let val=Math.round(100*Math.exp(-Math.pow((y-d.y)/148,2)));
 marks.push(val);step++;tick=0;py=71;stopUntil=time+620;
 feedback(val);
 if(step===4){
  mode='finish';release();$('count').innerHTML='<b class="filled"></b>'.repeat(4);paint();btn.disabled=true;finishTimer=setTimeout(finish,960);
 }else{setStep();paint()}
}
function finish(){
 setMode('done');paint();const avg=Math.round(marks.reduce((a,b)=>a+b)/4);
 sound.effect(avg>=80?'win':avg>=55?'good':'near');
 $('result').firstElementChild.textContent='Точность '+avg+'%';
 $('result').animate([{opacity:0,translate:'0 -30px'},{opacity:1,translate:'0 0'}],{duration:300});
 controls(cameraGame?icon('again')+'Ещё раз':icon('camera')+'Играть с камерой',cameraGame?icon('save')+'Сохранить':icon('again')+'Демо','<button class="link" id="back">К началу</button>·<button class="link" id="compare">Показать оригинал</button>');
 if(!cameraGame)return;
 extra.title='Скачать фотографию';extra.setAttribute('aria-label','Сохранить результат')
}

async function startCamera(){
 sound.activate();
 if(!navigator.mediaDevices?.getUserMedia)return home('Открой ссылку в Chrome или Safari');
 const run=++session;setMode('loading');hint.style.top='12px';hint.style.bottom='auto';message('Разреши доступ к камере');
 controls('Подключение…','Демо','<button class="link" id="back">Отмена</button>');btn.disabled=true;
 try{
  const req=navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:960}},audio:false});
  if(!loader){loader=engine().catch(e=>{console.warn(e);loader=null;return null})}
  const got=await req;if(run!==session){got.getTracks().forEach(t=>t.stop());return}
  stream=got;vid.srcObject=got;await vid.play();if(run!==session)return;
  message('Настраиваю распознавание…');model=await loader;if(run!==session)return;
  if(!model)throw new Error('model');
  hint.style.top='';hint.style.bottom='';calibrate();
  stream.getVideoTracks()[0].addEventListener('ended',()=>{if(run===session&&stream)home('Камера отключена · Доступно демо')});
 }catch(e){if(run!==session)return;
  home(e.name==='NotAllowedError'?'Нет доступа к камере · Попробуй демо':e.name==='NotFoundError'?'Камера не найдена · Есть демо':e.message==='model'?'Модель не запустилась · Выбери демо':'Камера недоступна · Попробуй демо');
 }
}
function demoRound(){sound.activate();++session;release();round(demo,false)}
function mainAction(){
 if(mode==='start'||mode==='done')startCamera()
}
function save(){
 paint();$('result').hidden=false;$('compare').textContent='Показать оригинал';const a=document.createElement('a');a.download='Моргни-'+Date.now()+'.png';a.href=board.toDataURL();a.click()
}
btn.onclick=mainAction;
extra.onclick=()=>{
 if(mode==='start'||mode==='loading'||(mode==='done'&&!cameraGame))demoRound();
 else if(mode==='play'&&!cameraGame){home();startCamera()}
 else if(mode==='done')save();else home()
};
foot.onclick=e=>{
 if(e.target.id==='back')home();
 if(e.target.id==='calibrate'&&stream&&mode==='play')calibrate();
 if(e.target.id==='compare'){
 const show=e.target.textContent==='Показать оригинал';
 if(show)ctx.drawImage(original.image,0,0);else paint();
 e.target.textContent=show?'Показать результат':'Показать оригинал';
 $('result').hidden=show
 }
};
document.addEventListener('keydown',e=>{
 if($('info').open)return;
 if(e.code==='Escape'){home();return}
 if(e.code==='Space'&&(mode==='play'||mode==='selfie'||mode==='finish'))e.preventDefault();
});
$('help').onclick=()=>{$('info').showModal();tracker?.resetLatch();sound.pause(true)};
$('okay').onclick=()=>$('info').close();
$('info').onclose=()=>{sound.pause(false);prevTime=clock();stopUntil=Math.max(stopUntil,prevTime+220)};
window.addEventListener('pagehide',()=>{if(stream||mode==='loading')home()});
function loop(t){
 requestAnimationFrame(loop);
 const dt=clamp(t-prevTime,0,65);prevTime=t;
 if(document.hidden||$('info').open)return;
 if(mode==='start'){if(!matchMedia('(prefers-reduced-motion: reduce)').matches&&t-lastDraw>38){drawCover(t);lastDraw=t}return}
 if(mode==='play'||mode==='selfie'){
  try{analyze(t)}catch(e){console.warn(e);home('Камера остановлена · Попробуй ещё раз')}
 }
 if(mode==='play'&&t>=stopUntil){
  if(cameraGame&&t-lastSeen>270)return;
  const d=drops[step],start=d.ry+10,end=H-d.ry-12;
  tick+=dt;const frac=(tick/(3050-step*155))%1;
  py=start+(end-start)*frac;paint();
  if(!cameraGame&&py>=d.y+[-87,52,-3,122][step])lock(t);
 }
}
let lastDraw=0;
sample.decode().then(()=>{
 demo=snapshot(sample,demoPoints);home();requestAnimationFrame(loop)
});
async function engine(){const mod=await import("./face-v1.js");return mod.engine()}
