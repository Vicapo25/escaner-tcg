// Genera docs/data/index-{en,es,ja}.json desde TCGdex (gratis, sin clave).
// Uso: node tools/build-index.mjs   — la app además descarga sola los sets que falten.
import fs from 'fs';
const API='https://api.tcgdex.net/v2', out=new URL('../docs/data/',import.meta.url);
const get=async(u,n=4)=>{for(let i=0;;i++){try{const r=await fetch(u);if(r.status===404)return null;if(!r.ok)throw Error(r.status);return await r.json()}catch(e){if(i>=n)throw Error(u+' '+e.message);await new Promise(s=>setTimeout(s,400*2**i))}}};
for(const lang of ['en','es','ja']){
  const list=await get(`${API}/${lang}/sets`), q=[...list.keys()], sets=[], skip=[];
  await Promise.all(Array.from({length:12},async()=>{for(let i;(i=q.shift())!==undefined;){
    const s=await get(`${API}/${lang}/sets/${encodeURIComponent(list[i].id)}`);
    if(!s||!s.cards?.length||s.serie?.id==='tcgp'){skip.push([list[i].id,list[i].cardCount.total]);continue}   // vacíos y Pocket (digital)
    const img=s.cards.find(c=>c.image)?.image;
    sets.push({id:s.id,n:s.name,a:s.abbreviation?.official||'',o:s.cardCount?.official||0,t:list[i].cardCount.total,d:s.releaseDate||'',
      i:img?img.slice(0,img.lastIndexOf('/')):'',c:s.cards.map(c=>c.image||!img?[c.localId,c.name]:[c.localId,c.name,0])});
  }}));
  sets.sort((a,b)=>b.d.localeCompare(a.d));
  fs.writeFileSync(new URL(`index-${lang}.json`,out),JSON.stringify({v:1,at:new Date().toISOString().slice(0,10),sets,skip}));
  console.log(lang,sets.length,'sets',sets.reduce((a,s)=>a+s.c.length,0),'cartas; con imagen',sets.filter(s=>s.i).length);
}
