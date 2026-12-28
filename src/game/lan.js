import './strike.css';
import './lan.css';
import { applyCharacterCode,carryCharacterLook,characterFigure,characterSettings,loadCharacterLook,previewLook,saveCharacterLook,watchCharacterLook } from './character-look.js';
import { mapPointer } from './mobile-camera.js';
import { mountTouchControls } from './touch-controls.js';
import { Match,gear,magazineCapacity,objectiveHearingRange,shotInterval,shotPaths,weaponDamage } from './match.js';
import { width,height,mapScale,sides,colors,arenaFor } from './arena.js';
import { createRoundPreparation,paint } from './arena-art.js';
import { unpackActors } from './lan-wire.js';
import { createLanMotion } from './lan-motion.js';
import { mountAudioToggles,beamChargeText,equipmentByPrice,powerUpPicker,powerUpStatus,promptPowerUp,replaceOverlay,roundStepper,damageUnit,scoreboardTable,mapPicker,nextMap,menuPreview,sellWeaponButton,dashStatus,weaponPreview } from './match-controls.js';
import { createStrikeAudio } from './strike-audio.js';
import { matchSettings,saveSettings } from './game-settings.js';
import { createInputBindings } from './input-bindings.js';
import { createSpectator } from './spectator.js';
import { createKillFeed } from './kill-feed.js';
import { isSideSwitchGuide,matchGuide,sideSwitchGuide } from './match-guide.js';
import { createDisplayPerformance } from './display-performance.js';

const canvas=document.querySelector('#arena'), context=canvas.getContext('2d');
const mini=document.querySelector('#map'), miniContext=mini.getContext('2d');
const overlay=document.querySelector('#overlay'), hud=document.querySelector('#hud');
const board=document.querySelector('#board');
let lastBoard='';
document.documentElement.style.setProperty('--liberals',colors[0]);
document.documentElement.style.setProperty('--counter-liberals',colors[1]);
const notices=document.querySelector('#lan-notices');
const audio=createStrikeAudio();
const audioToggles=mountAudioToggles(audio);
let lastSound=0, shotSequence=0, nextShotAt=0, localBeam;
const pendingShots=new Map();
const motion=createLanMotion();
const preparation=createRoundPreparation();
const performanceSettings=createDisplayPerformance(overlay);
const resizeArena=()=>performanceSettings.resize(canvas,Math.round(width/mapScale));
resizeArena();
let starting=true;
let needsPaint=true, lastFrame=performance.now(), pollTimer;
let nextMiniAt=0;
let lastPollStartedAt=-Infinity;
let lastNotice=0, ending=false, tabPauseRequested=false;
const mainMenu=new URL('/',location.href);
const query=new URLSearchParams(location.search);
const lanSetup=query.get('mode')==='lan';
const legacyWifiHost=query.get('wifi')==='host';
const wifiRoom=legacyWifiHost ? null : query.get('wifi');
if (legacyWifiHost) history.replaceState(null,'','/online');
let wifiTransport,hostingWifi=false,creatingRoom=false;
const hosted=document.documentElement.hasAttribute('data-online-host');
const keys=new Set(), pointer={x:600,y:360};
let mousePoint, beamSeenTime, choosingPower=false;
let session, state, view, requestInFlight=false, online=false, held=false, firePressed=false, error='';
const spectator=createSpectator(canvas);
const updateKillFeed=createKillFeed();
const inputBindings=createInputBindings(overlay,canvas,()=>spectator.active(view) && !state?.pausedBy && !ending);
const controlSettings=()=>performanceSettings.markup()+touch.settingsMarkup()+inputBindings.markup();
let inviteBase,standardInviteBase,internetMode=hosted,connecting=false;
let pendingJoin=null, joinTimer;
let entryScreen=legacyWifiHost?'create':query.has('room') || wifiRoom?'join':'menu',publicRooms=[],rematchSettings=false;
let directoryTimer,directoryAbort,checkingWifiRooms=false,scanningDirectory=false,directoryPointer=null;
let roomAccess={publicRoom:true,requiresCode:true},directWifi=false;
let createCode='',replacementCode='';
const listedCodes=new Map();
let customizing=false, look=loadCharacterLook(), rejoinOffer=null, storedSession=null;
const resumeKey='laser-strike-online-room';
const guideKey='laser-strike-finished-guide';
const switchGuideKey='laser-strike-finished-switch-guide';
let guideMatch,guideStep=null,guideLayout,switchGuideDismissed=false;
const lobbySettings=matchSettings('lobby');
let name=lobbySettings.name, roomCode=(query.get('room') || '').replace(/\D/g,'').slice(0,6), markup='', pickupPressed=false, dashRequest=null;
const saveLobbySettings=()=>saveSettings('lobby',Object.assign(lobbySettings,{name}));
const escape = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const button = (text,action,primary='',loading=false) => `<button type="button" class="${loading?'preparing':primary}" data-action="${action}" ${loading?'disabled aria-busy="true"':''}>${text}</button>`;
function accessOptions({publicRoom,requiresCode}) {
  return `<label class="settings-row">Room visibility <select id="room-visibility"><option value="private">Private</option><option value="public" ${publicRoom?'selected':''}>Public</option></select></label>
    <label class="settings-row">Require room code <select id="room-lock" ${publicRoom?'':'disabled'}><option value="yes">Yes</option><option value="no" ${requiresCode===false?'selected':''}>No</option></select></label>`;
}
function codeEditor() {
  if (!state.host) return '';
  return `<form id="change-room-code"><label class="settings-row">New room code <input name="new-code" type="text" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="${escape(state.code)}" value="${escape(replacementCode)}" required></label>
    <button type="submit">Change room code</button></form>`;
}
const prepared=()=>preparation.readyFor(view?.arena || arenaFor(state?.mapId),'low',view?.id);
const panel = (title,body,headingAside='') => `<section class="panel lan-panel"><div class="kicker">LASER STRIKE 2 · ${hosted?'ONLINE':'LAN EDITION'}</div><div class="panel-heading"><h1>${title}</h1>${headingAside}</div>${error?`<p class="lan-error" role="alert">${escape(error)}</p>`:''}${body}</section>`;
const title = 'LASER <span>STRIKE 2</span>';
const controls = '<p class="tagline">WASD move, mouse aim and shoot, Space dash, R reload, E interact, hold Tab for scoreboard</p>';

