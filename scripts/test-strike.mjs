import assert from 'node:assert/strict';
import { Match, gear, boostedSpeed, magazineCapacity, shotInterval, weaponDamage, weaponRange } from '../src/game/match.js';
import { arenas, spawn, sites, clear, move, route, laserPath, runSpeed, visible, width } from '../src/game/arena.js';

const idle={dx:0,dy:0,x:0,y:0};
const make=(size=5,side=0,rounds)=>new Match(size,side,'Standard',()=>.19,[],rounds);
const advance=(m,seconds)=>m.step(seconds,idle);
const active=m=>{
  const chosen=m.player.powerUp;
  if (!chosen) m.setPowerUp(m.player,'damage');
  m.markReady(m.player);
  // Most combat fixtures measure the player's base stats.
  if (!chosen) {m.player.powerUp=null;m.player.hp=m.player.maxHp=100;}
  advance(m,1);
};
const next=m=>advance(m,m.time);

{
  const arena={...arenas[0],walls:[[220,300,30,100,'brick']]};
  const m=new Match(1,0,'Standard',()=>.2,[],undefined,undefined,arena);
  const p=m.player;
  Object.assign(p,{x:100,y:350});
  const dummy={x:50,y:350,team:1,hp:22,maxHp:100,hitFlash:0,practiceDummy:true};
  m.actors.push(dummy);
  m.phase='active';
  m.fire(p,0);
  assert.equal(dummy.hp,0);
  assert.equal(p.feedback.damage,22);
  assert.equal(m.weaponDrops.length,0);
  advance(m,.75);
  assert.equal(dummy.hp,100);
  assert.equal(dummy.x,50);
  assert.equal(m.phase,'active');
}

for (const won of [false,true]) {
  const m=make(1);
  const p=m.player;
  assert.ok(m.setPowerUp(p,'hacker'));
  active(m);
  m.arena={...m.arena,walls:[]};
  Object.assign(p,{x:220,y:360});
  assert.ok(m.dash(p,1,0));
  assert.equal(p.x,330);
  assert.equal(p.dashCooldown,1);
  const balance=p.credits;
  m.finish(won ? p.team : 1-p.team,'Test');
  assert.equal(p.credits-balance,won ? 2250 : 1500);
}

{
  const m=make(1);
  const player=m.player,item=gear[player.item];
  assert.ok(m.setPowerUp(player,'tryhard'));
  assert.equal(player.hp,100);
  assert.equal(boostedSpeed(player),runSpeed);
  assert.equal(weaponDamage(player,item),item.damage);
  assert.equal(weaponRange(player,item),item.range);
  assert.equal(shotInterval(player,item),item.interval);
  assert.equal(magazineCapacity(player,item),item.capacity);
  assert.ok(m.markReady(player));
}

{
  const m=make(2);
  active(m);
  m.arena={...m.arena,walls:[]};
  const [player,reinforcement,listener,distant]=m.actors;
  const site=m.arena.sites[1];
  const sounds=[];
  m.onNetworkSound=(name,actor)=>sounds.push({name,actor});
  Object.assign(player,site);
  Object.assign(listener,{x:site.x-220,y:site.y});
  Object.assign(reinforcement,{x:site.x-260,y:site.y});
  Object.assign(distant,{x:70,y:80});
  m.objective.carrier=player;
  m.interact(player,.2);
  assert.deepEqual(sounds.at(-1),{name:'planting',actor:player});
  assert.equal(listener.heardObjective.site,site);
  assert.equal(distant.heardObjective,null);
  assert.equal(reinforcement.heardObjective,null);
  m.bot(listener,.02);
  const destination=listener.path.at(-1);
  assert.ok(Math.abs(Math.hypot(destination.x-site.x,destination.y-site.y)-110)<1e-8);
  m.interact(player,4.8);
  Object.assign(listener,site);
  m.interact(listener,.2);
  assert.deepEqual(sounds.at(-1),{name:'defusing',actor:listener});
  assert.equal(reinforcement.heardObjective.site,site);
  assert.ok(reinforcement.heardObjective.time>2);
}

for (const rounds of [10,11]) {
  const m=new Match(2,0,'Standard',()=>.2,[2],rounds);
  const [player,guest]=[m.player,m.actors[2]];
  m.round=m.roundsBeforeSwitch;
  m.begin();
  Object.assign(player,{item:2,credits:3000});
  Object.assign(guest,{item:4,credits:2500});
  m.phase='active';
  m.finish(0,'Test');
  const balances=[player.credits,guest.credits];
  next(m);
  assert.equal(m.attack,1);
  assert.deepEqual([player.item,guest.item],[0,0]);
  assert.deepEqual([player.credits,guest.credits],balances);
  assert.equal(player.ammo,magazineCapacity(player));
  assert.equal(m.sell(guest),false);
  assert.ok(m.buy(guest,1));
  assert.equal(guest.credits,balances[1]-gear[1].cost);
}

{
  const m=make(4);
  active(m);
  m.bot=()=>{};
  const player=m.player, [direct,arc,blocked,reflected]=m.actors.slice(4);
  const item=gear.findIndex(weapon=>weapon.name==='Chain');
  Object.assign(player,{x:100,y:350,item,ammo:1});
  Object.assign(direct,{x:180,y:350,hp:150});
  Object.assign(arc,{x:215,y:390,hp:150});
  Object.assign(blocked,{x:290,y:370,hp:150});
  Object.assign(reflected,{x:50,y:350,hp:150});
  m.arena={...m.arena,walls:[[250,300,30,100]]};
  assert.equal(gear[item].cost,5500);
  assert.equal(boostedSpeed(player),runSpeed*.75);
  assert.equal(boostedSpeed({...player,powerUp:'speed'}),runSpeed*1.5*.75);
  assert.equal(weaponRange(player),width);
  assert.equal(weaponRange({...player,powerUp:'health'}),width);
  m.fire(player,0);
  assert.equal(direct.hp,116);
  assert.equal(reflected.hp,116);
  assert.equal(arc.hp,134);
  assert.equal(blocked.hp,150);
  assert.equal(player.feedback.damage,34+34+16);
  assert.equal(player.feedback.killMarker,0);
  assert.equal(weaponDamage({powerUp:'damage'},gear[item]),34);
  assert.deepEqual(m.traces.find(trace=>trace.zapOnly).zaps,[[{x:250,y:350},{x:215,y:390}]]);
  assert.ok(m.traces[0].points.length>2);
  const path=m.traces[0].points;
  const traveled=path.slice(1).reduce((sum,point,index)=>sum+Math.hypot(point.x-path[index].x,point.y-path[index].y),0);
  assert.ok(Math.abs(traveled-width)<1e-5);
  assert.equal(player.reload,0);
  advance(m,.04);
  assert.equal(direct.hp,116);
  advance(m,.04);
  assert.equal(direct.hp,82);
  assert.equal(arc.hp,118);
  assert.equal(blocked.hp,150);
  assert.equal(player.feedback.damage,2*(34+34+16));
  assert.ok(m.traces.some(trace=>trace.burstFollowup));
  assert.ok(player.reload>0);

  m.arena={...m.arena,walls:[]};
  Object.assign(player,{x:50,y:350,ammo:1,reload:0,cooldown:0});
  reflected.y=450;
  Object.assign(direct,{x:1150,y:350,hp:34});
  m.fire(player,0);
  assert.equal(direct.hp,0);
  assert.equal(player.feedback.damage,2*(34+34+16)+34);
  assert.ok(player.feedback.killMarker>0);
  m.finish(player.team,'Opposing team eliminated');
  advance(m,.35);
  assert.equal(player.feedback.killMarker,0);
}

