import { arenaFor, clear, move, distance, laserPath, bankShot, radius, runSpeed, width, height, visible, route, warmNavigation, roundObstacle } from './arena.js';

export const gear = [
  ['Spark',0,22,9,.36,315,'Reliable short-range pulse'],
  ['Ripple',1000,16,16,.22,320,'Fast bursts, lighter hits'],
  ['Prism',2000,34,6,.54,410,'Long-range, deliberate pulses'],
  ['Vortex',3000,23,15,.27,365,'Steady pressure at midrange'],
  ['Nova',4000,30,12,.32,405,'Heavy, versatile pulses'],
  ['Shotgun',1500,16,5,.72,228,'Five pellets in a short-range spread',[-.24,-.12,0,.12,.24]],
  ['Laser',2500,6,5,.1,420,'Ricocheting beam with a self-recharging five-second charge',[0],true],
  ['Chain',5500,34,5,.5,width,'Two-pulse burst · bounces zap nearby enemies for 16 HP',[0],false,16],
].map(([name,cost,damage,capacity,interval,range,description,pelletAngles=[0],beam=false,zapDamage=0]) =>
  ({name,cost,damage,capacity,interval,range,description,pelletAngles,beam,zapDamage}));

const weaponPreferences=[
  item=>item.damage,
  item=>item.beam ? 0 : 1/item.interval,
  item=>-item.range,
  item=>item.range,
];

export function shotPaths(actor,angle,item,arena) {
  const range=weaponRange(actor,item);
  return item.pelletAngles.map(offset=>laserPath(actor.x,actor.y,angle+offset,range,arena));
}

export const powerUps=['damage','speed','health','tryhard','hacker'];
export const powerUpColors={damage:'#ff8b89',speed:'#83efa9',health:'#82c4ff',tryhard:'#edf1f0',hacker:'#dfabff'};
const primaryBoost=1.5, secondaryBoost=1.25;
const speedActionMultiplier=actor=>actor.powerUp==='speed' ? secondaryBoost : 1;
export const boostedSpeed=actor=>runSpeed*(actor.powerUp==='speed' ? primaryBoost : 1)*(gear[actor.item]?.name==='Chain' ? .75 : 1);
export const weaponRange=(actor,item=gear[actor.item])=>
  item.range*(actor.powerUp==='health' && item.name!=='Chain' ? secondaryBoost : 1);
export const magazineCapacity=(actor,item=gear[actor.item])=>
  !item.beam && actor.powerUp==='health' ? Math.ceil(item.capacity*secondaryBoost) : item.capacity;
export const reloadDuration=actor=>1.1/speedActionMultiplier(actor);
export const shotInterval=(actor,item)=>item.interval/(actor.powerUp==='damage' ? secondaryBoost : 1);
export const weaponDamage=(actor,item)=>item.damage*(actor.powerUp==='damage' && item.name!=='Chain' ? primaryBoost : 1);
const maxHealth=actor=>100*(actor.powerUp==='health' ? primaryBoost : 1);

function timeToEliminate(attacker,hp) {
  const item=gear[attacker.item];
  const damage=weaponDamage(attacker,item);
  const interval=shotInterval(attacker,item);
  if (item.beam) {
    const firingTime=Math.max(0,Math.ceil(hp/damage)*interval-attacker.beamTime);
    return firingTime+Math.max(0,firingTime-attacker.ammo)/speedActionMultiplier(attacker);
  }
  if (attacker.chainFollowup) {
    if (hp<=damage) return attacker.chainFollowup.time;
    hp-=damage;
  }
  const isBurst=Boolean(item.zapDamage);
  const pulseDamage=damage*item.pelletAngles.length;
  const shots=Math.ceil(hp/(pulseDamage*(isBurst ? 2 : 1)));
  const capacity=magazineCapacity(attacker,item);
  const needsReload=attacker.reload>0 || !attacker.ammo;
  const delay=Math.max(attacker.cooldown,needsReload ? attacker.reload || reloadDuration(attacker) : 0);
  const loaded=needsReload ? capacity : attacker.ammo;
  const reloads=Math.ceil(Math.max(0,shots-loaded)/capacity);
  const time=delay+(shots-1)*interval+reloads*Math.max(0,reloadDuration(attacker)-interval);
  return isBurst && hp-(shots-1)*pulseDamage*2>pulseDamage ? time+.08 : time;
}

export const hitFlashDuration=.36;
export const movementSpeed=actor=>boostedSpeed(actor)*(actor.hitSlow>0 ? .5 : 1);
export const dashCooldown=1.5, dashEffectDuration=.36;
const dashDistance=actor=>88*(actor.powerUp==='hacker' ? secondaryBoost : 1);
export const roundDuration=90;
export const relayDuration=15;
export const objectiveHearingRange=500;

export const defaultRounds = 11;
export const roundOptions = Array.from({length:29},(_,i)=>i+2);

const difficulty = {Relaxed:[.48,.23,2.4], Standard:[.34,.17,2.95], Expert:[.23,.11,3.55]};
const openingOffsets=[-144,-112,-80,-48,-16,16,48,80,112,144];
function scoutingRoute(arena,spawnSide) {
  const east=arena.spawn[spawnSide][0]<width/2;
  const points=[];
  for (const fraction of [.21,.5,.79]) {
    const y=height*fraction;
    for (const depth of [.72,.82,.64,.9]) {
      const x=width*(east ? depth : 1-depth);
      if (!clear(x,y,radius+4,arena)) continue;
      points.push({x,y});
      break;
    }
  }
  return points;
}
const openingLanes=arena=>arena.spawn.map(([x,y],side)=>openingOffsets.map(offset=>{
  const targetY=Math.max(24,Math.min(height-24,y+offset));
  const direction=side ? -1 : 1;
  const targetX=[112,98,86,62,38,14,0,-30,-57,-82,-108].map(gap=>x+direction*gap)
    .find(candidate=>clear(candidate,targetY,20,arena));
  return {x:targetX ?? x,y:targetY};
}));

function clearPath(from,to,arena) {
  const steps=Math.ceil(distance(from,to)/8);
  for (let i=1;i<=steps;i++) {
    const fraction=i/steps;
    if (!clear(from.x+(to.x-from.x)*fraction,from.y+(to.y-from.y)*fraction,radius,arena)) return false;
  }
  return true;
}

const coverPositions=new WeakMap();
function coverFor(arena) {
  if (!coverPositions.has(arena)) {
    const spots=[];
    const gap=radius+6;
    for (const [x,y,w,h,material] of arena.walls) {
      if (roundObstacle(material)) {
        const reach=w/2+gap;
        const perimeter=Array.from({length:8},(_,i)=>{
          const angle=i*Math.PI/4;
          return {x:x+w/2+Math.cos(angle)*reach,y:y+h/2+Math.sin(angle)*reach};
        });
        for (const [i,point] of perimeter.entries()) {
          const shelter=perimeter[(i+2)%perimeter.length];
          if (clear(point.x,point.y,radius,arena) && clear(shelter.x,shelter.y,radius,arena)) {
            spots.push({point,shelter},{point:shelter,shelter:point});
          }
        }
        continue;
      }
      for (const sx of [-1,1]) for (const sy of [-1,1]) {
        const cx=sx<0 ? x : x+w, cy=sy<0 ? y : y+h;
        const aroundX={x:cx+sx*gap,y:cy-sy*gap};
        const aroundY={x:cx-sx*gap,y:cy+sy*gap};
        if (clear(aroundX.x,aroundX.y,radius,arena) && clear(aroundY.x,aroundY.y,radius,arena)) {
          spots.push({point:aroundX,shelter:aroundY},{point:aroundY,shelter:aroundX});
        }
      }
    }
    coverPositions.set(arena,spots);
  }
  return coverPositions.get(arena);
}

