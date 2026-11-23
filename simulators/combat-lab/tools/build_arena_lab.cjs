const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..'),read=p=>fs.readFileSync(path.join(root,p),'utf8'),data=JSON.parse(read('data/arena-training.json'));
const counts={};for(const f of Object.values(data.fighters)){if(f.spec==null)continue;const key=f.class+':'+f.spec;counts[key]??={class:f.class,spec:f.spec,n:0};counts[key].n++;}
const payload={params:JSON.parse(read('results/arena-v01/parameters.json')),calibration:JSON.parse(read('results/arena-v01/calibration.json')),presets:data.presets,distribution:Object.values(counts)};
// Keep the HTML fully local: no fetch, CDN or server required.
const html=read('calculator/arena-template.html').replace('/*ENGINE*/',()=>read('research/arena-engine.js')).replace('/*DATA*/',()=>JSON.stringify(payload).replace(/</g,'\\u003c'));
fs.writeFileSync(path.join(root,'calculator/arena-lab.html'),html);
const files=['research/arena-engine.js','data/arena-training.json','tools/calibrate_arena.cjs','results/arena-v01/parameters.json','results/arena-v01/calibration.json','calculator/arena-lab.html'];
fs.writeFileSync(path.join(root,'results/arena-v01/manifest.json'),JSON.stringify({version:'arena-0.1',files:Object.fromEntries(files.map(p=>[p,crypto.createHash('sha256').update(read(p)).digest('hex')]))},null,2));
console.log('Built calculator/arena-lab.html and reproducibility manifest.');
