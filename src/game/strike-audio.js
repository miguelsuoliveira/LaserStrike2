import { relayDuration } from './match.js';

const tracks=new Set(['harbor','glass','canal','observatory','depot']);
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
  let context, output, music, musicFade, effects, relayBus, nextPing=0, lastBotShot=-Infinity, lastHit=-Infinity;
  let musicOn=true, effectsOn=true, planted=false, focused=true;
  let lastStep, stride=0;
  let track='lobby';
  let loadedTrack, score, request, nextEntry=0;
  const voices=new Set();

  function schedulePass(start,first=false) {
    // All six arrangements share a two-second bar. Enter on a phrase boundary.
    const offset=first ? 0 : Math.floor(Math.random()*3)*4;
    const length=Math.floor(score.duration/2)*2-offset;
    const end=start+length;
    const source=context.createBufferSource();
    source.buffer=score;
    const dynamics=context.createGain();
    const filter=context.createBiquadFilter();
    filter.type='lowpass';
    filter.Q.value=-3;
    source.connect(filter).connect(dynamics).connect(music);
    const gain=dynamics.gain;
    gain.setValueAtTime(first ? 1 : 0,start);
    gain.linearRampToValueAtTime(1,start+4);
    // Vary the breakdown and bring the upper layers back before the climax.
    const dip=start+4+2*Math.floor(Math.random()*3);
    const rise=dip+2+2*Math.floor(Math.random()*2);
    filter.frequency.setValueAtTime(19000,start);
    filter.frequency.setValueAtTime(19000,dip-2);
    filter.frequency.exponentialRampToValueAtTime(650+Math.random()*1100,dip);
    filter.frequency.exponentialRampToValueAtTime(19000,rise);
    gain.setValueAtTime(1,dip-2);
    gain.linearRampToValueAtTime(.68,dip);
    gain.linearRampToValueAtTime(1.12,rise);
    gain.setValueAtTime(1.12,end-4);
    gain.linearRampToValueAtTime(0,end);
    source.onended=()=>voices.delete(source);
    voices.add(source);
    source.start(start,offset,length);
    nextEntry=end-4;
  }

  async function syncMusic() {
    if (!context || !musicOn || !audible()) return;
    if (loadedTrack===track) return;
    request?.abort();
    request=new AbortController();
    const {signal}=request;
    loadedTrack=track;
    score=null;
    for (const voice of voices) voice.stop();
    voices.clear();
    try {
      const response=await fetch('/music/'+track+'.mp3',{signal});
      if (!response.ok) throw Error('Music unavailable');
      const decoded=await context.decodeAudioData(await response.arrayBuffer());
      if (signal.aborted) return;
      score=decoded;
      schedulePass(context.currentTime,true);
    } catch (error) {
      if (!signal.aborted) {
        loadedTrack=null;
        console.warn('Music load failed',error);
      }
    }
  }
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

  function configure() {
    if (!context) return;
    music.gain.setTargetAtTime(musicOn ? (track==='lobby' ? .2 : .36) : 0,context.currentTime,.04);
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
    syncMusic();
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
    setMusic(value) {musicOn=value;configure();syncMusic();},
    setEffects(value) {effectsOn=value;configure();},
    update(relayTime=null,paused=false,mapId=null) {
      const nextTrack=tracks.has(mapId) ? mapId : 'lobby';
      if (nextTrack!==track) {
        track=nextTrack;
        configure();
        syncMusic();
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
      if (score && now+.5>=nextEntry) schedulePass(Math.max(now,nextEntry));
      if (planted && effectsOn && !paused && now>=nextPing) {
        const urgency=Math.max(0,Math.min(1,1-relayTime/relayDuration));
        tone(relayBus,now+.006,960,.10,'sine',.15+.38*urgency**1.4,820);
        nextPing=now+.98-.85*urgency**1.35;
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
