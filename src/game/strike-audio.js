import { relayDuration } from './match.js';

const lobbyNotes=[57,null,60,64,null,67,64,null,55,null,59,62,null,64,62,null,
  53,null,57,60,null,65,60,57,55,null,59,62,null,67,62,null];
const lobbyRoots=[33,31,29,31];
const lobbyThirds=[3,4,4,4];
const lobbyTrack={beat:.23};
const soundtracks={
  harbor:{beat:.102,lead:'triangle',drive:1, rhythm:[0,4,8,10,12,14],bars:[
    [33,3,[57,64,60,67,69,67,64,60]],
    [29,4,[53,60,57,65,69,null,65,60]],
    [36,4,[60,64,67,72,76,72,67,64]],
    [31,4,[55,62,59,67,71,67,62,null]],
  ]},
  glass:{beat:.129,lead:'sine',drive:.46,rhythm:[0,7,12],bars:[
    [42,3,[66,null,69,null,73,null,69,null]],
    [38,4,[62,null,66,69,null,66,null,null]],
    [33,4,[61,null,64,null,69,null,64,null]],
    [40,4,[64,null,71,null,68,66,null,null]],
  ]},
  canal:{beat:.135,lead:'triangle',drive:.64,rhythm:[0,6,9,13],bars:[
    [38,3,[62,null,65,69,null,67,65,null]],
    [41,4,[60,65,null,69,72,null,69,null]],
    [36,null,[60,null,67,65,null,62,60,null]],
    [33,3,[57,60,null,64,67,null,64,60]],
  ]},
  observatory:{beat:.162,lead:'sine',drive:.25,rhythm:[0,8],bars:[
    [35,3,[71,null,null,74,null,null,78,null]],
    [31,null,[67,null,74,null,null,79,null,null]],
    [38,4,[69,null,null,74,null,76,null,null]],
    [33,null,[69,null,76,null,null,74,null,null]],
  ]},
  depot:{beat:.12,lead:'triangle',drive:.72,rhythm:[0,4,7,8,12,15],bars:[
    [28,3,[52,55,null,59,55,null,52,null]],
    [31,4,[55,null,59,62,null,59,55,null]],
    [33,3,[57,60,null,64,60,null,57,55]],
    [28,null,[52,null,59,55,52,null,47,null]],
  ]},
};

const frequency = note => 440 * 2 ** ((note-69)/12);
const shotCues=[
  [[470,.09,'triangle',.28,155]],
  [[820,.063,'square',.12,310]],
  [[380,.14,'sine',.26,900],[940,.07,'triangle',.09,600]],
  [[540,.13,'sawtooth',.09,220]],
  [[180,.14,'triangle',.29,58],[720,.08,'sine',.10,300]],
  [[510,.04,'triangle',.24,250,.01],[120,.16,'triangle',.27,45]],
  [],
  [[610,.08,'triangle',.22,180],[1500,.045,'sine',.10,350]],
];
const reloadCues=[
  [[220,.07,'square',.12,120],[480,.07,'triangle',.2,710]],
  [[660,.08,'triangle',.15,500],[790,.05,'square',.09,560]],
  [[300,.09,'sine',.18,560],[810,.12,'sine',.12,1150]],
  [[490,.07,'sawtooth',.07,195],[300,.11,'triangle',.16,610]],
  [[135,.13,'triangle',.22,68],[350,.09,'square',.12,175]],
  [[1080,.05,'triangle',.15,550],[740,.055,'triangle',.18,340],[330,.09,'triangle',.16,115]],
  [[240,.32,'sine',.19,720],[510,.19,'triangle',.07,930]],
  [[245,.075,'triangle',.17,105],[690,.11,'sine',.16,1320]],
];
const stepCues={
  speed:[[170,.065,'sine',.09,93]],
  damage:[[143,.075,'triangle',.15,67]],
  health:[[100,.13,'triangle',.24,49]],
};

const cues = {
  'ui-click': [[920,.032,'triangle',.11,305]],
  dash: [[215,.14,'triangle',.11,65],[510,.09,'sine',.065,230]],
  shot: [[470,.09,'triangle',.28,155]],
  beam: [[270,.25,'sine',.17,245]],
  hit: [[1320,.028,'triangle',.19,770]],
  reload: [[220,.07,'square',.12,120],[480,.07,'triangle',.2,710]],
  eliminate: [[1050,.043,'triangle',.27,460,.014],[142,.19,'sine',.46,49]],
  plant: [[290,.1,'sine',.28],[580,.19,'triangle',.29]],
  planting: [[370,.045,'triangle',.16,280],[760,.085,'sine',.21,1000]],
  defusing: [[940,.05,'triangle',.16,760],[540,.095,'sine',.21,340]],
  defuse: [[590,.11,'sine',.3],[410,.18,'triangle',.27]],
  bell: [[735,.73,'sine',.27,735,0],[1475,.42,'sine',.17,1475,0],[2138,.22,'sine',.09,2138,0]],
  round: [[370,.12,'triangle',.22],[495,.19,'triangle',.28]],
  buy: [[560,.075,'sine',.25],[750,.1,'sine',.24]],
};

