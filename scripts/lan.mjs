import { randomBytes, randomInt } from 'node:crypto';
import { lanAddress,lanPort } from './lib/lan-network.mjs';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { packActors } from '../src/game/lan-wire.js';
import { serveOnline } from './lib/serve-online.mjs';

const compress=promisify(gzip);
const internetMode=process.argv.includes('--online');
const port=internetMode ? Number(process.env.PORT || 8080) : lanPort;
const tickRate=internetMode ? (process.env.ONLINE_TICK_RATE==='240' ? 240 : 30) : 60;
const publicOrigin=internetMode ? new URL(process.env.ONLINE_ORIGIN || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).origin : null;
import { arenas,width,height } from '../src/game/arena.js';
import { characterLook } from '../src/game/character-look.js';
import { Match,defaultRounds,roundOptions,gear } from '../src/game/match.js';

const rooms = new Map();
const disconnectAfter=12000, closedRoomLifetime=30000;
const levels = ['Relaxed','Standard','Expert'];
const fail = (message,status=400) => { throw Object.assign(new Error(message),{status}); };
const code = () => String(randomInt(100000,1000000));
function availableCode(value,current) {
  const requested=String(value??'').trim();
  if (!/^\d{6}$/.test(requested)) fail('Room codes must contain six digits.');
  if (requested!==current && rooms.has(requested)) fail('That room code is already in use.',409);
  return requested;
}
const inLan = ip => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.)/.test(ip.replace(/^::ffff:/,'')) || ip==='::1';
const safeNumber = (value,min,max) => Number.isFinite(value) ? Math.min(max,Math.max(min,value)) : 0;
const actionFields = ['fire','reload','use','pickup'];
function command(raw) {
  return {
    dx:safeNumber(raw?.dx,-1,1),dy:safeNumber(raw?.dy,-1,1),
    x:safeNumber(raw?.x,-width,width*2),y:safeNumber(raw?.y,-height,height*2),
    dash:raw?.dash ? {dx:safeNumber(raw.dash.dx,-1,1),dy:safeNumber(raw.dash.dy,-1,1)} : null,
    ...Object.fromEntries(actionFields.map(key=>[key,raw?.[key]===true])),
  };
}

const cleanName=name=>typeof name==='string' ? name.trim().replace(/[\u0000-\u001f\u007f]/g,'').slice(0,24) : '';

function join(room, name, look) {
  const displayName=cleanName(name);
  const seats=[...room.clients.values()].flatMap(peer=>peer.seats);
  const shortTeam=Number(seats.filter(seat=>seat.team===1).length<seats.filter(seat=>seat.team===0).length);
  const token=randomBytes(24).toString('hex');
  const playerName=displayName || 'Player '+room.nextName;
  room.nextName++;
  const client={token,epoch:0,seen:Date.now(),commands:[],seats:[{name:playerName,team:shortTeam,look:characterLook(look)}]};
  client.rosterId=randomBytes(8).toString('hex');
  room.clients.set(token,client);
  return client;
}

function removeClient(room, client, now=Date.now(), accidental=false) {
  const wasHost=room.hostToken===client.token;
  const replace=internetMode && accidental && room.match && room.match.phase!=='results';
  if (replace) {
    const actor=room.match.actors[client.seats[0].slot];
    const {kills,deaths,assists,damage}=actor;
    room.detached.set(client.token,{client,until:now+90000,stats:{kills,deaths,assists,damage}});
  }
  clearShots(client);
  room.clients.delete(client.token);
  if (!room.clients.size && !replace) {
    room.endedAt=now;
    return;
  }
  const {name,slot}=client.seats[0];
  room.notices.push({id:++room.noticeId,message:name+' has left the game'});
  if (room.pausedBy===name) {
    room.pausedBy=null;
    room.clock=performance.now();
  }
  if (wasHost && room.clients.size) {
    const successor=room.clients.values().next().value;
    room.hostToken=successor.token;
    room.notices.push({id:++room.noticeId,message:successor.seats[0].name+' is now the host'});
  }
  if (room.notices.length>20) room.notices.shift();
  if (room.match) {
    const actor=room.match.actors[slot];
    room.match.humans.delete(actor);
    room.match.checkReady();
    actor.name='Bot '+(actor.slot+1);
  }
  if (room.rematch && [...room.clients.values()].every(peer=>peer.replayReady)) start(room);
}

