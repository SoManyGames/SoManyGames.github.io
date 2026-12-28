import * as T from '../face-racing/vendor/three.module.min.js';

const palette={fire:0xff4b0d,bolt:0xb07fff,ward:0x36deff};
const gold=0xffac37;
const settings={
  transparent:true,depthTest:false,depthWrite:false,blending:T.AdditiveBlending,
  side:T.DoubleSide,forceSinglePass:true
};
const common=`
  uniform vec2 screen, origin;
  uniform float t, size, age, strength, ratio;
  uniform vec3 hue;
  vec4 projectInk(vec2 p){
    return vec4(2.*p.x/screen.x-1.,1.-2.*p.y/screen.y,0.,1.);
  }`;

// Write the ribbon directly into the scene before bloom. The signed distance
// across it lets the hot filament and both loose wisps share one draw call.
function ribbon(root,uniforms){
  const g=new T.BufferGeometry(),cap=640;
  const pos=new T.BufferAttribute(new Float32Array(cap*6),3);
  const side=new T.BufferAttribute(new Float32Array(cap*6),3);
  const indices=[];
  for(let i=0;i<2*(cap-1);i+=2)indices.push(i,i+1,i+2,i+1,i+2,i+3);
  g.setIndex(indices);g.setAttribute('position',pos);g.setAttribute('axis',side);
  const shader=new T.ShaderMaterial({...settings,uniforms,
    vertexShader:common+`
      attribute vec3 axis;
      varying vec2 uvInk;
      void main(){
        float expand=1.+.33*sin(min(age*10.,3.14159));
        float width=axis.z*34.;
        uvInk=vec2(position.z/size,width);
        vec2 p=mix(position.xy,origin,smoothstep(.04,.51,age)*.86);
        gl_Position=projectInk(p+axis.xy*width*size*expand);
      }`,
    fragmentShader:common+`
      varying vec2 uvInk;
      void main(){
        float x=uvInk.x, y=uvInk.y;
        float flicker=sin(x*.078-t*6.)*.47+sin(x*.18+t*5.)*.26;
        float heat=.9+.14*sin(x*.048+t*6.)+.1*flicker;
        float d=abs(y-flicker);
        float thread=1.-smoothstep(.72,2.1,d);
        float flame=exp(-d*.34)*heat;
        float braid=sin(x*.033+t*4.)*(4.8+2.7*sin(x*.067-t*2.7));
        float tails=exp(-abs(y-braid)*1.12)+.52*exp(-abs(y+braid*1.35)*1.6);
        float mist=exp(-abs(y)*.103)*(1.-smoothstep(20.,34.,abs(y)));
        vec3 col=hue*(flame*1.36+.44*tails+.27*mist)+vec3(1.,.94,.76)*thread;
        gl_FragColor=vec4(col*strength,1.);
        #include <colorspace_fragment>
      }`
  });
  const mesh=new T.Mesh(g,shader);
  mesh.frustumCulled=false;mesh.renderOrder=31;
  root.add(mesh);
  return points=>{
    mesh.visible=points.length>1;
    if(!mesh.visible)return;
    let length=0;
    for(let i=0;i<points.length;i++){
      const p=points[i],a=points[i-1]??p,b=points[i+1]??p;
      const len=Math.hypot(p.x-a.x,p.y-a.y),next=Math.hypot(b.x-p.x,b.y-p.y);
      length+=len;
      // Bisect the tangent even when neighbouring webcam frames are far apart.
      const dx=(p.x-a.x)/(len||1)+(b.x-p.x)/(next||1);
      const dy=(p.y-a.y)/(len||1)+(b.y-p.y)/(next||1);
      const k=1/(Math.hypot(dx,dy)||1);
      for(let j=0;j<2;j++){
        pos.setXYZ(2*i+j,p.x,p.y,length);
        side.setXYZ(2*i+j,-dy*k,dx*k,2*j-1);
      }
    }
    g.setDrawRange(0,6*(points.length-1));
    pos.needsUpdate=side.needsUpdate=true;
  };
}

