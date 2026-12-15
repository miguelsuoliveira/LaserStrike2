import { randomBytes } from 'node:crypto';

const key=()=>randomBytes(16).toString('hex');
const fail=(message,status)=>{throw Object.assign(new Error(message),{status});};
const hosts=new Map();

export function wifiSignal(action,data) {
  const now=Date.now();
  for (const [id,host] of hosts) {
    if (host.expires<=now) hosts.delete(id);
    else for (const [id,peer] of host.peers) if (peer.expires<=now) host.peers.delete(id);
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
  if (action==='wifi-read') {
    if (!peer) fail('The connection request expired.',404);
    if (!peer.answer) return {};
    host.peers.delete(data.peer);
    return {answer:peer.answer};
  }
  if (host.secret!==data.secret) fail('Invalid host credentials.',403);
  host.expires=now+20000;
  if (action==='wifi-poll') {
    return {offers:[...host.peers].filter(([,peer])=>!peer.answer).map(([id,peer])=>({id,sdp:peer.offer}))};
  }
  if (action==='wifi-answer') {
    if (!peer || typeof data.sdp!=='string' || !data.sdp || data.sdp.length>8192) fail('Invalid connection answer.',400);
    peer.answer=data.sdp;
    return {};
  }
  fail('Unknown browser LAN action.',404);
}