{
  const m=make(1);
  active(m);
  m.bot=()=>{};
  const player=m.player,enemy=m.actors[1];
  Object.assign(player,{x:200,y:200});
  Object.assign(enemy,{x:300,y:200});
  m.hit(enemy,player,10);
  assert.equal(player.feedback.hurtAngle,0);
  m.hit(enemy,player,10,{x:100,y:200});
  assert.equal(player.feedback.hurtAngle,Math.PI);
  assert.equal(player.feedback.hurtTime,1);
  advance(m,.6);
  assert.equal(player.feedback.hurtTime,.4);
  advance(m,.4);
  assert.equal(player.feedback.hurtTime,0);
}

{
  const m=make(1);
  const p=m.player;
  p.credits=3000;
  assert.equal(m.sell(p),false);
  assert.ok(m.buy(p,1));
  assert.equal(p.credits,2000);
  assert.ok(m.sell(p));
  assert.equal(p.credits,3000);
  assert.equal(p.item,0);
  assert.equal(p.ammo,magazineCapacity(p));
  assert.equal(m.sell(p),false);
  assert.ok(m.buy(p,2));
  m.setPowerUp(p,'damage');
  m.markReady(p);
  assert.equal(m.sell(p),false);
  advance(m,0);
  assert.equal(m.sell(p),false);
  m.finish(p.team,'Team eliminated');
  next(m);
  assert.equal(p.item,2);
  assert.equal(m.sell(p),false);
  assert.ok(m.buy(p,1));
  assert.ok(m.sell(p));
  assert.equal(p.item,2);
}

{
  const m=make(1);
  active(m);
  m.arena={...m.arena,walls:[[260,175,20,50]]};
  const player=m.player;
  Object.assign(player,{x:200,y:200});
  m.step(0,{...idle,x:290,y:200,dash:{dx:0,dy:0}});
  assert.equal(player.x,200);
  assert.equal(player.dashCooldown,0);
  const request={...idle,x:150,y:200,dash:{dx:1,dy:0}};
  m.step(0,request);
  assert.ok(player.x>230 && clear(player.x,player.y,undefined,m.arena));
  assert.equal(player.dashCooldown,1.5);
  assert.equal(m.dashes[0].from.x,200);
  const before=player.x;
  m.step(.5,{...request,dash:{dx:-1,dy:0}});
  assert.equal(player.x,before);
  assert.equal(m.dashes.length,0);
  m.step(1,{...request,dash:{dx:-1,dy:0}});
  assert.ok(player.x<before);
  m.objective.actor=player;
  player.dashCooldown=0;
  assert.equal(m.dash(player,-1,0),false);
}

{
  const m=make(1);
  active(m);
  m.arena={...m.arena,walls:[[180,130,40,40]]};
  const bot=m.actors[1];
  Object.assign(m.player,{x:300,y:200});
  Object.assign(bot,{x:100,y:200,enemy:m.player,plan:1,path:[]});
  m.bot(bot,0);
  assert.equal(m.dashes.length,0);
  m.hit(m.player,bot,bot.hp-30);
  m.bot(bot,0);
  assert.equal(m.dashes.length,1);
  assert.equal(bot.y,112);
}

{
  const m=make(1);
  active(m);
  m.arena={...m.arena,walls:[]};
  const bot=m.actors[1];
  Object.assign(m.player,{x:850,y:200});
  Object.assign(bot,{x:300,y:200,path:[{x:100,y:200}],plan:1,travelDashWait:0});
  m.bot(bot,0);
  assert.equal(bot.x,212);
  assert.ok(bot.travelDashWait>3);
  m.bot(bot,0);
  assert.equal(m.dashes.length,1);
  Object.assign(m.player,{x:400,y:200});
  Object.assign(bot,{hp:20,dashCooldown:0,enemy:m.player});
  m.bot(bot,0);
  assert.equal(bot.x,124);
  assert.ok(bot.retreatTime>0);
  assert.equal(m.dashes.length,2);
}

for(let n=1;n<=10;n++) for(const side of [0,1]) {
  const m=make(n,side);
  assert.deepEqual(m.alive(),[n,n]);
  assert.equal(m.player.team,side);
  for (const a of m.actors) {
    assert.ok(clear(a.x,a.y));
    for (const s of sites) assert.ok(route(a,s).length);
  }
}
const wall={x:227,y:142};
move(wall,8,0);
assert.equal(wall.x,227);
assert.ok(!clear(-1,150));
assert.ok(route({x:spawn[0][0],y:360},sites[0]).length);

