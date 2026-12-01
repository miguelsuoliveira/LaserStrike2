import { relayDuration } from './match.js';

const movements=[
  [33,3,[57,null,null,60,null,null,64,null,null,null,62,null,60,null,null,null]],
  [29,4,[57,null,null,null,60,null,65,null,null,null,64,null,60,null,null,null]],
  [38,3,[57,null,null,60,null,null,62,null,null,null,65,null,64,null,null,null]],
  [31,null,[55,null,null,null,57,null,62,null,null,null,60,null,57,null,null,null]],
  [33,3,[64,null,null,67,null,null,69,null,null,null,67,null,64,null,60,null]],
  [29,4,[65,null,null,null,69,null,67,null,null,null,65,null,60,null,null,null]],
  [38,3,[65,null,null,64,null,null,62,null,null,null,60,null,57,null,null,null]],
  [31,null,[62,null,null,null,60,null,57,null,null,null,55,null,57,null,null,null]],
];
const beat=.127;
const frequency = note => 440 * 2 ** ((note-69)/12);
const cues = {
  shot: [[470,.09,'triangle',.28,155]],
  beam: [[270,.25,'sine',.17,245]],
  hit: [[780,.075,'sine',.31,570]],
  hurt: [[160,.17,'triangle',.28,73]],
  reload: [[220,.07,'square',.12,120],[480,.07,'triangle',.2,710]],
  eliminate: [[430,.075,'triangle',.26],[670,.11,'triangle',.24]],
  plant: [[290,.1,'sine',.28],[580,.19,'triangle',.29]],
  defuse: [[590,.11,'sine',.3],[410,.18,'triangle',.27]],
  bell: [[735,.73,'sine',.27,735,0],[1475,.42,'sine',.17,1475,0],[2138,.22,'sine',.09,2138,0]],
  round: [[370,.12,'triangle',.22],[495,.19,'triangle',.28]],
  buy: [[560,.075,'sine',.25],[750,.1,'sine',.24]],
};

export function createStrikeAudio() {
  let context, output, music, musicFade, effects, relayBus, nextPing=0, nextBeat, noteIndex=0, lastBotShot=-Infinity;
  let musicOn=true, effectsOn=true, planted=false, focused=true;
  let musicSilentAt=Infinity;
  const audible=()=>focused && !document.hidden;

  function tone(destination, start, pitch, length, type, level, endPitch=pitch) {
    const oscillator=context.createOscillator(), gain=context.createGain();
    oscillator.type=type;
    oscillator.frequency.setValueAtTime(pitch,start);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch,start+length);
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(level,start+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,start+length);
    oscillator.connect(gain);
    gain.connect(destination);
    oscillator.start(start);
    oscillator.stop(start+length);
  }

  function playMusicStep(now,index) {
    const bar=Math.floor(index/16), step=index%16;
    const [root,third,melody]=movements[bar];
    const note=melody[step];
    if (note!==null) {
      const accent=step%4===0 ? .18 : .10;
      tone(music,now,frequency(note),step%4===0 ? .32 : .18,'triangle',accent);
      if (step%4===0) tone(music,now,frequency(note-12),.20,'triangle',.09);
    }
    if (step===0 || step===8) {
      for (const interval of third===null ? [0,7] : [0,third,7]) {
        tone(music,now,frequency(root+24+interval),.84,'sine',.095);
      }
    }
    if (step%4===0 || step===14) {
      tone(music,now,frequency(root+(step===14 ? 12 : 0)),.19,'triangle',.31);
      tone(music,now,109,.15,'sine',step%8===0 ? .27 : .15,39);
    }
    if (step===4 || step===12) {
      tone(music,now,175,.10,'triangle',.13,82);
      tone(music,now,810,.065,'sawtooth',.035,240);
    }
    if (step%4===2) tone(music,now,2140,.037,'square',.017,980);
  }

  function configure() {
    if (!context) return;
    music.gain.setTargetAtTime(musicOn ? .36 : 0,context.currentTime,.04);
    relayBus.gain.setTargetAtTime(effectsOn ? .85 : 0,context.currentTime,.025);
    effects.gain.setTargetAtTime(effectsOn ? (planted ? .34 : .65) : 0,context.currentTime,.025);
  }

  function fadeForPlant() {
    if (!context) return;
    const now=context.currentTime;
    const gain=musicFade.gain;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const current=gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(current,now);
    }
    const finish=now+(planted ? 3 : .35);
    gain.linearRampToValueAtTime(planted ? 0 : 1,finish);
    musicSilentAt=planted ? finish : Infinity;
  }

  function unlock() {
    const Audio=window.AudioContext || window.webkitAudioContext;
    if (!Audio || !audible()) return;
    if (!context) {
      context=new Audio();
      output=context.createGain();
      output.connect(context.destination);
      music=context.createGain();
      musicFade=context.createGain();
      musicFade.connect(output);
      effects=context.createGain();
      relayBus=context.createGain();
      relayBus.gain.value=0;
      relayBus.connect(output);
      music.gain.value=0;
      effects.gain.value=0;
      music.connect(musicFade);
      effects.connect(output);
      configure();
      if (planted) fadeForPlant();
    }
    output.gain.setValueAtTime(1,context.currentTime);
    if (context.state!=='running') context.resume().catch(()=>{});
  }

  function syncFocus() {
    if (audible()) unlock();
    else if (context) {
      output.gain.setValueAtTime(0,context.currentTime);
      context.suspend().catch(()=>{});
    }
  }

  document.addEventListener('visibilitychange',syncFocus);
  addEventListener('blur',()=>{focused=false;syncFocus();});
  addEventListener('focus',()=>{focused=true;syncFocus();});
  addEventListener('pointerup',unlock,{capture:true});
  addEventListener('keydown',unlock,{capture:true});
  unlock();

  return {
    unlock,
    setMusic(value) {musicOn=value;configure();},
    setEffects(value) {effectsOn=value;configure();},
    update(relayTime=null,paused=false) {
      const armed=relayTime!==null && relayTime>0;
      if (planted!==armed) {
        planted=armed;
        nextPing=0;
        configure();
        fadeForPlant();
      }
      if (!audible() || context?.state!=='running') return;
      const now=context.currentTime;
      if (planted && effectsOn && !paused && now>=nextPing) {
        const urgency=Math.max(0,Math.min(1,1-relayTime/relayDuration));
        tone(relayBus,now+.006,960,.10,'sine',.15+.38*urgency**1.4,820);
        nextPing=now+.98-.85*urgency**1.35;
      }
      if (!musicOn || now>=musicSilentAt) return;
      if (!nextBeat || nextBeat<now) nextBeat=now+.025;
      while (nextBeat<now+.12) {
        playMusicStep(nextBeat,noteIndex);
        noteIndex=(noteIndex+1)%(movements.length*16);
        nextBeat+=beat;
      }
    },
    play(name,{volume=1,bot=false}={}) {
      if (!audible() || context?.state!=='running' || !effectsOn || volume<=0 || !cues[name]) return;
      let start=context.currentTime+.006;
      if (bot) {
        if (start-lastBotShot<.09) return;
        lastBotShot=start;
      }
      for (const [pitch,length,type,level,end,spacing=length*.85] of cues[name]) {
        tone(effects,start,pitch,length,type,level*volume,end);
        start+=spacing;
      }
    },
  };
}
