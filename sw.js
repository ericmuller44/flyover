// Lets Flyover open with no signal, or a bad one. It only ever answers for the app's own files listed here.
// Everything else (orbit data on other hosts, other files on this site) goes straight to the network untouched.
// The page itself refreshes its cached copy on every online visit, so SHELL only needs a new number if this file's caching rules change.
const SHELL='flyover-shell-1',WAIT=2500;                 // the app keeps orbit data in a separate cache named "flyover": leave it alone
const at=p=>new URL(p,self.registration.scope).href,HOME=at('./'),FILES=['manifest.webmanifest','apple-touch-icon.png','icon-192.png','icon-512.png'].map(at);

// Fetch and store a whole file. The body is read to the end first, so a transfer that stalls halfway never counts as an answer or gets saved.
async function fresh(url){
  const r=await fetch(url,{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);
  const type=r.headers.get('content-type')||'';if(url===HOME&&!/text\/html/.test(type))throw Error('not a page');
  const body=await r.blob(),make=()=>new Response(body,{headers:{'content-type':type}});
  try{await(await caches.open(SHELL)).put(url,make())}catch{}   // storage full: still show the page
  return make()}

self.addEventListener('install',e=>e.waitUntil((async()=>{await fresh(HOME);await Promise.allSettled(FILES.map(fresh));await self.skipWaiting()})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const k of await caches.keys())if(k.startsWith('flyover-shell-')&&k!==SHELL)await caches.delete(k);
  await self.clients.claim()})()));

self.addEventListener('fetch',e=>{
  const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==self.location.origin)return;
  const plain=u.origin+u.pathname,url=q.mode==='navigate'&&(plain===HOME||plain===at('index.html'))?HOME:FILES.includes(plain)?plain:null;if(!url)return;
  const net=fresh(url);e.waitUntil(net.catch(()=>{}));    // a slow download still finishes, and is used next time
  e.respondWith((async()=>{
    const old=await caches.open(SHELL).then(c=>c.match(url)).catch(()=>{});
    if(!old)return net.catch(()=>fetch(q));
    return Promise.race([net.catch(()=>old),new Promise(r=>setTimeout(r,WAIT,old))])})())});
