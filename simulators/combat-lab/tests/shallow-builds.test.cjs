const fs=require('node:fs'),assert=require('node:assert/strict');require('../calculator/engine.js');
const d=require('../calculator/data.json'),bs=require('../data/shallow-builds.json'),report=require('../results/shallow-builds/comparison.json');
for(const b of bs)assert.deepEqual(WowLab.valid(b.ranks,d.trees,51),[],b.id);
const top=bs.find(b=>b.id==='shallow_all');for(const tr of d.trees)for(const t of tr.talents)if(top.ranks[t.en])assert.ok(t.row<=1);
const r=WowLab.one(top.ranks,d.config,{scenario:'free_cast',execution:'ideal',policy:'pressure',preparation:'none',stats:{}},1);assert.ok(r.by.Immolate>0,'No-Conflagrate builds must still use Immolate');
assert.equal(report.totalRuns,12000);assert.equal(report.rows.length,120);assert.ok(report.rows.every(r=>Number.isFinite(r.damage)&&r.survival<=60));
const {JSDOM}=require('../report_assets/node_modules/jsdom');const dom=new JSDOM(fs.readFileSync('calculator/index.html','utf8'),{runScripts:'dangerously'}),doc=dom.window.document,select=doc.getElementById('wl-build');
for(const b of bs){select.value=b.id;select.dispatchEvent(new dom.window.Event('change'));assert.equal(doc.getElementById('wl-error').textContent,'');assert.ok(doc.getElementById('wl-points').textContent.includes(b.distribution.join(' / ')));assert.equal(doc.getElementById('wl-policy').value,b.policy);}
dom.window.close();console.log('Six legal builds verified; upper-row restriction, rotation fix, 12,000 runs and offline selector passed.');
