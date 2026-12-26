import * as T from '../face-racing/vendor/three.module.min.js';

const tau=Math.PI*2;
function bannerTexture() {
  const c=document.createElement('canvas');
  c.width=256; c.height=640;
  const g=c.getContext('2d');
  const bg=g.createLinearGradient(0,0,0,640);
  bg.addColorStop(0,'#651a1c'); bg.addColorStop(.4,'#b52e22'); bg.addColorStop(1,'#651217');
  g.fillStyle=bg;
  g.beginPath();
  g.moveTo(0,0); g.lineTo(256,0); g.lineTo(256,523); g.lineTo(128,639); g.lineTo(0,523); g.closePath();
  g.clip();
  g.fillRect(0,0,256,640);
  for(let i=0;i<256;i+=3) {
    g.fillStyle=i%2?'#ffffff0d':'#14050318';
    g.fillRect(i,0,1,640);
  }
  g.fillStyle=g.strokeStyle='#ffcb6b';
  for(const inset of [12,22]) {
    g.lineWidth=inset===12?5:1.6;
    g.beginPath(); g.moveTo(inset,0); g.lineTo(inset,513);
    g.lineTo(128,620-inset); g.lineTo(256-inset,513); g.lineTo(256-inset,0); g.stroke();
  }
  g.translate(128,235);
  g.lineWidth=4;
  g.beginPath();g.arc(0,0,64,0,tau);g.stroke();
  for(let i=0;i<16;i++){
    const r=i%8===0 ? 181 : i%2===0 ? 96 : 59;
    g.beginPath();g.moveTo(-10,30);g.lineTo(0,r);g.lineTo(10,30);g.fill();
    g.rotate(tau/16);
  }
  g.beginPath();g.arc(0,0,22,0,tau);g.fill();
  const map=new T.CanvasTexture(c);
  map.colorSpace=T.SRGBColorSpace;
  return map;
}

// One instanced mesh per course of masonry. Inset the bevel in metres so
// the joints on the paving, caps and wall stones all have the same width.
function block(w,h,d) {
  const geo=new T.BoxGeometry(w,h,d,3,3,3), a=geo.attributes;
  const p=new T.Vector3(), core=new T.Vector3(), half=[w/2,h/2,d/2];
  const r=Math.min(w,h,d)*.11;
  for(let i=0;i<a.position.count;i++) {
    p.fromBufferAttribute(a.position,i);
    for(let k=0;k<3;k++){
      const n=p.getComponent(k), end=half[k];
      const c=Math.sign(n)*(end-r);
      core.setComponent(k,c);
      if(Math.abs(n)<end*.84) p.setComponent(k,c);
    }
    const normal=p.sub(core).normalize();
    a.normal.setXYZ(i,...normal);
    p.multiplyScalar(r).add(core);
    a.position.setXYZ(i,...p);
    const face=i/(a.position.count/6);
    const [u,v]=face<2?[p.z,p.y]:face<4?[p.x,p.z]:[p.x,p.y];
    a.uv.setXY(i,u*.65+.5,v*.65+.5);
  }
  return geo;
}

