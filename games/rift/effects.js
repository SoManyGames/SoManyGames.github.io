import * as T from '../face-racing/vendor/three.module.min.js';

const {sin,cos,random,PI}=Math;
const tau=PI*2;
const vertex=`
  varying vec3 vLocal;
  varying vec2 vUv;
  void main(){
    vUv=uv;
    vLocal=position;
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`;
const noise=`
  float hash(vec3 p){
    p=fract(p*vec3(.1031,.1030,.0973));
    p+=dot(p,p.yxz+33.33);
    return fract((p.x+p.y)*p.z);
  }
  float noise(vec3 p){
    vec3 i=floor(p),f=fract(p);
    f=f*f*(3.-2.*f);
    return mix(mix(mix(hash(i),hash(i+vec3(1.,0.,0.)),f.x),
                   mix(hash(i+vec3(0.,1.,0.)),hash(i+vec3(1.,1.,0.)),f.x),f.y),
               mix(mix(hash(i+vec3(0.,0.,1.)),hash(i+vec3(1.,0.,1.)),f.x),
                   mix(hash(i+vec3(0.,1.,1.)),hash(i+vec3(1.,1.,1.)),f.x),f.y),f.z);
  }
  float fbm(vec3 p){
    return .52*noise(p)+.28*noise(p*2.15)+.15*noise(p*4.44)+.05*noise(p*9.);
  }`;

export function radial(stops){
  const ca=document.createElement('canvas');
  ca.width=ca.height=128;
  const c=ca.getContext('2d'),g=c.createRadialGradient(64,64,0,64,64,64);
  for(const [x,a] of stops)g.addColorStop(x,'rgba(255,255,255,'+a+')');
  c.fillStyle=g;c.fillRect(0,0,128,128);
  return new T.CanvasTexture(ca);
}
const aura=radial([[0,1],[.21,.66],[.46,.18],[.8,.032],[1,0]]);
export function lightSprite(parent,color,size,opacity){
  const s=new T.Sprite(new T.SpriteMaterial({map:aura,color,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}));
  s.scale.setScalar(size);
  parent.add(s);
  return s;
}

// A moving, hot surface on a real sphere. Keep world radius fixed throughout flight.
export function makeOrb(scene){
  const root=new T.Group();
  scene.add(root);
  const surface=new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{uTime:{value:0},tint:{value:new T.Color()}},vertexShader:vertex,
    fragmentShader:`
    varying vec3 vLocal;
    uniform vec3 tint;
    uniform float uTime;
    ${noise}
    void main(){
      vec3 p=vLocal*2.7;
      float f=fbm(p+vec3(0.,uTime*.68,-uTime*.44));
      float vein=fbm(p*1.6+f*3.4+vec3(0.,uTime*.94,uTime*.35));
      float heat=smoothstep(.22,.74,vein+.24*(f-.4));
      vec3 rgb=mix(tint*.055,tint*1.22,heat);
      rgb+=vec3(1.,.78,.44)*pow(heat,4.)*1.33;
      float fissure=.019/(.019+abs(vein-.58));
      rgb+=vec3(1.,.88,.54)*pow(fissure,2.1)*.84;
      rgb+=tint*.45*pow(1.-abs(vLocal.z),1.7);
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`
  });
  const ball=new T.Mesh(new T.SphereGeometry(1,44,28),surface);
  root.add(ball);
  const bloom=lightSprite(root,0xff6622,6.6,.68);
  const spark=lightSprite(root,0xffffff,3,.19);
  spark.position.z=.83;
  const band=new T.MeshBasicMaterial({transparent:true,opacity:.75,blending:T.AdditiveBlending,depthWrite:false});
  const tongues=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,uniforms:surface.uniforms,
    vertexShader:vertex,fragmentShader:`
    varying vec3 vLocal;
    uniform vec3 tint;
    uniform float uTime;
    ${noise}
    void main(){
      vec3 p=vLocal*2.7;
      float v=fbm(p+vec3(0.,uTime*1.3,-uTime*1.45));
      float a=fbm(p*2.3+v*4.8+vec3(.3,uTime,0.));
      float f=smoothstep(.43,.74,a)*(.36+v);
      gl_FragColor=vec4(tint+vec3(1.,.88,.63)*f*f,f*(1.-smoothstep(.85,1.42,abs(vLocal.z))));
      #include <colorspace_fragment>
    }`
  });
  const shell=new T.Mesh(new T.SphereGeometry(1.34,32,20),tongues);
  root.add(shell);
  const rings=[];
  for(let i=0;i<5;i++){
    const ring=new T.Mesh(new T.TorusGeometry(1.05+i*.045,.009,5,50,2.1+i*.36),band);
    rings.push(ring);root.add(ring);
  }
  root.visible=false;
  return {root,show(p,r,color,t,lance=false){
    root.visible=true;
    root.position.copy(p);
    root.scale.setScalar(r);
    // Elongate the plasma wake, leaving the leading surface at the collision radius.
    shell.position.z=lance?-.66:0;
    shell.scale.z=lance?1.48:1;
    surface.uniforms.uTime.value=t;
    surface.uniforms.tint.value.setHex(color);
    bloom.material.color.setHex(color);
    band.color.setHex(color);
    rings.forEach((v,i)=>v.rotation.set(t*1.7+i*2,i*1.3+t*.4,t*4+i));
  }};
}

