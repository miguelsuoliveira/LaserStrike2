import { colors } from './arena.js';

export const defaultLook={brightness:50,pattern:0};
export const patterns=['Plain','Stripe','Chevron','Speckle','Glitchy','Retro','Interstellar','Camo','Graffiti',
  'Checkerboard','Circuit','Tiger Stripe','Topographic','Hex Mesh','Lightning'];

export function characterLook(value) {
  return {
    brightness:Number.isFinite(value?.brightness) ? Math.max(0,Math.min(100,Math.round(value.brightness/5)*5)) :
      (Number.isInteger(value?.shade) ? [15,50,85][value.shade] : undefined) ?? defaultLook.brightness,
    pattern:Number.isInteger(value?.pattern) && value.pattern>=0 && value.pattern<patterns.length ? value.pattern : defaultLook.pattern,
  };
}

const botPatterns=[7,10,2,13,1,11,6,9,14,4];
export function actorLook(actor) {
  return actor.look ?? {brightness:50,pattern:botPatterns[actor.slot%botPatterns.length]};
}

const lookKey='laser-strike-character';
const lookCode=look=>look.brightness+'-'+look.pattern;

export function parseLookCode(code) {
  const match=/^(\d{1,3})-(\d{1,2})$/.exec(code?.trim() ?? '');
  if (!match) return null;
  const brightness=Number(match[1]), pattern=Number(match[2]);
  if (brightness>100 || brightness%5 || pattern>=patterns.length) return null;
  return {brightness,pattern};
}

export function saveCharacterLook(value) {
  const look=characterLook(value);
  try {localStorage.setItem(lookKey,lookCode(look));} catch {}
  return look;
}

function storedCharacterLook() {
  try {return parseLookCode(localStorage.getItem(lookKey));} catch {return null;}
}

export function loadCharacterLook() {
  const url=new URL(location.href);
  if (url.hash.startsWith('#character=')) {
    const look=parseLookCode(url.hash.slice('#character='.length));
    url.hash='';
    history.replaceState(history.state,'',url);
    if (look) return saveCharacterLook(look);
  }
  return storedCharacterLook() || characterLook();
}

export function carryCharacterLook(destination) {
  const url=new URL(destination,location.href);
  const look=storedCharacterLook();
  if (look && url.origin!==location.origin) url.hash='character='+lookCode(look);
  return url.href;
}

export function watchCharacterLook(update) {
  addEventListener('storage',event=>{
    if (event.key===lookKey || event.key===null) update(storedCharacterLook() || characterLook());
  });
}

export function applyCharacterCode(overlay) {
  const field=overlay.querySelector('#character-code');
  const look=parseLookCode(field.value);
  field.setCustomValidity(look ? '' : 'Enter a character code such as 50-0.');
  if (!look) {
    field.reportValidity();
    return null;
  }
  return saveCharacterLook(look);
}

export function uniformColor(team,brightness) {
  const base=colors[team];
  const shift=(brightness-50)/50;
  const channels=[1,3,5].map(index=>{
    const original=parseInt(base.slice(index,index+2),16);
    const delta=shift<0 ? original*.52*shift : (255-original)*.65*shift;
    return Math.round(original+delta);
  });
  return `rgb(${channels.join(',')})`;
}

export function characterSettings(look,teams=[0,1]) {
  return `<div class="character-preview">${teams.map(team=>characterFigure(team,look)).join('')}</div>
    <label class="settings-row">Brightness <input id="look-brightness" type="range" min="0" max="100" step="5" value="${look.brightness}"><output id="brightness-value">${look.brightness}%</output></label>
    <label class="settings-row">Pattern <select id="look-pattern">${patterns.map((label,i)=>`<option value="${i}" ${look.pattern===i?'selected':''}>${label}</option>`).join('')}</select></label>
    <label class="settings-row">Character code <input id="character-code" value="${lookCode(look)}" maxlength="6" size="6" autocomplete="off"></label>
    <button type="button" data-action="apply-character-code">Apply code</button>`;
}

export function previewLook(overlay,look,teams=[0,1]) {
  overlay.querySelector('#brightness-value').textContent=look.brightness+'%';
  overlay.querySelector('#character-code').value=lookCode(look);
  overlay.querySelector('.character-preview').innerHTML=teams.map(team=>characterFigure(team,look)).join('');
}

export function characterFigure(team,value) {
  const {brightness,pattern}=characterLook(value);
  return `<span class="stage-figure custom-figure ${team?'b':'a'}" data-pattern="${pattern}" style="color:${uniformColor(team,brightness)}" aria-hidden="true">
    <span class="stage-head"></span><span class="stage-body"></span><span class="stage-boots"></span>
  </span>`;
}