function start(room) {
  room.rematch=false;
  room.matchId=randomBytes(8).toString('hex');
  room.pausedBy=null;
  room.detached.clear();
  room.history=[];
  const seats=[...room.clients.values()].flatMap(client=>client.seats);
  const counts=[0,0];
  for (const seat of seats) seat.slot=seat.team*room.size+counts[seat.team]++;
  room.match=new Match(room.size,seats[0].team,room.level,Math.random,seats.map(seat=>seat.slot),room.rounds,room.mapId);
  for (const seat of seats) Object.assign(room.match.actors[seat.slot],{name:seat.name,look:seat.look});
  room.sounds=[];
  for (const client of room.clients.values()) {
    clearShots(client);
    client.shotRound=0;
    client.replayReady=false;
  }
  room.match.onNetworkSound=(name,actor,source)=>{
    room.sounds.push({id:++room.soundId,name,actor:actor ? room.match.actors.indexOf(actor) : -1,x:actor?.x,y:actor?.y,weapon:actor?.item,source:source ? room.match.actors.indexOf(source) : undefined,at:Date.now()});
    if (room.sounds.length>48) room.sounds.shift();
  };
  room.clock=performance.now();
}

function snapshot(room, client, compact=false, soundAfter=0) {
  const clients=[...room.clients.values()];
  const base={code:room.code,roomId:room.publicId,serial:++room.serial,epoch:client.epoch,host:room.hostToken===client.token,size:room.size,rounds:room.rounds,level:room.level,mapId:room.mapId,
    requests:room.hostToken===client.token ? [...room.requests.values()].filter(request=>!request.outcome && !request.client).map(({id,name})=>({id,name})) : [],
    team:client.seats[0].team,look:client.seats[0].look,pausedBy:room.pausedBy,notices:room.notices,
    publicRoom:room.publicRoom,requiresCode:room.requiresCode,rematch:room.rematch,replayReady:Boolean(client.replayReady),
    players:clients.flatMap(peer=>peer.seats.map(seat=>({id:peer.rosterId,isHost:peer.token===room.hostToken,name:seat.name,team:seat.team,look:seat.look,replayReady:Boolean(peer.replayReady)}))),
    seats:client.seats.map(seat=>seat.slot),match:null};
  const m=room.match;
  if (!m) return base;
  const actorIndex = actor => actor ? m.actors.indexOf(actor) : -1;
  const o=m.objective;
  const slot=client.seats[0].slot;
  const feedback=m.actors[slot].feedback;
  const resultAge=m.phase==='results' ? Math.max(0,performance.now()-room.clock)/1000 : 0;
  const personalFeedback={...feedback,killMarker:Math.max(0,feedback.killMarker-resultAge),hurtTime:Math.max(0,feedback.hurtTime-resultAge)};
  const oldestSound=Date.now()-650;
  const acknowledgedSound=Number.isSafeInteger(soundAfter) ? soundAfter : 0;
  base.sounds=room.sounds.filter(sound=>sound.id>acknowledgedSound && sound.at>oldestSound && (['shot','burst-shot','beam','reload','hit','eliminate','dash','planting','defusing'].includes(sound.name) || sound.actor<0 || sound.actor===slot));
  base.ready=[...m.humans].filter(actor=>actor.ready).length;
  base.isReady=m.actors[slot].ready;
  base.shotAck=client.shotAck || 0;
  base.match={id:room.matchId,serverTime:performance.now(),worldTime:room.clock,phase:m.phase,time:m.time,round:m.round,roundLimit:m.roundLimit,readyCountdown:m.readyCountdown,feedback:personalFeedback,score:m.score,attack:m.attack,winner:m.winner,reason:m.reason,
    actors:m.actors.map(({x,y,hp,maxHp,powerUp,angle,name,team,slot,ammo,item,credits,reload,hitFlash,bought,previousItem,kills,deaths,assists,damage,look,beamFired,hitSlow,dashCooldown},index)=>
      ({x:internetMode?Math.round(x*4)/4:x,y:internetMode?Math.round(y*4)/4:y,hp,maxHp,powerUp,
        angle:internetMode?Math.round(angle*1000)/1000:angle,name,team,slot,ammo,item,credits,reload,hitFlash,bought,previousItem,kills,deaths,assists,damage,look,beamFired,hitSlow,
        dashCooldown:index===client.seats[0].slot ? Math.ceil(dashCooldown*10)/10 : undefined})),
    traces:m.traces, dashes:m.dashes, weaponDrops:m.weaponDrops,
    objective:{site:o.site,carrier:actorIndex(o.carrier),actor:actorIndex(o.actor),dropped:o.dropped,progress:o.progress,clock:o.clock}};
  base.match.killFeed=m.killFeed.filter(entry=>entry.expiresAt>base.match.serverTime);
  if (compact && m.phase==='active') {
    base.match.actorRows=packActors(base.match.actors);
    delete base.match.actors;
  }
  return base;
}

