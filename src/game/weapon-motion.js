import { gear,magazineCapacity,reloadDuration } from './match.js';
import { paintWeapon } from './weapon-art.js';

const profiles=[
  {kick:3.1,tilt:.16,muzzle:6,mag:-3,depth:3,reloadTilt:.24,feed:[-2,9],color:'#ffd978'},
  {kick:2.1,tilt:.09,muzzle:9,mag:0,depth:4,reloadTilt:-.23,feed:[4,8],color:'#75e8fa'},
  {kick:4.7,tilt:.19,muzzle:12,mag:-1,depth:5,reloadTilt:.34,feed:[8,2],color:'#cb9aff'},
  {kick:3.7,tilt:-.14,muzzle:10,mag:1,depth:4,reloadTilt:-.33,feed:[-7,1],color:'#68f6b3'},
  {kick:5.5,tilt:.21,muzzle:13,mag:3,depth:6,reloadTilt:.42,feed:[-3,11],color:'#ffa172'},
  {kick:6.5,tilt:.27,muzzle:12,mag:3,depth:3,reloadTilt:-.32,color:'#f5e8ff'},
  {kick:.55,tilt:.015,muzzle:14,mag:0,depth:0,reloadTilt:0,color:'#ff8ae4'},
  {kick:4.2,tilt:.12,muzzle:15,mag:0,depth:6,reloadTilt:-.28,feed:[-6,10],color:'#85c9ff'},
];

const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));

function arm(c,shoulder,elbow,hand,cloth) {
  c.beginPath();
  c.moveTo(...shoulder);
  c.lineTo(...elbow);
  c.lineTo(...hand);
  c.lineCap=c.lineJoin='round';
  c.strokeStyle='#182127';
  c.lineWidth=5.1;
  c.stroke();
  c.strokeStyle=cloth;
  c.lineWidth=3.5;
  c.stroke();
  c.fillStyle='#b8c5cb';
  c.beginPath();
  c.arc(...hand,1.9,0,Math.PI*2);
  c.fill();
}

function magazinePosition(actor,item,profile,progress) {
  if (item.pelletAngles.length>1) {
    const shells=clamp(magazineCapacity(actor)-actor.ammo,1,5);
    const insert=(progress*shells)%1;
    return {x:profile.mag-4*(1-insert),y:5+8*(1-insert),shell:true};
  }
  const transfer=progress<.5 ? clamp((progress-.14)/.28,0,1) : 1-clamp((progress-.54)/.27,0,1);
  const [dx,dy]=profile.feed;
  return {x:profile.mag+dx*transfer,y:5+dy*transfer};
}

function drawPart(c,part,profile) {
  if (part.shell) {
    c.fillStyle='#63432e';
    c.fillRect(part.x-4,part.y-1.6,8,3.2);
    c.fillStyle='#f8bf68';
    c.fillRect(part.x+1,part.y-1.6,3,3.2);
    return;
  }
  c.fillStyle='#141e25';
  c.fillRect(part.x-2.7,part.y-2,5.4,profile.depth+3);
  c.fillStyle=profile.color;
  c.fillRect(part.x-1.5,part.y-.5,3,1.5);
  c.fillStyle='#4b606a';
  c.fillRect(part.x-1.6,part.y+1,3.2,profile.depth);
}

function drawCharge(c,charge,charging,color) {
  c.fillStyle='#10171e';
  c.fillRect(-6,-3.6,14,4.7);
  c.fillStyle=color;
  c.fillRect(-5,-2.7,12*charge,2.7);
  if (!charging) return;
  c.fillStyle='#ffe2ff';
  c.beginPath();
  c.moveTo(2,-13);
  c.lineTo(-2,-8);
  c.lineTo(1,-8);
  c.lineTo(-1,-4.5);
  c.lineTo(5,-9.6);
  c.lineTo(2,-9.6);
  c.closePath();
  c.fill();
}

function drawMuzzle(c,profile,amount) {
  if (amount<=0) return;
  c.globalAlpha=clamp(amount*1.6,0,1);
  c.fillStyle=profile.color;
  c.beginPath();
  c.moveTo(profile.muzzle-1,0);
  c.lineTo(profile.muzzle+3,-2.6);
  c.lineTo(profile.muzzle+7,0);
  c.lineTo(profile.muzzle+3,2.6);
  c.closePath();
  c.fill();
  c.globalAlpha=1;
}

export function paintHeldAction(c,actor,shot,cloth) {
  const item=gear[actor.item] || gear[0];
  const profile=profiles[actor.item] || profiles[0];
  const recoil=shot ? (item.beam ? .48 : clamp(shot.life/.12,0,1)**2) : 0;
  const reload=actor.reload>0 && !item.beam;
  const progress=reload ? clamp(1-actor.reload/reloadDuration(actor),0,1) : 0;
  const dip=reload ? Math.sin(Math.PI*progress) : 0;
  const grip={x:15-profile.kick*recoil-4*dip,y:4+3.2*dip};
  const tilt=-profile.tilt*recoil+dip*profile.reloadTilt;
  const part=reload ? magazinePosition(actor,item,profile,progress) : null;
  const toBody=({x,y})=>[grip.x+x*Math.cos(tilt)-y*Math.sin(tilt),grip.y+x*Math.sin(tilt)+y*Math.cos(tilt)];

  c.save();
  arm(c,[1,7],[6,9],[grip.x-3,grip.y+3],cloth);
  arm(c,[2,-7],[7,-5],part ? toBody(part) : toBody({x:4,y:2}),cloth);
  c.translate(grip.x,grip.y);
  c.rotate(tilt);
  paintWeapon(c,actor.item,0,0,.68,true);
  if (part) drawPart(c,part,profile);
  if (item.beam) drawCharge(c,clamp(actor.ammo/item.capacity,0,1),!shot && !actor.beamFired && actor.ammo<item.capacity,profile.color);
  drawMuzzle(c,profile,Math.max(0,recoil-.52));
  c.restore();
}
