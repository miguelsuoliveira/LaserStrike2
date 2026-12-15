import { paintHeldAction } from './weapon-motion.js';
import { hitFlashDuration,powerUpColors } from './match.js';
import { actorLook,characterLook,uniformColor } from './character-look.js';

const size = 56;
const uniforms = [
  { cloth:'#756043', armor:'#403d33', helmet:'#9b7850', trim:'#dcab76' },
  { cloth:'#465d76', armor:'#29384e', helmet:'#577695', trim:'#8fbbda' },
];

function makeSprite(team, stride, brightness, pattern) {
  const sprite=document.createElement('canvas');
  sprite.width=sprite.height=size*2;
  const c=sprite.getContext('2d');
  c.setTransform(2,0,0,2,size,size);
  const uniform=uniforms[team];
  const accent=uniformColor(team,brightness);
  const light=uniformColor(team,Math.min(100,brightness+35));
  const glowing=[4,6,10,14].includes(pattern);
  const armor=c.createLinearGradient(-13,-12,7,10);
  armor.addColorStop(0,'#26303b');
  armor.addColorStop(.23,'#8e9ba8');
  armor.addColorStop(.37,uniform.armor);
  armor.addColorStop(1,'#0b121d');
  const shell=c.createLinearGradient(-5,-7,8,7);
  shell.addColorStop(0,uniform.helmet);
  shell.addColorStop(.31,light);
  shell.addColorStop(.42,uniform.helmet);
  shell.addColorStop(.78,'#222c38');
  shell.addColorStop(1,'#0d1521');

  function shape(color,points,outline=false) {
    c.beginPath();
    c.moveTo(...points[0]);
    for (const point of points.slice(1)) c.lineTo(...point);
    c.closePath();
    c.fillStyle=color;
    c.fill();
    if (outline) {
      c.lineJoin='round';
      c.lineWidth=1.1;
      c.strokeStyle='#151b21';
      c.stroke();
    }
  }

  c.fillStyle='#130e1063';
  c.beginPath();
  c.ellipse(-1,2,14,13,0,0,Math.PI*2);
  c.fill();

  for (const side of [-1,1]) {
    const boot=-11+side*stride;
    shape('#293039',[[boot-5,side*8],[boot+4,side*8],[boot+4,side*3],[boot-5,side*3]],true);
    shape(uniform.cloth,[[-9,side*5],[-5,side*6],[-3,side*12],[1,side*14],
      [6,side*10],[3,side*7],[1,side*4]],true);
    shape(accent,[[-3,side*12],[1,side*14],[5,side*11],[4,side*8],[0,side*9]]);
    shape('#202a35',[[1,side*13],[5,side*11],[5,side*8],[2,side*9]],true);
    shape(light,[[0,side*12],[4,side*10],[3,side*9],[-1,side*11]]);
    shape('#5a6571',[[boot-4,side*7],[boot+1,side*7],[boot+1,side*5],[boot-4,side*5]]);
  }
  shape(armor,[[-13,-7],[-8,-10],[3,-8],[6,-4],[5,7],[-6,10],[-13,7]],true);
  shape('#151c25',[[-12,-7],[-8,-8],[-3,-6],[-3,6],[-8,8],[-12,7]],true);
  c.save();
  if (glowing) {
    c.shadowColor=light;
    c.shadowBlur=8;
  }
  if (pattern===1) {c.fillStyle=accent;c.fillRect(-7,-6,2,12);}
  if (pattern===2) shape(accent,[[-9,-5],[-5,0],[-9,5],[-7,5],[-3,0],[-7,-5]]);
  if (pattern===3) {c.fillStyle=accent;for (const y of [-5,0,5]) c.fillRect(-7,y,2,2);}
  const marks=[
    [],[],[],[],
    [[-11,-6,5,2],[-8,-2,5,2],[-12,1,4,2],[-7,4,4,2]],
    [[-11,-6,8,2],[-11,-2,8,1],[-11,1,8,2],[-11,5,8,1]],
    [[-10,-6,2,2],[-6,-3,1,1],[-9,-1,2,4],[-10,0,4,2],[-6,5,2,2]],
    [[-12,-6,5,4],[-8,-2,5,3],[-12,1,6,2],[-7,3,4,3]],
    [[-11,-6,2,10],[-9,-4,3,2],[-8,-2,4,2],[-7,0,3,4],[-10,4,3,2]],
    [[-11,-6,3,3],[-5,-6,3,3],[-8,-3,3,3],[-11,0,3,3],[-5,0,3,3],[-8,3,3,3],[-11,6,3,2]],
    [[-10,-7,2,2],[-9,-5,1,9],[-8,-2,4,1],[-5,-5,2,3],[-11,4,3,2],[-8,4,4,1],[-5,5,2,2]],
    [],[],[],[],
  ][pattern];
  if (pattern===11) {
    for (const y of [-6,-1,4]) shape(accent,[[-11,y],[-8,y+1],[-4,y-1],[-6,y+2],[-11,y+3]]);
  }
  if (pattern===12) {
    c.strokeStyle=accent;
    c.lineWidth=1;
    for (const x of [-12,-9,-6]) {
      c.beginPath();
      c.moveTo(x+2,-7);
      c.bezierCurveTo(x-2,-2,x+5,0,x+1,7);
      c.stroke();
    }
  }
  if (pattern===13) {
    c.strokeStyle=accent;
    c.lineWidth=.9;
    for (const [x,y] of [[-9,-5],[-5,-2],[-9,1],[-5,4],[-9,7]]) {
      c.beginPath();
      for (let i=0;i<6;i++) c.lineTo(x+Math.cos(i*Math.PI/3)*2.5,y+Math.sin(i*Math.PI/3)*2.5);
      c.closePath();
      c.stroke();
    }
  }
  if (pattern===14) shape(accent,[[-6,-8],[-11,0],[-7,0],[-10,8],[-3,-2],[-7,-2]]);
  if (!pattern) shape('#626866',[[-11,-6],[-7,-7],[-7,7],[-11,6]]);
  for (let i=0;i<marks.length;i++) {
    c.fillStyle=i%3===1 ? uniformColor(team,Math.max(0,brightness-30)) : accent;
    c.fillRect(...marks[i]);
  }
  c.restore();
  shape('#6d7983',[[-12,-7],[-8,-9],[-6,-8],[-10,-7]]);
  shape('#111822',[[-13,-5],[-11,-5],[-11,5],[-13,5]],true);
  if (!pattern) shape('#252a2e',[[-11,-5],[-8,-5],[-8,-2],[-11,-2]]);
  if (!pattern) shape('#252a2e',[[-11,1],[-8,1],[-8,4],[-11,4]]);
  if (team===0) {
    shape(shell,[[-5,-3],[-2,-7],[4,-7],[8,-4],[9,1],[7,5],[3,7],[-3,5]],true);
  } else {
    shape(shell,[[-5,-4],[-2,-7],[5,-7],[9,-4],[9,4],[5,7],[-2,7],[-5,4]],true);
  }
  shape('#384652',[[-4,-3],[-1,-6],[5,-6],[7,-4],[2,-3],[-2,1],[-4,3]]);
  shape(uniform.trim,[[-2,-5],[4,-6],[7,-4],[4,-4],[-1,-3]]);
  shape('#111923',[[5,-5],[8,-4],[10,-1],[10,2],[8,5],[5,4],[7,0]],true);
  c.save();
  if (glowing) {
    c.shadowColor=light;
    c.shadowBlur=7;
  }
  shape(light,[[8,-3],[9,-1],[9,1],[8,3],[7,3],[8,0],[7,-3]]);
  shape('#e8faffb8',[[7.4,-3],[8.8,-1.7],[8.2,-1.3],[6.9,-2.5]]);
  c.restore();
  shape(accent,[[-4,-2],[-2,-2],[-2,2],[-4,2]]);
  return sprite;
}

