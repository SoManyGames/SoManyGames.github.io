import * as T from '../face-racing/vendor/three.module.min.js';

const travel=.19, duration=travel+.28;
const {sin,cos,random,PI}=Math;
const jitter=()=>2*random()-1;

// Subdivide in world space. Coarse kinks carry the shape, increasingly
// small ones break up the edges without moving either attachment point.
function split(points,passes,spread){
  for(let i=0;i<passes;i++){
    const next=[points[0]];
    for(let j=1;j<points.length;j++){
      const a=points[j-1],b=points[j];
      const mid=a.clone().lerp(b,.5);
      mid.x+=spread*jitter();
      mid.y+=spread*jitter();
      mid.z+=spread*.45*jitter();
      next.push(mid,b);
    }
    points=next;
    spread*=.53;
  }
  return points;
}

// On portrait screens narrow only the sideways excursion. The hand and
// impact point must remain at their exact world positions.
const arcTransform=`
  uniform vec3 origin, target;
  vec3 fitArc(vec3 p){
    float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
    float depth = origin.z - target.z;
    if(abs(depth)>.01){
      float u = clamp((origin.z-p.z)/depth,0.,1.);
      float straight = mix(origin.x,target.x,u);
      p.x = mix(straight,p.x,clamp(aspect*1.21,.51,1.));
    }
    return p;
  }
`;

const boltVertex=arcTransform+`
  attribute vec3 startPoint, endPoint;
  attribute vec4 info;
  uniform float age;
  varying vec2 uv0;
  varying float span, light;

  vec3 arcPoint(vec3 p){
    float phase=dot(p,vec3(13.71,7.13,15.87));
    float amplitude=.008*smoothstep(0.,.11,min(distance(p,origin),distance(p,target)));
    return fitArc(p) + vec3(sin(phase+age*102.),cos(phase*1.7-age*97.),0.)*amplitude;
  }

  void main(){
    float f=clamp((age-info.x)/info.y,0.,1.);
    vec3 a=(viewMatrix*vec4(arcPoint(startPoint),1.)).xyz;
    vec3 b=(viewMatrix*vec4(arcPoint(endPoint),1.)).xyz;
    b=mix(a,b,f);

    // Expand in the view plane. This keeps the luminous core round even
    // when a segment points almost straight down the viewing axis.
    float radius=info.z*(.0034+.0027*min(-a.z,5.));
    vec2 delta=b.xy-b.z*a.xy/a.z;
    vec2 axis=delta/max(.00001,length(delta));
    vec2 normal=vec2(-axis.y,axis.x);
    span=length(delta)/radius;
    float u=position.x;
    vec3 p=mix(a,b,u);
    vec2 corner=vec2((2.*u-1.)*6.,position.y*7.);
    p.xy+=radius*(axis*corner.x+normal*corner.y);
    uv0=vec2(u*span+corner.x,corner.y);
    float pulse=1.-smoothstep(.0,.037,abs(age-info.x));
    light=info.w*(.76+.25*pulse+.12*sin(110.*age+78.*info.x))*step(.0001,f);
    gl_Position=projectionMatrix*vec4(p,1.);
    if(f<=0.)gl_Position=vec4(2.,2.,2.,1.);
  }`;

const boltFragment=`
  varying vec2 uv0;
  varying float span, light;
  uniform float fade;
  void main(){
    vec2 p=vec2(uv0.x-clamp(uv0.x,0.,span),uv0.y);
    float r=length(p);
    float core=1.-smoothstep(.44,1.14,r);
    float rim=exp(-r*r*.37);
    float halo=exp(-r*r*.084);
    vec3 rgb=vec3(.36,.055,1.)*halo*.19+vec3(.52,.19,1.)*rim*.69+vec3(.94,.92,1.)*core;
    gl_FragColor=vec4(rgb,fade*light);
    #include <colorspace_fragment>
  }`;

const flareVertex=arcTransform+`
  uniform vec3 head;
  uniform float size;
  varying vec2 v;
  void main(){
    v=position.xy;
    vec4 p=viewMatrix*vec4(fitArc(head),1.);
    p.xy+=size*v;
    p.z+=.027;
    gl_Position=projectionMatrix*p;
  }`;

const flareFragment=`
  uniform float power;
  varying vec2 v;
  void main(){
    float r=length(v);
    float rays=exp(-abs(v.y)*126.-abs(v.x)*3.1)
              +.6*exp(-abs(v.x+v.y*.38)*169.-abs(v.y)*4.9);
    float core=exp(-r*r*426.);
    vec3 c=vec3(.4,.1,1.)*exp(-r*5.2)+vec3(.64,.42,1.)*rays+vec3(1.,.98,1.)*core*2.;
    gl_FragColor=vec4(c,power*(1.-smoothstep(.72,1.,r)));
    #include <colorspace_fragment>
  }`;

