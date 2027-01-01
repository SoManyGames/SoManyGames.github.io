// Short, interactive physical cues. No audio device opens until a user gesture.
let ctx, noise, muted=false;
export function enable(){
  if(!window.AudioContext)return;
  if(!ctx){
    ctx=new AudioContext();
    noise=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
    const data=noise.getChannelData(0);
    for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
  }
  ctx.resume().catch(()=>{});
}
export function mute(){muted=!muted;return muted}
export function close(){ctx?.close();ctx=null}
export function cue(type,volume=1){
  if(!ctx || muted || document.hidden)return;
  const t=ctx.currentTime;
  const sound=(freq,end,length,gain,wave)=>{
    const envelope=ctx.createGain(),amp=gain*volume;
    let src;
    if(wave){
      src=ctx.createOscillator();src.type=wave;
      src.frequency.setValueAtTime(freq,t);src.frequency.exponentialRampToValueAtTime(end,t+length);
      src.connect(envelope);
    }else{
      src=ctx.createBufferSource();src.buffer=noise;
      const filter=ctx.createBiquadFilter();filter.type='bandpass';filter.Q.value=1.35;
      filter.frequency.setValueAtTime(freq,t);filter.frequency.exponentialRampToValueAtTime(end,t+length);
      src.connect(filter);filter.connect(envelope);
    }
    envelope.gain.setValueAtTime(.0001,t);
    envelope.gain.linearRampToValueAtTime(amp,t+.009);
    envelope.gain.exponentialRampToValueAtTime(.0001,t+length);
    envelope.connect(ctx.destination);src.start();src.stop(t+length);
  };
  if(type==='sword')sound(520,5100,.32,.5);
  if(type==='bow'){sound(280,70,.23,.13,'triangle');sound(3100,660,.22,.33)}
  if(type==='hit'){sound(129,33,.32,.38,'sine');sound(1830,390,.26,.38)}
  if(type==='clang'||type==='pick'){
    const base=type==='pick'?1140:526;
    for(const n of [1,2.52,3.8])sound(base*n,base*n*.92,.39,.066,'sine');
    sound(5400,1410,.21,.23);
  }
  if(type==='land'){sound(115,38,.78,.28,'sine');sound(674,96,.86,.54)}
  if(type==='step')sound(490,166,.18,.19);
}
