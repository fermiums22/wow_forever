const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {JSDOM,VirtualConsole}=require('../report_assets/node_modules/jsdom');
const errors=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(String(e)));
const source=fs.readFileSync(path.join(__dirname,'../calculator/warlock-lab.html'),'utf8');
const dom=new JSDOM('<!doctype html><html><body>'+source+'</body></html>',{runScripts:'dangerously',virtualConsole:vc});
const d=dom.window.document,$=s=>d.querySelector(s),pause=ms=>new Promise(r=>setTimeout(r,ms));
const change=el=>el.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
const remove=el=>el.dispatchEvent(new dom.window.MouseEvent('contextmenu',{bubbles:true,cancelable:true}));
(async()=>{
 await pause(600);assert.equal(errors.length,0,errors.join('\n'));
 assert.equal(d.querySelectorAll('[data-name]').length,52);
 assert.equal(d.querySelectorAll('.wl-talent img').length,52);
 for(const img of d.querySelectorAll('.wl-talent img'))assert.match(img.src,/^data:image\//);
 const grimRow=d.querySelector('[data-name="Grim Reach"]').closest('.wl-talent');
 assert.match(grimRow.querySelector('button').dataset.tooltip,/20%/);
 grimRow.querySelector('button').focus();
 assert.equal($('#wl-inspect').hidden,false);
 assert.match($('#wl-inspect-text').textContent,/Дальность заклинаний колдовства/);
 assert.match($('#wl-inspect-text').textContent,/ранг 2\/2/);
 assert.match($('#wl-points').textContent,/7 \/ 31 \/ 13/);
 assert.equal(d.querySelectorAll('#wl-stats .card').length,3);
 let old=$('#wl-stats').textContent;
 const previousTable=$('#wl-damage').innerHTML;
 $('#wl-sp').value='700';change($('#wl-sp'));assert.equal($('#wl-stats').textContent,old);
 assert.equal($('#wl-damage').innerHTML,previousTable);
 assert.equal($('#forever-warlock-lab').dataset.stale,'true');
 await pause(600);assert.notEqual($('#wl-stats').textContent,old);
 assert.equal($('#forever-warlock-lab').dataset.stale,'false');
 // Remove one unrequired filler, then add a modeled point; totals and rerun update.
 let donor=d.querySelector('[data-name="Grim Reach"]');remove(donor);
 assert.match(grimRow.querySelector('button').dataset.tooltip,/Сейчас:.*10%/);
 assert.match(grimRow.querySelector('button').dataset.tooltip,/Следующий ранг:.*20%/);
 assert.match($('#wl-inspect-text').textContent,/ранг 1\/2/);
 await pause(400);assert.match($('#wl-error').textContent,/ровно/);
 let receiver=d.querySelector('[data-name="Unholy Power"]');receiver.click();
 await pause(600);assert.equal($('#wl-error').textContent,'');assert.equal(d.querySelectorAll('#wl-stats .card').length,3);
 // Illegal removal cannot silently invalidate higher tiers.
 let pactPrereq=d.querySelector('[data-name="Soul Link"]');remove(pactPrereq);
 assert.notEqual($('#wl-error').textContent,'');assert.equal(pactPrereq.closest('.wl-talent').dataset.rank,'1');
 const data=JSON.parse(fs.readFileSync(path.join(__dirname,'../calculator/data.json'),'utf8'));
 for(const tr of data.trees)for(const t of tr.talents){
  const row=d.getElementById('wl-row-'+t.id);
  assert.equal(row.style.gridRow,String(t.row+1));assert.equal(row.style.gridColumn,String(t.col+1));
 }
 assert.equal(d.querySelectorAll('[data-edge]').length,data.trees.flatMap(tr=>tr.talents).reduce((n,t)=>n+t.req.length,0));
 // The same actions work without a right mouse button.
 $('#wl-remove').checked=true;receiver.click();assert.equal(receiver.closest('.wl-talent').dataset.rank,'1');
 $('#wl-remove').checked=false;receiver.click();assert.equal(receiver.closest('.wl-talent').dataset.rank,'2');
 receiver.click();assert.notEqual($('#wl-error').textContent,'');assert.equal(receiver.closest('.wl-talent').dataset.rank,'2');
 $('#wl-build').value='new_destro';change($('#wl-build'));await pause(600);
 assert.equal($('#wl-error').textContent,'');
 assert.match($('#wl-points').textContent,/7 \/ 11 \/ 33/);assert.equal(d.querySelectorAll('#wl-stats .card').length,3);
 assert.ok($('#wl-log').textContent.includes('Начало'));
 assert.equal(errors.length,0,errors.join('\n'));
 $('#wl-build').value='harry_best';change($('#wl-build'));await pause(600);
 const profiles=require('../data/harry-pvp.json').profiles;
 const winner=require('../results/harry-pvp.json').winner;
 assert.ok($('#wl-points').textContent.includes(winner.distribution.join(' / ')));
 assert.equal($('#wl-scenario').value,'harry_bg_incoming_dps');
 assert.equal($('#wl-prep').value,'none');
 assert.equal($('#wl-error').textContent,'');
 assert.ok($('#wl-stats').textContent.includes('≤'+profiles.bg.horizon));
 $('#wl-scenario').value='harry_duel_high_dps';change($('#wl-scenario'));await pause(600);
 assert.equal($('#wl-error').textContent,'');
 assert.ok($('#wl-stats').textContent.includes('≤'+profiles.duel.horizon));
 console.log('UI passed: 52 talents, initial run, SP recalculation, edited allocation, invalid prerequisites, preset switch and action log.');
 dom.window.close();
})().catch(e=>{console.error(e);dom.window.close();process.exitCode=1;});
