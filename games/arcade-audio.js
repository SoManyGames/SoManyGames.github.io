'use strict';
// A single user-activated context per game. Music is decoded once; effects follow game events.
function arcadeAudio(button, track) {
  let ac, master, music, started, buffer, loading, motor, engineGain, enabled=true, running=false, paused=false;
  try { enabled=localStorage.getItem('smg-audio')!=='off' } catch {}
  function icon(){
    const label=enabled?'Выключить звук':'Включить звук';
    button.title=label;
    button.setAttribute('aria-label',label);
    button.setAttribute('aria-pressed',String(enabled));
    button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9h4l5-4v14l-5-4H3Z" fill="currentColor"/><path d="'+(enabled?'M16 8q4 4 0 8M19 5q7 7 0 14':'M16 9l6 6m0-6-6 6')+'"/></svg>';
  }
  function activate(){
    if(!enabled)return;
    try{
      if(!ac){
        const Audio=window.AudioContext||window.webkitAudioContext;
        ac=new Audio();
        master=ac.createGain();master.connect(ac.destination);
        master.gain.value=.78;
      }
      ac.resume().catch(()=>{});
      if(track&&!loading&&!buffer){
        loading=fetch(track).then(r=>r.arrayBuffer()).then(b=>ac.decodeAudioData(b))
          .then(data=>{buffer=data;sync()}).catch(()=>{loading=null});
      }
    }catch{}
  }
  function sync(){
    if(!ac)return;
    if(!enabled||paused||document.hidden){ac.suspend().catch(()=>{});return}
    ac.resume().catch(()=>{});
    if(!running){
      if(music){music.stop();music=null}
      if(motor){motor.stop();motor=null}
      return;
    }
    if(buffer&&!music){
      music=ac.createBufferSource();music.buffer=buffer;music.loop=true;
      const gain=ac.createGain();gain.gain.value=.46;
      music.connect(gain).connect(master);started=ac.currentTime;music.start(started);
    }
    if(!track&&!motor){
      motor=ac.createOscillator();motor.type='sawtooth';motor.frequency.value=50;
      const filter=ac.createBiquadFilter();filter.frequency.value=310;
      engineGain=ac.createGain();engineGain.gain.value=.045;
      motor.connect(filter).connect(engineGain).connect(master);motor.start();
    }
  }
  function sweep(from,to,len,level,offset=0,type='sine'){
    if(!ac||!enabled||paused||document.hidden)return;
    const t=ac.currentTime+offset,osc=ac.createOscillator(),gain=ac.createGain();
    osc.type=type;
    osc.frequency.setValueAtTime(from,t);osc.frequency.exponentialRampToValueAtTime(to,t+len);
    gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(level,t+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,t+len);
    osc.connect(gain).connect(master);osc.start(t);osc.stop(t+len+.01);
  }
  function effect(name){
    if(name==='laser'){
      sweep(950,230,.099,.075,0,'triangle');
    }else if(name==='burst'){
      sweep(188,38,.22,.115,0,'sawtooth');sweep(340,67,.1,.11);
    }else if(name==='great'||name==='win'){
      sweep(330,830,.15,.25);sweep(870,1570,.21,.21,.065);
      sweep(1510,2120,.31,.14,.15);
      if(name==='win'){sweep(450,1960,.48,.21,.3,'triangle');sweep(1650,2570,.39,.13,.5)}
    }else if(name==='good'||name==='bonus'){
      sweep(380,920,.16,.28);sweep(1050,1430,.22,.16,.08);
    }else if(name==='near'){
      sweep(440,640,.105,.2);sweep(580,335,.26,.23,.055,'triangle');
    }else if(name==='miss'){
      sweep(370,95,.42,.29,0,'triangle');sweep(145,53,.28,.26,.14);
    }else if(name==='crash'){
      sweep(140,32,.42,.36,0,'triangle');sweep(350,55,.23,.12,.02,'sawtooth');
    }else if(name==='go')sweep(260,1040,.38,.28,0,'triangle');
    else sweep(680,585,.14,.23);
  }
  button.onclick=()=>{
    enabled=!enabled;icon();
    try{localStorage.setItem('smg-audio',enabled?'on':'off')}catch{}
    if(enabled)activate();sync();effect('tap');
  };
  document.addEventListener('visibilitychange',sync);
  window.addEventListener('pagehide',()=>{running=false;sync()});
  icon();
  return {activate,effect,run(value){running=value;sync()},pause(value){paused=value;sync()},
    elapsed(){return enabled&&music?ac.currentTime-started:null},
    rev(speed){if(motor)motor.frequency.setTargetAtTime(43+speed*.43,ac.currentTime,.11)}};
}
