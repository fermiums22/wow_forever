# Duel scenario experiment v0.1

Run: `node tools/run_duels.cjs`. Tests: `node tests/duel.test.cjs`.

27,000 runs: 9 saved builds × 5 abstract opponents × 3 strength scales × 200 seeds (731003–731202). Horizon 120 seconds. Player baseline: 5500 HP, 400 spell power, 3000 pet HP. Enemy health, damage and healing multiplied by 0.8, 1.0 or 1.2. These variations are sensitivity scenarios, not confidence intervals or equipment tiers.

`results.json`: outcomes and conditional victory-time median/P10/P90. `runs.jsonl`: every outcome. `traces/`: representative baseline action traces. `manifest.json`: input and implementation hashes.

Opponent mechanics, sources, version claims and assumptions are in `data/duel-profiles.json`. This is a stateful scenario extension of the provisional damage model, not a validated player-class emulator. It implements finite target HP, finite healing mana, healing casts which suspend enemy damage, immunity, stun and one player trinket, abstract burst retreat, finite rage regeneration, damage-breaking succubus control and termination on death. Player GCD/casts/channels/cooldowns/school locks remain in the original engine.

Major omissions: Fear and Death Coil usage, Spell Lock, engineering, full rogue opener/resets, enemy trinkets, warrior healing reduction, shaman totems, accurate positioning, class resources and enemy ability rotations. Spell coefficients and pet damage remain provisional. No arena teammate. Do not interpret outcome counts as live PvP win rates or a tier list.

Preparation is explicit per row: Pact builds sacrifice Felhunter and summon succubus before combat; the tested DS/Destruction builds sacrifice succubus; others keep succubus. Burst policy is selected for builds with Conflagrate, pressure otherwise. These are specific build-plus-policy tests, not optimal play for every build. In particular a sacrifice build could perform differently retaining its demon.

The calculator page remains the prior pressure model. This duel experiment is runnable locally by CLI; it has not silently replaced calculator metrics.
