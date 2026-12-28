import './strike.css';
import { applyCharacterCode,characterSettings,loadCharacterLook,previewLook,saveCharacterLook,watchCharacterLook } from './character-look.js';
import { mapPointer } from './mobile-camera.js';
import { mountTouchControls } from './touch-controls.js';
import { Match, gear, magazineCapacity, weaponDamage } from './match.js';
import { width,mapScale,sides,colors,arenaFor,warmNavigation } from './arena.js';
import { graphicsPresets } from './arena-quality.js';
import { createRoundPreparation,paint } from './arena-art.js';
import { mountAudioToggles,beamChargeText,equipmentByPrice,powerUpPicker,powerUpStatus,promptPowerUp,replaceOverlay,roundStepper,damageUnit,scoreboardTable,mapPicker,nextMap,menuPreview,sellWeaponButton,dashStatus,weaponPreview } from './match-controls.js';
import { createStrikeAudio } from './strike-audio.js';
import { winnersStage } from './winners-stage.js';
import { matchSettings,saveSettings } from './game-settings.js';
import { createInputBindings } from './input-bindings.js';
import { createSpectator } from './spectator.js';
import { createKillFeed } from './kill-feed.js';
import { isSideSwitchGuide,matchGuide,sideSwitchGuide } from './match-guide.js';
import { createDisplayPerformance } from './display-performance.js';
import { createDeveloperSandbox } from './developer-sandbox.js';

document.documentElement.style.setProperty('--liberals',colors[0]);
document.documentElement.style.setProperty('--counter-liberals',colors[1]);

const $ = id => document.getElementById(id);
const canvas=$('arena'), hud=$('hud'), map=$('map'), overlay=$('overlay'), board=$('board');
const context=canvas.getContext('2d',{alpha:false}), minimap=map.getContext('2d');
const audio=createStrikeAudio();
const audioToggles=mountAudioToggles(audio);
const preparation=createRoundPreparation();
const performanceSettings=createDisplayPerformance(overlay);
let starting=true;
let {graphics,size,rounds,level,mapId}=matchSettings('solo');
const saveSoloSettings=()=>saveSettings('solo',{graphics,size,rounds,level,mapId});

function resizeArena() {
  const {scale}=graphicsPresets[graphics];
  performanceSettings.resize(canvas,Math.round(width/mapScale*scale));
}

resizeArena();
const keys=new Set(), pointer={x:600,y:360};
let mousePoint;
let look=loadCharacterLook();
let match, paused=false, fire=false;
const spectator=createSpectator(canvas);
const updateKillFeed=createKillFeed();
const inputBindings=createInputBindings(overlay,canvas,()=>spectator.active(match) && !paused);
const developer=createDeveloperSandbox(sandbox=>{
  match=sandbox;
  match.player.look=look;
  match.onSound=audio.play;
  screen='developer';
  document.body.classList.add('developer-mode');
  audio.unlock();
  display();
},clearInput);
let pickupPressed=false, dashRequest=null;
let screen='menu', lastOverlay='', lastHud='', lastBoard='';
let paintedMatch,paintedView='';
let guideStep=null, guideLayout, switchGuideDismissed=false;
const shell=(title,body,kicker='PORT MERIDIAN · ARCADE LEAGUE', extraClass='', headingAside='') =>
  `<section class="panel${extraClass?' '+extraClass:''}"><div class="kicker">${kicker}</div><div class="panel-heading"><h1>${title}</h1>${headingAside}</div>${body}</section>`;
const btn=(label,action,primary=false,loading=false)=>`<button data-action="${action}" ${loading?'class="preparing" disabled aria-busy="true"':primary?'class="primary"':''}>${label}</button>`;
const prepared=()=>preparation.readyFor(match?.arena || arenaFor(mapId),graphics,match);
const score=()=>`<span class="a">${match.score[0]}</span> <span class="divider">:</span> <span class="b">${match.score[1]}</span>`;
const controls=[
  ['W A S D','Move'],['Mouse','Aim'],['Left click','Pulse'],['R','Reload'],['E','Pick up / hold for relay'],
  ['Space','Dash'],['Tab','Hold scoreboard'],['Esc','Pause'],
].map(([key,label])=>`<div><kbd>${key}</kbd><span>${label}</span></div>`).join('');

