export function createSpectator(canvas) {
  let slot,markup='',current,onChange;
  const guide=document.createElement('aside');
  guide.className='spectate-guide';
  guide.hidden=true;
  document.body.append(guide);
  guide.onclick=event=>{
    const step=Number(event.target.closest('button')?.dataset.step);
    if (step) {cycle(current,step);onChange();}
  };
  const active=match=>match?.phase==='active' && !match.player?.hp;
  const teammates=match=>match.actors.filter(actor=>actor!==match.player && actor.team===match.player.team && actor.hp);
  function target(match) {
    if (!active(match)) {slot=undefined;return null;}
    const team=teammates(match);
    const teammate=team.find(actor=>actor.slot===slot) || team[0];
    slot=teammate?.slot;
    return teammate || match.player;
  }
  function cycle(match,step) {
    const team=teammates(match);
    if (team.length<2) return;
    const index=Math.max(0,team.findIndex(actor=>actor.slot===slot));
    slot=team[(index+step+team.length)%team.length].slot;
  }
  function update(match,visible,input,change) {
    const watching=visible && active(match);
    canvas.classList.toggle('spectating',watching);
    guide.hidden=!watching;
    if (!watching) return;
    const count=teammates(match).length;
    current=match;
    onChange=change;
    const next=count<2 ? '' : [['SpectateNext','Next teammate',1],['SpectatePrevious','Previous teammate',-1]].map(([code,text,step])=>{
      const key=input.label(code);
      const symbol=key==='Left click' || key==='Right click'
        ? `<i class="spectate-mouse ${key==='Right click'?'right':''}" aria-label="${key}"></i>` : `<kbd>${key}</kbd>`;
      return `<button type="button" data-step="${step}">${symbol}${text}</button>`;
    }).join('');
    if (markup!==next) guide.innerHTML=markup=next;
  }
  return {active,target,cycle,update};
}
