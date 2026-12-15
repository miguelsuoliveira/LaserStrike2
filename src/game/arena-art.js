import { paintWeapon,weaponGlow } from './weapon-art.js';
import { paintTacticalCharacter,warmCharacter } from './tactical-art.js';
import { paintSurroundings,paintBarricades } from './arena-surroundings.js';
import { litArena } from './arena-quality.js';
import { dashEffectDuration,gear,reloadDuration,roundDuration } from './match.js';
import { width,height,mapScale,arenas,colors,radius,roundObstacle } from './arena.js';

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const backgrounds=new WeakMap();
function backdropFor(arena,scale=1) {
  if (scale===1 && backgrounds.has(arena)) return backgrounds.get(arena);
  const {walls,spawn,palette}=arena;
  const backdrop = document.createElement('canvas');
  const rasterScale=Math.min(scale,1/mapScale);
  backdrop.width=Math.round(width*rasterScale);
  backdrop.height=Math.round(height*rasterScale);
  const art = backdrop.getContext('2d');
  art.scale(rasterScale,rasterScale);
  art.fillStyle='#302e2c';
  art.fillRect(0,0,width,height);
  for (let y=0;y<height;y+=24) {
    for (let x=y%48 ? 0 : -16;x<width;x+=32) {
      const shade = Math.abs(x*23+y*31)%11;
      art.fillStyle=`rgb(${palette[0]+24+shade},${palette[1]+24+shade},${palette[2]+24+shade})`;
      art.fillRect(x,y,31,23);
    }
  }
  const exposure=art.createLinearGradient(0,0,width,height);
  exposure.addColorStop(0,'#8bd6ef29');
  exposure.addColorStop(.42,'#ffdea139');
  exposure.addColorStop(.66,'#fff0c51f');
  exposure.addColorStop(1,'#535dac36');
  art.fillStyle=exposure;
  art.fillRect(0,0,width,height);
  for (const {x,y} of arena.sites) {
    const sheen=art.createRadialGradient(x+30,y-24,4,x+30,y-24,150);
    sheen.addColorStop(0,'#bcc7be67');
    sheen.addColorStop(.48,'#74adbb30');
    sheen.addColorStop(1,'#74adbb00');
    art.fillStyle=sheen;
    art.fillRect(x-120,y-174,300,300);
  }
for (const [x,y] of arena.id==='developer' ? [] : spawn) {
  art.fillStyle='#263b3a';
  art.fillRect(x-45,y-85,124,170);
  art.strokeStyle='#6a8b83';
  art.strokeRect(x-45,y-85,124,170);
}
for (const [originalX,originalY,label] of (arena===arenas[0] ? [[495,155,'NORTH ARCADE'],[495,574,'SOUTH ARCADE'],[243,360,'QUAY PLAZA'],[1100,360,'BASTION']] : [])) {
  const x=originalX*mapScale,y=originalY*mapScale;
  art.fillStyle='#d4b79490';
  art.font='bold 14px system-ui';
  art.textAlign='center';
  art.fillText(label,x,y+79);
  art.strokeStyle='#c8a88480';
  art.lineWidth=2;
  art.strokeRect(x-54,y-49,108,98);
}
for (const [x,y] of (arena===arenas[0] ? [[247*mapScale,360*mapScale],[888*mapScale,360*mapScale]] : arena.sites.map(site=>[site.x,site.y]))) {
  art.save();
  art.translate(x,y);
  for (let i=0;i<8;i++) {
    art.rotate(Math.PI/4);
    art.fillStyle=i%2?'#ba885d':'#497c77';
    art.beginPath();
    art.moveTo(0,0);
    art.lineTo(-14,-25);
    art.lineTo(0,-41);
    art.lineTo(14,-25);
    art.closePath();
    art.fill();
  }
  art.restore();
}
for (const box of walls) paintObstacle(art,box);
if (scale===1) backgrounds.set(arena,backdrop);
return backdrop;
}