function firingPosition(bot,target,arena) {
  const range=weaponRange(bot);
  const reloading=Boolean(bot.reload);
  let best=null, bestScore=Infinity;
  for (const {point,shelter} of coverFor(arena)) {
    const position=reloading ? shelter : point;
    if (!clear(position.x,position.y,radius,arena)) continue;
    const travel=distance(bot,position);
    const shot=distance(point,target);
    if (travel>240 || shot>range-12 || !visible(point,target,arena) || visible(shelter,target,arena)) continue;
    const score=travel+Math.abs(shot-range*.58)*.35;
    if (score>=bestScore) continue;
    bestScore=score;
    best=reloading ? shelter : point;
  }
  return best;
}

function plannedBankShot(bot,target,arena) {
  const range=weaponRange(bot);
  const cached=bot.bankAim;
  if (cached?.target===target && cached.arena===arena && cached.range===range) {
    const movement=Math.abs(bot.x-cached.x)+Math.abs(bot.y-cached.y)+
      Math.abs(target.x-cached.targetX)+Math.abs(target.y-cached.targetY);
    if (!movement || (cached.time>0 && movement<8)) return cached.angle;
  }
  const angle=bankShot(bot,target,range,arena);
  bot.bankAim={target,arena,range,angle,time:.1,x:bot.x,y:bot.y,targetX:target.x,targetY:target.y};
  return angle;
}

const streakNames = {2:'DOUBLE KILL',3:'RAMPAGE',5:'ABSOLUTE GODLIKE'};
const pickupRange = 38, lootSearchRange = 130;
const objectiveTime = 5, defuseCoverRange = 110;
const guardRadii=[360,302.4,240], siteClearance=95;
const guardPosts=12;

function perimeterPost(actor,site,arena,spacing=105) {
  for (let i=0;i<guardPosts;i++) {
    const angle=(actor.slot*5+i)*2*Math.PI/guardPosts;
    const point={x:site.x+Math.cos(angle)*spacing,y:site.y+Math.sin(angle)*spacing};
    if (clear(point.x,point.y,radius,arena)) return point;
  }
  return site;
}

function patrolRoute(arena,side,slot,round) {
  const stops=side ? [...arena.patrol].reverse() : arena.patrol;
  return stops.map((stop,index)=>{
    for (let i=0;i<guardPosts;i++) {
      const angle=(slot+index*3+round+i)*2*Math.PI/guardPosts;
      const point={x:stop.x+Math.cos(angle)*35,y:stop.y+Math.sin(angle)*35};
      if (clear(point.x,point.y,radius,arena)) return point;
    }
    return stop;
  });
}

function staysOutsideSite(from,to,site) {
  const dx=to.x-from.x, dy=to.y-from.y;
  const projection=((site.x-from.x)*dx+(site.y-from.y)*dy)/(dx*dx+dy*dy || 1);
  const t=Math.max(0,Math.min(1,projection));
  const nearest=Math.hypot(from.x+dx*t-site.x,from.y+dy*t-site.y);
  return nearest>=Math.min(siteClearance,distance(from,site))-1e-6;
}
const angleDelta = (from,to) => Math.atan2(Math.sin(to-from),Math.cos(to-from));
const names = ['Iris','Atlas','Mica','Aster','Vale','Dune','Cove','Echo','Sol','Reef'];

export class Match {
  constructor(size, side, level, random = Math.random, humanSlots = [], rounds = defaultRounds, mapId='harbor',sandboxArena=null) {
    this.random = random;
    this.level = level;
    this.skill=1;
    this.autoTuning=[...difficulty.Standard];
    this.score = [0,0];
    this.sandbox=Boolean(sandboxArena);
    this.arena=sandboxArena || arenaFor(mapId);
    warmNavigation(this.arena);
    coverFor(this.arena);
    this.openingLanes=openingLanes(this.arena);
    this.scoutingRoutes=[scoutingRoute(this.arena,0),scoutingRoute(this.arena,1)];
    this.openingRotation=[0,0];
    this.round = 1;
    this.killFeed=[];
    this.killId=0;
    this.roundLimit = rounds;
    this.roundsBeforeSwitch = Math.floor(rounds / 2);
    this.traces = [];
    this.actors = Array.from({length:this.sandbox ? 1 : 2*size}, (_,i) => ({
      team:Number(i>=size), slot:i%size, name:names[(i+(i>=size?3:0))%10],
      credits:0, item:0, kills:0, deaths:0, assists:0, damage:0, hp:100, powerUp:null,
      weaponPreference:weaponPreferences[i%weaponPreferences.length],
    }));
    this.player = this.actors[side*size];
    this.player.name = 'You';
    this.humans = new Set([this.player,...humanSlots.map(slot=>this.actors[slot])]);
    this.begin();
  }

