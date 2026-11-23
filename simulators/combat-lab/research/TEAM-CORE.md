# Synthetic talent evaluation core

Run from the workspace root:

```powershell
node tools/calibrate_team.cjs
node tools/run_talent_study.cjs
node tests/team.test.cjs
```

Open `results/team-v01/report.html`. To change the team, level, supported talent candidates, seed count or score weights, edit a copy of `results/team-v01/study-config.json`, then run `node tools/run_talent_study.cjs path/to/config.json`. Output replaces the last study; keep a copy if needed. Calibration is separate and need not be rerun for each study.

## Contract

`research/team-engine.cjs` exports `simulate([teamA, teamB], options)`, `template(class, spec, level, role)`, and `TALENTS`. Each team contains 1 or 2 fighters. Fighters specify class, spec (0–2), level (30/60), role (`damage`/`healer`), and supported talent ranks. Omitted ranks mean no optional supported talents; `template` explicitly supplies typical ranks. Unimplemented talent names fail rather than silently producing a zero recommendation. Most spec abilities still come from an approximate kit. Registry descriptions are assumptions, not authoritative server tooltips. The evaluator does not enforce talent tree prerequisites, point budgets or legal mixed-tree builds.

The same engine calibrates its class damage coefficients on 250 real tournament duel records, with 188 different-player records for diagnostics. It then runs four-agent scenarios. There are no measured 2v2 records in this dataset. A better duel fit cannot prove team behavior or individual talent coefficients correct. The diagnostic data were already inspected in development, so future validation needs untouched data. Calibration output includes per-class discrepancy; do not hide it behind the aggregate score.

`research/talent-evaluator.cjs` exports `evaluate`, `compare`, `delta`, and `scenarios`. `compare` adds each candidate at its maximum supported rank to a baseline with those candidates at zero, then tests every pair. The study runner also removes each candidate from the full set. To assess an equal-cost swap or two arbitrary legal builds, call `evaluate` on each build with identical rows and pass both results to `delta`. Budget legality remains the caller's responsibility. This is marginal mechanic analysis, not an automatic legal-build optimizer.

Randomness is keyed by seed, actor, tick and event channel, so changing a cast count does not consume a different global random sequence. All comparisons use paired scenarios. Differences still include causal downstream changes in targeting, control and timing. Scenario P10/P90 describes the spread of opponent/policy-group means; it is not a statistical confidence interval. Six seeds per group is an initial coarse study, not precision evidence.

## Utility and windows

Default utility spans 0–100: outcome 40, surviving team fraction 20, mean remaining health fraction 15, window time capped at 20 seconds 15, remaining mana fraction 10. A timeout counts as half an outcome; dead fighters receive zero resources, living resource-free fighters receive full resource credit. These weights encode a preference and can be changed. Raw trial components and outcomes remain in JSON for rescoring.

A window is time when the focus target is not immune and its other living teammate is controlled or school-locked. It is an opportunity proxy, not guaranteed burst, and currently treats any interrupt lock as support denial. Damage during windows, intervals, cast targets, healing targets and control events are available independently of the score. Synergy is `S(A+B)-S(A)-S(B)+S(empty)`; score saturation can create negative interactions. Inspect raw window/outcome deltas as well.

## Scope

Four actors, ally healing, focus selection, off-target control, school lock, DR, trinkets, finite pets and Soul Link transfer, mana/energy/rage/combo, casting/GCD, cooldowns, one-dimensional movement and basic immunities. Three policy profiles vary coordination, reaction and skipped decisions for both teams. Opponent class weights and modal specs come from the real player archive; healer partners are synthetic. This version does not vary equipment, even though legacy parameter defaults retain gear/skill-spread fields.

Not implemented: full spellbook, exact server talent values, obstacles/LoS, dispel taxonomy, pet targeting/resummoning, every defensive action while controlled, complete burst scheduling or legal level-60 talent trees. Pets only take Soul Link transfer; therefore Demonic Energies has no standalone value without incoming pet damage in this model. Level 60 uses the inherited 2.35 scale and selected ability gates. No tier ranking should be presented as a measured server result.

Add a talent by registering its supported rank/cost and implementing an explicit state/action effect in `make` or the event resolution path. Add a mechanism test and rerun studies. If the engine's ordinary duel behavior changes, rerun calibration before comparing new results to old ones.
