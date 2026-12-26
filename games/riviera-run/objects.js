import * as T from '../face-racing/vendor/three.module.min.js';
import {parts,attach,painted} from './shapes.js?v=1';
import {car,roof,ramp} from './run.js?v=4';

const cream=0xffefcf, red=0xe91d3c, ink=0x29233f, teal=0x00a89e;
const sides=[-1,1];
function facePlate(under) {
  const panel=painted(512,under?512:240,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#fff');g.addColorStop(1,'#ffe7ca');
    c.fillStyle=g;c.fillRect(0,0,w,h);
    c.fillStyle='#ed1232';
    const stripe=under?64:31;
    for(let i=0;i<10;i+=2){
      c.fillRect(i*w/10,0,w/10,stripe);
      c.fillRect(i*w/10,h-stripe,w/10,stripe);
    }
    c.translate(w/2,h/2);
    if(under)c.scale(1,-1);
    c.scale(1,under?1:.47);
    if(!under)c.scale(.86,1);
    for(const dy of [-90,90]){
      c.beginPath();
      c.moveTo(-225,dy+7);c.lineTo(0,dy-100);c.lineTo(225,dy+7);
      c.lineTo(225,dy+120);c.lineTo(0,dy+13);c.lineTo(-225,dy+120);
      c.closePath();c.fill();
    }
  });
  return new T.Mesh(new T.PlaneGeometry(2.13,under?2.04:.99),new T.MeshBasicMaterial({map:panel}));
}
function gate(under){
  const b=parts(), h=under?2.12:1.04, bottom=under?1.27:0, y=bottom+h/2;
  b.box(ink,0,y,0,2.29,h,.38,.07);
  b.box(red,0,y,.10,2.23,h-.035,.218,.048);
  for(const s of sides) {
    b.box(ink,s*1.04,.066,0,.286,.13,.69,.05);
    if(under) {
      b.box(0x802337,s*1.054,.72,0,.172,1.42,.25,.04);
      for(let i=0;i<3;i++)b.box(0xffbb29,s*1.054,.29+i*.39,0,.184,.174,.26,.026);
    }
    for(const dir of sides) {
      if(!under && dir<0)continue;
      const ly=y+dir*(h/2-.138);
      b.rod(ink,[s*.972,ly,.2],[s*.972,ly,.31],.145,.145,18);
      b.ball(red,s*.972,ly,.313,.109,.109,.045);
      b.ball(0xffbb3f,s*.972,ly+.02,.33,.079,.065,.037);
    }
  }
  const m=b.mesh();
  attach(m,facePlate(under),0,y,.212);
  return m;
}

export function tram(colour=teal) {
  const b=parts(), z=-car/2;
  b.box(ink,0,.325,z,1.87,.39,car-.35,.16);
  b.box(colour,0,1.34,z,2.23,2.04,car,.20);
  b.box(cream,0,1.78,z,2.246,1.226,car+.015,.15);
  b.box(0xf7a43a,0,1.183,z,2.25,.04,car+.022);
  b.box(0xffe6bc,0,roof-.164,z,2.26,.322,car-.06,.147);
  b.box(0x437284,0,roof-.033,z,1.94,.075,car-.35,.033);
  for(let i=0;i<7;i++){
    b.box(0x779fa3,0,roof+.008,-.79-i*1.72,1.83,.04,.05);
  }
  for(const s of sides){
    b.box(0x152440,s*.45,1.74,.01,.867,.846,.07,.031);
    b.box(0x325477,s*.45,1.75,.051,.77,.744,.026,.012);
    b.box(0x51849c,s*.45,1.935,.07,.764,.287,.022);
    b.box(0xbedde5,s*.45,2.076,.085,.767,.021,.015);
    b.rod(0xeb9d33,[s*.76,.819,.015],[s*.76,.819,.106],.168,.157);
    b.ball(0xfffbc3,s*.76,.824,.11,.12,.12,.043);
    for(let i=0;i<9;i++){
      const cz=-.827-i*1.29;
      b.box(ink,s*1.115,1.76,cz,.041,.86,1.11);
      b.box(0x345677,s*1.141,1.76,cz,.023,.752,1.011);
      b.box(0x88afba,s*1.155,1.976,cz,.018,.258,1.011);
      if(i===1||i===7)b.box(cream,s*1.125,.78,cz,.036,.802,1.1);
    }
  }
  b.box(ink,0,.42,.045,2.23,.172,.181,.063);
  b.box(0xffc346,0,.869,.036,.625,.098,.064,.03);
  b.box(0xffd456,0,.733,.036,.388,.067,.059,.028);
  return b.mesh();
}

function incline(){
  const m=new T.Group();
  attach(m,tram(0xee6337),0,0,-ramp);
  const a=Math.atan2(roof,ramp), len=Math.hypot(roof,ramp), b=parts();
  b.box(0x007e89,0,0,0,2.32,.19,len,.055);
  for(const s of sides)b.box(0xffbc2c,s*1.074,.12,0,.148,.176,len);
  for(let i=-2; i<=2; i++)for(const s of sides){
    b.box(0x83ffdd,s*.39,.103,i*1.27+.18,.912,.026,.185,0,0,-s*.44);
  }
  attach(m,b.mesh(),0,roof/2-.106,-ramp/2).rotation.x=a;
  return m;
}

function token(){
  const b=parts(), shape=new T.Shape();
  b.rod(0xf79205,[0,0,-.055],[0,0,.055],.286,.286,24);
  for(const s of sides){
    b.add(new T.TorusGeometry(.252,.033,6,24),0xffd227,0,0,s*.051);
    b.rod(0xffb505,[0,0,0],[0,0,s*.059],.216,.216,24);
  }
  shape.moveTo(0,.202);
  for(const [x,y,a,d] of [[.038,.04,.188,0],[.038,-.04,0,-.202],[-.038,-.04,-.188,0],[-.038,.04,0,.202]]){
    shape.quadraticCurveTo(x,y,a,d);
  }
  b.add(new T.ExtrudeGeometry(shape,{depth:.141,bevelThickness:.007,bevelSize:.009,bevelSegments:1,curveSegments:4}),0xfff482,0,0,-.071);
  return b.mesh(new T.MeshPhongMaterial({vertexColors:true,emissive:0x9a4700,specular:0xfff68a,shininess:12}));
}

export function models() {
  const coin=token();
  coin.castShadow=false;
  return {coin,jump:gate(false),slide:gate(true),tram:tram(),ramp:incline()};
}
