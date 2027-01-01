// The browser and the room build the same terrain and collision grid from one seed.
export const LIMIT = 157, TAU = Math.PI * 2;
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const dist = (a,b) => Math.hypot(a.x-b.x, a.z-b.z);
export const bearing = (a,b) => Math.atan2(b.x-a.x, a.z-b.z);
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export function random(seed) {
  return () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
}
export const sites = [
  [0,0,'Цитадель'], [-74,-77,'Бастион'], [58,-100,'Мельница'],
  [103,-9,'Застава'], [70,80,'Рудник'], [-36,105,'Пристань'],
  [-101,29,'Дубрава'], [2,-54,'Рынок'], [24,48,'Часовня']
];
export function ground(x,z) {
  return 3.8*Math.sin(.046*x)*Math.sin(.039*z) + 1.8*Math.cos(.067*z+.031*x)
    + .56*Math.sin(.105*x-.084*z) + 2.3*Math.cos(.022*x+.024*z);
}
export function build(seed) {
  const rand = random(seed), objects=[], grid=new Map(), loot=[];
  function add(type,x,z,r,h,variant=0) {
    const o={type,x,z,r,h,variant,y:ground(x,z)};
    objects.push(o);
    for(let i=Math.floor((x-r-1)/8);i<=Math.floor((x+r+1)/8);i++)
      for(let j=Math.floor((z-r-1)/8);j<=Math.floor((z+r+1)/8);j++){
        const key=i+128*j;
        if(!grid.has(key)) grid.set(key,[]);
        grid.get(key).push(o);
      }
  }
  const near=(x,z)=>grid.get(Math.floor(x/8)+128*Math.floor(z/8)) || [];
  const clear=(x,z,r=.8)=>!near(x,z).some(o=>Math.hypot(o.x-x,o.z-z)<o.r+r);
  function open(x,z) {
    for(let i=0;i<140;i++) {
      const d=Math.sqrt(i)*1.3, a=i*2.4;
      const X=x+d*Math.sin(a), Z=z+d*Math.cos(a);
      if(Math.hypot(X,Z)<LIMIT-1 && clear(X,Z)) return {x:X,z:Z};
    }
    return {x:0,z:0};
  }
  for(const [i,[x,z]] of sites.entries()){
    if(i===0 || i===1){
      for(const s of [-1,1]) for(const q of [-1,1]){
        const d=i?10:17;
        add('tower',x+d*s,z+d*q,3.8,i?11:16,(s===q?1:0));
        for(let l=5;l<d-2;l+=2){
          add('wall',x+d*s,z+l*q,1.22,5);
          add('wall',x+l*q,z+d*s,1.22,5);
        }
      }
      add('flag',x,z-4,.3,7);
    }else{
      for(let j=0;j<5;j++){
        const a=j*TAU/5+i, d=10+rand()*5;
        const special=j===0 && (i===2 || i===8);
        add(special ? (i===2?'mill':'tower'):'house',x+d*Math.cos(a),z+d*Math.sin(a),special?3.5:3,special?12:6,j%3);
      }
      add('flag',x,z,.24,6,i);
    }
    for(let j=0;j<7;j++){
      const a=rand()*TAU,d=4+rand()*15;
      const X=x+d*Math.cos(a),Z=z+d*Math.sin(a);
      if(clear(X,Z,1.2)) add('crate',X,Z,.86,1.45);
    }
  }
  for(let i=0;i<755;i++){
    const a=rand()*TAU, d=Math.sqrt(rand())*155, x=d*Math.cos(a),z=d*Math.sin(a);
    if(sites.some(([X,Z])=>Math.hypot(X-x,Z-z)<19) || !clear(x,z,1.5)) continue;
    const k=rand();
    if(k<.23){
      const size=.7+rand()*1.75;
      add('rock',x,z,size,size*1.35);
    }else add(k<.8?'pine':'oak',x,z,.42,4.2+rand()*6.2,Math.floor(rand()*3));
  }
  const drops=[1,1,1,2,2,3,3,4,4,5,6];
  for(const [i,[x,z]] of sites.entries()){
    for(let j=0;j<(i?10:16);j++){
      const a=rand()*TAU,d=2+rand()*(i?16:21);
      const spot=open(x+d*Math.cos(a),z+d*Math.sin(a));
      loot.push({...spot,kind:j<3?j+1:drops[Math.floor(rand()*drops.length)]});
    }
  }
  for(let i=0;i<108;i++){
    const a=rand()*TAU,d=Math.sqrt(rand())*151;
    loot.push({...open(d*Math.cos(a),d*Math.sin(a)),kind:drops[Math.floor(rand()*10)]});
  }
  return {objects,near,open,clear,loot};
}

export function move(world,p,dx,dz){
  let x=p.x+dx,z=p.z+dz;
  for(const o of world.near(x,z)){
    const d=Math.hypot(x-o.x,z-o.z), r=o.r+.44;
    if(d<r && d>0){ x=o.x+(x-o.x)*r/d; z=o.z+(z-o.z)*r/d; }
  }
  const f=Math.max(1,Math.hypot(x,z)/LIMIT);
  p.x=x/f; p.z=z/f;
}
export function clearShot(world,a,b){
  const n=Math.ceil(dist(a,b)/.8);
  const y=ground(a.x,a.z)+1.4, dy=(ground(b.x,b.z)+1.2-y)/n;
  for(let i=1;i<n;i++){
    const x=a.x+(b.x-a.x)*i/n,z=a.z+(b.z-a.z)*i/n;
    if(ground(x,z)>y+dy*i) return false;
    for(const o of world.near(x,z)){
      if(o.y+o.h>y+dy*i && (x-o.x)**2+(z-o.z)**2<o.r**2) return false;
    }
  }
  return true;
}