const sprites=new Map();
const motion=new WeakMap();
const hitSprites=new WeakMap(), spawnSprites=new WeakMap(), dashSprites=new WeakMap();
const outlines=new WeakMap();

function spriteFor(actor,pose) {
  const {brightness,pattern}=characterLook(actorLook(actor));
  const key=`${actor.team}:${brightness}:${pattern}:${pose}`;
  if (!sprites.has(key)) {
    if (sprites.size>=180) sprites.delete(sprites.keys().next().value);
    sprites.set(key,makeSprite(actor.team,[0,3,-3][pose],brightness,pattern));
  }
  return sprites.get(key);
}

function outlineFor(sprite,color) {
  if (!outlines.has(sprite)) outlines.set(sprite,new Map());
  const cached=outlines.get(sprite);
  if (cached.has(color)) return cached.get(color);
  const outline=document.createElement('canvas');
  outline.width=outline.height=sprite.width;
  const c=outline.getContext('2d');
  for (const [x,y] of [[-1.5,0],[1.5,0],[0,-1.5],[0,1.5],[-1,-1],[-1,1],[1,-1],[1,1]]) {
    c.drawImage(sprite,x,y);
  }
  c.globalCompositeOperation='source-in';
  c.globalAlpha=.55;
  c.fillStyle=color;
  c.fillRect(0,0,outline.width,outline.height);
  c.globalCompositeOperation='destination-out';
  c.globalAlpha=1;
  c.drawImage(sprite,0,0);
  cached.set(color,outline);
  return outline;
}

