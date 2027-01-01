import * as T from '../face-racing/vendor/three.module.min.js';
import {knight,scenery,treasure,Batch} from './models.js?v=1';
import {ground,dist,wrap,clearShot} from './world.js?v=1';
import {FALL} from './battle.js?v=2';

const mix=(a,b,f)=>a+(b-a)*f, up=new T.Vector3(0,1,0);
function sky(){
  return new T.Mesh(new T.SphereGeometry(440,32,18),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    vertexShader:'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`
    varying vec3 v;
    void main(){
      vec3 n=normalize(v);
      float s=distance(n,normalize(vec3(.48,.29,-.82)));
      vec3 c=mix(vec3(1.,.77,.5),vec3(.21,.56,.81),smoothstep(.0,.54,n.y));
      c=mix(c,vec3(.065,.24,.49),smoothstep(.38,1.,n.y));
      c+=vec3(.8,.45,.18)*exp(-s*5.)+vec3(1.,.91,.73)*(1.-smoothstep(.063,.066,s));
      gl_FragColor=vec4(c,1.);
    }`
  }));
}
function shade(){
  const c=document.createElement('canvas');c.width=c.height=64;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(32,32,2,32,32,32);
  g.addColorStop(0,'rgba(24,16,30,.82)');g.addColorStop(.63,'rgba(24,16,30,.39)');g.addColorStop(1,'rgba(24,16,30,0)');
  ctx.fillStyle=g;ctx.fillRect(0,0,64,64);
  return new T.CanvasTexture(c);
}
function shadowAt(obj,x,z,size,length){
  obj.position.set(x,ground(x,z)+.065,z);
  obj.scale.set(size,length,1);
  obj.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),new T.Vector3(
    ground(x-.5,z)-ground(x+.5,z),1,ground(x,z-.5)-ground(x,z+.5)).normalize());
  obj.updateMatrix();
}
function mist(){
  const m=new T.ShaderMaterial({transparent:true,side:T.DoubleSide,depthWrite:false,uniforms:{time:{value:0}},
    vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 v; uniform float time;
      void main(){
       float f=sin(v.x*1100.+time*2.)*sin(v.x*181.-time+v.y*7.);
       float a=clamp(1.05-v.y*1.35,0.,1.);
       gl_FragColor=vec4(1.,.31+.25*f,.075,(.68+.21*f)*a);
      }`});
  return new T.Mesh(new T.CylinderGeometry(1,1,55,120,1,true),m);
}
const lootColor=[0,0x55cdff,0xa6c8ff,0xf85962,0xe29cff,0xe6e1d6,0xffbd2b];
export class View{
  constructor(canvas,world,seed){
    this.canvas=canvas;
    this.world=world;
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
    this.scene=new T.Scene();
    this.scene.fog=new T.FogExp2(0xffd7b6,.0071);
    this.camera=new T.PerspectiveCamera(62,1,.08,550);
    this.sky=sky();
    this.sun=new T.DirectionalLight(0xffdda7,3.05);
    this.sun.position.set(145,173,-123);
    this.sun.castShadow=true;
    // Bake the island once. Moving fighters use lightweight contact shadows.
    const shadow=this.sun.shadow;
    shadow.mapSize.set(2048,2048);
    Object.assign(shadow.camera,{left:-168,right:168,top:168,bottom:-168,far:530});
    shadow.camera.updateProjectionMatrix();
    shadow.bias=-.00032;shadow.normalBias=.15;
    this.renderer.shadowMap.enabled=true;
    this.renderer.shadowMap.type=T.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate=false;
    this.renderer.shadowMap.needsUpdate=true;
    this.scene.add(this.sky,this.sun,new T.HemisphereLight(0xe4eeff,0xd3a48b,1.58));
    this.scene.add(...scenery(seed,world));
    const mill=world.objects.find(o=>o.type==='mill');
    const sails=new Batch();
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2;
      sails.box(0x653f2a,3*Math.cos(a),3*Math.sin(a),0,6.34,.24,.28,0,0,a);
      sails.box(0xfde5b1,3.8*Math.cos(a),3.8*Math.sin(a),0,4,.85,.14,0,0,a);
    }
    this.sails=sails.mesh();this.sails.position.set(mill.x,mill.y+9,mill.z+3.75);
    this.scene.add(this.sails);
    this.shade=new T.MeshBasicMaterial({transparent:true,map:shade(),depthWrite:false});
    const marker=new T.Object3D();
    const shadows=new T.InstancedMesh(new T.PlaneGeometry(),this.shade,world.objects.length);
    world.objects.forEach((o,i)=>{
      const s=o.r*2.7+1.3;
      shadowAt(marker,o.x-.38,o.z+.54,s,s+o.h*.3);
      shadows.setMatrixAt(i,marker.matrix);
    });
    this.scene.add(shadows);
    this.rim=mist();this.scene.add(this.rim);
    this.knights=new Map();this.drops=new Map();this.effects=[];
    this.items=lootColor.map((c,i)=>{
      const group=new T.Group(),m=treasure(i);
      if(i===4||i===6)m.scale.setScalar(.68);
      group.add(m);
      const beacon=new T.Mesh(new T.CylinderGeometry(.026,.078,3.6,6),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.57,depthWrite:false}));
      beacon.position.y=1.09;group.add(beacon);
      const ring=new T.Mesh(new T.TorusGeometry(.62,.041,5,20),new T.MeshBasicMaterial({color:c}));
      ring.rotation.x=Math.PI/2;ring.position.y=-.74;
      group.add(ring);
      return group;
    });
    this.resize();
  }
  resize(){
    const {width:w,height:h}=this.canvas.getBoundingClientRect();
    if(!w||!h)return;
    this.camera.aspect=w/h;
    this.renderer.setPixelRatio(Math.min(1.6,window.devicePixelRatio,Math.sqrt(1760000/(w*h))));
    this.renderer.setSize(w,h,false);
    this.camera.updateProjectionMatrix();
  }
  fighter(p,friendly){
    if(!this.knights.has(p.id)){
      const k=knight(p.id,friendly);
      k.shadow=new T.Mesh(new T.PlaneGeometry(),this.shade);
      k.x=p.x;k.z=p.z;k.a=p.a;k.stride=0;k.swing=0;k.flash=0;
      this.scene.add(k.root,k.shadow);this.knights.set(p.id,k);
    }
    return this.knights.get(p.id);
  }
  swing(p,weapon,target){
    const k=this.knights.get(p.id);
    if(k)k.swing=.37;
    if(weapon===1){
      const start=new T.Vector3(p.x,ground(p.x,p.z)+1.55,p.z);
      const end=target?new T.Vector3(target.x,ground(target.x,target.z)+1.33,target.z):
        start.clone().add(new T.Vector3(Math.sin(p.a)*44,-1,-Math.cos(p.a)*44));
      const arrow=new T.Mesh(new T.BoxGeometry(.046,.046,1.8),new T.MeshBasicMaterial({color:0xffe6a1}));
      arrow.position.copy(start);arrow.lookAt(end);this.scene.add(arrow);
      this.effects.push({obj:arrow,start,end,t:0,life:Math.max(.09,start.distanceTo(end)/94)});
    }
  }
  hit(p,blocked){
    const k=this.knights.get(p.id);
    if(k)k.flash=.16;
    const start=new T.Vector3(p.x,ground(p.x,p.z)+1.45,p.z);
    for(let i=0;i<8;i++){
      const obj=new T.Mesh(new T.OctahedronGeometry(.088),new T.MeshBasicMaterial({color:blocked?0x9dfafa:0xffab29}));
      const end=start.clone().add(new T.Vector3(Math.random()-.5,Math.random()-.24,Math.random()-.5).multiplyScalar(2.4));
      this.scene.add(obj);
      this.effects.push({obj,start,end,t:0,life:.27});
    }
  }
  render(game,focus,yaw,pitch,dt,zoom,labels){
    const time=game.clock, blend=1-Math.exp(-dt*13), falling=Math.max(0,1-time/FALL);
    const altitude=falling*37;
    this.sails.rotation.z=time*.54;
    const ring=game.ring;
    this.rim.scale.set(Math.max(.1,ring.r),1,Math.max(.1,ring.r));
    this.rim.position.set(ring.x,14,ring.z);this.rim.material.uniforms.time.value=time;
    for(const [id,m] of this.drops){
      if(!game.loot[id] || dist(focus,game.loot[id])>55){this.scene.remove(m);this.drops.delete(id)}
    }
    for(const l of game.loot){
      if(!l || dist(focus,l)>54)continue;
      if(!this.drops.has(l.id)){
        const m=this.items[l.kind].clone();
        m.position.set(l.x,ground(l.x,l.z)+.91,l.z);
        this.scene.add(m);this.drops.set(l.id,m);
      }
      const m=this.drops.get(l.id);
      m.rotation.y=time*1.37+l.id;
      m.children[0].position.y=Math.sin(time*2.83+l.id)*.107;
    }
    for(const p of game.players){
      const local=p===focus;
      if(!p.hp || (!local && dist(focus,p)>98)){
        const k=this.knights.get(p.id);
        if(k)k.root.visible=k.shadow.visible=false;
        continue;
      }
      const friend=game.mode==='team'&&!p.bot;
      const k=this.fighter(p,friend);
      k.root.visible=k.shadow.visible=true;
      const dx=p.x-k.x,dz=p.z-k.z;
      const speed=Math.min(1,Math.hypot(dx,dz)*3);
      k.x+=dx*blend;k.z+=dz*blend;
      k.a=local?yaw:k.a+wrap(p.a-k.a)*blend;
      k.flash=Math.max(0,k.flash-dt);k.swing=Math.max(0,k.swing-dt);
      k.stride+=dt*(p.dash?21:11);
      const step=Math.sin(k.stride)*speed;
      const swing=Math.sin(k.swing/.37*Math.PI);
      const y=ground(k.x,k.z)+altitude;
      k.root.position.set(k.x,y+.069*Math.abs(step),k.z);
      k.root.rotation.set(0,-k.a,k.flash*.84,'YXZ');
      k.root.scale.y=p.dash?.67:1;
      shadowAt(k.shadow,k.x-.09,k.z+.16,2,2.3);
      k.legs[0].rotation.x=falling?-.64:step*.74;
      k.legs[1].rotation.x=falling?-.39:-step*.74;
      k.glider.visible=!!falling;
      k.glider.rotation.z=.038*Math.sin(time*2);
      k.cloak.rotation.x=-.26-speed*.42+.11*Math.sin(time*6);
      k.plate.visible=p.armor>0;
      k.guard.visible=p.weapon!==1;
      k.arms[0].rotation.x=falling?2.54:p.guard||p.weapon===1?1.31:.44-.32*step;
      k.guard.rotation.x=-k.arms[0].rotation.x;
      k.guard.rotation.y=p.guard?.09:.93;
      k.arms[0].rotation.z=p.guard?.46:0;
      k.arms[1].rotation.set(falling?2.54:p.weapon===1?1.61:.66+step*.25+swing*1.21,
        p.weapon===1?.26:swing*1.26-.36,falling?.48:p.weapon===1?0:-.15);
      for(const [id,m] of Object.entries(k.weapons)){
        m.visible=!falling && Number(id)===p.weapon;
        if(m.visible)m.rotation.x=p.weapon===1?-1.57:-1.07-1.42*swing;
      }
    }
    for(let i=this.effects.length-1;i>=0;i--){
      const e=this.effects[i];
      e.t+=dt;
      e.obj.position.lerpVectors(e.start,e.end,Math.min(1,e.t/e.life));
      if(e.t>=e.life){
        e.obj.geometry.dispose();e.obj.material.dispose();
        this.scene.remove(e.obj);this.effects.splice(i,1);
      }
    }
    const hero=this.knights.get(focus.id);
    if(!hero)return;
    const {x,z}=hero, y=ground(x,z)+altitude+1.62, back=falling?8:zoom?2.65:5.25;
    const sin=Math.sin(yaw),cos=Math.cos(yaw);
    let boom=back;
    for(let d=.55;d<=back;d+=.3){
      const X=x-d*sin,Z=z+d*cos;
      if(this.world.near(X,Z).some(o=>o.y+o.h>y+d*.29 && Math.hypot(o.x-X,o.z-Z)<o.r+.32)){
        boom=Math.max(.31,d-.34);break;
      }
    }
    const camera=this.camera, angle=falling?.52:pitch;
    const shoulder=falling?0:Math.min(1,boom/2)*(zoom?.81:.59);
    const cx=x-sin*boom+cos*shoulder,cz=z+cos*boom+sin*shoulder;
    camera.position.set(cx,Math.max(ground(cx,cz)+.35,y+boom*(angle+.16)),cz);
    camera.lookAt(x+sin*9,y+.37-angle*6,z-cos*9);
    hero.root.visible=boom>(zoom?2.12:3.26);
    camera.fov=mix(camera.fov,zoom?39:falling?73:62,blend);
    camera.updateProjectionMatrix();
    this.sky.position.copy(camera.position);
    this.renderer.render(this.scene,camera);
    labels.clearRect(0,0,labels.canvas.width,labels.canvas.height);
    const W=labels.canvas.width,H=labels.canvas.height;
    labels.textAlign='center';labels.font='bold 12px Manrope,Arial';
    for(const p of game.players){
      if(!p.hp || p===focus)continue;
      const friendly=game.mode==='team'&&!p.bot;
      const k=this.knights.get(p.id);
      if(!k?.root.visible || (!friendly && (dist(focus,p)>30 || !clearShot(this.world,focus,p))))continue;
      const a=k.root.position.clone().addScaledVector(up,2.75).project(camera);
      if(a.z>1||a.z< -1 || Math.abs(a.x)>1)continue;
      const X=(a.x+1)*W/2,Y=(1-a.y)*H/2;
      labels.fillStyle='#141318cb';labels.fillRect(X-28,Y,56,5);
      labels.fillStyle=friendly?'#7bfff1':'#ff6553';labels.fillRect(X-27,Y+1,.54*p.hp,3);
      labels.strokeStyle='#16141b';labels.lineWidth=3;
      labels.strokeText(p.name,X,Y-5);labels.fillStyle=friendly?'#7bfff1':'#fff4d8';
      labels.fillText(p.name,X,Y-5);
    }
  }
  dispose(){
    const res=new Set();
    for(const root of [this.scene,...this.items]){
      root.traverse(o=>{if(o.geometry){res.add(o.geometry);res.add(o.material);if(o.material.map)res.add(o.material.map)}});
    }
    for(const r of res)r.dispose();
    this.sun.shadow.dispose();
    this.renderer.dispose();
  }
}
