"""Measure player-to-player exchanges. Pass archive/live Logs folders, oldest first."""
import argparse
import csv
import hashlib
import io
import json
import statistics
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HARRY = "Player-6940-00EAF185"
DAMAGE = {"SPELL_DAMAGE", "SPELL_PERIODIC_DAMAGE", "RANGE_DAMAGE", "SWING_DAMAGE", "DAMAGE_SHIELD"}
BG = {30, 489, 529, 2997}
BASE = {"duel": "melee_focus", "world": "caster_interrupt", "bg": "bg_three_targets"}


def measure(files, clips):
    # The published six inferred losses have auditable evidence; do not infer duel wins.
    duels = defaultdict(list)
    for clip in clips.glob("duel-*.txt"):
        lines = clip.read_bytes().splitlines()
        duels[lines[0].split()[0]].append((lines[0].split()[1], lines[-1].split()[1]))
    encounters = defaultdict(list)
    sources = {}
    spells = Counter()
    pets = defaultdict(Counter)
    for name, path in sorted(files.items()):
        with path.open("rb") as stream:
            raw = stream.read(path.stat().st_size)
        sources[name] = hashlib.sha256(raw).hexdigest()
        group = None
        zone = None
        for line in io.BytesIO(raw):
            if b"  ZONE_CHANGE," in line:
                zone = int(line.split(b"ZONE_CHANGE,", 1)[1].split(b",")[0])
                group = None
                continue
            if HARRY.encode() not in line or b"  " not in line:
                continue
            stamp, event = line.rstrip().split(b"  ", 1)
            if event.partition(b",")[0].decode() not in DAMAGE:
                continue
            a = next(csv.reader([event.decode("utf8")]))
            start = 9 if a[0] == "SWING_DAMAGE" else 12
            if len(a)>start+1 and a[1].startswith("Pet-") and a[start]==a[1] and a[start+1]==HARRY and a[5].startswith("Player-") and int(a[7],16)&64:
                pet_id = a[1].split("-")[-2]
                if zone in BG or zone in (0,1):
                    pets["bg" if zone in BG else "outdoor"][pet_id] += 1
            outgoing = a[1] == HARRY
            other = 5 if outgoing else 1
            if not (outgoing or a[5] == HARRY) or not a[other].startswith("Player-") or not int(a[other+2],16) & 64:
                continue
            start = 9 if a[0] == "SWING_DAMAGE" else 12
            # This client writes 19 advanced fields, followed by amount, rawAmount, overkill.
            if len(a) < start+22 or not a[start+1].startswith(("0000", "Player-", "Creature-", "Pet-")):
                continue
            amount = max(0, int(a[start+19]) - max(0, int(a[start+21])))
            day, clock = stamp.split()
            duel = any(lo <= clock <= hi for lo,hi in duels.get(day, []))
            mode = "duel" if duel else "bg" if zone in BG else "world" if zone in (0,1) else None
            if not mode:
                continue
            time = datetime.strptime(stamp.decode(), "%m/%d/%Y %H:%M:%S.%f").timestamp()
            if group is None or group["mode"] != mode or time-group["end"] > 25:
                group = dict(mode=mode, start=time, end=time, incoming=0, outgoing=0, hits=0, targets=set(), hp=[])
                encounters[mode].append(group)
            group["end"] = time
            group["hits"] += 1
            if a[start] == HARRY:
                group["hp"].append(int(a[start+3]))
            if outgoing:
                group["targets"].add(a[5])
                group["outgoing"] += amount
                spells[a[10] if start == 12 else "Ближний бой"] += amount
            else:
                group["incoming"] += amount
    profiles = {}
    for mode, groups in encounters.items():
        valid = [g for g in groups if g["hits"] >= 4 and g["end"]-g["start"] >= 5]
        seconds = [g["end"]-g["start"] for g in valid]
        dps = [g["incoming"]/t for g,t in zip(valid, seconds)]
        hp = [statistics.median(g["hp"]) for g in valid if g["hp"]]
        profiles[mode] = dict(base=BASE[mode], encounters=len(valid), horizon=round(min(60,statistics.median(seconds))),
                              incoming_dps=round(statistics.median(dps),1), high_dps=round(statistics.quantiles(dps,n=4)[2],1),
                              targets=max(1,min(3,round(statistics.median([len(g["targets"]) for g in valid])))),
                              observed_hp=round(statistics.median(hp)))
    return dict(sources=sources, profiles=profiles, pet_events={k:dict(v) for k,v in pets.items()}, direct_damage_by_spell=dict(spells.most_common(12)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folders", type=Path, nargs="+")
    args = parser.parse_args()
    files = {f.name:f for folder in args.folders for f in folder.glob("WoWCombatLog-*.txt")}
    data = measure(files, ROOT.parents[1]/"recordings/2026-12-10-pvp")
    (ROOT/"data/harry-pvp.json").write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n", encoding="utf8")
    print(data["profiles"])
