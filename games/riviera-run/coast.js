import * as T from '../face-racing/vendor/three.module.min.js';
import {parts,attach,map,painted} from './shapes.js?v=1';
import {tram} from './objects.js?v=1';
import {random} from '../face-racing/geometry.js?v=coast1';

const sides=[-1,1], ivory=0xffe6bf, gold=0xffb52b, green=0x165555;
const block=36;

function pavement() {
  const rand=random(456);
  const surface=painted(1024,2048,(c,w,h)=>{
    const g=c.createLinearGradient(0,0,w,0);
    for(const [at,col] of [[0,'#97525c'],[.11,'#eb8865'],[.35,'#ffa77c'],[.51,'#ffb58a'],
      [.84,'#ffa47a'],[1,'#ab6267']])g.addColorStop(at,col);
    c.fillStyle=g;c.fillRect(0,0,w,h);
    for(let i=0;i<56000;i++){
      c.fillStyle=rand()<.5?'#fff5b811':'#ac38580d';
      c.fillRect(rand()*w,rand()*h,rand()*3,rand()*6);
    }
    for(let i=0;i<16;i++){
      c.fillStyle='#88304d1c';c.fillRect(0,128*i,w,2);
      c.fillStyle='#ffffd622';c.fillRect(0,128*i+2,w,2);
    }
    for(const s of sides){
      for(const path of [1.275,3.825]){
        const x=w/2+w*s*path/8.5;
        c.fillStyle='#fff5cd';c.fillRect(x-6,0,12,h);
        for(const [k,col] of [[0,'#833c47'],[2,'#ac6663'],[5,'#fff3d4'],[9,'#895957']]){
          c.fillStyle=col;c.fillRect(x+(14+k)*s,0,4*s,h);
        }
      }
    }
    for(let i=0;i<60;i++){
      c.fillStyle=i%2?'#e7337580':'#ff396e98';
      c.beginPath();c.ellipse(rand()**2*245+(i%2?0:770),rand()*h,3,7,rand()*4,0,7);c.fill();
    }
  });
  surface.wrapT=T.RepeatWrapping;
  surface.repeat.y=6;
  const m=new T.Mesh(new T.PlaneGeometry(8.5,108),
    new T.MeshPhongMaterial({map:surface,specular:0x241512,shininess:12}));
  m.rotation.x=-Math.PI/2;
  m.receiveShadow=true;
  return m;
}

function flowers(b,x,y,z,rand) {
  b.rod(0xdd8a49,[x,y,z],[x,y+.4,z],.234,.387);
  b.rod(ivory,[x,y+.337,z],[x,y+.441,z],.405);
  for(let i=0;i<22;i++){
    const a=2.4*i, r=.45*Math.sqrt(i/22), h=y+.78-.4*(i/22)**2;
    const dx=x+r*Math.cos(a), dz=z+r*Math.sin(a);
    b.ball(i%2?0x608226:0x398339,dx,h-.126,dz,.146,.204,.156,true);
    b.ball([0xff217b,0xff6495,0xc50064,0xfb459e][i%4],dx,h,dz,.136,.11+rand()*.07,.142,true);
    if(i%3===0)b.ball(0xffeb73,dx,h+.133,dz,.047,.05,.058,true);
  }
}

function palm(b,x,z,dir){
  const p=t=>[x+dir*.85*t*t,t*5.52,z+.28*t];
  for(let i=0;i<11;i++)b.rod(i%2?0xb95729:0xc6713b,p(i/11),p((i+1)/11),.201-i*.006,.18-i*.006,8);
  const [u,h,v]=p(1);
  for(let i=0;i<13;i++){
    const a=i*2.4, len=2.4+.84*Math.cos(i*31), rise=i%2?1.12:.45;
    const at=(t,w=0)=>[u+len*t*Math.cos(a)-w*Math.sin(a),h+rise*4*t*(1-t)-t*.76-Math.abs(w)*.54,v+len*t*Math.sin(a)+w*Math.cos(a)];
    for(let j=0;j<8;j++){
      const t=j/8, r=.37*Math.sin(.28+t*2.69);
      b.rod(i%2?0x8db01a:0x639929,at(t),at(t+.126),.046,.03,5);
      for(const s of sides){
        const color=[0xb2c527,0x679416,0x90b215,0x488336][(i+j%2)%4];
        b.rod(color,at(t),at(t+.163,r*s),.153*Math.sin(.49+t*2.5),.016,4);
      }
    }
  }
  for(const s of sides)b.ball(0x9b4832,u+.17*s,h-.13,v,.212,.262,.212,true);
}

function arch(b,z){
  const point=a=>[4.46*Math.cos(a),3.95+3.45*Math.sin(a),z];
  for(const s of sides){
    b.box(0xe69765,s*4.44,2,z,.79,4,.87);
    b.box(ivory,s*4.44,3.87,z,1.02,.37,1.01,.066);
  }
  for(let i=0;i<26;i++){
    b.rod(i%2?0xffbe86:ivory,point(i*Math.PI/26),point((i+1)*Math.PI/26),.537,.547,8);
  }
  for(let i=0;i<60;i++){
    const [x,y]=point(Math.PI*i/60);
    const r=.211+.111*Math.cos(3.2*x);
    b.ball(0x66912c,x,y+.31,z+.251,r+.075,r,r+.067,true);
    b.ball(i%2?0xff2389:0xe60f68,x,y+.21,z+.435,r,r,r,true);
  }
}