export function makeBarrier(scene,enemy=false){
  const g=new T.PlaneGeometry(2,2,52,52);
  const pos=g.attributes.position;
  for(let i=0;i<pos.count;i++)pos.setZ(i,.42*(pos.getX(i)**2+pos.getY(i)**2));
  const mat=new T.ShaderMaterial({
    depthWrite:false,transparent:true,side:T.DoubleSide,blending:T.AdditiveBlending,
    uniforms:{uTime:{value:0},flash:{value:0},tint:{value:new T.Color(enemy?0xff9637:0x26cafa)},strength:{value:0}},
    vertexShader:vertex,
    fragmentShader:`
      uniform float uTime,flash,strength;
      uniform vec3 tint;
      varying vec3 vLocal;
      ${noise}
      float rim(float d, float k){return k/(k+abs(d));}
      void main(){
        vec2 p=vLocal.xy;
        float d=length(p);
        if(d>1.) discard;
        float a=atan(p.y,p.x);
        float n=noise(vec3(p*8.,uTime));
        float n2=noise(vec3(p*27.,-uTime*2.));
        float ripple=rim(d-(1.-flash)*1.36+.035*n,.024)*flash;
        float wave=sin(a*16.+uTime*2.)*.012;
        float lattice=abs(sin(a*6.+uTime*.6));
        float lines=rim(d-.884-wave,.002)+.6*rim(d-.923,.0015)
          +.78*rim(d-.756-.075*lattice,.002)+rim(d-.81+.06*lattice,.001);
        float edge=smoothstep(.51,1.,d)*(n*n+.32*n2);
        float spark=pow(max(0.,cos(a*48.+uTime*3.)),14.)*smoothstep(.87,.9,d);
        float f=.026+n*.085+lines+edge+spark*.8+2.6*ripple;
        gl_FragColor=vec4(tint+vec3(.19,.27,.25)*f,strength*min(1.2,f)*(1.-smoothstep(.94,1.,d)));
        #include <colorspace_fragment>
      }`
  });
  const wall=new T.Mesh(g,mat);
  scene.add(wall);
  return {wall,animate(t,strength,flash=0){
    wall.visible=strength>.01;
    mat.uniforms.uTime.value=t;mat.uniforms.flash.value=flash;
    mat.uniforms.strength.value=strength;
  }};
}