async function api(action, data={}) {
  if (wifiTransport) return wifiTransport(action,{...session,...data});
  const response=await fetch('/lan-api/'+action,{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...session,...data}),keepalive:action==='pause' && data.paused===true,signal:AbortSignal.timeout(4000)});
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('The LAN host is unavailable.');
  const result=await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error),{status:response.status});
  return result;
}

function leaveWifiHosting() {
  if (!hostingWifi) return;
  wifiTransport.retire();
  wifiTransport=null;
  hostingWifi=false;
  internetMode=hosted;
  inviteBase=standardInviteBase;
}

function rememberRoom(value) {
  storedSession=value;
  try {
    if (value) localStorage.setItem(resumeKey,JSON.stringify(value));
    else localStorage.removeItem(resumeKey);
  } catch {}
}

async function checkRejoin() {
  if (!internetMode) return;
  try {
    const saved=storedSession || JSON.parse(localStorage.getItem(resumeKey) || 'null');
    if (!saved) return;
    storedSession=saved;
    rejoinOffer=await api('rejoin-info',saved);
  } catch(error) {
    if (error.status===404) rememberRoom(null);
  }
}

function stopInput() {
  keys.clear();
  held=false;
  firePressed=false;
  pickupPressed=false;
  dashRequest=null;
  localBeam=null;
  pendingShots.clear();
}

function announce(message) {
  const note=document.createElement('p');
  note.textContent=message;
  notices.append(note);
  setTimeout(()=>note.remove(),5000);
}

function hostLeft() {
  if (ending) return;
  ending=true;
  if (internetMode) rememberRoom(null);
  session=null;
  clearTimeout(pollTimer);
  stopInput();
  display();
  setTimeout(()=>location.replace(mainMenu),2200);
}

function accept(next) {
  if (ending) return;
  if (next.ended) {hostLeft();return;}
  if (state && state.roomId===next.roomId && next.serial<state.serial) return;
  if (session && next.code && session.code!==next.code) {
    session.code=next.code;
    replacementCode='';
    if (internetMode) rememberRoom(session);
  }
  if (next.pausedBy!==state?.pausedBy) stopInput();
  state=next;
  if (internetMode && next.match?.phase==='results') rememberRoom(null);
  for (const note of next.notices || []) {
    if (note.id<=lastNotice) continue;
    announce(note.message);
    lastNotice=note.id;
  }
  if (!next.match) {view=null;motion.receive(null);needsPaint=true;return;}
  const snapshot=next.match;
  if (guideMatch!==snapshot.id) {
    customizing=false;
    rematchSettings=false;
    guideMatch=snapshot.id;
    let completed=false;
    switchGuideDismissed=false;
    try {
      completed=sessionStorage.getItem(guideKey)===guideMatch;
      switchGuideDismissed=sessionStorage.getItem(switchGuideKey)===guideMatch;
    } catch {}
    guideStep=completed ? null : 0;
    guideLayout=touch.guideLayout();
  }
  if (snapshot.round!==1 || snapshot.phase!=='buy' || next.isReady) guideStep=null;
  if (snapshot.actorRows) snapshot.actors=unpackActors(snapshot.actorRows);
  if (view?.round!==snapshot.round || snapshot.phase!=='active') {
    pendingShots.clear();
    nextShotAt=0;
    localBeam=null;
  }
  for (const [sequence] of pendingShots) if (sequence<=(next.shotAck || 0)) pendingShots.delete(sequence);
  const {actors,objective}=snapshot;
  const id=next.seats[0];
  for (const sound of next.sounds || []) {
    if (sound.id<=lastSound) continue;
    lastSound=sound.id;
    if (sound.name==='shot' && sound.actor===id) continue;
    const remoteShot=['shot','burst-shot','beam','reload','dash'].includes(sound.name) && sound.actor!==id;
    const remoteImpact=(sound.name==='hit' || sound.name==='eliminate') && sound.actor!==id && sound.source!==id;
    const remoteObjective=(sound.name==='planting' || sound.name==='defusing') && sound.actor!==id;
    const gap=remoteShot || remoteImpact || remoteObjective ? Math.hypot(sound.x-actors[id].x,sound.y-actors[id].y) : 0;
    const volume=remoteObjective ? Math.max(0,1-gap/objectiveHearingRange) :
      remoteShot ? Math.max(0,.55-gap/1100) : remoteImpact ? Math.max(0,.65-gap/850) : 1;
    audio.play(sound.name==='burst-shot' ? 'shot' : sound.name,{bot:remoteShot && (sound.name==='shot' || sound.name==='beam'),volume,weapon:sound.weapon});
  }
  const clockOffset=performance.now()-snapshot.serverTime;
  view=Object.assign(Object.create(Match.prototype),snapshot,{
    arena:arenaFor(next.mapId),player:actors[id],localNetwork:!internetMode,
    traces:snapshot.traces.filter(trace=>trace.shooter!==id || trace.burstFollowup || trace.zapOnly),
    feedback:snapshot.feedback,announcement:{time:0},
    killFeed:(snapshot.killFeed || []).map(entry=>({...entry,expiresAt:entry.expiresAt+clockOffset})),
    objective:{...objective,actor:actors[objective.actor],carrier:actors[objective.carrier]},
  });
  motion.receive(view);
  needsPaint=true;
  pauseHiddenMatch();
}

function publicRoomResults() {
  return `${publicRooms.length ? publicRooms.map(room=>`<form class="public-room" data-public-id="${escape(room.id)}" ${room.wifi?`data-wifi="${escape(room.wifi)}"`:''}>
      <strong>${escape(room.host)}</strong><span>${escape(arenaFor(room.mapId).name)} · ${room.count}/${room.capacity} · ${room.locked?'Locked':'Open'}${room.wifi?' · Local Wi‑Fi':''}</span>
      ${room.locked?`<label>Code <input name="public-code" value="${escape(listedCodes.get(room.id) || '')}" maxlength="6" pattern="[0-9]{6}" inputmode="numeric" autocomplete="off" required></label>`:''}
      <button type="submit" ${room.count>=room.capacity?'disabled':''}>${room.count>=room.capacity?'Full':'Join'}</button></form>`).join(''):checkingWifiRooms?'':'<p class="tagline">No public rooms available.</p>'}
      ${checkingWifiRooms?'<p class="tagline" role="status">Checking local Wi‑Fi rooms…</p>':''}`;
}