function festoon(b,z) {
  const p=t=>[4.64*(t*2-1),5.87-3.68*t*(1-t),z+.55*t];
  for(const s of sides){
    b.rod(green,[s*4.63,0,z],[s*4.63,6.12,z],.107,.057,10);
    for(const y of [.83,1.21,5.84,6.09])b.ball(gold,s*4.63,y,z,.139,.124,.139,true);
  }
  for(let i=0;i<22;i++){
    const t=i/22, a=p(t), end=p(t+.045), tip=p(t+.023);
    b.rod(0x4d353d,a,end,.016,.016,5);
    tip[1]-=.43;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute([...a,...tip,...end,...a,...end,...tip],3));
    geo.computeVertexNormals();
    b.add(geo,[0xff5353,0xffbd11,0x00bda6,0x2497ed,0xff3984][i%5],0,0,0);
  }
}

function seafront(facade){
  const rand=random(331), b=parts();
  for(const s of sides){
    b.box(0xdc926b,s*4.31,.12,-18,.47,.3,36);
    b.box(ivory,s*4.31,.808,-18,.46,.184,36);
    for(let j=0;j<36;j++){
      b.box(0xffd5a5,s*4.31,.49,-j-.5,.304,.58,.247);
      if(j%4===0)b.box(ivory,s*4.31,.51,-j,.485,1.025,.46,.046);
    }
    for(const z of [-3,-17,-27])flowers(b,s*4.28,.926,z,rand);
  }
  b.box(0xf3b786,-7.3,-.17,-18,6,.348,36);
  for(const x of [-4.94,-6.61])b.box(0x565473,x,.02,-18,.105,.07,36);
  for(let i=0;i<6;i++) {
    const z=-i*6-3;
    b.box(0xf39752,-10.51,5.66,z,4,11.31,6);
    b.box(0xd55522,-10.51,11.29,z,4.521,.29,5.98);
    b.box(0xffba70,-9.41,11.87,z,1.05,1.25,1.06);
    b.box(0xdd502c,-9.41,12.48,z,1.26,.24,1.28);
    b.box(0xffd08f,-8.24,4.01,z+.9,.711,.157,3.47);
    for(let j=0;j<9;j++)b.box(j%2?0xff4450:ivory,-8.029,3.379,z+2.35-j*.39,1.38,.162,.39,0,0,0,-.339);
  }
  palm(b,4.91,-8,-1);
  palm(b,-7.17,-24,1);
  festoon(b,-14);
  const m=b.mesh();m.receiveShadow=true;
  const front=attach(m,new T.Mesh(new T.PlaneGeometry(36,11.29),new T.MeshBasicMaterial({map:facade})),-8.49,5.65,-18);
  front.rotation.y=Math.PI/2;
  return m;
}

export function coast(scene){
  const sky=map('./bay.webp');
  // Keep the horizon stable. Compress the near water into the last part
  // of the panorama so wide displays never stretch its bottom row.
  const uniforms={bay:{value:sky},frame:{value:new T.Vector4()},time:{value:0}};
  const sea=attach(scene,new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,depthTest:false,depthWrite:false,
    vertexShader:`
      varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
    `,
    fragmentShader:`
      varying vec2 coord;
      uniform sampler2D bay;
      uniform vec4 frame;
      uniform float time;
      void main(){
        float delta=(coord.y-frame.z)*frame.y;
        float v=delta<0. ? .33*exp(delta*3.) : .33+delta;
        float u=coord.x*frame.x+frame.w;
        float water=smoothstep(.04,.21,-delta);
        float glint=sin(835.*v+13.*u+time*1.6)*sin(201.*u+75.*v-time);
        vec3 col=texture2D(bay,vec2(u+.0018*water*glint,v)).rgb;
        gl_FragColor=vec4(col+water*.16*pow(max(0.,glint),8.),1.);
        #include <colorspace_fragment>
      }
    `
  })));
  sea.frustumCulled=false;
  sea.renderOrder=-10;
  scene.fog=new T.FogExp2(0xfff0d8,.020);
  const floor=attach(scene,pavement(),0,0,-45);
  const facade=map('./facade.webp');
  facade.wrapS=T.RepeatWrapping;
  facade.repeat.x=2;
  const base=seafront(facade);
  const blocks=[base,base.clone(),base.clone(),base.clone()].map(m=>attach(scene,m));
  const b=parts();
  arch(b,0);
  const bridge=attach(scene,b.mesh());
  const passing=attach(scene,tram());
  return (g,camera)=>{
    const aspect=camera.aspect;
    const w=Math.min(1,.51+aspect*.25), h=Math.min(1,w*1.5/aspect);
    const horizon=.5+Math.tan(camera.rotation.x)/(2*Math.tan(camera.fov*Math.PI/360));
    uniforms.frame.value.set(w,h,1-horizon,(1-w)*.72+.002*camera.position.x);
    uniforms.time.value=g.time;
    floor.material.map.offset.y=(g.distance%18)/18;
    blocks.forEach((m,i)=>m.position.z=g.distance%block+(1-i)*block);
    bridge.position.z=(g.distance+31)%72-62;
    passing.position.set(-5.77,0,(g.distance*1.45+62)%82-57);
  };
}
