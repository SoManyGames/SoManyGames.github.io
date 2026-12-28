import * as T from '../face-racing/vendor/three.module.min.js';

const {sin,cos,PI,abs}=Math, tau=2*PI;
const amber=0xff831d;

// Canvas surfaces are generated once. Stone and sky share the same periodic
// value noise at different scales, so no external images or loaders are needed.
export function surface(w,h,paint,repeat=false){
  const canvas=document.createElement('canvas');
  canvas.width=w; canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  if(repeat) texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}

export function atmosphere(rand,outdoor=true){
  const table=Float32Array.from({length:65536},rand);
  function n(x,y,p=256){
    const i=Math.floor(x), j=Math.floor(y);
    let u=x-i,v=y-j;
    u=u*u*(3-2*u); v=v*v*(3-2*v);
    const a=i%p,b=(i+1)%p,c=(j%p)*256,d=((j+1)%p)*256;
    return (1-v)*(table[c+a]*(1-u)+table[c+b]*u)+v*(table[d+a]*(1-u)+table[d+b]*u);
  }
  const sky=outdoor&&surface(2048,512,(c,w,h)=>{
    const image=c.createImageData(w,h), data=image.data;
    const cx=w/2+22,cy=130;
    for(let y=0,k=0;y<h;y++){
      for(let x=0;x<w;x++){
        const d=Math.hypot(x-cx,y-cy);
        const nebula=n(x/120,y/48)*.55+n(x/39,y/19)*.27+n(x/17,y/9)*.13+n(x/6,y/4)*.05;
        const cloud=Math.max(0,nebula-.36);
        const horizon=1-Math.min(1,abs((y-310)/310));
        const glow=1/(1+d*d/8600);
        const moon=d<38 ? Math.min(1,(38-d)*2)*(1-.47*n(x/17,y/12)-.17*n(x/6,y/6)-.13*n(x/3,y/2)+.32*(d/38)**3-.57*cloud) : 0;
        data[k++]=5+46*horizon+39*cloud+glow*78+moon*154+rand()*2;
        data[k++]=11+90*horizon+64*cloud+glow*104+moon*119;
        data[k++]=27+116*horizon+82*cloud+glow*126+moon*88;
        data[k++]=255;
      }
    }
    c.putImageData(image,0,0);
    for(let i=0;i<620;i++){
      const x=w*rand(),y=h*.37*rand();
      c.fillStyle='rgba(230,245,255,'+rand()*.45+')';
      c.fillRect(x,y,rand()*1.7,.8);
    }
    for(let l=0;l<3;l++){
      c.beginPath(); c.moveTo(0,h);
      for(let x=0;x<=w;x++){
        const y=235+65*l-135*n(x/115,l+3)-38*n(x/36,l+4)-11*n(x/6,11+l);
        c.lineTo(x,y-rand()*3);
      }
      c.lineTo(w,h);
      c.fillStyle=['#486180aa','#324b6bb5','#253c5cd9'][l]; c.fill();
    }
    // A band of distant fortifications cuts through the ridgelines.
    for(let i=0;i<120;i++){
      const x=rand()*w,r=rand()*13+3;
      const y=211+95*rand()+cos(x*.042)*30;
      c.fillStyle=rand()<.4?'#283954':'#334969';
      c.fillRect(x-r,y,r*2,h-y);
      c.fillRect(x-r*1.14,y,r*2.28,r*.44);
      c.fillRect(x-r*1.14,y+r*2,r*2.28,r*.14);
      for(const side of [-1,1]){
        const u=x+r*side;
        c.fillRect(u-r*.13,y-r*.36,r*.26,r*5.2);
        c.beginPath();c.moveTo(u-r*.18,y-r*.36);c.lineTo(u,y-r*1.6);c.lineTo(u+r*.18,y-r*.36);c.fill();
      }
      if(rand()<.7){
        c.beginPath();c.moveTo(x-r*1.15,y);c.lineTo(x,y-r*(3+rand()*4));c.lineTo(x+r*1.15,y);c.fill();
        c.fillStyle='#203250';
        for(let j=0;j<3;j++){
          c.fillRect(x+(j-1)*r*.47,y+.73*r,r*.18,r*.88);
          c.fillRect(x+(j-1)*r*.47,y+2.6*r,r*.18,r*.88);
        }
        c.fillStyle='#ffcb8790';
        if(rand()<.5)c.fillRect(x,y+r,1,r*.48);
      }
    }
    const fog=c.createLinearGradient(0,122,0,330);
    fog.addColorStop(0,'#527fa200');fog.addColorStop(.8,'#6686a999');fog.addColorStop(1,'#789dc6');
    c.fillStyle=fog;c.fillRect(0,0,w,h);
  });
  const stone=surface(512,512,(c,w,h)=>{
    const image=c.createImageData(w,h), data=image.data;
    for(let y=0,k=0;y<h;y++){
      for(let x=0;x<w;x++){
        let intensity=105+rand()*42;
        for(let i=4;i<=256;i*=2)intensity+= (n(x*i/w,y*i/h,i)-.5)*(i<10?54:31);
        if(rand()<.06) intensity*=.62;
        data[k++]=intensity;data[k++]=intensity;data[k++]=intensity;data[k++]=255;
      }
    }
    c.putImageData(image,0,0);
    for(let f=0;f<120;f++){
      let x=rand()*w,y=rand()*h;
      const angle=rand()*tau;
      c.beginPath();c.moveTo(x,y);
      const len=2+rand()**3*29;
      for(let i=0;i<len;i++){
        x+=cos(angle)*5+rand()*6-3; y+=sin(angle)*5+rand()*6-3;c.lineTo(x,y);
      }
      c.strokeStyle='#120e0b59';c.lineWidth=rand()+.48;c.stroke();
      c.translate(0,1.4);c.strokeStyle='#fffffe46';c.lineWidth=.7;c.stroke();c.translate(0,-1.4);
    }
  },true);
  const mist=surface(512,128,(c,w,h)=>{
    const image=c.createImageData(w,h), data=image.data;
    for(let y=0,k=0;y<h;y++){
      for(let x=0;x<w;x++){
        const cloud=n(x*.009,y*.044)*.57+n(x*.031,y*.145)*.27+n(x*.08,y*.23)*.16;
        const strength=Math.max(0,cloud-.21)*sin(PI*x/w)**.7*sin(PI*y/h)**1.8;
        data[k++]=152;data[k++]=198;data[k++]=245;data[k++]=strength*432;
      }
    }
    c.putImageData(image,0,0);
  });
  return {stone,sky,mist};
}

