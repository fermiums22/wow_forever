"""Approximate tournament fixtures; no claim of reconstructed historical equipment."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'results/forever-open-2026'
OUT = ROOT / 'data/arena-training.json'
players = json.loads((SRC / 'players.json').read_text(encoding='utf-8'))
matches = json.loads((SRC / 'matches.json').read_text(encoding='utf-8'))
spec_names = json.loads((SRC / 'talent-trees.json').read_text(encoding='utf-8'))

def bucket(name):
    return int(hashlib.sha256(name.casefold().encode()).hexdigest()[:8], 16) % 5

fighters = {}
for p in players:
    if p['spec'] is None:
        continue
    spec = spec_names[p['class']]['tabs'].index(p['spec'])
    fighters[p['id']] = {'id': p['id'], 'name': p['name'], 'class': p['class'], 'spec': spec,
                        'level': 30, 'points': p['reported_tree_points'],
                        'split': 'test' if bucket(p['name']) == 0 else 'train',
                        'build_source': 'registered spec; approximate spec policy, equipment and unmodeled ranks'}
    # Keep qualifier input independent of later finalist video selections.
    # Archived ftal has uncertain stage: retain only as optional UI presets, not training truth.

splits = {'train': [], 'test': [], 'cross_split': []}
excluded = {'administrative': 0, 'unresolved_or_tie': 0, 'unknown_spec': 0, 'post_swiss_round': 0}
for m in matches:
    if m['administrative_notes']:
        excluded['administrative'] += 1
        continue
    if m['status'] != 'decided':
        excluded['unresolved_or_tie'] += 1
        continue
    if m['round'] > 6:
        excluded['post_swiss_round'] += 1
        continue
    a, b = fighters.get(m['player_a']), fighters.get(m['player_b'])
    if not a or not b:
        excluded['unknown_spec'] += 1
        continue
    group = a['split'] if a['split'] == b['split'] else 'cross_split'
    splits[group].append({'id': m['id'], 'a': a['id'], 'b': b['id'], 'winner': 0 if m['winner'] == a['id'] else 1})

train_players = {p for m in splits['train'] for p in (m['a'], m['b'])}
test_players = {p for m in splits['test'] for p in (m['a'], m['b'])}
assert not train_players & test_players
presets = []
for p in players:
    if p['talent_ranks']:
        observed = next((x for x in p.get('video_observations', []) if x.get('all_node_ranks_verified')), None)
        ranks = observed['selected_talent_ranks'] if observed else {t['name']: t['rank'] for t in p['talent_ranks']}
        presets.append({'name': p['name'], 'class': p['class'], 'spec': spec_names[p['class']]['tabs'].index(p['spec']),
                        'level': 30, 'ranks': ranks, 'points': p['reported_tree_points'],
                        'source': 'video' if observed else 'archive_approximate'})

payload = {'version': 'arena-0.1', 'fighters': fighters, 'splits': splits, 'presets': presets,
           'audit': {'excluded': excluded, 'counts': {k: len(v) for k, v in splits.items()},
                     'player_disjoint_holdout': True, 'split': 'SHA256(name) mod 5 == 0: test; cross-split matches excluded from fitting and final test',
                     'remaining_noise': 'Administrative annotations incomplete; gear and execution unknown; use for approximate calibration only.',
                     'source': 'results/forever-open-2026, community-derived tournament archive'}}
OUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
print(json.dumps(payload['audit'], ensure_ascii=False, indent=2))
