// A well-formed catalog of high orbits: the loader accepts it and the app then drops every row, so no satellites get in the way.
const STUB='OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,NORAD_CAT_ID,BSTAR\n'+`X,2020-001A,${new Date().toISOString().slice(0,19)},1,0,0,0,0,0,1,0\n`.repeat(20100);
// Synthetic iPhone attitudes -> pointing error in degrees. Run: node tests/sensors.js [other.html]   (exit 1 on failure)
const {chromium}=require('playwright'),fs=require('fs'),ROOT=require('path').join(__dirname,'..');
const html=fs.readFileSync(process.argv[2]||ROOT+'/index.html','utf8').replace('window.flyover={','window.flyover={proj,focal,size,foc:()=>foc,');
let bad=0;const row=(n,ok,s)=>{if(!ok)bad++;console.log(ok?'ok  ':'FAIL',n.padEnd(46),s)};
(async()=>{const b=await chromium.launch({executablePath:'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
const open=async()=>{const c=await b.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true,permissions:['geolocation'],geolocation:{latitude:28.5383,longitude:-81.3792}});
 await c.route('**/*',r=>{const u=r.request().url();if(u.startsWith('https://sky.test/'))return r.fulfill({body:html,contentType:'text/html'});if(/catalog/.test(u))return r.fulfill({body:STUB,headers:{'access-control-allow-origin':'*'}});return r.abort()});
 const p=await c.newPage();p.on('pageerror',e=>{bad++;console.log('PAGEERR',e.message)});await p.goto('https://sky.test/?t=2026-12-30T23:50:00Z');await p.click('#go');await p.waitForFunction(()=>flyover.S.obs);
 await p.evaluate(()=>{const F=flyover,R=Math.PI/180,{sin,cos,atan2,asin,acos,PI,sqrt,log,max,min}=Math;let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647,gauss=()=>sqrt(-2*log(rnd()))*cos(2*PI*rnd());
  const W=window.W={t:0,yaw:137,drift:0,noise:0,tc:5,lag:0,flip:'none',acc:10,err:0,decl:F.S.decl,n:0,h:null,est:null};
  // WebCoreMotionManager.mm: rotation matrix -> alpha, beta, gamma
  const angles=M=>{let z,x,y;if(M[8]>0){z=atan2(-M[1],M[4]);x=asin(M[7]);y=atan2(-M[6],M[8])}else if(M[8]<0){z=atan2(M[1],-M[4]);x=-asin(M[7]);x+=x>=0?-PI:PI;y=atan2(M[6],-M[8])}
   else if(M[6]>0){z=atan2(-M[1],M[4]);x=asin(M[7]);y=-PI/2}else if(M[6]<0){z=atan2(M[1],-M[4]);x=-asin(M[7]);x+=x>=0?-PI:PI;y=-PI/2}else{z=atan2(M[3],M[0]);x=M[7]>0?PI/2:-PI/2;y=0}return[(z/R+360)%360,x/R,y/R]};
  // screen axes for a camera direction plus roll
  const truth=q=>{const a=q.az*R,e=q.alt*R,k=(q.roll||0)*R,r0=[cos(a),-sin(a),0],u0=[-sin(a)*sin(e),-cos(a)*sin(e),cos(e)],m=(p,s)=>[0,1,2].map(i=>p*r0[i]+s*u0[i]);return{f:[sin(a)*cos(e),cos(a)*cos(e),sin(e)],r:m(cos(k),sin(k)),u:m(-sin(k),cos(k))}};
  const dot=(p,q)=>p[0]*q[0]+p[1]*q[1]+p[2]*q[2],deg=c=>acos(max(-1,min(1,c)))/R;
  W.error=q=>{const T=truth(q),B=F.basis();return{point:deg(dot(T.f,B.f)),full:deg((dot(T.f,B.f)+dot(T.r,B.r)+dot(T.u,B.u)-1)/2)}};
  // run seconds of 60 Hz events; returns worst errors after "from" seconds
  W.run=(sec,pose,from=0)=>{let P=0,A=0,q;for(let i=0;i<sec*60;i++){const t=i/60;q=pose(t);W.yaw+=W.drift/3600;const T=truth(q),s=(q.ang||0)*R,c=cos(s),k=sin(s),x=[0,1,2].map(i=>c*T.r[i]+k*T.u[i]),y=[0,1,2].map(i=>-k*T.r[i]+c*T.u[i]),z=T.f.map(v=>-v);
    const w=W.yaw*R,tw=v=>[cos(w)*v[0]-sin(w)*v[1],sin(w)*v[0]+cos(w)*v[1],v[2]],X=tw(x),Y=tw(y),Z=tw(z),[al,be,ga]=angles([X[0],Y[0],Z[0],X[1],Y[1],Z[1],X[2],Y[2],Z[2]]);
    let h=atan2(y[0],y[1])/R;if(W.flip==='flip'&&z[2]<0)h+=180;const j=((h-(W.h??h)+540)%360+360)%360-180;W.h=(W.h??h)+(W.lag?j/(W.lag*60):j);
    const g=1/(W.tc*60);W.n+=-W.n*g+W.noise*sqrt(2*g)*gauss();const ok=W.acc>=0;
    Object.defineProperty(screen.orientation,'angle',{value:q.ang||0,configurable:true});
    F.onOri({alpha:al,beta:be,gamma:ga,webkitCompassHeading:ok?((W.h-W.decl+W.err+W.n)%360+360)%360:-1,webkitCompassAccuracy:W.acc});
    if(t>=from){const e=W.error(q);P=max(P,e.point);A=max(A,e.full)}}return{P,A,off:F.S.off,q}};
  W.read=(az,s=4)=>W.run(s,()=>({az,alt:-45}));W.up=(az,alt)=>W.run(1,t=>({az,alt:-45+(alt+45)*t}));
  W.note=()=>{F.refresh();const n=document.getElementById('note');return n.hidden?'':n.textContent};
  W.hide=()=>{for(const v of[true,false]){Object.defineProperty(document,'hidden',{value:v,configurable:true});document.dispatchEvent(new Event('visibilitychange'))}}});
 return p};
const go=async(n,lim,f,arg)=>{const p=await open(),r=await p.evaluate(f,arg);row(n,r.ok!==false&&r.A<=lim,`point ${r.P.toFixed(1)}  yaw ${r.A.toFixed(1)}  limit ${lim}${r.s?'  '+r.s:''}`);await p.context().close()};
for(const flip of['none','flip']){
 await go('clean, look up, '+flip,.5,f=>{W.flip=f;W.read(200);W.up(200,40);return W.run(20,()=>({az:200,alt:40}))},flip);
 for(const [s,d]of[[5,1],[10,2],[15,3]])await go(`10 min, noise ${s}, drift ${d}/min, ${flip}`,s*1.2+1,([f,s,d])=>{Object.assign(W,{flip:f,noise:s,drift:d});W.read(200);W.up(200,45);return W.run(600,t=>({az:200+30*Math.sin(t/9),alt:45+10*Math.sin(t/7),roll:4*Math.sin(t/3)}),1)},[flip,s,d]);
 await go('hand roll +/-20, 10 min, drift 2, '+flip,6,f=>{Object.assign(W,{flip:f,drift:2});W.read(80);W.up(80,45);return W.run(600,t=>({az:80,alt:45,roll:20*Math.sin(t*1.2)}),1)},flip);
 await go('sweep through beta 90 and zenith, '+flip,1,f=>{W.flip=f;W.read(300);return W.run(60,t=>({az:300,alt:20-65*Math.cos(t/3),roll:12*Math.sin(t)}),1)},flip);
 await go('hold zenith 5 min, drift 2, '+flip,4,f=>{Object.assign(W,{flip:f,drift:2});W.read(10);W.up(10,89);return W.run(300,t=>({az:10,alt:89,roll:3*Math.sin(t)}),1)},flip);
 await go('heading lags 1 s, turn then lift, '+flip,8,f=>{Object.assign(W,{flip:f,lag:1});W.run(1,()=>({az:0,alt:-45}));W.run(2.5,t=>({az:60*t,alt:-45}));W.read(150,2.5);W.up(150,40);return W.run(20,()=>({az:150,alt:40}))},flip);
 await go('lift while still turning, '+flip,8,f=>{Object.assign(W,{flip:f,lag:1});W.run(3,t=>({az:60*t,alt:-45}));W.up(180,40);const r=W.run(20,()=>({az:180,alt:40}));if(F0()){r.A=r.P=0;r.s='no fix, prompt shown'}return r;function F0(){return flyover.S.off==null&&/reading/.test(W.note())}},flip);
 await go('starts pointed up: prompt, then fix, '+flip,1,f=>{W.flip=f;W.run(60,()=>({az:20,alt:50}));const ok=flyover.S.off==null&&/reading/.test(W.note());W.read(20);W.up(20,50);return{...W.run(10,()=>({az:20,alt:50})),ok,s:'prompt '+ok}},flip);
 for(const ang of[90,270])await go(`portrait fix, then landscape ${ang}, ${flip}`,1,([f,ang])=>{W.flip=f;W.read(120);W.up(120,40);return W.run(60,()=>({az:120,alt:40,ang}))},[flip,ang]);
}
for(const alt of[-45,40])await go(`starts in landscape, alt ${alt}: prompt only`,0,alt=>{W.run(20,()=>({az:120,alt,ang:90}));const ok=flyover.S.off==null&&/reading/.test(W.note());return{P:0,A:0,ok,s:'prompt '+ok}},alt);
await go('accuracy invalid from the start: prompt',0,()=>{W.acc=-1;W.read(120);const ok=flyover.S.off==null&&/reading/.test(W.note());return{P:0,A:0,ok,s:'prompt '+ok}});
await go('accuracy lost after fix: drift, but warned',11,()=>{W.read(120);W.up(120,40);W.acc=-1;W.drift=2;const r=W.run(300,()=>({az:120,alt:40})),n=W.note();return{...r,ok:/weak/.test(n),s:'note "'+n.slice(0,24)+'"'}});
await go('yaw frame jumps 180 unannounced, then read',1,()=>{W.read(120);W.yaw+=180;W.read(120,8);return W.run(5,()=>({az:120,alt:-45}))});
await go('background, new yaw frame, still pointed up',1,()=>{W.read(120);W.up(120,40);W.hide();W.yaw+=140;W.run(10,()=>({az:120,alt:40}));const ok=flyover.S.off==null&&/reading/.test(W.note());W.read(120);W.up(120,40);return{...W.run(10,()=>({az:120,alt:40})),ok,s:'prompt '+ok}});
await go('Align, then Reset: back to the plain compass',1,()=>{W.read(120);W.up(120,40);const S=flyover.S;S.bias=30;S.held=0;W.run(5,()=>({az:120,alt:40}));document.getElementById('aReset').click();const r=W.run(60,()=>({az:120,alt:40}));return{...r,ok:S.bias===0,s:'bias '+S.bias}});
await go('background, noisy compass: no leftover Align state',9,()=>{W.noise=5;W.read(120);W.hide();W.yaw+=140;W.read(120);W.up(120,40);const r=W.run(60,()=>({az:120,alt:40})),S=flyover.S;return{...r,ok:S.bias===0&&S.held==null}});
await go('GPS arrives after sensor events',1,()=>{const S=flyover.S,o=S.obs;S.obs=null;S.decl=undefined;W.run(8,()=>({az:120,alt:-45}));W.up(120,40);flyover.setObs(o.la,o.lo,0,'GPS');const r=W.run(3,()=>({az:120,alt:40}));if(S.off==null){W.read(120);return{...W.run(1,()=>({az:120,alt:-45})),s:'needed a second look down'}}return r});
await go('GPS moves far, declination changes 20+',1,()=>{const S=flyover.S;flyover.setObs(47.6,-122.3,0,'last known');W.read(120);W.up(120,40);flyover.setObs(28.54,-81.38,0,'GPS');return W.run(3,()=>({az:120,alt:40}))});
// Align with real drags
const align=async(p,q)=>{await p.click('#bAlign');for(let i=0;i<40;i++){await p.waitForTimeout(40);const d=await p.evaluate(q=>{const F=flyover,f=[Math.sin(q.az*Math.PI/180)*Math.cos(q.alt*Math.PI/180),Math.cos(q.az*Math.PI/180)*Math.cos(q.alt*Math.PI/180),Math.sin(q.alt*Math.PI/180)],v=F.proj(f);return v?v[0]-innerWidth/2:F.basis().r.reduce((s,r,i)=>s+r*f[i],0)*500},q);if(Math.abs(d)<1)break;
  const x=Math.max(-150,Math.min(150,-d)),s=196-x/2;await p.mouse.move(s,400);await p.mouse.down();const g=Math.sign(x)*11;await p.mouse.move(s+x,400,{steps:Math.ceil(Math.abs(x)/40)+1});await p.mouse.up();if(Math.abs(x)<11){/* below the tap threshold: overshoot and come back */await p.mouse.move(100,400);await p.mouse.down();await p.mouse.move(100+g*3,400,{steps:3});await p.waitForTimeout(40);await p.mouse.move(100+x,400,{steps:3});await p.mouse.up()}}
 await p.click('#aDone')};
for(const [n,lim,cfg]of[['Align fixes a 15 deg compass error, 10 min',3,{err:15,drift:2}],['same, noise 8, phone lowered now and then',6,{err:15,drift:2,noise:8,tc:3}],['Align soon after a noisy fix, noise 12, 2 min',12,{noise:12,tc:20}]]){
 const p=await open();await p.evaluate(c=>{Object.assign(W,c);W.read(120);W.up(120,35);W.run(3,()=>({az:120,alt:35}))},cfg);await align(p,{az:120,alt:35});
 const r=await p.evaluate(n=>{const e0=W.error({az:120,alt:35}).full;let A=0,P=0;for(let i=0;i<(/2 min/.test(n)?2:10);i++){const r=W.run(60,()=>({az:120,alt:35}));A=Math.max(A,r.A);P=Math.max(P,r.P);if(/lowered/.test(n)){W.read(120);W.up(120,35)}}return{e0,A,P}},n);
 row(n,r.A<=lim,`point ${r.P.toFixed(1)}  yaw ${r.A.toFixed(1)}  limit ${lim}  just after Align ${r.e0.toFixed(1)}`);
 if(cfg.err&&!cfg.noise){const r=await p.evaluate(()=>{W.hide();W.yaw+=80;W.err=0;W.drift=0;W.read(120);W.up(120,35);return W.run(10,()=>({az:120,alt:35}))});row('background after Align, compass now good',r.A<=1,`point ${r.P.toFixed(1)}  yaw ${r.A.toFixed(1)}  limit 1`)}
 await p.context().close()}
{const p=await open();await p.evaluate(()=>W.run(3,()=>({az:120,alt:35})));await align(p,{az:120,alt:35});const r=await p.evaluate(()=>{W.read(120);W.up(120,35);return W.run(60,()=>({az:120,alt:35}))});row('Align before any compass fix, then read',r.A<=2,`point ${r.P.toFixed(1)}  yaw ${r.A.toFixed(1)}  limit 2`);await p.context().close()}
// A 1080p frame and a 4:3 frame share the long side, so each displayed pixel must match the cover crop
{const p=await open(),v=await p.evaluate(()=>{const o=[],c=document.getElementById('cam');for(const [W,H]of[[393,852],[852,393],[768,1024],[1024,768]])for(const [w,h]of[[1080,1920],[1920,1080],[1080,1440],[1440,1080]]){Object.assign(window,{innerWidth:W,innerHeight:H});for(const [k,x]of[['videoWidth',w],['videoHeight',h]])Object.defineProperty(c,k,{value:x,configurable:true});flyover.size();const want=Math.max(W/w,H/h)*Math.max(w,h)/2/Math.tan(flyover.S.fov*Math.PI/360);o.push([`${W}x${H} ${w}x${h}`,flyover.foc()/want])}return o});
 const w=v.filter(x=>Math.abs(x[1]-1)>.001);row('object-fit cover scale, 16 screen/stream pairs',!w.length,w.map(x=>x[0]+' x'+x[1].toFixed(2)).join(', ')||'all match');await p.context().close()}
{const p=await open(),r=await p.evaluate(()=>{W.read(120);W.up(120,40);W.drift=2;return W.run(600,()=>({az:120,alt:40,ang:90}))});console.log('info','known limit: 10 min held in landscape, drift 2/min'.padEnd(46),`yaw ${r.A.toFixed(1)}`)}
await b.close();console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0)})();