export function createStrikeAudio() {
  let context, output, music, musicFade, effects, relayBus, nextPing=0, nextBeat, noteIndex=0, lastBotShot=-Infinity, lastHit=-Infinity;
  let musicOn=true, effectsOn=true, planted=false, focused=true;
  let lastStep, stride=0;
  let musicSilentAt=Infinity, track=lobbyTrack;
  let lobbyLoops=0;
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
    if (track===lobbyTrack) {
      const bar=Math.floor(index/8), step=index%8;
      const root=lobbyRoots[bar];
      const note=lobbyNotes[index];
      const drumBreak=lobbyLoops===0 && bar===3 && step>=6;
      if (note!==null) {
        tone(music,now,frequency(note),.28,'triangle',.27);
        if (lobbyLoops>=1) tone(music,now,frequency(note),.14,'square',.065);
        if (lobbyLoops>=2 && step%4===0) tone(music,now,frequency(note+12),.20,'triangle',.085);
      }
      if ((bar>=1 || lobbyLoops>0) && step%4===0) tone(music,now,frequency(root),.52,'sine',.32);
      if ((bar>=2 || lobbyLoops>0) && step===0) {
        for (const interval of [0,lobbyThirds[bar],7]) {
          tone(music,now,frequency(root+24+interval),1.58,'sine',.12);
        }
      }
      if (drumBreak) tone(music,now,step===6?240:380,.105,'triangle',.16,105);
      if (lobbyLoops>=1) {
        if (step===0 || step===3 || step===6) {
          tone(music,now,96,.14,'sine',.25,36);
          tone(music,now,frequency(root-12),.30,'sine',.22);
          tone(music,now,frequency(root+(step===6?12:0)),.20,'triangle',.17);
        }
        if (step===4) {
          tone(music,now,310,.09,'triangle',.14,120);
          tone(music,now,810,.06,'sawtooth',.045,240);
        }
        if (step%2===1) tone(music,now,1470,.043,'triangle',.045,790);
      }
      if (lobbyLoops>=2) {
        if (step%2===1) {
          const interval=[0,7,lobbyThirds[bar],12][(step-1)/2];
          tone(music,now,frequency(root+36+interval),.21,'sine',.105);
        }
        if (lobbyLoops>=3 && step===7) tone(music,now,2130,.045,'square',.032,980);
      }
      return;
    }
    const bar=Math.floor(index/16), step=index%16;
    const [root,third,melody]=track.bars[bar];
    const note=step%2===0 ? melody[step/2] : null;
    if (note!==null) {
      const strong=step%4===0;
      tone(music,now,frequency(note),strong ? .31 : .18,track.lead,strong ? .20 : .105);
      if (strong && track.drive>.6) tone(music,now,frequency(note-12),.20,'triangle',.08);
    }
    if (step===0 || step===8) {
      for (const interval of third===null ? [0,7] : [0,third,7]) {
        tone(music,now,frequency(root+24+interval),.85,'sine',.09);
      }
    }
    if (track.rhythm.includes(step)) {
      tone(music,now,frequency(root+(step===14 ? 12 : 0)),.18,'triangle',.10+track.drive*.18);
      tone(music,now,step%4===0 ? 109 : 86,.14,'sine',.07+track.drive*.19,39);
    }
    if ((step===4 || step===12) && track.drive>.45) {
      tone(music,now,174,.10,'triangle',.12*track.drive,82);
      tone(music,now,810,.065,'sawtooth',.04*track.drive,240);
    }
    if (step%4===(track.drive>.8 ? 1 : 2) && track.drive>.4) {
      tone(music,now,2140,.037,'square',.025*track.drive,980);
    }
  }

  function configure() {
    if (!context) return;
    music.gain.setTargetAtTime(musicOn ? (track===lobbyTrack ? .2 : .36) : 0,context.currentTime,.04);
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

  const audio={
    unlock,
    setMusic(value) {musicOn=value;configure();},
    setEffects(value) {effectsOn=value;configure();},
    update(relayTime=null,paused=false,mapId=null) {
      const nextTrack=mapId ? soundtracks[mapId] || soundtracks.harbor : lobbyTrack;
      if (nextTrack!==track) {
        track=nextTrack;
        noteIndex=0;
        lobbyLoops=0;
        nextBeat=undefined;
        configure();
      }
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
        noteIndex=(noteIndex+1)%(track===lobbyTrack ? lobbyNotes.length : track.bars.length*16);
        if (track===lobbyTrack && noteIndex===0) lobbyLoops=Math.min(3,lobbyLoops+1);
        nextBeat+=track.beat;
      }
    },
    footsteps(actor) {
      if (!actor?.hp) {lastStep=undefined;stride=0;return;}
      if (lastStep) {
        const travel=Math.hypot(actor.x-lastStep.x,actor.y-lastStep.y);
        if (travel<40) stride+=travel;
        else stride=0;
      }
      lastStep={x:actor.x,y:actor.y};
      if (stride>=32) {
        stride%=32;
        this.play('step',{powerUp:actor.powerUp,volume:.18});
      }
    },
    play(name,{volume=1,bot=false,weapon,powerUp}={}) {
      const sequence=name==='shot' ? shotCues[weapon] || cues.shot :
        name==='reload' ? reloadCues[weapon] || cues.reload :
        name==='step' ? stepCues[powerUp] || stepCues.damage : cues[name];
      if (!audible() || context?.state!=='running' || !effectsOn || volume<=0 || !sequence) return;
      let start=context.currentTime+.006;
      if (name==='hit') {
        if (start-lastHit<.038) return;
        lastHit=start;
      }
      if (bot) {
        if (start-lastBotShot<.09) return;
        lastBotShot=start;
      }
      for (const [pitch,length,type,level,end,spacing=length*.85] of sequence) {
        tone(effects,start,pitch,length,type,level*volume,end);
        start+=spacing;
      }
    },
  };
  const holdControl='.touch-controls [data-key]:not([data-key="Escape"])';
  document.addEventListener('pointerdown',event=>{
    if (event.button===0 && event.target.closest(holdControl)) audio.play('ui-click');
  },{capture:true});
  document.addEventListener('click',event=>{
    const control=event.target.closest('button:not(:disabled),a.lan-link');
    if (!control || control.matches(holdControl)) return;
    unlock();
    audio.play('ui-click');
  },{capture:true});
  return audio;
}
