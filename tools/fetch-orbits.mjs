// Refreshes catalog.csv and satcat.csv in a directory holding the last published copy.
//   node tools/fetch-orbits.mjs claim <dir>     records that CelesTrak is about to be queried; prints true or false
//   node tools/fetch-orbits.mjs fetch <dir> [--celestrak]
// CelesTrak allows one download of a query per 2 hours and blocks clients that keep retrying after an error. So the claim is
// published BEFORE any download (a run that dies later still counts), and the first response that is not 200 ends all CelesTrak work.
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';

export const CT='https://celestrak.org/NORAD/elements/gp.php?FORMAT=csv&GROUP=',MIRROR='https://raw.githubusercontent.com/caelo-works/tle-mirror/main/tle/';
export const COLS='OBJECT_NAME,OBJECT_ID,EPOCH,MEAN_MOTION,ECCENTRICITY,INCLINATION,RA_OF_ASC_NODE,ARG_OF_PERICENTER,MEAN_ANOMALY,EPHEMERIS_TYPE,CLASSIFICATION_TYPE,NORAD_CAT_ID,ELEMENT_SET_NO,REV_AT_EPOCH,BSTAR,MEAN_MOTION_DOT,MEAN_MOTION_DDOT'.split(',');
export const META='NORAD_CAT_ID,OPS_STATUS_CODE,OWNER,LAUNCH_DATE,LAUNCH_SITE'.split(',');
const DAY=864e5,GAP=2*36e5,MAX_MEDIAN=3,MAX_AGE=30,MIN_TOTAL=10000;
const TEXT=new Set(['OBJECT_NAME','OBJECT_ID','EPOCH','CLASSIFICATION_TYPE']);

