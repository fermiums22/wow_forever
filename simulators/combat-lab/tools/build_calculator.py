import base64,json,pathlib,sys,re
ROOT=pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from research.builds import candidates,TREE,validate
from research.engine import CONFIG
from research.experiment import SUPPORTED
builds=candidates()
personal=json.loads((ROOT/'data/harry-pvp.json').read_text(encoding='utf-8'))
winner=json.loads((ROOT/'results/harry-pvp.json').read_text(encoding='utf-8'))['winner']
original=json.loads((ROOT/'data/user-planned-0-21-30.json').read_text(encoding='utf-8'))
builds.extend([{**winner, 'id':'harry_best', 'name':'Harry · '+ '/'.join(map(str,winner['distribution']))},
               {**original, 'id':'harry_original', 'name':'Harry · исходный 0/21/30'}])
for mode, profile in personal['profiles'].items():
    for pressure in ('incoming_dps','high_dps'):
        CONFIG['scenarios'][f'harry_{mode}_{pressure}']={
            **CONFIG['scenarios'][profile['base']], 'targets':profile['targets'],
            'incoming_dps':profile[pressure], 'horizon':profile['horizon'],
            'base_health':round(profile['observed_hp']-CONFIG['assumptions']['stamina']*.3*original['ranks']['Demonic Embrace'])}
assert all(not validate(b['ranks']) for b in builds)
data=dict(trees=TREE['trees'],builds=builds,config=CONFIG,supported=sorted(SUPPORTED))
data['talentInfo']=json.loads((ROOT/'data/talent-display.json').read_text(encoding='utf-8'))
data['backgrounds']=['data:image/jpeg;base64,'+base64.b64encode((ROOT/'data/tree-backgrounds'/f'{name}.jpg').read_bytes()).decode() for name in ['affliction','demonology','destruction']]
template=(ROOT/'calculator/panel.template.html').read_text(encoding='utf-8')
# Adapt the actual talent-button styles from Forevercraft, scoped to this app.
# Source snapshot: data/sources/forevercraft-site.css
source_css=(ROOT/'data/sources/forevercraft-site.css').read_text(encoding='utf-8')
talent_css='\n'.join('#forever-warlock-lab '+m.group(1).replace(',',',#forever-warlock-lab ')+'{'+m.group(2)+'}' for m in re.finditer(r'([^{}]+)\{([^{}]*)\}',source_css) if m.group(1).strip().startswith('.tal') and not m.group(1).strip().startswith(('.tal-ghost','.tal-flag')))
template=template.replace('/*FOREVERCRAFT_STYLES*/',talent_css)
html=template.replace('/*ENGINE*/',(ROOT/'calculator/engine.js').read_text(encoding='utf-8')).replace('/*DATA*/',json.dumps(data,ensure_ascii=False).replace('</','<\\/'))
(ROOT/'calculator/warlock-lab.html').write_text(html,encoding='utf-8')
(ROOT/'calculator/data.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
print('Built inline calculator:',len(html.encode('utf-8')),'bytes')
