import * as T from '../face-racing/vendor/three.module.min.js';
import {parts,attach} from './shapes.js?v=1';
import {laneWidth} from './run.js?v=4';

const orange=0xff690d, trim=0xffb02c, teal=0x00c5c6, navy=0x302a55,
  skin=0xbc6138, hair=0x351b21, white=0xfff8e9;
const sides=[-1,1];

function jacket() {
  const b=parts();
  b.ball(orange,0,.285,0,.245,.31,.169);
  b.rod(orange,[0,.04,0],[0,.32,0],.263,.217);
  b.ball(0xeb4611,0,.055,0,.277,.064,.224);
  b.ball(orange,0,.072,0,.28,.061,.23);
  b.ball(0xff8024,0,.5,.006,.22,.094,.186);
  b.ball(0xe7440b,0,.43,.128,.203,.119,.1);
  b.rod(skin,[0,.5,0],[0,.67,0],.09);
  for (const s of sides) {
    b.box(teal,s*.165,.357,.055,.064,.326,.243,.027,0,0,s*.19);
    b.box(0x00899c,s*.184,.147,.162,.062,.1,.041,.016,0,0,-s*.38);
    b.box(trim,s*.183,.196,.181,.076,.031,.023,.009);
  }
  b.box(0x007489,0,.291,.212,.356,.394,.153,.071,-.06);
  b.box(teal,0,.297,.226,.375,.385,.156,.073,-.06);
  b.box(white,0,.293,.255,.355,.368,.153,.063,-.06);
  b.box(0xffae33,0,.144,.33,.15,.019,.012,.005);
  const bolt=new T.Shape();
  bolt.moveTo(.005,.111); bolt.lineTo(-.077,-.012); bolt.lineTo(-.013,-.012);
  bolt.lineTo(-.046,-.108); bolt.lineTo(.079,.025); bolt.lineTo(.015,.025);bolt.lineTo(.068,.111);
  b.add(new T.ExtrudeGeometry(bolt,{depth:.006,bevelEnabled:false}),0x00aaba,0,.295,.339);
  return b.mesh();
}

function head() {
  const b=parts();
  b.ball(skin,0,.06,-.045,.202,.233,.202);
  b.ball(hair,0,.106,.007,.226,.237,.229);
  for(const s of sides) {
    b.ball(0x462329,s*.09,.148,.025,.146,.208,.214);
    b.rod(0x492830,[s*.18,.067,-.022],[s*.238,.067,-.022],.117);
    b.rod(orange,[s*.209,.067,-.022],[s*.27,.067,-.022],.12,.1,24);
    b.rod(trim,[s*.261,.067,-.022],[s*.28,.067,-.022],.088,.08,24);
    b.rod(orange,[s*.28,.067,-.022],[s*.284,.067,-.022],.058);
    b.ball(0x2c181f,s*.218,.297,.089,.171,.171,.161);
    for(let i=0; i<30; i++) {
      const t=i*2.4, y=i/15-1, radius=Math.sqrt(1-y*y)*.14;
      b.ball([0x391c20,0x522b27,0x462124,0x31171a][i%4],s*(.22+radius*Math.cos(t)),.30+y*.143,
        .102+radius*Math.sin(t),.056,.065,.057,true);
    }
  }
  b.add(new T.TorusGeometry(.245,.023,8,32,Math.PI),orange,0,.118,-.048);
  b.add(new T.TorusGeometry(.242,.013,8,32,Math.PI),trim,0,.133,-.054);
  return b.mesh();
}

function arm() {
  const a=parts(), b=parts();
  a.ball(orange,0,-.086,0,.116,.186,.127);
  a.ball(0xff7416,0,-.198,0,.112,.131,.115);
  a.rod(0xde4110,[0,-.26,0],[0,-.303,0],.108,.087);
  a.rod(trim,[0,-.279,0],[0,-.291,0],.101,.097);
  b.ball(skin,0,0,0,.075);
  b.rod(skin,[0,0,0],[0,-.25,0],.074,.049);
  b.rod(teal,[0,-.20,0],[0,-.238,0],.062);
  b.ball(skin,0,-.292,0,.068,.089,.069);
  b.ball(skin,.035,-.273,-.043,.038,.058,.039);
  const upper=a.mesh(), lower=attach(upper,b.mesh(),0,-.29,0);
  return {upper,lower};
}

