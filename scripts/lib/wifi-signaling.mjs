import { randomBytes,randomInt } from 'node:crypto';

const key=()=>randomBytes(16).toString('hex');
const fail=(message,status)=>{throw Object.assign(new Error(message),{status});};
const hosts=new Map();

export function wifiHostForCode(code) {
  const now=Date.now();
  for (const [id,host] of hosts) if (host.expires>now && host.code===code) return id;
  return null;
}

export function wifiSignal(action,data,onlineCodeTaken=()=>false) {
  const now=Date.now();
  for (const [id,host] of hosts) {
    if (host.expires<=now) hosts.delete(id);
    else for (const [id,peer] of host.peers) if (peer.expires<=now) host.peers.delete(id);
  }
  if (action==='wifi-list') {
    return [...hosts.entries()].filter(([,host])=>host.listing).map(([wifi,host])=>({...host.listing,wifi}));
  }
  if (action==='wifi-create') {
    if (hosts.size>=80) fail('Browser LAN hosting is full. Try again shortly.',503);
    const id=key(), secret=key();
    hosts.set(id,{secret,expires:now+20000,peers:new Map()});
    return {id,secret};
  }
  const host=hosts.get(data.id);
  if (!host) fail('The browser LAN host is unavailable.',404);
  if (action==='wifi-offer') {
    if (typeof data.sdp!=='string' || !data.sdp || data.sdp.length>8192) fail('Invalid connection offer.',400);
    if (host.peers.size>=24) fail('Too many connection requests. Try again shortly.',429);
    const peer=key();
    host.peers.set(peer,{offer:data.sdp,expires:now+25000});
    return {peer};
  }
  const peer=host.peers.get(data.peer);
  if (action==='wifi-cancel') {
    host.peers.delete(data.peer);
    return {};
  }
  if (action==='wifi-read') {
    if (!peer) fail('The connection request expired.',404);
    if (!peer.answer) return {};
    host.peers.delete(data.peer);
    return {answer:peer.answer};
  }
  if (host.secret!==data.secret) fail('Invalid host credentials.',403);
  host.expires=now+20000;
  if (action==='wifi-code') {
    let code=String(data.code??'').trim();
    const taken=value=>onlineCodeTaken(value) || (wifiHostForCode(value) && wifiHostForCode(value)!==data.id);
    if (code && !/^\d{6}$/.test(code)) fail('Room codes must contain six digits.',400);
    if (code && taken(code)) fail('That room code is already in use.',409);
    if (!code) do {code=String(randomInt(100000,1000000));} while (taken(code));
    host.code=code;
    return {code};
  }
  if (action==='wifi-release') {
    hosts.delete(data.id);
    return {};
  }
  if (action==='wifi-poll') {
    const listing=data.listing;
    host.listing=listing && typeof listing.id==='string' && typeof listing.host==='string' &&
      Number.isInteger(listing.count) && Number.isInteger(listing.capacity) &&
      listing.count>=1 && listing.capacity<=20 && listing.count<=listing.capacity ? {
        id:listing.id.slice(0,32),host:listing.host.slice(0,24),mapId:String(listing.mapId || '').slice(0,32),
        count:listing.count,capacity:listing.capacity,locked:listing.locked===true,
      } : null;
    return {offers:[...host.peers].filter(([,peer])=>!peer.answer).map(([id,peer])=>({id,sdp:peer.offer}))};
  }
  if (action==='wifi-answer') {
    if (!peer || typeof data.sdp!=='string' || !data.sdp || data.sdp.length>8192) fail('Invalid connection answer.',400);
    peer.answer=data.sdp;
    return {};
  }
  fail('Unknown browser LAN action.',404);
}
