"""Normalize archived public tournament data, retaining source and stage uncertainty."""
import collections
import html
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / 'data/sources/forever-open-2026'
OUT = ROOT / 'results/forever-open-2026'
OUT.mkdir(exist_ok=True)

def read(name):
    return json.loads((SRC / name).read_text(encoding='utf-8'))

def write(name, value):
    (OUT / name).write_text(json.dumps(value, ensure_ascii=False, indent=2), encoding='utf-8')

o = read('data-open.js.json')
trees = read('data-summary.js.json')['trees']
players = []
for i, p in enumerate(o['players']):
    ranks = o['ftal'].get(str(i))
    nodes = {str(n['id']): n for n in trees[p[1]]['nodes']}
    talents = []
    totals = [0, 0, 0]
    if ranks:
        for key, rank in ranks.items():
            node = nodes[key]
            assert 0 < rank <= node['max'], (p[0], key, rank)
            totals[node['tab']] += rank
            talents.append({'node_id': int(key), 'name': node['name'], 'tree': trees[p[1]]['tabs'][node['tab']], 'rank': rank, 'max_rank': node['max']})
        assert sum(totals) == 26, p[0]
    players.append({'id': i, 'name': p[0], 'class': p[1], 'race': p[2], 'pod': p[3],
                    'reported_wins': p[4], 'reported_losses': p[5], 'reported_ties': p[6],
                    'qualifier_status_code': p[8], 'spec': trees[p[1]]['tabs'][p[9]] if p[9] >= 0 else None,
                    'reported_tree_points': p[10] or None, 'class_rank': p[11],
                    'talent_ranks': talents or None, 'rank_tree_points': totals if ranks else None,
                    'talent_source': 'Life on Azeroth beta data-open.js ftal' if ranks else None,
                    'talent_stage_verified': False,
                    'talent_note': 'Archive finalist ranks; do not assume these equal the active finals build.' if ranks else 'Exact individual ranks not present in this archive.'})

notes = collections.defaultdict(set)
pod_count = 0
for f in SRC.glob('tracker-pod-*.json'):
    pod = json.loads(f.read_text(encoding='utf-8'))
    pod_count += 1
    for key, games in pod['players'].items():
        for g in games:
            if g.get('opp'):
                pair = tuple(sorted((key.casefold(), g['opp']['key'].casefold())))
                if g.get('note'):
                    notes[(g['round'], pair)].add(g['note'])

games = []
cells = collections.Counter()
for n, (rd, a, b, result) in enumerate(o['games']):
    assert a != b and 0 <= a < len(players) and 0 <= b < len(players)
    assert result in (-2, -1, 0, 1)
    pair = tuple(sorted(((players[a]['name'] + ' foreverpvp').casefold(), (players[b]['name'] + ' foreverpvp').casefold())))
    flags = sorted(notes.get((rd, pair), []))
    winner = [a, b][result] if result >= 0 else None
    games.append({'id': n, 'round': rd, 'player_a': a, 'player_b': b, 'winner': winner,
                  'status': 'decided' if result >= 0 else 'tie' if result == -1 else 'unresolved_in_archive',
                  'administrative_notes': flags, 'administrative_status_complete': False,
                  'stage': 'qualifier_or_playoff_unresolved',
                  'source': 'Life on Azeroth beta data-open.js games',
                  'usable_for_mechanics_training': False})
    if result >= 0 and players[a]['class'] != players[b]['class']:
        loser = b if winner == a else a
        cells[players[winner]['class'] + '>' + players[loser]['class']] += 1

assert dict(cells) == o['cells'], 'Cross-class matchup matrix does not reproduce archive'
class_rates = []
for cls, (w, l) in o['rec'].items():
    cw = sum(v for k, v in cells.items() if k.split('>')[0] == cls)
    cl = sum(v for k, v in cells.items() if k.split('>')[1] == cls)
    assert (w, l) == (cw, cl), cls
    class_rates.append({'class': cls, 'wins': w, 'losses': l, 'win_rate': w/(w+l), 'scope': 'decided cross-class archive games, administrative outcomes not fully removed'})
class_rates.sort(key=lambda x: -x['win_rate'])

finals = []
for m in o['fin']['m']:
    assert m[3] is not None and m[4] is not None
    finals.append({'bracket': m[0], 'round': m[1], 'number': m[2], 'a': players[m[3]]['name'],
                   'b': players[m[4]]['name'], 'status_code': m[5], 'winner_side': m[6],
                   'duel_winner_sides': m[7], 'score': [m[7].count(0), m[7].count(1)],
                   'best_of': m[8], 'updated_at': m[11], 'source': 'Life on Azeroth beta data-open.js fin'})

