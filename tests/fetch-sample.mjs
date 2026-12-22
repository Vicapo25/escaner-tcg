import fs from 'fs'; const dir=process.argv[2]; fs.mkdirSync(dir,{recursive:true});
const pick={en:['me06','me05','me02.5','sv10.5b','sv10.5w','sv08.5','sv03.5','swsh12.5','swsh7','sm12','sm9','xy12','bw11'],es:['me06','me04','sv10.5w','sv10.5b','sv08','swsh9','sm10'],ja:['SV9','SV9a','SV8a','SV8','SV7','SV6a','SV2a','S12a']};
let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647; const out=[];
for(const l in pick){const ix=JSON.parse(fs.readFileSync(new URL(`../docs/data/index-${l}.json`,import.meta.url)));
 for(const id of pick[l]){const s=ix.sets.find(s=>s.id===id);if(!s||!s.i){console.log('sin imagen',l,id);continue}
  const n=l==='en'?3:4;for(let k=0;k<n;k++){const i=k===0?s.c.findIndex(c=>+c[0]===s.o+Math.ceil(rnd()*8)):Math.floor(rnd()*s.c.length);const c=s.c[i<0?0:i];if(c[2]===0||!/^\d+$/.test(c[0]))continue;out.push({l,set:id,a:s.a,o:s.o,id:c[0],n:c[1],u:`${s.i}/${c[0]}/high.webp`,f:`${l}_${id}_${c[0]}.webp`})}}}
await Promise.all(out.map(async c=>{const r=await fetch(c.u);if(!r.ok){c.f=null;return}fs.writeFileSync(dir+'/'+c.f,Buffer.from(await r.arrayBuffer()))}));
const ok=out.filter(c=>c.f);fs.writeFileSync(dir+'/sample.json',JSON.stringify(ok));console.log(ok.length,'imágenes');