function paintObstacle(c,[x,y,w,h,material]) {
  const tones={
    brick:['#ad5e49','#ffbe95'], glass:['#55dce147','#bafafa'], pillar:['#69619c','#c9bcff'],
    tree:['#38825b','#98efa8'], stall:['#b15b55','#ffdc9b'], dish:['#4f65a5','#aebcfc'],
    equipment:['#465b8c','#9dc6ff'], scrap:['#74584b','#ffb17a'],
  };
  const [base,highlight]=tones[material];
  c.fillStyle='#19294065';
  c.strokeStyle=highlight;
  c.lineWidth=2;
  if (roundObstacle(material)) {
    circle(c,x+w/2+4,y+h/2+5,w/2); c.fill();
    c.fillStyle=base;
    circle(c,x+w/2,y+h/2,w/2); c.fill(); c.stroke();
    c.globalAlpha=.55;
    circle(c,x+w*.44,y+h*.42,w*.25); c.stroke();
    c.globalAlpha=1;
    return;
  }
  c.fillRect(x+3,y+5,w,h);
  c.fillStyle=base;
  c.fillRect(x,y,w,h);
  c.strokeRect(x+1,y+1,w-2,h-2);
  if (material==='glass') {
    c.beginPath();
    c.moveTo(x+4,y+h-4);
    c.lineTo(x+w-4,y+4);
    c.stroke();
    return;
  }
  c.strokeStyle='#291e2e65';
  if (material==='brick') {
    for (let row=0; row*8<h-5; row++) {
      const top=y+row*8+3, bottom=Math.min(y+h-3,top+8);
      c.beginPath();
      c.moveTo(x+3,bottom);
      c.lineTo(x+w-3,bottom);
      for (let seam=x+8+(row%2)*8;seam<x+w-4;seam+=16) {
        c.moveTo(seam,top);c.lineTo(seam,bottom);
      }
      c.stroke();
    }
  } else {
    c.strokeRect(x+5,y+5,w-10,h-10);
    c.fillStyle=highlight;
    for (let i=10;i<Math.max(w,h)-7;i+=15) {
      c.fillRect(w>=h?x+i:x+5,w>=h?y+5:y+i,4,4);
    }
  }
}

let armedGlow;
function relayGlow() {
  if (armedGlow) return armedGlow;
  armedGlow=document.createElement('canvas');
  armedGlow.width=armedGlow.height=160;
  const c=armedGlow.getContext('2d');
  const light=c.createRadialGradient(80,80,24,80,80,80);
  light.addColorStop(0,'#ffad687a');
  light.addColorStop(1,'#ffad6800');
  c.fillStyle=light;
  c.fillRect(0,0,160,160);
  return armedGlow;
}

const labelWidths=new WeakMap();
const circle = (c,x,y,r)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);};
function paintDroppedWeapon(c,drop,selected) {
  c.save();
  c.translate(drop.x,drop.y);
  if (selected) {
    c.strokeStyle='#ffe097';
    c.lineWidth=1.25;
    c.beginPath();
    c.ellipse(0,0,25,11,0,0,Math.PI*2);
    c.stroke();
  }
  c.rotate(-.23+drop.item*.11);
  paintWeapon(c,drop.item,1,1,1.1);
  c.restore();
}

function paintRelay(c,point,armed=false) {
  c.save();
  c.translate(point.x,point.y);
  c.fillStyle='#15181d';
  c.fillRect(-13,-9,26,18);
  c.fillStyle='#5e6467';
  c.fillRect(-11,-7,22,14);
  c.fillStyle='#222e35';
  c.fillRect(-8,-5,16,10);
  c.fillStyle=armed?'#ff5164':'#ffd575';
  c.fillRect(-5,-3,10,5);
  c.fillStyle='#93a8ab';
  c.fillRect(-11,-5,2,10);
  c.fillRect(9,-5,2,10);
  c.fillStyle='#e2e9e4';
  for (const x of [-5,-1,3]) c.fillRect(x,4,2,1);
  c.restore();
}