{
  const m=make(), p=m.player, ally=m.actors[1], rival=m.actors[5];
  assert.equal(m.buy(p,1),false);
  assert.equal(m.buy(p,0),false);
  p.credits=4000;
  assert.ok(m.buy(p,2));
  assert.equal(m.buy(p,1),false);
  assert.equal(p.credits,2000);
  active(m);
  assert.equal(m.time,90);
  assert.equal(m.buy(ally,1),false);
  m.hit(p,ally,40);
  assert.equal(ally.hp,100);
  m.hit(ally,rival,22);
  m.hit(p,rival,120);
  assert.equal(rival.hp,0);
  assert.equal(p.damage,78);
  assert.equal(p.kills,1);
  assert.equal(ally.assists,1);
  assert.equal(rival.deaths,1);
  rival.item=1;
  m.finish(0,'Test');
  assert.equal(p.credits,3500);
  assert.equal(rival.credits,1000);
  assert.equal(rival.item,0);
  next(m);
  assert.equal(p.item,2);
  assert.equal(p.ammo,gear[2].capacity);
  assert.equal(rival.hp,100);
  assert.ok(m.buy(p,3));
}
{
  const m=make(1);
  active(m);
  const o=m.objective;
  Object.assign(m.player,sites[0]);
  assert.equal(m.useLabel(m.player),'Plant');
  const command={...idle,dx:1,fire:true,use:true};
  const ammo=m.player.ammo;
  m.step(1,command);
  assert.equal(o.progress,.2);
  assert.equal(m.player.x,sites[0].x);
  assert.equal(m.player.ammo,ammo);
  assert.equal(m.useLabel(m.player),'Use');
  m.fire(m.player,0);
  assert.equal(m.player.ammo,ammo);
  assert.deepEqual(m.objectiveAction(),{actor:m.player,label:'Planting',remaining:4});
  m.step(.1,idle);
  assert.equal(m.objectiveAction(),null);
  assert.equal(m.useLabel(m.player),'Plant');
  m.interact(m.player,5);
  assert.equal(o.clock,15);
  const defender=m.actors[1];
  Object.assign(defender,sites[0]);
  assert.equal(m.useLabel(defender),'Defuse');
  m.humans.add(defender);
  m.step(1,idle,new Map([[defender,command]]));
  assert.equal(defender.x,sites[0].x);
  const defuse=m.objectiveAction();
  assert.equal(defuse.actor,defender);
  assert.equal(defuse.label,'Defusing');
  assert.ok(Math.abs(defuse.remaining-4)<1e-8);
  const defenderAmmo=defender.ammo;
  m.fire(defender,0);
  assert.equal(defender.ammo,defenderAmmo);
  m.interact(defender,4);
  assert.equal(m.objectiveAction(),null);
  assert.equal(m.winner,1);
  assert.equal(m.reason,'Relay disabled');
}
{
  const m=make(1);
  active(m);
  Object.assign(m.player,sites[1]);
  m.interact(m.player,5);
  advance(m,14);
  assert.equal(m.phase,'active');
  advance(m,1);
  assert.equal(m.reason,'Relay transmitted');
}
{
  const m=make(1);
  active(m);
  advance(m,89);
  assert.equal(m.phase,'active');
  advance(m,1);
  assert.equal(m.reason,'Time expired');
}
for(const draw of [false,true]) {
  const m=make(1,1,draw?10:11), p=m.player;
  p.kills=3;
  for(let i=1;i<=(draw?10:11);i++) {
    active(m);
    m.finish(Number(i%2===0),'Test');
    if(i===5) {
      assert.equal(m.phase,'halftime');
      assert.deepEqual(m.score,[3,2]);
      next(m);
      assert.equal(m.round,6);
      assert.equal(m.attack,1);
      assert.equal(p.team,1);
      assert.equal(p.kills,3);
      assert.deepEqual(m.score,[3,2]);
    } else if(m.phase!=='results') next(m);
  }
  assert.equal(m.phase,'results');
  assert.deepEqual(m.score,draw?[5,5]:[6,5]);
  assert.equal(m.winningRoster().length,draw ? 0 : 1);
}

{
  const m=make(1);
  active(m);
  const p=m.player, bot=m.actors[1];
  Object.assign(p,{x:200,y:350});
  m.arena={...m.arena,walls:[]};
  Object.assign(bot,{x:260,y:350});
  m.fire(p,0);
  assert.equal(m.feedback.damage,22);
  assert.ok(m.feedback.marker>0);
  p.cooldown=0;
  m.fire(p,0);
  assert.equal(m.feedback.damage,44);
  assert.equal(bot.hp,56);
  for (let i=0;i<90;i++) advance(m,1/60);
  assert.equal(m.feedback.marker,0);
  assert.equal(m.feedback.time,0);
}
{
  const m=make(1);
  const bot=m.actors[1];
  const start={x:bot.x,y:bot.y};
  const facing=bot.angle;
  m.bot(bot,1/60);
  assert.ok(Math.abs(bot.angle-facing)<=2.4/60+1e-8);
  const firstStop=bot.patrol;
  for (let i=0;i<300;i++) m.bot(bot,1/60);
  assert.ok(Math.hypot(bot.x-start.x,bot.y-start.y)>40);
  assert.notEqual(bot.patrol,firstStop);
  m.arena={...m.arena,walls:[]};
  Object.assign(bot,{x:200,y:350,angle:0,plan:1,reaction:0,enemy:m.player});
  Object.assign(m.player,{x:325,y:350});
  let angle;
  m.fire=(_actor, shotAngle)=>{angle=shotAngle;};
  m.bot(bot,1/60);
  assert.notEqual(angle,undefined);
  assert.ok(Math.abs(angle)>.1);
}

for (const opponentIsBot of [false,true]) {
  const m=make(2);
  const opponent=m.actors[Number(opponentIsBot)], bot=m.actors[2];
  m.actors[1-Number(opponentIsBot)].hp=0;
  Object.assign(opponent,{x:50,y:50,item:2});
  Object.assign(bot,{x:50,y:400,item:0,ammo:gear[0].capacity});
  const oldY=bot.y;
  for (let i=0;i<24;i++) m.bot(bot,1/60);
  assert.equal(bot.enemy,opponent);
  assert.ok(bot.y<oldY-25);
  assert.equal(bot.ammo,gear[0].capacity);
}

{
  const m=make(6);
  const p=m.player;
  const rivals=m.actors.slice(6);
  m.hit(p,rivals[0],100);
  assert.deepEqual(m.announcement,{label:'FIRST BLOOD',time:1,flash:1});
  m.hit(p,rivals[1],100);
  assert.equal(m.announcement.label,'DOUBLE KILL');
  m.hit(p,rivals[2],100);
  assert.equal(m.announcement.label,'RAMPAGE');
  advance(m,1.4);
  assert.equal(m.announcement.time,0);
  assert.equal(m.announcement.flash,0);
  m.hit(p,rivals[3],100);
  assert.equal(m.announcement.time,0);
  m.hit(p,rivals[4],100);
  assert.equal(m.announcement.label,'ABSOLUTE GODLIKE');
  m.begin();
  m.hit(rivals[0],m.actors[1],100);
  m.hit(p,rivals[0],100);
  assert.equal(m.announcement.time,0);
  m.hit(p,rivals[1],100);
  assert.equal(m.announcement.label,'DOUBLE KILL');
}