  begin() {
    for (const actor of this.humans) actor.startKills=actor.kills || 0;
    this.attack = Number(this.round > this.roundsBeforeSwitch);
    const switchingSides=this.round===this.roundsBeforeSwitch+1;
    this.phase = 'buy';
    this.time = 0;
    this.readyCountdown = false;
    this.traces.length = 0;
    this.dashes = [];
    this.weaponDrops = [];
    this.roundEliminations = 0;
    this.playerRoundEliminations = 0;
    this.announcement = {label:'',time:0,flash:0};
    this.loneWatch=[null,null];
    this.bombDuty=null;
    this.siteGuard=null;
    this.teamSightings=[null,null];
    this.sightingScan=0;
    this.objective = { site:null, carrier:null, dropped:null, progress:0, actor:null, clock:0 };
    this.target=this.arena.sites[Math.floor(this.random()*this.arena.sites.length)];
    this.openingRotation=this.openingRotation.map(value=>(value+1+Math.floor(this.random()*4))%openingOffsets.length);
    for (const a of this.actors) {
      if (switchingSides && this.humans.has(a)) a.item=0;
      const spawnSide=Number(a.team!==this.attack);
      const [x,y]=this.arena.spawn[spawnSide];
      const lane=(a.slot+this.openingRotation[a.team])%openingOffsets.length;
      Object.assign(a, {
        x:x+(a.slot%2)*31, y:y+Math.floor(a.slot/2)*30-60, hp:maxHealth(a),maxHp:maxHealth(a),
        bought:false, previousItem:null, ready:false, feedback:{damage:0,time:0,marker:0,killMarker:0,hurtTime:0,hurtAngle:0}, ammo:magazineCapacity(a), reload:0, cooldown:0, hitFlash:0, hitSlow:0, beamTime:0, beamSound:0, beamFired:false, beamRest:false, beamSweep:0,
        angle:a.team===this.attack?0:Math.PI, speed:0, dashCooldown:0, path:[], routeGoal:null, routeSite:null, plan:0, reaction:0,
        travelDashWait:.8+a.slot*.24+this.round%3*.15, retreatTime:0, retreatCheck:0, chainFollowup:null, heardObjective:null,
        enemy:null, banking:false, bankAim:null, lastContact:null, contactTime:0, plantDuel:null, hits:new Map(), opening:this.openingLanes[spawnSide][lane], openingTime:3,
        strafeSide:a.slot%2 ? 1 : -1, strafeTime:.35+a.slot*.04,
        sitePatrol:(a.slot*5)%guardPosts, leavingObjective:false, scoutIndex:-1,
        patrol:(a.slot+this.round)%this.arena.patrol.length, patrolStep:(a.slot+this.round)%2 ? -1 : 1,
        patrolRoute:patrolRoute(this.arena,spawnSide,a.slot,this.round),
      });
    }
    for (const actor of this.actors) {
      if (this.humans.has(actor)) continue;
      const prefer=actor.weaponPreference;
      let choice=actor.item;
      for (const [index,item] of gear.entries()) {
        if (item.cost && item.cost<=actor.credits && prefer(item)>prefer(gear[choice])) choice=index;
      }
      if (choice!==actor.item) this.buy(actor,choice);
    }
    this.feedback=this.player.feedback;
    const attackers = this.actors.filter(a=>a.team===this.attack);
    this.objective.carrier = attackers[Math.floor(this.random()*attackers.length)];
    if (attackers.length>2) for (const team of [0,1]) {
      const scouts=this.actors.filter(actor=>actor.team===team && !this.humans.has(actor) && actor!==this.objective.carrier);
      const scout=scouts.at(-1);
      const points=this.scoutingRoutes[Number(team!==this.attack)];
      if (scout && points.length) scout.scoutIndex=(scout.slot+this.round)%points.length;
    }
    if (this.round===1) for (const actor of this.actors) {
      if (!this.humans.has(actor)) this.chooseRandomPowerUp(actor);
    }
  }

  setPowerUp(actor,powerUp) {
    if (this.phase!=='buy' || this.round!==1 || actor.ready || !powerUps.includes(powerUp)) return false;
    actor.powerUp=powerUp;
    actor.hp=actor.maxHp=maxHealth(actor);
    actor.ammo=magazineCapacity(actor);
    return true;
  }

  chooseRandomPowerUp(actor) {
    if (!actor.powerUp) this.setPowerUp(actor,powerUps[Math.floor(this.random()*powerUps.length)]);
  }

  markReady(actor) {
    if (this.phase!=='buy' || !this.humans.has(actor)) return;
    if (this.round===1 && !actor.powerUp) return false;
    actor.ready=true;
    this.checkReady();
    return true;
  }

  checkReady() {
    if (this.phase==='buy' && !this.readyCountdown && [...this.humans].every(actor=>actor.ready)) {
      for (const actor of this.actors) if (!this.humans.has(actor)) this.chooseRandomPowerUp(actor);
      this.readyCountdown=true;
      this.time=0;
    }
  }

  buy(actor, item) {
    if (!gear[item] || this.phase !== 'buy' || !actor.hp || actor.bought || actor.ready ||
      actor.item === item || actor.credits < gear[item].cost) return false;
    actor.credits -= gear[item].cost;
    if (this.humans.has(actor)) actor.previousItem=actor.item;
    actor.item = item;
    actor.ammo = magazineCapacity(actor);
    actor.bought = true;
    if (actor===this.player) this.onSound?.('buy');
    if (this.humans.has(actor)) this.onNetworkSound?.('buy',actor);
    return true;
  }

  sell(actor) {
    if (this.phase!=='buy' || !this.humans.has(actor) || !actor.hp || actor.ready ||
        !actor.bought || actor.previousItem==null) return false;
    actor.credits+=gear[actor.item].cost;
    actor.item=actor.previousItem;
    actor.ammo=magazineCapacity(actor);
    actor.previousItem=null;
    actor.bought=false;
    return true;
  }

  finish(team, reason) {
    if (this.phase !== 'active') return;
    if (this.level==='Auto' && this.humans.size) {
      // One shared difficulty per room. Limit adjustments to a quarter tier per round.
      let performance=0;
      for (const actor of this.humans) {
        const kills=actor.kills-(actor.startKills ?? actor.kills);
        performance+=Math.min(2,kills)-(actor.hp ? 0 : 1)+(actor.team===team ? .5 : -.5);
      }
      const step=Math.max(-.25,Math.min(.25,performance/this.humans.size*.2));
      this.skill=Math.max(0,Math.min(2,this.skill+step));
      const target=this.skill<1 ? difficulty.Relaxed : difficulty.Expert;
      this.autoTuning=difficulty.Standard.map((value,i)=>value+(target[i]-value)*Math.abs(this.skill-1));
    }
    this.score[team]++;
    this.reason = reason;
    this.winner = team;
    this.onSound?.(reason==='Relay disabled' ? 'defuse' : 'round');
    this.onNetworkSound?.(reason==='Relay disabled' ? 'defuse' : 'round');
    for (const a of this.actors) {
      a.credits += (a.team === team ? 1500 : 1000)*(a.powerUp==='hacker' ? primaryBoost : 1);
      if (!a.hp) a.item = 0;
    }
    if (this.score[team] > this.roundsBeforeSwitch || this.round === this.roundLimit) {
      this.phase = 'results';
      this.time = 0;
    } else {
      this.phase = this.round === this.roundsBeforeSwitch ? 'halftime' : 'result';
      this.time = this.round === this.roundsBeforeSwitch ? 5 : 3;
    }
  }