function menu() {
  const hosted=document.documentElement.hasAttribute('data-online-host');
  return shell('LASER <span>STRIKE 2</span>',`<p class="tagline">Two crews. One relay. Take the harbor. Based off Counter-Strike 2.</p>
    <div class="settings-row"><span>Match size</span><div class="stepper"><button data-action="minus" aria-label="Fewer players" ${size===1?'disabled':''}>−</button><strong>${size}v${size}</strong><button data-action="plus" aria-label="More players" ${size===10?'disabled':''}>+</button></div></div>
    ${roundStepper(rounds)}${mapPicker(arenaFor(mapId))}
    <div class="actions menu-actions">${btn('Play','teams',true,!prepared())}${btn('Settings','settings')}</div>
    <div class="actions menu-actions">${btn('Customize character','customize')}</div>
    <div class="actions menu-actions">${hosted ? '<a class="lan-link" href="/online">Play Online</a>' : ''}<a class="lan-link" href="${hosted ? '/lan.html?mode=lan' : '/lan.html?start=local'}">Play LAN Server</a></div>
    <h2>Controls</h2><div class="controls">${controls}</div>`,'SINGLE PLAYER · TOP-DOWN ARCADE');
}
function shop() {
  const p=match.player;
  return shell('Equipment',`<p class="tagline">${p.credits.toLocaleString()} credits · One purchase per round</p>
    <div class="shop">${equipmentByPrice.map(({item,index:i})=>{
      const owned=i===p.item, blocked=owned||p.bought||p.credits<item.cost||p.ready;
      return `<button data-action="item-${i}" ${blocked?'disabled':''}><span class="shop-item">${weaponPreview(i)}<span><strong>${item.name}</strong><small>${weaponDamage(p,item)} HP per ${damageUnit(p,item)} · ${item.description}</small></span></span><b>${owned?'OWNED':item.cost?item.cost.toLocaleString():'FREE'}</b></button>`;
    }).join('')}</div><div class="actions">${sellWeaponButton(p,p.ready)}${match.readyCountdown?'<strong>Round starting…</strong>':btn('Start','ready',true,!prepared())}</div>`,'PREPARATION · SUPPLY DESK','',match.round===1 ? powerUpPicker(p) : '');
}

function display() {
  if (starting) return;
  menuPreview(screen!=='match' && screen!=='developer'?arenaFor(mapId):null);
  audioToggles.show(screen==='match' || screen==='menu');
  let html='';
  if (screen==='menu') html=menu();
  if (screen==='customize') html=shell('Customize character',`${characterSettings(look)}${btn('Done','menu',true)}`);
  if (screen==='teams') html=shell('Choose your crew',`<p class="tagline">Your crew stays together when roles switch.</p><div class="teams">${sides.map((side,i)=>`<button class="crew ${i?'b':'a'}" data-action="team-${i}"><i></i><strong>${side}</strong><small>${i?'Round 1 · Defend':'Round 1 · Activate'}</small></button>`).join('')}</div>${btn('Back','menu')}`);
  if (screen==='settings') html=shell('Settings',`<label class="settings-row">Bot difficulty<select id="difficulty">${['Relaxed','Standard','Expert','Auto'].map(x=>`<option ${level===x?'selected':''}>${x}</option>`).join('')}</select></label>
    <label class="settings-row">Graphics<select id="graphics">${Object.entries(graphicsPresets).map(([key,preset])=>`<option value="${key}" ${graphics===key?'selected':''}>${preset.label}</option>`).join('')}</select></label>
${performanceSettings.markup()}${touch.settingsMarkup()}
    ${inputBindings.markup()}
    <label class="settings-row">Music<input type="checkbox" id="music" ${audioToggles.enabled('music')?'checked':''}></label>
    <label class="settings-row">Sound effects<input type="checkbox" id="effects" ${audioToggles.enabled('effects')?'checked':''}></label>
    ${settingsFrom==='menu'?developer.settingsMarkup():''}${btn('Back','settings-back',true)}`);
  if (screen==='match') {
    if (paused) html=shell('Paused',`<div class="actions grid">${btn('Resume','resume',true)}${btn('Restart match','restart')}${btn('Settings','settings')}${btn('Main menu','menu')}</div>`);
    else if (guideStep!==null) {
      const {title,body,skip}=matchGuide(match.player.team,match.attack,guideStep,guideLayout);
      html=shell(title,body,`${sides[match.player.team]} · MATCH OBJECTIVES`,'',skip);
    }
    else if (!switchGuideDismissed && isSideSwitchGuide(match)) {
      const {title,body}=sideSwitchGuide(match,touch.guideLayout());
      html=shell(title,body,'HALFTIME · ROLES SWITCH');
    }
    else if (match.phase==='buy') html=shop();
    else if (match.phase==='halftime' || match.phase==='result') {
      const elimination = match.reason==='Opposing team eliminated';
      const heading = elimination ? (match.winner===match.player.team ? 'Your team won' : 'Opposing team won') : `${sides[match.winner]} win the round`;
      html=`<section class="notice"><div class="kicker">${match.phase==='halftime'?'HALFTIME · ROLES SWITCH':'ROUND COMPLETE'}</div><h2>${heading}</h2><p>${elimination?'':match.reason+' · '}${score()}</p></section>`;
    }
    else if (match.phase==='results' && !match.announcement.time && !match.feedback.killMarker) {
      const [a,b]=match.score;
      const roster=match.winningRoster();
      const mvp=roster[0] || match.standings()[0];
      html=shell(a===b?'Match drawn':`${sides[Number(b>a)]} win`,`<p class="tagline">${score()} · MVP ${mvp.name} <span class="muted">(${sides[mvp.team]})</span></p>${roster.length?winnersStage(match.winner,roster):''}<details class="results-stats"><summary>Match statistics</summary>${scoreboardTable(match)}</details><div class="actions">${btn('Play again','restart',true)}${btn('Main menu','menu')}</div>`,'FINAL SCORE · PORT MERIDIAN','results-panel');
    }
  }
  if (html!==lastOverlay) { replaceOverlay(overlay,html); lastOverlay=html; }
}

