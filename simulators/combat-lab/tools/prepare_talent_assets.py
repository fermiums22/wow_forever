"""Prepare offline icons and Russian paraphrases of pinned talent descriptions."""
import base64, hashlib, json, mimetypes, pathlib, urllib.request
ROOT = pathlib.Path(__file__).resolve().parents[1]
read = lambda p: json.loads(p.read_text(encoding='utf-8'))
tree = read(ROOT/'data/talents.json')['trees']
source = {t['name']: t for tr in read(ROOT/'vendor/wow-forever-sim/ui/core/talents/trees/warlock.json') for t in tr['talents']}
translations = read(ROOT/'data/talent-descriptions-ru.json')
icons = {p.stem: p for p in (ROOT/'vendor/wow-forever-sim/assets/img').rglob('*') if p.is_file()}
cache = ROOT/'data/talent-icons'
cache.mkdir(exist_ok=True)
result = {}
for tr in tree:
    for t in tr['talents']:
        name = t['en']
        assert name in translations, name
        p = icons.get(t['icon'])
        origin = str(p.relative_to(ROOT)).replace('\\','/') if p else ''
        if not p:
            p = cache/(t['icon']+'.jpg')
            origin = 'https://wow.zamimg.com/images/wow/icons/large/'+t['icon']+'.jpg'
            if not p.exists():
                req = urllib.request.Request(origin, headers={'User-Agent':'Mozilla/5.0'})
                p.write_bytes(urllib.request.urlopen(req, timeout=30).read())
        blob = p.read_bytes()
        assert blob.startswith((b'\xff\xd8',b'\x89PNG',b'RIFF')), p
        values = source[name]['ranks']
        if name == 'Shadow and Flame':
            values = [[4*i,20,4*i,20,20*i,20*i] for i in range(1,6)]
        descriptions = [translations[name].format(*v) for v in values]
        assert len(descriptions) == t['max'], name
        result[name] = dict(icon='data:'+mimetypes.guess_type(p)[0]+';base64,'+base64.b64encode(blob).decode(), descriptions=descriptions,
                            iconSource=origin, sha256=hashlib.sha256(blob).hexdigest())
(ROOT/'data/talent-display.json').write_text(json.dumps(result,ensure_ascii=False),encoding='utf-8')
print('Prepared',len(result),'offline icons and Russian descriptions')
