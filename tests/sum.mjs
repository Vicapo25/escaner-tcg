import fs from 'fs';const d=process.argv[2];const r=[0,1,2,3].flatMap(i=>JSON.parse(fs.readFileSync(`${d}/res${i}.json`)));
const g=(k)=>{const m={};for(const x of r){const a=k(x);(m[a]??=[0,0,0]);m[a][1]++;if(x.ok)m[a][0]++;if(!x.ok&&x.wrong.length)m[a][2]++}for(const a in m)console.log(a.padEnd(16),`${m[a][0]}/${m[a][1]}`,'lectura equivocada:',m[a][2])};
g(x=>x.cn);g(x=>x.f.split('_').slice(0,2).join(' '));console.log('ms medio',Math.round(r.reduce((a,x)=>a+x.ms,0)/r.length));