export function seal(rand){
  return surface(1024,1024,(c,w,h)=>{
    c.translate(w/2,h/2);c.strokeStyle='#c9a259';c.fillStyle='#dcc086';
    function line(width,...pts){
      c.lineWidth=width;c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.stroke();
    }
    function circle(r,width=2){
      c.lineWidth=width;c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
    }
    for(const r of [184,235,326,380,391,455,474,482])circle(r,r===455?6:2);
    for(let i=0;i<96;i++){
      c.rotate(tau/96);
      line(2,[0,456],[0,i%3===0?475:465]);
      if(i%3) continue;
      line(3,[-10,437],[0,401],[10,437],[0,426],[-10,437]);
      line(2,[0,429],[0,448]);
      if(i%4)continue;
      line(3,[0,380],[118,280],[0,80],[-118,280],[0,380]);
      line(2,[0,353],[82,276],[0,111],[-82,276],[0,353]);
      line(5,[-10,287],[0,256],[10,287],[0,328],[-10,287]);
      c.beginPath();c.arc(0,350,7,0,tau);c.fill();
    }
    c.globalCompositeOperation='destination-out';
    for(let i=0;i<32000;i++)c.fillRect(rand()*w-512,rand()*h-512,1+rand()*7,1+rand()*4);
  });
}