coverage = {'archive_date': o['at'], 'collection_date': '2026-11-16',
            'announced_entrants': o['entrants'], 'player_records': len(players),
            'with_spec_and_point_split': sum(p['spec'] is not None for p in players),
            'with_exact_archived_ranks': sum(p['talent_ranks'] is not None for p in players),
            'games_by_status': dict(collections.Counter(g['status'] for g in games)),
            'games_with_administrative_notes': sum(bool(g['administrative_notes']) for g in games),
            'pod_archives_downloaded': pod_count, 'pod_archives_expected': 54,
            'finals_series': len(finals), 'matrix_reproduced_exactly': True,
            'official_raw_export_obtained': False,
            'provenance': 'Community archive and community tracker; official Raider.IO rules and bracket read separately. Direct Raider.IO downloads returned HTTP 403.',
            'training_ready': False,
            'gaps': ['Exact qualifier talent ranks for all entrants unavailable in downloaded archive.',
                     'Finalist archived ranks require stage verification against POV/inspection recordings.',
                     '1,700 announced entrants versus 1,714 archive rows is unresolved; preserve both counts.',
                     'Round numbers include playoffs; do not label every row as Swiss round 1–6.',
                     'Missing pods 49–54 returned HTTP 502; absence of a note does not prove a played duel.',
                     'No combat event logs, match-time gear, actions or calibrated level-30 spell parameters.',
                     'Level-30 duels cannot identify unobserved level-60 talents or team arena interactions.']}

# A second community presentation is a consistency check, not independent evidence.
tracker = read('tracker-finals.json')['brackets'][0]
tracker_matches = []
for side in ('upper', 'lower'):
    for rd in tracker[side]:
        tracker_matches.extend(m for m in rd if m.get('a') and m.get('b') and not m.get('bye'))
disagreements = []
for m in finals:
    candidates = [x for x in tracker_matches if {x['a']['name'], x['b']['name']} == {m['a'], m['b']} and x.get('updatedAt') == m['updated_at']]
    if len(candidates) != 1:
        disagreements.append({'match': m, 'issue': 'No unique counterpart by participants and timestamp'})
        continue
    t = candidates[0]
    score = t['score'] if t['a']['name'] == m['a'] else t['score'][::-1]
    if score != m['score']:
        disagreements.append({'match': m, 'tracker_score': score})
coverage['finals_tracker_disagreements'] = len(disagreements)
write('source-disagreements.json', disagreements)
evidence_path = OUT / 'video-evidence.json'
if evidence_path.exists():
    evidence = json.loads(evidence_path.read_text(encoding='utf-8'))
    coverage['video_tree_totals_verified_players'] = evidence['unique_players_with_visual_tree_totals']
    coverage['video_full_rank_transcriptions'] = evidence['complete_rank_transcriptions']
    for p in players:
        p['video_observations'] = []
        for observation in evidence['observations']:
            for observed in observation['players']:
                if observed['name'] == p['name']:
                    p['video_observations'].append({**observed, 'seconds': observation['seconds'], 'url': observation['url'], 'frame': observation['frame']})
write('video-sources.json', [
    {'url': 'https://www.youtube.com/watch?v=HsSshS3h6wM', 'description': 'Grand final dual POV compilation', 'watched': False, 'access': 'Web fetch throttled', 'discovery_source': 'https://wowforever.info/the-forever-open'},
    {'url': 'https://www.youtube.com/watch?v=7yF5xPmHgYE&t=36300s', 'description': 'Kragar Duels broadcast, grand final at 10:05:00', 'watched': False, 'selected_frames_visually_reviewed': evidence_path.exists(), 'access': 'Metadata and selected original frames downloaded successfully with yt-dlp and ffmpeg; whole video not watched', 'discovery_source': 'https://wowforeverclub.com/events/forever-open/finalists/'}])
write('players.json', players)
write('matches.json', games)
write('finals.json', finals)
write('class-statistics.json', class_rates)
write('coverage.json', coverage)
write('talent-trees.json', trees)

def esc(x):
    return html.escape(str(x))

rows = ''.join(f'<tr><td>{esc(r["class"])}</td><td>{r["wins"]}</td><td>{r["losses"]}</td><td>{r["win_rate"]:.2%}</td></tr>' for r in class_rates)
builds = ''
for p in players:
    if not p['talent_ranks']:
        continue
    talents = ', '.join(f'{esc(t["name"])} {t["rank"]}/{t["max_rank"]}' for t in p['talent_ranks'])
    builds += f'<details><summary>{esc(p["name"])} — {esc(p["class"])} — {esc(p["rank_tree_points"])}</summary><p>{talents}</p></details>'
