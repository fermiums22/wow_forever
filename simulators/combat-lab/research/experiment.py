import argparse, concurrent.futures, gzip, hashlib, json, math, pathlib, statistics, time
from .builds import candidates, validate, distribution, link, BY_NAME
from .engine import Battle, CONFIG
ROOT=pathlib.Path(__file__).resolve().parents[1]

def summarize(values):
    n=len(values);mean=statistics.fmean(values)
    half=1.96*statistics.stdev(values)/math.sqrt(n) if n>1 else 0
    return dict(mean=mean,ci95=[mean-half,mean+half],min=min(values),max=max(values),n=n)

def pet_plan(ranks):
    # One reproducible setup, not an optimized choice of pet for each enemy.
    return dict(pet='succubus',sacrifice='felhunter' if ranks.get('Demonic Pact') else None)

def group(job):
    b,scenario,execution,n=job
    plans=['pressure','burst','sustain']
    if b['ranks'].get('Demonic Sacrifice') and not b['ranks'].get('Soul Link'):plans.append('burst_sac')
    metric='20' if scenario=='free_cast' else '60'
    scores={}
    for p in plans:
        scores[p]=statistics.fmean(Battle(b['ranks'],seed=1000+i,scenario=scenario,execution=execution,policy=p,**pet_plan(b['ranks'])).run()['damage_windows'][metric] for i in range(8))
    policy=max(scores,key=scores.get)
    raw=[]
    for i in range(n):
        result=Battle(b['ranks'],seed=100000+i,scenario=scenario,execution=execution,policy=policy,**pet_plan(b['ranks'])).run()
        result.pop('log');raw.append(dict(seed=100000+i,**result))
    summary={k:summarize([x[k] for x in raw]) for k in ['damage','healing','survival','pet_damage','pet_healing','mana_spent','control','cast_time','failed_casts','errors']}
    summary['windows']={sec:summarize([x['damage_windows'][sec] for x in raw]) for sec in ['3','5','10','20','60']}
    return dict(build=b['id'],scenario=scenario,execution=execution,policy=policy,selection_metric='damage_'+metric,training_scores=scores,summary=summary,raw=raw)

SUPPORTED={'Improved Life Tap','Suppression','Improved Corruption','Grim Reach','Improved Drains','Improved Bane of Agony','Pandemic','Malevolence','Nightfall','Siphon Life','Soul Siphon','Shadow Mastery','Wrack','Demonic Embrace','Unholy Power','Fel Vitality','Demonic Energies','Demonic Sacrifice','Master Summoner','Fel Domination','Soul Link','Demonic Knowledge','Master Demonologist','Demonic Pact','Destructive Reach','Improved Shadow Bolt','Bane','Molten Skin','Cataclysm','Aftermath','Ruin','Shadowburn','Agonizing Flames','Conflagrate','Fire and Brimstone','Shadow and Flame','Incinerate'}