// Pre-batch masonry in world space. Texture projections respect the dominant
// face normal and have individual offsets on each piece of dressed stone.
export function masonry(scene,material,rand){
  const xyz=[],rgb=[],uv=[];
  const tint=new T.Color(),a=new T.Vector3(),b=new T.Vector3();
  let u=0,v=0;
  function color(hex,shade=1){
    tint.setHex(hex).multiplyScalar(shade);
    u=rand();v=rand();
  }
  function face(p,q,r,s){
    a.set(q[0]-p[0],q[1]-p[1],q[2]-p[2]);
    b.set(r[0]-p[0],r[1]-p[1],r[2]-p[2]);
    a.cross(b);
    const i=abs(a.x)>abs(a.z)&&abs(a.x)>abs(a.y)?2:0;
    const j=abs(a.y)>abs(a.z)&&abs(a.y)>abs(a.x)?2:1;
    for(const m of s?[p,q,r,p,r,s]:[p,q,r]){
      xyz.push(...m);rgb.push(tint.r,tint.g,tint.b);
      uv.push(u+m[i]*.54,v+m[j]*.54);
    }
  }
  function loft(rows){
    let prev;
    for(const row of rows){
      const count=row.length;
      for(let i=0;i<count;i++){
        const next=(i+1)%count;
        if(prev)face(prev[i],prev[next],row[next],row[i]);
        if(i>0&&i<count-1&&(!prev||row===rows.at(-1)))face(row[0],row[i],row[next]);
      }
      prev=row;
    }
  }
  function box(x,y,z,w,h,d,hex,cut=0,angle=0,shade=1){
    const co=cos(angle),si=sin(angle);
    const corners=(height,inset)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
      const dx=i*(w*.5-inset),dz=j*(d*.5-inset);
      return [x+co*dx+si*dz,y+height,z-si*dx+co*dz];
    });
    color(hex,shade);
    const rows=[corners(0,0)];
    if(cut)rows.push(corners(h-cut,0));
    rows.push(corners(h,cut));
    loft(rows);
  }
  function column(x,y,z,profile,hex,count=10){
    color(hex);
    loft(profile.map(([dy,r])=>Array.from({length:count},(_,i)=>{
      const phi=(i+.5)*tau/count;
      return [x+r*cos(phi),y+dy,z+r*sin(phi)];
    })));
  }
  function finish(){
    const geo=new T.BufferGeometry();
    for(const [name,data,size] of [['position',xyz,3],['color',rgb,3],['uv',uv,2]]){
      geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
    }
    geo.computeVertexNormals();
    scene.add(new T.Mesh(geo,material));
  }
  return {face,color,loft,box,column,finish};
}

export function planes(scene){
  function plane(map,x,y,z,w,h,alpha=1,flat=false,luminous=false){
    const mat=new T.MeshBasicMaterial({map,transparent:alpha<1,opacity:alpha,depthWrite:alpha===1,
      fog:false,blending:luminous?T.AdditiveBlending:T.NormalBlending});
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    mesh.position.set(x,y,z);
    if(flat)mesh.rotation.x=-PI/2;
    scene.add(mesh);
    return mesh;
  }
  return plane;
}

export function fireMaterials(){
  const glow=surface(128,128,c=>{
    const g=c.createRadialGradient(64,64,0,64,64,64);
    for(const [k,v] of [[0,'#ffecb3'],[.11,'#ff8b38bf'],[.35,'#ff5b1770'],[.72,'#eb4a1018'],[1,'#da150000']])g.addColorStop(k,v);
    c.fillStyle=g;c.fillRect(0,0,128,128);
  });
  const flameMat=new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{time:{value:0}},
    vertexShader:'varying vec2 v; varying float phase; void main(){v=uv; phase=modelMatrix[3].x*1.7; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:[
      'varying vec2 v; varying float phase; uniform float time;',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(23.234,43.123)))*13456.23);}',
      'float n(vec2 p){vec2 s=floor(p),d=fract(p);d=d*d*(3.-2.*d);',
      'return mix(mix(hash(s),hash(s+vec2(1.,0.)),d.x),mix(hash(s+vec2(0.,1.)),hash(s+1.),d.x),d.y);}',
      'void main(){float t=time*2.75+phase; float y=v.y; float x=(v.x-.5)*2.;',
      'vec2 u=vec2(5.*x,4.*y-t*1.6);',
      'float flicker=n(u)*.6+n(u*2.3)*.26+n(u*5.)*.14;',
      'x+=y*.37*sin(y*8.-t*.92)+(.08+y*.26)*(n(u*.38)-.5);',
      'float a=1.-length(vec2(x*1.1,y*1.22))-.35*y+1.12*(flicker-.5);',
      'float f=smoothstep(.085,.20,a)*smoothstep(0.,.1,y)*(1.-smoothstep(.72,1.,y))*(1.-smoothstep(.86,1.,abs(2.*v.x-1.)));',
      'gl_FragColor=vec4(1.,.17+smoothstep(.065,.61,a),.055+.82*smoothstep(.3,.84,a),f);}'
    ].join('\n')
  });
  return {glow,flameMat};
}

