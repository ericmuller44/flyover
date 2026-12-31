// Regression checks for the independent review: hidden bright satellites, shadow countdown, "Coming up" list.
const {chromium}=require('playwright'),path=require('path');const ROOT=path.join(__dirname,'..'),D=process.env.FLYOVER_DATA||'/home/claude/data/';let bad=0;const ok=(n,c,x='')=>{console.log(c?'ok  ':'FAIL',n,x);if(!c)bad++};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const c=await b.newContext({viewport:{width:393,height:852},isMobile:true,hasTouch:true,timezoneId:'America/New_York'});
await c.route('**/*',r=>{const u=r.request().url();if(u.startsWith('https://sky.test/'))return r.fulfill({path:ROOT+'/index.html',contentType:'text/html'});const m=u.match(/tle\/(\w+\.csv)$/);return m?r.fulfill({path:D+m[1],headers:{'access-control-allow-origin':'*'}}):r.abort()});
const open=async t=>{const p=await c.newPage();p.on('pageerror',e=>ok('page error',false,e.message));await p.goto('https://sky.test/?lat=28.5383&lon=-81.3792&t='+t);await p.click('#go');await p.waitForFunction(()=>flyover.S.ready,null,{timeout:6e4});await p.waitForTimeout(1500);return p};
let p=await open('2026-12-30T10:26:00Z');
const m=await p.evaluate(()=>{const F=flyover,s=F.S.sats.find(s=>s.n==='SPACEMOBILE-013'),o={};if(s){for(let k=0;k<40&&!(o.bb&&o.bb.lit&&o.bb.el>20);k++){const t=Date.parse('2026-12-30T10:20:00Z')+k*15e3;o.bb=F.state(s,t,F.gmst(t),F.sunVec(t))}}o.gw=F.S.sats.find(s=>/^HULIANWANG/.test(s.n)).std;return o});
ok('BlueBird 13 in sunlight is a naked-eye object',m.bb&&m.bb.m<5,m.bb&&`mag ${m.bb.m.toFixed(1)}, ${m.bb.el.toFixed(0)} deg up`);ok('Guowang uses its published brightness',m.gw===4.2);
await p.close();p=await open('2026-12-30T23:50:00Z');
await p.click('#now');await p.waitForFunction(()=>!/Working/.test(document.getElementById('soon').textContent),null,{timeout:6e4});
const rows=await p.$$eval('#soon .li',e=>e.map(x=>x.innerText.replace(/\n+/g,' | ')));ok('Coming up has passes',rows.length>3,'\n     '+rows.join('\n     '));
await p.locator('#soon .li').last().click();await p.waitForTimeout(300);const txt=await p.innerText('#vEnd');ok('a later pass says when to look',/^Not up yet\. Look \w+ at \d/.test(txt),txt);await p.click('[data-close]');
const f=await p.evaluate(async()=>{const F=flyover,S=F.S,s=S.eye.find(s=>s.lit);const id=s.id;return{n:s.n,id}});
await p.click('#now');await p.locator(`[data-id="${f.id}"]`).first().click();await p.waitForTimeout(300);
const e=await p.evaluate(()=>{const F=flyover,s=F.S.sel;if(!s.end||s.end[0]==='sets')return{skip:s.end};const at=x=>{const t=s.trkT+x*1000;return F.state(s,t,F.gmst(t),F.sunVec(t)).lit};return{kind:s.end[0],k:s.end[1],before:at(s.end[1]-1),after:at(s.end[1]+.1)}});
ok('shadow time is right to a second',!!e.skip||e.before!==e.after,f.n+' '+JSON.stringify(e));
await b.close();console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)})();