function motes(root,uniforms){
  const capacity=1450;
  const geo=new T.BufferGeometry();
  const vertices=new T.BufferAttribute(new Float32Array(capacity*3),3);
  const params=new T.BufferAttribute(new Float32Array(capacity*3),3);
  geo.setAttribute('position',vertices);geo.setAttribute('kind',params);
  const material=new T.ShaderMaterial({...settings,uniforms,
    vertexShader:common+`
      attribute vec3 kind;
      varying vec3 v;
      void main(){
        gl_Position=projectInk(position.xy);
        gl_PointSize=position.z*ratio*size;
        v=kind;
      }`,
    fragmentShader:common+`
      varying vec3 v;
      void main(){
        vec2 p=gl_PointCoord*2.-1.;
        float d=length(p);
        if(d>1.)discard;
        float star=pow(max(0.,1.-abs(p.x*p.y)*13.),12.)*(1.-d)*(1.-d);
        float value=pow(1.-d,3.);
        if(v.y>.5)value+=star*.78;
        if(v.y>1.5)value=exp(-5.4*d)+star*.84;
        vec3 col=mix(hue,vec3(1.,.96,.84),v.z);
        col+=vec3(.85,.76,.62)*smoothstep(.62,1.,value);
        gl_FragColor=vec4(col,value*v.x);
        #include <colorspace_fragment>
      }`});
  const stars=new T.Points(geo,material);
  stars.frustumCulled=false;stars.renderOrder=32;
  root.add(stars);
  let live=0;
  const list=[];
  function seed(p,burst){
    if(live>=capacity-4)return;
    const a=list[live++]??={};
    const angle=Math.random()*2*Math.PI;
    const speed=(burst?265:97)*(.18+Math.random()**2);
    a.x=p.x;a.y=p.y;
    a.vx=Math.cos(angle)*speed;a.vy=Math.sin(angle)*speed-34;
    a.life=a.max=.24+Math.random()*.65;a.light=Math.random()**2;
    a.star=Math.random()<.094?1:0;
    a.diameter=a.star?13+Math.random()*17:3+Math.random()*8;
  }
  function tick(dt,tip,active){
    let n=0;
    const mark=(x,y,d,opacity,kind,luminance)=>{
      vertices.setXYZ(n,x,y,d);params.setXYZ(n++,opacity,kind,luminance);
    };
    for(let i=0;i<live;i++){
      const a=list[i];
      if((a.life-=dt)<=0){list[i]=list[--live];list[live]=a;i--;continue}
      const u=a.life/a.max;
      a.vy+=102*dt;
      a.x+=a.vx*dt*uniforms.size.value;a.y+=a.vy*dt*uniforms.size.value;
      mark(a.x,a.y,a.diameter*(.45+.55*u),u*(.65+.35*Math.sin(a.life*27)),a.star,a.light);
    }
    if(tip){
      mark(tip.x,tip.y,active?129:44,active?1.32:.78,2,0);
      mark(tip.x,tip.y,active?38:14,1.22,1,.95);
    }
    stars.visible=!!n;
    geo.setDrawRange(0,n);
    vertices.needsUpdate=params.needsUpdate=true;
  }
  return {seed,tick,reset(){live=0}};
}

export function makeInk(parent){
  const uniforms={t:{value:0},size:{value:1},age:{value:0},ratio:{value:1},strength:{value:1},
    origin:{value:new T.Vector2()},screen:{value:new T.Vector2()},hue:{value:new T.Color(gold)}};
  const root=new T.Group();
  parent.add(root);
  const line=ribbon(root,uniforms),particles=motes(root,uniforms);
  let previous,seen=0;
  function reset(){
    previous=null;seen=0;
    root.visible=false;particles.reset();
  }
  function render(dt,pen,ratio){
    if(!pen)return reset();
    root.visible=true;
    const c=pen.current??pen.after;
    const pts=c?.points??[];
    uniforms.screen.value.set(pen.w,pen.h);
    uniforms.size.value=T.MathUtils.clamp(pen.unit/720,.68,1.8);
    uniforms.ratio.value=ratio;
    uniforms.t.value+=dt;
    uniforms.hue.value.setHex(palette[c?.rune]??gold);
    const age=c?.age??0;
    uniforms.age.value=c?.rune?age:0;
    if(c?.center)uniforms.origin.value.set(c.center.x,c.center.y);
    uniforms.strength.value=c?.rune?1.8*(1-T.MathUtils.smoothstep(age,.045,.45)):1-T.MathUtils.smoothstep(age,0,.62);
    if(c!==previous){
      seen=0;previous=c;
      if(c?.rune)for(let i=0;i<435;i++)particles.seed(pts[Math.floor(Math.random()*pts.length)],true);
    }
    if(pen.current){
      if(seen>pts.length)seen=pts.length-1;
      for(let j=seen;j<pts.length;j++){
        const a=pts[j-1]??pts[j],b=pts[j];
        const n=Math.min(35,Math.ceil(Math.hypot(a.x-b.x,a.y-b.y)*.45));
        for(let i=0;i<n;i++)particles.seed({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n},false);
      }
      seen=pts.length;
      for(let i=0;i<dt*160;i++)particles.seed(pen.tip,false);
    }
    line(pts);
    particles.tick(dt,pen.tip,!!pen.current);
  }
  return {render,reset};
}