function redrawPublicRooms() {
  const results=overlay.querySelector('#public-room-results');
  if (!results || directoryPointer!==null || results.contains(document.activeElement)) return;
  const html=publicRoomResults();
  if (results.dataset.markup!==html) {
    results.innerHTML=html;
    results.dataset.markup=html;
  }
}

function entryMenu() {
  const playerName=`<label class="settings-row">Your name <input id="player-name" maxlength="24" placeholder="Player name" value="${escape(name)}"></label>`;
  const options=`<div class="actions">${button('Customize character','customize')}${button('Back','entry-menu')}</div>`;
  if (entryScreen==='create') return panel('Create a room',`${hosted && !wifiRoom?`<label class="settings-row wifi-option">Host only for people on the same local Wi‑Fi <input id="direct-wifi" type="checkbox" ${directWifi?'checked':''}><span aria-hidden="true">${directWifi?'✓':'×'}</span></label>`:''}
    ${playerName}${accessOptions(roomAccess)}
    <form id="create-room-form"><label class="settings-row">Custom room code <input name="custom-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off" placeholder="Auto-generate" value="${escape(createCode)}"></label>
      <div class="actions"><button type="submit" class="primary" ${creatingRoom?'disabled':''}>Create room</button></div></form>${options}`);
  if (entryScreen==='join') return panel('Join a room',`${playerName}
    <form id="join-form"><h2>${wifiRoom?'Join Wi‑Fi room':'Join using a room code'}</h2><label class="settings-row">Room code <input id="room-code" name="room-code" maxlength="6" inputmode="numeric" pattern="[0-9]{6}" autocomplete="off" placeholder="123456" value="${escape(roomCode)}" required></label>
      ${wifiRoom && roomCode?'<p class="tagline">Direct connection ready. Select Join room to ask the host to let you in.</p>':''}
      <button class="primary">Join room</button></form>
    <section class="public-rooms"><div class="settings-row"><h2>Public rooms</h2>${button('Refresh','refresh-rooms')}</div>
      <div id="public-room-results">${publicRoomResults()}</div></section>${options}`);
  return panel(title,`<div class="actions">${!wifiRoom?button('Create room','entry-create','primary'):''}${button('Join room','entry-join')}${button('Customize character','customize')}</div>
    ${controlSettings()}<a class="lan-link" href="/">Back</a>`);
}

async function refreshRooms() {
  clearTimeout(directoryTimer);
  const inDirectory=()=>online && !state && !pendingJoin && !customizing && !document.hidden && entryScreen==='join';
  if (!inDirectory() || scanningDirectory) return;
  scanningDirectory=true;
  const abort=new AbortController();
  directoryAbort=abort;
  const redraw=()=>{if (inDirectory()) redrawPublicRooms();};
  checkingWifiRooms=false;
  try {
    const {rooms}=await api('rooms');
    if (!inDirectory() || abort.signal.aborted) return;
    publicRooms=rooms.filter(room=>!room.wifi);
    const local=rooms.filter(room=>room.wifi);
    checkingWifiRooms=local.length>0;
    redraw();
    if (!local.length) return;
    const {canReachBrowserLan}=await import('./browser-lan.js');
    const check=async()=>{
      while (inDirectory() && !abort.signal.aborted && local.length) {
        const room=local.shift();
        if (await canReachBrowserLan(room.wifi,abort.signal) && inDirectory() && !abort.signal.aborted) {
          publicRooms.push(room);
          redraw();
        }
      }
    };
    await Promise.all([check(),check(),check()]);
  } catch (e) {
    if (inDirectory()) {error=e.message;display();}
  } finally {
    directoryAbort=null;
    scanningDirectory=false;
    if (inDirectory()) {
      checkingWifiRooms=false;
      redraw();
      directoryTimer=setTimeout(refreshRooms,8000);
    }
  }
}

function stopRoomDiscovery() {
  clearTimeout(directoryTimer);
  directoryAbort?.abort();
}

overlay.addEventListener('focusout',()=>{
  if (!state && entryScreen==='join') requestAnimationFrame(redrawPublicRooms);
});
overlay.addEventListener('pointerdown',event=>{
  if (event.target.closest('#public-room-results')) directoryPointer=event.pointerId;
});
for (const type of ['pointerup','pointercancel']) addEventListener(type,event=>{
  if (directoryPointer!==event.pointerId) return;
  directoryPointer=null;
  requestAnimationFrame(redrawPublicRooms);
});

function lobby() {
  const invite=new URL(inviteBase || location.href);
  invite.searchParams.set('room',state.code);
  const teams=sides.map((side,team)=>{
    const players=state.players.filter(player=>player.team===team);
    const current=team===state.team, full=players.length>=state.size;
    return `<section class="lan-team" style="--team-color:${colors[team]}">
      <h2>${side} <span>${players.length} / ${state.size}</span></h2>
      <ul class="lan-roster">${players.map(player=>`<li>${characterFigure(team,player.look)}<span>${escape(player.name)} · ${side}</span>
        ${state.host && !player.isHost ? `<button type="button" class="kick-player" data-action="kick-${escape(player.id)}" aria-label="Kick ${escape(player.name)}" title="Kick ${escape(player.name)}">×</button>` : ''}</li>`).join('')}</ul>
      <button data-action="team-${team}" aria-pressed="${current}" ${current||full?'disabled':''}>${current?'Your team':full?'Team full':'Join '+side}</button>
    </section>`;
  }).join('');
  const fields=state.host ? `<form id="room-settings">
    <label class="settings-row">Players per team <select id="roster-size">${Array.from({length:10},(_,i)=>i+1).map(n=>`<option value="${n}" ${n===state.size?'selected':''}>${n}v${n}</option>`).join('')}</select></label>
    ${roundStepper(state.rounds)}
    <label class="settings-row">Bot difficulty <select id="bot-level">${['Relaxed','Standard','Expert','Auto'].map(level=>`<option ${level===state.level?'selected':''}>${level}</option>`).join('')}</select></label>
    </form>` : `<p class="tagline">${state.size}v${state.size} · ${state.level} bots · Waiting for host · ${state.rounds} rounds</p>`;
  const requests=state.requests?.length ? `<section class="join-requests"><h2>Join requests</h2>${state.requests.map(({id,name})=>`<div class="settings-row"><span>${escape(name)} wants to join</span><div class="stepper">${button('Accept','accept-'+id,'primary')}${button('Decline','decline-'+id)}</div></div>`).join('')}</section>` : '';
  return panel('Room '+state.code,`<p class="tagline">${state.players.length} / ${state.size*2} players · ${hostingWifi?'Share this link with players on your Wi‑Fi and keep this tab open.':internetMode?'Share the room link with your friends.':'Share the room link with players on the same Wi‑Fi.'}</p>
    ${requests}${state.host?accessOptions(state):`<p>${state.publicRoom ? state.requiresCode?'Public · Locked':'Public · Open' : 'Private'}</p>`}${codeEditor()}<label class="settings-row">Room link <input id="room-invite" readonly value="${escape(invite.href)}"></label>
    <div class="actions">${button('Copy room link','copy-invite')}</div>
    <div class="lan-teams">${teams}</div><p class="tagline">Bots fill empty slots when the match starts.</p>${fields}${mapPicker(arenaFor(state.mapId),state.host)}${controlSettings()}${controls}
    <div class="actions menu-actions">${state.host?button('Start match','start','primary',!prepared()):''}${button('Customize character','customize')}${button('Leave room','leave')}</div>`);
}

