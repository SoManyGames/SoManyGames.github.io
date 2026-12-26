// Short, gesture-synchronised effects. No audio until the user presses Start.
export function sounds(button) {
  let ac, noise, on=true, muted=false;
  try {on=localStorage.getItem('smg-audio')!=='off'}catch{}
  function icon(){
    button.title=on?'Выключить звук':'Включить звук';
    button.setAttribute('aria-label',button.title);
    button.setAttribute('aria-pressed',String(on));
    button.innerHTML='<svg viewBox="0 0 24 24"><path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="'+(on?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6-6 6')+'"/></svg>';
  }
  function resume(){
    if(!on||muted)return;
    try{
      if(!ac) {
        ac=new AudioContext();
        noise=ac.createBuffer(1,ac.sampleRate,ac.sampleRate);
        const samples=noise.getChannelData(0);
        for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1;
      }
      ac.resume().catch(()=>{});
    }catch{}
  }
  function play(name){
    if(!ac||!on||muted)return;
    const t=ac.currentTime;
    function pulse(start,end,duration,volume,wind=false){
      const gain=ac.createGain(), node=wind?ac.createBufferSource():ac.createOscillator();
      let pitch=node.frequency;
      if(wind){
        node.buffer=noise;
        const filter=ac.createBiquadFilter();filter.type='lowpass';filter.Q.value=1.6;
        node.connect(filter).connect(gain);
        pitch=filter.frequency;
      }else node.connect(gain);
      pitch.setValueAtTime(start,t);
      pitch.exponentialRampToValueAtTime(end,t+duration);
      gain.gain.setValueAtTime(.0001,t);
      gain.gain.exponentialRampToValueAtTime(volume,t+.009);
      gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
      gain.connect(ac.destination);node.start(t);node.stop(t+duration+.01);
    }
    switch(name){
      case 'coin': pulse(1200,1640,.13,.084);pulse(2470,3280,.078,.028);break;
      case 'step': pulse(390,85,.072,.118,true);break;
      case 'land': pulse(138,38,.148,.19);pulse(1080,180,.21,.23,true);break;
      case 'hit': pulse(193,33,.43,.28);pulse(3200,130,.45,.4,true);break;
      case 'slide': pulse(2250,340,.61,.21,true);break;
      case 'jump': pulse(740,3520,.38,.16,true);pulse(260,620,.23,.068);break;
      case 'shift': pulse(2400,190,.183,.16,true);break;
    }
  }
  button.onclick=()=>{
    on=!on;icon();
    try{localStorage.setItem('smg-audio',on?'on':'off')}catch{}
    if(on){resume();play('coin')}else ac?.suspend();
  };
  icon();
  return {play,resume,pause(stop){muted=stop;if(stop)ac?.suspend();else resume()},close(){ac?.close();ac=null}};
}