function api(path, data) {
  if (path==='info') {
    const address=internetMode ? null : lanAddress();
    return {available:true,internetMode,inviteBase:internetMode ? publicOrigin+'/online' : address ? `http://${address}:${lanPort}/lan.html` : null};
  }
  if (path==='rooms') return {rooms:[...rooms.values()].filter(room=>room.publicRoom && !room.endedAt && !room.match).map(room=>({
    id:room.publicId,host:room.clients.get(room.hostToken)?.seats[0].name || 'Host',mapId:room.mapId,
    count:room.clients.size,capacity:room.size*2,locked:room.requiresCode,
  }))};
  if (path==='create') {
    if (rooms.size>=40) fail('The LAN server is full. Try again in a moment.',503);
    let id;
    if (String(data.customCode??'').trim()) id=availableCode(data.customCode);
    else {
      do {id=code();} while (rooms.has(id));
    }
    const saved=data.settings || {};
    const size=Number.isInteger(saved.size) && saved.size>=1 && saved.size<=10 ? saved.size : 5;
    const mapId=arenas.some(arena=>arena.id===saved.mapId) ? saved.mapId : 'harbor';
    const rounds=roundOptions.includes(saved.rounds) ? saved.rounds : defaultRounds;
    const level=levels.includes(saved.level) ? saved.level : 'Standard';
    const room={code:id,size,mapId,rounds,level,nextName:1,clients:new Map(),requests:new Map(),detached:new Map(),kicked:new Map(),notices:[],noticeId:0,soundId:0,serial:0,pausedBy:null,endedAt:null};
    room.publicId=randomBytes(12).toString('hex');
    room.publicRoom=saved.publicRoom===true;
    room.requiresCode=!room.publicRoom || saved.requiresCode!==false;
    const client=join(room,data.name,data.look);
    room.hostToken=client.token;
    rooms.set(id,room);
    return {token:client.token,...snapshot(room,client)};
  }
  const listed=path==='join' && data.publicId ? [...rooms.values()].find(room=>room.publicRoom && room.publicId===data.publicId) : null;
  const enteredCode=String(data.code??'').trim();
  let room=path==='join' && data.publicId ? listed : rooms.get(enteredCode);
  // Invite codes can change while a player is connected or a join request is pending.
  if (path!=='join' && typeof data.token==='string' && !room?.clients.has(data.token) && !room?.detached.has(data.token)) {
    room=[...rooms.values()].find(candidate=>candidate.clients.has(data.token) || candidate.detached.has(data.token)) || room;
  }
  if ((path==='join-status' || path==='join-cancel') && typeof data.secret==='string' && room?.requests.get(data.id)?.secret!==data.secret) {
    room=[...rooms.values()].find(candidate=>candidate.requests.get(data.id)?.secret===data.secret) || room;
  }
  if (!room) fail('Room not found. Check the code.',404);
  if (path==='join') {
    if (listed?.requiresCode && listed.code!==enteredCode) fail('Enter the correct room code.',403);
    if (room.endedAt) fail('The host has left the match.',410);
    if (room.clients.size>=room.size*2) fail('This room is full.',409);
    if (room.match) fail('This room is already playing.',409);
    if (room.requests.size>=24) fail('Too many pending requests. Try again shortly.',429);
    const id=randomBytes(8).toString('hex');
    const secret=randomBytes(24).toString('hex');
    room.requests.set(id,{id,secret,name:cleanName(data.name) || 'Unnamed player',look:characterLook(data.look),until:Date.now()+45000});
    return {pending:true,id,secret,code:room.code};
  }
  if (path==='join-status' || path==='join-cancel') {
    const request=room.requests.get(data.id);
    if (!request || request.secret!==data.secret || request.until<Date.now()) fail('Your join request expired.',404);
    if (path==='join-cancel') {
      if (request.client && room.clients.has(request.client.token)) removeClient(room,request.client);
      room.requests.delete(request.id);
      return {};
    }
    if (request.outcome) fail(request.outcome,409);
    if (room.endedAt) fail('The host has left the match.',410);
    if (request.client && room.clients.has(request.client.token)) {
      request.client.seen=Date.now();
      return {token:request.client.token,...snapshot(room,request.client)};
    }
    if (room.match) fail('The match has already started.',409);
    return {pending:true,code:room.code};
  }
  if ((path==='rejoin-info' || path==='rejoin') && internetMode) {
    const saved=room.detached.get(data.token);
    const client=room.clients.get(data.token) || saved?.client;
    if (!client || room.endedAt || !room.match || room.match.phase==='results' || (saved && saved.until<Date.now())) fail('That match is no longer available.',404);
    if (path==='rejoin-info') return {code:room.code,name:client.seats[0].name};
    if (saved) {
      const seat=client.seats[0], actor=room.match.actors[seat.slot];
      Object.assign(actor,saved.stats,{name:seat.name,look:seat.look});
      room.match.humans.add(actor);
      room.detached.delete(client.token);
      room.clients.set(client.token,client);
    }
    if (!room.clients.has(room.hostToken)) room.hostToken=client.token;
    client.epoch++;
    client.seen=Date.now();
    client.commands=[];
    clearShots(client);
    if (saved) {
      client.shotRound=room.match.round;
      client.nextShotAt=performance.now()+room.match.actors[client.seats[0].slot].cooldown*1000;
    }
    return {token:client.token,...snapshot(room,client)};
  }
  const client=room.clients.get(data.token);
  if (room.kicked.has(data.token)) fail('The host removed you from the room.',403);
  if (!client) fail('Your connection expired. Join again.',403);
  if (room.endedAt) return {ended:true};
  client.seen=Date.now();
  const host=room.hostToken===client.token;
  if (path==='leave' || path==='disconnect') {
    if (path==='disconnect' && data.epoch!==client.epoch) return {};
    removeClient(room,client,Date.now(),path==='disconnect');
    return {};
  }
  if (path==='kick') {
    if (!host || room.match) fail('Only the host can remove guests from the lobby.',403);
    const guest=[...room.clients.values()].find(peer=>peer.rosterId===data.playerId);
    if (!guest || guest===client) fail('Choose a guest in this room.',400);
    room.kicked.set(guest.token,Date.now()+30000);
    for (const request of room.requests.values()) {
      if (request.client===guest) request.outcome='The host removed you from the room.';
    }
    removeClient(room,guest);
  } else if (path==='join-decision') {
    if (!host) fail('Only the host can decide join requests.',403);
    const request=room.requests.get(data.id);
    if (!request || request.outcome || request.client || request.until<Date.now()) fail('This request is no longer pending.',409);
    if (data.accept!==true) request.outcome='The host declined your join request.';
    else if (room.match) request.outcome='The match has already started.';
    else if (room.clients.size>=room.size*2) request.outcome='This room is full.';
    else {
      request.client=join(room,request.name,request.look);
      request.outcome=null;
    }
  } else if (path==='pause') {
    if (!room.match || room.match.phase==='results') fail('There is no active match to pause.',409);
    if (data.paused===true && room.pausedBy) return snapshot(room,client);
    room.pausedBy=room.pausedBy ? null : client.seats[0].name;
    room.clock=performance.now();
    for (const peer of room.clients.values()) {peer.commands=[];clearShots(peer);}
  } else if (path==='look') {
    if (room.match && room.match.phase!=='results') fail('Customize before the match starts.',409);
    client.seats[0].look=characterLook(data.look);
  } else if (path==='team') {
    if (room.match) fail('Teams are locked once the match starts.',409);
    if (data.team!==0 && data.team!==1) fail('Choose a valid team.');
    const seat=client.seats[0];
    const occupied=[...room.clients.values()].flatMap(peer=>peer.seats)
      .filter(other=>other!==seat && other.team===data.team).length;
    if (occupied>=room.size) fail('That team is full.',409);
    seat.team=data.team;
  } else if (path==='change-code') {
    if (!host) fail('Only the host can change the room code.',403);
    const nextCode=availableCode(data.newCode,room.code);
    if (nextCode!==room.code) {
      rooms.delete(room.code);
      room.code=nextCode;
      rooms.set(nextCode,room);
    }
  } else if (path==='visibility') {
    if (!host || room.match) fail('Only the host can change room access in the lobby.',403);
    room.publicRoom=data.publicRoom===true;
    room.requiresCode=!room.publicRoom || data.requiresCode!==false;
  } else if (path==='room-lobby' || path==='replay' || path==='force-replay') {
    if (room.match?.phase!=='results') fail('Wait until the match ends.',409);
    if (path!=='replay' && !host) fail('Only the host can make that choice.',403);
    if (path==='room-lobby') {
      room.match=null;
      room.rematch=false;
      for (const peer of room.clients.values()) peer.replayReady=false;
    } else {
      if (!room.rematch && !host) fail('Wait for the host to choose Play again.',409);
      if (!room.rematch) {
        for (const peer of room.clients.values()) peer.replayReady=false;
        room.rematch=true;
      }
      client.replayReady=true;
      if (path==='force-replay') {
        for (const peer of room.clients.values()) if (!peer.replayReady) removeClient(room,peer);
      }
      if (room.rematch && [...room.clients.values()].every(peer=>peer.replayReady)) start(room);
    }
  } else if (path==='settings' || path==='start') {
    if (!host || room.match) fail('Only the host can change the lobby.',403);
    if (path==='start') start(room);
    else {
      if (!Number.isInteger(data.size) || data.size<1 || data.size>10 || !levels.includes(data.level)) fail('Invalid settings.');
      const players=[...room.clients.values()].flatMap(peer=>peer.seats);
      if ([0,1].some(team=>players.filter(seat=>seat.team===team).length>data.size)) fail('The match size is too small for this room.');
      const rounds=data.rounds ?? room.rounds;
      if (!roundOptions.includes(rounds)) fail('Invalid round count.');
      const mapId=data.mapId ?? room.mapId;
      if (!arenas.some(arena=>arena.id===mapId)) fail('Invalid map.');
      room.mapId=mapId;
      room.rounds=rounds;
      room.size=data.size;
      room.level=data.level;
      room.match=null;
    }
  } else if (path==='fire') {
    const {sequence,round,x,y,seenTime}=data;
    if (!Number.isSafeInteger(sequence) || sequence<=0 || !Number.isFinite(x) || !Number.isFinite(y)) fail('Invalid shot.');
    if (data.epoch!==client.epoch || room.pausedBy || room.match?.phase!=='active' || round!==room.match.round) fail('The round is closed.',409);
    if (sequence>(client.shotAck || 0) && !client.shots.some(shot=>shot.sequence===sequence)) {
      if (client.shots.length>=8) fail('Too many pending shots.',429);
      const now=performance.now();
      client.shots.push({sequence,round,x:safeNumber(x,-width,width*2),y:safeNumber(y,-height,height*2),
        seenTime:Number.isFinite(seenTime) ? Math.max(now-300,Math.min(now,seenTime)) : null,at:now});
      client.shots.sort((a,b)=>a.sequence-b.sequence);
    }
    processShots(room,client);
    return sequence<=client.shotAck ? snapshot(room,client,data.compact===true,data.soundAfter) : {};
  } else if (path==='sync') {
    client.commands=client.seats.map((_,i)=>{
      const next=command(data.commands?.[i]);
      if (internetMode) next.seenTime=data.commands?.[i]?.seenTime;
      next.pickup ||= Boolean(client.commands[i]?.pickup);
      if (!room.pausedBy && room.match?.phase==='active') next.dash ||= client.commands[i]?.dash;
      else next.dash=null;
      return next;
    });
  } else if (path==='power-up') {
    const actor=room.match?.actors[client.seats[0].slot];
    if (room.pausedBy || !actor || !room.match.setPowerUp(actor,data.powerUp)) fail('Power-ups are chosen before the first round starts.');
  } else if (path==='ready') {
    if (room.pausedBy || room.match?.phase!=='buy') fail('The buy phase is closed.',409);
    if (!room.match.markReady(room.match.actors[client.seats[0].slot])) fail('Choose a power-up.');
  } else if (path==='buy' || path==='sell') {
    const seat=Number.isInteger(data.seat) && client.seats[data.seat];
    if (room.pausedBy || !room.match || !seat) fail('Equipment is unavailable.');
    const actor=room.match.actors[seat.slot];
    if (path==='sell') {
      if (!room.match.sell(actor)) fail('Only a weapon bought in this buy phase can be sold.',409);
    } else {
      if (!Number.isInteger(data.item)) fail('Invalid purchase.');
      room.match.buy(actor,data.item);
    }
  } else fail('Unknown room action.',404);
  return snapshot(room,client,path==='sync' && data.compact===true,path==='sync' ? data.soundAfter : 0);
}