// Streaks and hot cinders share a single draw call per buffer, in world space.
export function makeSparks(scene){
  const capacity=4800,coords=new Float32Array(capacity*6),rgb=new Float32Array(capacity*6);
  const points=new Float32Array(capacity*3),inks=new Float32Array(capacity*3);
  function geometry(p,c){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage));
    g.setAttribute('color',new T.BufferAttribute(c,3).setUsage(T.DynamicDrawUsage));
    return g;
  }
  const opts={transparent:true,blending:T.AdditiveBlending,vertexColors:true,depthWrite:false,fog:false};
  const lines=new T.LineSegments(geometry(coords,rgb),new T.LineBasicMaterial(opts));
  const dots=new T.Points(geometry(points,inks),new T.PointsMaterial({...opts,size:.014,map:aura}));
  lines.frustumCulled=dots.frustumCulled=false;
  scene.add(lines,dots);
  const particles=[],color=new T.Color(),white=new T.Color(0xffefbb);
  let live=0;
  function add(p,tint,dx,dy,dz,life,fall,width){
    if(live===capacity)return;
    const a=particles[live]??={};
    live++;
    color.setHex(tint).lerp(white,random()**3*.94);
    Object.assign(a,{x:p.x,y:p.y,z:p.z,r:color.r,g:color.g,b:color.b,dx,dy,dz,life,left:life,fall,width});
  }
  function burst(p,tint,n,kind='hit'){
    const block=kind==='block',cast=kind==='ward';
    for(let i=0;i<n;i++){
      const a=i*2.4+random()*.18;
      const v=(.15+random()**2)*(block?2.45:cast?.85:4.7);
      const dx=cos(a)*v,dy=sin(a)*v;
      if(cast){
        const edge={x:p.x+.188*cos(a),y:p.y+.188*sin(a),z:p.z+.03};
        add(edge,tint,dx*.68,dy*.68,random()*-1.6,.25+random()*.44,.65,.031);
      }else{
        // All deflected fragments start outside the shield and travel back into the world.
        add(p,tint,dx,dy,block?-(.27+random()*5.4):(random()-.5)*5,.18+random()*.87,block?1.9:4.7,.006+random()**3*.052);
      }
    }
  }
  function trail(p,tint,speed,n,spread){
    for(let i=0;i<n;i++){
      const angle=random()*tau, v=random()*spread;
      add(p,tint,cos(angle)*v,sin(angle)*v,speed*(.28+random()),random()*.27+.06,.36,.025);
    }
  }
  function tick(dt){
    for(let i=0;i<live;i++){
      let a=particles[i];
      a.left-=dt;
      if(a.left<=0||a.z>5.99){
        particles[i]=particles[--live];particles[live]=a;i--;continue;
      }
      a.x+=a.dx*dt;a.y+=a.dy*dt;a.z+=a.dz*dt;
      a.dy-=a.fall*dt;
      if(a.y<.012){a.y=.012;a.dy=Math.abs(a.dy)*.4;a.dx*=.74;a.dz*=.74}
      const tail=Math.min(a.life-a.left,a.width);
      const k=(a.left/a.life)**1.2;
      const j=i*6,u=i*3;
      coords[j]=points[u]=a.x;coords[j+1]=points[u+1]=a.y;coords[j+2]=points[u+2]=a.z;
      coords[j+3]=a.x-a.dx*tail;coords[j+4]=a.y-a.dy*tail;coords[j+5]=a.z-a.dz*tail;
      rgb[j]=inks[u]=k*a.r;rgb[j+1]=inks[u+1]=k*a.g;rgb[j+2]=inks[u+2]=k*a.b;
      rgb[j+3]=rgb[j+4]=rgb[j+5]=0;
    }
    for(const obj of [lines,dots]){
      const g=obj.geometry;g.setDrawRange(0,live*(obj===lines?2:1));
      for(const attr of Object.values(g.attributes))attr.needsUpdate=true;
    }
  }
  return {tick,trail,burst,reset(){live=0}};
}
