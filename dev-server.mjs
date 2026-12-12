import http from 'node:http';
import { readFile, watch } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import {createAccounts} from './lobby/accounts.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const clients = new Set();
// The motion review tool (motion-lab/review/) is a local-only folder that is not on GitHub; the game runs without it.
const review=await import('./motion-lab/review/service.mjs').then(m=>m.createReviewService()).catch(()=>null);
const accounts=createAccounts(process.env.ASTRA_ACCOUNT_DB || path.join(root,'.local','accounts.sqlite'));
const mime = { '.mp4':'video/mp4', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.jpg':'image/jpeg', '.glb':'model/gltf-binary', '.svg':'image/svg+xml', '.wav':'audio/wav' };
// Game files are served by folder (12-03 reorganisation): anything under game/ except the heavy authoring sources.
const gameFile=name=>/^game\/(?!assets\/(?:player-source|source)\/)[\w\-./]+\.(?:js|css|glb|wav|json|webp|png)$/.test(name);
const doublesFiles=new Set(['vendor/lucide/court.svg','m/index.html','lobby/sync.js','court-studio/athlete.glb',
  ...['loaders/GLTFLoader','utils/BufferGeometryUtils','utils/SkeletonUtils','libs/meshopt_decoder.module'].map(s=>'vendor/jsm/'+s+'.js'),
  ...['loaders/GLTFLoader','utils/BufferGeometryUtils','utils/SkeletonUtils'].map(s=>'node_modules/three/examples/jsm/'+s+'.js')]);
async function proxyApi(req,res,url){
  try{
    const chunks=[];for await(const c of req)chunks.push(c);
    const headers={};for(const k of ['cookie','content-type','origin','sec-fetch-site'])if(req.headers[k])headers[k]=req.headers[k];
    const r=await fetch(process.env.MWG_WORKER+url.pathname+url.search,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});
    const out={'Content-Type':r.headers.get('content-type')||'application/json','Cache-Control':'no-store'};
    const cookie=r.headers.get('set-cookie');if(cookie)out['Set-Cookie']=cookie;
    res.writeHead(r.status,out);res.end(Buffer.from(await r.arrayBuffer()));
  }catch(e){res.writeHead(502,{'Content-Type':'application/json'});res.end(JSON.stringify({error:'게임 서버에 연결하지 못했습니다.'}));}
}
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  // 12-02: with MWG_WORKER set (e.g. http://127.0.0.1:8787, `npm run dev` in server/), every /api/* request goes to
  // the Cloudflare Worker - the same proxying Vercel does in production - so accounts and rooms use the real server.
  if(process.env.MWG_WORKER&&url.pathname.startsWith('/api/'))return proxyApi(req,res,url);
  if(url.pathname.startsWith('/api/account/')||url.pathname==='/api/ranking/leaderboard'||url.pathname==='/api/health'||url.pathname==='/api/friends'||url.pathname.startsWith('/api/friends/'))return accounts.handle(req,res,url);
  if(url.pathname==='/play'){res.writeHead(308,{Location:'/play/'+url.search});res.end();return;}
  if(url.pathname==='/play/')url.pathname+='index.html';
  if(url.pathname==='/m'){res.writeHead(308,{Location:'/m/'+url.search});res.end();return;}
  if(url.pathname==='/m/')url.pathname+='index.html';
  if(url.pathname==='/privacy'){res.writeHead(308,{Location:'/privacy/'});res.end();return;}
  if(url.pathname==='/privacy/')url.pathname+='index.html';
  if(url.pathname==='/delete-account'){res.writeHead(308,{Location:'/delete-account/'});res.end();return;}
  if(url.pathname==='/delete-account/')url.pathname+='index.html';
  if(url.pathname==='/test'){res.writeHead(308,{Location:'/test/'});res.end();return;}
  if(url.pathname==='/test/')url.pathname+='index.html';
  // The old standalone third-person page was archived (archive/third-prototype); keep its address working.
  if(url.pathname==='/play3'||url.pathname==='/play3/'){res.writeHead(308,{Location:'/play/'+url.search});res.end();return;}
  if(review&&url.pathname.startsWith('/motion-lab/review/api/'))return review(req,res,url);
  if(url.pathname==='/motion-lab/review'){res.writeHead(308,{Location:'/motion-lab/review/'});res.end();return;}
  if(url.pathname==='/motion-lab/review/')url.pathname+='index.html';
  if (url.pathname === '/__live') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('retry: 1500\ndata: connected\n\n'); clients.add(res);
    req.on('close', () => clients.delete(res)); return;
  }
  try {
    if (url.pathname === '/motion-lab') { res.writeHead(308, { Location: '/motion-lab/' }); res.end(); return; }
    const name = url.pathname === '/' ? 'index.html' : url.pathname === '/motion-lab/' ? 'motion-lab/index.html' : decodeURIComponent(url.pathname.slice(1));
    const file = path.resolve(root, name);
    // 개발 서버에서는 게임에 필요한 정적 파일만 제공합니다.
    const catalogFile = /^motion-lab\/catalog\/(?:manifest|patterns|(?:pose|motion)-\d+-index|[A-Z]{3}-[A-Z]{3}-R[1-8]-(?:index|patterns|similar|\d+))\.json$/.test(name)
      || doublesFiles.has(name) || gameFile(name) || /^lobby\/park\/[a-z0-9-]+\.(mp4|jpg|webp|png)$/.test(name) || ['lobby/park.js','lobby/park-season.js','lobby/park.css','lobby/park-avatar.js','lobby/park-live.js','lobby/park-vs.js'].includes(name) || /^lobby\/photos\/(?:[a-z-]+\.webp|credits\.json)$/.test(name) || /^lobby\/icons\/mwg-(?:\d+|512-maskable)\.png$/.test(name) || name==='manifest.webmanifest' || name==='sw.js' || name==='.well-known/assetlinks.json' || name==='privacy/index.html' || name==='delete-account/index.html' || name==='test/index.html' || ['game/rules/ranks.js','lobby/spotlight.js','lobby/catalog.js','play/index.html','lobby/home.css','lobby/home.js','lobby/progress.js','vendor/lucide/lobby.svg','motion-lab/review/index.html','motion-lab/review/editor.js','motion-lab/review/editor.css','motion-lab/review/shared.js'].includes(name);
    if (name === 'motion-lab/catalog/motion-library.jsonl.gz') {
      const data = await readFile(file);
      res.writeHead(200, { 'Content-Type': 'application/gzip', 'Content-Disposition': 'attachment; filename="motion-library.jsonl.gz"', 'Content-Length': data.length }); res.end(data); return;
    }
    if ((!catalogFile && !['index.html', 'vendor/three.module.js', 'vendor/three.core.js', 'motion-lab/index.html', 'motion-lab/lab.css', 'motion-lab/lab.js', 'motion-lab/catalog-ui.js', 'motion-lab/clips.js', 'motion-lab/rig.js', 'motion-lab/athlete.js', 'motion-lab/stage.js', 'motion-lab/learned-model.js', 'motion-lab/learned-samples.js', 'motion-lab/learned-rig.js'].includes(name)) || !file.startsWith(root)) throw new Error('not allowed');
    const data = await readFile(file);
    if (path.extname(file)==='.mp4') {
      const headers={'Content-Type':'video/mp4','Accept-Ranges':'bytes','Cache-Control':'no-cache'};
      const range=/^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
      if (range && (range[1] || range[2])) {
        const start=range[1]?Number(range[1]):Math.max(0,data.length-Number(range[2]));
        const end=range[1]&&range[2]?Math.min(Number(range[2]),data.length-1):data.length-1;
        if (start>end || start>=data.length) {res.writeHead(416,{...headers,'Content-Range':'bytes */'+data.length});res.end();return;}
        res.writeHead(206,{...headers,'Content-Range':'bytes '+start+'-'+end+'/'+data.length,'Content-Length':end-start+1});
        res.end(data.subarray(start,end+1));return;
      }
      res.writeHead(200,{...headers,'Content-Length':data.length});res.end(data);return;
    }
    res.writeHead(200, { 'Content-Type': path.extname(file)==='.webp'?'image/webp':mime[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
});
const port=Number(process.env.MOTION_LAB_PORT)||5173;
server.listen(port, '0.0.0.0', () => console.log('SHUTTLE LAB live: http://localhost:'+port));
let timer;
(async () => {
  for await (const event of watch(root)) {
    if (!/\.(html|css|js)$/.test(event.filename || '')) continue;
    clearTimeout(timer); timer = setTimeout(() => {
      for (const res of clients) res.write('data: reload\n\n');
    }, 200);
  }
})();
setInterval(() => { for (const res of clients) res.write(': heartbeat\n\n'); }, 15000).unref();