async function roomRequest(req,res) {
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  try {
    if (!internetMode && (!inLan(req.socket.remoteAddress || '') || req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'])) fail('Use the LAN address on the same network.',403);
    if (req.method!=='POST' || req.headers.origin!==(publicOrigin || `http://${req.headers.host}`) ||
        !req.headers['content-type']?.startsWith('application/json')) fail('Invalid room request.',400);
    let body='';
    for await (const piece of req) {
      body+=piece;
      if (body.length>4096) fail('Request too large.',413);
    }
    let data;
    try { data=JSON.parse(body); } catch { fail('Invalid room request.'); }
    if (!data || typeof data!=='object') fail('Invalid room request.');
    const result=api(req.url.slice(1),data);
    const json=JSON.stringify(result);
    if (internetMode && json.length>=1024 && /(?:^|,)\s*gzip\s*(?:,|$)/i.test(req.headers['accept-encoding'] || '')) {
      const compressed=await compress(json,{level:1});
      res.setHeader('Content-Encoding','gzip');
      res.setHeader('Vary','Accept-Encoding');
      res.end(compressed);
    } else res.end(json);
  } catch(error) {
    res.statusCode=error.status || 500;
    res.end(JSON.stringify({error:error.status ? error.message : 'The game server could not complete that request.'}));
  }
}

function rewindTargets(room, stamp, now) {
  if (!Number.isFinite(stamp)) return undefined;
  const samples=room.history.filter(sample=>sample.round===room.match.round && sample.time>=now-340);
  if (!samples.length) return undefined;
  const time=Math.max(now-300,stamp);
  const index=samples.findIndex(sample=>sample.time>=time);
  if (index<0) return samples.at(-1).actors;
  const next=samples[index], prev=samples[Math.max(0,index-1)];
  const fraction=next===prev ? 0 : (time-prev.time)/(next.time-prev.time);
  return prev.actors.map((a,i)=>({x:a.x+(next.actors[i].x-a.x)*fraction,y:a.y+(next.actors[i].y-a.y)*fraction}));
}

function clearShots(client) {
  clearTimeout(client.shotTimer);
  client.shotTimer=null;
  client.shots=[];
}

function processShots(room, client) {
  clearTimeout(client.shotTimer);
  client.shotTimer=null;
  const match=room.match;
  if (room.endedAt || room.pausedBy || match?.phase!=='active') {
    clearShots(client);
    return;
  }
  const actor=match.actors[client.seats[0].slot];
  if (client.shotRound!==match.round) {
    client.shotRound=match.round;
    client.nextShotAt=0;
  }
  while (client.shots.length && match.phase==='active') {
    const shot=client.shots[0];
    const now=performance.now();
    const usingRelay=match.objective.actor===actor || (client.commands[0]?.use && match.canInteract(actor));
    const valid=shot.round===match.round && now-shot.at<=400 && actor.hp && !actor.reload && !usingRelay;
    const wait=client.nextShotAt-now;
    if (valid && wait>0) {
      client.shotTimer=setTimeout(()=>processShots(room,client),Math.ceil(wait));
      return;
    }
    client.shots.shift();
    client.shotAck=shot.sequence;
    if (!valid) continue;
    // Human shots use a wall-clock cooldown so they need no world tick.
    actor.cooldown=0;
    actor.angle=Math.atan2(shot.y-actor.y,shot.x-actor.x);
    match.fire(actor,actor.angle,internetMode ? rewindTargets(room,shot.seenTime,now) : undefined);
    client.nextShotAt=now+actor.cooldown*1000;
    match.checkElimination();
  }
}

const tick=setInterval(()=>{
  const now=Date.now(), time=performance.now();
  for (const [id,room] of rooms) {
    for (const [key,request] of room.requests) if (request.until<=now) room.requests.delete(key);
    for (const [token,until] of room.kicked) if (until<=now) room.kicked.delete(token);
    if (room.endedAt) {
      if (now-room.endedAt>closedRoomLifetime || !room.clients.size) rooms.delete(id);
      continue;
    }
    for (const [token,saved] of room.detached) {
      if (saved.until>now) continue;
      room.detached.delete(token);
      if (token===room.hostToken) room.endedAt=now;
    }
    for (const client of room.clients.values()) {
      if (now-client.seen<=disconnectAfter) continue;
      removeClient(room,client,now,true);
      if (room.endedAt) break;
    }
    if (room.endedAt || room.pausedBy || !room.match || room.match.phase==='results') continue;
    const m=room.match;
    const dt=Math.min(.05,(time-room.clock)/1000);
    const commands=new Map();
    for (const client of room.clients.values()) {
      client.seats.forEach((seat,i)=>{
        const actor=m.actors[seat.slot];
        const input=now-client.seen<450 ? client.commands[i] : undefined;
        if (input) {
          const next={...input};
          if (internetMode) {
            next.fire=next.fire && gear[actor.item].beam;
            if (next.fire) next.rewind=rewindTargets(room,next.seenTime,time);
          }
          commands.set(actor,next);
          input.pickup=false;
          input.dash=null;
        }
      });
    }
    m.step(dt,commands.get(m.player),commands);
    room.clock=time;
    if (internetMode && m.phase==='active' && time-(room.history.at(-1)?.time ?? -Infinity)>=32) {
      room.history.push({time,round:m.round,actors:m.actors.map(({x,y})=>({x,y}))});
      if (room.history.length>14) room.history.shift();
    }
  }
},1000/tickRate);
tick.unref();

if (internetMode) {
  await serveOnline(port,roomRequest);
} else {
  const {createServer}=await import('vite');
  const plugin={name:'laser-strike-lan',configureServer(server){server.middlewares.use('/lan-api',roomRequest);}};
  const open=process.argv.includes('--open') ? '/lan.html' : false;
  const server=await createServer({configFile:false,plugins:[plugin],server:{host:'0.0.0.0',port,strictPort:true,open}});
  await server.listen();
  const address=lanAddress();
  if (address) console.log(`LAN: http://${address}:${port}/lan.html`);
  console.log(`This computer: http://localhost:${port}/lan.html`);
}