function drawHud() {
  hud.hidden=map.hidden=screen!=='match' || guideStep!==null || match.phase==='results';
  if (hud.hidden) return;
  const watching=spectator.target(match);
  const p=watching || match.player,o=match.objective,alive=match.alive(),item=gear[p.item];
  const time=Math.ceil(o.site && match.phase==='active'?o.clock:match.time);
  const objective=o.site?`Relay active at ${o.site.name}`:o.dropped?'Relay dropped':o.carrier===match.player?'You carry the relay':`${sides[match.attack]} carry the relay`;
  const canInteract=!watching && p.hp && match.phase==='active';
  const relayHint=canInteract && match.relaySite(p);
  const drop=!relayHint && canInteract && match.nearbyWeapon(p);
  const hint=relayHint ? 'Hold E' : drop ? `E · Pick up ${gear[drop.item].name}` : '';
  const html=`<div class="topbar"><span class="a">LIB · ${alive[0]} LIVE</span><strong>${score()}</strong><span class="b">CL · ${alive[1]} LIVE</span><span>ROUND ${match.round} / ${match.roundLimit}</span>${match.phase==='buy'?'':`<span>${Math.floor(time/60)}:${String(time%60).padStart(2,'0')}</span>`}<span>${match.phase.toUpperCase()}</span></div>
  <div class="objective">${objective}${hint?' · '+hint:''}${o.actor===p? `<progress value="${o.progress}" max="1"></progress>`:''}</div>
  <div class="bottom"><b class="${p.hitFlash>0?'health-hit':''}">${p.hp} HP</b><b>${item.name} · ${item.beam?beamChargeText(p):p.reload?'Reloading':p.ammo+' / '+magazineCapacity(p)}</b><b>${p.credits.toLocaleString()} CR</b><span class="ability-status">${powerUpStatus(p)}${dashStatus(p)}</span></div>`;
  if (html!==lastHud) { hud.innerHTML=html; lastHud=html; }
}

