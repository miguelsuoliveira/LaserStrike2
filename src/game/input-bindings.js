import { readSettings,saveSettings } from './game-settings.js';

const actions=[
  ['KeyW','Move up'],['KeyA','Move left'],['KeyS','Move down'],['KeyD','Move right'],
  ['Shoot','Shoot','Mouse0'],['KeyR','Reload'],['KeyE','Interact'],['Space','Dash'],['Tab','Scoreboard'],['Escape','Pause'],
  ['SpectateNext','Next teammate','Mouse0'],['SpectatePrevious','Previous teammate','Mouse2'],
];
const defaultBindings=Object.fromEntries(actions.map(([code,,input])=>[code,input || code]));
const label=input=>({'Mouse0':'Left click','Mouse1':'Middle click','Mouse2':'Right click','Mouse3':'Mouse 4','Mouse4':'Mouse 5',Space:'Space',Escape:'Esc'}[input] || input.replace(/^Key|^Digit/g,''));
const isSpectatorCode=code=>code.startsWith('Spectate');

export function createInputBindings(overlay,canvas,isSpectating) {
  const saved=readSettings('bindings');
  const bindings={...defaultBindings};
  for (const [action] of actions) {
    if (typeof saved[action]==='string' && saved[action]!=='Backslash' && /^[A-Za-z0-9]+$/.test(saved[action])) bindings[action]=saved[action];
  }
  let editing,suppressClick=false;
  const boundMouse=new Map();
  function showLabels() {
    overlay.querySelectorAll('[data-bind]').forEach(button=>{button.textContent=label(bindings[button.dataset.bind]);});
  }
  overlay.addEventListener('overlay-rendered',showLabels);
  function resolve(input) {
    if (isSpectating()) {
      const spectator=actions.find(([code])=>isSpectatorCode(code) && bindings[code]===input);
      if (spectator) return spectator[0];
    }
    return actions.find(([code])=>!isSpectatorCode(code) && bindings[code]===input)?.[0];
  }
  function capture(input) {
    if (!editing) return false;
    if (input==='Backslash') return true;
    const field=editing;
    editing=null;
    if (!field.isConnected) return false;
    const code=field.dataset.bind;
    const previous=bindings[code];
    const conflict=actions.find(([other])=>other!==code && isSpectatorCode(other)===isSpectatorCode(code) && bindings[other]===input);
    if (conflict) bindings[conflict[0]]=previous;
    bindings[code]=input;
    saveSettings('bindings',bindings);
    showLabels();
    return true;
  }
  overlay.addEventListener('click',event=>{
    const button=event.target.closest('[data-bind]');
    if (!button) return;
    if (editing) editing.textContent=label(bindings[editing.dataset.bind]);
    editing=button;
    editing.textContent='Press a key or click';
  });
  addEventListener('keydown',event=>{
    if (event.isTrusted && event.code && capture(event.code)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
  addEventListener('pointerdown',event=>{
    suppressClick=false;
    if (event.pointerType!=='touch' && capture('Mouse'+event.button)) {
      suppressClick=event.button===0;
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
  addEventListener('click',event=>{
    if (!suppressClick) return;
    suppressClick=false;
    event.preventDefault();
    event.stopImmediatePropagation();
  },true);
  addEventListener('blur',()=>boundMouse.clear());
  function send(code,down) {
    dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}));
  }
  canvas.addEventListener('pointerdown',event=>{
    if (event.defaultPrevented || event.pointerType==='touch') return;
    const code=resolve('Mouse'+event.button);
    if (!code) return;
    event.preventDefault();
    boundMouse.set(event.button,code);
    send(code,true);
  });
  addEventListener('pointerup',event=>{
    const code=boundMouse.get(event.button);
    if (!code) return;
    boundMouse.delete(event.button);
    send(code,false);
  });
  canvas.addEventListener('contextmenu',event=>event.preventDefault());
  overlay.addEventListener('contextmenu',event=>{if (event.target.closest('[data-bind]')) event.preventDefault();});
  return {
    key:event=>event.isTrusted ? resolve(event.code) : event.code,
    label:code=>label(bindings[code]),
    markup:()=>`<details class="binding-settings" data-setting-group="bindings"><summary>Keyboard and mouse controls</summary>
      ${actions.map(([code,name])=>`<div class="settings-row"><span>${name}</span><button type="button" data-bind="${code}" aria-label="Remap ${name}">${label(defaultBindings[code])}</button></div>`).join('')}</details>`,
  };
}