report = '''<!doctype html><html lang="ru"><meta charset="utf-8"><title>The Forever Open — исследование данных</title>
<style>body{font:17px/1.6 system-ui;max-width:1000px;margin:45px auto;padding:0 24px;color:#172234;background:#fafafa}table{border-collapse:collapse;width:100%}td,th{padding:8px;border-bottom:1px solid #ddd;text-align:left}summary{cursor:pointer;padding:10px}details{border-bottom:1px solid #ddd}a{color:#175db2}</style>
<h1>The Forever Open: данные для проверки симулятора</h1>
<p><a href="video-evidence.html">Проверка по видео: кадры, таймкоды и расхождение в билде Cdewx</a>. Архивные ранги ниже сохранены без подмены; подтверждённые видео-наблюдения записаны отдельно.</p>
<p>Срез исследования: 16 ноября 2026. Турнир 17–18 октября, персонажи Орды 30 уровня. Источник официальных правил и результатов — <a href="https://raider.io/events/the-forever-open/brackets/finals">Raider.IO</a>. Машиночитаемый набор ниже извлечён из <a href="https://lifeonazeroth.com/beta/#open">общественного архива Life on Azeroth</a> и дополнен <a href="https://www.foreveropen.dev/">Forever Open Tracker</a>; это не официальный экспорт организаторов.</p>
<h2>Что означают проценты</h2><p>Победы среди решённых межклассовых матчей архива, без зеркальных встреч и ничьих. Матрица пересчитана по отдельным матчам и точно совпала с опубликованной. Административные результаты ещё не полностью исключены. Эти числа описывают турнирную выборку, а не силу класса при одинаковых вещах и уровне игры.</p>
<table><tr><th>Класс</th><th>Победы</th><th>Поражения</th><th>Доля побед</th></tr>''' + rows + '''</table>
<p>В гранд-финале Warlockguy победил Neepzen 3:1. Это два чернокнижника. Третье и четвёртое места — шаманы Cdewx и Oddwaffletv. Рейтинг классов отбора не равен местам игроков в финале.</p>
<h2>Покрытие</h2><pre>''' + esc(json.dumps(coverage, ensure_ascii=False, indent=2)) + '''</pre>
<h2>Все 36 финалистов: архивные ранги талантов</h2><p>Точные ранги в архиве не доказывают, что игрок использовал их в конкретной финальной дуэли. Заявленные распределения и вычисленные суммы сохранены отдельно. Свежий арсенал нельзя подставлять вместо исторического билда.</p>''' + builds + '''
<h2>Условия воспроизведения турнира</h2><p><a href="https://raider.io/events/the-forever-open/finals-format-rules">Правила финала</a>: начало с 20 ярдов, запрет жертвы демоном до дуэли, особые правила первого действия скрытных классов и воинов, до 20 ярости у воина перед стартом, минута подготовки между дуэлями без ожидания откатов. Верхняя сетка — Bo3, нижняя — Bo1, её финал — Bo3, гранд-финал — Bo5. Ограничения вещей, расходников и sudden death нужно воспроизвести отдельно.</p>
<h2>Переход к симулятору</h2><p>Текущий results/duel-v01 использует абстрактных противников и фиксированные параметры персонажа. В нём отсутствуют существенные механики контроля, классов, экипировки и позиционирования. Его результаты не являются PvP-валидацией.</p>
<ol><li>Восстановить исторические таланты, вещи, расходы ресурсов и последовательности действий по POV, сохраняя таймкоды и неизвестные поля.</li><li>Реализовать проверяемые механики уровня 30 и правила турнира. Калибровать отдельные повреждения, лечение, контроль и время действий; не вводить коэффициенты победы класса.</li><li>Разделить обучение и проверку по игрокам и сериям. Заранее зафиксировать отложенную выборку; сравнивать длительность, урон, лечение, контроль и исходы с базовыми прогнозами.</li><li>Для уровня 60 независимо задать ранги заклинаний, таланты, экипировку, формат арены и действия союзников. Выдать сценарные прогнозы и чувствительность к неизвестным параметрам. Проверить их на новых боях уровня 60.</li></ol>
<p>Пока набор годится для исследования исходов и подготовки валидации; он не готов для обучения поведения и не обосновывает прогноз арены 60 уровня.</p>
<h2>Файлы</h2><p><a href="players.json">Все игроки и таланты</a> · <a href="matches.json">Матчи</a> · <a href="finals.json">Финальная сетка</a> · <a href="coverage.json">Покрытие и пробелы</a> · <a href="class-statistics.json">Статистика классов</a></p></html>'''
(OUT / 'report.html').write_text(report, encoding='utf-8')
print(json.dumps(coverage, ensure_ascii=False, indent=2))
print(json.dumps(class_rates, indent=2))
