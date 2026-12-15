export function createSpectator(canvas) {
  let selected,markup='',current,onChange;
  const guide=document.createElement('aside');
  const caption=document.createElement('div');
  const name=document.createTextNode('');
  const relation=document.createElement('span');
  guide.className='spectate-guide';
  caption.className='spectate-caption';
  caption.append(name,relation);
  guide.hidden=caption.hidden=true;
  document.body.append(guide,caption);
  guide.onclick=event=>{
    const step=Number(event.target.closest('button')?.dataset.step);
    if (step) {cycle(current,step);onChange();}
  };
  const active=match=>match?.player?.hp===0 && ['active','result','halftime'].includes(match.phase);
  const roster=match=>match.actors.filter(actor=>actor.hp);
  const isSelected=actor=>actor.team===selected?.team && actor.slot===selected?.slot;
  const select=actor=>{selected=actor && {team:actor.team,slot:actor.slot};};
  function target(match) {
    if (!active(match)) {selected=undefined;return null;}
    const pool=roster(match);
    const actor=pool.find(isSelected) || pool.find(actor=>actor.team===match.player.team) || pool[0];
    if (!actor || !isSelected(actor)) select(actor);
    return actor || match.player;
  }
  function cycle(match,step) {
    const pool=roster(match);
    if (pool.length<2) return;
    const index=Math.max(0,pool.findIndex(isSelected));
    select(pool[(index+step+pool.length)%pool.length]);
  }
  function update(match,visible,input,change) {
    const watching=visible && active(match);
    canvas.classList.toggle('spectating',watching);
    guide.hidden=!watching;
    const actor=watching ? target(match) : null;
    caption.hidden=!actor?.hp;
    if (actor?.hp) {
      const teammate=actor.team===match.player.team;
      const text=actor.name+' – ';
      if (name.data!==text) name.data=text;
      const label=teammate?'Teammate':'Enemy';
      if (relation.textContent!==label) {relation.textContent=label;relation.className=teammate?'teammate':'enemy';}
    }
    if (!watching) return;
    const pool=roster(match);
    current=match;
    onChange=change;
    const next=pool.length<2 ? '' : [['SpectateNext','Next',1],['SpectatePrevious','Previous',-1]].map(([code,text,step])=>{
      const key=input.label(code);
      const symbol=key==='Left click' || key==='Right click'
        ? `<i class="spectate-mouse ${key==='Right click'?'right':''}" aria-label="${key}"></i>` : `<kbd>${key}</kbd>`;
      return `<button type="button" data-step="${step}">${symbol}${text} player</button>`;
    }).join('');
    if (markup!==next) guide.innerHTML=markup=next;
  }
  return {active,target,cycle,update};
}
