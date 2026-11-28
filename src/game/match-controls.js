import { roundOptions } from './match.js';
import { paint } from './arena-art.js';
import { arenas,sides } from './arena.js';

const previews=new Map();
export function mapPicker(arena,interactive=true) {
  if (!previews.has(arena.id)) {
    const canvas=document.createElement('canvas');
    canvas.width=300;canvas.height=180;
    paint(canvas.getContext('2d'),null,null,false,'low',null,arena);
    previews.set(arena.id,canvas.toDataURL());
  }
  return `<section class="map-picker" aria-label="Map preview">
    <div class="map-picker-heading">
      ${interactive?'<button type="button" data-action="map-prev" aria-label="Previous map">‹</button>':''}
      <strong>${arena.name}</strong>
      ${interactive?'<button type="button" data-action="map-next" aria-label="Next map">›</button>':''}
    </div>
    <img src="${previews.get(arena.id)}" alt="${arena.name} map preview with bomb sites A and B">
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
  panel.setAttribute('aria-label','Match audio');
  document.body.append(panel);
  const channels={
    music:{label:'Music',enabled:true,set:audio.setMusic},
    effects:{label:'Sound effects',enabled:true,set:audio.setEffects},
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
    update();
  }
  function set(name,enabled) {
    const channel=channels[name];
    channel.enabled=enabled;
    channel.set(enabled);
    channel.update();
  }
  return {panel,show:visible=>{panel.hidden=!visible;},set,enabled:name=>channels[name].enabled};
}