export function lightShafts(rand){
  return surface(256,512,(c,w,h)=>{
    for(let i=0;i<70;i++){
      const x=w*(.12+rand()*.76),r=.012*w+rand()*.075*w;
      const g=c.createLinearGradient(x-r,0,x+r,0);
      g.addColorStop(0,'#9ccfff00');g.addColorStop(.5,'#a5e0ff2a');g.addColorStop(1,'#9ccfff00');
      c.fillStyle=g;c.fillRect(x-r,0,r*2,h);
    }
    c.globalCompositeOperation='destination-in';
    const g=c.createLinearGradient(0,0,0,h);
    g.addColorStop(0,'#fff0');g.addColorStop(.24,'#fff');g.addColorStop(1,'#fff0');
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
}

export function makeAbbey(scene){
  let seed=482611;
  function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
  const {stone,sky,mist}=atmosphere(rand);
  const slate=0x9a9daf, pale=0xc9c5c6,iron=0x393136,bronze=0xad7c45;
  scene.background=new T.Color(0x46668b);
  scene.fog=new T.FogExp2(0x456482,.052);
  const rim=new T.DirectionalLight(0x88ccff,3.85);
  rim.position.set(1,3,-4);
  const key=new T.DirectionalLight(0xffe6d6,1.32);
  key.position.set(-4,5,4);
  scene.add(rim,key,new T.HemisphereLight(0xc9dfff,0xa18ca8,.94));

  const plane=planes(scene);
  plane(sky,0,1.6,-21,91,22.75);
  const rock=masonry(scene,new T.MeshPhongMaterial({map:stone,bumpMap:stone,bumpScale:.073,
    color:0xb6bed5,shininess:28,specular:0x172334,side:T.DoubleSide,vertexColors:true}),rand);
  const trim=masonry(scene,new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,
    shininess:37,specular:0x5d4837}),rand);
  const {box,column}=rock;
  const shade=surface(64,64,c=>{
    const g=c.createRadialGradient(32,32,1,32,32,32);
    g.addColorStop(0,'#03020aff');g.addColorStop(.46,'#050611a9');g.addColorStop(1,'#06061100');
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const shadows=[];
  function shadow(x,z,w,d,a=.9){shadows.push({x,z,w,d,a})}
  box(0,-.47,-2,23,.35,22,0x292831);
  for(let row=0;row<20;row++){
    for(let col=-8;col<=8;col++){
      const x=col*1.17+row%2*.585,z=5.1-row*.77;
      if(abs(x)>5.5&&z>1)continue;
      const wear=abs(x)>3||z<-4 ? .065 : .01;
      box(x,-.13,z,1.165,.13-rand()*wear,.765,0xb9b8bf,.012+rand()*.009,0,(.58+rand()*.64)/(1+Math.max(0,z-.2)*.23));
    }
  }
  for(let i=0;i<8;i++){
    box(0,-.14,-4.58-.405*i,6.6,.245+i*.115,.43,pale,.023);
  }
  box(0,-.14,-11,11,1.05,7,slate);
  plane(seal(rand),0,.005,.03,4.7,4.7,.92,true);

  // Vaults use individual tapered voussoirs, with two recessed archivolts.
  function arch(x,y,z,r,along=false,broken=false){
    for(const side of [-1,1]){
      const last=broken?3+Math.floor(rand()*7):12;
      for(const [depth,offset,width] of [[.66,0,.47],[.77,-.085,.08],[.74,.06,.105],[.75,.39,.09]]){
        for(let i=0;i<last;i++){
          const span=(angle,s)=>{
            const dx=side*((r*2+offset+s)*cos(angle)-r);
            const dy=(r*2+offset+s)*sin(angle);
            return [x+(along?0:dx),y+dy,z+(along?dx:0)];
          };
          const start=i*PI/36+.0017,end=(i+1)*PI/36-.0017;
          const row=[span(start,0),span(start,width),span(end,width),span(end,0)];
          rock.color(width>.3?slate:pale,.79+rand()*.33);
          rock.loft([-.5,.5].map(k=>row.map(([u,v,w])=>[u+(along?k*depth:0),v,w+(along?0:k*depth)])));
        }
      }
    }
  }
  function pillar(x,z,y,top){
    const tall=top-y;
    box(x,y,z,1.46,.21,1.46,slate,.055);
    box(x,y+.21,z,1.23,.16,1.23,pale,.04);
    column(x,y+.37,z,[[0,.67],[.08,.67],[.23,.56],[.28,.56]],pale,8);
    const n=Math.ceil((tall-.82)/.62),h=(tall-.82)/n;
    for(let i=0;i<n;i++){
      column(x,y+.64+i*h,z,[[0,.5],[h-.02,.5],[h-.009,.487]],i%2===0?slate:0x8c8d96,8);
    }
    const flutes=z<-10 ? 0 : 8;
    for(let i=0;i<flutes;i++){
      const dx=x+.475*cos(i*PI/4),dz=z+.475*sin(i*PI/4);
      column(dx,y,z,[[.47,.142],[.7,.142],[.76,.097],[tall-.37,.097],[tall-.28,.14],[tall-.19,.14]],i%2===0?pale:slate,6);
    }
    column(x,top,z,[[-.36,.52],[-.26,.62],[-.22,.61],[-.12,.73],[0,.73]],pale,8);
    for(const h of [.73,tall-.27])trim.column(x,y+h,z,[[0,.6],[.033,.609],[.056,.6]],bronze,12);
    if(y===0)shadow(x,z,3.3,2.5);
  }
  function steeple(x,z,y,h){
    box(x-.01,y,z,.77,h*.4,.77,slate,.04);
    box(x,y+h*.4,z,.94,.13,.94,pale,.04);
    column(x,y+h*.4+.13,z,[[0,.65],[h*.47,.075],[h*.51,.113],[h*.59,.01]],0x787781,4);
    for(const dx of [-.32,.32]) for(const dz of [-.32,.32]){
      column(x+dx,y+h*.4+.14,z+dz,[[0,.11],[h*.22,0]],slate,5);
    }
  }
  for(const s of [-1,1]){
    // Narrow lancets and broken wall sections at the sides of the nave.
    for(let j=0;j<3;j++){
      const x=s*(5.72+j*1.52);
      box(x,0,-1.98,.49,2.4,.51,slate,.015);
      column(x,0,-1.7,[[.4,.15],[2.28,.15],[2.33,.19],[2.4,.19]],pale);
      steeple(x,-1.98,2.4,2.9+1.6*rand());
      if(j<2){
        arch(x+.76*s,2.4,-1.98,.56,false,s===-1&&j===1);
        box(x+.76*s,0,-1.98,1.52,.88,.57,slate,.03);
      }
    }
    for(let j=0;j<4;j++){
      const x=4.16*s,z=-.3-j*4.38;
      pillar(x,z,0,3.25);
      if(j<3)arch(x,3.25,z-2.19,1.74,true,j===1&&s===1);
      steeple(x,z,3.25,4.5);
      if(j===0)continue;
      const outer=x+3.45*s;
      pillar(outer,z,0,3.48);
      arch(x+1.73*s,3.25,z,1.22);
      if(j<3)arch(outer,3.48,z-2.19,1.75,true);
      steeple(outer,z,3.48,2.8+rand()*5);
    }
    pillar(2.93*s,-9.06,.91,3.66);
    steeple(2.93*s,-9.06,3.66,5.5);
    pillar(6.6*s,-14,.91,3.8);
    steeple(6.6*s,-14,3.8,6.3);
    for(let j=0;j<7;j++){
      const x=s*(4.25+.94*j);
      const y=2+rand()*2;
      box(x,0,-15,.93,y,1,slate);
      steeple(x,-15,y,4.5+rand()*4);
    }
    // Damaged parapet on each side of the terrace.
    for(let j=0;j<14;j++){
      const z=2.2-j*.86;
      const stairs=j>=8;
      const h=stairs ? .26+(j-7)*.105 : .18+rand()*.5;
      box(s*(stairs?3.29:5.2),0,z,.62,h,.85,slate,.045);
      box(s*(stairs?3.29:5.2),h,z,.75,.115,.85,pale,.028);
    }
    for(let i=0;i<126;i++){
      const z=2.96-rand()*7.13,x=s*(2.84+rand()*2.9-.83*rand());
      const radius=.035+rand()**3*.21;
      const h=radius*(.37+rand()*.96);
      if(h>.047)shadow(x,z+.06,radius*3.4,radius*3.8,.87);
      rock.color(rand()>.36?slate:0x6a6272,.69+rand()*.55);
      const contour=Array.from({length:5},(_,k)=>{
        const angle=(k+rand()*.68)*tau/5;
        return [cos(angle)*radius,sin(angle)*radius];
      });
      rock.loft([0,.66,1].map(f=>contour.map(([u,v])=>[x+u*(1-f*f*.45),-.036+f*h*(.8+rand()*.4),z+v*(1-f*f*.5)])));
    }
  }
  arch(0,3.66,-9.06,2.41);

  const cloth=surface(256,512,(c,w,h)=>{
    c.fillStyle='#650f22';c.fillRect(0,0,w,h);
    c.strokeStyle='#c59761';c.lineWidth=5;
    c.beginPath();c.moveTo(20,0);c.lineTo(20,392);c.lineTo(128,476);c.lineTo(236,392);c.lineTo(236,0);c.stroke();
    c.strokeStyle='#ffd492';c.lineWidth=3;
    c.strokeRect(29,-40,198,425);
    c.translate(128,238);
    for(let i=0;i<8;i++){
      c.rotate(PI/4);
      c.fillStyle='#d9ae75';c.beginPath();
      c.moveTo(-15,49);c.lineTo(0,i%2?108:82);c.lineTo(15,49);
      c.lineTo(0,65);c.fill();
    }
    c.beginPath();c.arc(0,0,45,0,tau);c.stroke();
    c.beginPath();c.moveTo(0,-38);c.lineTo(-14,0);c.lineTo(0,38);c.lineTo(14,0);c.closePath();c.fill();
    c.fillRect(-3,-206,6,98);
    c.fillRect(-3,107,6,84);
    c.translate(-128,-238);
    c.globalCompositeOperation='destination-out';
    for(let x=0;x<w;x++){
      const cut=22+abs(x-128)*.74+rand()**5*41;
      c.fillRect(x,h-cut,1,cut);
    }
    for(let i=0;i<2800;i++)c.fillRect(rand()*w,rand()*h,rand()*1.8,rand()*7);
  });
  const textile=new T.MeshPhongMaterial({map:cloth,bumpMap:stone,bumpScale:.035,side:T.DoubleSide,alphaTest:.5});
  const pennants=[];
  for(const s of [-1,1]){
    for(let i=0;i<3;i++){
      const x=s*[3.46,4.14,3.04][i],z=[.36,-3.91,-8.33][i];
      const y=[4.09,3.29,4.02][i],size=[.94,.94,.71][i];
      const geo=new T.PlaneGeometry(1,1,30,10);
      const points=geo.attributes.position;
      for(let j=0;j<points.count;j++){
        const u=points.getX(j),v=points.getY(j);
        points.setXYZ(j,u*size*.86,v*size*2.35,size*(.04*sin(u*18)+.021*sin(u*37+v)+.09*(.5-v)**2));
      }
      geo.computeVertexNormals();
      const mesh=new T.Mesh(geo,textile);
      mesh.position.set(x,y-1.17*size,z);
      scene.add(mesh);
      pennants.push({mesh,x,s});
      trim.box(x,y,z,1.3*size,.064,.068,bronze);
    }
  }

  const {glow,flameMat}=fireMaterials();
  const fires=[];
  function brazier(x,z,y,scale,lit){
    const sc=scale,up=y+sc*1.27;
    box(x,y,z,.77*sc,.16*sc,.77*sc,pale,.023);
    column(x,y,z,[[.15,.42],[.25,.42],[.32,.32],[.36,.33],[.4,.235],[.81,.18],
      [.83,.265],[.92,.29],[.98,.25],[1.04,.26],[1.22,.47],[1.26,.47]].map(([h,r])=>[h*sc,r*sc]),slate,8);
    trim.column(x,y,z,[[.8,.196],[.82,.31],[.92,.31],[.98,.26],[1.04,.3],[1.21,.49],[1.28,.49]]
      .map(([h,r])=>[h*sc,r*sc]),iron,10);
    for(const [h,r] of [[.35,.344],[.86,.322],[1.08,.379],[1.24,.51]]){
      trim.column(x,y+h*sc,z,[[0,r*sc],[.043*sc,r*sc]],bronze,10);
    }
    for(let i=0;i<10;i++){
      const angle=i*tau/10;
      const xx=x+cos(angle)*sc*.475,zz=z+sin(angle)*sc*.475;
      trim.column(xx,up-.126*sc,zz,[[0,.042*sc],[.28*sc,.051*sc],[.42*sc,.002]],iron,5);
    }
    const fire=new T.Mesh(new T.PlaneGeometry(sc*1.02,sc*.96),flameMat);
    fire.position.set(x,up+.417*sc,z);scene.add(fire);
    const glare=plane(glow,x*(1-.54*sc/(6-z)),up+.155*sc,z+.54*sc,2.84*sc,2.95*sc,.8,false,true);
    glare.renderOrder=2;
    let light;
    if(lit){
      light=new T.PointLight(amber,6,5,1.75);
      light.position.set(x,up+.22,z+.075);
      scene.add(light);
      shadow(x,z,2.1,1.6); shadow(x,z+.46,1.72,2.6,.57);
      plane(glow,x,.014,z,3.9,3.9,.26,true,true);
    }
    fires.push({x,y:up,z,glare,light,sc});
  }
  for(const s of [-1,1]){
    brazier(s*2.85,.1,0,1,true);
    brazier(s*2.38,-5.58,.32,.72,false);
    brazier(s*1.82,-8.2,.9,.57,false);
  }
  // Tapers at the feet of the pillars give the masonry a human scale.
  const wax=masonry(scene,new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide}),rand);
  for(const s of [-1,1]){
    for(const [x,z,count] of [[3.71,.66,9],[3.32,-3.96,12],[2.85,1.15,4],[2.17,-2.62,3]]){
      for(let j=0;j<count;j++){
        const xx=(x+rand()*.54-.27)*s,zz=z+rand()*.3-.15,h=.07+.24*rand();
        const r=.022+rand()*.022;
        shadow(xx,zz,.28,.22);
        trim.column(xx,0,zz,[[-.055,r],[h,r]],0xb89c78,6);
        wax.column(xx,h,zz,[[0,.008],[.033,.013],[.07,.002]],0xffe682,5);
      }
      plane(glow,x*s,.207,z+.16,1.08,.72,.54,false,true);
      plane(glow,x*s,.012,z,1.25,.78,.3,true,true);
    }
    // Windblown tufts of dry grass growing through the flagstones.
    for(let i=0;i<22;i++){
      const x=(2.65+rand()*1.35)*s,z=-4.05+rand()*5.86;
      for(let j=0;j<14;j++){
        const u=x+rand()*.14,v=z+rand()*.2,h=.055+rand()**3*.25;
        trim.color(rand()>.74?0x807346:0x372c28);
        trim.face([u-.012,0,v],[u+.012,0,v],[u+h*(rand()-.6),h,v+rand()*.1]);
      }
    }
  }
  wax.finish();
  const contact=surface(1024,1024,(c,w,h)=>{
    c.scale(w/16,h/16);c.translate(8,8);
    for(const o of shadows){
      c.globalAlpha=o.a;
      c.drawImage(shade.image,o.x-o.w/2,o.z-o.d/2,o.w,o.d);
    }
    c.globalAlpha=.72;
    c.drawImage(shade.image,-4.7,-5.15,9.4,1.34);
    for(const s of [-1,1]){
      c.drawImage(shade.image,s*4.4-2.85,-6,5.7,11);
      c.drawImage(shade.image,s*3.4-1.6,-5.7,3.2,3.1);
    }
  });
  plane(contact,0,.006,0,16,16,.91,true);
  shade.dispose();
  rock.finish();trim.finish();

  // Feathered light shafts and separate drifting banks of mist cross
  // the stairs, so the champion stays sharp in front of the haze.
  const shafts=lightShafts(rand);
  const vapors=[];
  for(const [x,y,z,w,h,opacity] of [[-1,1.56,-8,11,3.8,.26],[1,1,-5.14,7,2.4,.16],
    [2.4,.29,-2.65,5.2,.9,.13],[-2,.34,-1.6,6,1.16,.135],[.72,.34,-3.4,10,1.4,.09]]){
    vapors.push({layer:plane(mist,x,y,z,w,h,opacity,false,true),x,y});
  }
  for(const [x,y,z,width,power] of [[-1.7,3.02,-4.1,2.31,.116],[1.5,2.62,-2.82,1.27,.086],[-3.14,1.94,-1.49,.38,.07]]){
    const shaft=plane(shafts,x,y,z,width,7.5,power,false,true);
    shaft.rotation.z=-.49;
  }

  // Reflected flecks in the worn pavement stretch toward the camera.
  const reflection=surface(256,512,(c,w,h)=>{
    for(let i=0;i<6800;i++){
      const u=rand()+rand()-1;
      const y=rand(),x=.5*w+u*w*.5;
      c.fillStyle='rgba(255,154,65,'+.43*rand()*(1-abs(u))**2*sin(y*PI)+')';
      c.fillRect(x,y*h,rand()*13,1+rand()*2.2);
    }
  });
  for(const s of [-1,1]){
    const strip=plane(reflection,2.49*s,.014,1.43,1.54,2.96,.28,true,true);
    strip.rotation.order='YXZ';
    strip.rotation.y=-.25*s;
  }
  const fireflies=new T.BufferGeometry();
  const sparks=new Float32Array(fires.length*35*3);
  fireflies.setAttribute('position',new T.BufferAttribute(sparks,3));
  const ash=new T.Points(fireflies,new T.PointsMaterial({color:0xffc362,size:.019,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  ash.frustumCulled=false;scene.add(ash);
  const dustGeometry=new T.BufferGeometry();
  const dust=new Float32Array(126*3);
  dustGeometry.setAttribute('position',new T.BufferAttribute(dust,3));
  const motes=new T.Points(dustGeometry,new T.PointsMaterial({color:0x9bdcff,size:.019,opacity:.46,
    transparent:true,depthWrite:false,blending:T.AdditiveBlending}));
  motes.frustumCulled=false;scene.add(motes);
  function animate(t){
    flameMat.uniforms.time.value=t;
    for(const {layer,x,y} of vapors){
      layer.position.x=x+sin(t*.19+y*11)*.88;
      layer.position.y=y+.042*sin(t*.4+x);
    }
    for(const {mesh,x,s} of pennants){
      mesh.rotation.y=.042*sin(t*1.3+x);
      mesh.rotation.z=s*.013*cos(t*1.17+x);
    }
    let idx=0;
    for(const fire of fires){
      const {x,y,z,sc,light,glare}=fire;
      const k=sin(t*12+x)+.7*sin(t*19+z)+.36*cos(t*5+x);
      glare.material.opacity=.7+.07*k;
      if(light)light.intensity=6.9+k*.77;
      for(let i=0;i<35;i++){
        const life=(i*.618+t*(.57+.26*cos(i))+abs(x))%1;
        sparks[idx++]=x+sc*(.29*cos(i*27)+.14*sin(t*2+i)+.18*life);
        sparks[idx++]=y+sc*life*(1.28+.58*sin(i*3.1));
        sparks[idx++]=z+.37*sc*sin(i);
      }
    }
    fireflies.attributes.position.needsUpdate=true;
    for(let i=0;i<dust.length;i+=3){
      dust[i]=4.6*sin(i*1.137)+.43*sin(i+t*.42);
      dust[i+1]=(i*.137+t*.089)%4.8-.13;
      dust[i+2]=-3.2+cos(i*2.59)*4.5;
    }
    dustGeometry.attributes.position.needsUpdate=true;
  }
  animate(0);
  return {animate};
}