{
  const m=make(1);
  const cues=[];
  m.onSound=name=>cues.push(name);
  active(m);
  m.arena={...m.arena,walls:[]};
  Object.assign(m.player,{x:200,y:350});
  Object.assign(m.actors[1],{x:325,y:350});
  m.fire(m.player,0);
  m.reload(m.player);
  m.hit(m.player,m.actors[1],100);
  assert.deepEqual(cues,['bell','shot','hit','reload','eliminate']);
  m.finish(0,'Test');
  next(m);
  assert.equal(cues.filter(cue=>cue==='bell').length,1);
  active(m);
  advance(m,.01);
  assert.equal(cues.filter(cue=>cue==='bell').length,2);
}

for(let n=1;n<=10;n++) {
  const m=make(n);
  assert.deepEqual(m.winningRoster(),[]);
  for (let i=0;i<n;i++) {
    m.actors[n+i].damage=i*50;
    m.actors[i].damage=10000;
  }
  m.score=[3,5];
  active(m);
  m.finish(1,'Test');
  const lineup=m.winningRoster();
  assert.equal(lineup.length,n);
  assert.ok(lineup.every(a=>a.team===1));
  assert.deepEqual(lineup.map(a=>a.damage),Array.from({length:n},(_,i)=>(n-1-i)*50));
}

{
  const m=make(2);
  active(m);
  const p=m.player, ally=m.actors[1], rival=m.actors[2];
  Object.assign(rival,{x:233,y:350,item:2,ammo:3});
  Object.assign(p,{x:200,y:350,ammo:4});
  m.hit(p,rival,100);
  assert.deepEqual(m.weaponDrops,[{x:233,y:350,item:2,ammo:3}]);
  const drop=m.nearbyWeapon(p);
  assert.equal(m.useLabel(p),'Pick up');
  assert.ok(m.pickUpWeapon(p,drop));
  assert.deepEqual(m.weaponDrops,[{x:200,y:350,item:0,ammo:4}]);
  assert.equal(p.item,2);
  assert.equal(p.ammo,3);
  assert.equal(p.credits,0);
  assert.equal(m.pickUpWeapon(p,drop),false);
  Object.assign(ally,{x:205,y:350});
  m.hit(m.actors[3],p,100);
  m.bot(ally,1/60);
  assert.equal(ally.item,2);
  assert.equal(ally.ammo,3);
  assert.equal(m.weaponDrops.length,2);
  m.begin();
  assert.equal(m.weaponDrops.length,0);
}
{
  const m=make(1);
  active(m);
  m.arena={...m.arena,walls:[[181,140,4,20]]};
  Object.assign(m.player,{x:168,y:150});
  m.weaponDrops.push({x:188,y:150,item:4,ammo:9});
  assert.equal(m.nearbyWeapon(m.player),null);
  assert.equal(m.pickUpWeapon(m.player,m.weaponDrops[0]),false);
}

{
  const m=make(4);
  const p=m.player, ally=m.actors[1], rivals=m.actors.slice(4);
  m.arena={...m.arena,walls:[[180,115,180,115]]};
  Object.assign(p,{x:50,y:150,item:4});
  Object.assign(ally,{x:80,y:150});
  Object.assign(rivals[0],{x:100,y:150});
  Object.assign(rivals[1],{x:150,y:150});
  Object.assign(rivals[2],{x:390,y:150});
  m.fire(p,0);
  assert.equal(ally.hp,100);
  assert.deepEqual(rivals.slice(0,3).map(a=>a.hp),[70,70,100]);
  assert.equal(m.feedback.damage,60);
  assert.deepEqual(m.traces[0].points.map(({x})=>Math.round(x)),[50,180,0,95]);

  Object.assign(p,{x:50,y:350,cooldown:0,item:0});
  Object.assign(rivals[0],{x:100,y:350});
  Object.assign(rivals[1],{x:250,y:350});
  Object.assign(rivals[2],{x:380,y:350});
  m.fire(p,0);
  assert.deepEqual(rivals.slice(0,3).map(a=>a.hp),[48,48,100]);
  assert.equal(m.traces[1].points.at(-1).x,365);
}

{
  const m=new Match(2,0,'Standard',()=>.2,[2]);
  const guest=m.actors[2];
  m.setPowerUp(m.player,'damage');
  m.setPowerUp(guest,'damage');
  m.markReady(m.player);
  advance(m,9);
  assert.equal(m.phase,'buy');
  m.markReady(guest);
  advance(m,0);
  assert.equal(m.phase,'active');
  m.hit(guest,m.player,22);
  assert.equal(guest.feedback.damage,22);
  assert.equal(m.player.feedback.damage,0);
}

{
  const m=make(1);
  advance(m,9.9);
  assert.equal(m.phase,'buy');
  advance(m,60);
  assert.equal(m.phase,'buy');
  active(m);
  assert.equal(m.phase,'active');
  const p=m.player, enemy=m.actors[1];
  m.arena={...m.arena,walls:[]};
  Object.assign(p,{x:50,y:350});
  Object.assign(enemy,{x:250,y:390});
  m.fire(p,0,[p,{x:250,y:350}]);
  assert.equal(enemy.hp,100-gear[0].damage);
}

