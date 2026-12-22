import { createRoomService } from './room-service.js';

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const failure=message=>new Error(message);
const deadline=15000;

async function signal(action,data={},abort) {
  const timeout=AbortSignal.timeout(4000);
  const response=await fetch('/lan-api/wifi-'+action,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(data),
    signal:abort ? AbortSignal.any([abort,timeout]) : timeout,keepalive:action==='cancel'});
  const result=await response.json();
  if (!response.ok) throw Object.assign(failure(result.error),{status:response.status});
  return result;
}

function gather(connection,timeout=5000) {
  if (connection.iceGatheringState==='complete') return Promise.resolve();
  return new Promise(resolve=>{
    const finish=()=>{
      clearTimeout(timer);
      connection.removeEventListener('icegatheringstatechange',changed);
      resolve();
    };
    const changed=()=>{if (connection.iceGatheringState==='complete') finish();};
    const timer=setTimeout(finish,timeout);
    connection.addEventListener('icegatheringstatechange',changed);
  });
}

function peerConnection() {
  // Host candidates only. Gameplay never uses a relay or a public ICE server.
  return new RTCPeerConnection({iceServers:[]});
}

function localSdp(sdp) {
  const localAddress=/^(?:[\w-]+\.local\.?$|(?:10|127)\.|192\.168\.|169\.254\.|172\.(?:1[6-9]|2\d|3[01])\.|::1$|(?:fe[89ab][0-9a-f]|f[cd][0-9a-f]{2}):)/i;
  return sdp.split(/\r?\n/).filter(line=>{
    if (!line.startsWith('a=candidate:')) return true;
    const fields=line.split(/\s+/);
    return fields[7]==='host' && localAddress.test(fields[4] || '');
  }).join('\r\n');
}

export async function hostBrowserLan() {
  const {id,secret}=await signal('create');
  const invite=new URL('/online',location.origin);
  invite.searchParams.set('wifi',id);
  const api=createRoomService({singleRoom:true,inviteBase:()=>invite.href});
  const peers=new Map(), handled=new Map();
  let closed=false,retired=false,changingCode=false;
  function close() {
    if (closed) return;
    closed=true;
    api.dispose();
    for (const connection of peers.values()) connection.close();
    signal('release',{id,secret}).catch(()=>{});
  }
  async function roomAction(action,data) {
    if (action!=='create' && action!=='change-code') return api(action,data);
    if (action==='create' && api.hasLiveRoom()) return api(action,data);
    if (action==='change-code' && !api.ownsRoom(data.token)) return api(action,data);
    if (changingCode) throw Object.assign(failure('A room code update is already in progress.'),{status:409});
    changingCode=true;
    try {
      const {code}=await signal('code',{id,secret,code:action==='create'?data.customCode:data.newCode});
      return api(action,{...data,customCode:code,newCode:code});
    } finally {changingCode=false;}
  }
  async function answer({id:peer,sdp}) {
    const connection=peerConnection();
    peers.set(peer,connection);
    const timeout=setTimeout(()=>{
      if (connection.connectionState!=='connected') cleanup();
    },deadline);
    const cleanup=()=>{
      clearTimeout(timeout);
      peers.delete(peer);
      connection.close();
    };
    connection.onconnectionstatechange=()=>{
      if (connection.connectionState==='failed' || connection.connectionState==='closed') cleanup();
    };
    connection.ondatachannel=event=>{
      const channel=event.channel;
      if (channel.label!=='laser-wifi') {channel.close();return;}
      channel.onmessage=async({data})=>{
        let request;
        try {
          if (typeof data!=='string' || data.length>4096) return;
          request=JSON.parse(data);
          if (!Number.isSafeInteger(request.id) || typeof request.action!=='string' || request.action==='create') return;
          const value=await roomAction(request.action,request.data || {});
          if (channel.readyState==='open') channel.send(JSON.stringify({id:request.id,value}));
        } catch(error) {
          if (Number.isSafeInteger(request?.id) && channel.readyState==='open') {
            channel.send(JSON.stringify({id:request.id,error:error.status?error.message:'The host could not complete that request.',status:error.status || 500}));
          }
        }
      };
      channel.onclose=cleanup;
    };
    try {
      await connection.setRemoteDescription({type:'offer',sdp:localSdp(sdp)});
      await connection.setLocalDescription(await connection.createAnswer());
      await gather(connection);
      await signal('answer',{id,secret,peer,sdp:localSdp(connection.localDescription.sdp)});
    } catch {cleanup();}
  }
  async function poll() {
    if (closed) return;
    if (retired && !api.hasLiveRoom()) {close();return;}
    try {
      const {offers}=await signal('poll',{id,secret,listing:api('rooms',{}).rooms[0]});
      const now=Date.now();
      for (const [peer,expires] of handled) if (expires<=now) handled.delete(peer);
      for (const offer of offers) {
        if (handled.has(offer.id) || peers.size>=20) continue;
        handled.set(offer.id,now+30000);
        answer(offer);
      }
    } catch {}
    if (!closed) setTimeout(poll,900);
  }
  poll();
  addEventListener('pagehide',close,{once:true});
  return Object.assign(roomAction,{
    retire:()=>{retired=true;if (!api.hasLiveRoom()) close();},
  });
}

