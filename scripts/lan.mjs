import { lanAddress,lanPort } from './lib/lan-network.mjs';
import { gzip } from 'node:zlib';
import { promisify } from 'node:util';
import { createRoomService } from '../src/game/room-service.js';
import { serveOnline } from './lib/serve-online.mjs';
import { wifiHostForCode,wifiSignal } from './lib/wifi-signaling.mjs';

const compress=promisify(gzip);
const internetMode=process.argv.includes('--online');
const port=internetMode ? Number(process.env.PORT || 8080) : lanPort;
const tickRate=internetMode ? (process.env.ONLINE_TICK_RATE==='240' ? 240 : 30) : 60;
const publicOrigin=internetMode ? new URL(process.env.ONLINE_ORIGIN || process.env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).origin : null;

const inLan = ip => /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.|169\.254\.)/.test(ip.replace(/^::ffff:/,'')) || ip==='::1';
const fail = (message,status=400) => { throw Object.assign(new Error(message),{status}); };
const api=createRoomService({internetMode,tickRate,externalCodeTaken:internetMode ? wifiHostForCode : undefined,inviteBase:()=>{
  if (internetMode) return publicOrigin+'/online';
  const address=lanAddress();
  return address ? `http://${address}:${lanPort}/lan.html` : null;
}});

async function roomRequest(req,res) {
  res.setHeader('Content-Type','application/json');
  res.setHeader('Cache-Control','no-store');
  try {
    if (!internetMode && (!inLan(req.socket.remoteAddress || '') || req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'])) fail('Use the LAN address on the same network.',403);
    if (req.method!=='POST' || req.headers.origin!==(publicOrigin || `http://${req.headers.host}`) ||
        !req.headers['content-type']?.startsWith('application/json')) fail('Invalid room request.',400);
    const action=req.url.slice(1);
    const signaling=internetMode && action.startsWith('wifi-');
    let body='';
    for await (const piece of req) {
      body+=piece;
      if (body.length>(signaling?10000:4096)) fail('Request too large.',413);
    }
    let data;
    try { data=JSON.parse(body); } catch { fail('Invalid room request.'); }
    if (!data || typeof data!=='object') fail('Invalid room request.');
    const wifi=internetMode && action==='join' && !data.publicId && wifiHostForCode(String(data.code??'').trim());
    const result=signaling ? wifiSignal(action,data,api.hasCode) : wifi ? {wifi} : api(action,data);
    if (internetMode && action==='rooms') result.rooms.push(...wifiSignal('wifi-list',{}));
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
