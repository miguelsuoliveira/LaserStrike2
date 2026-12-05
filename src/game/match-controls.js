import { roundOptions,powerUps,powerUpColors,gear,shotInterval } from './match.js';
import { paint } from './arena-art.js';
import { arenas,sides } from './arena.js';
import { paintWeapon } from './weapon-art.js';
import { readSettings,saveSettings } from './game-settings.js';

export const equipmentByPrice=gear.map((item,index)=>({item,index})).sort((a,b)=>a.item.cost-b.item.cost);
const weaponPreviews=new Map();

export function weaponPreview(item) {
  if (!weaponPreviews.has(item)) {
    const canvas=document.createElement('canvas');
    canvas.width=100;
    canvas.height=52;
    const art=canvas.getContext('2d');
    art.scale(2,2);
    paintWeapon(art,item,25,12,1,true);
    weaponPreviews.set(item,canvas.toDataURL());
  }
  return `<img class="shop-weapon" src="${weaponPreviews.get(item)}" width="50" height="26" alt="" draggable="false">`;
}

export function sellWeaponButton(actor,ready,action='sell') {
  const canSell=actor.bought && actor.previousItem!=null && !ready;
  return `<button class="sell-weapon" data-action="${action}" ${canSell?'':'disabled'}>${canSell?`Sell ${gear[actor.item].name} · ${gear[actor.item].cost.toLocaleString()} CR`:'Sell'}</button>`;
}

const powerUpLabels={
  tryhard:{name:'Tryhard',description:'Basic stats (classic)'},
  hacker:{name:'Hacker',description:'1.5× credits · 1.25× dash · 1s dash'},
  damage:{name:'Destroyer',description:'1.5x dmg · 1.25x firerate'},
  speed:{name:'Speedster',description:'1.5x speed · 1.25x reload+defuse/plant'},
  health:{name:'Tanker',description:'1.5x HP · 1.25x mag size+range'},
};

export function powerUpStatus(actor) {
  if (!powerUps.includes(actor.powerUp)) return '';
  return `<b class="power-up-stat" style="--power-color:${powerUpColors[actor.powerUp]}">${powerUpLabels[actor.powerUp].name}</b>`;
}

export function dashStatus(actor) {
  const remaining=Math.ceil((actor.dashCooldown || 0)*10)/10;
  return `<b class="dash-status${remaining?' cooling':''}">Dash · ${remaining?remaining.toFixed(1)+'s':'Ready'}</b>`;
}

export function damageUnit(actor,item) {
  if (item.beam) return Number(shotInterval(actor,item).toFixed(3))+'s';
  return item.pelletAngles.length>1 ? 'pellet' : 'hit';
}

export function beamChargeText(actor) {
  return 'Charge '+actor.ammo.toFixed(1)+' / '+gear[actor.item].capacity+'s';
}

const choosePowerUpLabel='Choose a power-up';

export function powerUpPicker(actor) {
  return `<section class="power-up-picker" aria-label="Power-ups"><h2><span>Power</span> <span>ups</span></h2>
    <div class="power-up-options">${powerUps.map(powerUp=>`<button type="button" style="--power-color:${powerUpColors[powerUp]}" data-action="power-${powerUp}"
      aria-pressed="${actor.powerUp===powerUp}" ${actor.ready?'disabled':''}>
      <strong>${powerUpLabels[powerUp].name}</strong><small>${powerUpLabels[powerUp].description}</small></button>`).join('')}</div>${actor.powerUp?'':`
      <p class="power-up-alert" role="status">${choosePowerUpLabel}</p>
      <span class="power-up-attention" aria-hidden="true" data-label="${choosePowerUpLabel}"></span>`}</section>`;
}

const reducedUiMotion=matchMedia('(prefers-reduced-motion: reduce)');
const panelHeading=overlay=>overlay.querySelector('.panel h1,.notice h2')?.textContent;
const powerUpAttention=overlay=>overlay.querySelector('.power-up-attention');
const powerUpRed='#ff7378';

function animatePowerUpAttention(overlay,elapsed=0) {
  const prompt=powerUpAttention(overlay);
  if (!prompt || reducedUiMotion.matches) return;
  for (const animation of prompt.getAnimations()) animation.cancel();
  const animation=prompt.animate([
    {offset:0,opacity:0,scale:'.45 .25',color:powerUpRed},
    {offset:.12,opacity:1,scale:'1',color:powerUpRed},
    {offset:.21,color:'#fff'},
    {offset:.25,color:'#fff'},
    {offset:.31,color:powerUpRed},
    {offset:.43,color:'#fff'},
    {offset:.47,color:'#fff'},
    {offset:.53,color:powerUpRed},
    {offset:.65,color:'#fff'},
    {offset:.69,color:'#fff'},
    {offset:.76,color:powerUpRed},
    {offset:.83,opacity:1,scale:'1',color:powerUpRed},
    {offset:1,opacity:0,scale:'.45 .25',color:powerUpRed},
  ],{duration:1800});
  animation.currentTime=elapsed;
}

export function promptPowerUp(overlay) {
  overlay.querySelector('[data-action=power-damage]')?.focus();
  animatePowerUpAttention(overlay);
}

