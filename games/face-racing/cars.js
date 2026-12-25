import * as T from './vendor/three.module.min.js';
import {batch,texture} from './geometry.js?v=coast1';

const rubber=0x100f19,trim=0x191927,glass=0x091426,alloy=0xabbad0;
const orange=0xff6008;
const paints=[orange,0x24a4ce,0xe9e9ed,0xe12d56,0x474876,0xffbb27,0x8dbbc1];
function shadow(){
 const map=texture(128,256,g=>{
  g.filter='blur(4px)';g.fillStyle='rgba(15,9,30,.67)';
  g.beginPath();g.roundRect(14,15,104,224,26);g.fill();
  g.filter='blur(2px)';g.fillStyle='#0a0817e8';
  g.beginPath();g.roundRect(10,21,89,205,18);g.fill();
 });
 const m=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false});
 const s=new T.Mesh(new T.PlaneGeometry(3.31,5.95),m);
 s.rotation.x=-Math.PI/2;s.position.set(.32,.021,.23);
 return s;
}
function brakeLights(car){
 const glow=texture(96,96,g=>{
  const gradient=g.createRadialGradient(48,48,1,48,48,48);
  gradient.addColorStop(0,'#ff401dba');gradient.addColorStop(.38,'#ff23004a');
  gradient.addColorStop(1,'#ff100000');g.fillStyle=gradient;g.fillRect(0,0,96,96);
 });
 const material=new T.SpriteMaterial({map:glow,blending:T.AdditiveBlending,depthWrite:false});
 for(const s of [-1,1]){
  const light=new T.Sprite(material);light.position.set(.61*s,.785,2.38);
  light.scale.set(1.02,.52,1);car.add(light);
 }
}

// Loft transverse sections along the car, with interpolated surface normals for the clear coat.
function loft(b,sections,colour,finish){
 const points=sections.map(([z,w,floor,top,bevel])=>{
  const side=[[0,top],[.43*w,top-.009],[.76*w,top-.024],[.93*w,top-bevel*.49],
   [w,top-bevel],[.998*w,floor+.075],[.955*w,floor],[.79*w,floor-.012]];
  return [...side.slice(1).reverse().map(([x,y])=>[-x,y,z]),...side.map(([x,y])=>[x,y,z])];
 });
 const last=points.length-1,edge=points[0].length-1;
 const at=(i,j)=>new T.Vector3(...points[Math.max(0,Math.min(last,i))][Math.max(0,Math.min(edge,j))]);
 const ns=points.map((r,i)=>r.map((_,j)=>at(i+1,j).sub(at(i-1,j))
  .cross(at(i,j+1).sub(at(i,j-1))).normalize().toArray()));
 for(let i=0;i<last;i++){
  const a=points[i],d=points[i+1];
  for(let j=0;j<edge;j++){
   b.quad(a[j],a[j+1],d[j+1],d[j],colour,finish,[ns[i][j],ns[i][j+1],ns[i+1][j+1],ns[i+1][j]]);
  }
 }
 for(const i of [0,last]){
  const p=points[i],centre=[0,sections[i][2],sections[i][0]];
  for(let j=0;j<edge;j++)b.quad(p[j],p[j+1],centre,centre,colour,finish);
 }
}
function wheel(b,s,z,detail){
 const n=detail?24:12;
 function point(x,r,i){
  const a=i*Math.PI*2/n;
  return [s*x,.348+r*Math.sin(a),z+r*Math.cos(a)];
 }
 for(let i=0;i<n;i++){
  for(const [x,r,xx,rr,c,f] of [[.75,.337,1.005,.344,rubber,0],[1.005,.344,1.022,.32,0x292434,.3],
    [1.022,.32,1.022,.259,rubber,0],[1.023,.259,1.023,.236,alloy,.8],[1.022,.236,1.022,0,trim,.18]]){
   b.quad(point(x,r,i),point(xx,rr,i),point(xx,rr,i+1),point(x,r,i+1),c,f);
  }
  if(detail&&i%3===0)b.quad(point(1.024,.045,i),point(1.024,.235,i+1),point(1.024,.235,i+1.5),point(1.024,.045,i+2),alloy,.72);
 }
}

