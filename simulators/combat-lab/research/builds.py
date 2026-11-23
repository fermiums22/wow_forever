"""Talent validation and source-compatible calculator URLs. No guessed screenshot ranks."""
import json, pathlib, re
ROOT = pathlib.Path(__file__).resolve().parents[1]
TREE = json.loads((ROOT/'data/talents.json').read_text(encoding='utf-8'))
TALENTS = [t for tree in TREE['trees'] for t in tree['talents']]
BY_NAME = {t['en']: t for t in TALENTS}

def decode(code):
    code = code.split('v2',1)[1].split('_')[0]
    out = {}
    for tree, part in zip(TREE['trees'], code.split('-')):
        for t,n in zip(tree['talents'],part):
            if int(n): out[t['en']] = int(n)
    return out

def validate(ranks, total=51):
    errors=[]
    if sum(ranks.values()) != total: errors.append(f'Total {sum(ranks.values())}, expected {total}')
    for name,n in ranks.items():
        if name not in BY_NAME or not isinstance(n,int) or not 0<=n<=BY_NAME[name]['max']:
            errors.append(f'Invalid rank: {name}={n}')
    for tree in TREE['trees']:
        for t in tree['talents']:
            if not ranks.get(t['en'],0): continue
            lower = sum(ranks.get(x['en'],0) for x in tree['talents'] if x['row']<t['row'])
            if lower < t['reqPoints']: errors.append(f"{t['en']}: lower rows {lower} < {t['reqPoints']}")
            for dep in t['req']:
                parent=next(x for x in tree['talents'] if x['id']==dep['id'])
                if ranks.get(parent['en'],0)<dep['qty']: errors.append(f"{t['en']}: requires {parent['en']}")
    return errors

def distribution(ranks):
    return [sum(ranks.get(t['en'],0) for t in tree['talents']) for tree in TREE['trees']]

def link(ranks):
    parts=[''.join(str(ranks.get(t['en'],0)) for t in tree['talents']).rstrip('0') for tree in TREE['trees']]
    return 'https://wowcamp.fun/en/tools/talents/warlock/#wc20261103:v2'+'-'.join(parts).rstrip('-')+'_t0'

def candidates():
    text=(ROOT/'data/sources/wowcamp.txt').read_text(encoding='utf-8')
    out=[]
    for code,name in re.findall(r'data-hash="([^"]+)"[^>]*>.*?<b>(.*?)</b>',text):
        r=decode(code)
        if sum(r.values())==51:
            out.append(dict(id='published_'+str(len(out)), name=name, ranks=r, source='WowCamp 2026-11-03', status='published; not independently client-verified'))
    b={}
    arrays=[[0,0,5,2,0,0,0,0,0,0,0,0,0,0,0,0,0],
            [0,0,5,0,2,0,3,2,0,1,2,2,1,2,1,1,3,5,1],
            [2,0,5,2,3,0,0,1,0,0,0,0,0,0,0,0]]
    for tr,arr in zip(TREE['trees'],arrays):
        for t,n in zip(tr['talents'],arr):
            if n:b[t['en']]=n
    # User subsequently asked us to disregard screenshot reconstruction.
    out.insert(0,dict(id='reference_b',name='Reference 7/31/13',ranks=b,source='Initial visual transcription; user removed screenshot constraint',status='reference only; not a required user build'))
    shared={'Improved Corruption':5,'Grim Reach':2}
    demo={'Demonic Embrace':5,'Demonic Aegis':2,'Fel Vitality':3,'Demonic Sacrifice':1}
    dest={'Destructive Reach':2,'Bane':5,'Molten Skin':5,'Ruin':5,'Shadowburn':1,'Intensity':3,'Agonizing Flames':3,'Conflagrate':1,'Fire and Brimstone':3,'Shadow and Flame':5}
    out.append(dict(id='new_destro',name='Research DS/Destruction 7/11/33',ranks=shared|demo|dest,source='Research candidate; independent of screenshot',status='legal candidate; not proven optimal'))
    demo2=demo|{'Unholy Power':1,'Demonic Energies':2,'Improved Sayaad':3,'Master Summoner':2,'Fel Domination':1,'Soul Link':1,'Demonic Knowledge':3,'Improved Felhunter':1,'Master Demonologist':5,'Demonic Pact':1}
    out.append(dict(id='new_pact',name='Research Pact/Shadowburn 7/31/13',ranks=shared|demo2|{'Destructive Reach':2,'Bane':5,'Molten Skin':5,'Shadowburn':1},source='Research candidate; independent of screenshot',status='legal candidate; not proven optimal'))
    # Preserve Soul Link, add both instant finishers; drop Pact to afford instant Corruption.
    demo21=demo|{'Unholy Power':1,'Demonic Energies':2,'Improved Sayaad':3,'Master Summoner':2,'Fel Domination':1,'Soul Link':1}
    dest25={'Destructive Reach':2,'Bane':5,'Molten Skin':5,'Ruin':5,'Shadowburn':1,'Agonizing Flames':3,'Conflagrate':1,'Fire and Brimstone':3}
    out.append(dict(id='new_sl_conflag',name='Research Soul Link / Conflagrate 5/21/25',ranks={'Improved Corruption':5}|demo21|dest25,source='Research candidate',status='legal candidate; not proven optimal'))
    dest20={'Destructive Reach':2,'Bane':5,'Molten Skin':5,'Ruin':5,'Shadowburn':1,'Agonizing Flames':1,'Conflagrate':1}
    out.append(dict(id='new_pact_conflag',name='Research Pact / Conflagrate 0/31/20',ranks=demo2|dest20,source='Research candidate',status='legal candidate; Corruption has cast time'))
    return out

if __name__=='__main__':
    builds=candidates()
    for b in builds:
        b['errors']=validate(b['ranks']); b['distribution']=distribution(b['ranks']);b['url']=link(b['ranks'])
        print(b['id'],b['distribution'],b['errors'])
    (ROOT/'data/builds.json').write_text(json.dumps(builds,ensure_ascii=False,indent=2),encoding='utf-8')