export function courtyard(renderer) {
  const scene=new T.Scene(), camera=new T.PerspectiveCamera(56,1,.1,65);
  const loader=new T.TextureLoader();
  const sky=loader.load('./citadel.webp');
  sky.colorSpace=T.SRGBColorSpace;
  scene.background=sky;
  const rock=loader.load('./stone.webp');
  rock.colorSpace=T.SRGBColorSpace;
  rock.wrapS=rock.wrapT=T.RepeatWrapping;
  rock.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
  const stone=new T.MeshPhongMaterial({map:rock,bumpMap:rock,bumpScale:.21,specular:0x151210,shininess:12});
  const light=new T.DirectionalLight(0xffdfaa,3.2);
  light.position.set(-7,6,-10);
  light.target.position.set(1,0,-4);
  light.castShadow=true;
  Object.assign(light.shadow.camera,{left:-10,right:10,bottom:-7,top:7,near:.1,far:28});
  light.shadow.mapSize.set(1024,1024);
  light.shadow.normalBias=.018;
  light.shadow.bias=-.0002;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  scene.add(light,light.target,new T.HemisphereLight(0xd0e3ff,0xd8bcab,1.53));
  const stoneColors=[0x999597,0xaba9b1,0xc0b8b2,0xa69e9b,0xbbb5b4,0xc3bdb5];
  let seed=482;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const matrix=new T.Matrix4(), tint=new T.Color();
  function course(w,h,d,places,shade=1) {
    const mesh=new T.InstancedMesh(block(w,h,d),stone,places.length);
    places.forEach(([x,y,z,turn=0],i)=>{
      matrix.makeRotationY(turn+(rand()-.5)*.021).setPosition(x,y,z);
      mesh.setMatrixAt(i,matrix);
      mesh.setColorAt(i,tint.setHex(stoneColors[Math.floor(rand()*stoneColors.length)]).multiplyScalar(shade));
    });
    mesh.receiveShadow=mesh.castShadow=true;
    scene.add(mesh);
  }
  const floor=[], wall=[], coping=[], merlons=[];
  for(let i=-13;i<=13;i++) {
    for(let j=0;j<10;j++) floor.push([i*1.14+(j%2)*.57,-.101+rand()*.009,-.47-j*.82,rand()<.5?0:Math.PI]);
    for(let j=0;j<3;j++) wall.push([i*1.16+j%2*.58,j*.26+.13,-7.55]);
    coping.push([i*1.16,.86,-7.55]);
    if(i%2!==0 && Math.abs(i)>1) merlons.push([i*1.16,1.25,-7.55]);
  }
  const ground=new T.Mesh(new T.BoxGeometry(32,.1,9),new T.MeshBasicMaterial({color:0x332a28}));
  ground.position.set(0,-.087,-4.5);
  scene.add(ground);
  course(1.134,.19,.816,floor);
  course(1.15,.258,.64,wall,.85);
  course(1.152,.18,.81,coping,1.2);
  course(1.08,.61,.66,merlons);
  course(1.14,.135,.78,merlons.map(([x,y,z])=>[x,y+.32,z]),1.2);

  const poles=[], feet=[], tops=[], cloths=[];
  const iron=new T.MeshPhongMaterial({color:0x322827});
  const gilt=new T.MeshPhongMaterial({color:0xcf893b,specular:0xffe6a3});
  const fabric=new T.MeshPhongMaterial({map:bannerTexture(),side:T.DoubleSide,alphaTest:.5});
  function post(x,y,z,r,h,paint,bar=false){
    const piece=new T.Mesh(new T.CylinderGeometry(r*.83,r,h,12),paint);
    piece.position.set(x,y,z);
    if(bar) piece.rotation.z=Math.PI/2;
    piece.castShadow=true;
    scene.add(piece);
  }
  for(const side of [-1,1]){
    const x=side*4.85,z=-6.66;
    for(let i=0;i<5;i++) poles.push([x,.17+.34*i,z]);
    feet.push([x,.15,z]);
    tops.push([x,1.74,z]);
    post(x,3.28,z,.051,3.1,iron);
    post(x,4.52,z,.041,1.58,gilt,true);
    post(x,4.9,z,.092,.35,gilt);
    const geo=new T.PlaneGeometry(1.19,2.54,16,24);
    const flag=new T.Mesh(geo,fabric);
    flag.position.set(x,3.24,z+.19);
    scene.add(flag);
    cloths.push({geo,side});
  }
  course(.83,.335,.83,poles);
  course(1.09,.31,1.09,feet,.75);
  course(1.02,.205,1.02,tops,1.25);
  // Leaves caught on the terrace and a handful drifting past the parapet.
  const leafGeo=new T.OctahedronGeometry(.056);
  const leaves=new T.InstancedMesh(leafGeo,new T.MeshLambertMaterial(),124);
  const dust=[];
  const obj=new T.Object3D();
  for(let i=0;i<leaves.count;i++) {
    const fly=i<30;
    const x=rand()*18-9, z=-2-rand()*5;
    obj.position.set(x,.012,z);
    obj.rotation.set(rand()*.18,rand()*tau,rand()*.15);
    obj.scale.set(.55+rand()*.55,.14,.4+rand()*.22);
    obj.updateMatrix();
    leaves.setMatrixAt(i,obj.matrix);
    leaves.setColorAt(i,tint.setHex([0xe5a239,0xbf531d,0xf5c147,0x9c3e13][i%4]));
    if(fly) dust.push({x,y:rand()*8,z});
  }
  leaves.frustumCulled=false;
  scene.add(leaves);
  function resize(aspect) {
    camera.aspect=aspect;
    camera.fov=aspect<1?68:56;
    camera.updateProjectionMatrix();
    const u=Math.min(1,aspect/1.7778), v=Math.min(1,1.7778/aspect);
    sky.repeat.set(u,v);
    sky.offset.set((1-u)*.424,1-v);
  }
  function draw(t) {
    for(const {geo,side} of cloths) {
      const {position,uv}=geo.attributes;
      for(let i=0;i<position.count;i++){
        const u=uv.getX(i), drop=1-uv.getY(i);
        position.setZ(i,drop*.08*Math.sin(u*6+drop*7-t*2+side)+.035*Math.cos(u*22-drop*3+t));
        position.setX(i,(u-.5)*1.19+drop*drop*(.28+Math.sin(drop*7-t*2+side)*.14));
      }
      position.needsUpdate=true;
      geo.computeVertexNormals();
    }
    dust.forEach(({x,y,z},i)=>{
      obj.position.set((x+9+t*.72)%18-9,8-(y+t*.51)%8,z+Math.sin(t+i)*.37);
      obj.rotation.set(i+t*2,t+i,t*1.4);
      obj.scale.set(.78,.08,.37);
      obj.updateMatrix();
      leaves.setMatrixAt(i,obj.matrix);
    });
    leaves.instanceMatrix.needsUpdate=true;
    camera.position.set(.015*Math.cos(t*.75),1.65+.008*Math.sin(t*1.7),0);
    camera.rotation.x=-.042;
    renderer.render(scene,camera);
  }
  return {resize,draw};
}