export function makeLightning(parent){
  const root=new T.Group();
  parent.add(root);
  root.visible=false;
  const uniforms={
    age:{value:0},fade:{value:1},head:{value:new T.Vector3()},
    origin:{value:new T.Vector3()},target:{value:new T.Vector3()},
    power:{value:1},size:{value:1}
  };
  function add(geo,vertexShader,fragmentShader){
    const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide});
    material.forceSinglePass=true;
    const mesh=new T.Mesh(geo,material);
    mesh.frustumCulled=false;
    mesh.renderOrder=4;
    root.add(mesh);
  }
  const geo=new T.InstancedBufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute([0,-1,0,1,-1,0,1,1,0,0,1,0],3));
  geo.setIndex([0,1,2,0,2,3]);
  // One reusable buffer for the channel, its forks and the discharge.
  function buffer(name,dimension){
    const attribute=new T.InstancedBufferAttribute(new Float32Array(512*dimension),dimension);
    attribute.setUsage(T.DynamicDrawUsage);
    geo.setAttribute(name,attribute);
    return attribute;
  }
  const starts=buffer('startPoint',3),ends=buffer('endPoint',3),info=buffer('info',4);
  add(geo,boltVertex,boltFragment);
  add(new T.PlaneGeometry(2,2),flareVertex,flareFragment);
  let arc,age=0;
  function channel(path,start,length,width,energy,taper){
    const dt=length/(path.length-1);
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],k=geo.instanceCount++;
      starts.setXYZ(k,a.x,a.y,a.z);
      ends.setXYZ(k,b.x,b.y,b.z);
      const fall=1-taper*i/(path.length-1);
      info.setXYZW(k,start+(i-1)*dt,dt,width*fall,energy*fall);
    }
  }
  function fork(p,angle,len,start,impact){
    const direction=new T.Vector3(cos(angle),sin(angle),jitter()*.43-.24);
    const end=p.clone().addScaledVector(direction,len);
    const path=split([p,end],4,len*.21);
    channel(path,start,.047,.57,impact ? .94 : .71,.79);
    const at=path[8],tip=at.clone().addScaledVector(direction,len*.27);
    tip.x+=sin(angle)*len*.27;
    tip.y-=cos(angle)*len*.27;
    channel(split([at,tip],3,len*.08),start+.022,.032,.31,.52,.76);
  }
  function reset(){
    root.visible=false;
    age=0;
    geo.instanceCount=0;
  }
  function strike(from,to){
    reset();
    uniforms.origin.value.copy(from);
    uniforms.target.value.copy(to);
    // Offset the arc from the sight line when the hand and enemy overlap.
    const side=from.x>.12 ? 1 : from.x<-.12 ? -1 : (random()<.5?1:-1);
    const width=.58+random()*.23;
    const lift=.48+random()*.29;
    const path=[[0,0,0],[.14,.36,.08],[.3,.95,.27],[.42,.74,.53],
      [.56,1.16,1.13],[.75,.53,.74],[.84,.59,.42],[1,0,0]];
    const points=path.map(([f,x,y])=>{
      const p=from.clone().lerp(to,f);
      p.x+=x*width*side;
      p.y+=y*lift;
      return p;
    });
    arc=split(points,3,.079);
    channel(arc,0,travel,1,1,0);
    for(let i=0;i<10;i++){
      const k=3+5*i+Math.floor(random()*4);
      const angle=(i%2?PI*.42:-PI*.49)+jitter()*.92;
      fork(arc[k],side<0?PI-angle:angle,.28+random()*.63,travel*k/(arc.length-1),false);
    }
    for(let i=0;i<7;i++){
      fork(to,(i+jitter()*.35)*2*PI/7,.36+random()*.77,travel,true);
    }
    starts.needsUpdate=ends.needsUpdate=info.needsUpdate=true;
    root.visible=true;
    tick(0);
  }
  function tick(dt){
    if(!root.visible)return;
    age+=dt;
    if(age>=duration){reset();return}
    const f=Math.min(1,age/travel)*(arc.length-1);
    const i=Math.min(arc.length-2,Math.floor(f));
    uniforms.head.value.lerpVectors(arc[i],arc[i+1],f-i);
    const flash=Math.exp(-Math.abs(age-travel)*34);
    const fade=1-T.MathUtils.smoothstep(age,travel+.025,duration);
    uniforms.age.value=age;
    uniforms.fade.value=fade*(1+.38*flash);
    uniforms.power.value=age<travel ? .88 : 1.9*Math.exp(-(age-travel)*17)*fade;
    uniforms.size.value=.21+.29*age/travel+.91*flash;
  }
  return {strike,tick,reset};
}
