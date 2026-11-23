import concurrent.futures, hashlib, json, pathlib, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
DEST = ROOT / 'data' / 'sources'
URLS = {
 'gunba_readme':'https://raw.githubusercontent.com/gunba/wow-forever-sim/forever/README.md',
 'gunba_tree':'https://api.github.com/repos/gunba/wow-forever-sim/git/trees/forever?recursive=1',
 'gunba_commit':'https://api.github.com/repos/gunba/wow-forever-sim/commits/forever',
 'wowcamp':'https://wowcamp.fun/en/tools/talents/warlock/',
 'metammo':'https://metammo.com/wow-forever/talents/warlock',
 'icyveins':'https://www.icy-veins.com/wow-forever/warlock-talent-calculator',
 'dpsforever':'https://dpsforever.com/warlock',
 'wowforeversim':'https://wowforeversim.com/',
 'skillcapped':'https://www.skill-capped.com/wowarticles/forever/guides/demonology-warlock-pvp-guide/talents/',
 'mobalytics':'https://mobalytics.gg/wow-forever/classes/destruction-warlock-pvp-guide',
}
def fetch(item):
 name,url=item
 row=dict(name=name,url=url,retrieved_date='2026-11-13')
 try:
  req=urllib.request.Request(url,headers={'User-Agent':'WoW-PvP-Research/0.1'})
  with urllib.request.urlopen(req,timeout=30) as r: data=r.read(); row['http_status']=r.status
  (DEST/(name+'.txt')).write_bytes(data)
  row.update(bytes=len(data),sha256=hashlib.sha256(data).hexdigest())
 except Exception as e: row['error']=str(e)
 return row
if __name__=='__main__':
 DEST.mkdir(parents=True,exist_ok=True)
 with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex: rows=list(ex.map(fetch,URLS.items()))
 (DEST/'manifest.json').write_text(json.dumps(rows,indent=2),encoding='utf-8')
 for r in rows: print(r['name'],r.get('bytes',r.get('error')))
