import * as T from '../face-racing/vendor/three.module.min.js';

const vector = () => new T.Vector3();
const up = new T.Vector3(0,1,0);
const thumb = [15.5,13.9,11.8], finger = [11.9,10.6,9.3];
const finish = (color,specular,shininess) => new T.MeshPhongMaterial({color,specular,shininess});

// Camera-space millimetres. Keep all geometry on the GPU and update the
// instances only when a new set of 21 joint positions arrives.
export function gauntlet() {
  const group = new T.Group();
  group.name = 'Articulated gauntlet';
  const sleeve = cuff(group);
  const sphere = new T.SphereGeometry(1,14,10);
  const cylinder = new T.CylinderGeometry(1,1,1,14);
  const batches = [];
  function batch(geometry,material,count) {
    const mesh = new T.InstancedMesh(geometry,material,count);
    mesh.count = 0;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.frustumCulled = false;
    group.add(mesh);
    batches.push(mesh);
    return mesh;
  }
  function parts(material,balls,bars) {
    return {
      balls:balls && batch(sphere,material,balls),
      bars:bars && batch(cylinder,material,bars)
    };
  }
  const hide = parts(finish(0x4a271b,0x151211,14),72,36);
  const burnish = parts(finish(0x6a3923,0x181618,17),16,5);
  const seam = parts(finish(0x20161a,0x202126,28),0,5);
  const plate = parts(finish(0x324961,0x617da6,55),40,20);
  const bright = parts(finish(0x6e8aa7,0xa6b9de,70),5,5);
  const gold = parts(finish(0xdf9e41,0xffdba0,66),15,11);
  const bronze = parts(finish(0x946028,0xbc8e48,46),0,4);
  const matrix = new T.Matrix4(), spin = new T.Quaternion();
  const mid = vector(), direction = vector(), size = vector();
  function dot(p,r,{balls}) {
    matrix.makeScale(r,r,r).setPosition(p);
    balls.setMatrixAt(balls.count++,matrix);
  }
  function rod(p,q,r,{bars}) {
    mid.lerpVectors(p,q,.5);
    direction.subVectors(q,p);
    size.set(r,Math.max(.001,direction.length()),r);
    spin.setFromUnitVectors(up,direction.normalize());
    matrix.compose(mid,spin,size);
    bars.setMatrixAt(bars.count++,matrix);
  }
  function bone(p,q,r,material) {
    rod(p,q,r,material);
    dot(p,r,material);
    dot(q,r,material);
  }

  const across = vector(), along = vector(), lateral = vector();
  const a = vector(), b = vector(), c = vector(), d = vector(), e = vector();
  function radial(result,p,origin) {
    result.subVectors(p,origin);
    result.addScaledVector(along,-result.dot(along)).normalize();
  }
  function update(joints,rotation,origin,shell) {
    for (const mesh of batches) mesh.count = 0;
    across.set(1,0,0).applyQuaternion(rotation);
    along.copy(up).applyQuaternion(rotation);
    lateral.set(0,0,1).applyQuaternion(rotation).lerp(across,-.12).normalize();
    const wrist = joints[0];
    // The four metacarpals converge at the wrist. Their raised ridges
    // follow the individual knuckles as the fingers flex around the hilt.
    for (let i=0;i<4;i++) {
      const joint = joints[5+4*i];
      a.copy(wrist).addScaledVector(along,(1.5-i)*10).lerp(joint,.16);
      b.lerpVectors(joint,a,.54).addScaledVector(across,3);
      bone(joint,b,12.9,hide);
      bone(b,a,15,hide);
      if (i<3) bone(b,c.lerpVectors(joints[9+4*i],wrist,.52),13.5,hide);
      c.copy(joint).addScaledVector(across,3.8);
      b.addScaledVector(across,5);
      a.addScaledVector(across,3);
      bone(c,b,12.7,plate);
      bone(b,a,12.1,plate);
      c.addScaledVector(across,12.2);
      b.addScaledVector(across,12.7);
      a.addScaledVector(across,12);
      rod(c,b,1.1,gold);
      rod(b,a,1.12,bronze);
      dot(c,2.28,gold);
      dot(a,2.18,gold);
    }
    // Palm, heel and the two brass-edged scales over the thumb base.
    a.lerpVectors(joints[1],joints[5],.53).addScaledVector(across,7).addScaledVector(along,6);
    bone(a,joints[1],13,hide);
    bone(a,joints[5],14,hide);
    a.lerpVectors(wrist,joints[20],.46);
    bone(a,wrist,15,hide);
    bone(a,joints[20],11.7,hide);
    dot(wrist,20,hide);
    bone(wrist,joints[1],18,hide);
    bone(a.lerpVectors(wrist,joints[9],.33),joints[1],17,hide);
    for (let y=-5;y<=5;y+=10) {
      a.lerpVectors(wrist,joints[1],.28).addScaledVector(lateral,11).addScaledVector(along,y);
      b.lerpVectors(joints[1],joints[2],.42).addScaledVector(lateral,8).addScaledVector(along,y);
      bone(a,b,9,plate);
      a.addScaledVector(lateral,8.7);
      b.addScaledVector(lateral,8.7);
      rod(a,b,.8,gold);
      dot(b,1.8,gold);
    }
    // Face each phalanx plate outwards from the actual sword axis.
    for (let i=0;i<5;i++) for (let j=0;j<3;j++) {
      const k = 1+4*i+j, p = joints[k], q = joints[k+1];
      const r = i===0 ? thumb[j] : finger[j]*(i===4 ? .9 : 1);
      bone(p,q,r,j===2 ? burnish : hide);
      radial(a,p,origin);
      radial(b,q,origin);
      c.lerpVectors(p,q,.07).addScaledVector(a,r*.48);
      d.lerpVectors(q,p,.20).addScaledVector(b,r*.46);
      bone(c,d,r*.78,j===2 ? hide : plate);
      rod(e.lerpVectors(d,c,.08),d,r*.815,j===0 ? gold : j===1 ? bright : seam);
      dot(c.addScaledVector(a,r*.765),j===0 ? 1.95 : 1.55,j===0 ? gold : j===1 ? bright : burnish);
    }
    for (const mesh of batches) mesh.instanceMatrix.needsUpdate = true;
    sleeve(shell);
  }
  return {group,update};
}