{
  const m=make(3);
  active(m);
  const [planter,guard,patroller,defender]=m.actors;
  const site=sites[0];
  Object.assign(planter,site);
  Object.assign(guard,{x:site.x+36,y:site.y,enemy:defender});
  Object.assign(defender,{x:site.x-30,y:site.y,enemy:guard});
  Object.assign(patroller,{x:site.x,y:site.y+100});
  m.objective.carrier=planter;
  m.interact(planter,5);
  assert.equal(m.objective.site,site);
  m.bot(defender,.1);
  assert.equal(defender.plantDuel,guard);
  assert.equal(m.objective.progress,0);
  m.bot(patroller,.1);
  assert.ok(Math.hypot(patroller.path.at(-1).x-site.x,patroller.path.at(-1).y-site.y)>=239);
  guard.hp=0;
  m.bot(defender,.1);
  assert.equal(defender.plantDuel,null);
  assert.ok(m.objective.progress>0);
}
{
  const m=make(1);
  active(m);
  const p=m.player;
  p.ammo=1;
  m.fire(p,0);
  assert.equal(p.ammo,0);
  assert.ok(p.reload>0);
  advance(m,.5);
  assert.equal(p.ammo,0);
  advance(m,.7);
  assert.equal(p.ammo,gear[p.item].capacity);
  assert.equal(p.reload,0);
}
for (const arena of arenas) {
  for (const [x,y] of arena.spawn) for (const stop of arena.patrol) {
    assert.ok(clear(stop.x,stop.y,undefined,arena));
    assert.ok(route({x,y},stop,arena).length);
  }
  for (const site of arena.sites) {
    assert.ok(clear(site.x,site.y,undefined,arena));
    for (const [x,y] of arena.spawn) assert.ok(route({x,y},site,arena).length);
  }
  for (const wall of arena.walls) {
    const [x,y,w,h]=wall;
    assert.ok(!clear(x+w/2,y+h/2,undefined,{walls:[wall]}));
    const path=laserPath(x-40,y+h/2,0,70,{walls:[wall]});
    assert.equal(path.length,3);
    assert.equal(path[1].x,x);
    assert.ok(Math.abs(path[2].x-(x-30))<1e-5);
  }
  const m=new Match(10,0,'Standard',()=>.2,[],11,arena.id);
  let previous=[];
  for(let round=1;round<=m.roundLimit;round++) {
    m.round=round;
    m.begin();
    const counts=new Map();
    m.actors.forEach((actor,index)=>{
      const {x,y}=actor.opening;
      assert.ok(clear(actor.x,actor.y,undefined,arena),`${arena.name} spawn slot ${actor.slot} is clear`);
      assert.ok(clear(x,y,undefined,arena));
      assert.ok(route(actor,actor.opening,arena).length);
      assert.notDeepEqual(actor.opening,previous[index]);
      if (m.humans.has(actor)) return;
      const key=actor.team+':'+x+':'+y;
      counts.set(key,(counts.get(key)||0)+1);
    });
    assert.ok([...counts.values()].every(count=>count<=2));
    previous=m.actors.map(actor=>actor.opening);
  }
}
{
  const [,contact,end]=laserPath(50,94,0,100,{walls:[[90,90,20,20,'pillar']]});
  assert.equal(contact.x,92);
  assert.ok(Math.abs(end.x-75.76)<1e-5 && Math.abs(end.y-38.32)<1e-5);
}


