import { createServer } from 'node:http';
import { readFile,readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const types = {html:'text/html; charset=utf-8',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',jpg:'image/jpeg'};

function hostedPage(html) {
  return html.replace('<html lang="en">','<html lang="en" data-online-host>');
}

export async function serveOnline(port, roomApi) {
  const root=resolve('dist');
  const index=hostedPage(await readFile(resolve(root,'index.html'),'utf8'));
  const lobby=hostedPage(await readFile(resolve(root,'lan.html'),'utf8'));
  const online=lobby.replace('<title>Laser Strike 2 · LAN</title>','<title>Laser Strike 2 · Online</title>');
  const bundles=new Map();
  for (const name of await readdir(resolve(root,'assets'))) {
    if (!/^[A-Za-z0-9_.-]+\.(js|css)$/.test(name)) continue;
    const file=await readFile(resolve(root,'assets',name));
    bundles.set('/assets/'+name,{file,gzip:gzipSync(file),type:types[name.split('.').at(-1)]});
  }
  const server=createServer({requestTimeout:10000,headersTimeout:8000},async(req,res)=>{
    res.setHeader('X-Content-Type-Options','nosniff');
    const path=req.url.split('?')[0];
    if (path.startsWith('/lan-api/')) {
      req.url=path.slice('/lan-api'.length);
      await roomApi(req,res);
      return;
    }
    if (req.method!=='GET' && req.method!=='HEAD') {res.writeHead(405).end();return;}
    if (path==='/healthz') {res.writeHead(200,{'Content-Type':'text/plain'}).end('ok');return;}
    if (path==='/lan.html') {
      const query=req.url.slice(path.length);
      if (new URLSearchParams(query).get('mode')!=='lan') {
        res.writeHead(302,{Location:'/online'+query,'Cache-Control':'no-cache'}).end();
        return;
      }
    }
    if (path==='/' || path==='/index.html' || path==='/lan.html' || path==='/online') {
      res.writeHead(200,{'Content-Type':types.html,'Cache-Control':'no-cache'});
      const page=path==='/online' ? online : path==='/lan.html' ? lobby : index;
      res.end(req.method==='HEAD' ? undefined : page);
      return;
    }
    // Mobile media players request byte ranges, including a two-byte probe.
    if (/^\/music\/(lobby|harbor|glass|canal|observatory|depot)\.mp3$/.test(path)) {
      const file=await readFile(resolve(root,path.slice(1))).catch(()=>null);
      if (!file) return res.writeHead(404).end();
      const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
      const start=range ? Number(range[1]) : 0;
      const end=range?.[2] ? Math.min(Number(range[2]),file.length-1) : file.length-1;
      if (start>end) return res.writeHead(416,{'Content-Range':'bytes */'+file.length}).end();
      res.writeHead(range ? 206 : 200,{
        'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Content-Length':end-start+1,
        'Cache-Control':'public, max-age=3600',
        ...(range ? {'Content-Range':'bytes '+start+'-'+end+'/'+file.length} : {})
      });
      res.end(req.method==='HEAD' ? undefined : file.subarray(start,end+1));
      return;
    }
    const bundle=bundles.get(path);
    if (bundle) {
      const acceptsGzip=String(req.headers['accept-encoding'] || '').split(',').some(encoding=>{
        const [name,quality]=encoding.trim().toLowerCase().split(';');
        return name==='gzip' && (!quality || Number(quality.trim().slice(2))>0);
      });
      res.writeHead(200,{'Content-Type':bundle.type,'Cache-Control':'public, max-age=31536000, immutable',
        Vary:'Accept-Encoding',...(acceptsGzip?{'Content-Encoding':'gzip'}:{})});
      res.end(req.method==='HEAD' ? undefined : acceptsGzip ? bundle.gzip : bundle.file);
      return;
    }
    if (/^\/assets\/images\/relay-(planting|defusing)\.jpg$/.test(path)) {
      try {
        const file=await readFile(resolve(root,path.slice(1)));
        res.writeHead(200,{'Content-Type':types.jpg,'Cache-Control':'no-cache'});
        res.end(req.method==='HEAD' ? undefined : file);
        return;
      } catch {}
    }
    res.writeHead(404,{'Content-Type':'text/plain'}).end('Not found');
  });
  await new Promise((done,reject)=>{server.once('error',reject);server.listen(port,'0.0.0.0',done);});
  console.log('Laser Strike 2 online server listening on port '+port);
}