  hit(from, target, damage, origin=from, pose=target) {
    if (from.team === target.team || !target.hp) return;
    const dealt = Math.min(target.hp, damage);
    target.hp -= dealt;
    target.hitFlash=hitFlashDuration;
    if (this.humans.has(target)) {
      target.hitSlow=.5;
      target.speed=Math.min(target.speed,movementSpeed(target));
      const source=distance(origin,pose)>1e-6 ? origin : from;
      target.feedback.hurtAngle=Math.atan2(source.y-pose.y,source.x-pose.x);
      target.feedback.hurtTime=1;
    }
    const cue=target.hp ? 'hit' : 'eliminate';
    const volume=from===this.player || target===this.player ? 1 : Math.max(0,.65-distance(target,this.player)/850);
    this.onSound?.(cue,{volume});
    this.onNetworkSound?.(cue,target,from);
    from.damage += dealt;
    if (this.humans.has(from)) {
      const feedback=from.feedback;
      feedback.damage=(feedback.time>0 ? feedback.damage : 0)+dealt;
      feedback.time=1.4;
      feedback.marker=.18;
      if (!target.hp) feedback.killMarker=.35;
    }
    if (target.practiceDummy) {
      if (!target.hp) target.respawnIn=.75;
      return;
    }
    target.hits.set(from, (target.hits.get(from) || 0) + dealt);
    if (target.hp) {
      const o=this.objective;
      if (o.actor===target && !this.humans.has(target)) {
        const covered=o.site && this.actors.some(ally=>ally!==target && ally.hp && ally.team===target.team &&
          !this.humans.has(ally) && distance(ally,target)<defuseCoverRange && visible(ally,target,this.arena));
        const remaining=objectiveTime*(1-o.progress)/speedActionMultiplier(target);
        const canFinish=o.site && remaining<o.clock && remaining+.08<timeToEliminate(from,target.hp);
        if (!covered && !canFinish) {
          o.actor=null;
          o.progress=0;
          target.plantDuel=from;
          target.plan=0;
        }
      }
      return;
    }
    this.weaponDrops.push(this.droppedWeapon(target));
    target.deaths++;
    from.kills++;
    this.killFeed.push({id:++this.killId,killer:from.name,victim:target.name,expiresAt:performance.now()+5000});
    if (this.killFeed.length>5) this.killFeed.shift();
    this.roundEliminations++;
    if (from===this.player) {
      this.playerRoundEliminations++;
      const firstBlood = this.roundEliminations===1;
      const label = firstBlood ? 'FIRST BLOOD' : streakNames[this.playerRoundEliminations];
      if (label) {
        this.announcement.label = label;
        this.announcement.time = firstBlood ? 1 : 1.4;
        if (firstBlood) this.announcement.flash = 1;
      }
    }
    for (const [helper, amount] of target.hits) {
      if (helper !== from && amount >= 20) helper.assists++;
    }
    if (this.objective.carrier === target) {
      this.objective.carrier = null;
      this.objective.dropped = {x:target.x,y:target.y};
    }
  }

  reload(a) {
    if (!gear[a.item].beam && !a.reload && !a.chainFollowup && a.ammo < magazineCapacity(a)) {
      a.reload = reloadDuration(a);
      this.reloadSound(a);
    }
  }

  dash(actor,dx,dy) {
    if (this.phase!=='active' || !actor.hp || actor.dashCooldown>0 || this.objective.actor===actor) return false;
    const length=Math.hypot(dx,dy);
    if (length<.001) return false;
    const from={x:actor.x,y:actor.y,angle:actor.angle};
    const steps=16;
    const stride=dashDistance(actor)/steps;
    for (let i=0;i<steps;i++) {
      const x=actor.x+dx/length*stride, y=actor.y+dy/length*stride;
      if (!clear(x,y,radius,this.arena)) break;
      Object.assign(actor,{x,y});
    }
    if (distance(actor,from)<1) return false;
    actor.dashCooldown=actor.powerUp==='hacker' ? 1 : dashCooldown;
    this.dashes.push({actor:this.actors.indexOf(actor),from,x:actor.x,y:actor.y,life:dashEffectDuration});
    const volume=actor===this.player ? 1 : Math.max(0,.45-distance(actor,this.player)/850);
    this.onSound?.('dash',{volume});
    this.onNetworkSound?.('dash',actor);
    return true;
  }

  reloadSound(actor) {
    const volume=actor===this.player ? 1 : Math.max(0,.52-distance(actor,this.player)/850);
    this.onSound?.('reload',{weapon:actor.item,volume});
    this.onNetworkSound?.('reload',actor);
  }

  fire(a, angle, rewind) {
    if (gear[a.item].beam || this.objective.actor===a || a.cooldown || a.reload) return;
    if (!a.ammo) return this.reload(a);
    const item = gear[a.item];
    a.ammo--;
    a.cooldown = shotInterval(a,item);
    if (item.zapDamage) a.chainFollowup={angle,time:.08};
    this.firePulse(a,angle,rewind);
    if (!a.ammo && !a.chainFollowup) this.reload(a);
  }

  firePulse(a,angle,rewind,burstFollowup=false) {
    const item=gear[a.item], damage=weaponDamage(a,item);
    const bot = a!==this.player;
    this.onSound?.('shot',{weapon:a.item,bot:bot && !burstFollowup,volume:bot ? Math.max(0,.55-distance(a,this.player)/1100) : 1});
    this.onNetworkSound?.(burstFollowup?'burst-shot':'shot',a);
    const shooter=this.actors.indexOf(a);
    for (const points of shotPaths(a,angle,item,this.arena)) {
      const hits=this.hitAlongPath(a,points,damage,rewind);
      const zaps=item.zapDamage ? this.zapWallContacts(a,points,damage*item.zapDamage/item.damage,hits,rewind) : undefined;
      this.traces.push({points,team:a.team,shooter,weapon:a.item,life:.12,pellet:item.pelletAngles.length>1,burstFollowup:burstFollowup || undefined});
      if (zaps) this.traces.push({points:[],zaps,team:a.team,shooter,weapon:a.item,life:.26,zapOnly:true});
    }
  }

  fireBeam(a,angle,dt,rewind) {
    if (this.objective.actor===a) return;
    const item=gear[a.item];
    a.beamFired=true;
    const elapsed=Math.min(dt,a.ammo);
    if (elapsed<=0) return;
    a.ammo=a.ammo-elapsed<1e-8 ? 0 : a.ammo-elapsed;
    a.beamTime+=elapsed;
    const interval=shotInterval(a,item);
    const pulses=Math.floor((a.beamTime+1e-9)/interval);
    const [points]=shotPaths(a,angle,item,this.arena);
    if (pulses) {
      a.beamTime=Math.max(0,a.beamTime-pulses*interval);
      this.hitAlongPath(a,points,weaponDamage(a,item)*pulses,rewind);
    }
    const shooter=this.actors.indexOf(a);
    this.traces=this.traces.filter(trace=>!trace.beam || trace.shooter!==shooter);
    this.traces.push({points,team:a.team,shooter,weapon:a.item,life:.075,beam:true});
    a.beamSound-=elapsed;
    if (a.beamSound<=0) {
      const bot=a!==this.player;
      this.onSound?.('beam',{bot,volume:bot ? Math.max(0,.55-distance(a,this.player)/1100) : 1});
      this.onNetworkSound?.('beam',a);
      a.beamSound=.24;
    }
  }

  updateBeamCharge(a,dt) {
    const item=gear[a.item];
    if (!item.beam || a.beamFired) return;
    if (a.ammo<item.capacity && a.beamSound>0) this.reloadSound(a);
    a.ammo=Math.min(item.capacity,a.ammo+dt*speedActionMultiplier(a));
    a.beamTime=a.beamSound=a.beamSweep=0;
  }

