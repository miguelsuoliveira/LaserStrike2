import { clear,height,radius,width } from './arena.js';
import { gear,magazineCapacity,Match } from './match.js';

const structures=[
  {label:'Brick wall',material:'brick',width:144,height:24},
  {label:'Glass panel',material:'glass',width:120,height:18},
  {label:'Pillar',material:'pillar',width:44,height:44},
  {label:'Target dummy',material:'dummy'},
];

export function createDeveloperSandbox(onEnter,onModal) {
  const dialog=document.createElement('dialog');
  dialog.className='panel developer-dialog';
  document.body.append(dialog);
  const toolbar=document.createElement('aside');
  toolbar.className='developer-toolbar';
  toolbar.hidden=true;
  document.body.append(toolbar);
  let match,tool=-1,rotated=false,building=false;
  let weaponStatus;

  function show(title,contents) {
    dialog.setAttribute('aria-labelledby','developer-title');
    dialog.innerHTML=`<h1 id="developer-title">${title}</h1>${contents}`;
    onModal();
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('input, button')?.focus();
  }

  function toolbarMarkup(message='') {
    toolbar.innerHTML=`<div class="developer-tools"><strong>Developer sandbox</strong>
      <button type="button" data-developer-build aria-expanded="${building}">Build · T</button>
      <button type="button" data-developer-weapons>Weapons · B</button></div>
      <div class="developer-tools" ${building?'':'hidden'}>
      <button type="button" data-tool="-1" aria-pressed="${tool===-1}">Test weapons</button>
      ${structures.map(({label},i)=>`<button type="button" data-tool="${i}" aria-pressed="${tool===i}">${i+1} · ${label}</button>`).join('')}
      </div>
      <div class="developer-keys">
        <span>WASD Move</span><span>Mouse Aim</span><span>Left click Fire</span>
        <span>R Reload</span><span>E Plant</span><span>Space Dash</span><span>0 Test</span><span>1–4 Place with left click</span>
        <span>T Build menu</span><span>Q Rotate</span><span>Right click Remove</span><span>B Weapons</span><span>Esc Menu</span>
      </div><div class="developer-message" role="status">${message}</div><div class="developer-ammo"></div>`;
    weaponStatus=toolbar.querySelector('.developer-ammo');
  }

  function chooseTool(index) {
    building=index>=0;
    tool=index;
    rotated=false;
    onModal();
    toolbarMarkup(index<0 ? 'Weapon testing' : `Click the map to place a ${structures[index].label.toLowerCase()}.`);
  }

  function toggleBuild() {
    building=!building;
    if (!building) chooseTool(-1);
    else toolbarMarkup('Choose a structure to place.');
  }

  function weapons() {
    show('Test weapons',`<div class="shop">${gear.map((weapon,i)=>`<button data-weapon="${i}" type="button" aria-pressed="${match.player.item===i}">${weapon.name}</button>`).join('')}</div>
      <form method="dialog"><button class="primary">Back to sandbox</button></form>`);
  }

  function start() {
    const arena={
      id:'developer',name:'Developer sandbox',palette:[58,72,80],spawn:[[186,504],[1494,504]],
      sites:[{x:410,y:310,name:'A'},{x:1260,y:690,name:'B'}],
      walls:[[826,280,28,448,'brick']],patrol:[{x:840,y:160}],
    };
    match=new Match(1,0,'Standard',Math.random,[],undefined,undefined,arena);
    match.phase='active';
    match.time=90;
    tool=-1;
    building=false;
    toolbar.hidden=false;
    toolbarMarkup();
    onEnter(match);
    weapons();
  }

  function submitCode(form) {
    const field=form.elements.namedItem('access-code');
    if (field.value.trim()==='210521') start();
    else {
      form.querySelector('[role=alert]').textContent='Incorrect code.';
      field.select();
    }
  }

  const codeField=autofocus=>`<label class="settings-row">Access code<input name="access-code" type="password" inputmode="numeric" autocomplete="off" required ${autofocus?'autofocus':''}></label>`;
  dialog.addEventListener('submit',event=>{
    if (!event.target.elements.namedItem('access-code')) return;
    event.preventDefault();
    submitCode(event.target);
  });
  dialog.addEventListener('click',event=>{
    const button=event.target.closest('[data-weapon]');
    if (!button || !match) return;
    const player=match.player;
    Object.assign(player,{item:Number(button.dataset.weapon),reload:0,cooldown:0,chainFollowup:null,
      beamTime:0,beamSound:0,beamFired:false,beamRest:false,beamSweep:0});
    player.ammo=magazineCapacity(player);
    chooseTool(-1);
    dialog.close();
  });
  toolbar.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if (button?.hasAttribute('data-developer-weapons')) weapons();
    else if (button?.hasAttribute('data-developer-build')) toggleBuild();
    else if (button?.dataset.tool!==undefined) chooseTool(Number(button.dataset.tool));
  });

  return {
    get modalOpen() {return dialog.open;},
    dismiss() {dialog.close();},
    settingsMarkup:()=>`<form id="developer-access" class="developer-access">
      <h2>Developer Sandbox</h2>${codeField(false)}<p role="alert"></p>
      <button type="submit">Open sandbox</button>
    </form>`,
    submitCode,
    update() {
      const player=match.player;
      const ammo=`${gear[player.item].name} · ${player.reload ? 'Reloading' : Math.ceil(player.ammo)+' / '+magazineCapacity(player)}`;
      if (weaponStatus.textContent!==ammo) weaponStatus.textContent=ammo;
    },
    unlock() {
      show('Developer mode',`<form>${codeField(true)}
        <p role="alert"></p><div class="actions"><button class="primary">Open sandbox</button><button formmethod="dialog" type="submit" formnovalidate data-cancel>Cancel</button></div></form>`);
      dialog.querySelector('[data-cancel]').addEventListener('click',event=>{event.preventDefault();dialog.close();});
    },
    shortcut(code) {
      if (code==='KeyB') weapons();
      else if (code==='KeyT') toggleBuild();
      else if (/^Digit[0-4]$/.test(code)) chooseTool(Number(code.at(-1))-1);
      else if (code==='KeyQ' && structures[tool]?.width) {
        rotated=!rotated;
        toolbarMarkup(rotated ? 'Rotated 90°.' : 'Default orientation.');
      } else return false;
      return true;
    },
    edit(point,button) {
      if (!building || (button===0 && tool<0) || (button!==0 && button!==2)) return false;
      const {x,y}=point;
      const arena=match.arena;
      const dummies=match.actors.filter(actor=>actor.practiceDummy);
      if (button===2) {
        const dummy=dummies.find(actor=>Math.hypot(x-actor.x,y-actor.y)<=radius);
        if (dummy) {
          match.actors.splice(match.actors.indexOf(dummy),1);
          toolbarMarkup('Target dummy removed.');
          return true;
        }
        const index=arena.walls.findIndex(([left,top,w,h,material])=>material==='pillar' ?
          Math.hypot(x-left-w/2,y-top-h/2)<=w/2 : x>=left && x<=left+w && y>=top && y<=top+h);
        if (index!==-1) match.arena={...arena,walls:arena.walls.filter((_,i)=>i!==index)};
        toolbarMarkup(index===-1?'Point at a structure or dummy to remove it.':'Structure removed.');
        return true;
      }
      const shape=structures[tool];
      if (shape.material==='dummy') {
        if (!clear(x,y,radius,arena) || match.actors.some(actor=>Math.hypot(x-actor.x,y-actor.y)<2*radius)) {
          toolbarMarkup('Place the dummy in an open spot.');
          return true;
        }
        match.actors.push({x,y,name:'Target dummy',team:1,hp:100,maxHp:100,hitFlash:0,practiceDummy:true});
        toolbarMarkup('Target dummy placed.');
        return true;
      }
      const [w,h]=rotated?[shape.height,shape.width]:[shape.width,shape.height];
      const left=Math.round(x-w/2),top=Math.round(y-h/2);
      const box=[left,top,w,h,shape.material];
      const footprint={walls:[box]};
      const overlaps=arena.walls.some(([a,b,aw,ah])=>left<a+aw && left+w>a && top<b+ah && top+h>b);
      if (left<8 || top<8 || left+w>width-8 || top+h>height-8 || overlaps ||
          match.actors.some(actor=>!clear(actor.x,actor.y,radius,footprint)) ||
          arena.sites.some(site=>!clear(site.x,site.y,53,footprint))) {
        toolbarMarkup('Keep structures clear of players, targets, sites, and other structures.');
        return true;
      }
      match.arena={...arena,walls:[...arena.walls,box]};
      toolbarMarkup('Structure placed.');
      return true;
    },
    close() {
      if (dialog.open) dialog.close();
      toolbar.hidden=true;
      match=null;
    },
  };
}
