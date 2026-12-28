import * as T from '../face-racing/vendor/three.module.min.js';

const {sin,cos,PI}=Math, tau=2*PI;
const point=(r,y,a)=>[r*sin(a),y,r*cos(a)];
const palettes=[
  [0x362116,0x754421,0xc58a41,0xffdb8a,0x311e1b],
  [0x241315,0x49251c,0x884023,0xffac47,0x311715],
  [0x171326,0x49405a,0x93889e,0xe9edff,0x20182b],
  [0x572a0f,0xab6223,0xe9aa45,0xffecaf,0x3e2017]
];

// Model in millimetres. Each fitting has a dark recess, a raised spine and
// a bright bevel. Batch the whole frame and wrapped grip into one mesh.
function frame(id){
  const colors=palettes[id].map(c=>new T.Color(c).toArray());
  const xyz=[],rgb=[],shine=[];
  function face(a,b,c,k,d){
    xyz.push(...a,...b,...c);
    rgb.push(...colors[k],...colors[k],...colors[k]);
    const gloss=k===4?.025:id===1 && k<3?.12:1;
    shine.push(gloss,gloss,gloss);
    if(d)face(a,c,d,k);
  }
  function bridge(a,b,pattern){
    for(let i=1;i<a.length;i++)face(a[i-1],a[i],b[i],pattern[(i-1)%pattern.length],b[i-1]);
  }
  // Follow a curved blade with a folded, chiselled cross-section.
  function blade(path,wood=false){
    const line=new T.CatmullRomCurve3(path.map(([x,y,z])=>new T.Vector3(x,y,z)),false,'catmullrom');
    let prev;
    const cuts=3*(path.length-1);
    const shape=[[-1,0],[-.79,.32],[-.63,.18],[-.25,.44],[0,.83],[.24,.42],[.67,.17],[.8,.33],[1,0],[0,-.7],[-1,0]];
    for(let i=0;i<=cuts;i++){
      const t=i/cuts,p=line.getPoint(t),d=line.getTangent(t);
      const j=Math.min(path.length-2,Math.floor(i/3));
      const r=T.MathUtils.lerp(path[j][3],path[j+1][3],i/3-j);
      const l=Math.hypot(d.x,d.y)||1;
      const row=shape.map(([u,v])=>[p.x+u*r*d.y/l,p.y-u*r*d.x/l,p.z+v*r]);
      if(prev)bridge(prev,row,wood?[2,1,0,2,1,0,1,2,1,0]:[3,1,0,2,3,1,0,2,1,0]);
      prev=row;
    }
  }
  function lathe(profile){
    let prev;
    for(const [y,r,k] of profile){
      const row=Array.from({length:21},(_,i)=>point(r,y,i*tau/20));
      if(prev)bridge(prev,row,[k]);
      prev=row;
    }
  }
  // The leather edges overlap like a spiral staircase around the core.
  function spiral(bottom,top,rad,turns,start,leather=false){
    const steps=Math.ceil(turns*18);
    let prev;
    const size=(top-bottom)/turns;
    for(let i=0;i<=steps;i++){
      const q=i/steps,a=start+q*turns*tau,y=bottom+q*(top-bottom);
      const radius=rad+(leather?.35*sin(a*1.83):0);
      const profile=leather?[[0,0],[1,.06],[1.3,.16],[.7,.96],[0,1]]:
        [[-2,-.12],[1,-.09],[2,-.07],[1,-.046],[3,0],[1,.05],[2,.08],[-2,.11]];
      const row=profile.map(([dr,s])=>point(radius+dr,y+size*s,a));
      if(prev)bridge(prev,row,leather?[0,1,4,4]:[1,3,0,2,1,3,0]);
      prev=row;
    }
  }
  lathe([[-880,14],[-337,15,4],[-301,16,0],[-152,14,0],[-124,17,1],[-104,16,0],[-78,15,1],[-73,0,0]]);
  spiral(-880,-334,15,30,.4,true);
  for(let i=0;i<3;i++)spiral(-313,-121,16,1.15,i*tau/3);
  for(const [y,r] of [[-324,20],[-302,18],[-143,17],[-119,21],[-111,22]]){
    lathe([[y-6,r-5],[y-4,r,2],[y-2,r+1,3],[y+1,r,1],[y+3,r+1,2],[y+4,r,3],[y+6,r-5,1]]);
  }
  for(const sign of [-1,1]){
    const arc=(rows,wood=false)=>blade(rows.map(([x,...rest])=>[sign*x,...rest]),wood);
    // Two crossing tendrils rise from the collar and cradle the stone.
    arc([[-14,-141,8,2],[-9,-116,19,7],[12,-80,23,11],[32,-52,21,8],[42,-22,14,3],[40,-10,11,0]]);
    arc([[0,-111,-5,12],[23,-76,-8,14],[44,-61,-6,9],[55,-64,0,6],[59,-78,0,0]]);
    if(id===0){
      arc([[1,-111,6,9],[15,-76,11,12],[37,-52,13,11],[64,-40,9,10],[75,-21,6,8],[73,6,3,5],[56,36,0,0]]);
      arc([[30,-58,11,0],[55,-45,10,7],[72,-49,7,9],[77,-62,0,4],[74,-78,0,0]]);
      arc([[46,-48,9,1],[64,-32,7,4],[64,-18,8,3],[57,-8,7,0]]);
    }else if(id===1){
      const offset=sign*9;
      arc([[0,-119,-1,12],[21,-80,-4,16],[50,-54,-2,13],[60,-16,3,12],[53,20,7,10],
        [32,48+offset,9,8],[9,63+offset,-2,7],[-20,64+offset,-15,4],[-32,51,-19,0]],true);
      arc([[0,-146,11,3],[10,-103,19,9],[34,-71,23,12],[65,-55,18,8],[79,-32,19,6],[76,-16,21,0]],true);
      arc([[50,-7,4,6],[68,14,2,6],[81,27,6,0]],true);
      arc([[33,39,12,6],[40,62,7,5],[56,74,9,0]],true);
      arc([[36,-65,11,4],[61,-73,8,5],[69,-87,8,0]],true);
    }else if(id===2){
      arc([[5,-107,0,9],[37,-67,1,10],[54,-26,5,7],[54,8,4,6],[39,37,5,6],[9,70,6,7],[0,99,5,0]]);
      arc([[57,-62,2,0],[65,-37,0,6],[65,11,0,5],[65,24,0,10],[65,55,0,0]]);
      arc([[49,-39,0,3],[65,-12,0,7],[86,-5,0,0]]);
      arc([[12,64,5,5],[25,57,6,5],[39,56,8,0]]);
      arc([[6,-114,7,6],[25,-87,13,9],[26,-69,12,0]]);
    }else{
      // Fanned feathers overlap from the trailing edge towards the sun.
      for(let j=0;j<6;j++){
        arc([[14,-100,-9,6],[35,-78+j*6,-6+j,10],[52+j*3,-71+j*10,0,9],
          [61+j*4,-68+j*14,4,5],[70+j*3,-61+j*19,5,0]]);
      }
      for(let j=0;j<6;j++){
        const a=(j+.5)*PI/6;
        const ray=(r,da=0)=>[sign*r*sin(a+da),r*cos(a+da),-14];
        const tip=ray(j%2?70:82),m=[...ray(43).slice(0,2),-4];
        face(ray(35,-.18),tip,m,2);
        face(m,tip,ray(35,.18),3);
      }
      arc([[0,-53,-13,4],[34,-39,-12,5],[50,0,-13,5],[34,39,-12,5],[0,53,-13,4]]);
    }
  }
  // Small rhombus escutcheon at the meeting of the two branches.
  const rim=[[0,-71,25],[11,-90,26],[0,-107,25],[-11,-90,26]];
  rim.forEach((v,i)=>face(v,rim[(i+1)%4],[0,-90,36],[2,1,2,3][i]));
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
  g.setAttribute('shine',new T.Float32BufferAttribute(shine,1));
  g.scale(.001,.001,.001);
  g.computeVertexNormals();
  return g;
}

