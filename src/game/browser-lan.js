import { createRoomService } from './room-service.js';

const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const failure=message=>new Error(message);
const deadline=15000;

async function signal(action,data={}) {
  const response=await fetch('/lan-api/wifi-'+action,{method:'POST',
    headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(4000)});
  const result=await response.json();
  if (!response.ok) throw failure(result.error);
  return result;
}

function gather(connection) {
  if (connection.iceGatheringState==='complete') return Promise.resolve();
  return new Promise(resolve=>{
    const finish=()=>{
      clearTimeout(timer);
      connection.removeEventListener('icegatheringstatechange',changed);
      resolve();
    };
    const changed=()=>{if (connection.iceGatheringState==='complete') finish();};
    const timer=setTimeout(finish,2600);
    connection.addEventListener('icegatheringstatechange',changed);
  });
}

function peerConnection() {
  // Host candidates only. Gameplay never uses a relay or a public ICE server.
  return new RTCPeerConnection({iceServers:[]});
}

export async function hostBrowserLan() {
  const {id,secret}=await signal('create');
  const invite=new URL('/online',location.origin);
  invite.searchParams.set('wifi',id);
  const api=createRoomService({singleRoom:true,inviteBase:()=>invite.href});
  const peers=new Map(), handled=new Map();
  let closed=false;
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
      channel.onmessage=({data})=>{
        let request;
        try {
          if (typeof data!=='string' || data.length>4096) return;
          request=JSON.parse(data);
          if (!Number.isSafeInteger(request.id) || typeof request.action!=='string' || request.action==='create') return;
          const value=api(request.action,request.data || {});
          channel.send(JSON.stringify({id:request.id,value}));
        } catch(error) {
          if (Number.isSafeInteger(request?.id) && channel.readyState==='open') {
            channel.send(JSON.stringify({id:request.id,error:error.status?error.message:'The host could not complete that request.',status:error.status || 500}));
          }
        }
      };
      channel.onclose=cleanup;
    };
    try {
      await connection.setRemoteDescription({type:'offer',sdp});
      await connection.setLocalDescription(await connection.createAnswer());
      await gather(connection);
      await signal('answer',{id,secret,peer,sdp:connection.localDescription.sdp});
    } catch {cleanup();}
  }
  async function poll() {
    if (closed) return;
    try {
      const {offers}=await signal('poll',{id,secret});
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
  addEventListener('pagehide',()=>{
    closed=true;
    for (const connection of peers.values()) connection.close();
  },{once:true});
  return async (action,data)=>api(action,data);
}

export async function joinBrowserLan(id) {
  const connection=peerConnection();
  const channel=connection.createDataChannel('laser-wifi');
  const expires=performance.now()+deadline;
  try {
    await connection.setLocalDescription(await connection.createOffer());
    await gather(connection);
    const {peer}=await signal('offer',{id,sdp:connection.localDescription.sdp});
    let answer;
    while (!answer && performance.now()<expires) {
      ({answer}=await signal('read',{id,peer}));
      if (!answer) await delay(350);
    }
    if (!answer) throw failure('The browser LAN host did not answer.');
    await connection.setRemoteDescription({type:'answer',sdp:answer});
    while (channel.readyState==='connecting' && performance.now()<expires) await delay(60);
    if (channel.readyState!=='open') throw failure('Could not connect directly. Check that you and the host are on the same Wi‑Fi.');
  } catch (error) {
    connection.close();
    throw error;
  }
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