function start(side) {
  match=new Match(size,side,level,Math.random,[],rounds,mapId);
  match.player.look=look;
  match.onSound=audio.play;
  guideStep=0;
  switchGuideDismissed=false;
  guideLayout=touch.guideLayout();
  paused=false; keys.clear(); fire=false; screen='match';
}
let settingsFrom='menu';
overlay.addEventListener('submit',event=>{
  if (event.target.id!=='developer-access' || screen!=='settings' || settingsFrom!=='menu') return;
  event.preventDefault();
  developer.submitCode(event.target);
});
overlay.addEventListener('click',event=>{
  const action=event.target.closest('button')?.dataset.action;
  if (!action) return;
  audio.unlock();
  if (action==='minus') size=Math.max(1,size-1);
  if (action==='plus') size=Math.min(10,size+1);
  if (action==='map-prev' || action==='map-next') mapId=nextMap(mapId,action==='map-next'?1:-1);
  if (action==='customize') screen='customize';
  if (action==='apply-character-code') {
    const imported=applyCharacterCode(overlay);
    if (!imported) return;
    look=imported;
  }
  if (action==='teams') screen='teams';
  if (action==='menu') {screen='menu';match=null;paused=false;}
  if (action==='settings') {settingsFrom=screen;screen='settings';}
  if (action==='settings-back') screen=settingsFrom;
  if (action==='resume') paused=false;
  if (action==='restart') start(match.player.team);
  if (action==='guide-next') guideStep++;
  if (action==='guide-back') guideStep=Math.max(0,guideStep-1);
  if (action==='guide-end' || action==='guide-skip') guideStep=null;
  if (action==='switch-continue') switchGuideDismissed=true;
  if (action==='ready') {
    if (!prepared()) return;
    if (!match.markReady(match.player)) {promptPowerUp(overlay);return;}
    touch.enterFullscreen();
  }
  if (action==='round-minus') rounds--;
  if (action==='round-plus') rounds++;
  if (['minus','plus','round-minus','round-plus','map-prev','map-next'].includes(action)) saveSoloSettings();
  if (action.startsWith('team-')) start(Number(action.at(-1)));
  if (action.startsWith('power-')) match.setPowerUp(match.player,action.slice(6));
  if (action.startsWith('item-')) match.buy(match.player,Number(action.at(-1)));
  if (action==='sell') match.sell(match.player);
  display();
  if (action==='guide-next' || action==='guide-back') {
    overlay.querySelector(action==='guide-back' && guideStep>0 ? '[data-action=guide-back]' : '.match-guide .primary')?.focus();
  }
});
watchCharacterLook(saved=>{look=saved;display();});
overlay.addEventListener('input',event=>{
  if (event.target.id==='character-code') event.target.setCustomValidity('');
  if (event.target.id==='look-brightness') {
    look=saveCharacterLook({...look,brightness:Number(event.target.value)});
    previewLook(overlay,look);
  }
});
overlay.addEventListener('change',event=>{
  if (event.target.id==='look-pattern') {look=saveCharacterLook({...look,pattern:Number(event.target.value)});display();}
  if (event.target.id==='mobile-aim') touch.setAimMode(event.target.value);
  if (event.target.id==='difficulty') {
    level=event.target.value;
    if (match) match.level=level;
    saveSoloSettings();
  }
  if (event.target.id==='graphics') {
    graphics=event.target.value;
    resizeArena();
    saveSoloSettings();
  }
  if (event.target.id==='music') audioToggles.set('music',event.target.checked);
  if (event.target.id==='effects') audioToggles.set('effects',event.target.checked);
  if (performanceSettings.change(event.target) && event.target.id==='render-resolution') {
    resizeArena();
    paintedView='';
  }
});
const moveKeys=['KeyW','KeyA','KeyS','KeyD','KeyR','KeyE','Space','Tab','Escape','Shoot'];
const movementInput=()=>({
  dx:touch.move.x || Number(keys.has('KeyD'))-Number(keys.has('KeyA')),
  dy:touch.move.y || Number(keys.has('KeyS'))-Number(keys.has('KeyW')),
});
window.addEventListener('keydown',event=>{
  if (event.code==='Backslash') {
    if (!starting && screen==='menu' && !developer.modalOpen && !event.repeat && !event.ctrlKey && !event.altKey && !event.metaKey) {
      event.preventDefault();
      developer.unlock();
    }
    return;
  }
  if (developer.modalOpen) {
    if (screen==='developer' && event.code==='KeyB' && !event.repeat) {
      event.preventDefault();
      developer.dismiss();
    }
    return;
  }
  const sandbox=screen==='developer';
  const code=sandbox ? event.code : inputBindings.key(event);
  if (sandbox && !event.repeat && developer.shortcut(code)) {event.preventDefault();return;}
  if (sandbox && code==='Escape') {
    event.preventDefault();
    if (!event.repeat) {
      developer.close();
      clearInput();
      screen='menu';
      match=null;
      document.body.classList.remove('developer-mode');
      display();
    }
    return;
  }
  if (sandbox ? code==='Tab' : screen!=='match' || match.phase==='results') return;
  if (spectator.active(match) && !paused && (code==='SpectateNext' || code==='SpectatePrevious')) {
    event.preventDefault();
    if (!event.repeat) spectator.cycle(match,code==='SpectateNext'?1:-1);
    return;
  }
  if (!moveKeys.includes(code) || (code==='Tab' && paused) || (code==='Space' && (paused || match.phase!=='active'))) return;
  event.preventDefault();
  keys.add(code);
  if (event.repeat) return;
  if (code==='Shoot' && !paused && match.player.hp) fire=true;
  if (code==='Escape') { paused=!paused; clearInput(); }
  if (code==='KeyE' && !paused && match.phase==='active') pickupPressed=true;
  if (code==='Space') {
    const direction=movementInput();
    if (direction.dx || direction.dy) dashRequest=direction;
  }
});
window.addEventListener('keyup',event=>{const code=screen==='developer'?event.code:inputBindings.key(event);keys.delete(code);if (code==='Shoot') fire=false;});
function clearInput() {
  keys.clear();
  fire=false;
  pickupPressed=false;
  dashRequest=null;
}
window.addEventListener('blur',clearInput);
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden) return;
  clearInput();
  if (screen==='match' && match.phase!=='results') {
    paused=true;
    touch.show(false);
    display();
  }
});
canvas.addEventListener('pointermove',event=>{
  if (event.pointerType!=='touch') mousePoint={clientX:event.clientX,clientY:event.clientY};
});
canvas.addEventListener('pointerdown',event=>{
  if (screen!=='developer' || developer.modalOpen) return;
  event.preventDefault();
  mousePoint={clientX:event.clientX,clientY:event.clientY};
  if (!developer.edit(mapPointer(canvas,event,null),event.button) && event.button===0) fire=true;
},true);
window.addEventListener('pointerup',event=>{
  if (screen==='developer' && event.button===0) fire=false;
});

