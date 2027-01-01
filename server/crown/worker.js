import {Battle, DT, CAP, cleanName, input, modes} from '../../games/crown/battle.js';
import {clamp, sites} from '../../games/crown/world.js';

export default {
  fetch(request,env){
    const url=new URL(request.url);
    const origin=request.headers.get('Origin');
    if(origin!=='https://somanygames.github.io' && !(url.hostname==='127.0.0.1' && /^http:\/\/127\.0\.0\.1:\d+$/.test(origin)))
      return new Response('Forbidden',{status:403});
    const route=/^\/v1\/(new|quick|[A-F0-9]{6})$/.exec(url.pathname)?.[1];
    if(!route || request.headers.get('Upgrade')?.toLowerCase()!=='websocket')
      return new Response('Expected a game connection',{status:400});
    const key=route==='quick'?'q'+(Math.ceil(Date.now()/10000)*10000+4500)
      :route==='new'?crypto.randomUUID().slice(0,6).toUpperCase():route;
    url.pathname='/'+route+'/'+key;
    return env.ROOMS.getByName(key).fetch(url,request);
  }
};

export class Arena {
  users=[];
  phase='lobby';
  mode='free';
  serial=0;
  fetch(request){
    const url=new URL(request.url), [,action,code]=url.pathname.split('/');
    const [client,socket]=Object.values(new WebSocketPair());
    const response=new Response(null,{status:101,webSocket:client});
    socket.accept();
    if((!this.users.length && action===code) || (this.users.length && action==='new') ||
        this.users.length>=CAP || this.phase==='battle' || this.phase==='result'){
      socket.close(4001,this.users.length>=CAP?'full':this.phase==='lobby'?'expired':'running');
      return response;
    }
    const now=Date.now();
    const u={socket,name:cleanName(url.searchParams.get('name')),id:++this.serial,quota:70,last:now};
    if(!this.users.length){
      this.code=code;
      this.born=now;
      this.public=action==='quick';
      this.watch=setInterval(()=>this.check(),10000);
    }
    this.users.push(u);
    socket.addEventListener('close',()=>this.leave(u));
    socket.addEventListener('error',()=>this.leave(u));
    socket.addEventListener('message',e=>{
      const t=Date.now();
      u.quota=Math.min(70,u.quota+(t-u.last)*.036)-1;
      u.last=t;
      if(u.quota<0 || typeof e.data!=='string' || e.data.length>512)return this.leave(u);
      try{this.receive(u,JSON.parse(e.data))}catch{this.leave(u)}
    });
    this.send({type:'hello',id:u.id,code:this.public?'':code},u);
    if(this.public && this.phase==='lobby')this.select(Number(code.slice(1)));
    else{
      if(this.phase==='select') this.assign(u);
      this.roster();
    }
    return response;
  }
  send(data,to){
    const payload=JSON.stringify(data);
    for(const {socket} of to?[to]:this.users){
      if(socket.readyState===1)socket.send(payload);
    }
  }
  roster(){
    this.send({type:'roster',phase:this.phase,mode:this.mode,seed:this.seed,left:this.until-Date.now(),
      people:this.users.map(({id,name,x,z})=>({id,name,x,z}))});
  }
  assign(u){
    const i=this.users.indexOf(u);
    const [x,z]=sites[this.mode==='duel'?0:this.mode==='team'?1:(i+2)%sites.length];
    const a=6.28*i/this.users.length, d=this.mode==='duel'?24:5;
    u.x=x+d*Math.sin(a);u.z=z+d*Math.cos(a);
  }
  select(until){
    this.phase='select';
    this.until=until;
    this.seed=Math.floor(Math.random()*1e8);
    this.users.forEach(u=>this.assign(u));
    this.roster();
    this.wait=setTimeout(()=>this.start(),Math.max(1,until-Date.now()));
  }
  receive(u,m){
    if(!this.users.includes(u) || !m)return;
    if(m.type==='ping')return this.send({type:'pong',ts:m.ts},u);
    if(this.phase==='lobby' && u===this.users[0]){
      if(m.type==='mode' && Object.hasOwn(modes,m.mode)){
        this.mode=m.mode;this.roster();
      }
      if(m.type==='start' && (this.mode!=='duel'||this.users.length>=2) && (this.mode!=='team'||this.users.length<CAP))
        this.select(Date.now()+11000);
    }else if(this.phase==='select' && m.type==='land' && Number.isFinite(m.x) && Number.isFinite(m.z)){
      if(Date.now()-(u.placed||0)<100)return;
      u.placed=Date.now();
      const f=clamp(Math.hypot(m.x,m.z)/(this.mode==='duel'?33:150),1,1e9);
      u.x=clamp(m.x/f,-150,150);u.z=clamp(m.z/f,-150,150);
      this.roster();
    }else if(this.phase==='battle' && m.type==='input'){
      const c=input(m);
      const old=u.player.control;
      for(const key of ['dash','swap','heal','slot'])c[key] ||= old[key];
      u.player.control=c;
      u.lastMove=Date.now();
    }else if(!this.public && u===this.users[0] && m.type==='again' &&
        (this.phase==='result' || (this.phase==='battle' && this.users.every(user=>!user.player.hp)))){
      clearInterval(this.loop);
      this.phase='lobby';this.battle=null;this.roster();
    }
  }
  start(){
    if(!this.users.length)return;
    this.phase='battle';
    const b=this.battle=new Battle(this.seed,this.users,this.mode);
    this.users.forEach((u,i)=>{u.player=b.players[i]});
    this.send({type:'begin',seed:b.seed,mode:this.mode,people:this.users.map(({id,name,x,z})=>({id,name,x,z}))});
    this.send(b.frame());
    let last=Date.now(),steps=0;
    this.loop=setInterval(()=>{
      const now=Date.now();
      last=Math.max(last,now-250);
      for(const u of this.users)if(now-u.lastMove>750)u.player.control=input({});
      while(now-last>=DT*1000 && !b.done){
        last+=DT*1000;
        b.tick();
        if(++steps%2===0 || b.done)this.send(b.frame());
      }
      if(b.done){
        clearInterval(this.loop);
        this.phase='result';
        this.finish=Date.now();
      }
    },DT*1000);
  }
  check(){
    const now=Date.now();
    for(const u of [...this.users]){
      if(now-u.last>45000 || now-this.born>1800000 || (this.phase==='result' && now-this.finish>120000))
        this.leave(u);
    }
  }
  leave(u){
    if(!this.users.includes(u))return;
    this.users.splice(this.users.indexOf(u),1);
    try{u.socket.close(1000)}catch{}
    if(!this.users.length){
      clearInterval(this.loop);clearInterval(this.watch);clearTimeout(this.wait);
      this.phase='lobby';this.battle=null;
    }else if(this.phase==='battle'){
      this.battle.damage(u.player,null,1000);
      this.send({type:'host',id:this.users[0].id});
    }else if(this.phase==='result')this.send({type:'host',id:this.users[0].id});
    else this.roster();
  }
}
