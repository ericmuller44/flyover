// Builds /index.html from src/. Run: node tools/build.js
const fs=require('fs'),path=require('path'),r=path.join(__dirname,'..'),rd=f=>fs.readFileSync(path.join(r,'src',f),'utf8');
const note='/* satellite.js 6.0.2, MIT License, (c) Shashwat Kandadai, UCSC. Star data: d3-celestial, BSD-3, (c) Olaf Frohn. Orbits: CelesTrak. */\n';
fs.writeFileSync(path.join(r,'index.html'),rd('app.html').replace('/*LIB*/',()=>note+rd('satellite.min.js').replace(/\/\/# source.*$/m,'')).replace('/*DATA*/',()=>rd('data.js')));
console.log('built index.html');