const cells=l=>l.includes('"')?[...l.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(m=>m[1]!=null?m[1].replace(/""/g,'"'):m[2]):l.split(',');
const plain=s=>s.replace(/[",\r\n]+/g,' ').trim();            // the app splits on commas and does not unquote
function table(text,cols,what){
  const L=text.replace(/^\uFEFF/,'').trimEnd().split(/\r?\n/),H=cells(L[0]),ix=cols.map(c=>H.indexOf(c));
  if(ix.includes(-1))throw Error(`${what}: not the expected CSV (missing ${cols[ix.indexOf(-1)]})`);
  const rows=[];let bad=0;
  for(const l of L.slice(1)){const c=cells(l);c.length===H.length?rows.push(ix.map(i=>plain(c[i]))):bad++}
  return{rows,bad};
}
const num=s=>s===''?NaN:+s,epoch=r=>Date.parse(r[2]+'Z');
export const medianAge=(rows,now)=>{const e=rows.map(epoch).sort((a,b)=>a-b);return(now-e[e.length>>1])/DAY};
const wellFormed=(r,now)=>/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?$/.test(r[2])&&epoch(r)<now+2*DAY&&/^\d+$/.test(r[11])&&+r[11]>0
  &&COLS.every((c,i)=>TEXT.has(c)||Number.isFinite(num(r[i])))&&+r[3]>0&&+r[3]<20&&+r[4]>=0&&+r[4]<1&&+r[5]>=0&&+r[5]<=180;
// Same rule as load() in src/app.html: debris and high orbits are far too faint to see.
const wanted=r=>!/ DEB\b|DEBRIS|COOLANT/.test(r[0])&&+r[3]>=6.4;

export function parseCatalog(text,{what,min,now,maxMedian=MAX_MEDIAN}){
  const {rows,bad}=table(text,COLS,what),ok=rows.filter(r=>wellFormed(r,now)),broken=bad+rows.length-ok.length;
  if(ok.length<min)throw Error(`${what}: only ${ok.length} usable rows, expected at least ${min}`);
  if(broken>ok.length/100)throw Error(`${what}: ${broken} malformed rows`);
  const age=medianAge(ok,now);if(!(age<=maxMedian))throw Error(`${what}: elements are stale, median epoch ${age.toFixed(1)} days old`);
  return ok.filter(wanted);
}
async function get(url,fetchImpl){       // one attempt, never retried
  const r=await fetchImpl(url,{redirect:'manual',signal:AbortSignal.timeout(12e4),headers:{'accept-encoding':'gzip','user-agent':'satellite-orbit-refresh/1.0 (GitHub Actions; every 8 hours)'}});
  if(r.status!==200){await r.body?.cancel();throw Error(`HTTP ${r.status} from ${url}`)}
  return r.text();
}
const read=f=>fs.existsSync(f)?fs.readFileSync(f,'utf8'):null;
function write(f,s){fs.writeFileSync(f+'.tmp',s);fs.renameSync(f+'.tmp',f)}
const readState=dir=>{try{return JSON.parse(read(path.join(dir,'state.json')))||{}}catch{return{}}};

export function claim(dir,now=Date.now()){
  const st=readState(dir),last=Date.parse(st.celestrakClaimed);
  if(Math.abs(now-last)<GAP)return false;
  write(path.join(dir,'state.json'),JSON.stringify({...st,celestrakClaimed:new Date(now).toISOString()},null,1)+'\n');return true;
}

export async function refresh(dir,{celestrak=false,now=Date.now(),fetchImpl=fetch,warn=m=>console.log('::warning::'+m)}={}){
  const cat=path.join(dir,'catalog.csv'),sat=path.join(dir,'satcat.csv');
  let prev=[];const old=read(cat);
  if(old)try{prev=parseCatalog(old,{what:'previous copy',min:1,now,maxMedian:Infinity})}catch(e){warn(e.message)}
  const got=[],from=[];
  if(celestrak)for(const [g,min] of[['active',10000],['visual',100]]){
    let t;try{t=await get(CT+g,fetchImpl)}catch(e){warn(`CelesTrak ${g}: ${e.message}. No further CelesTrak requests this run.`);break}
    try{got.push(parseCatalog(t,{what:'CelesTrak '+g,min,now}));from.push('celestrak:'+g)}catch(e){warn(e.message+'. No further CelesTrak requests this run.');break}
  }
  try{got.push(parseCatalog(await get(MIRROR+'catalog.csv',fetchImpl),{what:'mirror catalog',min:20000,now}));from.push('mirror')}catch(e){warn(e.message)}
  if(!got.length)throw Error('no usable source, previous data left in place');

  const best=new Map();
  for(const r of[prev,...got].flat()){const id=+r[11],b=best.get(id);if(!b||epoch(r)>epoch(b))best.set(id,r)}
  const rows=[...best.values()].filter(r=>now-epoch(r)<MAX_AGE*DAY).sort((a,b)=>a[11]-b[11]),age=medianAge(rows,now);  // 30 days without new elements: decayed or lost
  const floor=Math.max(MIN_TOTAL,prev.length*.7);
  if(rows.length<floor)throw Error(`merged catalog has ${rows.length} rows, expected at least ${Math.ceil(floor)}; previous data left in place`);
  if(!(age<=MAX_MEDIAN))throw Error(`merged catalog median epoch is ${age.toFixed(1)} days old; previous data left in place`);

  let names=null;                        // info card only, so a failure here does not hold back fresh orbits
  try{const {rows:s,bad}=table(await get(MIRROR+'satcat.csv',fetchImpl),META,'mirror satcat'),ids=new Set(rows.map(r=>+r[11]));
    if(s.length<60000||bad>s.length/100)throw Error(`mirror satcat: ${s.length} rows, ${bad} malformed`);
    const keep=s.filter(r=>ids.has(+r[0]));if(keep.length<rows.length*.9)throw Error(`mirror satcat covers only ${keep.length} of ${rows.length} satellites`);
    names=keep}catch(e){warn(e.message+'; previous satcat kept')}

  const csv=(h,r)=>[h,...r].map(x=>x.join(',')).join('\n')+'\n';
  write(cat,csv(COLS,rows));if(names)write(sat,csv(META,names));
  write(path.join(dir,'state.json'),JSON.stringify({...readState(dir),refreshed:new Date(now).toISOString(),sources:from,satellites:rows.length,medianEpoch:new Date(now-age*DAY).toISOString()},null,1)+'\n');
  return{satellites:rows.length,named:names?.length??null,age,from};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(fs.realpathSync(process.argv[1])).href){
  const [cmd,dir,flag]=process.argv.slice(2);
  if(!dir||!['claim','fetch'].includes(cmd)){console.error('usage: fetch-orbits.mjs claim|fetch <dir> [--celestrak]');process.exit(2)}
  fs.mkdirSync(dir,{recursive:true});
  if(cmd==='claim')console.log(claim(dir));
  else try{const r=await refresh(dir,{celestrak:flag==='--celestrak'});console.log(`${r.satellites} satellites from ${r.from.join(', ')}; median epoch ${r.age.toFixed(2)} days old; ${r.named??'no new'} names`)}
  catch(e){console.log('::error::'+e.message);process.exitCode=1}
}