// Project only the supply desk. Polls keep updating the authoritative match underneath.
let pendingShop=null;
function shop() {
  const pending=pendingShop;
  const ready=state.isReady || pending?.action==='ready';
  const count=state.ready+Number(!state.isReady && pending?.action==='ready');
  return panel('Equipment',`<p class="tagline">${count} / ${state.players.length} ready${pending?" · Saving…":""}</p>${state.seats.map((slot,index)=>{
    const actor={...view.actors[slot]};
    if (pending?.action==='buy' && pending.data.seat===index && !actor.bought) {
      actor.credits-=gear[pending.data.item].cost;
      actor.previousItem=actor.item;
      actor.item=pending.data.item;
      actor.bought=true;
    }
    if (pending?.action==='sell' && pending.data.seat===index && actor.bought) {
      actor.credits+=gear[actor.item].cost;
      actor.item=actor.previousItem;
      actor.bought=false;
    }
    return `<h2>${escape(actor.name)} · ${actor.credits} CR</h2><div class="lan-equipment">${equipmentByPrice.map(({item,index:i})=>`
      <button data-action="buy-${index}-${i}" ${i===actor.item||actor.bought||actor.credits<item.cost||state.isReady||pending?'disabled':''}><span class="shop-item">${weaponPreview(i)}<span>${item.name} · ${i===actor.item?'Owned':item.cost+' CR'}<small>${weaponDamage(actor,item)} HP per ${damageUnit(actor,item)}</small></span></span></button>`).join('')}</div>${sellWeaponButton(actor,state.isReady || Boolean(pending),`sell-${index}`)}`;
  }).join('')}<div class="actions">${ready?'':button('Start','ready','primary',Boolean(pending) || !prepared())}</div>`,
  view.round===1 ? powerUpPicker(pending?.action==='power-up' ? {...view.player,powerUp:pending.data.powerUp} : view.player) : '');
}

function pauseHiddenMatch() {
  if (!document.hidden || tabPauseRequested || !session || !view || view.phase==='results' || ending) return;
  tabPauseRequested=true;
  if (!state?.pausedBy) act('pause',{paused:true});
}

function canShowScoreboard() {
  return view && !state?.pausedBy && !ending;
}

function displayScoreboard() {
  board.hidden=!(canShowScoreboard() && keys.has('Tab'));
  if (board.hidden) return;
  const next=view.phase==='results' ?
    `<section class="panel"><h1>Play again</h1><ul class="lan-roster">${state.players.map(player=>`<li>${escape(player.name)} · ${player.replayReady?'Ready':'Waiting'}</li>`).join('')}</ul></section>` :
    `<section class="panel"><h1>Scoreboard</h1><p>${view.score.join(' : ')}</p>${scoreboardTable(view,escape)}</section>`;
  if (lastBoard!==next) {board.innerHTML=next;lastBoard=next;}
}

function customizePanel() {
  const teams=state ? [state.team] : [0,1];
  return panel('Customize character',`${characterSettings(look,teams)}
    <div class="actions">${button('Done','save-look','primary')}</div>`);
}

function rematchPanel() {
  const ready=state.players.filter(player=>player.replayReady).length;
  const heading=view.score[0]===view.score[1]?'Match drawn':sides[view.winner]+' win';
  return panel(heading,`<p class="tagline">${view.score.join(' : ')} · ${ready}/${state.players.length} ready to play again</p>
    <p class="tagline"><kbd>${inputBindings.label('Tab')}</kbd> View who’s ready</p>
    ${!state.host && !state.rematch?'<p role="status">Waiting for host…</p>':''}
    <div class="actions">
      <button type="button" class="primary" data-action="replay" ${(!state.host&&!state.rematch || state.replayReady)?'disabled':''}>${state.replayReady?'Ready to play again':'Play again'}</button>
      ${state.host?button('Room main menu','room-lobby'):''}
      ${state.host&&state.rematch?button('Force start','force-replay'):''}
      ${button('Settings','rematch-settings')}${button('Customize character','customize')}${button('Leave room','leave')}
    </div>${codeEditor()}`);
}