  hitAlongPath(a,points,damage,rewind) {
    const hitActors=new Set();
    for (let i=1;i<points.length;i++) {
      const from=points[i-1], to=points[i];
      const length=distance(from,to);
      if (!length) continue;
      const dx=(to.x-from.x)/length, dy=(to.y-from.y)/length;
      for (const [index,b] of this.actors.entries()) {
        if (!b.hp || a.team===b.team || hitActors.has(b)) continue;
        const pose=rewind?.[index] || b;
        const x=pose.x-from.x, y=pose.y-from.y;
        const along=x*dx+y*dy, cross=x*dy-y*dx;
        if (along<0 || Math.abs(cross)>radius) continue;
        if (along-Math.sqrt(radius*radius-cross*cross)>=length) continue;
        hitActors.add(b);
        this.hit(a,b,damage,from,pose);
      }
    }
    return hitActors;
  }

  zapWallContacts(shooter,points,damage,hits,rewind) {
    const zaps=[];
    for (let i=1;i<points.length-1;i++) {
      const impact=points[i], exit=points[i+1];
      const length=distance(impact,exit);
      if (length<.1) continue;
      const from={x:impact.x+(exit.x-impact.x)*.1/length,y:impact.y+(exit.y-impact.y)*.1/length};
      let victim, endpoint, nearest=72;
      for (const [index,actor] of this.actors.entries()) {
        if (!actor.hp || actor.team===shooter.team || hits.has(actor)) continue;
        const pose=rewind?.[index] || actor;
        const gap=distance(impact,pose);
        if (gap>=nearest || !visible(from,pose,this.arena)) continue;
        victim=actor;
        endpoint={x:pose.x,y:pose.y};
        nearest=gap;
      }
      if (!victim) continue;
      hits.add(victim);
      this.hit(shooter,victim,damage,impact,endpoint);
      zaps.push([impact,endpoint]);
    }
    return zaps.length ? zaps : undefined;
  }

  droppedWeapon(actor) {
    return {x:actor.x,y:actor.y,item:actor.item,ammo:actor.ammo};
  }

  nearbyWeapon(actor, range=pickupRange, upgradesOnly=false) {
    let closest=null, nearest=range;
    for (const drop of this.weaponDrops) {
      if (upgradesOnly && gear[drop.item].cost<=gear[actor.item].cost) continue;
      const gap=distance(actor,drop);
      if (gap>=nearest || !visible(actor,drop,this.arena)) continue;
      closest=drop;
      nearest=gap;
    }
    return closest;
  }

  weaponInReach(actor,drop) {
    return distance(actor,drop)<pickupRange && visible(actor,drop,this.arena);
  }

  pickUpWeapon(actor, drop=this.nearbyWeapon(actor)) {
    if (!drop || this.phase!=='active' || !actor.hp ||
        !this.weaponInReach(actor,drop)) return false;
    const index=this.weaponDrops.indexOf(drop);
    if (index<0) return false;
    this.weaponDrops[index]=this.droppedWeapon(actor);
    actor.item=drop.item;
    actor.speed=Math.min(actor.speed,this.humans.has(actor) ? movementSpeed(actor) : boostedSpeed(actor));
    actor.chainFollowup=null;
    actor.ammo=Math.min(drop.ammo,magazineCapacity(actor));
    actor.reload=actor.beamTime=actor.beamSound=actor.beamSweep=0;
    actor.beamRest=false;
    if (actor===this.player) this.onSound?.('buy');
    if (this.humans.has(actor)) this.onNetworkSound?.('buy',actor);
    return true;
  }

  relaySite(actor) {
    const {site,carrier}=this.objective;
    if (site) return actor.team!==this.attack && distance(actor,site)<55 ? site : null;
    return carrier===actor ? this.arena.sites.find(zone=>distance(actor,zone)<55) : null;
  }

  canInteract(actor) {
    const current=this.objective.actor;
    return actor.hp && (!current?.hp || current===actor) && this.relaySite(actor);
  }

  useLabel(actor) {
    if (!actor?.hp || this.objective.actor===actor) return 'Use';
    if (this.canInteract(actor)) return this.objective.site ? 'Defuse' : 'Plant';
    return this.nearbyWeapon(actor) ? 'Pick up' : 'Use';
  }

  objectiveAction() {
    const { actor, site, progress } = this.objective;
    if (!actor?.hp) return null;
    return { actor, label:site ? 'Defusing' : 'Planting', remaining:objectiveTime*(1-progress)/speedActionMultiplier(actor) };
  }

  soundObjective(actor,site,planting) {
    const cue=planting ? 'planting' : 'defusing';
    const volume=Math.max(0,1-distance(actor,this.player)/objectiveHearingRange);
    this.onSound?.(cue,{volume});
    this.onNetworkSound?.(cue,actor);
    for (const bot of this.actors) {
      if (!bot.hp || bot.team===actor.team || this.humans.has(bot) || distance(actor,bot)>=objectiveHearingRange) continue;
      if (bot.heardObjective?.site!==site) bot.plan=0;
      bot.heardObjective={site,time:2.2};
    }
  }

  interact(a, dt) {
    const o = this.objective;
    const location = this.canInteract(a);
    if (!location) return;
    const activating = !o.site;
    const starting=o.actor!==a;
    if (starting) o.progress=0;
    const previous=o.progress;
    o.engaged = true;
    o.actor = a;
    a.speed=0;
    o.progress += dt * speedActionMultiplier(a) / objectiveTime;
    if (starting || (o.progress<1 && Math.floor(o.progress*5)>Math.floor(previous*5))) {
      this.soundObjective(a,location,activating);
    }
    if (o.progress < 1-1e-9) return;
    o.progress = 0;
    o.actor = null;
    if (activating) {
      o.site = location;
      o.clock = relayDuration;
      this.onSound?.('plant');
      this.onNetworkSound?.('plant');
      o.carrier = null;
      for (const actor of this.actors) {
        actor.plantDuel=actor.enemy?.hp && visible(actor,actor.enemy,this.arena) &&
          distance(actor,actor.enemy)<Math.max(weaponRange(actor),weaponRange(actor.enemy)) ? actor.enemy : null;
        actor.plan=0;
      }
    } else this.finish(a.team,'Relay disabled');
  }

  updateSightings(dt) {
    for (const [team,sighting] of this.teamSightings.entries()) {
      if (sighting && (sighting.remaining-=dt)<=0) this.teamSightings[team]=null;
    }
    this.sightingScan-=dt;
    if (this.sightingScan>0) return;
    this.sightingScan=.25;
    const living=[[],[]], sightRange=360;
    for (const actor of this.actors) if (actor.hp) living[actor.team].push(actor);
    let nearest=sightRange, pair;
    for (const orange of living[0]) for (const blue of living[1]) {
      const gap=distance(orange,blue);
      if (gap>=nearest || !visible(orange,blue,this.arena)) continue;
      nearest=gap;
      pair=[blue,orange];
    }
    if (pair) this.teamSightings=pair.map(({x,y})=>({x,y,remaining:3.5}));
  }

