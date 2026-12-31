const fs=require('fs');process.chdir('/home/claude/t');
const D='/home/claude/data/';
const gm=require('geomagnetism');const m=gm.model(new Date('2027-07-01'),{allowOutOfBoundsModel:true});
let grid=[];for(let la=-85;la<=85;la+=5)for(let lo=-180;lo<180;lo+=5)grid.push(Math.round(m.point([la,lo]).decl*10));
console.error('sample decl',m.point([40.7,-74]).decl,'n',grid.length);
const st=JSON.parse(fs.readFileSync('node_modules/d3-celestial/data/stars.6.json')).features,nm=JSON.parse(fs.readFileSync('node_modules/d3-celestial/data/starnames.json'));
const stars=st.filter(s=>s.properties.mag<=3.3).map(s=>[+((s.geometry.coordinates[0]+360)%360).toFixed(2),+s.geometry.coordinates[1].toFixed(2),+s.properties.mag.toFixed(1),s.properties.mag<=2.1?((nm[s.id]||{}).name||''):'']);
console.error('stars',stars.length,stars.filter(s=>s[3]).map(s=>s[3]).join());
const mag=JSON.parse(fs.readFileSync(D+'stdmag.json'));
const L=fs.readFileSync(D+'catalog.csv','utf8').trim().split('\n').slice(1);
// 8.4 with no radar size is only a placeholder. CelesTrak's "visual" group lists objects people do see, so nothing in it may be called faint.
const cut=f=>fs.readFileSync(D+f,'utf8').trim().split(/\r?\n/).slice(1).map(l=>l.split(','));
const vis=new Set(cut('visual.csv').map(c=>+c[11])),noRcs=new Set(cut('satcat.csv').filter(c=>!c[13]).map(c=>+c[2]));
for(const [id,name] of L.map(l=>l.split(',')).map(c=>[+c[11],c[0]])){if(mag[id]===8.4&&noRcs.has(id)&&/^(YAOGAN|GAOFEN|SHIYAN|SHIJIAN|COSMOS|USA )/.test(name))mag[id]=5.5;if(vis.has(id))mag[id]=Math.min(4.5,mag[id]??4.5)}
let out=[],prev=0;
for(const [id,name] of L.map(l=>l.split(',')).map(c=>[+c[11],c[0]]).sort((a,b)=>a[0]-b[0])){
 if(/^(STARLINK|ONEWEB|KUIPER|QIANFAN|HULIANWANG|SPACEMOBILE|BLUEWALKER)| DEB/.test(name)||mag[id]==null)continue;
 out.push((id-prev).toString(36)+(mag[id]>=9?'':'.'+Math.round(Math.max(-2,mag[id])*10+20).toString(36)));prev=id;}
const mags=out.join(',');console.error('mags',out.length,mags.length);
console.error('quoted rows',L.filter(l=>l.includes('"')).length,'cols',new Set(L.map(l=>l.split(',').length)));
fs.writeFileSync(require('path').join(__dirname,'../src/data.js'),'const DECL='+JSON.stringify(grid)+';\nconst STARS='+JSON.stringify(stars)+';\nconst MAGS="'+mags+'";\n');