function display() {
  if (starting) return;
  menuPreview(!view?arenaFor(state?.mapId):null);
  displayScoreboard();
  audioToggles.show(!ending && !lanSetup);
  let html;
  if (ending) html=panel('Host has left the match',`<a class="lan-link" href="${mainMenu.href}">Main menu</a>`);
  else if (lanSetup) html=panel('Play LAN',`<p class="tagline">Enter the IP address or invite link of a running LAN host on your Wi‑Fi.</p>
    <form id="lan-address-form">
      <label class="settings-row">LAN host address <input name="lan-address" type="text" inputmode="url" autocomplete="off" placeholder="192.168.1.25" required></label>
      <button class="primary" type="submit">Connect to LAN</button>
    </form>
    <div class="actions"><a class="lan-link" href="${escape(carryCharacterLook('http://localhost:5188/lan.html'))}">Open local LAN</a><a class="lan-link" href="/">Back</a></div>`);
  else if (connecting) html=panel(title,`<p class="tagline" role="status">${wifiRoom?'Connecting to browser Wi‑Fi…':hosted?'Connecting to the online server…':'Looking for the LAN server…'}</p><a class="lan-link" href="/">Back</a>`);
  else if (!online) html=panel(title,`<p class="tagline">${hosted?'The online server couldn’t be reached.':'LAN rooms run on the host laptop. Ask the host to start the LAN server and share the room link. Open that link while connected to the same Wi‑Fi.'}</p>
    <div class="actions">${button('Try again','retry','primary')}<a class="lan-link" href="/">Back</a></div>`);
  else if (customizing) html=customizePanel();
  else if (rejoinOffer && !state) html=panel('Rejoin your match?',`<p class="tagline">Return to room ${escape(rejoinOffer.code)} as ${escape(rejoinOffer.name)}.</p><div class="actions">${button('Rejoin','rejoin','primary')}${button('Not now','skip-rejoin')}</div>`);
  else if (pendingJoin && !state) html=panel('Waiting for host',`<p class="tagline">Your request to join room ${escape(pendingJoin.code)} was sent.</p><div class="actions">${button('Cancel request','cancel-join')}</div>`);
  else if (!state) html=entryMenu();
  else if (!view) html=lobby();
  else if (state.pausedBy) html=panel('Match paused',`<p class="tagline">Paused by ${escape(state.pausedBy)}</p>${controlSettings()}${codeEditor()}<div class="actions">${button('Resume match','pause','primary')}${button('Leave match','leave')}</div>`);
  else if (guideStep!==null) {
    const {title,body,skip}=matchGuide(view.player.team,view.attack,guideStep,guideLayout);
    html=panel(title,body,skip);
  }
  else if (!switchGuideDismissed && isSideSwitchGuide(view) && (view.phase==='halftime' || !state.isReady)) {
    const {title,body}=sideSwitchGuide(view,touch.guideLayout());
    html=panel(title,body);
  }
  else if (view.phase==='buy') html=shop();
  else if (view.phase==='results' && rematchSettings) html=panel('Settings',`${controlSettings()}<div class="actions">${button('Back','close-rematch-settings')}${button('Leave room','leave')}</div>`);
  else if (view.phase==='results' && !view.feedback.killMarker) html=rematchPanel();
  else if (view.phase==='result' || view.phase==='halftime') html=`<section class="notice">${view.phase==='halftime'?'<div class="kicker">HALFTIME · ROLES SWITCH</div>':''}<h2>${sides[view.winner]} win the round</h2><p>${view.score.join(' : ')} · ${escape(view.reason)}</p></section>`;
  else html='';
  if (html!==markup) {replaceOverlay(overlay,html);markup=html;}
  hud.hidden=!view || ending || guideStep!==null;
  if (!hud.hidden) {
    const clock=Math.ceil(view.objective.site && view.phase==='active' ? view.objective.clock : view.time);
    const watching=spectator.target(view);
    const players=(watching ? [watching] : state.seats.map(id=>view.actors[id])).map(a=>{
      const drop=!watching && a.hp && view.nearbyWeapon(a);
      return `<b>${watching?'':escape(a.name)+' · '}<span class="${a.hitFlash>0?'health-hit':''}">${a.hp} HP</span> · ${gear[a.item].name} · ${gear[a.item].beam ? beamChargeText(a) : 'Ammo '+(!watching ? predictedAmmo(a) : a.ammo)+'/'+magazineCapacity(a)}${a.reload?' · Reloading':''}${drop?' · Pick up '+gear[drop.item].name:''}${watching?' · '+a.credits.toLocaleString()+' CR':''}</b><span class="ability-status">${powerUpStatus(a)}${dashStatus(a)}</span>`;
    }).join('');
    const status=view.objective.site ? 'Relay active at '+view.objective.site.name : view.objective.dropped ? 'Relay dropped' : 'Relay carried by '+(view.objective.carrier?.name || sides[view.attack]);
    const next=`<div class="topbar">Round ${view.round} / ${view.roundLimit} · ${view.score.join(' : ')}${view.phase==='buy'?'':` · ${clock}s`} · Room ${escape(state.code)}</div><div class="objective">${escape(status)}</div><div class="bottom">${players}</div>`;
    if(hud.dataset.render!==next){hud.innerHTML=next;hud.dataset.render=next;}
  }
}

const touch=mountTouchControls(canvas,()=>schedulePoll(0),audioToggles.panel);
let camera=null;
const movementInput=()=>({
  dx:touch.move.x || +keys.has('KeyD')-+keys.has('KeyA'),
  dy:touch.move.y || +keys.has('KeyS')-+keys.has('KeyW'),
});

function controlsNow() {
  if (mousePoint) Object.assign(pointer,mapPointer(canvas,mousePoint,camera));
  touch.aimAt(pointer,camera,view?.player);
  const beam=gear[view?.player.item]?.beam;
  return {...pointer,...movementInput(),
    fire:beam&&(held||firePressed||touch.firing()),seenTime:beam ? beamSeenTime : undefined,
    reload:!beam && (keys.has('KeyR') || Boolean(held && view?.player.ammo===0)),use:keys.has('KeyE'),pickup:pickupPressed,dash:dashRequest};
}

function schedulePoll(delay) {
  clearTimeout(pollTimer);
  if (view?.phase==='active') delay=Math.max(delay,(internetMode?33:20)-(performance.now()-lastPollStartedAt));
  if (session) pollTimer=setTimeout(poll,delay);
}

async function poll() {
  if (!session || requestInFlight) return;
  const current=session;
  const startedAt=performance.now();
  lastPollStartedAt=startedAt;
  requestInFlight=true;
  try {
    const commands=!document.hidden && view?.phase==='active' && !state.pausedBy ? [controlsNow()] : [];
    pickupPressed=false;
    dashRequest=null;
    if (gear[view?.player.item]?.beam) {firePressed=false;touch.consumeFire();}
    const next=await api('sync',{commands,compact:true,soundAfter:lastSound});
    if (session===current) {
      accept(next);
      display();
    }
  } catch(e) {
    if (session===current) {
      error=e.message;
      if (e.status===403 || e.status===404) {
        session=null;state=null;view=null;entryScreen='menu';motion.receive(null);needsPaint=true;
        if (wifiRoom) {location.replace('/online');return;}
        leaveWifiHosting();
        await checkRejoin();
      }
      display();
    }
  } finally {
    requestInFlight=false;
    const active=view?.phase==='active' && !state?.pausedBy;
    const delay=active ? Math.max(8,(internetMode?40:24)-(performance.now()-startedAt)) : 125;
    schedulePoll(delay);
  }
}