function leg(s) {
  const a=parts(), b=parts(), c=parts();
  a.ball(navy,0,-.12,0,.137,.231,.151);
  a.rod(navy,[0,-.16,0],[0,-.39,0],.135,.098);
  a.box(0x403867,s*.113,-.194,.01,.055,.202,.196,.025);
  a.box(0x504371,s*.127,-.143,.012,.05,.058,.204,.014);
  a.ball(navy,0,-.39,0,.109,.125,.11);
  b.rod(navy,[0,-.014,0],[0,-.321,0],.112,.083);
  b.ball(0x38305f,0,-.138,.02,.114,.19,.102);
  b.rod(0x473d70,[0,-.267,0],[0,-.325,0],.102,.08);
  b.rod(skin,[0,-.32,0],[0,-.41,0],.07,.062);
  b.rod(white,[0,-.377,0],[0,-.427,0],.071);
  c.box(white,0,-.021,-.059,.194,.166,.337,.074);
  c.box(teal,0,.007,.017,.19,.148,.221,.053);
  c.box(0x008ea9,0,.016,.115,.119,.091,.031,.015);
  c.box(white,0,-.075,-.059,.206,.091,.368,.043);
  c.box(orange,0,-.108,-.052,.178,.044,.331,.021);
  for(let i=0; i<5; i++) c.box(0xff9a23,0,-.131,-.166+i*.055,.135,.007,.019);
  const thigh=a.mesh(), shin=attach(thigh,b.mesh(),0,-.39,0);
  const shoe=attach(shin,c.mesh(),0,-.405,0);
  return {thigh,shin,shoe};
}

export function courier(scene){
  const root=attach(scene,new T.Group()), b=parts();
  b.ball(navy,0,0,0,.244,.157,.16);
  const hips=attach(root,b.mesh()), torso=attach(hips,jacket()), face=attach(torso,head(),0,.624,-.033);
  const limbs=sides.map(s=>{
    const a=arm(), l=leg(s);
    attach(torso,a.upper,s*.22,.425,0);
    attach(hips,l.thigh,s*.109,0,0);
    return {...a,...l,s};
  });
  const mix=T.MathUtils.lerp;
  let tuck=0, fly=0;
  function pose(g,dt) {
    const t=g.stride, wave=Math.sin(t), twist=g.lean, crouch=g.slide > 0;
    tuck=mix(tuck,Number(crouch),1-Math.exp(-dt*38));
    fly=mix(fly,Number(!g.grounded&&!crouch),1-Math.exp(-dt*21));
    const motion=1-Math.max(tuck,fly);
    const impact=Math.sin(Math.PI*g.land/.16)*motion;
    root.position.set(g.x*laneWidth,g.y,0);
    root.rotation.z=-twist*.18*(1-tuck);
    hips.position.y=mix(.87-.043*Math.cos(2*t)*motion-.075*impact,.186,tuck);
    hips.rotation.y=.12*wave*motion-.23*twist+.45*tuck;
    torso.rotation.y=-.29*wave*motion+.15*fly-.7*tuck;
    torso.rotation.x=mix(-.36+.056*Math.cos(2*t)-.19*impact-.06*fly,.94,tuck);
    torso.rotation.z=-.046*wave*motion+.12*tuck;
    face.rotation.x=.22+.032*Math.sin(2*t)-.76*tuck;
    face.rotation.y=-torso.rotation.y*.53;
    face.rotation.z=.035*wave-.1*twist;
    for (const {s,thigh,shin,shoe,upper,lower} of limbs) {
      const drive=s*wave, lift=(1+s*Math.cos(t))/2;
      thigh.rotation.x=mix(mix(.36+.83*drive, s===1?1.52:-.34,fly),s===1?1.56:2.22,tuck);
      thigh.rotation.z=s*(.038+.13*fly+.09*tuck)-twist*.28;
      shin.rotation.x=mix(mix(-.17-1.42*lift, s===1?-1.31:-1.23,fly),s===1?-.13:-1.41,tuck);
      shoe.rotation.x=.19-.34*lift+.5*tuck;
      upper.rotation.x=mix(mix(-.53-1.12*drive,s===1?-1.48:.75,fly),s===1?-.10:-1.12,tuck);
      upper.rotation.z=mix(s*(.34+.16*drive+.51*fly)-twist*.36,s===1?1.05:-.68,tuck);
      lower.rotation.x=mix(1.29-.22*drive,.66,Math.max(fly,tuck));
    }
  }
  return {root,pose,feet:limbs.map(l=>l.shoe)};
}
