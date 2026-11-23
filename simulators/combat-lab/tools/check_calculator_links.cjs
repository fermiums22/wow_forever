// Execute only the downloaded calculator's pure decoding/validation functions
// in an isolated vm, without DOM/network/process access.
const fs=require('node:fs'), vm=require('node:vm'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const source=fs.readFileSync(path.join(root,'data/sources/wowcamp_calc.js'),'utf8');
const tree=JSON.parse(fs.readFileSync(path.join(root,'data/talents.json'),'utf8'));
const builds=JSON.parse(fs.readFileSync(path.join(root,'data/builds.json'),'utf8'));
const idx={};tree.trees.forEach((t,ti)=>t.talents.forEach((x,xi)=>idx[x.id]={ti,xi,x}));
const names=['ranksOf','pointsAbove','canAdd','normalize','decode'];
let functions=names.map(n=>{
 const start=source.indexOf('  function '+n+'(');
 let end=source.indexOf('\n  function ',start+10);
 if(n==='decode')end=source.indexOf('  /* ---- render ---- */',start);
 return source.slice(start,end);
}).join('\n');
let results=[];
for(const b of builds){
 const ctx=vm.createContext({T:tree,idx,MAX_POINTS:51,talented:0,VERSION_PREFIX:'wc20261103:',PREV_PREFIX:'wc20261015:',ABC:'abcdefghjkmnpqrstvwxyz',migrationNotice:'',tr:(a,b)=>b,code:b.url.split('#')[1]});
 const ids=vm.runInContext(functions+'\ndecode(code)',ctx,{timeout:1000});
 const decoded={};ids.forEach(id=>{let name=idx[id].x.en;decoded[name]=(decoded[name]||0)+1;});
 const ok=ids.length===51 && Object.entries(b.ranks).every(([n,r])=>decoded[n]===r) && Object.keys(b.ranks).length===Object.keys(decoded).length;
 if(!ok)throw Error('Mismatch: '+b.id);
 results.push({build:b.id,points:ids.length,verified:true,method:'Downloaded WowCamp decode() + normalize() executed offline; browser UI not verified',url:b.url});
}
fs.mkdirSync(path.join(root,'results'),{recursive:true});
fs.writeFileSync(path.join(root,'results/calculator-verification.json'),JSON.stringify(results,null,2));
console.log(`${results.length} calculator links decoded to exactly the expected 51 ranks using original calculator code.`);
