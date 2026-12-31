const fs=require('fs'),path=require('path');
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>{const p=path.join(d,e.name);return e.isDirectory()?(/node_modules|\.next|\.git/.test(e.name)?[]:walk(p)):/\.(tsx|ts)$/.test(e.name)?[p]:[]});
const skip=/super-admin|platform-staff|api\/cron|\/types\//;
const jsx=/>\s*([A-Z][A-Za-z][A-Za-z ,.'’\-]{2,})\s*</g;
const attr=/\b(?:placeholder|title|alt|aria-label)="([A-Z][^"]{2,})"/g;
const byArea={};let skipped=0,kept=0,files=0;
for(const f of walk('src')){
  const rel=f.replace(/\\/g,'/');
  const t=fs.readFileSync(f,'utf8');
  const n=(t.match(jsx)||[]).length+(t.match(attr)||[]).length;
  if(!n)continue;
  if(skip.test(rel)){skipped+=n;continue}
  kept+=n;files++;
  const area=rel.split('/').slice(0,4).join('/');
  byArea[area]=(byArea[area]||0)+n;
}
console.log('Internal (skipped):',skipped,'| User-facing:',kept,'in',files,'files');
Object.entries(byArea).sort((a,b)=>b[1]-a[1]).slice(0,25).forEach(([a,n])=>console.log(String(n).padStart(5),a));
