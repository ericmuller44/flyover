// Draws the home-screen icons (icon-512.png, icon-192.png, apple-touch-icon.png). Run: node tools/genicon.js
// Star trails around a pole and one satellite crossing them, like the start screen, but with few, thick arcs so it reads at 60 px.
const {chromium}=require('playwright'),path=require('path'),fs=require('fs'),root=path.join(__dirname,'..');
const CX=352,CY=352,rad=Math.PI/180,pt=(r,a)=>`${(CX+r*Math.cos(a*rad)).toFixed(1)} ${(CY+r*Math.sin(a*rad)).toFixed(1)}`;
// radius, start angle, sweep, colour, opacity, width
const ARCS=[[52,140,215,'#f6efe9',.95,17],[122,15,120,'#ffc4aa',.8,17],[122,185,95,'#f6efe9',.8,17],[196,80,85,'#f6efe9',.66,18],[196,268,62,'#f6efe9',.66,18],
 [274,118,50,'#ffc4aa',.55,19],[274,284,30,'#f6efe9',.5,19],[356,190,40,'#f6efe9',.42,20],[440,200,40,'#ffc4aa',.34,20]];
const arcs=ARCS.map(([r,a,s,c,o,w])=>`<path d="M${pt(r,a)}A${r} ${r} 0 ${s>180?1:0} 1 ${pt(r,a+s)}" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}"/>`).join('');
const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="100%" height="100%" style="display:block"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="40" y1="420" x2="400" y2="112"><stop offset="0" stop-color="#ff7352" stop-opacity="0"/><stop offset=".45" stop-color="#ff7352"/><stop offset="1" stop-color="#ff7352"/></linearGradient></defs>
<rect width="512" height="512" fill="#0c0a0b"/><g fill="none" stroke-linecap="round">${arcs}
<path d="M40 420Q180 200 400 112" stroke="#0c0a0b" stroke-width="72"/><path d="M40 420Q180 200 400 112" stroke="url(#g)" stroke-width="34"/></g>
<circle cx="400" cy="112" r="50" fill="#0c0a0b"/><circle cx="400" cy="112" r="33" fill="#fff"/></svg>`;
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROMIUM||'/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'});
 for(const [f,n] of [['icon-512.png',512],['icon-192.png',192],['apple-touch-icon.png',180]]){const p=await b.newPage({viewport:{width:n,height:n}});
  await p.setContent(`<body style="margin:0;background:#0c0a0b">${svg}`);await p.screenshot({path:path.join(root,f)});await p.close()}
 // Contact sheet at real home-screen sizes, on light and dark, for eyeballing
 const u='data:image/png;base64,'+fs.readFileSync(path.join(root,'apple-touch-icon.png')).toString('base64'),p=await b.newPage({viewport:{width:640,height:220}});
 await p.setContent(`<body style="margin:0;display:flex">${['#e9eef5','#20242c'].map(c=>`<div style="background:${c};width:320px;height:220px;display:flex;gap:20px;align-items:center;justify-content:center">${[180,60,29].map(s=>`<img src="${u}" width="${s}" style="border-radius:22%">`).join('')}</div>`).join('')}`);
 fs.mkdirSync(root+'/shots',{recursive:true});await p.screenshot({path:root+'/shots/icon.png'});await b.close()})();