export function warmCharacter(actor) {
  const color=powerUpColors[actor.powerUp];
  for (let pose=0;pose<3;pose++) {
    const sprite=spriteFor(actor,pose);
    if (color) outlineFor(sprite,color);
  }
}

export function paintTacticalCharacter(context, actor, hitFlash=0, spawnFlash=0, shot=null, local=false, hologram=false,motionEffects=false) {
  const previous=motion.get(actor);
  const moved=previous ? Math.hypot(actor.x-previous.x,actor.y-previous.y) : 0;
  const step=moved<45 ? (previous?.step || 0)+moved : 0;
  motion.set(actor,{x:actor.x,y:actor.y,step});
  const pose=moved>.4 && moved<45 ? 1+Math.floor(step/9)%2 : 0;
  const sprite=spriteFor(actor,pose);
  if (motionEffects && local && moved>1 && moved<45 && actor.hp) {
    context.save();
    const distance=Math.min(8,moved*1.6);
    context.translate((previous.x-actor.x)*distance/moved,(previous.y-actor.y)*distance/moved);
    context.rotate(actor.angle);
    context.globalAlpha=.16;
    context.drawImage(sprite,-size/2,-size/2,size,size);
    context.restore();
  }
  context.rotate(actor.angle);
  if (actor.hp && !hologram) {
    const color=powerUpColors[actor.powerUp];
    if (color) context.drawImage(outlineFor(sprite,color),-size/2,-size/2,size,size);
    context.drawImage(sprite,-size/2,-size/2,size,size);
    paintHeldAction(context,actor,shot,uniforms[actor.team].cloth);
  }
  if (hitFlash>0 || spawnFlash>0 || hologram) {
    const flashSprites=hologram ? dashSprites : hitFlash>0 ? hitSprites : spawnSprites;
    if (!flashSprites.has(sprite)) {
      const tinted=document.createElement('canvas');
      tinted.width=tinted.height=sprite.width;
      const tint=tinted.getContext('2d');
      tint.drawImage(sprite,0,0);
      tint.globalCompositeOperation='source-atop';
      tint.fillStyle=hologram ? '#72eafd' : hitFlash>0 ? '#ff303d' : '#fff';
      tint.fillRect(0,0,tinted.width,tinted.height);
      if (hologram) {
        tint.fillStyle='#136b96';
        for (let y=0;y<tinted.height;y+=6) tint.fillRect(0,y,tinted.width,2);
      }
      flashSprites.set(sprite,tinted);
    }
    if (!hologram) context.globalAlpha=hitFlash>0 ? (local ? .98 : .72)*Math.sqrt(Math.min(1,hitFlash/hitFlashDuration)) : spawnFlash;
    context.drawImage(flashSprites.get(sprite),-size/2,-size/2,size,size);
  }
}
