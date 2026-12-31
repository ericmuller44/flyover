const {chromium}=require('playwright');const ROOT=require('path').join(__dirname,'..'),D=process.env.FLYOVER_DATA||'/home/claude/data/',O=ROOT+'/shots/';
(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const mk=async(net,vp,geo,q)=>{const c=await b.newContext({viewport:vp,deviceScaleFactor:2,isMobile:true,hasTouch:true,permissions:geo?['geolocation']:[],geolocation:{latitude:28.5383,longitude:-81.3792},timezoneId:'America/New_York'});
 await c.route('**/*',r=>{const u=r.request().url();if(u.startsWith('https://sky.test/'))return r.fulfill({path:''+ROOT+'/index.html',contentType:'text/html'});const m=u.match(/tle\/(\w+\.csv)$/);if(m&&net)return r.fulfill({path:D+m[1],headers:{'access-control-allow-origin':'*'}});return r.abort()});
 const p=await c.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));await p.goto('https://sky.test/'+(q||'?t=2026-12-30T23:50:00Z'));await p.waitForTimeout(500);await p.click('#go');await p.waitForTimeout(4000);return p};
let p=await mk(true,{width:393,height:852},false);await p.screenshot({path:O+'a_nogeo.png'});await p.fill('#la','28.54');await p.fill('#lo','-81.38');await p.click('#locSet');await p.waitForTimeout(3000);await p.screenshot({path:O+'b_look.png'});console.log('eye',await p.evaluate(()=>flyover.S.eye.length));
await p.mouse.move(200,500);await p.mouse.down();await p.mouse.move(120,560,{steps:5});await p.mouse.up();console.log('look',await p.evaluate(()=>JSON.stringify(flyover.S.look)));
p=await mk(false,{width:393,height:852},true);await p.screenshot({path:O+'c_offline.png'});
p=await mk(true,{width:852,height:393},true);await p.click('#now');await p.waitForTimeout(1500);await p.screenshot({path:O+'d_land.png'});
p=await mk(true,{width:393,height:852},true,'?t=2026-12-22T01:00:00Z');console.log('moon',await p.evaluate(()=>{const F=flyover,t=Date.parse('2026-12-22T01:00:00Z');F.doRefs(t);return JSON.stringify(F.refs().filter(r=>r.k!='star').map(r=>[r.n,F.azOf(r.u),Math.asin(r.u[2])*57.29578]))}));
await b.close();
const A=require('astronomy-engine'),t=new Date('2026-12-22T01:00:00Z'),o=new A.Observer(28.5383,-81.3792,0);for(const n of['Moon','Saturn','Jupiter','Mars','Venus']){const e=A.Equator(n,t,o,true,true),h=A.Horizon(t,o,e.ra,e.dec);console.log(n,h.azimuth.toFixed(2),h.altitude.toFixed(2))}
})();
