const fs=require('node:fs'),{JSDOM}=require('../report_assets/node_modules/jsdom');
let source=fs.readFileSync('calculator/index.html','utf8'),dom;
for(let i=0;i<4;i++){dom=new JSDOM(source);const frame=dom.window.document.querySelector('iframe');if(!frame)break;source=frame.getAttribute('data-srcdoc')||frame.getAttribute('srcdoc');}
const doc=dom.window.document,data=JSON.parse(fs.readFileSync('calculator/data.json','utf8'));
const recommended=JSON.parse(fs.readFileSync('results/user-build-review/recommended.json','utf8')),original=JSON.parse(fs.readFileSync('data/user-planned-0-21-30.json','utf8'));
data.builds=data.builds.filter(b=>!['user_recommended','user_original'].includes(b.id));
data.builds.unshift({...recommended,id:'user_recommended',name:'Рекомендованный · 0/21/30'},{...original,id:'user_original',name:'Твой исходный · 0/21/30'});
const shallow=fs.existsSync('data/shallow-builds.json')?JSON.parse(fs.readFileSync('data/shallow-builds.json','utf8')):[];
data.builds.push(...shallow);
const script=[...doc.querySelectorAll('script')].find(s=>s.textContent.includes("const root=document.getElementById('forever-warlock-lab'),data="));
if(!script)throw Error('Calculator UI script not found');
script.textContent=script.textContent.replace(/const root=document.getElementById\('forever-warlock-lab'\),data=[\s\S]*?;\s*const \$=/,()=>"const root=document.getElementById('forever-warlock-lab'),data="+JSON.stringify(data).replace(/</g,'\\u003c')+";\nconst $=")
 .replace(/const wanted=\[[^\n]*?\];/,'const wanted='+JSON.stringify(['user_recommended','user_original',...shallow.map(b=>b.id),'new_pact','new_sl_conflag','new_destro','new_pact_conflag','published_1','published_2','published_6'])+';')
 .replace(/const labels=\{[^\n]*?\};/,"const labels="+JSON.stringify(Object.fromEntries(data.builds.map(b=>[b.id,b.name])))+';')
 .replace("if(!restoreState(window.openai?.widgetState))load(false);","$('build').value='user_recommended';$('policy').value='burst';$('prep').value='none';load(false);");
if(!script.textContent.includes('if(b.policy)'))script.textContent=script.textContent.replace("ranks={...b.ranks};base={...b.ranks};", "if(b.policy){$('policy').value=b.policy;$('prep').value='none';}ranks={...b.ranks};base={...b.ranks};");
const engine=[...doc.querySelectorAll('script')].find(s=>s.textContent.includes('function transfer('));engine.textContent=fs.readFileSync('calculator/engine.js','utf8');
for(const s of [...doc.querySelectorAll('script')])if(s!==script&&s!==engine)s.remove();
for(const e of [...doc.querySelectorAll('link[href]')])e.remove();
doc.documentElement.lang='ru';doc.documentElement.setAttribute('data-theme','dark');doc.title='Твой билд · 0/21/30 · офлайн';
let note=doc.getElementById('user-build-note');if(!note){note=doc.createElement('p');note.id='user-build-note';doc.getElementById('forever-warlock-lab').prepend(note);}
note.textContent='Выбран готовый билд 0/21/30: два очка перенесены из «Пироклазма» в «Последствия». Твой исходный вариант — второй в списке «Сборка». Все иконки и расчёты работают без интернета.';
note.style.cssText='padding:14px;border:1px solid #6b8aab;border-radius:10px;margin-bottom:16px';
if(shallow.length&&!doc.getElementById('shallow-report-link')){const a=doc.createElement('a');a.id='shallow-report-link';a.href='../results/shallow-builds/report.html';a.textContent='Сравнение шести билдов: таланты по верхам и глубокие ветки';a.style.cssText='display:block;margin:12px 0';doc.getElementById('forever-warlock-lab').prepend(a);}
const output=dom.serialize();fs.writeFileSync('calculator/recommended.html',output);fs.writeFileSync('calculator/index.html',output);
console.log('Saved offline calculator with recommended and original builds.');
