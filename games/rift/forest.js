import * as T from '../face-racing/vendor/three.module.min.js';

const {sin,cos,abs,PI,max,min}=Math;
const tau=2*PI;
const clamp=x=>max(0,min(1,x));

function texture(w,h,paint,repeat=false){
  const c=document.createElement('canvas');
  c.width=w;c.height=h;
  paint(c.getContext('2d'),w,h);
  const map=new T.CanvasTexture(c);
  if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

// One indexed mesh per surface. Adjoining rings share normals along a bent
// branch or a fern stem. A duplicate UV at the back closes the bark seam.
function batch(scene,mat){
  const p=[],uv=[],rgb=[],index=[],color=new T.Color();
  function point(x,y,z,u,v,hex,k=1){
    const i=p.length/3;
    p.push(x,y,z);uv.push(u,v);
    color.setHex(hex).multiplyScalar(k);
    rgb.push(color.r,color.g,color.b);
    return i;
  }
  function strip(a,b){
    for(let i=1;i<a.length;i++){
      index.push(a[i-1],b[i-1],a[i],a[i],b[i-1],b[i]);
    }
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(p,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    g.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
    g.setIndex(index);
    g.computeVertexNormals();
    scene.add(new T.Mesh(g,mat));
  }
  return {point,strip,index,finish};
}

function makeNoise(rand){
  const values=Float32Array.from({length:65536},rand);
  return (x,y,wrap=256)=>{
    const i=Math.floor(x), j=Math.floor(y);
    let u=x-i,v=y-j;
    u=u*u*(3-2*u);v=v*v*(3-2*v);
    const a=i&(wrap-1),b=(i+1)&(wrap-1),c=(j&(wrap-1))*256,d=((j+1)&(wrap-1))*256;
    return (values[a+c]*(1-u)+values[b+c]*u)*(1-v)+(values[a+d]*(1-u)+values[b+d]*u)*v;
  };
}

function forestMaps(rand,n){
  const loader=new T.TextureLoader();
  const images=[];
  function photo(url,repeated=true){
    let tex;
    images.push(new Promise((resolve,reject)=>{
      tex=loader.load(url.href,resolve,undefined,reject);
    }));
    tex.colorSpace=T.SRGBColorSpace;
    if(repeated)tex.wrapS=tex.wrapT=T.RepeatWrapping;
    tex.anisotropy=4;
    return tex;
  }
  const floor=photo(new URL('./forest-floor.webp',import.meta.url));
  const bark=photo(new URL('./bark.webp',import.meta.url));
  const sky=photo(new URL('./woods.webp',import.meta.url),false);
  const mottled=texture(512,512,(c,w,h)=>{
    const bitmap=c.createImageData(w,h);
    for(let y=0,k=0;y<h;y++){
      for(let x=0;x<w;x++){
        let a=120;
        for(let l=4;l<=256;l*=2)a+=(n(x*l/w,y*l/h,l)-.5)*(l<=16?62:32);
        a+=rand()*85;
        if(rand()<.15)a*=.36;
        bitmap.data[k++]=a;bitmap.data[k++]=a;bitmap.data[k++]=a;bitmap.data[k++]=255;
      }
    }
    c.putImageData(bitmap,0,0);
  },true);
  // Shallow hollows retain the strongest sheen. Soil between them stays matte.
  const wet=texture(512,512,(c,w,h)=>{
    const img=c.createImageData(w,h);
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++){
      const a=n(x/128,y/128,4)*.52+n(x/32,y/32,16)*.28+n(x/8,y/8,64)*.13+n(x/4,y/4,128)*.07;
      const grain=n(x/2,y/2,256);
      const v=58+151*clamp((a-.48)*6)*(.25+.35*n(x/4,y/4,128)+grain**3);
      img.data[k++]=v;img.data[k++]=v;img.data[k++]=v;img.data[k++]=255;
    }
    c.putImageData(img,0,0);
  },true);
  const fern=texture(256,512,c=>{
    c.strokeStyle='#92aa63';c.lineWidth=4;
    c.beginPath();c.moveTo(128,512);c.lineTo(128,2);c.stroke();
    for(let j=0;j<20;j++){
      const y=463-j*22;
      const len=(20+96*sin((y+8)*.0058)**1.37);
      for(const side of [-1,1]){
        const endX=128+side*len*(.84+rand()*.16);
        const endY=y-rand()*12-(40+58*(1-y/512));
        const grad=c.createLinearGradient(128,y,endX,endY);
        grad.addColorStop(0,'#1c3623');grad.addColorStop(.24,'#365929');
        grad.addColorStop(.7,rand()<.3?'#749344':'#547733');grad.addColorStop(1,'#a4ae60');
        c.strokeStyle=grad;c.lineWidth=2.7;
        c.beginPath();c.moveTo(128,y);c.lineTo(endX,endY);c.stroke();
        c.fillStyle=grad;
        for(let i=0;i<17;i++){
          const u=i/18,x=128+(endX-128)*u,h=y+(endY-y)*u;
          const width=(.78+rand()*.21)*(1-u*.68)*14;
          c.beginPath();c.moveTo(x-side*3,h);
          c.lineTo(x+side*4,h-width);
          c.lineTo(x+side*9,h-width*.45);
          c.lineTo(x+side*12,h+width*.33);
          c.lineTo(x+side*6,h+width*.5);
          c.fill();
        }
      }
    }
  });
  // Hanging sprays use a separate alpha cutout from the understory.
  const spray=texture(512,512,c=>{
    const r=()=>n(rand()*128,rand()*128);
    function twig(x,y,length,angle,depth){
      c.strokeStyle=depth?'#524637':'#5f7648';
      c.lineWidth=depth===2?5:depth===1?2.8:1.55;
      const count=depth?7:13;
      const bend=(r()-.5)*.11;
      for(let i=0;i<count;i++){
        angle+=bend+(r()-.5)*.22;
        const u=x+sin(angle)*length/count,v=y+cos(angle)*length/count;
        c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();
        const side=i%2?1:-1;
        if(depth){
          const a=angle*.35+side*(.35+r()*.84);
          twig(u,v,length*(.63-i*.042),a,depth-1);
        }else{
          const a=angle*.45+side*(.1+rand()*.84);
          const hue=86+rand()*65;
          c.fillStyle='hsl('+hue+',33%,'+(18+rand()*33)+'%)';
          c.beginPath();
          c.ellipse(u+7*sin(a),v+7*cos(a),1.2+rand()*3,6+rand()*8,-a,0,tau);
          c.fill();
        }
        x=u;y=v;
      }
    }
    twig(244,0,354,.14,2);
    twig(209,0,270,-.32,2);
    twig(314,0,253,.47,2);
  });
  const vapor=texture(512,192,(c,w,h)=>{
    const img=c.createImageData(w,h);
    for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++){
      const a=.49*n(x/76,y/49)+.28*n(x/48,y/18)+.16*n(x/21,y/9)+.07*n(x/8,y/6);
      const f=clamp((a-.16)*1.6)*sin(PI*x/w)**1.25*sin(PI*y/h)**1.75;
      img.data[k++]=171;img.data[k++]=225;img.data[k++]=253;img.data[k++]=255*f;
    }
    c.putImageData(img,0,0);
  });
  const beam=texture(192,512,(c,w,h)=>{
    for(let i=0;i<64;i++){
      const x=w*(.12+rand()*.76),width=1.5+rand()*.082*w;
      const g=c.createLinearGradient(x-width,0,x+width,0);
      g.addColorStop(0,'#b1e6ff00');g.addColorStop(.5,'#b1e6ff25');g.addColorStop(1,'#b1e6ff00');
      c.fillStyle=g;c.fillRect(x-width,0,width*2,h);
    }
    const shade=c.createLinearGradient(0,0,0,h);
    shade.addColorStop(0,'#fff0');shade.addColorStop(.24,'#fff');shade.addColorStop(1,'#fff0');
    c.globalCompositeOperation='destination-in';c.fillStyle=shade;c.fillRect(0,0,w,h);
  });
  return {floor,bark,sky,mottled,fern,spray,vapor,beam,wet,ready:Promise.all(images)};
}