function stone(){
  const xyz=[],bary=[];
  function face(a,b,c){
    xyz.push(...a,...b,...c);
    bary.push(1,0,0,0,1,0,0,0,1);
  }
  let prev;
  for(const [y,r,turn] of [[-80,0,0],[-29,30,.37],[2,38,0],[31,27,.31],[80,0,0]]){
    const row=Array.from({length:8},(_,i)=>point(r,y+(r?5*sin(i*3.4+turn):0),turn+i*PI/4));
    if(prev)for(let i=0;i<8;i++){
      const j=(i+1)%8;
      if(r)face(prev[i],row[j],row[i]);
      if(y!==-29)face(prev[i],prev[j],row[j]);
    }
    prev=row;
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  g.setAttribute('bary',new T.Float32BufferAttribute(bary,3));
  g.scale(.001,.001,.001);
  g.computeVertexNormals();
  return g;
}

// A close-up prop needs highlights even when the arena has no environment map.
const vertexShader=`
  varying vec3 p,n,base;
  varying float polish;
  #ifdef GEM
    attribute vec3 bary;
  #else
    attribute vec3 color;
    attribute float shine;
  #endif
  void main(){
    p=position*1000.;
    n=normalMatrix*normal;
    #ifdef GEM
      base=bary;
    #else
      base=color;
      polish=shine;
    #endif
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }
`;
const fragmentShader=`
  uniform vec3 tint;
  uniform float power,time;
  varying vec3 p,n,base;
  varying float polish;
  void main(){
    vec3 N=normalize(n);
    if(N.z<0.) N=-N;
    float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    #ifdef GEM
      vec3 d=base/max(fwidth(base),vec3(.0001));
      float edge=1.-smoothstep(.0,1.1,min(d.x,min(d.y,d.z)));
      float cut=fract(dot(N,vec3(3.41,7.19,1.76)));
      float inner=exp(-length(p.xy+N.xy*22.)*.06);
      float flare=pow(max(0.,cos(p.y*.079+N.x*6.+time*1.8)),12.);
      float veins=sin(p.x*.8+p.z*.6+3.*sin(p.y*.29+p.x*.18));
      float l=.025+cut*cut*1.1+inner*(1.35+power)+flare*.58+edge*.64;
      l+=.14*smoothstep(.88,1.,veins)+grain*.04;
      vec3 col=tint*l*(.95+.52*power)+vec3(.24*edge*cut+.35*inner*inner+.2*flare*power);
    #else
      vec3 r=reflect(vec3(0.,0.,-1.),N);
      float sky=smoothstep(-.4,.85,r.y);
      float streak=pow(max(0.,1.-abs(r.x+.28*r.y+.42)),9.);
      float rim=pow(1.-abs(N.z),3.);
      float lamp=pow(max(0.,dot(N,normalize(vec3(-.6,.8,.55)))),10.);
      float light=.18+.54*sky+polish*(.55*sky+2.6*streak+rim+.84*lamp);
      vec3 col=base*light*(.8+.4*grain)+vec3(1.,.86,.64)*polish*(.28*streak*streak+.16*lamp);
      float bounce=max(0.,dot(N,-normalize(p)));
      col+=tint*(.03+.7*bounce)*exp(-length(p)*.021)*(.65+power);
    #endif
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }
`;

export function makeStaff(){
  const root=new T.Group();
  const uniforms={tint:{value:new T.Color()},power:{value:0},time:{value:0}};
  const settings={vertexShader,fragmentShader,uniforms,side:T.DoubleSide};
  const metal=new T.ShaderMaterial(settings);
  const bodies=palettes.map((_,i)=>new T.Mesh(frame(i),metal));
  const gem=new T.Mesh(stone(),new T.ShaderMaterial({...settings,defines:{GEM:1}}));
  const glow=new T.Mesh(new T.PlaneGeometry(.245,.275),new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform vec3 tint;uniform float power;
      void main(){
        float s=max(0.,1.-2.*length(v));
        gl_FragColor=vec4(tint,s*s*(.31+power*.47));
        #include <colorspace_fragment>
      }`
  }));
  // Keep the additive bloom behind the stone so its darker facets stay visible.
  glow.position.z=-.04;
  root.add(...bodies,gem,glow);
  function animate(t,staffId,color,power){
    bodies.forEach((body,i)=>body.visible=i===staffId);
    uniforms.tint.value.setHex(color);
    uniforms.time.value=t;
    uniforms.power.value=power;
    gem.rotation.y=.3*sin(t*.9)+t*.29;
  }
  animate(0,0,0x1ce8ec,0);
  return {root,animate};
}