async function act(action,data) {
  const shopping=['buy','sell','power-up','ready'].includes(action);
  if (shopping && pendingShop) return;
  if (shopping) {
    pendingShop={action,data};
    display();
  }
  audio.unlock();
  error='';
  try {
    const result=await api(action,data);
    if (action==='join' && result.wifi) {
      const invite=new URL('/online',location.origin);
      invite.searchParams.set('wifi',result.wifi);
      invite.searchParams.set('room',data.code);
      location.assign(invite);
      return;
    }
    if (action==='join-status' && pendingJoin!==data) return;
    if (result.pending) {
      if (action==='join') pendingJoin=result;
      clearTimeout(joinTimer);
      joinTimer=setTimeout(()=>{if (pendingJoin) act('join-status',pendingJoin);},500);
      display();
      return;
    }
    if (result.token) {
      pendingJoin=null;
      clearTimeout(joinTimer);
      lastNotice=0;
      lastSound=0;
      pendingShots.clear();
      nextShotAt=0;
      session={token:result.token,code:result.code,epoch:result.epoch || 0};
      if (internetMode) rememberRoom(session);
      shotSequence=Math.max(shotSequence,result.shotAck || 0);
      rejoinOffer=null;
    }
    if (action==='settings') {
      Object.assign(lobbySettings,{size:result.size,rounds:result.rounds,level:result.level,mapId:result.mapId});
      saveLobbySettings();
    }
    if (action==='leave' && !result.ended) {
      if (internetMode) rememberRoom(null);
      session=null;state=null;view=null;motion.receive(null);needsPaint=true;
      entryScreen='menu';
      rematchSettings=customizing=false;
      notices.replaceChildren();
      stopInput();
      if (wifiRoom) {location.replace('/online');return;}
      leaveWifiHosting();
    }
    else accept(result);
    schedulePoll(0);
  } catch(e) {
    if (action==='join-status') {
      if (pendingJoin!==data) return;
      pendingJoin=null;
    }
    error=e.message;
  } finally {
    if (shopping) pendingShop=null;
  }
  display();
}

