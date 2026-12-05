import './touch-controls.css';
import { desktopCamera,mobileCamera,offscreenObjective,mapPointer } from './mobile-camera.js';
import { readSettings,saveSettings } from './game-settings.js';
import { arenaFor } from './arena.js';
import { paint } from './arena-art.js';
import { paintTacticalCharacter } from './tactical-art.js';
import { loadCharacterLook } from './character-look.js';

const buttonLayout=[
  ['Menu','Menu',true],['KeyE','Use',true],['KeyR','Reload',true],['Space','Dash',true],
  ['Shoot','Shoot',false],['Tab','Score',false],['Escape','Pause',false],
];

export function mountTouchControls(canvas,wake=()=>{},audioPanel) {
  const preference=new URLSearchParams(location.search).get('mobile');
  const coarse=matchMedia('(pointer: coarse)');
  const mobileLayout=()=>preference==='1' || preference!=='0' && coarse.matches;
  const touchCapable=matchMedia('(any-pointer: coarse)');
  const aimPreference='laser-strike-mobile-aim';
  const savedLayout=readSettings('touch-layout');
  const layout=Object.fromEntries(buttonLayout.map(([code,,shown])=>{
    const saved=savedLayout[code];
    return [code,{shown:typeof saved?.shown==='boolean'?saved.shown:shown,
      size:Number.isFinite(saved?.size)?Math.max(28,Math.min(64,saved.size)):34}];
  }));
  const controlButtons=(preview=false)=>buttonLayout.map(([code,label,defaultShown])=>{
    const {shown,size}=preview ? {shown:defaultShown,size:34} : layout[code];
    return `<button type="button" data-touch-item="${code}" ${preview?'tabindex="-1"':code==='Menu'?'class="touch-menu" aria-expanded="false"':`data-key="${code}"`} ${shown?'':'hidden'} style="--touch-button-size:${size}px">${label}</button>`;
  }).join('');
  let aimMode='joystick';
  try {if (localStorage.getItem(aimPreference)==='tap') aimMode='tap';} catch {}
  const root=document.createElement('div');
  root.className='touch-controls';
  root.hidden=true;
  root.innerHTML=`<div class="touch-stick touch-move" role="group" aria-label="Move joystick"><span>Move</span></div>
    <div class="touch-stick touch-aim" role="group" aria-label="Aim and fire joystick"><span>Aim + fire</span></div>
    <div class="touch-actions">
      ${controlButtons()}
      <div class="touch-popover" hidden>
        <button type="button" data-key="Tab">Score</button><button type="button" data-key="Escape">Pause</button>
        <button type="button" class="touch-fullscreen" hidden>Fullscreen</button>
      </div>
    </div><div class="touch-objective" hidden><span aria-hidden="true">➜</span><strong></strong></div>`;
  document.body.append(root);
  const menu=root.querySelector('.touch-menu');
  const popover=root.querySelector('.touch-popover');
  menu.addEventListener('click',()=>{
    popover.hidden=!popover.hidden;
    menu.setAttribute('aria-expanded',String(!popover.hidden));
  });
  const fullscreen=root.querySelector('.touch-fullscreen');
  const page=document.documentElement;
  const requestFullscreen=page.requestFullscreen || page.webkitRequestFullscreen;
  const isFullscreen=()=>Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  const updateFullscreen=()=>{fullscreen.hidden=!requestFullscreen || isFullscreen();};
  function enterFullscreen() {
    if (!mobileLayout() || !requestFullscreen || isFullscreen()) return;
    try {requestFullscreen.call(page)?.catch(()=>{});} catch {}
  }
  fullscreen.addEventListener('click',enterFullscreen);
  document.addEventListener('fullscreenchange',updateFullscreen);
  document.addEventListener('webkitfullscreenchange',updateFullscreen);
  updateFullscreen();
  const indicator=root.querySelector('.touch-objective');
  const arrow=indicator.querySelector('span');
  const objectiveLabel=indicator.querySelector('strong');
  const move={x:0,y:0}, aim={x:0,y:0}, lastAim={x:0,y:0};
  const aimStick=root.querySelector('.touch-aim');
  aimStick.hidden=aimMode!=='joystick';
  let firePointer, tapPosition, fireTap=false, visible=false;
  let activeMatch=false, desktopTouch=false, mobileVisible=false;
  const actions=new Map();
  const useButton=root.querySelector('[data-key=KeyE]');
  let preview,previewLook;
  function layoutPreview() {
    const look=loadCharacterLook();
    const key=JSON.stringify(look);
    if (key===previewLook) return preview;
    const canvas=document.createElement('canvas');
    canvas.width=360;canvas.height=216;
    const art=canvas.getContext('2d');
    paint(art,null,null,false,'low',null,arenaFor('harbor'));
    art.setTransform(1.45,0,0,1.45,canvas.width/2,canvas.height/2);
    paintTacticalCharacter(art,{x:180,y:108,angle:-.45,item:0,hp:100,team:0,look});
    previewLook=key;
    return preview=canvas.toDataURL();
  }
  document.addEventListener('input',event=>{
    const code=event.target.dataset.touchSize || event.target.dataset.touchVisible;
    if (!Object.hasOwn(layout,code)) return;
    const item=layout[code];
    if (event.target.dataset.touchSize) item.size=Number(event.target.value);
    else item.shown=event.target.checked;
    saveSettings('touch-layout',layout);
    for (const button of document.querySelectorAll(`[data-touch-item="${code}"]`)) {
      button.hidden=!item.shown;
      button.style.setProperty('--touch-button-size',item.size+'px');
    }
  });
  document.addEventListener('overlay-rendered',event=>{
    const editor=event.target.querySelector('[data-setting-group=touch]');
    if (!editor) return;
    for (const [code,item] of Object.entries(layout)) {
      editor.querySelector(`[data-touch-visible="${code}"]`).checked=item.shown;
      editor.querySelector(`[data-touch-size="${code}"]`).value=item.size;
      const button=editor.querySelector(`[data-touch-item="${code}"]`);
      button.hidden=!item.shown;
      button.style.setProperty('--touch-button-size',item.size+'px');
    }
  });
  function key(code,down) {window.dispatchEvent(new KeyboardEvent(down?'keydown':'keyup',{code,cancelable:true}));}

  function stick(element,vector,onChange) {
    let pointerId;
    const update=event=>{
      if (pointerId!==event.pointerId) return;
      const rect=element.getBoundingClientRect();
      const x=(event.clientX-rect.left-rect.width/2)/(rect.width*.34);
      const y=(event.clientY-rect.top-rect.height/2)/(rect.height*.34);
      const length=Math.hypot(x,y);
      vector.x=length<.12 ? 0 : x/Math.max(1,length);
      vector.y=length<.12 ? 0 : y/Math.max(1,length);
      const travel=Math.max(22,rect.width*22/120);
      element.style.setProperty('--stick-x',vector.x*travel+'px');
      element.style.setProperty('--stick-y',vector.y*travel+'px');
      onChange?.(vector);
      wake();
    };
    const end=event=>{
      if (pointerId!==event.pointerId) return;
      pointerId=undefined;
      vector.x=vector.y=0;
      element.style.removeProperty('--stick-x');
      element.style.removeProperty('--stick-y');
      wake();
    };
    element.addEventListener('pointerdown',event=>{
      if (pointerId!==undefined) return;
      event.preventDefault();
      pointerId=event.pointerId;
      element.setPointerCapture(pointerId);
      update(event);
    });
    element.addEventListener('pointermove',update);
    for (const type of ['pointerup','pointercancel','lostpointercapture']) element.addEventListener(type,end);
    return ()=>{
      if (pointerId!==undefined && element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
      pointerId=undefined;
      element.style.removeProperty('--stick-x');
      element.style.removeProperty('--stick-y');
    };
  }

  const resetMove=stick(root.querySelector('.touch-move'),move);
  const resetAim=stick(aimStick,aim,vector=>{
    if (!vector.x && !vector.y) return;
    Object.assign(lastAim,vector);
    fireTap=true;
  });
  const point=event=>({clientX:event.clientX,clientY:event.clientY});
  canvas.addEventListener('pointerdown',event=>{
    if (!visible || aimMode!=='tap' || event.pointerType!=='touch' || firePointer!==undefined) return;
    event.preventDefault();
    firePointer=event.pointerId;
    tapPosition=point(event);
    fireTap=true;
    canvas.setPointerCapture(firePointer);
    wake();
  });
  canvas.addEventListener('pointermove',event=>{
    if (event.pointerId!==firePointer) return;
    tapPosition=point(event);
    wake();
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(type,event=>{
    if (event.pointerId!==firePointer) return;
    firePointer=undefined;
    if (type==='pointercancel') fireTap=false;
    wake();
  });
  for (const pause of root.querySelectorAll('[data-key="Escape"]')) pause.addEventListener('click',()=>{key('Escape',true);key('Escape',false);});
  for (const button of root.querySelectorAll('[data-key]:not([data-key="Escape"])')) {
    const code=button.dataset.key;
    button.addEventListener('pointerdown',event=>{
      if (actions.has(code)) return;
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      actions.set(code,event.pointerId);
      key(code,true);
    });
    for (const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,event=>{
      if (actions.get(code)!==event.pointerId) return;
      actions.delete(code);
      key(code,false);
    });
  }

  function reset() {
    resetMove();
    resetAim();
    aim.x=aim.y=lastAim.x=lastAim.y=0;
    if (firePointer!==undefined && canvas.hasPointerCapture(firePointer)) canvas.releasePointerCapture(firePointer);
    firePointer=undefined;
    tapPosition=undefined;
    for (const code of actions.keys()) key(code,false);
    actions.clear();
    move.x=move.y=0;
    fireTap=false;
  }
  function updateVisibility() {
    const mobile=activeMatch && mobileLayout();
    const show=activeMatch && (mobile || desktopTouch);
    if (visible===show && mobileVisible===mobile) return;
    visible=show;
    mobileVisible=mobile;
    if (!show) {
      reset();
      popover.hidden=true;
      menu.setAttribute('aria-expanded','false');
    }
    if (audioPanel) (mobile ? popover : document.body).prepend(audioPanel);
    root.hidden=!show;
    root.classList.toggle('touch-desktop',show && !mobile);
    document.body.classList.toggle('touch-match',mobile);
    document.body.classList.toggle('touch-desktop-match',show && !mobile);
  }
  addEventListener('pointerdown',event=>{
    if (event.pointerType!=='touch' || mobileLayout() || desktopTouch) return;
    desktopTouch=true;
    updateVisibility();
  },{capture:true});
  canvas.addEventListener('pointermove',event=>{
    if (event.pointerType==='mouse' && !mobileVisible && !aim.x && !aim.y) lastAim.x=lastAim.y=0;
  });
  addEventListener('blur',reset);
  return {
    move,
    enterFullscreen,
    visible:()=>visible,
    mobileVisible:()=>mobileVisible,
    guideLayout:()=>({mobile:mobileLayout() || desktopTouch,tap:aimMode==='tap'}),
    settingsMarkup() {
      return (mobileLayout() || touchCapable.matches || desktopTouch) ? `<label class="settings-row">Shooting controls <select id="mobile-aim"><option value="joystick" ${aimMode==='joystick'?'selected':''}>Joystick</option><option value="tap" ${aimMode==='tap'?'selected':''}>Tap to shoot</option></select></label>
      <details class="binding-settings" data-setting-group="touch"><summary>Touch button layout</summary>
        <div class="touch-layout-preview"><img src="${layoutPreview()}" alt="Your character on Port Meridian"><div>${controlButtons(true)}</div></div>
        ${buttonLayout.map(([code,text,shown])=>`<div class="settings-row"><label><input type="checkbox" data-touch-visible="${code}" ${shown?'checked':''}>${text}</label><input type="range" min="28" max="64" value="34" data-touch-size="${code}" aria-label="${text} size"></div>`).join('')}
      </details>` : '';
    },
    setAimMode(mode) {
      if (mode!=='joystick' && mode!=='tap') return;
      reset();
      aimMode=mode;
      aimStick.hidden=mode!=='joystick';
      try {localStorage.setItem(aimPreference,mode);} catch {}
    },
    camera(canvas,player,objective,phase,spectating=false) {
      const desktop=Boolean(player && !mobileLayout());
      canvas.classList.toggle('desktop-arena',desktop);
      const zoomed=Boolean((mobileVisible || spectating && mobileLayout()) && (player?.hp>0 || spectating));
      canvas.classList.toggle('mobile-zoomed',zoomed);
      const screenWidth=canvas.clientWidth, screenHeight=canvas.clientHeight;
      const aspect=screenWidth/Math.max(1,screenHeight);
      const camera=zoomed && screenWidth>0 ? mobileCamera(player,aspect,Math.min(screenWidth,screenHeight)) : null;
      const direction=offscreenObjective(camera,objective);
      indicator.hidden=!direction;
      if (direction) {
        if (objectiveLabel.textContent!==direction.text) objectiveLabel.textContent=direction.text;
        indicator.style.left=direction.x*100+'%';
        indicator.style.top=direction.y*100+'%';
        arrow.style.transform=`rotate(${direction.angle}rad)`;
      }
      return desktop && aspect>0 ? desktopCamera(phase==='active' && (player.hp || spectating) ? player : null,aspect) : camera;
    },
    aimAt(pointer,camera,actor) {
      if (visible && aimMode==='joystick' && actor && (lastAim.x || lastAim.y)) {
        pointer.x=actor.x+lastAim.x*80;
        pointer.y=actor.y+lastAim.y*80;
      } else if (visible && tapPosition && (firePointer!==undefined || fireTap)) {
        Object.assign(pointer,mapPointer(canvas,tapPosition,camera));
      }
    },
    setUseLabel(label) {
      const text=actions.has('KeyE') ? 'Use' : label;
      if (useButton.textContent!==text) useButton.textContent=text;
    },
    firing:()=>firePointer!==undefined || Boolean(aim.x || aim.y) || fireTap,
    consumeFire:()=>{fireTap=false;},
    show(active) {
      document.body.classList.toggle('phone-layout',mobileLayout());
      activeMatch=Boolean(active);
      updateVisibility();
    },
  };
}