  watchLonePlayers(dt) {
    const objective=this.objective.site || this.objective.dropped || {x:width/2,y:height/2};
    const living=this.actors.filter(actor=>actor.hp);
    for (const team of [0,1]) {
      const survivors=living.filter(actor=>actor.team===team);
      const player=survivors[0];
      if (survivors.length!==1 || !this.humans.has(player) || distance(player,objective)<165) {
        this.loneWatch[team]=null;
        continue;
      }
      const gap=distance(player,objective);
      const watch=this.loneWatch[team];
      if (!watch || watch.player!==player || gap<watch.gap-24) {
        this.loneWatch[team]={player,gap,age:0};
      } else watch.age+=dt;
    }
  }

  updateSiteGuard() {
    const planted=this.objective.site;
    const site=planted || this.arena.sites[(this.round-1)%this.arena.sites.length];
    const team=planted ? this.attack : 1-this.attack;
    const current=this.siteGuard;
    const samePost=current?.site===site && current.team===team;
    if (samePost && current.bot?.hp && !this.humans.has(current.bot)) return;
    const rally=Boolean(samePost && (current.rally || (current.bot && !current.bot.hp)));
    let bot=null, closest=Infinity;
    for (const actor of this.actors) {
      if (actor.team!==team || !actor.hp || this.humans.has(actor)) continue;
      const gap=distance(actor,site);
      if (gap<closest) {bot=actor;closest=gap;}
    }
    if (samePost && bot===current.bot) return;
    this.siteGuard={site,team,bot,rally};
    for (const actor of this.actors) if (!this.humans.has(actor)) actor.plan=0;
  }

  retreatDash(bot,threat,keepOut) {
    if (bot.retreatCheck>0) return false;
    const gap=distance(bot,threat);
    const lowHealth=bot.hp<=bot.maxHp*.45;
    if (gap>=weaponRange(threat)+16 || (!lowHealth && !(bot.hitFlash>0 && bot.reload>0))) return false;
    bot.retreatCheck=.24;
    const away=Math.atan2(bot.y-threat.y,bot.x-threat.x);
    const reach=dashDistance(bot);
    let fallback=null, bestGap=gap+reach*.4;
    for (const offset of [Math.PI/2,-Math.PI/2,Math.PI/4,-Math.PI/4,0]) {
      const angle=away+offset*bot.strafeSide;
      const dx=Math.cos(angle), dy=Math.sin(angle);
      const end={x:bot.x+dx*reach,y:bot.y+dy*reach};
      if ((keepOut && !keepOut(bot,end)) || !clearPath(bot,end,this.arena)) continue;
      if (!visible(end,threat,this.arena)) {
        fallback={dx,dy};
        break;
      }
      const nextGap=distance(end,threat);
      if (lowHealth && nextGap>bestGap) {bestGap=nextGap;fallback={dx,dy};}
    }
    if (!fallback || !this.dash(bot,fallback.dx,fallback.dy)) return false;
    bot.path=[];
    bot.plan=0;
    bot.retreatTime=.65;
    return true;
  }