export function fleet(material,steerable=false){
 const contact=shadow();
 return paints.map((paint,kind)=>{
  const b=batch(),hero=!kind,van=kind===2,utility=kind===4||kind===6;
  const roof=van?2.16:utility?1.77:hero?1.32:1.47;
  const belt=van||utility?1.12:hero?.91:1.01;
  const nose=hero?.68:.85;
  loft(b,[[-2.31,.69,.22,nose-.19,.11],[-2.24,.864,.18,nose-.09,.12],[-2.05,.945,.17,nose,.16],
   [-1.6,.992,.16,nose+.11,.17],[-1.28,1,.16,nose+.14,.175],[-.83,.967,.16,belt-.045,.16],
   [.12,.944,.16,belt,.17],[.75,.98,.18,belt+.022,.15],[1.31,1.015,.17,belt+.052,.158],
   [1.77,1.008,.18,belt+.048,.153],[2.12,.956,.21,belt+.031,.153],[2.236,.865,.235,belt-.024,.13]],paint,.74);
  const front=van?-1.57:-1.18,top=van?-.93:-.44,rear=van?1.88:utility?1.52:hero?.45:.76;
  const end=van?2.17:utility?1.97:hero?1.53:1.68;
  function cross(z,w,y){
   return [[-w,y-.068,z],[-.8*w,y-.018,z],[0,y,z],[.8*w,y-.018,z],[w,y-.068,z]];
  }
  const rings=[
   cross(front,.834,belt-.018),cross(top-.075,.714,roof-.045),cross(top,.714,roof),
   cross(rear,.704,roof+.008),cross(rear+.069,.717,roof-.023),cross(end,.847,belt+.048)
  ];
  for(let i=0;i<5;i++){
   const a=rings[i],d=rings[i+1];
   const roofPanel=i>0&&i<4;
   for(let j=0;j<4;j++)b.quad(a[j],a[j+1],d[j+1],d[j],roofPanel?paint:glass,roofPanel?.81:1.14);
   for(const j of [0,4]){
    const p=a[j],q=d[j],base=t=>[Math.sign(t[0])*.881,belt-.084,t[2]];
    b.quad(p,q,base(q),base(p),van&&i>=2?paint:glass,.83);
    b.beam(p,q,.045,trim,.18);
    b.beam(base(p),base(q),.052,trim,.17);
   }
  }
  for(const s of [-1,1]){
   const j=s<0?0:4;
   b.beam(rings[0][j],rings[2][j],.066,paint,.7);
   b.beam(rings[3][j],rings[5][j],hero?.11:.14,paint,.73);
   b.beam([s*.72,roof-.056,.125],[s*.888,belt-.062,.18],.057,trim,.1);
   b.beam([s*.88,belt-.047,-.8],[s*1.042,belt+.029,-.76],.055,trim);
   b.box(s*1.06,belt+.042,-.765,.19,.111,.166,paint,.9);
   b.box(s*1.06,belt+.038,-.672,.173,.093,.017,alloy,.69);
   b.box(s*.946,.18,0,.088,.109,2.1,trim,.24);
   b.box(s*.968,belt-.174,.34,.031,.034,.18,alloy,.25);
   if(!hero||!steerable)wheel(b,s,-1.422,hero);
   wheel(b,s,1.404,hero);
   // Wraparound lamps, rear reflectors, tailpipes and splitter.
   const y=belt-.176;
   b.beam([s*.311,y,2.259],[s*.84,y+.014,2.259],.139,rubber,.28);
   b.beam([s*.36,y+.024,2.334],[s*.83,y+.041,2.334],.05,0xff2233,-1);
   b.beam([s*.39,y+.031,2.363],[s*.81,y+.045,2.363],.017,0xffaaa0,-1);
   b.beam([s*.849,y,2.289],[s*.969,y+.024,2.073],.075,0xff112e,-1);
   b.box(s*.724,.34,2.24,.22,.036,.027,0xff233a,-1);
   b.box(s*.649,.219,2.273,.22,.096,.136,alloy,.46);
   b.box(s*.649,.219,2.35,.174,.071,.015,rubber);
   b.beam([s*.53,nose-.074,-2.253],[s*.908,nose-.077,-2.13],.094,0xeaf9ff,-1);
   b.beam([s*.575,nose-.032,-2.16],[s*.782,nose+.092,-1.647],.022,paint,.48);
   if(hero){
    b.beam([s*.81,.254,2.196],[s*.92,.404,2.139],.066,trim);
    b.beam([s*.694,.947,1.94],[s*.663,1.018,2.064],.064,trim);
    b.beam([s*.755,.939,1.78],[s*.87,.961,2.056],.043,paint,.85);
    for(let i=0;i<3;i++)b.box(s*(.29+i*.072),.172,2.193,.031,.13,.243,trim,.2);
   }
  }
  b.box(0,.19,2.086,1.73,.177,.344,trim,.22);
  b.box(0,.51,2.248,.565,.187,.024,rubber);
  b.box(0,.51,2.267,.484,.133,.02,0xffdf99,.1);
  for(let i=-3;i<=3;i++)b.box(i*.052,.51,2.281,.028,.074,.009,trim);
  if(hero){
   // Slim graphite ducktail and a dark panoramic roof with orange side rails.
   b.box(0,1.013,2.073,1.808,.045,.147,rubber,.68);
   b.box(0,1.04,2.098,1.80,.018,.077,paint,.77);
   for(const s of [-1,1]){
    b.quad([0,roof+.012,-.384],[s*.546,roof-.007,-.384],[s*.534,roof,.355],[0,roof+.02,.355],glass,1.12);
    b.beam([s*.347,.953,1.571],[s*.347,.969,1.933],.048,trim,.09);
    b.beam([s*.49,.852,-1.146],[s*.337,.786,-1.676],.054,trim,.2);
    b.beam([s*.833,belt+.054,1.52],[s*.794,.997,1.603],.042,trim,.16);
    b.beam([s*.12,.961,1.584],[s*.802,.915,1.595],.026,trim,.38);
    b.beam([s*.26,.779,2.255],[s*.015,.779,2.255],.058,rubber,.34);
    b.beam([s*.321,.758,2.296],[s*.064,.758,2.296],.021,0xff293a,-1);
   }
   b.box(0,.79,2.284,.104,.05,.03,alloy,.83);
   b.box(0,.959,1.56,.54,.028,.051,0xff1a26,-1);
  }
  if(van){
   b.box(0,1.408,.97,1.883,1.50,2.46,paint,.32);
   b.box(0,1.676,2.204,1.644,.627,.019,glass,.83);
   b.box(0,1.403,2.219,.056,1.45,.014,paint);
   for(const s of [-1,1])b.box(.893*s,1.087,2.216,.073,.464,.036,0xe42f30,-1);
  }
  if(utility)for(const s of [-1,1])b.box(.591*s,roof+.036,.56,.052,.082,1.734,trim,.4);
  const car=b.mesh(material);car.add(contact.clone());
  if(hero){
   brakeLights(car);
   if(steerable){
    // Pivot each tyre at its hub, keeping the rear axle fixed to the body.
    car.frontWheels=[-1,1].map(side=>{
     const parts=batch();
     wheel(parts,side,0,true);
     const tyre=parts.mesh(material);
     tyre.position.set(side*.89,.348,-1.422);
     tyre.geometry.translate(-tyre.position.x,-tyre.position.y,0);
     car.add(tyre);
     return tyre;
    });
   }
  }
  else car.scale.set(.93,1,.94);
  return car;
 });
}
