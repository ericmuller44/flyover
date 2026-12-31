// Orbit data: the refresh script, the data branch, and how the app picks a source. Run after node tools/build.js.
// Fixtures are copies of real CelesTrak files with epochs shifted relative to today. Nothing here contacts CelesTrak.
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import http from 'node:http';import zlib from 'node:zlib';import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
import {refresh,claim,CT,MIRROR,COLS,META} from '../tools/fetch-orbits.mjs';
const ROOT=path.join(path.dirname(fileURLToPath(import.meta.url)),'..'),D=process.env.FLYOVER_DATA||'/home/claude/data/',tmp=fs.mkdtempSync(path.join(os.tmpdir(),'orbits-'));
const lines=f=>fs.readFileSync(path.join(D,f),'utf8').trimEnd().split(/\r?\n/);
const cat=lines('catalog.csv'),vis=lines('visual.csv'),satcat=lines('satcat.csv').join('\n')+'\n',now=Date.now();
const eps=cat.slice(1).map(l=>Date.parse(l.split(',')[2]+'Z')).sort((a,b)=>a-b),mid=eps[eps.length>>1];
const aged=(L,days)=>[L[0],...L.slice(1).map(l=>{const c=l.split(',');c[2]=new Date(Date.parse(c[2]+'Z')+now-days*864e5-mid).toISOString().slice(0,-1);return c.join(',')})].join('\n')+'\n';
const active=[cat[0],...cat.slice(1).filter(l=>!/R\/B| DEB/.test(l))],HTML='<!DOCTYPE html><html><body>Too many requests, slow down</body></html>';
const mirror1=aged(cat,1),active0=aged(active,.2),visual0=aged(vis,.2),old60=aged(cat,60),cut=s=>s.slice(0,s.length*.8|0);
let n=0,failed=0;const test=async(name,f)=>{n++;try{await f();console.log('ok  ',name)}catch(e){failed++;console.log('FAIL',name,'\n    ',e.message)}};

/* ---------- refresh script ---------- */
const net=(map,log=[])=>async url=>{log.push(url);const v=map[url];if(v===undefined)throw TypeError('fetch failed');return typeof v==='number'?new Response('no',{status:v}):new Response(v)};
const A=CT+'active',V=CT+'visual',MC=MIRROR+'catalog.csv',MS=MIRROR+'satcat.csv',good={[A]:active0,[V]:visual0,[MC]:mirror1,[MS]:satcat};
let k=0;const dir=()=>{const d=path.join(tmp,'d'+k++);fs.mkdirSync(d);return d},rd=(d,f)=>fs.readFileSync(path.join(d,f),'utf8');
const seeded=async()=>{const d=dir();await refresh(d,{now,fetchImpl:net(good),celestrak:true,warn(){}});return d};
const run=async(d,map,o={})=>{const log=[],warns=[];let err=null,r=null;try{r=await refresh(d,{now,fetchImpl:net(map,log),celestrak:true,warn:m=>warns.push(m),...o})}catch(e){err=e}return{r,err,log,warns}};
const seed=await seeded(),seedCat=rd(seed,'catalog.csv'),seedSat=rd(seed,'satcat.csv');
await test('merges, newest epoch wins, rocket bodies kept, debris and high orbits dropped',()=>{
  const L=seedCat.trimEnd().split('\n').map(l=>l.split(',')),m=new Map(L.slice(1).map(c=>[+c[11],c]));assert.deepEqual(L[0],COLS);assert.equal(m.size,L.length-1);
  assert.ok(L.filter(c=>/R\/B/.test(c[0])).length>1000);assert.ok(!L.some(c=>/ DEB\b/.test(c[0])||+c[3]<6.4));
  const iss=active0.split('\n').find(l=>l.split(',')[11]==='25544').split(',')[2];assert.equal(m.get(25544)[2],iss);
  assert.equal(seedSat.split('\n')[0],META.join(','));
  console.log('     sizes, gzip bytes: catalog',zlib.gzipSync(seedCat).length,'satcat',zlib.gzipSync(seedSat).length,'was',zlib.gzipSync(cat.join('\n')).length,zlib.gzipSync(satcat).length)});