async function openBrowserLan(id,abort) {
  abort?.throwIfAborted();
  const connection=peerConnection();
  const channel=connection.createDataChannel('laser-wifi');
  const expires=performance.now()+deadline;
  let peer;
  const stop=()=>{
    connection.close();
    if (peer) {
      signal('cancel',{id,peer}).catch(()=>{});
      peer=undefined;
    }
  };
  abort?.addEventListener('abort',stop,{once:true});
  try {
    await connection.setLocalDescription(await connection.createOffer());
    await gather(connection);
    abort?.throwIfAborted();
    ({peer}=await signal('offer',{id,sdp:localSdp(connection.localDescription.sdp)},abort));
    let answer;
    while (!answer && performance.now()<expires) {
      abort?.throwIfAborted();
      ({answer}=await signal('read',{id,peer},abort));
      if (!answer) await delay(350);
    }
    if (!answer) throw failure('The browser LAN host did not answer.');
    await connection.setRemoteDescription({type:'answer',sdp:localSdp(answer)});
    while (channel.readyState==='connecting' && performance.now()<expires) await delay(60);
    if (channel.readyState!=='open') {
      abort?.throwIfAborted();
      throw Object.assign(failure('The host answered, but the direct Wi‑Fi connection did not open. Check Chrome’s local network permission for this site.'),{retryDirect:true});
    }
  } catch (error) {
    stop();
    throw error;
  } finally {
    abort?.removeEventListener('abort',stop);
  }
  return {connection,channel};
}

export async function canReachBrowserLan(id,abort) {
  try {
    const {connection}=await openBrowserLan(id,abort);
    connection.close();
    return true;
  } catch {
    return false;
  }
}

export async function joinBrowserLan(id) {
  const {connection,channel}=await openBrowserLan(id).catch(error=>{
    if (!error.retryDirect) throw error;
    return openBrowserLan(id);
  });
  addEventListener('pagehide',()=>connection.close(),{once:true});
  const pending=new Map();
  let sequence=0;
  channel.onmessage=({data})=>{
    let result;
    try {result=JSON.parse(data);} catch {return;}
    const request=pending.get(result?.id);
    if (!request) return;
    clearTimeout(request.timer);
    pending.delete(result.id);
    if (result.error) request.reject(Object.assign(failure(result.error),{status:result.status}));
    else request.resolve(result.value);
  };
  channel.onclose=()=>{
    for (const request of pending.values()) {
      clearTimeout(request.timer);
      request.reject(Object.assign(failure('The browser LAN host disconnected.'),{status:404}));
    }
    pending.clear();
  };
  return (action,data)=>new Promise((resolve,reject)=>{
    if (channel.readyState!=='open') {
      reject(Object.assign(failure('The browser LAN host disconnected.'),{status:404}));
      return;
    }
    const id=++sequence;
    const timer=setTimeout(()=>{pending.delete(id);reject(failure('The browser LAN host did not respond.'));},4000);
    pending.set(id,{timer,resolve,reject});
    try {channel.send(JSON.stringify({id,action,data}));}
    catch(error) {clearTimeout(timer);pending.delete(id);reject(error);}
  });
}