export function makeForest(scene){
  let seed=217267;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const n=makeNoise(rand);
  const maps=forestMaps(rand,n);
  const fog=0x5c848e;
  scene.background=new T.Color(fog);
  scene.fog=new T.FogExp2(fog,.046);
  const blue=new T.DirectionalLight(0x9fe5ff,4.6);
  blue.position.set(.13,5.2,-8.7);
  const key=new T.DirectionalLight(0xffdfca,1.31);
  key.position.set(3.2,3.8,4);
  scene.add(blue,key,new T.HemisphereLight(0xcdedff,0xa07760,1.02));

  function billboard(map,x,y,z,w,h,opacity=1){
    const mat=new T.MeshBasicMaterial({map,transparent:opacity<1,opacity,depthWrite:opacity===1,
      blending:opacity<1?T.AdditiveBlending:T.NormalBlending,fog:false});
    const mesh=new T.Mesh(new T.PlaneGeometry(w,h),mat);
    mesh.position.set(x,y,z);scene.add(mesh);
    return mesh;
  }
  billboard(maps.sky,0,6.32,-19,59,31.7);
  function terrain(x,z){
    const rim=clamp((abs(x)-1.5)*.8)+clamp((-z-1.6)*.52);
    return -.018+rim*(.46*n(.46*x,.41*z)+.115*n(x*2.7,z*2.7)-.14)
      +.15*max(abs(x)-3.65,0)+.022*max(-z-3,0);
  }
  const sides={side:T.DoubleSide,vertexColors:true};
  const timber=batch(scene,new T.MeshPhongMaterial({...sides,map:maps.bark,bumpMap:maps.bark,
    bumpScale:.092,specular:0x1c2a27,shininess:18}));
  const leaves=batch(scene,new T.MeshPhongMaterial({...sides,map:maps.fern,alphaTest:.47,
    specularMap:maps.fern,specular:0x284347,shininess:16}));
  const canopy=batch(scene,new T.MeshLambertMaterial({...sides,map:maps.spray,alphaTest:.36}));
  const blades=batch(scene,new T.MeshLambertMaterial(sides));
  const drapes=[];
  const rock=batch(scene,new T.MeshPhongMaterial({...sides,map:maps.mottled,bumpMap:maps.mottled,
    bumpScale:.081,specular:0x2a3739,shininess:22,flatShading:true}));
  const soil=batch(scene,new T.MeshPhongMaterial({...sides,map:maps.floor,bumpMap:maps.floor,
    specularMap:maps.wet,specular:0x415358,shininess:19,bumpScale:.13}));

  const shadows=[];
  const vec=T.Vector3;
  // Sweep a tapering, irregular tube along a spine. Transport the normal so
  // bark and ridges follow a curved root even when it runs along the ground.
  function limb(path,radius,segments=8,sides=7,tint=0xb9c6c3,shade=.76){
    const spine=new T.CatmullRomCurve3(path.map(q=>new vec(...q)));
    const basis=spine.computeFrenetFrames(segments,false);
    const seed=rand()*6.28,offset=rand()*1.7;
    const ridges=Array.from({length:sides},()=>.89+rand()*.21);
    let prev,length=0,last;
    const scale=max(.45,min(2,radius[0]*2.65));
    for(let j=0;j<=segments;j++){
      const t=j/segments;
      const p=spine.getPointAt(t);
      const u=t*(radius.length-1),k=min(Math.floor(u),radius.length-2);
      const r=radius[k]+(u-k)*(radius[k+1]-radius[k]);
      if(last)length+=last.distanceTo(p);
      last=p;
      const row=[];
      for(let i=0;i<=sides;i++){
        const a=i*tau/sides;
        const f=r*ridges[i%sides]*(1+.075*sin(seed+3*a+j*.75));
        const pt=p.clone().addScaledVector(basis.normals[j],f*cos(a))
          .addScaledVector(basis.binormals[j],f*sin(a));
        const moss=n(pt.x*1.7,pt.y+pt.z*.82);
        const color=pt.y<.46&&moss>.43?0x75963e:tint;
        const ao=shade*(.45+.56*clamp((pt.y+.04)*3))*(.81+.27*sin(a*5+seed+j*.18));
        row.push(timber.point(pt.x,pt.y,pt.z,i/sides*(sides>=12?2:1),offset+length/scale,color,ao));
      }
      if(prev)timber.strip(prev,row);
      prev=row;
    }
  }
  function spray(x,y,z,r,angle){
    const co=cos(angle)*r,si=sin(angle)*r;
    const shade=.23+.19*rand();
    const hue=rand()<.22?0x99a687:0x6a9196;
    const top=[canopy.point(x-co,y,z-si,0,1,hue,shade),canopy.point(x+co,y,z+si,1,1,hue,shade)];
    const skew=(rand()-.5)*r*.77;
    const bottom=[canopy.point(x-co+skew,y-r*1.81,z-si+.16,0,0,hue,shade*1.28),
      canopy.point(x+co+skew,y-r*1.63,z+si+.12,1,0,hue,shade*1.58)];
    canopy.strip(top,bottom);
  }
  function trunk(x,z,r,major){
    const y=terrain(x,z),dx=rand()-.5,dz=rand()-.5;
    const base=major ? .56 : .69;
    limb([[x,y-.35,z],[x+.03,y+.32,z],[x-dx*.27,y+1.6,z],[x+dx,y+4.4,z+dz],
      [x+dx*3,11,z+dz*2]],[r*1.47,r*.95,r*.86,r*.72,r*.65,r*.54],major?22:8,major?21:8,0xb6c1bd,base);
    shadows.push([x,z,r*2.8+.41]);
    if(!major){
      if(abs(x)>5)spray(x,y+3.1+rand()*5.4,z,1.14+rand()*.96,rand()-.5);
      return;
    }
    for(let i=0;i<13;i++){
      const a=(i+rand()*.36)*tau/13, co=cos(a),si=sin(a);
      const len=r*(1.85+1.8*rand()),w=r*(.17+.28*rand());
      const point=(d,up,turn)=>[x+co*d+si*turn,terrain(x+co*d+si*turn,z+si*d-co*turn)+up,z+si*d-co*turn];
      const bend=(rand()-.5)*.66;
      const path=[[x+co*r*.57,y+r*(1.44+rand()*1.22),z+si*r*.57],
        [x+co*r*.95,y+r*.73,z+si*r*.95],point(len*.55,r*.15,bend),point(len*.79,.04,bend*.56),
        point(len,-.088,-bend*.5)];
      limb(path,[w*.36,w,w*.69,w*.32,.014],10,8,0xd3c5a5,.89);
      for(const q of path.slice(1))shadows.push([q[0],q[2],w*1.68+.21]);
    }
    for(let j=0;j<5;j++){
      const u=(x>0?-1:1)*(j>2?-1:1)*(.42+rand()*.42)*abs(x);
      const yy=3.27+rand()*(j?2.6:.31);
      const upswing=.12+rand()*.88;
      const l=z+.57-rand()*1.4;
      const path=[[x+dx*.53,yy,z+dz*.4],[x+u*.37,yy+upswing*.6,l],[x+u*.56,yy+upswing*.63+rand()*.23,l+.04],
        [x+u*.75,yy+upswing*.74,l-.12],[x+u,yy+upswing*1.45,l-.16]];
      limb(path,[r*.34,r*.18,r*.16,.056,.008],12,7);
      limb([path[2],[x+u*.73,yy+upswing*1.2,l+.18],
        [x+u*.81,yy+upswing*1.34,l+.28]],[r*.1,r*.057,.007],4,5);
      for(let k=1;k<5;k++){
        const [px,py,pz]=path[k];
        spray(px,py+.12,pz,.31+rand()*.49,rand()-.5);
        if(k===1)spray(px,py+.13,pz-.26,.43+rand()*.59,rand()-.5);
        if(k===1&&py<5.02&&abs(px)>1.24)drapes.push(path[k]);
      }
    }
  }
  for(const [x,z,r] of [[-3.85,-.22,.71],[3.57,.14,.62],[-3.14,-3.98,.49],[4.62,-4.88,.75],
    [2.67,-6.32,.32],[-6.84,-5.7,.67],[-4.75,-1.28,.25],[6.88,-1.7,.42]]){
    trunk(x,z,r,true);
  }
  for(let i=0;i<60;i++){
    const x=(i%2?1:-1)*(2.72+rand()*10),z=-6.1-rand()*11.3;
    trunk(x,z,rand()**1.5*.34+.066,false);
  }

  // Rounded fieldstones. The upper faces catch water and carry moss.
  function stone(x,z,r){
    const y=terrain(x,z),ratio=.47+rand()*.65,big=r>.25;
    const rows=big?6:3,cols=big?11:6;
    let prev;
    for(let j=0;j<=rows;j++){
      const angle=j===rows?PI/2:(j/rows-.36)*PI*.78;
      const top=sin(angle);
      const row=[];
      for(let i=0;i<=cols;i++){
        const a=(i%cols)*tau/cols;
        const w=r*cos(angle)*(.85+.26*n(x*3+i%cols,z+j));
        const dx=w*cos(a),dz=w*sin(a)*.74;
        const dy=r*(j===rows?1:top*(.82+n(z+i%cols,x)*.27))*ratio;
        const paint=top>.7&&big?(rand()>.24?0x516832:0x34472d):0x535e66;
        row.push(rock.point(x+dx,y+dy,z+dz,dx*.91+x,dy+dz*.86+z,paint,.4+.61*max(0,top)));
      }
      if(prev)rock.strip(prev,row);
      prev=row;
    }
    if(r>.14)shadows.push([x,z,r*1.61]);
  }
  for(const [x,z,r] of [[-2.67,.85,.58],[2.65,-1.6,.59],[3.16,1.06,.53],[-3.65,-1.96,.73],[3.84,-3.34,.83],
    [-1.83,-4,.42],[1.82,-2.16,.33],[-5.44,-2,.68]]){
    stone(x,z,r);
    for(let j=0;j<8;j++){
      const a=rand()*tau;
      stone(x+cos(a)*r,z+sin(a)*r,.14+rand()*.27);
    }
  }
  for(let i=0;i<218;i++){
    const z=2.85-rand()*10;
    const x=(rand()>.5?1:-1)*(1.26+rand()*4.83);
    stone(x,z,.035+rand()**3*.17);
  }

  // Dappled light and contact shadows are baked into the clearing mesh.
  for(let row=0,prev;row<=89;row++){
    const current=[];
    const z=6.9-24.8*(row/89)**1.42;
    for(let col=0;col<=82;col++){
      const x=col/82*2-1;
      const px=10.6*x*(.42+.58*abs(x));
      let ao=1;
      for(const [u,v,r] of shadows){
        const d=((px-u)**2+(z-v)**2)/(r*r);
        if(d<1.6)ao*=.28+.72*clamp((d-.04)*.84);
      }
      const openings=n(px*.6,z*.6)*.69+n(px*1.49,z*1.54)*.35;
      const level=(.39+openings**1.9*.84)*(.25+.75*clamp((4-abs(px))*.54));
      const uvU=px*.217+.038*n(px,z),uvV=z*.217+.038*n(px*.7,z*.9);
      current.push(soil.point(px,terrain(px,z),z,uvU,uvV,0xb1c9c4,ao*level));
    }
    if(prev)soil.strip(prev,current);
    prev=current;
  }

  function fern(x,z,r){
    const y=terrain(x,z)-.053;
    const count=8+Math.floor(rand()*5);
    for(let i=0;i<count;i++){
      const a=i*tau/count+rand()*.55;
      const co=cos(a),si=sin(a);
      const len=r*(.58+rand()*.56),height=(.38+rand()*.61)*r;
      const width=r*(.067+rand()*.059);
      let prev;
      for(let j=0;j<=4;j++){
        const t=j/4,d=len*t*t*.41+len*t*.59;
        const up=height*(t*.45+.54*sin(t*PI*.93));
        const u=x+d*co,v=z+d*si;
        const row=[-1,1].map(side=>leaves.point(u+width*si*side,y+up+side*width*t*.27,
          v-width*co*side,.5+side*.5,t,0x719fbb,.19+t*.86));
        if(prev)leaves.strip(prev,row);
        prev=row;
      }
    }
  }
  for(const [x,z,r] of [[-2.27,1.67,.66],[2.67,1.89,1.04],[1.68,2.38,.54],[-1.95,-.74,.65],
    [2.4,.15,.68],[-3.13,.69,1.24],[3.1,-.77,1.08],[-2.65,-2.16,.89]])fern(x,z,r);
  for(let i=0;i<97;i++){
    const x=(1.68+rand()*5.4)*(i%2?1:-1),z=2-rand()*12.2;
    fern(x,z,.37+.86*rand());
  }
  function grass(x,z,r){
    const y=terrain(x,z)-.037;
    for(let j=0;j<12;j++){
      const angle=tau*rand(),q=cos(angle),p=sin(angle);
      const h=(.3+rand()*.77)*r,w=h*.033,dx=x+r*q*.29,dz=z+r*p*.29;
      const k=.48+rand()*.42;
      const tint=rand()<.11?0x98804e:0x426638;
      const i=blades.point(dx-w*p,y,dz+w*q,0,0,tint,.19);
      blades.point(dx+w*p,y,dz-w*q,1,0,tint,.19);
      blades.point(dx-w*p+h*.23*q,y+h*.63,dz+w*q+h*.23*p,0,.6,tint,k);
      blades.point(dx+w*p+h*.23*q,y+h*.63,dz-w*q+h*.23*p,1,.6,tint,k);
      blades.point(dx+h*.58*q,y+h,dz+h*.58*p,.5,1,0x698a46,k);
      blades.index.push(i,i+1,i+2,i+1,i+3,i+2,i+2,i+3,i+4);
    }
  }
  for(let j=0;j<322;j++){
    const z=3.1-rand()*10;
    const x=(1.28+rand()*4)*(j%2?1:-1);
    grass(x,z,.14+rand()*.29);
  }
  for(let i=0;i<210;i++){
    const x=(rand()-.5)*8,z=3.2-rand()*7;
    const y=terrain(x,z)+.017;
    const size=.022+rand()*.047,a=rand()*tau;
    const u=size*cos(a),v=size*sin(a),h=rand()*.017;
    const tint=rand()>.42?0x673817:0x785435;
    const j=blades.point(x+u,y+.007,z+v,0,0,tint,.65);
    blades.point(x-.51*v,y,z+.51*u,1,0,tint,.42);
    blades.point(x-u,y+h,z-v,1,1,tint,.69);
    blades.point(x+.33*v,y+.004,z-.33*u,0,1,tint,.53);
    blades.index.push(j,j+1,j+2,j,j+2,j+3);
  }
  // Fine strands of lichen drape from the lower branches.
  for(const [x,y,z] of drapes){
    for(let i=0;i<8;i++){
      const start=x+rand()*.18-.09,l=.5+rand()*1.08,sway=.1*rand();
      const h=7;
      let prev;
      for(let j=0;j<=h;j++){
        const t=j/h, width=.006+rand()*.012*(1-t);
        const u=start+t*sway+sin(j*3.1+i)*.021;
        const row=[-1,1].map(s=>blades.point(u+s*width,y+.03-t*l,z+.073,0,0,0x354229,.61+t*.38));
        if(prev)blades.strip(prev,row);
        if(j>0&&j<h){
          const end=blades.point(u+rand()*.14-.07,y-t*l-.15,z+.056,0,0,0x5a7246,.42);
          blades.index.push(row[0],end,row[1]);
        }
        prev=row;
      }
    }
  }
  // Set off the wet path against irregular tufts and fallen twigs.
  for(const [x,z,r] of [[-1.6,2.52,.68],[2.14,2.82,.81],[1.24,2.65,.43],[-1.28,3.54,.8],
    [2.78,4.14,.91],[4.82,.48,1.66],[-4.8,1,1.6],[-5.74,-.45,1.4],[5.91,-.76,1.54]]){
    fern(x,z,r);
    for(let j=0;j<7;j++)grass(x+rand()*.53-.25,z+rand()*.39-.21,.17+rand()*.15);
  }
  for(let i=0;i<22;i++){
    const x=(i%2?1:-1)*(.64+rand()*2.49),z=3.24-rand()*6.18;
    const a=rand()-.5,b=rand()-.5;
    const path=[0,.47,.77,1].map(t=>{
      const u=x+t*a,v=z+t*b+rand()*.08;
      return [u,terrain(u,v)+.016,v];
    });
    limb(path,[.02,.014,.006,.003],5,4,0xc0ad94,.97);
  }
  for(const geometry of [soil,timber,rock,leaves,blades,canopy])geometry.finish();

  const clouds=[];
  for(const [x,y,z,w,h,opacity] of [[0,2.1,-12,24,5.3,.18],[.31,1.21,-6,9,2.35,.19],
    [-2,.45,-2.81,6,1.57,.14],[2,.45,-2.08,7,1.23,.16],[-1,.31,-1.7,5,.88,.12]]){
    clouds.push({mesh:billboard(maps.vapor,x,y,z,w,h,opacity),x,y});
  }
  for(const [x,y,z,w,h,opacity] of [[-.95,3.8,-7,4.2,12,.18],[.03,3.1,-5.7,.58,9,.11],
    [-1.52,2.03,-1.1,1.52,8,.146],[-1.39,2.98,-.84,.32,9,.083],[2.1,2.37,-3,.74,8,.081],
    [-2.4,2.12,.85,1.24,6.6,.096],[2.26,1.92,-.42,.82,8,.116]]){
    const shaft=billboard(maps.beam,x,y,z,w,h,opacity);
    shaft.rotation.z=.87;
  }

  const glow=texture(64,64,c=>{
    const g=c.createRadialGradient(32,32,0,32,32,32);
    for(const [p,value] of [[0,'#ffffff'],[.049,'#fffddf'],[.072,'#ffe5a0'],[.16,'#ffb8426a'],
      [.36,'#ff932933'],[.76,'#ff85120a'],[1,'#ff791500']])g.addColorStop(p,value);
    c.fillStyle=g;c.fillRect(0,0,64,64);
  });
  const spots=[];
  for(let i=0;i<78;i++){
    const x=(rand()-.5)*12;
    const z=2.21-rand()*10;
    spots.push({x,y:.16+rand()**1.83*3.4,z,rate:.47+rand()*.55});
  }
  const geo=new T.BufferGeometry();
  const pos=new Float32Array(spots.length*3);
  const color=new Float32Array(pos.length);
  geo.setAttribute('position',new T.BufferAttribute(pos,3));
  geo.setAttribute('color',new T.BufferAttribute(color,3));
  const motes=new T.Points(geo,new T.PointsMaterial({map:glow,vertexColors:true,
    transparent:true,blending:T.AdditiveBlending,size:.48,depthWrite:false,opacity:.91,fog:false}));
  motes.frustumCulled=false;scene.add(motes);
  function animate(t){
    for(const {mesh,x,y} of clouds){
      mesh.position.x=x+sin(t*.19+y*11)*.87;
      mesh.position.y=y+.057*sin(t*.4+x);
    }
    for(let i=0;i<spots.length;i++){
      const {x,y,z,rate}=spots[i],a=t*rate+i*7.7;
      const j=i*3;
      pos[j]=x+.31*sin(a)+.11*sin(a*2.7);
      pos[j+1]=y+.14*cos(a*1.68);
      pos[j+2]=z+.26*sin(a*1.92);
      const v=.015+(.5+.5*sin(a*1.9))**2*1.6;
      color[j]=v;color[j+1]=v*.75;color[j+2]=v*.26;
    }
    geo.attributes.position.needsUpdate=geo.attributes.color.needsUpdate=true;
  }
  animate(0);
  return {animate,ready:maps.ready};
}