const unchanged=d=>{assert.equal(rd(d,'catalog.csv'),seedCat);assert.equal(rd(d,'satcat.csv'),seedSat)};
await test('CelesTrak 403: one request only, mirror still used',async()=>{const{r,log}=await run(await seeded(),{...good,[A]:403});assert.deepEqual(log.filter(u=>u.startsWith(CT)),[A]);assert.deepEqual(r.from,['mirror'])});
await test('without a claim CelesTrak is never contacted',async()=>{const{log}=await run(await seeded(),good,{celestrak:false});assert.ok(!log.some(u=>u.startsWith(CT)))});
await test('mirror down: CelesTrak used, rocket bodies kept from the previous copy',async()=>{const d=await seeded(),{r}=await run(d,{[A]:active0,[V]:visual0});assert.ok(r.satellites>19000);assert.equal(rd(d,'satcat.csv'),seedSat)});
for(const [name,map]of Object.entries({'both down':{},'404':{[A]:404,[MC]:404},'HTML':{[A]:HTML,[MC]:HTML},'stale':{[A]:aged(active,60),[MC]:old60,[MS]:satcat},'truncated':{[A]:active0.slice(0,2e5),[MC]:mirror1.slice(0,2e6),[MS]:satcat},'columns missing':{[A]:active0.replace('EPOCH','WHEN'),[MC]:mirror1.replace('INCLINATION','INC')}}))
  await test(name+': run fails, old data untouched',async()=>{const d=await seeded(),{err}=await run(d,map);assert.ok(err);unchanged(d)});
await test('bad satcat: fresh orbits published, old names kept',async()=>{const d=await seeded(),{r}=await run(d,{...good,[MS]:HTML});assert.equal(r.named,null);assert.equal(rd(d,'satcat.csv'),seedSat)});
await test('claim: once per 2 hours, kept by a later refresh',async()=>{const d=await seeded();assert.equal(claim(d,now),true);assert.equal(claim(d,now+36e5),false);await run(d,good);assert.equal(claim(d,now+36e5),false);assert.equal(claim(d,now+2.1*36e5),true)});
await test('real HTTP: gzip and User-Agent sent, redirect not followed',async()=>{
  const seen=[],s=http.createServer((q,r)=>{seen.push(q);if(q.url.includes('active')){r.writeHead(301,{location:'/elsewhere'});return r.end()}r.writeHead(200,{'content-encoding':'gzip'});r.end(zlib.gzipSync(q.url.includes('satcat')?satcat:mirror1))}).listen(0,'127.0.0.1');
  await new Promise(r=>s.once('listening',r));const base=`http://127.0.0.1:${s.address().port}/`;
  const {r}=await run(dir(),{},{fetchImpl:(u,o)=>fetch(u.startsWith(CT)?base+u.slice(CT.length):base+u.slice(MIRROR.length),o)});s.close();s.closeAllConnections();
  assert.deepEqual(r.from,['mirror']);assert.deepEqual(seen.map(q=>q.url),['/active','/catalog.csv','/satcat.csv']);assert.ok(seen.every(q=>q.headers['accept-encoding']==='gzip'&&/orbit-refresh/.test(q.headers['user-agent'])))});

