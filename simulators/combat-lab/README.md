# Forever Warlock PvP research

New: [2×2 talent impact report](results/team-v01/report.html) and [team core/API guide](research/TEAM-CORE.md). Four-agent simulations compare individual talents, pairs and removal from a complete set on matched scenarios. The report includes opportunity windows, a configurable synthetic utility score, scenario dependence and real-duel calibration discrepancies. The initial study is Warlock + Priest at level 60 over 162 weighted synthetic scenarios. This is a supported-mechanic evaluator, not a complete legal-build optimizer; it currently has 14 explicit talent effects and rejects unsupported talent names. Reproduce with `node tools/calibrate_team.cjs`, then `node tools/run_talent_study.cjs`. Checks: `node tests/team.test.cjs`.

Approximate symmetric duel sandbox (2026-11-16): open [calculator/arena-lab.html](calculator/arena-lab.html) directly in a browser. Choose any of nine classes, a spec, level 30 or 60, or one of 36 tournament build presets. Run seeded batches, inspect HP curves and action logs, and download results. Everything runs locally. The earlier warlock calculator is preserved.

The new engine is `research/arena-engine.js`. It models resource expenditure, casts/GCD, cooldowns, healing, interrupts, control/DR/trinkets, range, armor, absorbs and finite pets. It uses approximate spec kits, with eight individually implemented talent effects listed in the UI; other talent ranks are retained but do not individually affect combat. Equipment and execution vary by seed. Level 60 currently scales health/mana/damage by 2.35 and enables selected abilities; it is not a validated talent-complete or team-arena forecast. There is no terrain/line of sight.

Training data: registered spec templates from the community tournament archive, not later finalist builds. Player-disjoint split: 2,761 training matches, 188 diagnostic matches; 1,498 cross-split matches are excluded. Calibration uses a deterministic subset of up to 600 training matches. Administrative, unresolved, unknown-spec and later-round entries are filtered; source noise remains. Build presets can use video-verified ranks without leaking them into training. The original records remain in `results/forever-open-2026`.

Reproduce from the normalized tournament data:

```powershell
& .venv/bin/python.exe tools/prepare_arena_training.py
node tools/calibrate_arena.cjs
node tools/build_arena_lab.cjs
node tests/arena.test.cjs
node tests/arena-ui.test.cjs
```

Results and SHA-256 manifest: `results/arena-v01`. Diagnostic Brier error is approximately 0.326 before fitting and 0.316 after fitting (smaller is better), versus 0.249 for a constant probability baseline. Thus fitting improves this simulator slightly but does not establish useful predictive accuracy. The diagnostic split has been inspected during development; future prediction claims require an untouched external sample. Outcomes alone cannot identify correct action timing or distinguish gear, player skill and mechanics.

Local reproducible research prototype, dated 2026-11-13. This is **not yet a validated PvP simulator**. Open `report.html` for findings, exact legal talent allocations, conditional experiments, source audit and limitations.

The interactive in-conversation calculator is now `calculator/warlock-lab.html` (an HTML fragment, rendered by the conversation). It edits all 52 talents and runs browser-local seedable simulations without network requests. This is a separate v0.2 JS implementation, not a replay of Python run-001. Engineering and Mining are recorded in the UI; engineering devices are not implemented and do not grant invented bonuses. `report.html` is not generated yet.

Rebuild and verify the calculator:

```powershell
python tools/build_calculator.py
node tests/calculator.test.cjs
node tests/calculator-ui.test.cjs
```

The last command uses the local `jsdom` dependency under `report_assets`. UI checks cover legal allocation edits, presets, invalid prerequisites, clearing stale results, recalculation and logs. No visual browser QA is claimed: the browser access host was unavailable.

## Run

Python 3.10+; simulation uses only the standard library:

```powershell
python -m unittest discover -s tests -v
python -m research.builds
node tools/check_calculator_links.cjs
python -m research.experiment --runs 100 --workers 4 --out results/run-002
python tools/render_report.py --run results/run-002
```

Use a new experiment folder for each completed run. Results include raw per-seed observations in gzip JSONL, confidence intervals, selected policies, training and evaluation seeds, search candidates, sensitivity sweeps, example action logs, model configuration and SHA-256 hashes. Confidence intervals quantify Monte Carlo sampling uncertainty only, not model correctness. Seeds are paired across candidates, but changing action sequences changes random draw consumption; this is not a counter-based common-random-number engine.

Optional offline charts use Plotly bundled from the npm registry:

```powershell
npm.cmd install --prefix report_assets plotly.js-dist-min --ignore-scripts --no-audit --no-fund
```

## Structure

- `research/mechanics.py`: clocks, finite Soul Link transfer, sacrifice/summon compatibility, DR scaffolding, Wrack tick progress.
- `research/engine.py`: 50 ms pressure laboratory. Enemies are stochastic pressure profiles, not implemented WoW classes. It intentionally does not output win rates.
- `data/model.json`: spell parameters and explicitly provisional assumptions. The older source's coefficients are not certified current-client data.
- `data/audit.json`: evidence quality, source versions, unresolved scope.
- `data/talents.json`: downloaded WowCamp talent structure and dependency graph.
- `data/builds.json`: legal 51-point candidates and calculator URLs. Screenshot matching was withdrawn by the user.
- `data/sources/`: archived web sources and provenance manifest.
- `vendor/wow-forever-sim/`: pinned upstream checkout, read-only during this research. No upstream code was modified or executed.
- `tests/`: regression checks on key invariants and supplied hotfix examples.
- `results/run-001/`: first frozen experiment; **not arena match results**.

## Interpretation limits

The model uses mean base damage rather than spell damage ranges, simplified hit/resistance, live recalculation of DoTs, fixed exogenous pressure and an abstract off-target Seduction that halves that pressure. It does not know which class is attacking. Pet attack damage and health are input assumptions. Seduction DR is a configurable hypothesis. Initial preparation is free and explicit: a summoned pet, Soul Link if talented, and for Pact builds a sacrificed Felhunter plus a Succubus. This gives those builds a preparation advantage that must be tested in actual BG respawn and world-PvP situations.

`virtual_6000_damage_time` means crossing a damage threshold on the primary dummy, not killing a real opponent; no healer or defensives act on that target. Survival is right-censored at 60 seconds. Short-window damage is cumulative from combat start, not a search for maximum rolling burst. No scored result establishes the best arena comp, real class matchup, BG objective effectiveness or universal build.

The optimizer searches a deterministic sample of legal one-point neighbors, freezes unmodeled talents and optimizes one disclosed stress metric. A better score may exploit the laboratory (e.g. remove range at fixed 20 yards). Do not automatically adopt its output.

## Evidence and attribution

Official Blizzard notes override earlier descriptions. Live Wago DB2 downloads returned 403; browser host was unavailable. Calculator links were verified offline using the original downloaded decoder, not by claiming to have opened them visually.

Spell constants and audit comparisons reference the MIT-licensed [gunba fork](https://github.com/gunba/wow-forever-sim), descended from [wowsims/classic](https://github.com/wowsims/classic). The complete upstream license is retained in `vendor/wow-forever-sim/LICENSE`. Talent definitions and names belong to their respective authors and Blizzard; provenance is retained. No account access or game automation is involved.