function paintDirectionArrow(c,player,angle,view,color,offset,opacity=1) {
  const x=Math.max(view.x+12,Math.min(view.x+view.w-12,player.x+Math.cos(angle)*offset));
  const y=Math.max(view.y+12,Math.min(view.y+view.h-12,player.y+Math.sin(angle)*offset));
  c.save();
  c.globalAlpha=opacity;
  c.translate(x,y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(10,0);
  c.lineTo(-7,-8);
  c.lineTo(-4,0);
  c.lineTo(-7,8);
  c.closePath();
  c.lineJoin='round';
  c.strokeStyle='#35151a';
  c.lineWidth=3;
  c.stroke();
  c.fillStyle=color;
  c.fill();
  c.restore();
}

function paintElectricPellet(c,trace) {
  const segments=[];
  let total=0;
  for (let i=1;i<trace.points.length;i++) {
    const from=trace.points[i-1], to=trace.points[i];
    const length=Math.hypot(to.x-from.x,to.y-from.y);
    if (!length) continue;
    segments.push({from,to,length,start:total});
    total+=length;
  }
  if (!total) return;
  const progress=Math.max(0,Math.min(1,1-trace.life/.12));
  const head=total*(.24+.76*progress);
  const tail=Math.max(0,head-25);
  const opacity=Math.min(1,trace.life*14);
  for (const {from,to,length,start} of segments) {
    const begin=Math.max(0,tail-start), end=Math.min(length,head-start);
    if (end<=begin) continue;
    const dx=(to.x-from.x)/length, dy=(to.y-from.y)/length;
    const point=(along,offset)=>[from.x+dx*along-dy*offset,from.y+dy*along+dx*offset];
    const flicker=Math.sin(progress*22+dx*9+dy*12);
    const bend=Math.min(3.2,(end-begin)*.15);
    c.beginPath();
    c.moveTo(...point(begin,0));
    c.lineTo(...point(begin+(end-begin)*.28,bend*flicker));
    c.lineTo(...point(begin+(end-begin)*.56,-bend));
    c.lineTo(...point(begin+(end-begin)*.78,bend*.58));
    c.lineTo(...point(end,0));
    c.strokeStyle=weaponGlow(trace.weapon);
    c.lineWidth=3.1;
    c.globalAlpha=opacity*.64;
    c.stroke();
    c.lineWidth=1.1;
    c.globalAlpha=opacity;
    c.stroke();
  }
}

const shotStyles={
  Spark:{width:1.6},
  Ripple:{width:1.7,dash:[12,7]},
  Prism:{width:1.25,shape:'rails'},
  Vortex:{width:1.45,shape:'wave'},
  Nova:{width:3.1},
  Laser:{width:2.6},
  Chain:{width:1.4,shape:'boom'},
};

function paintChainBooms(c,trace,alpha) {
  const progress=Math.max(0,1-trace.life/.12);
  c.beginPath();
  for (let i=1;i<trace.points.length;i++) {
    const from=trace.points[i-1],to=trace.points[i];
    const dx=to.x-from.x,dy=to.y-from.y;
    const length=Math.hypot(dx,dy);
    if (length<1) continue;
    const angle=Math.atan2(dy,dx);
    for (const [advance,size] of [[6+progress*20,13+progress*9],[1+progress*12,8+progress*5]]) {
      const offset=Math.min(length*.65,advance);
      const x=from.x+dx/length*offset,y=from.y+dy/length*offset;
      const start=-Math.PI*.56;
      const depth=size*.34;
      c.moveTo(x+Math.cos(angle)*depth*Math.cos(start)-Math.sin(angle)*size*Math.sin(start),
        y+Math.sin(angle)*depth*Math.cos(start)+Math.cos(angle)*size*Math.sin(start));
      c.ellipse(x,y,depth,size,angle,start,-start);
    }
  }
  c.globalAlpha=alpha*.35;
  c.lineWidth=7;
  c.stroke();
  c.globalAlpha=alpha;
  c.lineWidth=2.2;
  c.stroke();
}

function paintChainZaps(c,trace) {
  c.globalAlpha=Math.min(1,trace.life*7);
  c.lineCap=c.lineJoin='round';
  for (const [from,to] of trace.zaps) {
    const dx=to.x-from.x,dy=to.y-from.y;
    const length=Math.hypot(dx,dy) || 1;
    c.beginPath();
    c.moveTo(from.x,from.y);
    for (let i=1;i<6;i++) {
      const offset=(i%2 ? 1 : -1)*(i%3+3)*1.6;
      c.lineTo(from.x+dx*i/6-dy/length*offset,from.y+dy*i/6+dx/length*offset);
    }
    c.lineTo(to.x,to.y);
    c.strokeStyle=weaponGlow(trace.weapon);
    c.lineWidth=7;
    c.stroke();
    c.strokeStyle='#f3ffff';
    c.lineWidth=2.5;
    c.stroke();
    c.strokeStyle='#86d8ff';
    c.lineWidth=1.5;
    for (const end of [from,to]) {
      circle(c,end.x,end.y,5+(1-c.globalAlpha)*9);
      c.stroke();
      c.beginPath();
      for (let i=0;i<5;i++) {
        const angle=i*2*Math.PI/5;
        const x=Math.cos(angle),y=Math.sin(angle);
        c.moveTo(end.x+x*4,end.y+y*4);
        c.lineTo(end.x+x*10,end.y+y*10);
      }
      c.stroke();
    }
  }
}

function lineShot(c,points,shape) {
  c.beginPath();
  if (!shape) {
    c.moveTo(points[0].x,points[0].y);
    for (let i=1;i<points.length;i++) c.lineTo(points[i].x,points[i].y);
    return;
  }
  for (let i=1;i<points.length;i++) {
    const from=points[i-1],to=points[i];
    const length=Math.hypot(to.x-from.x,to.y-from.y);
    if (!length) continue;
    const dx=(to.x-from.x)/length,dy=(to.y-from.y)/length;
    if (shape==='rails') {
      for (const offset of [-2.4,2.4]) {
        c.moveTo(from.x-dy*offset,from.y+dx*offset);
        c.lineTo(to.x-dy*offset,to.y+dx*offset);
      }
    } else {
      c.moveTo(from.x,from.y);
      for (let along=7;along<length;along+=7) {
        const wave=2.7*Math.sin(along*.33);
        c.lineTo(from.x+dx*along-dy*wave,from.y+dy*along+dx*wave);
      }
      c.lineTo(to.x,to.y);
    }
  }
}

function paintTagShot(c,trace,enhanced,high) {
  if (trace.pellet) {
    paintElectricPellet(c,trace);
    return;
  }
  const style=shotStyles[gear[trace.weapon]?.name] || (trace.beam ? shotStyles.Laser : shotStyles.Spark);
  const alpha=Math.min(1,trace.life*8);
  c.lineCap='round';
  c.lineJoin='round';
  if (style.dash) c.setLineDash(style.dash);
  const boom=style.shape==='boom';
  lineShot(c,trace.points,boom ? undefined : style.shape);
  c.strokeStyle=weaponGlow(trace.weapon);
  if (enhanced) {
    c.globalAlpha=alpha*(high ? .22 : .3);
    c.lineWidth=style.width+(high ? 8 : 4);
    c.stroke();
  }
  c.globalAlpha=alpha*(boom ? .55 : 1);
  c.lineWidth=style.width+(trace.beam ? 3.2 : 1.8);
  c.stroke();
  c.lineWidth=style.width;
  c.stroke();
  if (boom) paintChainBooms(c,trace,alpha);
}

export function createRoundPreparation() {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=2;
  const context=canvas.getContext('2d');
  let arena,quality,roster,jobs=[];
  return {
    readyFor(nextArena,nextQuality,nextRoster) {
      return arena===nextArena && quality===nextQuality && roster===nextRoster && jobs.length===0;
    },
    tick(nextArena,nextQuality,nextRoster,actors=[]) {
      if (arena!==nextArena || quality!==nextQuality || roster!==nextRoster) {
        const mapChanged=arena!==nextArena || quality!==nextQuality;
        arena=nextArena;
        quality=nextQuality;
        roster=nextRoster;
        jobs=[
          ...(mapChanged || jobs.length ? [
            ()=>backdropFor(arena),
            ()=>litArena(quality,backdropFor(arena),arena),
            ()=>paintSurroundings(context,arena,{x:0,y:0,w:2,h:2}),
            ()=>paintBarricades(context),
            ()=>{if (quality==='high') relayGlow();},
          ] : []),
          ...gear.map((_,item)=>()=>{paintWeapon(context,item);paintWeapon(context,item,0,0,1,true);}),
          ...actors.map(actor=>()=>warmCharacter(actor)),
        ];
      }
      jobs.shift()?.();
    },
  };
}

export function paint(c, match, pointer, mini=false, quality='low', camera=null, preview=null) {
  const view=camera || {x:0,y:0,w:width,h:height};
  const inView=actor=>actor.x>=view.x-120 && actor.x<=view.x+view.w+120 &&
    actor.y>=view.y-60 && actor.y<=view.y+view.h+60;
  const sx=c.canvas.width/view.w, sy=c.canvas.height/view.h;
  c.setTransform(sx,0,0,sy,-view.x*sx,-view.y*sy);
  const arena=match?.arena || preview || (match ? arenas[0] : null);
  if (!arena) {c.fillStyle='#000';c.fillRect(0,0,width,height);return;}
  if (match && !mini && camera && (view.x<0 || view.y<0 || view.x+view.w>width || view.y+view.h>height)) {
    paintSurroundings(c,arena,view);
  }
  const previewScale=!match && preview ? Math.min(1,Math.max(sx,sy)) : 1;
  const enhanced=!mini && quality!=='low';
  const high=enhanced && quality==='high';
  const backdrop=backdropFor(arena,previewScale);
  c.drawImage(enhanced ? litArena(quality,backdrop,arena) : backdrop,0,0,width,height);
  if (match && !mini) paintBarricades(c);
  const o=match?.objective;
  for (const site of arena.sites) {
    const armed=o?.site?.name===site.name;
    if (high && armed) c.drawImage(relayGlow(),site.x-80,site.y-80);
    if (enhanced) {
      c.strokeStyle=armed?'#ffbe6680':'#92d6cb60';
      c.lineWidth=1;
      circle(c,site.x,site.y,58); c.stroke();
    }
    c.fillStyle=armed?'#f0a05088':'#183e3f9e';
    circle(c,site.x,site.y,53); c.fill();
    c.strokeStyle=armed?'#fff08f':'#88c6bd';
    c.lineWidth=2; c.setLineDash([6,6]); c.stroke(); c.setLineDash([]);
    if (armed && !mini && !reducedMotion.matches) {
      const interval=Math.max(.16,Math.min(.8,o.clock/10));
      const pulse=1-(o.clock%interval)/interval;
      c.strokeStyle=`rgba(255,173,87,${.65*(1-pulse)})`;
      c.lineWidth=2;
      circle(c,site.x,site.y,55+19*pulse);c.stroke();
    }
    c.strokeStyle=armed?'#76512d':'#142d30';
    c.lineWidth=1;
    circle(c,site.x,site.y,47); c.stroke();
    c.font='bold 30px system-ui'; c.textAlign='center'; c.fillStyle='#f7ead1';
    c.fillText(site.name,site.x,site.y+10);
  }
  if (!match) return;
  const firing=new Map();
  for (const trace of match.traces) {
    if (trace.life>0 && !trace.zapOnly && trace.shooter!==undefined) firing.set(trace.shooter,trace);
    c.save();
    if (!trace.zapOnly) paintTagShot(c,trace,enhanced,high);
    c.setLineDash([]);
    if (trace.zaps) paintChainZaps(c,trace);
    c.restore();
  }
  const sinceStart=roundDuration-match.time;
  if (!mini) for (const {actor,from,x,y,life} of match.dashes || []) {
    const opacity=Math.min(1,life/dashEffectDuration);
    c.save();
    c.globalAlpha=opacity*.75;
    c.translate(from.x,from.y);
    paintTacticalCharacter(c,{...match.actors[actor],...from},0,0,null,false,true);
    c.restore();
    if (reducedMotion.matches) continue;
    c.save();
    c.globalAlpha=opacity*.6;
    c.translate(from.x,from.y);
    c.rotate(Math.atan2(y-from.y,x-from.x));
    const length=Math.hypot(x-from.x,y-from.y);
    c.strokeStyle='#78eaff';
    c.lineWidth=1.5;
    c.beginPath();
    for (const offset of [-10,-4,4,10]) {
      c.moveTo(length*.2,offset);
      c.lineTo(length*.85-Math.abs(offset),offset*.36);
    }
    c.stroke();
    c.strokeStyle='#d9faff';
    circle(c,length,0,9+(1-opacity)*12);c.stroke();
    c.restore();
  }
  const spawnFlashDuration=5;
  const spawnFlash=!mini && match.phase==='active' && sinceStart>=0 && sinceStart<spawnFlashDuration ?
    (reducedMotion.matches ? .45 : .85*Math.cos(sinceStart*Math.PI/.7)**2)*Math.min(1,(spawnFlashDuration-sinceStart)/.4) : 0;
  for (const [index,a] of match.actors.entries()) {
    const flash=!mini && match.phase!=='results' ? a.hitFlash : 0;
    if ((!a.hp && !flash) || (!mini && !inView(a))) continue;
    c.save(); c.translate(a.x,a.y);
    if (mini) {
      c.fillStyle=colors[a.team]; circle(c,0,0,a===match.player?19:12); c.fill();
      c.restore(); continue;
    }
    if (a.practiceDummy) {
      c.fillStyle=flash?'#ff646f':'#e9b568';
      circle(c,0,0,radius);c.fill();
      c.strokeStyle='#422a35';c.lineWidth=2;
      circle(c,0,0,9);c.stroke();
      circle(c,0,0,4);c.stroke();
    } else {
      const shot=firing.get(index);
      paintTacticalCharacter(c,a,flash,a===match.player && a.hp ? spawnFlash : 0,shot?.weapon===a.item ? shot : null,a===match.player,false,!reducedMotion.matches);
    }
    c.restore();
    if (!a.hp) continue;
    if (a===match.player || a===o.carrier) {
      c.strokeStyle=a===match.player ? (a===o.carrier ? colors[0] : 'white') : '#ffdf78';
      c.lineWidth=2;
      circle(c,a.x,a.y,17); c.stroke();
    }
    const maxHp=a.maxHp ?? 100;
    if (a.hp<maxHp) {
      c.fillStyle='#181f28'; c.fillRect(a.x-12,a.y-21,24,3);
      c.fillStyle=a===match.player && flash ? '#ff3949' : colors[a.team];
      c.fillRect(a.x-12,a.y-21,24*a.hp/maxHp,3);
      if (a===match.player && flash) {
        c.strokeStyle='#ff7880';
        c.lineWidth=1;
        c.strokeRect(a.x-13,a.y-22,26,5);
      }
    }
  }
  if (!mini) {
    c.font='700 11px system-ui';
    c.textAlign='center';
    c.lineWidth=3;
    c.strokeStyle='#152124';
    const labels=[];
    for (const a of match.actors) {
      if (!a.hp || a===match.player || !inView(a)) continue;
      const y=a.y<36 ? a.y+27 : a.y-25;
      let halfWidth=labelWidths.get(a);
      if (halfWidth===undefined) {
        halfWidth=c.measureText(a.name).width/2+3;
        labelWidths.set(a,halfWidth);
      }
      let spot;
      for (const dy of [0,-13,13,-26,26]) {
        for (const dx of [0,-12,12,-24,24]) {
          const x=Math.max(halfWidth,Math.min(width-halfWidth,a.x+dx));
          const baseline=y+dy;
          if (baseline<12 || baseline>height ||
              labels.some(label=>Math.abs(label.y-baseline)<13 && Math.abs(label.x-x)<label.halfWidth+halfWidth)) continue;
          spot={x,y:baseline,halfWidth};
          break;
        }
        if (spot) break;
      }
      if (!spot) spot={x:a.x,y,halfWidth};
      labels.push(spot);
      c.fillStyle=colors[a.team];
      c.strokeText(a.name,spot.x,spot.y);
      c.fillText(a.name,spot.x,spot.y);
    }
  }
  if (!mini) {
    const canInspect=match.player.hp && match.phase==='active';
    const selected=canInspect && !match.relaySite(match.player) && match.nearbyWeapon(match.player);
    const labels=[];
    c.font='700 12px system-ui';
    c.textAlign='center';
    for (const drop of match.weaponDrops) {
      paintDroppedWeapon(c,drop,drop===selected);
      if (!canInspect || !match.weaponInReach(match.player,drop)) continue;
      const item=gear[drop.item];
      const text=`${item.name} · ${item.cost.toLocaleString()} CR`;
      const halfWidth=c.measureText(text).width/2+6;
      const x=Math.max(halfWidth,Math.min(width-halfWidth,drop.x));
      const baseline=drop.y<height-36 ? drop.y+22 : drop.y-15;
      let y=baseline;
      for (let offset=0;offset<=labels.length*2;offset++) {
        const candidate=baseline+Math.ceil(offset/2)*17*(offset%2 ? -1 : 1);
        if (candidate<14 || candidate>height-4 ||
            labels.some(label=>Math.abs(label.y-candidate)<17 && Math.abs(label.x-x)<label.halfWidth+halfWidth)) continue;
        y=candidate;
        break;
      }
      labels.push({x,y,halfWidth});
      c.fillStyle='#152124ef';
      c.fillRect(x-halfWidth,y-12,halfWidth*2,16);
      c.fillStyle=drop===selected ? '#ffe097' : '#ecf2f3';
      c.fillText(text,x,y);
    }
  }
  if (o.dropped) paintRelay(c,o.dropped);
  if (o.site) {
    paintRelay(c,o.site,true);
    if (!mini && camera?.desktop && match.phase==='active' && match.player.hp) {
      const player=match.player;
      paintDirectionArrow(c,player,Math.atan2(o.site.y-player.y,o.site.x-player.x),view,'#ff9b43',53);
    }
  }
  if (!mini && match.feedback?.hurtTime>0) {
    paintDirectionArrow(c,match.player,match.feedback.hurtAngle,view,'#ff424e',31,match.feedback.hurtTime);
  }
  if (!mini && match.announcement.time>0) {
    const {label,time,flash}=match.announcement;
    if (flash>0 && !reducedMotion.matches) {
      c.fillStyle=`rgba(210, 20, 35, ${flash*.42})`;
      c.fillRect(0,0,width,height);
    }
    c.save();
    c.globalAlpha=Math.min(1,time*6);
    c.textAlign='center';
    c.font=`900 ${camera && !camera.desktop ? 26 : 62}px system-ui`;
    c.lineJoin='round';
    c.lineWidth=9;
    c.strokeStyle='#291218';
    c.fillStyle=label==='FIRST BLOOD' ? '#ff5e69' : '#ffe097';
    c.strokeText(label,view.x+view.w/2,view.y+view.h*.48);
    c.fillText(label,view.x+view.w/2,view.y+view.h*.48);
    c.restore();
  }
  const action=match.objectiveAction();
  if (!mini && action && match.phase==='active') {
    c.beginPath();
    c.arc(action.actor.x,action.actor.y,24,-Math.PI/2,-Math.PI/2+Math.PI*2*o.progress);
    c.lineWidth=3;c.strokeStyle='#ffcf73';c.stroke();
    const x=Math.max(67,Math.min(width-67,action.actor.x));
    const y=action.actor.y<54 ? action.actor.y+44 : action.actor.y-45;
    c.fillStyle='#152124ef';
    c.fillRect(x-65,y-17,130,24);
    c.fillStyle='#ffe097';
    c.font='bold 14px system-ui';
    c.fillText(`${action.label} · ${action.remaining.toFixed(1)}s`,x,y);
  }
  const feedback=match.feedback;
  if (!mini && pointer && (feedback.killMarker>0 || (match.player.hp && match.phase==='active'))) {
    c.strokeStyle='#fff'; c.lineWidth=1.5;
    circle(c,pointer.x,pointer.y,8); c.stroke();
    c.beginPath(); c.moveTo(pointer.x-12,pointer.y); c.lineTo(pointer.x+12,pointer.y);
    c.moveTo(pointer.x,pointer.y-12); c.lineTo(pointer.x,pointer.y+12); c.stroke();
    if (match.player.reload>0) {
      const progress=Math.max(0,1-match.player.reload/reloadDuration(match.player));
      c.beginPath();
      c.arc(pointer.x,pointer.y,15,-Math.PI/2,-Math.PI/2+Math.PI*2*progress);
      c.strokeStyle='#72efd7';c.lineWidth=2;c.stroke();
      const x=Math.min(view.x+view.w-29,Math.max(view.x+29,pointer.x));
      const y=Math.min(view.y+view.h-5,Math.max(view.y+13,pointer.y+22));
      c.font=camera && !camera.desktop ? '700 8px system-ui' : '700 11px system-ui';
      c.textAlign='center';
      c.lineWidth=3;
      c.strokeStyle='#182023';
      c.fillStyle='#f9f5ed';
      c.strokeText('Reloading',x,y);
      c.fillText('Reloading',x,y);
    }
    if (feedback.killMarker>0) {
      c.strokeStyle='#ff303d';
      c.lineWidth=3.5;
      c.beginPath();
      for (const x of [-1,1]) for (const y of [-1,1]) {
        c.moveTo(pointer.x+x*10,pointer.y+y*10);
        c.lineTo(pointer.x+x*17,pointer.y+y*17);
      }
      c.stroke();
    } else if (feedback.marker>0) {
      c.strokeStyle='#ff464f';
      c.lineWidth=3;
      c.beginPath();
      c.moveTo(pointer.x-8,pointer.y-8); c.lineTo(pointer.x+8,pointer.y+8);
      c.moveTo(pointer.x+8,pointer.y-8); c.lineTo(pointer.x-8,pointer.y+8);
      c.stroke();
    }
    if (feedback.time>0) {
      const text=`−${feedback.damage} HP`;
      const x=Math.min(view.x+view.w-40,Math.max(view.x+40,pointer.x));
      const drift=reducedMotion.matches ? 0 : (1-Math.min(1,feedback.time/1.4))*13;
      const y=Math.min(view.y+view.h-15,Math.max(view.y+25,pointer.y-21-drift));
      c.font='bold 18px system-ui';
      c.lineWidth=4;
      c.strokeStyle='#1b1416';
      c.fillStyle='#ff9298';
      c.strokeText(text,x,y);
      c.fillText(text,x,y);
    }
  }
}
