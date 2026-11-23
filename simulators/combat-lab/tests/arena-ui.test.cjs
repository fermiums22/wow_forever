const fs=require('node:fs'),assert=require('node:assert/strict'),{JSDOM}=require('../report_assets/node_modules/jsdom');
(async()=>{
 const dom=new JSDOM(fs.readFileSync(require('node:path').join(__dirname,'../calculator/arena-lab.html'),'utf8'),{runScripts:'dangerously',pretendToBeVisual:true});
 const d=dom.window.document;d.getElementById('count').value=4;
 await d.getElementById('run').onclick();
 assert.match(d.getElementById('result').textContent,/Среднее время/);assert.ok(d.querySelector('svg polyline'));assert.ok(d.getElementById('log').textContent.length>100);
 const preset=d.querySelector('#left .preset');preset.value='0';preset.onchange();assert.ok(d.querySelector('#left .ranks').value.includes('{'));
 d.querySelector('#left .level').value='60';d.querySelector('#right .level').value='60';await d.getElementById('run').onclick();assert.match(d.getElementById('result').textContent,/Среднее время/);
 d.querySelector('#left .ranks').value='{"Soul Link":-1}';await d.getElementById('run').onclick();assert.match(d.getElementById('result').textContent,/Таланты/);
 dom.window.close();console.log('Arena UI passed: series, chart, event log, presets, level 60, invalid talent rejection.');
})().catch(e=>{console.error(e);process.exitCode=1;});
