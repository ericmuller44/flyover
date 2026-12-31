const {chromium,devices}=require('playwright'),fs=require('fs');const ROOT=require('path').join(__dirname,'..'),D=process.env.FLYOVER_DATA||'/home/claude/data/',O=ROOT+'/shots/';fs.mkdirSync(O,{recursive:true});
(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome',args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
const c=await b.newContext({viewport:{width:393,height:852},deviceScaleFactor:2,hasTouch:true,isMobile:true,permissions:['geolocation','camera'],geolocation:{latitude:28.5383,longitude:-81.3792},timezoneId:'America/New_York'});
await c.route('**/*',r=>{const u=r.request().url();if(u.startsWith('https://sky.test/'))return r.fulfill({path:''+ROOT+'/index.html',contentType:'text/html'});const m=u.match(/tle\/(\w+\.csv)$/);if(m)return r.fulfill({path:D+m[1],contentType:'text/plain',headers:{'access-control-allow-origin':'*'}});return r.abort()});
const p=await c.newPage();p.on('pageerror',e=>console.log('PAGEERR',e.message));p.on('console',m=>m.type()==='error'&&console.log('CON',m.text()));
const T='2026-12-30T23:50:00Z';await p.goto('https://sky.test/?t='+T);await p.waitForTimeout(600);await p.screenshot({path:O+'1start.png'});
const t0=Date.now();await p.click('#go');await p.waitForFunction(()=>flyover.S.ready,{timeout:60000});console.log('ready ms',Date.now()-t0);await p.waitForTimeout(1500);
// iPhone simulation: arbitrary yaw 137, true pointing az/alt, magnetic heading
const sim=(az,alt,n,flip,roll=0)=>p.evaluate(([az,alt,n,flip])=>{const F=flyover,drift=137;for(let i=0;i<n;i++){const beta=90+alt,a=((-az+drift)%360+360)%360;let g=0,be=beta,al=a;
  let h=az-F.S.decl;if(beta>90&&flip)h+=180;F.onOri({alpha:al,beta:be,gamma:g,webkitCompassHeading:((h%360)+360)%360,webkitCompassAccuracy:10})}
  const f=F.basis().f;return{az:F.azOf(f),alt:Math.asin(f[2])*180/Math.PI,off:F.S.off}},[az,alt,n,flip]);
console.log('phone up before calibration',await sim(200,40,5,true));
console.log('reading pose',await sim(200,-50,120,false));
for(const [a,e,f] of [[200,40,true],[200,40,false],[35,75,true],[310,10,true]])console.log('aim',a,e,'->',await sim(a,e,300,f));
const data=await p.evaluate(()=>{const F=flyover,t=Date.parse('2026-12-30T23:50:00Z'),g=F.gmst(t),sun=F.sunVec(t);F.doRefs(t);return{decl:F.S.decl,sun:F.S.sun,refs:F.refs().filter(r=>r.k!='star'||['Sirius','Vega','Capella','Polaris'].includes(r.n)).map(r=>[r.n,F.azOf(r.u),Math.asin(r.u[2])*57.29578]),
 n:F.S.sats.length,age:F.S.age,up:F.S.up.length,eye:F.S.eye.map(s=>[s.n,+s.m.toFixed(1),+s.el.toFixed(0),+F.azOf(s.q).toFixed(0)]),
 sats:F.S.sats.filter((s,i)=>i%7==0||s.id==25544).map(s=>{const r=F.state(s,t,g,sun,true);return r&&[s.id,F.azOf(r.q),r.el,r.d,r.lit,r.alt]}).filter(r=>r&&r[2]>5)}});
fs.writeFileSync(ROOT+'/shots/app.json',JSON.stringify(data));console.log(data.n,'sats age',data.age,'up',data.up,'eye',data.eye.length,JSON.stringify(data.eye.slice(0,14)));
const best=data.eye[0];await sim(best?best[3]+6:200,best?Math.min(80,best[2]-6):45,300,true);await p.waitForTimeout(1300);await p.screenshot({path:O+'2cam.png'});
await p.click('#bCam');await p.waitForTimeout(300);await p.screenshot({path:O+'3dark.png'});
await p.click('[data-m=all]');await p.waitForTimeout(400);await p.screenshot({path:O+'4all.png'});await p.click('[data-m=eye]');
await p.click('#now');await p.waitForTimeout(200);const s1=Date.now();await p.waitForFunction(()=>!/Working/.test(document.getElementById('soon').textContent),{timeout:60000});console.log('soon ms',Date.now()-s1);await p.screenshot({path:O+'5list.png'});
await p.evaluate(()=>{document.getElementById('sheet').scrollTop=520});await p.screenshot({path:O+'5b.png'});await p.evaluate(()=>{document.getElementById('sheet').scrollTop=0});
await p.click('.li');await p.waitForTimeout(1200);await p.screenshot({path:O+'6card.png'});
await sim(90,20,300,true);await p.waitForTimeout(300);await p.screenshot({path:O+'7arrow.png'});
await p.click('[data-close]');await p.click('#bAlign');const b0=await p.evaluate(()=>flyover.S.bias);await p.mouse.move(200,400);await p.mouse.down();await p.mouse.move(260,400,{steps:6});await p.mouse.up();console.log('align bias',b0,await p.evaluate(()=>flyover.S.bias));await p.screenshot({path:O+'8align.png'});
const fr=await p.evaluate(()=>new Promise(r=>{let n=0,t=performance.now();(function f(){n++;performance.now()-t>2000?r(n/2):requestAnimationFrame(f)})()}));console.log('fps',fr);
await b.close()})();