/* ---------- data branch, against a local bare repository ---------- */
await test('data branch: one parentless commit, main untouched, unreachable remote is an error',()=>{
  const sh=(c,...a)=>execFileSync(c,a,{cwd:w,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim(),bare=path.join(tmp,'r.git'),w=path.join(tmp,'w');fs.mkdirSync(w);
  sh('git','init','-q','--bare',bare);sh('git','init','-q','-b','main');sh('git','-c','user.name=t','-c','user.email=t@t','commit','-q','--allow-empty','-m','x');sh('git','remote','add','origin',bare);sh('git','push','-q','origin','main');
  const main=sh('git','rev-parse','main'),S=path.join(ROOT,'tools/data-branch.sh'),out=dir();sh(S,'pull',out);assert.equal(fs.readdirSync(out).length,0);
  sh(S,'push',seed);sh(S,'push',seed);
  assert.equal(sh('git','--git-dir',bare,'rev-list','--count','data'),'1');assert.equal(sh('git','--git-dir',bare,'rev-parse','main'),main);assert.equal(sh('git','status','--porcelain'),'');
  sh(S,'pull',out);unchanged(out);sh('git','remote','set-url','origin',path.join(tmp,'gone'));assert.throws(()=>sh(S,'pull',dir()))});

/* ---------- the app ---------- */
const {chromium}=createRequire(import.meta.url)('playwright');
const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const open=async(map,ctx)=>{const c=ctx||await b.newContext({viewport:{width:393,height:852}}),log=[],errs=[];await c.unrouteAll();
  await c.route('**/*',r=>{const u=r.request().url();if(u.startsWith('https://sky.test/'))return r.fulfill({path:ROOT+'/index.html',contentType:'text/html'});
    const m=u.match(/(?:flyover\/(data)|tle-mirror\/(main)\/tle)\/(\w+)\.csv$/),g=u.match(/GROUP=(\w+)/),key=m?(m[1]?'own':'mir')+'.'+m[3]:g?'ct.'+g[1]:null;if(!key)return r.abort();
    log.push(key);const v=map[key];if(v===undefined)return r.abort();const h={'access-control-allow-origin':'*'};return typeof v==='number'?r.fulfill({status:v,headers:h}):r.fulfill({body:v,contentType:'text/plain',headers:h})});
  const p=await c.newPage();p.on('pageerror',e=>errs.push(e.message));await p.goto('https://sky.test/');
  await p.waitForFunction(()=>!flyover.S.loading&&(flyover.S.err||flyover.S.meta),{timeout:30000}).catch(()=>{});
  const s=await p.evaluate(()=>({n:flyover.S.sats.length,age:flyover.S.age,err:flyover.S.err,loading:flyover.S.loading,meta:flyover.S.meta?.size??null,iss:flyover.S.meta?.get(25544)}));await p.close();
  assert.deepEqual(errs,[]);assert.equal(s.loading,false);return{...s,log,c}};
const own={'own.catalog':seedCat,'own.satcat':seedSat},mir={'mir.catalog':mirror1,'mir.satcat':satcat},near=(a,x)=>assert.ok(Math.abs(a-x)<.6,`age ${a}, expected about ${x}`);
await test('app: fresh own copy, nothing else downloaded',async()=>{const s=await open({...own,...mir});assert.deepEqual(s.log,['own.catalog','own.satcat']);assert.ok(s.n>19000&&s.meta===s.n);assert.deepEqual(s.iss.slice(4,8),['+','ISS','1998-11-20','TYMSC']);await s.c.close()});
await test('app: full mirror files give the same info card fields',async()=>{const s=await open(mir);assert.deepEqual(s.iss.slice(4,8),['+','ISS','1998-11-20','TYMSC']);await s.c.close()});
for(const [name,v]of Object.entries({'404':404,'HTML':HTML,'truncated':cut(seedCat),'truncated at a row end':seedCat.split('\n').slice(0,9000).join('\n')+'\n','empty':'','stale':old60}))
  await test(`app: own copy ${name}, mirror wins`,async()=>{const s=await open({...own,...mir,'own.catalog':v});assert.deepEqual(s.log.slice(0,2),['own.catalog','mir.catalog']);near(s.age,1);assert.ok(s.n>19000);assert.ok(!s.log.some(x=>x.startsWith('ct')));await s.c.close()});
await test('app: own 5 days old beats a mirror 60 days old, CelesTrak goes on top',async()=>{const s=await open({'own.catalog':aged(cat,5),...mir,'mir.catalog':old60,'ct.active':active0,'ct.visual':visual0});near(s.age,.2);assert.ok(s.n>19000);await s.c.close()});
await test('app: own 5 days, mirror 60 days, no CelesTrak',async()=>{const s=await open({'own.catalog':aged(cat,5),'mir.catalog':old60});near(s.age,5);await s.c.close()});
await test('app: both down uses CelesTrak, and does not ask it again on reopening',async()=>{const m={'ct.active':403,'ct.visual':visual0},s=await open(m);assert.ok(s.n>100);const t=await open(m,s.c);assert.ok(t.n>100);assert.ok(!t.log.some(x=>x.startsWith('ct')));await s.c.close()});
await test('app: a CelesTrak error ends CelesTrak requests',async()=>{const s=await open({'ct.visual':403,'ct.active':active0});assert.deepEqual(s.log.filter(x=>x.startsWith('ct')),['ct.visual']);await s.c.close()});
await test('app: everything down shows the message, then recovers',async()=>{const s=await open({});assert.match(s.err,/No orbit data/);const t=await open({...own,...mir},s.c);assert.ok(!t.err&&t.n>19000);await s.c.close()});
await test('app: cache works offline; corrupted cache is thrown away and refetched',async()=>{
  const s=await open(own),u='https://raw.githubusercontent.com/ericmuller44/flyover/data/catalog.csv',off=await open({},s.c);assert.ok(off.n>19000);assert.deepEqual(off.log,[]);
  const spoil=async t=>{const p=await s.c.newPage();await p.goto('https://sky.test/');await p.waitForFunction(()=>!flyover.S.loading);await p.evaluate(async([u,t])=>{const c=await caches.open('flyover');await c.put(u,new Response(t));localStorage.setItem('flyover.ts.'+u,Date.now())},[u,t]);await p.close()};
  for(const t of[HTML,cut(seedCat),'']){await spoil(t);const r=await open(own,s.c);assert.deepEqual(r.log,['own.catalog']);assert.ok(r.n>19000)}await s.c.close()});
await b.close();fs.rmSync(tmp,{recursive:true,force:true});console.log(`${n-failed}/${n} passed`);process.exitCode=failed?1:0;
