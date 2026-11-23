const fs=require('node:fs'),{JSDOM}=require('../report_assets/node_modules/jsdom');
// Keep the standalone renderer's theme CSS, but remove its iframe/host bridge
// so the diagram also works as a plain local file without the chat runtime.
let source=fs.readFileSync('calculator/cast-plan-offline.html','utf8'),doc;
for(let i=0;i<4;i++){doc=new JSDOM(source).window.document;const frame=doc.querySelector('iframe');if(!frame)break;source=frame.getAttribute('data-srcdoc')||frame.getAttribute('srcdoc');}
const fragment=fs.readFileSync('calculator/cast-plan.html','utf8');
doc.body.innerHTML=fragment;
doc.documentElement.lang='ru';doc.documentElement.setAttribute('data-theme','dark');doc.title='Схема боя · 0/21/30';
for(const s of [...doc.head.querySelectorAll('script,link')])s.remove();
const style=doc.createElement('style');style.textContent='body{max-width:1100px;margin:0 auto;padding:28px;box-sizing:border-box}#wl-cast-plan{padding:0}';doc.head.append(style);
fs.writeFileSync('calculator/cast-plan-offline.html','<!doctype html>\n'+doc.documentElement.outerHTML);
for(const file of ['calculator/index.html','calculator/recommended.html']){
 const d=new JSDOM(fs.readFileSync(file,'utf8')).window.document;
 if(!d.getElementById('cast-plan-link')){const link=d.createElement('a');link.id='cast-plan-link';link.href='cast-plan-offline.html';link.textContent='Открыть схему боя: иконки и время заклинаний';link.style.cssText='display:block;margin:12px 0';d.getElementById('forever-warlock-lab').prepend(link);fs.writeFileSync(file,'<!doctype html>\n'+d.documentElement.outerHTML);}
}
const check=new JSDOM(fs.readFileSync('calculator/cast-plan-offline.html','utf8'),{runScripts:'dangerously'});
if(check.window.document.querySelectorAll('.cp-step').length!==8)throw Error('Timeline failed to render');
if(check.window.document.querySelector('iframe,script[src],link[href]'))throw Error('Unexpected external dependency');
check.window.close();console.log('Offline diagram ready: 8 steps; linked from both calculators.');