watchCharacterLook(saved=>{look=saved;display();});
overlay.addEventListener('input',event=>{
  if (event.target.name==='lan-address') event.target.setCustomValidity('');
  if (event.target.id==='character-code') event.target.setCustomValidity('');
  if (event.target.id==='player-name') name=event.target.value;
  if (event.target.id==='room-code') roomCode=event.target.value=event.target.value.replace(/\D/g,'').slice(0,6);
  if (event.target.name==='custom-code') createCode=event.target.value=event.target.value.replace(/\D/g,'').slice(0,6);
  if (event.target.name==='new-code') replacementCode=event.target.value=event.target.value.replace(/\D/g,'').slice(0,6);
  if (event.target.name==='public-code') {
    const code=event.target.value=event.target.value.replace(/\D/g,'').slice(0,6);
    listedCodes.set(event.target.form.dataset.publicId,code);
  }
  if (event.target.id==='look-brightness') {
    look=saveCharacterLook({...look,brightness:Number(event.target.value)});
    previewLook(overlay,look,state ? [state.team] : [0,1]);
  }
});
overlay.addEventListener('change',event=>{
  if (performanceSettings.change(event.target)) {
    if (event.target.id==='render-resolution') {resizeArena();needsPaint=true;}
    return;
  }
  if (event.target.id==='player-name') saveLobbySettings();
  if (event.target.id==='direct-wifi') {
    directWifi=event.target.checked;
    event.target.nextElementSibling.textContent=directWifi?'✓':'×';
    return;
  }
  if (event.target.id==='room-visibility' || event.target.id==='room-lock') {
    const publicRoom=overlay.querySelector('#room-visibility').value==='public';
    const requiresCode=!publicRoom || overlay.querySelector('#room-lock').value==='yes';
    if (state) act('visibility',{publicRoom,requiresCode});
    else {
      roomAccess={publicRoom,requiresCode};
      display();
    }
    return;
  }
  if (event.target.id==='mobile-aim') {touch.setAimMode(event.target.value);display();return;}
  if (event.target.id==='look-pattern') {
    look=saveCharacterLook({...look,pattern:Number(event.target.value)});
    display();
  }
  if (event.target.closest('#room-settings')) {
    act('settings',{size:Number(document.querySelector('#roster-size').value),rounds:state.rounds,level:document.querySelector('#bot-level').value});
  }
});
overlay.addEventListener('submit',async event=>{
  event.preventDefault();
  if (event.target.id==='lan-address-form' && lanSetup) {
    const field=event.target.elements.namedItem('lan-address');
    const address=field.value.trim();
    try {
      const url=new URL(address.includes('://') ? address : 'http://'+address);
      const localHost=/^(localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/;
      if (!['http:','https:'].includes(url.protocol) || url.username || url.password || !localHost.test(url.hostname)) throw new Error();
      if (!url.port) url.port='5188';
      url.pathname='/lan.html';
      url.searchParams.delete('mode');
      url.searchParams.delete('start');
      location.assign(carryCharacterLook(url.href));
    } catch {
      field.setCustomValidity('Enter a local IP address or a LAN invite link.');
      field.reportValidity();
    }
    return;
  }
  if (event.target.id==='create-room-form') {
    if (creatingRoom) return;
    saveLobbySettings();
    creatingRoom=true;
    error='';
    display();
    try {
      if (!directWifi) leaveWifiHosting();
      if (hosted && directWifi && !wifiTransport) {
        const {hostBrowserLan}=await import('./browser-lan.js');
        wifiTransport=await hostBrowserLan();
        ({inviteBase,internetMode}=await api('info'));
        hostingWifi=true;
      }
      await act('create',{name,look,settings:{...lobbySettings,...roomAccess},customCode:createCode});
    } catch (e) {error=e.message;}
    finally {creatingRoom=false;display();}
  }
  if (event.target.id==='change-room-code') act('change-code',{newCode:replacementCode});
  if (event.target.id==='join-form') {
    stopRoomDiscovery();
    roomCode=event.target.elements.namedItem('room-code').value.trim();
    saveLobbySettings();
    act('join',{code:roomCode,name,look});
  }
  if (event.target.dataset.publicId) {
    stopRoomDiscovery();
    saveLobbySettings();
    const code=event.target.elements.namedItem('public-code')?.value;
    if (event.target.dataset.wifi && !wifiTransport) {
      const invite=new URL('/online',location.origin);
      invite.searchParams.set('wifi',event.target.dataset.wifi);
      invite.searchParams.set('listing',event.target.dataset.publicId);
      if (code) invite.searchParams.set('room',code);
      location.assign(invite);
    } else act('join',{publicId:event.target.dataset.publicId,code,name,look});
  }
});
overlay.addEventListener('click',event=>{
  const action=event.target.closest('button')?.dataset.action;
  if (!action) return;
  if (['entry-create','entry-join','entry-menu'].includes(action)) {
    entryScreen=action.slice(6);
    if (entryScreen!=='join') stopRoomDiscovery();
    if (entryScreen==='create') {
      roomAccess={publicRoom:true,requiresCode:true};
      directWifi=false;
      createCode='';
    }
    error='';
    display();
    if (entryScreen==='join') refreshRooms();
  }
  if (action==='refresh-rooms') refreshRooms();
  if (action==='rematch-settings' || action==='close-rematch-settings') {
    rematchSettings=action==='rematch-settings';
    display();
  }
  if (action==='retry') connect();
  if (action==='copy-invite') {
    const field=document.querySelector('#room-invite');
    field.select();
    if (navigator.clipboard) navigator.clipboard.writeText(field.value).then(()=>announce('Room link copied.')).catch(()=>{});
    else if (document.execCommand('copy')) announce('Room link copied.');
  }
  if (action==='cancel-join') {
    const request=pendingJoin;
    pendingJoin=null;
    clearTimeout(joinTimer);
    if (request) api('join-cancel',request).catch(()=>{});
    display();
    refreshRooms();
  }
  if (action.startsWith('accept-') || action.startsWith('decline-')) {
    const [decision,id]=action.split('-');
    act('join-decision',{id,accept:decision==='accept'});
  }
  if (action.startsWith('kick-')) act('kick',{playerId:action.slice(5)});
  if (action==='customize') {customizing=true;display();}
  if (action==='apply-character-code') {
    const imported=applyCharacterCode(overlay);
    if (!imported) return;
    look=imported;
    display();
  }
  if (action==='save-look') {
    customizing=false;
    if (state) act('look',{look});
    else {display();refreshRooms();}
  }
  if (action==='rejoin') act('rejoin',storedSession);
  if (action==='skip-rejoin') {rejoinOffer=null;rememberRoom(null);display();}
  if (action==='switch-continue') {
    switchGuideDismissed=true;
    try {sessionStorage.setItem(switchGuideKey,guideMatch);} catch {}
    display();
    return;
  }
  if (action==='guide-next' || action==='guide-back' || action==='guide-end' || action==='guide-skip') {
    if (action==='guide-next') guideStep++;
    else if (action==='guide-back') guideStep=Math.max(0,guideStep-1);
    else {
      guideStep=null;
      try {sessionStorage.setItem(guideKey,guideMatch);} catch {}
    }
    display();
    overlay.querySelector(action==='guide-back' && guideStep>0 ? '[data-action=guide-back]' : '.match-guide .primary')?.focus();
    return;
  }
  if (action.startsWith('power-') && !choosingPower) {
    choosingPower=true;
    display();
    act('power-up',{powerUp:action.slice(6)}).finally(()=>{choosingPower=false;display();});
  }
  if (action==='ready') {
    if (!prepared()) return;
    if (view?.round===1 && !view.player.powerUp) {promptPowerUp(overlay);return;}
    touch.enterFullscreen();
  }
  if (['start','leave','pause','ready','room-lobby','replay','force-replay'].includes(action)) act(action);
  if (action==='map-prev' || action==='map-next') act('settings',{size:state.size,level:state.level,rounds:state.rounds,mapId:nextMap(state.mapId,action==='map-next'?1:-1)});
  if (action==='round-minus' || action==='round-plus') act('settings',{size:state.size,level:state.level,rounds:state.rounds+(action==='round-plus'?1:-1)});
  if (action.startsWith('team-')) act('team',{team:Number(action.at(-1))});
  if (action.startsWith('buy-')) {
    const [,seat,item]=action.split('-');
    act('buy',{seat:Number(seat),item:Number(item)});
  }
  if (action.startsWith('sell-')) act('sell',{seat:Number(action.slice(5))});
});
const gameplayKeys=new Set(['KeyW','KeyA','KeyS','KeyD','KeyR','KeyE','Space','Shoot']);
addEventListener('keydown',event=>{
  const code=inputBindings.key(event);
  if (spectator.active(view) && !state?.pausedBy && !ending && (code==='SpectateNext' || code==='SpectatePrevious')) {
    event.preventDefault();
    if (!event.repeat) {spectator.cycle(view,code==='SpectateNext'?1:-1);needsPaint=true;display();}
    return;
  }
  if (code==='Tab' && canShowScoreboard()) {
    event.preventDefault();
    keys.add(code);
    displayScoreboard();
    return;
  }
  if (code==='Escape' && view && view.phase!=='results' && !ending) {
    event.preventDefault();
    if (!event.repeat) act('pause');
    return;
  }
  if (view?.phase!=='active' || !view.player.hp || state?.pausedBy || ending || !gameplayKeys.has(code)) return;
  event.preventDefault();
  keys.add(code);
  if (!event.repeat && code==='Shoot') {held=true;firePressed=true;}
  if (!event.repeat && code==='KeyE') pickupPressed=true;
  if (!event.repeat && code==='Space') {
    const direction=movementInput();
    if (direction.dx || direction.dy) dashRequest=direction;
  }
  if (!event.repeat) schedulePoll(0);
});
addEventListener('keyup',event=>{
  const code=inputBindings.key(event);
  if (code==='Shoot') held=false;
  if (!keys.delete(code)) return;
  if (code==='Tab') displayScoreboard();
  else schedulePoll(0);
});
addEventListener('blur',()=>{keys.clear();held=false;firePressed=false;dashRequest=null;displayScoreboard();schedulePoll(0);});
document.addEventListener('visibilitychange',()=>{
  if (!document.hidden && !state && entryScreen==='join') refreshRooms();
  if (document.hidden) {
    stopRoomDiscovery();
    stopInput();
    touch.show(false);
    pauseHiddenMatch();
  } else {
    tabPauseRequested=false;
    schedulePoll(0);
  }
  displayScoreboard();
});
canvas.addEventListener('pointermove',event=>{
  if (event.pointerType!=='touch') mousePoint={clientX:event.clientX,clientY:event.clientY};
});
addEventListener('pagehide',()=>{
  stopRoomDiscovery();
  if (!session) return;
  fetch(internetMode?'/lan-api/disconnect':'/lan-api/leave',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify(session),keepalive:true}).catch(()=>{});
});

