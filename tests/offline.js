// The app shell opens offline, on a stalled connection, and updates itself. Served from localhost under /flyover/, like GitHub Pages.
const {chromium}=require('playwright'),http=require('http'),fs=require('fs'),path=require('path'),assert=require('assert');const ROOT=path.join(__dirname,'..'),O=ROOT+'/shots/';fs.mkdirSync(O,{recursive:true});
const TYPE={html:'text/html',js:'text/javascript',png:'image/png',webmanifest:'application/manifest+json',csv:'text/csv'};let mode='ok',mark='',swMark='',seen=[];
const srv=http.createServer((q,r)=>{const u=new URL(q.url,'http://x').pathname;seen.push(u);if(mode==='down')return q.socket.destroy();
 const f=u.replace(/^\/flyover\//,'')||'index.html';if(f==='other.csv'){r.writeHead(200,{'content-type':'text/csv'});return r.end('n'+seen.length)}
 if(!u.startsWith('/flyover/')||!fs.existsSync(path.join(ROOT,f))){r.writeHead(404);return r.end()}
 let b=fs.readFileSync(path.join(ROOT,f));if(f==='index.html')b=Buffer.from(b.toString().replace('<title>Flyover','<title>Flyover'+mark));if(f==='sw.js')b=Buffer.from(b.toString().replace('flyover-shell-1','flyover-shell-1'+swMark));
 r.writeHead(mode==='broken'?503:200,{'content-type':TYPE[f.split('.').pop()],'cache-control':'max-age=600','content-length':b.length}); // GitHub Pages also sends max-age=600
 if(mode==='stall'&&f==='index.html')return r.write(b.subarray(0,2000));r.end(b)});
const ok=(n,x)=>{assert(x,n);console.log('ok  ',n)};
(async()=>{await new Promise(r=>srv.listen(0,'localhost',r));const HOME=`http://localhost:${srv.address().port}/flyover/`;
const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});try{
const c=await b.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,isMobile:true,hasTouch:true,permissions:['geolocation'],geolocation:{latitude:28.5383,longitude:-81.3792}});
await c.route(u=>u.hostname!=='localhost',r=>r.fulfill({body:'x',headers:{'access-control-allow-origin':'*'}}));
const p=await c.newPage();p.on('pageerror',e=>{console.log('PAGEERR',e.message);process.exitCode=1});
const go=async()=>{const t=Date.now();await p.goto(HOME);return Date.now()-t},names=()=>p.evaluate(()=>caches.keys());
await go();await p.waitForFunction(()=>navigator.serviceWorker.controller);
ok('manifest scope and start stay inside /flyover/',await p.evaluate(async h=>{const l=document.querySelector('[rel=manifest]').href,m=await(await fetch(l)).json();return new URL(m.start_url,l).href===h&&new URL(m.scope,l).href===h&&m.display==='standalone'},HOME));
await p.evaluate(async()=>{await(await caches.open('flyover')).put('https://orbits.test/a',new Response('keep'))});
await p.evaluate(()=>fetch('https://orbits.test/b').then(r=>r.text()));await p.evaluate(()=>fetch('other.csv').then(r=>r.text()));
const held=await p.evaluate(async()=>{const o=[];for(const k of await caches.keys())if(k.startsWith('flyover-shell'))for(const r of await(await caches.open(k)).keys())o.push(r.url);return o});
ok('only the five shell files are cached',held.length===5&&held.every(u=>u.startsWith(HOME)&&!u.includes('other')));
mode='down';await go();ok('second visit opens with the server down',await p.title()==='Flyover'&&await p.evaluate(()=>!!window.flyover));
await c.setOffline(true);await go();await p.click('#go');await p.waitForSelector('#seg',{timeout:5000});ok('and in airplane mode, and it starts',true);await p.waitForTimeout(400);await p.screenshot({path:O+'offline.png'});
await p.goto(HOME+'?t=2026-12-30T23:50:00Z');ok('a ?t= preview link opens offline too',await p.title()==='Flyover');await c.setOffline(false);
mode='broken';await go();ok('a 503 falls back to the saved copy',await p.title()==='Flyover');
mode='stall';const ms=await go();ok(`a download that stalls halfway falls back after ${ms} ms`,ms>2300&&ms<4000&&await p.title()==='Flyover');
mode='ok';mark=' 2';await go();ok('a new index.html shows on the very next visit',await p.title()==='Flyover 2');
mode='down';await go();ok('and is the one saved for offline',await p.title()==='Flyover 2');
mode='ok';swMark='-next';mark=' 3';await go();await p.waitForFunction(async()=>{const k=await caches.keys();return k.includes('flyover-shell-1-next')&&!k.includes('flyover-shell-1')});
ok('a new sw.js takes over without closing the app',await p.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration();return !r.waiting}));
ok('the orbit data cache survives',(await names()).includes('flyover')&&await p.evaluate(async()=>(await(await(await caches.open('flyover')).match('https://orbits.test/a')).text())==='keep'));
mode='down';await go();ok('offline still works after the takeover',await p.title()==='Flyover 3');
mode='ok';const d=await b.newContext();const e=await d.newPage();let bad=0;e.on('pageerror',()=>bad++);await d.route('**/sw.js',r=>r.abort());await e.addInitScript(()=>{navigator.serviceWorker.register=()=>Promise.reject(Error('no'))});await e.goto(HOME);await e.waitForTimeout(300);ok('a failed registration does no harm',bad===0&&await e.isVisible('#go'));
}finally{await b.close();srv.closeAllConnections();srv.close()}})().catch(e=>{console.error('FAIL',e.message);process.exit(1)});