const touch=mountTouchControls(canvas,undefined,audioToggles.panel);
let camera=null;
let last=performance.now();
let nextMiniAt=0;
function frame(now) {
  const sandbox=screen==='developer';
  if (!sandbox) preparation.tick(match?.arena || arenaFor(mapId),graphics,match,match?.actors);
  if (starting) {
    if (performanceSettings.boot(now,prepared())) {
      warmNavigation(arenaFor(mapId));
      starting=false;
      last=now;
      display();
    }
    requestAnimationFrame(frame);
    return;
  }
  const dt=Math.min(.05,(now-last)/1000);
  last=now;
  audio.update(screen==='match' && match.phase==='active' && match.objective.site ? match.objective.clock : null,paused,match?.arena.id);
  touch.show(screen==='match' && !paused && match?.phase==='active' && match.player.hp);
  if (mousePoint) Object.assign(pointer,mapPointer(canvas,mousePoint,camera));
  touch.aimAt(pointer,camera,match?.player);
  if (sandbox && !developer.modalOpen || match && screen==='match' && !paused) {
    match.step(dt,{...pointer,...movementInput(),fire:fire||touch.firing(),reload:keys.has('KeyR'),use:keys.has('KeyE'),pickup:pickupPressed,dash:dashRequest});
    pickupPressed=false;
    dashRequest=null;
    touch.consumeFire();
  }
  if (sandbox) developer.update();
  if (touch.visible()) touch.setUseLabel(match.useLabel(match.player));
  audio.footsteps(screen==='match' && !paused && match?.phase==='active' ? match.player : null);
  const watching=screen==='match' ? spectator.target(match) : null;
  spectator.update(match,screen==='match' && !paused,inputBindings,drawHud);
  updateKillFeed(match,screen==='match' && !paused,now);
  camera=sandbox ? null : touch.camera(canvas,watching || match?.player,match?.objective,match?.phase,Boolean(watching));
  if (mousePoint) Object.assign(pointer,mapPointer(canvas,mousePoint,camera));
  touch.aimAt(pointer,camera,match?.player);
  const scene=screen==='match' || sandbox ? match : null;
  const animate=scene && ((!paused && scene.phase==='active') || scene.announcement.time>0 || scene.feedback.killMarker>0 || scene.feedback.hurtTime>0);
  const viewKey=`${scene?.phase}:${scene?.round}:${graphics}:${canvas.clientWidth}:${canvas.clientHeight}:${paused}:${Boolean(animate)}:${watching?.team}:${watching?.slot}`;
  if ((!scene || prepared() || scene.phase==='active') && (animate || scene!==paintedMatch || viewKey!==paintedView) && performanceSettings.canPaint(now)) {
    paint(context,scene,scene && !paused && !watching?pointer:null,false,graphics,camera);
    if (scene && !map.hidden && (scene!==paintedMatch || viewKey!==paintedView || now>=nextMiniAt)) {
      paint(minimap,scene,null,true);
      nextMiniAt=now+80;
    }
    paintedMatch=scene;
    paintedView=viewKey;
  }
  drawHud();
  display();
  board.hidden=!(match && screen==='match' && !paused && keys.has('Tab') && match.phase!=='results');
  if (!board.hidden) {
    const html=shell('Scoreboard',`<p>${score()}</p>${scoreboardTable(match)}`);
    if (html!==lastBoard) {board.innerHTML=html;lastBoard=html;}
  }
  requestAnimationFrame(frame);
}
display();
requestAnimationFrame(frame);