function predictedAmmo(actor) {
  let reserved=0;
  for (const item of pendingShots.values()) if (item===actor.item) reserved++;
  return Math.max(0,actor.ammo-reserved);
}

function predictShot(now, pose, seenTime) {
  const actor=view.player;
  const item=gear[actor.item];
  if (view.objective.actor===actor || (keys.has('KeyE') && view.canInteract(actor))) {
    firePressed=false;
    touch.consumeFire();
    return;
  }
  if (item.beam) {
    beamSeenTime=seenTime;
    if ((held || firePressed || touch.firing()) && actor.hp && actor.ammo>0) {
      const angle=Math.atan2(pointer.y-pose.y,pointer.x-pose.x);
      localBeam={paths:shotPaths(pose,angle,item,view.arena),team:pose.team,weapon:actor.item,until:now+75,beam:true};
    }
    return;
  }
  if (!(held || firePressed || touch.firing()) || !actor.hp || actor.reload || keys.has('KeyR') ||
      !predictedAmmo(actor) || now<nextShotAt) return;
  nextShotAt=now+shotInterval(actor,item)*1000;
  firePressed=false;
  touch.consumeFire();
  const sequence=++shotSequence;
  pendingShots.set(sequence,actor.item);
  const angle=Math.atan2(pointer.y-pose.y,pointer.x-pose.x);
  localBeam={paths:shotPaths(pose,angle,item,view.arena),team:pose.team,weapon:actor.item,until:now+120,pellet:item.pelletAngles.length>1};
  audio.play('shot',{weapon:actor.item});
  const current=session;
  api('fire',{sequence,round:view.round,x:pointer.x,y:pointer.y,seenTime,compact:true,soundAfter:lastSound}).then(next=>{
    if (session===current && next.code) accept(next);
  }).catch(()=>{
    if (session!==current) return;
    pendingShots.delete(sequence);
    display();
  });
  display();
}

function frame(now) {
  const wasPrepared=prepared();
  preparation.tick(view?.arena || arenaFor(state?.mapId),'low',view?.id,view?.actors);
  if (starting) {
    if (performanceSettings.boot(now,prepared())) {
      starting=false;
      lastFrame=now;
      display();
    }
    requestAnimationFrame(frame);
    return;
  }
  if (!wasPrepared && prepared()) {needsPaint=true;display();}
  const dt=Math.min(.05,(now-lastFrame)/1000);
  lastFrame=now;
  audio.update(view?.phase==='active' && view.objective.site ? view.objective.clock : null,Boolean(state?.pausedBy),view?.arena.id);
  const active=view?.phase==='active' && !state?.pausedBy && !ending;
  touch.show(Boolean(active && view.player.hp));
  spectator.update(view,!state?.pausedBy && !ending,inputBindings,()=>{needsPaint=true;display();});
  updateKillFeed(view,!state?.pausedBy && !ending && !customizing && !rematchSettings,now);
  mini.hidden=!touch.mobileVisible();
  if (active || view?.feedback.hurtTime>0 || (needsPaint && (!view || prepared()))) {
    const input=controlsNow();
    const player=view?.player;
    if (player && (view.objective.actor===player || (input.use && view.canInteract(player)))) {
      input.dx=input.dy=0;
    }
    if (touch.visible()) touch.setUseLabel(view.useLabel(player));
    const scene=motion.frame(now,dt,input);
    if (active && scene) {
      predictShot(now,scene.player,scene.shotTime);
      if (localBeam && now<localBeam.until) {
        const life=(localBeam.until-now)/1000;
        scene.traces=[...scene.traces,...localBeam.paths.map(points=>({points,team:localBeam.team,weapon:localBeam.weapon,shooter:state.seats[0],life,beam:localBeam.beam,pellet:localBeam.pellet}))];
      }
    }
    audio.footsteps(active ? scene?.player : null);
    const watching=scene && spectator.target(scene);
    camera=touch.camera(canvas,watching || scene?.player,scene?.objective,scene?.phase,Boolean(watching));
    if (mousePoint) Object.assign(pointer,mapPointer(canvas,mousePoint,camera));
    touch.aimAt(pointer,camera,scene?.player);
    if (performanceSettings.canPaint(now)) {
      paint(context,scene,!watching && (active || scene?.feedback.killMarker>0) ? pointer : null,false,'low',camera);
      needsPaint=false;
    }
    if (!mini.hidden && now>=nextMiniAt) {
      paint(miniContext,scene,null,true);
      nextMiniAt=now+80;
    }
  }
  requestAnimationFrame(frame);
}
async function connect() {
  if (connecting) return;
  connecting=true;
  error='';
  display();
  try {
    if (wifiRoom) {
      const {joinBrowserLan}=await import('./browser-lan.js');
      wifiTransport ||= await joinBrowserLan(wifiRoom);
      ({inviteBase,internetMode}=await api('info'));
      online=true;
      if (query.has('listing')) {
        await act('join',{publicId:query.get('listing') || undefined,code:roomCode,name,look});
      }
      else if (entryScreen==='join') refreshRooms();
      return;
    }
    for (const delay of hosted ? [0,650,1600] : [0]) {
      if (delay) await new Promise(resolve=>setTimeout(resolve,delay));
      try {
        ({inviteBase,internetMode}=await api('info'));
        standardInviteBase=inviteBase;
        online=true;
        await checkRejoin();
        if (entryScreen==='join') refreshRooms();
        return;
      } catch {}
    }
    if (hosted) return;
    const startLocal=query.get('start')==='local' && ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
    const response=await fetch('/lan-host',{method:startLocal?'POST':'GET',signal:AbortSignal.timeout(8500)});
    if (!response.ok) return;
    const {url}=await response.json();
    if (url && new URL(url).origin!==location.origin) location.replace(carryCharacterLook(url));
  } catch (e) {
    if (wifiRoom) {wifiTransport=null;error=e.message;}
  }
  finally {
    connecting=false;
    display();
  }
}
if (lanSetup) display();
else connect();
requestAnimationFrame(frame);
