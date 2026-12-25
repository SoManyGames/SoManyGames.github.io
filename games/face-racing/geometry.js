import * as T from './vendor/three.module.min.js';

// Batch fixed details into one mesh per vehicle or city block. Positions in metres.
// Vertex colours are sRGB, gloss < 0 is emissive, gloss > 0 is reflective.
export function batch(){
 const xyz=[],rgb=[],shine=[],normals=[];
 function vertex(pos,n,c,g){
  xyz.push(...pos);normals.push(...n);shine.push(g);
  rgb.push((c>>16)/255,((c>>8)&255)/255,(c&255)/255);
 }
 function quad(a,b,c,d,colour,g=0,ns){
  const u=new T.Vector3().subVectors(new T.Vector3(...b),new T.Vector3(...a));
  const v=new T.Vector3().subVectors(new T.Vector3(...d),new T.Vector3(...a));
  const normal=u.cross(v).normalize().toArray();
  const p=[a,b,c,d];
  for(const i of [0,1,2,0,2,3])vertex(p[i],ns?ns[i]:normal,colour,g);
 }
 function box(x,y,z,w,h,d,c,g=0){
  const p=(a,b,k)=>[x+a*w/2,y+b*h/2,z+k*d/2];
  for(const s of [-1,1]){
   quad(p(s,-1,-1),p(s,-1,1),p(s,1,1),p(s,1,-1),c,g);
   quad(p(-1,s,-1),p(1,s,-1),p(1,s,1),p(-1,s,1),c,g);
   quad(p(-1,-1,s),p(1,-1,s),p(1,1,s),p(-1,1,s),c,g);
  }
 }
 function beam(a,b,w,c,g=0){
  const dir=new T.Vector3(...b).sub(new T.Vector3(...a)).normalize();
  const u=new T.Vector3(Math.abs(dir.y)>.9?1:0,Math.abs(dir.y)>.9?0:1,0).cross(dir).normalize();
  const v=dir.clone().cross(u);
  function point(p,i){
   return new T.Vector3(...p).addScaledVector(u,Math.cos(i*Math.PI/2+.7854)*w*.7071)
    .addScaledVector(v,Math.sin(i*Math.PI/2+.7854)*w*.7071).toArray();
  }
  for(let i=0;i<4;i++)quad(point(a,i),point(b,i),point(b,i+1),point(a,i+1),c,g);
 }
 function mesh(material){
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [['position',xyz,3],['normal',normals,3],['tint',rgb,3],['gloss',shine,1]]){
   geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  }
  return new T.Mesh(geo,material);
 }
 return {box,beam,quad,mesh};
}

export const mist=`
 vec3 haze(vec3 c, float depth){
  float f=1.-exp(-.00022*depth*depth);
  return mix(c,vec3(1.,.763,.671),min(f,1.));
 }`;

export function enamel(){
 return new T.ShaderMaterial({
  side:T.DoubleSide,
  vertexShader:`
   attribute vec3 tint;
   attribute float gloss;
   varying vec3 paint,N,P;
   varying float shine;
   void main(){
    paint=tint; shine=gloss;
    P=(modelMatrix*vec4(position,1.)).xyz;
    N=mat3(modelMatrix)*normal;
    gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
   }`,
  fragmentShader:mist+`
   varying vec3 paint,N,P;
   varying float shine;
   void main(){
    vec3 n=normalize(N),eye=normalize(cameraPosition-P);
    if(dot(n,eye)<0.)n=-n;
    vec3 sun=normalize(vec3(-.72,.62,-.52));
    float diff=max(0.,dot(n,sun));
    vec3 light=vec3(.67,.69,.83)+vec3(.27,.26,.21)*n.y+vec3(.42,.265,.098)*diff;
    vec3 col=paint*light;
    if(shine<0.) col=paint;
    if(shine>0.){
     // Curved lacquer and glass reflect the warm coast and cooler city behind.
     vec3 r=reflect(-eye,n);
     float h=r.y+.025*sin(19.*r.x+3.*r.z);
     vec3 env=mix(vec3(.19,.13,.24),vec3(.99,.74,.62),smoothstep(.01,.17,h));
     env=mix(env,vec3(.34,.52,.86),smoothstep(.17,.61,h));
     env=mix(env,vec3(.89,.84,.93),smoothstep(.68,1.,h));
     float building=.09+.22*fract(floor(15.*atan(r.x,r.z))*1.618);
     if(h<building&&h>0.)env*=vec3(.24,.25,.38);
     env+=.68*pow(max(0.,dot(r,sun)),24.)*vec3(1.,.81,.49);
     env+=.34*smoothstep(.984,1.,cos(h*16.+r.x*2.));
     float fres=pow(1.-clamp(dot(n,eye),0.,1.),3.);
     col+=shine*(.16+.75*fres)*env;
     col+=shine*vec3(1.,.79,.52)*pow(max(0.,dot(r,sun)),95.);
     col+=shine*.12*smoothstep(.88,1.,n.y);
     if(shine>1.){
      float streak=r.x+.39*r.z-.37*P.y;
      float reflection=.78*smoothstep(.98,1.,cos(streak*6.4));
      vec3 tint=mix(vec3(.037,.045,.099),vec3(.23,.29,.45),smoothstep(.88,1.36,P.y));
      col=tint+env*(.064+.36*fres)+vec3(.25,.215,.23)*reflection;
     }
    }
    gl_FragColor=vec4(haze(col,max(0.,-P.z)),1.);
   }`
 });
}
export function texture(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'),w,h);
 return new T.CanvasTexture(c);
}
export function random(seed){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
}