// The 55 cross sections have independent radii and centres. Group all the
// narrow trim bands by material and skip the leather hidden under the steel.
function cuff(group) {
  const sides = 32;
  const cos = [], sin = [];
  for (let k=0;k<sides;k++) {
    cos.push(Math.cos(k*2*Math.PI/sides));
    sin.push(Math.sin(k*2*Math.PI/sides));
  }
  function layer(material,bands) {
    const rings = [], index = [];
    for (const [start,end,scale] of bands) {
      const steps = Math.ceil(end-start);
      for (let j=0;j<=steps;j++) {
        const t = start+(end-start)*j/steps, i = Math.min(53,Math.floor(t));
        const base = rings.length*sides;
        rings.push({i,mix:t-i,scale,taper:T.MathUtils.smoothstep(t,2,12)});
        if (j===steps) continue;
        for (let k=0;k<sides;k++) {
          const a = base+k, b = base+(k+1)%sides;
          index.push(a,b,a+sides,b,b+sides,a+sides);
        }
      }
    }
    const geo = new T.BufferGeometry();
    const attr = () => new T.BufferAttribute(new Float32Array(rings.length*sides*3),3).setUsage(T.DynamicDrawUsage);
    const position = attr();
    geo.setIndex(index);
    geo.setAttribute('position',position);
    geo.setAttribute('normal',attr());
    material.side = T.DoubleSide;
    const mesh = new T.Mesh(geo,material);
    mesh.frustumCulled = false;
    group.add(mesh);
    return rows => {
      let n = 0;
      for (const {i,mix,scale,taper} of rings) {
        const a = rows[i], b = rows[i+1];
        const x = T.MathUtils.lerp(a[0],b[0],mix), y = T.MathUtils.lerp(a[1],b[1],mix);
        const z = T.MathUtils.lerp(a[2],b[2],mix), r = T.MathUtils.lerp(a[3],b[3],mix);
        const theta = T.MathUtils.lerp(a[4],b[4],mix);
        const dx = Math.cos(theta)*r*scale, dy = Math.sin(theta)*r*scale;
        const thickness = r*scale*(.48+.31*taper);
        for (let k=0;k<sides;k++) {
          // Compensate for perspective so both edges track the measured outline.
          const depth = z+thickness*sin[k]-(1-taper)*r*.61;
          position.setXYZ(n++,(x+dx*cos[k])*depth/z,(y+dy*cos[k])*depth/z,depth);
        }
      }
      position.needsUpdate = true;
      geo.computeVertexNormals();
    };
  }
  const layers = [
    layer(finish(0x33211e,0x252326,22),[[0,15,1]]),
    layer(finish(0x283e59,0x7890b4,75),[[14,54,1.012]]),
    layer(finish(0xde9f46,0xffdea6,64),[[13.45,14.4,1.028],[15.1,15.28,1.024],[23.6,24,1.022],[25,25.3,1.024]]),
    layer(finish(0x132033,0x455679,55),[[11,11.6,1.016],[12.1,12.7,1.016],[14.55,14.88,1.022],[24,25,1.025]])
  ];
  return rows => { for (const update of layers) update(rows); };
}