for (const [weapon,hp,continues] of [['Spark',100,true],['Spark',32,false],['Chain',100,false]]) {
  const m=make(1);
  active(m);
  const [attacker,defuser]=m.actors;
  const site=m.arena.sites[0];
  Object.assign(attacker,{x:site.x-35,y:site.y});
  m.objective.carrier=attacker;
  m.interact(attacker,5);
  Object.assign(defuser,{x:site.x,y:site.y,hp});
  m.interact(defuser,3.8);
  attacker.item=gear.findIndex(item=>item.name===weapon);
  attacker.ammo=magazineCapacity(attacker);
  m.fire(attacker,0);
  assert.equal(m.objective.actor,continues ? defuser : null);
  if (continues) {
    m.interact(defuser,1.21);
    assert.equal(m.reason,'Relay disabled');
  } else assert.equal(defuser.plantDuel,attacker);
}
for (const covered of [false,true]) {
  const m=make(2);
  active(m);
  const [attacker,,defuser,ally]=m.actors;
  const site=sites[0];
  Object.assign(attacker,site);
  m.interact(attacker,5);
  Object.assign(defuser,site);
  Object.assign(attacker,{x:site.x+24,y:site.y});
  Object.assign(ally,covered ? {x:site.x,y:site.y+24} : {x:site.x,y:site.y+120});
  m.interact(defuser,2);
  m.hit(attacker,defuser,10);
  assert.equal(m.objective.actor,covered ? defuser : null);
  assert.equal(m.objective.progress,covered ? .4 : 0);
  if (!covered) {
    m.bot(defuser,.1);
    assert.equal(defuser.enemy,attacker);
    assert.equal(m.objective.progress,0);
    defuser.angle=Math.atan2(attacker.y-defuser.y,attacker.x-defuser.x);
    defuser.reaction=0;
    const ammo=defuser.ammo;
    m.bot(defuser,.1);
    assert.equal(defuser.ammo,ammo-1);
    attacker.hp=0;
    m.bot(defuser,.1);
    assert.equal(m.objective.actor,defuser);
    assert.ok(m.objective.progress>0);
  }
}
{
  const m=make(2);
  const [shooter,,rival,second]=m.actors;
  m.arena={walls:[[150,0,20,400]]};
  Object.assign(shooter,{x:100,y:100});
  Object.assign(rival,{x:100,y:200});
  Object.assign(second,{x:50,y:250});
  m.fire(shooter,Math.PI/4);
  assert.equal(rival.hp,78);
  assert.equal(second.hp,78);
  rival.cooldown=0;
  m.fire(rival,0);
  assert.equal(m.traces.at(-1).shooter,2);
  const points=laserPath(100,100,Math.PI/4,315,m.arena);
  assert.ok(Math.abs(points.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-points[i].x,p.y-points[i].y),0)-315)<1e-5);
}
for (const item of [0,gear.findIndex(weapon=>weapon.beam)]) {
  const m=make(1);
  active(m);
  const [target,bot]=m.actors;
  m.arena={...m.arena,walls:[[170,70,20,80,'glass']]};
  Object.assign(bot,{x:100,y:100,angle:-Math.atan2(200,150),plan:0,item});
  bot.ammo=magazineCapacity(bot);
  Object.assign(target,{x:250,y:100});
  m.random=()=>.5;
  m.bot(bot,.1);
  assert.equal(bot.enemy,target);
  assert.equal(bot.banking,true);
  bot.reaction=0;
  m.bot(bot,.1);
  assert.equal(target.hp,100-weaponDamage(bot,gear[item]));
  assert.equal(m.traces.at(-1).points[1].y,0);
}
{
  const m=make(1);
  active(m);
  const [player,bot]=m.actors;
  m.arena={...m.arena,walls:[[150,130,75,120]]};
  Object.assign(bot,{x:110,y:185,opening:null,enemy:player,plan:0});
  Object.assign(player,{x:125,y:95});
  m.bot(bot,1/60);
  assert.deepEqual(bot.lastContact,{x:125,y:95});
  Object.assign(player,{x:250,y:185,hp:10});
  const lastY=bot.y;
  bot.plan=0;
  m.bot(bot,1/60);
  assert.ok(bot.path.length);
  assert.deepEqual(bot.lastContact,{x:125,y:95});
  assert.ok(bot.y<lastY);
}
{
  const m=make(1);
  active(m);
  const [player,bot]=m.actors;
  m.arena={...m.arena,walls:[[150,130,75,120]]};
  Object.assign(bot,{x:110,y:85,opening:null,plan:0,reload:1,speed:runSpeed});
  Object.assign(player,{x:290,y:95});
  assert.ok(visible(bot,player,m.arena));
  const start={x:bot.x,y:bot.y};
  m.bot(bot,.05);
  assert.ok(!visible(bot.path.at(-1),player,m.arena));
  assert.ok(Math.abs(Math.hypot(bot.x-start.x,bot.y-start.y)-runSpeed*.05)<1e-8);
}
{
  const m=make(2,1);
  active(m);
  const [planter,ally,attacker]=m.actors;
  const site=m.target;
  m.objective.carrier=planter;
  Object.assign(planter,{x:site.x,y:site.y,angle:0});
  Object.assign(ally,{x:site.x,y:site.y+20});
  Object.assign(attacker,{x:site.x+30,y:site.y});
  m.interact(planter,2);
  m.hit(attacker,planter,10);
  assert.equal(m.objective.actor,null);
  assert.equal(m.objective.progress,0);
  assert.equal(m.objective.carrier,planter);
  m.bot(planter,.1);
  assert.equal(planter.enemy,attacker);
  assert.equal(m.objective.actor,null);
  planter.angle=Math.atan2(attacker.y-planter.y,attacker.x-planter.x);
  planter.reaction=0;
  const ammo=planter.ammo;
  m.bot(planter,.1);
  assert.equal(planter.ammo,ammo-1);
  attacker.hp=0;
  m.bot(planter,.1);
  assert.equal(m.objective.actor,planter);
  assert.ok(m.objective.progress>0);
}
{
  const m=make(2);
  active(m);
  const [player,,bot,ally]=m.actors;
  m.arena={...m.arena,walls:[]};
  Object.assign(player,{x:260,y:350});
  Object.assign(bot,{x:100,y:350,opening:null,enemy:player,plan:1,reaction:1,strafeSide:1,strafeTime:.4});
  Object.assign(ally,{x:100,y:350});
  for (let i=0;i<10;i++) {
    m.bot(bot,1/60);
    m.bot(ally,1/60);
  }
  assert.ok(Math.hypot(bot.x-ally.x,bot.y-ally.y)>26);
  Object.assign(ally,{x:1000,y:600});
  const before=bot.y;
  m.bot(bot,1/60);
  assert.ok(bot.y<before);
  bot.strafeTime=0;
  const reversal=bot.y;
  m.bot(bot,1/60);
  assert.ok(bot.y>reversal);
}
{
  const m=make(2);
  active(m);
  const [player,teammate,hunter,other]=m.actors;
  m.arena={...m.arena,walls:[]};
  Object.assign(player,{x:70,y:360});
  Object.assign(hunter,{x:790,y:360,opening:null,plan:0});
  teammate.hp=0;
  m.watchLonePlayers(0);
  m.watchLonePlayers(5);
  m.bot(hunter,.05);
  assert.equal(hunter.path.at(-1),player);
  player.x+=40;
  m.watchLonePlayers(.1);
  assert.equal(m.loneWatch[player.team].age,0);
  m.objective.site={x:890,y:220,name:'A'};
  Object.assign(hunter,{x:885,y:220,plan:0});
  Object.assign(other,{x:905,y:220,plan:0});
  m.bot(other,.05);
  assert.notEqual(other.path.at(-1),m.objective.site);
  assert.ok(Math.abs(Math.hypot(other.path.at(-1).x-890,other.path.at(-1).y-220)-125)<1e-8);
  m.bot(hunter,.05);
  assert.equal(m.objective.actor,hunter);
}
{
  const m=make(4);
  active(m);
  m.arena={...m.arena,walls:[]};
  const site={x:650,y:360,name:'A'};
  const [,guard,replacement,patroller]=m.actors;
  for (const actor of m.actors) Object.assign(actor,{x:100,y:100+actor.slot*25});
  m.updateSiteGuard();
  assert.equal(m.siteGuard.team,1-m.attack);
  Object.assign(guard,{x:640,y:360});
  Object.assign(replacement,{x:420,y:340});
  Object.assign(patroller,{x:240,y:420});
  m.objective.site=site;
  m.objective.carrier=null;
  m.updateSiteGuard();
  assert.equal(m.siteGuard.bot,guard);
  m.bot(guard,.05);
  assert.ok(Math.abs(Math.hypot(guard.path.at(-1).x-site.x,guard.path.at(-1).y-site.y)-105)<1e-8);
  guard.hp=0;
  m.updateSiteGuard();
  assert.equal(m.siteGuard.bot,replacement);
  assert.equal(m.siteGuard.rally,true);
  m.bot(patroller,.05);
  const post=patroller.path.at(-1);
  assert.ok(Math.abs(Math.hypot(post.x-site.x,post.y-site.y)-140)<1e-8);
}
{
  const m=make(2);
  active(m);
  const [guard,,rival]=m.actors;
  m.arena={...m.arena,walls:[]};
  m.objective.site={x:600,y:360,name:'A'};
  m.objective.carrier=null;
  Object.assign(guard,{x:465,y:360,sitePatrol:0,plan:0});
  Object.assign(rival,{x:1100,y:680});
  const start={x:guard.x,y:guard.y};
  m.bot(guard,.05);
  assert.equal(guard.path.at(-1).x,960);
  assert.ok(guard.path.some(point=>Math.abs(point.y-360)>=95));
  let from=start;
  for (const point of guard.path) {
    for (let i=0;i<=10;i++) {
      const x=from.x+(point.x-from.x)*i/10, y=from.y+(point.y-from.y)*i/10;
      assert.ok(Math.hypot(x-600,y-360)>=95-1e-6);
    }
    from=point;
  }
}
for (const planted of [false,true]) {
  const m=make(3);
  active(m);
  m.arena={...m.arena,walls:[]};
  const bomb={x:600,y:360,name:'A'};
  m.objective.site=planted ? bomb : null;
  m.objective.dropped=planted ? null : bomb;
  m.objective.carrier=null;
  const [player,recoverer,otherAttacker,defuser,guard,otherGuard]=m.actors;
  Object.assign(player,{x:80,y:100});
  for (const bot of [recoverer,otherAttacker,defuser,guard,otherGuard]) Object.assign(bot,bomb);
  const handler=planted ? defuser : recoverer;
  for (let i=0;i<55;i++) {
    for (const bot of [recoverer,otherAttacker,defuser,guard,otherGuard]) m.bot(bot,1/60);
  }
  for (const bot of [recoverer,otherAttacker,defuser,guard,otherGuard]) {
    const gap=Math.hypot(bot.x-bomb.x,bot.y-bomb.y);
    assert.ok(bot===handler ? gap<32 : gap>=95, `${planted}: ${bot.name} at ${gap}`);
  }
}
{
  const m=make(2);
  const player=m.player;
  assert.ok(m.actors.filter(actor=>actor!==player).every(actor=>actor.powerUp));
  assert.ok(m.setPowerUp(player,'damage'));
  assert.equal(weaponDamage(player,gear[0]),33);
  assert.ok(m.setPowerUp(player,'speed'));
  assert.equal(boostedSpeed(player),runSpeed*1.5);
  assert.ok(m.setPowerUp(player,'health'));
  assert.equal(player.hp,150);
  advance(m,100);
  assert.equal(m.phase,'buy');
  active(m);
  assert.equal(m.setPowerUp(player,'speed'),false);
  m.finish(player.team,'Test');
  next(m);
  assert.equal(player.hp,150);
  assert.equal(player.powerUp,'health');
  assert.equal(m.setPowerUp(player,'speed'),false);
}
{
  const m=make(2);
  const player=m.player, close=m.actors[2], far=m.actors[3];
  m.arena={...m.arena,walls:[]};
  const item=gear.findIndex(weapon=>weapon.name==='Shotgun');
  assert.equal(gear[item].cost,1500);
  assert.equal(gear[item].range,228);
  assert.ok(gear[item].range<gear[0].range);
  player.credits=1500;
  assert.ok(m.buy(player,item));
  Object.assign(player,{x:100,y:350});
  Object.assign(close,{x:130,y:350});
  Object.assign(far,{x:350,y:350});
  m.fire(player,0);
  assert.equal(player.ammo,gear[item].capacity-1);
  assert.equal(m.traces.length,5);
  assert.ok(m.traces.every(trace=>trace.pellet && !trace.beam));
  assert.equal(new Set(m.traces.map(trace=>trace.points.at(-1).y)).size,5);
  assert.equal(close.hp,20);
  assert.equal(far.hp,100);
}
{
  const m=make(3);
  const player=m.player, target=m.actors[3], blocked=m.actors[4], reflected=m.actors[5];
  m.arena={...m.arena,walls:[[250,300,30,100]]};
  const item=gear.findIndex(weapon=>weapon.name==='Laser');
  assert.equal(gear[item].cost,2500);
  player.credits=2500;
  assert.ok(m.buy(player,item));
  active(m);
  m.bot=()=>{};
  Object.assign(player,{x:100,y:350});
  Object.assign(target,{x:170,y:350,hp:350});
  Object.assign(blocked,{x:330,y:350});
  Object.assign(reflected,{x:50,y:350,hp:350});
  const fire={...idle,x:400,y:350,fire:true};
  m.step(.05,fire);
  assert.equal(target.hp,350);
  m.step(.05,fire);
  assert.equal(target.hp,344);
  assert.equal(reflected.hp,344);
  for (let i=0;i<98;i++) m.step(.05,fire);
  assert.equal(player.ammo,0);
  assert.equal(target.hp,50);
  assert.equal(reflected.hp,50);
  assert.equal(blocked.hp,100);
  const trace=m.traces.find(shot=>shot.beam);
  assert.equal(trace.points[1].x,250);
  assert.ok(trace.points.length>2);
  m.step(.5,fire);
  assert.equal(player.ammo,0);
  for (let i=0;i<20;i++) m.step(.05,idle);
  assert.ok(Math.abs(player.ammo-1)<1e-8);
  m.step(.1,fire);
  assert.equal(target.hp,44);
  for (let i=0;i<100;i++) m.step(.05,idle);
  assert.equal(player.ammo,5);
}
{
  const m=make(3);
  assert.equal(m.markReady(m.player),false);
  assert.equal(m.player.powerUp,null);
  assert.equal(m.player.ready,false);
  m.setPowerUp(m.player,'damage');
  assert.equal(m.markReady(m.player),true);
  assert.ok(m.actors.every(actor=>actor.powerUp));
  for (const team of [0,1]) {
    const scouts=m.actors.filter(actor=>actor.team===team && actor.scoutIndex>=0);
    assert.equal(scouts.length,1);
    assert.ok(!m.humans.has(scouts[0]));
    const otherHalf=m.scoutingRoutes[team][scouts[0].scoutIndex];
    assert.equal(otherHalf.x>width/2,team===0);
  }
  assert.ok(make(2).actors.every(actor=>actor.scoutIndex<0));
}
{
  const m=make(2);
  m.arena={...m.arena,walls:[[170,130,30,120]]};
  const [player,scout,enemy,other]=m.actors;
  Object.assign(player,{x:85,y:180});
  Object.assign(scout,{x:220,y:105});
  Object.assign(enemy,{x:245,y:180});
  other.hp=0;
  assert.equal(visible(player,enemy,m.arena),false);
  m.updateSightings(.25);
  assert.deepEqual(m.teamSightings[0],{x:245,y:180,remaining:3.5});
  scout.hp=0;
  enemy.x=290;
  m.updateSightings(.25);
  assert.equal(m.teamSightings[0].x,245);
  m.updateSightings(3.5);
  assert.equal(m.teamSightings[0],null);
}
{
  const m=make(2);
  active(m);
  const [player,orange,blue,other]=m.actors;
  m.arena={...m.arena,walls:[]};
  m.objective.carrier=player;
  other.hp=0;
  Object.assign(player,{x:40,y:40});
  Object.assign(orange,{x:420,y:360,path:[{x:520,y:360}],enemy:blue,opening:null,plan:4,reaction:4});
  Object.assign(blue,{x:440,y:360,path:[{x:320,y:360}],enemy:orange,opening:null,plan:4,reaction:4});
  let overlapped=false;
  for (let i=0;i<60;i++) {
    m.bot(orange,1/60);
    m.bot(blue,1/60);
    if (Math.hypot(orange.x-blue.x,orange.y-blue.y)<26) overlapped=true;
  }
  assert.ok(overlapped);
  assert.ok(orange.x>blue.x+60);
}
{
  const m=make(1);
  const player=m.player;
  m.setPowerUp(player,'health');
  assert.equal(player.ammo,12);
  assert.equal(magazineCapacity(player,gear.find(item=>item.name==='Shotgun')),7);
  assert.equal(magazineCapacity(player,gear.find(item=>item.name==='Laser')),5);
  active(m);
  player.ammo=1;
  m.reload(player);
  advance(m,1.1);
  assert.equal(player.ammo,12);
}
{
  const m=make(1);
  const player=m.player;
  m.setPowerUp(player,'speed');
  active(m);
  player.ammo=1;
  m.reload(player);
  assert.ok(Math.abs(player.reload-1.1/1.25)<1e-8);
  advance(m,.89);
  assert.equal(player.ammo,9);
  player.item=gear.findIndex(item=>item.name==='Laser');
  player.ammo=1;
  advance(m,1);
  assert.equal(player.ammo,2.25);
}
{
  const m=make(2);
  const player=m.player, target=m.actors[2];
  m.setPowerUp(player,'damage');
  active(m);
  m.arena={...m.arena,walls:[]};
  m.bot=()=>{};
  Object.assign(player,{x:100,y:350});
  Object.assign(target,{x:170,y:350});
  const firing={...idle,x:250,y:350,fire:true};
  m.step(.01,firing);
  assert.equal(target.hp,67);
  assert.equal(player.cooldown,shotInterval(player,gear[0]));
  m.step(.23,firing);
  assert.equal(target.hp,67);
  m.step(.06,firing);
  assert.equal(target.hp,34);
  player.item=gear.findIndex(item=>item.name==='Laser');
  player.ammo=5;
  m.step(.05,firing);
  assert.equal(target.hp,34);
  m.step(.031,firing);
  assert.equal(target.hp,25);
}
{
  const m=make(1);
  m.setPowerUp(m.player,'health');
  active(m);
  m.arena={...m.arena,walls:[]};
  const [player,target]=m.actors;
  Object.assign(player,{x:100,y:350});
  Object.assign(target,{x:475,y:350});
  m.fire(player,0);
  assert.ok(target.hp<100);
  assert.equal(m.traces[0].points.at(-1).x,100+gear[0].range*1.25);
}
{
  const m=make(1);
  const [player,defender]=m.actors;
  m.setPowerUp(player,'speed');
  m.setPowerUp(defender,'speed');
  active(m);
  const site=m.target;
  Object.assign(player,site);
  m.interact(player,3);
  assert.ok(Math.abs(m.objectiveAction().remaining-(5/1.25-3))<1e-8);
  m.interact(player,1);
  assert.equal(m.objective.site,site);
  Object.assign(defender,site);
  m.interact(defender,3);
  assert.equal(m.phase,'active');
  m.interact(defender,1);
  assert.equal(m.reason,'Relay disabled');
}
for (const [powerUp,offset,hit] of [
  ['health',14,false],['damage',14,false],['speed',14,false],
  ['health',12,true],['damage',12,true],['speed',12,true],
]) {
  const m=make(1);
  m.arena={...m.arena,walls:[]};
  const [shooter,target]=m.actors;
  Object.assign(shooter,{x:100,y:300});
  Object.assign(target,{x:170,y:300+offset,powerUp});
  m.fire(shooter,0);
  assert.equal(target.hp<100,hit);
  target.x=25;
  move(target,-12,0,m.arena);
  assert.equal(target.x,13);
}
{
  const m=make(1);
  active(m);
  m.arena={...m.arena,walls:[]};
  const [player,bot]=m.actors;
  const item=gear.findIndex(weapon=>weapon.beam);
  Object.assign(player,{x:420,y:300});
  Object.assign(bot,{x:250,y:300,angle:0,item,ammo:5,enemy:player,plan:4,reaction:0,path:[]});
  const beamAngle=()=>{
    assert.equal(m.traces.filter(trace=>trace.beam).length,1);
    const [from,to]=m.traces.at(-1).points;
    return Math.atan2(to.y-from.y,to.x-from.x);
  };
  m.bot(bot,.05);
  let angle=beamAngle();
  assert.ok(Math.abs(angle)<1e-8);
  player.y=440;
  bot.reaction=1;
  for (let i=0;i<5;i++) {
    const charge=bot.ammo;
    m.bot(bot,.05);
    const next=beamAngle();
    assert.ok(bot.ammo<charge);
    assert.ok(next>angle && next-angle<=.09+1e-8);
    angle=next;
  }
}
{
  const m=make(3);
  const bots=m.actors.filter(actor=>!m.humans.has(actor));
  assert.ok(bots.every(bot=>bot.item===0 && bot.credits===0));
  const shotgun=gear.findIndex(item=>item.name==='Shotgun');
  for (const bot of bots) bot.credits=1499;
  assert.equal(m.buy(bots[0],shotgun),false);
  assert.equal(bots[0].credits,1499);
  for (const bot of bots) {
    bot.credits=1500;
    assert.ok(m.buy(bot,shotgun));
    assert.equal(bot.credits,0);
  }
  for (const bot of bots) Object.assign(bot,{item:0,credits:4000});
  m.begin();
  assert.deepEqual(new Set(bots.map(bot=>gear[bot.item].name)),new Set(['Prism','Ripple','Shotgun','Laser']));
  assert.ok(bots.every(bot=>bot.credits===4000-gear[bot.item].cost));
  for (const bot of bots) Object.assign(bot,{item:0,credits:999});
  m.begin();
  assert.ok(bots.every(bot=>bot.item===0 && bot.credits===999));
}
console.log('Laser Strike 2 rules passed for both teams and all ten match sizes.');