export function replaceOverlay(overlay,html) {
  const title=panelHeading(overlay);
  const opened=new Set([...overlay.querySelectorAll('details[data-setting-group][open]')].map(group=>group.dataset.settingGroup));
  const scroll=overlay.firstElementChild?.scrollTop || 0;
  const oldMap=overlay.querySelector('.map-picker img')?.alt;
  const oldPrompt=powerUpAttention(overlay);
  const previous=oldPrompt?.getAnimations()[0];
  const elapsed=oldPrompt ? (previous?.playState==='running' ? previous.currentTime : undefined) : 0;
  overlay.innerHTML=html;
  if (title===panelHeading(overlay) && opened.size) {
    for (const group of overlay.querySelectorAll('details[data-setting-group]')) {
      group.open=opened.has(group.dataset.settingGroup);
    }
    overlay.firstElementChild.scrollTop=scroll;
  }
  overlay.dispatchEvent(new Event('overlay-rendered',{bubbles:true}));
  if (reducedUiMotion.matches) return;
  if (typeof elapsed==='number') animatePowerUpAttention(overlay,elapsed);
  const panel=overlay.firstElementChild;
  if (panel && title!==panelHeading(overlay)) {
    panel.animate([
      {opacity:0,translate:'0 10px',scale:.98},
      {opacity:1,translate:'0 0',scale:1},
    ],{duration:235,easing:'cubic-bezier(.16,1,.3,1)'});
    return;
  }
  const map=overlay.querySelector('.map-picker img');
  if (map && oldMap && oldMap!==map.alt) map.animate([{opacity:.55},{opacity:1}],{duration:170,easing:'ease-out'});
}

const previews=new Map();
function mapPreviewUrl(arena) {
  if (!previews.has(arena.id)) {
    const canvas=document.createElement('canvas');
    canvas.width=300;canvas.height=180;
    paint(canvas.getContext('2d'),null,null,false,'low',null,arena);
    previews.set(arena.id,canvas.toDataURL('image/webp',.88));
  }
  return previews.get(arena.id);
}

let backgroundId;
export function menuPreview(arena) {
  document.body.classList.toggle('menu-background',Boolean(arena));
  if (arena && backgroundId!==arena.id) {
    backgroundId=arena.id;
    document.body.style.setProperty('--menu-preview',`url("${mapPreviewUrl(arena)}")`);
  }
}

export function mapPicker(arena,interactive=true) {
  return `<section class="map-picker" aria-label="Map preview">
    <div class="map-picker-heading">
      ${interactive?'<button type="button" data-action="map-prev" aria-label="Previous map">‹</button>':''}
      <strong>${arena.name}</strong>
      ${interactive?'<button type="button" data-action="map-next" aria-label="Next map">›</button>':''}
    </div>
    <img src="${mapPreviewUrl(arena)}" alt="${arena.name} map preview with bomb sites A and B">
  </section>`;
}
export function nextMap(id,delta) {
  const index=arenas.findIndex(arena=>arena.id===id);
  return arenas[(index+delta+arenas.length)%arenas.length].id;
}

export function scoreboardTable(match, escapeName=String) {
  return `<div class="table-wrap"><table><thead><tr><th>Character</th><th>Team</th><th>Elims</th><th>Deaths</th><th>Assists</th><th>Damage</th></tr></thead><tbody>${
    match.standings().map(a=>`<tr><td>${escapeName(a.name)}</td><td class="${a.team?'b':'a'}">${sides[a.team]}</td><td>${a.kills}</td><td>${a.deaths}</td><td>${a.assists}</td><td>${a.damage}</td></tr>`).join('')
  }</tbody></table></div>`;
}

export function roundStepper(rounds) {
  return `<div class="settings-row"><span>Rounds</span><div class="stepper">
    <button data-action="round-minus" aria-label="Fewer rounds" ${rounds===roundOptions[0]?'disabled':''}>−</button>
    <strong aria-live="polite">${rounds}</strong>
    <button data-action="round-plus" aria-label="More rounds" ${rounds===roundOptions.at(-1)?'disabled':''}>+</button>
  </div></div>`;
}

export function mountAudioToggles(audio) {
  const panel=document.createElement('div');
  panel.className='match-audio';
  panel.hidden=true;
  panel.setAttribute('aria-label','Game audio');
  document.body.append(panel);
  const saved=readSettings('audio');
  const channels={
    music:{label:'Music',enabled:saved.music!==false,set:audio.setMusic},
    effects:{label:'Sound effects',enabled:saved.effects!==false,set:audio.setEffects},
  };
  for (const [name, channel] of Object.entries(channels)) {
    const toggle=document.createElement('button');
    const update=()=>{
      toggle.textContent=channel.label+(channel.enabled?' on':' off');
      toggle.setAttribute('aria-pressed',String(channel.enabled));
    };
    toggle.addEventListener('click',()=>{
      audio.unlock();
      set(name,!channel.enabled);
    });
    channel.update=update;
    panel.append(toggle);
    channel.set(channel.enabled);
    update();
  }
  function set(name,enabled) {
    const channel=channels[name];
    channel.enabled=enabled;
    channel.set(enabled);
    channel.update();
    saveSettings('audio',{music:channels.music.enabled,effects:channels.effects.enabled});
  }
  return {panel,show:visible=>{panel.hidden=!visible;},set,enabled:name=>channels[name].enabled};
}