def search_neighbors(b,limit=40):
    """Restricted one-point search. Never trades away an unmodeled talent."""
    all_r=[]
    for donor in sorted(SUPPORTED):
        if not b['ranks'].get(donor):continue
        for receiver in sorted(SUPPORTED):
            if donor==receiver or b['ranks'].get(receiver,0)>=BY_NAME[receiver]['max']:continue
            r=b['ranks'].copy();r[donor]-=1;r[receiver]=r.get(receiver,0)+1;r={k:v for k,v in r.items() if v}
            if not validate(r):all_r.append((donor,receiver,r))
    # Deterministic sample spread across donors, rather than first alphabetical matches.
    import random
    random.Random(20261113).shuffle(all_r);all_r=all_r[:limit]
    def score(r,base,n):
        return statistics.fmean(Battle(r,seed=base+i,scenario='melee_focus',execution='ordinary',policy='pressure',**pet_plan(r)).run()['damage'] for i in range(n))
    baseline=score(b['ranks'],4000,12);trials=[]
    for donor,receiver,r in all_r:trials.append(dict(donor=donor,receiver=receiver,ranks=r,training_score=score(r,4000,12)))
    best=max(trials,key=lambda x:x['training_score'])
    differences=[]
    for i in range(100):
        seed=200000+i
        args=dict(seed=seed,scenario='melee_focus',execution='ordinary',policy='pressure')
        old=Battle(b['ranks'],**args,**pet_plan(b['ranks'])).run()['damage']
        new=Battle(best['ranks'],**args,**pet_plan(best['ranks'])).run()['damage']
        differences.append(new-old)
    return dict(parent=b['id'],objective='60s total damage in melee_focus / ordinary; not arena win rate',baseline_training=baseline,trials=trials,best=best,paired_validation_difference=summarize(differences),url=link(best['ranks']))

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--runs',type=int,default=100);ap.add_argument('--workers',type=int,default=4);ap.add_argument('--out',default='results/run-001');args=ap.parse_args()
    out=ROOT/args.out
    if (out/'summary.json').exists():raise SystemExit('Choose new --out; completed experiments are immutable')
    out.mkdir(parents=True,exist_ok=True)
    builds=candidates()
    for b in builds:
        assert not validate(b['ranks']),b
        b['distribution']=distribution(b['ranks']);b['url']=link(b['ranks'])
        b['unmodeled_talents']=[k for k in b['ranks'] if k not in SUPPORTED]
    jobs=[(b,s,e,args.runs) for b in builds for s in CONFIG['scenarios'] for e in CONFIG['execution']]
    rows=[];started=time.time()
    with gzip.open(out/'raw.jsonl.gz','wt',encoding='utf-8') as f, concurrent.futures.ProcessPoolExecutor(max_workers=args.workers) as pool:
        for i,result in enumerate(pool.map(group,jobs),1):
            raw=result.pop('raw')
            for x in raw:f.write(json.dumps(dict(build=result['build'],scenario=result['scenario'],execution=result['execution'],policy=result['policy'],**x))+'\n')
            rows.append(result)
            if i%18==0:print(f'{i}/{len(jobs)} groups, {time.time()-started:.1f}s',flush=True)
    searches=[search_neighbors(b) for b in builds if b['id'] in ['new_destro','new_pact','new_sl_conflag']]
    (out/'search.json').write_text(json.dumps(searches,ensure_ascii=False,indent=2),encoding='utf-8')
    sensitivities=[]
    for b in builds:
        if b['id'] not in ['new_destro','new_pact','new_sl_conflag','published_1','published_2']:continue
        for parameter,values in dict(spell_power=[200,400,600],pet_health=[1500,3000,4500],distance=[20,25,35],wrack_multiplier=[.7,1,1.3],latency_ms=[50,150,300]).items():
            for value in values:
                rr=[Battle(b['ranks'],seed=300000+i,scenario='melee_focus',execution='ordinary',overrides={parameter:value},**pet_plan(b['ranks'])).run() for i in range(40)]
                sensitivities.append(dict(build=b['id'],parameter=parameter,value=value,damage=summarize([x['damage'] for x in rr]),survival=summarize([x['survival'] for x in rr])))
    (out/'sensitivity.json').write_text(json.dumps(sensitivities,indent=2),encoding='utf-8')
    traces={b['id']:Battle(b['ranks'],seed=100000,scenario='melee_focus',execution='ordinary',trace=True,**pet_plan(b['ranks'])).run()['log'] for b in builds}
    (out/'traces.json').write_text(json.dumps(traces,indent=2),encoding='utf-8')
    manifest=dict(date='2026-11-13',runs_per_group=args.runs,groups=len(jobs),evaluation_runs=len(jobs)*args.runs,training_runs=sum(len(r['training_scores'])*8 for r in rows),search_validation_runs=600,sensitivity_runs=len(sensitivities)*40,elapsed_seconds=time.time()-started,model=CONFIG,files={str(p.relative_to(ROOT)):hashlib.sha256(p.read_bytes()).hexdigest() for folder in ['research','data'] for p in (ROOT/folder).glob('*.py' if folder=='research' else '*.json')})
    (out/'manifest.json').write_text(json.dumps(manifest,indent=2),encoding='utf-8')
    (out/'summary.json').write_text(json.dumps(dict(builds=builds,results=rows),ensure_ascii=False,indent=2),encoding='utf-8')
    print('Saved',out,flush=True)

if __name__=='__main__':main()