  bot(a, dt) {
    const [delay,spread,turnRate] = this.level==='Auto' ? this.autoTuning : difficulty[this.level];
    const o = this.objective;
    a.travelDashWait=Math.max(0,a.travelDashWait-dt);
    a.retreatTime=Math.max(0,a.retreatTime-dt);
    a.retreatCheck=Math.max(0,a.retreatCheck-dt);
    if (a.bankAim) a.bankAim.time-=dt;
    const carrying = o.carrier===a;
    const defending = a.team!==this.attack;
    const watch=this.loneWatch[1-a.team];
    const chase=watch?.age>=5 && watch.player.hp ? watch.player : null;
    const canReach = (from,to) => distance(from,to)<weaponRange(from);
    const duel=a.plantDuel;
    const duelVisible=duel?.hp && visible(a,duel,this.arena);
    const duelBank=duel?.hp && !duelVisible ? plannedBankShot(a,duel,this.arena) : null;
    if (duel && (!duel.hp || (duelBank===null &&
        (!duelVisible || (!canReach(a,duel) && !canReach(duel,a)))))) {
      a.plantDuel=null;
      a.plan=0;
    }
    const bomb=o.site || o.dropped;
    let handler=null;
    if (bomb && (o.site ? defending : !defending)) {
      const assigned=this.bombDuty;
      if (assigned?.bomb!==bomb || !assigned.bot?.hp || this.humans.has(assigned.bot)) {
        const bot=this.actors.reduce((nearest,candidate)=>{
          if (!candidate.hp || candidate.team!==a.team || this.humans.has(candidate)) return nearest;
          return !nearest || distance(candidate,bomb)<distance(nearest,bomb) ? candidate : nearest;
        },null);
        this.bombDuty={bomb,bot};
      }
      handler=o.actor?.hp ? o.actor : this.bombDuty.bot;
    }
    const guard=this.siteGuard;
    const onGuardDuty=a===guard?.bot;
    const rally=guard?.rally && a.team===guard.team;
    const support=o.site && defending && a!==handler;
    if (a.heardObjective && (a.heardObjective.time-=dt)<=0) {a.heardObjective=null;a.plan=0;}
    const heardSite=a.heardObjective?.site;
    const keepOut=bomb && a!==handler && !heardSite && !onGuardDuty && !rally && !support ? (from,to)=>staysOutsideSite(from,to,bomb) : null;
    const leaving=Boolean(keepOut && distance(a,bomb)<siteClearance);
    if (leaving!==a.leavingObjective) {
      a.leavingObjective=leaving;
      a.plan=0;
    }
    const duty=carrying ? this.target : a===handler ? bomb :
      heardSite ? perimeterPost(a,heardSite,this.arena,110) :
      onGuardDuty || rally ? perimeterPost(a,guard.site,this.arena,onGuardDuty ? 105 : 140) :
      support ? perimeterPost(a,o.site,this.arena,125) : null;
    const urgent=duty || chase;
    const stops=a.patrolRoute;
    const scouting=this.scoutingRoutes[Number(defending)];
    let scoutPost=scouting[a.scoutIndex];
    if (scoutPost && distance(a,scoutPost)<24) {
      a.scoutIndex=(a.scoutIndex+1)%scouting.length;
      scoutPost=scouting[a.scoutIndex];
      a.plan=0;
    }
    a.patrol%=stops.length;
    if (!urgent && !keepOut && distance(a,stops[a.patrol])<20) {
      a.patrol = (a.patrol+a.patrolStep+stops.length)%stops.length;
      a.plan = 0;
    }
    if (!a.plantDuel && this.canInteract(a) &&
        ((carrying && this.arena.sites.some(site=>distance(a,site)<43)) ||
         (o.site && a===handler && distance(a,o.site)<44))) {
      this.interact(a,dt);
      return;
    }
    a.openingTime=Math.max(0,a.openingTime-dt);
    if (a.opening && (o.site || !a.openingTime || distance(a,a.opening)<11)) {
      a.opening=null;
      a.plan=0;
    }
    a.contactTime=Math.max(0,a.contactTime-dt);
    const previousEnemy=a.enemy;
    if (previousEnemy && !previousEnemy.hp) {
      a.lastContact=null;
      a.contactTime=0;
      a.plan=0;
    }
    if (previousEnemy?.hp && visible(a,previousEnemy,this.arena)) {
      a.lastContact={x:previousEnemy.x,y:previousEnemy.y};
      a.contactTime=4;
    }
    a.plan -= dt;
    if (a.plan <= 0) {
      a.plan = .34 + this.random()*.24;
      let threat = a.plantDuel || this.actors.filter(b=>b.hp && b.team!==a.team && (canReach(a,b) || canReach(b,a)) && visible(a,b,this.arena))
        .sort((left,right)=>distance(a,left)-distance(a,right))[0];
      let bank=duelBank;
      if (!threat) {
        const rivals=this.actors.filter(b=>b.hp && b.team!==a.team && canReach(a,b))
          .sort((left,right)=>distance(a,left)-distance(a,right));
        for (const rival of rivals) {
          bank=plannedBankShot(a,rival,this.arena);
          if (bank===null) continue;
          threat=rival;
          break;
        }
      }
      a.banking=bank!==null;
      if (threat!==a.enemy) a.reaction = delay + this.random()*.22;
      a.enemy = threat;
      if (threat && !a.banking) {
        a.lastContact={x:threat.x,y:threat.y};
        a.contactTime=4;
      }
      const approach = threat && !canReach(a,threat) && canReach(threat,a);
      const loot = !threat && !urgent && this.nearbyWeapon(a,lootSearchRange,true);
      const alert=this.teamSightings[a.team];
      const search=a.contactTime && a.lastContact && distance(a,a.lastContact)>16 ? a.lastContact :
        alert && distance(a,alert)>25 ? alert : null;
      const target=threat && !a.banking ? threat : search;
      const seekCover=target && (threat || !clearPath(a,target,this.arena));
      const cover=(!urgent && !keepOut || chase && !duty) && !a.banking && seekCover ? firingPosition(a,target,this.arena) : null;
      const closingIn=chase && threat===chase && !approach;
      const destination=a.plantDuel ? (approach ? threat : null) :
        (closingIn && !duty ? cover : urgent) || (a.banking ? null : cover || (approach ? threat : null) ||
          (threat || keepOut ? null : search || a.opening || scoutPost || loot || stops[a.patrol]));
      const pathTo=point=>{
        const restrictedSite=keepOut ? bomb : null;
        if (a.path.length && a.routeGoal && distance(point,a.routeGoal)<8 && a.routeSite===restrictedSite &&
            clearPath(a,a.path[0],this.arena) && (!keepOut || keepOut(a,a.path[0]))) return a.path;
        const path=clearPath(a,point,this.arena) && (!keepOut || keepOut(a,point)) ?
          [point] : route(a,point,this.arena,keepOut);
        if (path.length) {a.routeGoal={x:point.x,y:point.y};a.routeSite=restrictedSite;}
        return path;
      };
      a.path=!leaving && destination && distance(a,destination)>8 ? pathTo(destination) : [];
      if (keepOut && !a.path.length && (leaving || (!a.plantDuel && !closingIn && !a.banking))) {
        for (const range of guardRadii) {
          for (let i=0;i<guardPosts;i++) {
            const angle=(a.sitePatrol+i*a.patrolStep)*2*Math.PI/guardPosts;
            const post={x:bomb.x+range*Math.cos(angle),y:bomb.y+range*Math.sin(angle)};
            if (distance(a,post)<24 || !clear(post.x,post.y,radius,this.arena)) continue;
            a.path=pathTo(post);
            if (!a.path.length) continue;
            a.sitePatrol=(a.sitePatrol+i*a.patrolStep+guardPosts)%guardPosts;
            break;
          }
          if (a.path.length) break;
        }
      }
    }

    while (a.path.length && distance(a,a.path[0])<5) a.path.shift();
    let point = a.path[0];
    const enemy=a.enemy?.hp ? a.enemy : null;
    const threat=enemy && visible(a,enemy,this.arena) ? enemy : null;
    const bank=a.banking && enemy && !threat ?
      (enemy===duel ? duelBank : plannedBankShot(a,enemy,this.arena)) : null;
    const inRange=bank!==null || (threat && canReach(a,threat));
    if (!leaving && threat && !a.dashCooldown && this.retreatDash(a,threat,keepOut)) return;
    const look=threat || point;
    const ammo=a.ammo;
    const beamGun=gear[a.item].beam;
    const tracking=beamGun && a.beamSweep>0;
    const desired=bank ?? (look ? Math.atan2(look.y-a.y,look.x-a.x) : a.angle);
    const maxTurn=(tracking ? Math.min(turnRate,1.8) : turnRate)*dt;
    a.angle+=Math.max(-maxTurn,Math.min(maxTurn,angleDelta(a.angle,desired)));
    const linedUp=inRange && a.reaction<=0 && Math.abs(angleDelta(a.angle,desired))<(bank===null ? .32 : .06);
    if (beamGun) {
      if (a.beamRest && a.ammo>=1) a.beamRest=false;
      // Keep the beam live while turning, with a short sweep after losing sight.
      a.beamSweep=inRange && (tracking || linedUp) ? .18 : Math.max(0,a.beamSweep-dt);
      if (!a.beamRest && a.ammo>0 && a.beamSweep>0) this.fireBeam(a,a.angle,dt);
      if (!a.ammo) a.beamRest=true;
    } else if (linedUp) {
      const aim=a.angle+(this.random()*2-1)*spread*(bank===null ? 1 : .25);
      this.fire(a,aim);
    }
    const upgrade=!o.site && this.nearbyWeapon(a,pickupRange,true);
    if (upgrade && this.pickUpWeapon(a,upgrade)) a.plan=0;
    if (a.retreatTime>0 && !leaving) {a.speed=0;return;}
    if (!leaving && !point && threat && inRange && (beamGun || ammo===a.ammo)) {
      a.strafeTime-=dt;
      if (a.strafeTime<=0) {
        a.strafeSide=-a.strafeSide;
        a.strafeTime=.35+this.random()*.3;
      }
      const gap=Math.max(1,distance(a,threat));
      for (const side of [a.strafeSide,-a.strafeSide]) {
        const candidate={x:a.x+(threat.y-a.y)*side*20/gap,y:a.y-(threat.x-a.x)*side*20/gap};
        if (!clear(candidate.x,candidate.y,radius,this.arena) ||
            !visible(candidate,threat,this.arena) || distance(candidate,threat)>=weaponRange(a)) continue;
        point=candidate;
        a.strafeSide=side;
        break;
      }
    }

    const travel=point ? distance(a,point) : 0;
    const dashReach=dashDistance(a);
    if (!leaving && !threat && !a.banking && a.contactTime<=2.5 && !a.travelDashWait &&
        !a.dashCooldown && travel>dashReach+22) {
      const dx=(point.x-a.x)/travel, dy=(point.y-a.y)/travel;
      const end={x:a.x+dx*dashReach,y:a.y+dy*dashReach};
      a.travelDashWait=.4;
      if ((!keepOut || keepOut(a,end)) && clearPath(a,end,this.arena) && this.dash(a,dx,dy)) {
        a.travelDashWait=3.5+a.slot%3*.45;
        return;
      }
    }
    const maxSpeed=boostedSpeed(a);
    a.speed+=((travel ? maxSpeed : 0)-a.speed)*Math.min(1,dt*16);
    if (!travel && !leaving) return;
    const step=leaving ? dt*maxSpeed : Math.min(travel,dt*a.speed);
    const next=travel ? {x:a.x+(point.x-a.x)/travel*step,y:a.y+(point.y-a.y)/travel*step} : a;
    const start={x:a.x,y:a.y};
    if (!keepOut || keepOut(a,next)) move(a,next.x-a.x,next.y-a.y,this.arena);
    if (keepOut && !keepOut(start,a)) Object.assign(a,start);
    if (!leaving || distance(a,bomb)>distance(start,bomb)+1e-6) return;

    // Try outward steps when a wall or a stale waypoint blocks the patrol route.
    const angle=Math.atan2(a.y-bomb.y,a.x-bomb.x);
    for (const offset of [0,Math.PI/4,-Math.PI/4,Math.PI/2,-Math.PI/2,Math.PI]) {
      const candidate={x:a.x+Math.cos(angle+offset)*step,y:a.y+Math.sin(angle+offset)*step};
      if (!clear(candidate.x,candidate.y,radius,this.arena) || !keepOut(a,candidate)) continue;
      if (distance(candidate,bomb)<=distance(a,bomb)) continue;
      move(a,candidate.x-a.x,candidate.y-a.y,this.arena);
      if (!keepOut(start,a)) {Object.assign(a,start);continue;}
      if (distance(a,bomb)>distance(start,bomb)+1e-6) break;
    }
  }

  step(dt, command, extraCommands = new Map()) {
    for (const actor of this.actors) {
      actor.hitFlash=Math.max(0,actor.hitFlash-dt);
      if (actor.practiceDummy) {
        if (!actor.hp && (actor.respawnIn-=dt)<=0) actor.hp=actor.maxHp;
        continue;
      }
      actor.hitSlow=Math.max(0,actor.hitSlow-dt);
    }
    this.announcement.time = Math.max(0,this.announcement.time-dt);
    this.announcement.flash = Math.max(0,this.announcement.flash-dt);
    for (const {feedback} of this.humans) {
      feedback.time=Math.max(0,feedback.time-dt);
      feedback.marker=Math.max(0,feedback.marker-dt);
      feedback.killMarker=Math.max(0,feedback.killMarker-dt);
      feedback.hurtTime=Math.max(0,feedback.hurtTime-dt);
    }
    if (this.phase==='results' || (this.phase==='buy' && !this.readyCountdown)) return;
    this.time = Math.max(0,this.time-dt);
    if (this.phase!=='active') {
      if (!this.time) {
        if (this.phase==='buy') {
          this.phase='active';
          this.time=roundDuration;
          this.onSound?.('bell');
          this.onNetworkSound?.('bell');
        } else { this.round++; this.begin(); }
      }
      return;
    }
    const o = this.objective;
    if (!this.sandbox) {
      this.watchLonePlayers(dt);
      this.updateSightings(dt);
      this.updateSiteGuard();
    }
    o.engaged = false;
    const operator=o.actor;
    if (operator && (!operator.hp || (this.humans.has(operator) &&
        !(operator===this.player ? command : extraCommands.get(operator))?.use))) {
      o.actor=null;
      o.progress=0;
    }
    for (const trace of this.traces) trace.life -= dt;
    this.traces = this.traces.filter(trace=>trace.life>0);
    for (const dash of this.dashes) dash.life-=dt;
    this.dashes=this.dashes.filter(dash=>dash.life>0);
    for (const a of this.actors) {
      if (!a.hp || a.practiceDummy || this.phase!=='active') continue;
      a.cooldown = Math.max(0,a.cooldown-dt);
      if (a.chainFollowup && (a.chainFollowup.time-=dt)<=1e-8) {
        const {angle}=a.chainFollowup;
        a.chainFollowup=null;
        if (o.actor!==a) this.firePulse(a,angle,undefined,true);
        if (!a.ammo) this.reload(a);
      }
      a.dashCooldown=Math.max(0,a.dashCooldown-dt);
      a.reaction -= dt;
      a.beamFired=false;
      if (a.reload) {
        a.reload = Math.max(0,a.reload-dt);
        if (!a.reload) a.ammo = magazineCapacity(a);
      }
      const controls=a===this.player ? command : extraCommands.get(a);
      if (this.humans.has(a)) {
        const inputCommand=controls || {dx:0,dy:0,x:a.x+Math.cos(a.angle),y:a.y+Math.sin(a.angle)};
        if (inputCommand.use && this.canInteract(a)) {
          this.interact(a,dt);
          this.updateBeamCharge(a,dt);
          continue;
        }
        const length = Math.hypot(inputCommand.dx,inputCommand.dy)||1;
        if (inputCommand.dash) this.dash(a,inputCommand.dash.dx,inputCommand.dash.dy);
        a.speed += ((length && (inputCommand.dx||inputCommand.dy) ? movementSpeed(a) : 0)-a.speed)*Math.min(1,dt*16);
        move(a,inputCommand.dx/length*a.speed*dt,inputCommand.dy/length*a.speed*dt,this.arena);
        a.angle = Math.atan2(inputCommand.y-a.y,inputCommand.x-a.x);
        if (inputCommand.reload) this.reload(a);
        if (inputCommand.fire) {
          if (gear[a.item].beam) this.fireBeam(a,a.angle,dt,inputCommand.rewind);
          else this.fire(a,a.angle,inputCommand.rewind);
        }
        if (inputCommand.pickup) this.pickUpWeapon(a);
      } else this.bot(a,dt);
      this.updateBeamCharge(a,dt);
      if (o.dropped && a.team===this.attack && distance(a,o.dropped)<25) {
        o.carrier = a;
        o.dropped = null;
      }
    }
    if (!o.engaged) { o.actor = null; o.progress = 0; }
    if (o.site) {
      o.clock = Math.max(0,o.clock-dt);
      if (!o.clock) {
        if (this.sandbox) {o.site=null;o.carrier=this.player;}
        else this.finish(this.attack,'Relay transmitted');
      }
    } else if (!this.time && !this.sandbox) this.finish(1-this.attack,'Time expired');
    if (!this.sandbox) this.checkElimination();
  }

  checkElimination() {
    const alive = this.alive();
    if (!alive[1-this.attack]) this.finish(this.attack,'Opposing team eliminated');
    if (!alive[this.attack] && !this.objective.site) this.finish(1-this.attack,'Opposing team eliminated');
  }

  alive() {
    return this.actors.reduce((count,a)=>{ if (a.hp) count[a.team]++; return count; },[0,0]);
  }

  winningRoster() {
    if (this.phase!=='results' || this.score[0]===this.score[1]) return [];
    return this.actors.filter(actor=>actor.team===this.winner)
      .sort((a,b)=>b.damage-a.damage || b.kills-a.kills || a.slot-b.slot);
  }

  standings() {
    return [...this.actors].sort((a,b)=>b.kills-a.kills || b.damage-a.damage || a.deaths-b.deaths);
  }
}
