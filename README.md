# Rubik's Cube solver — make.fun rubiks-cube-solver-01-run-20261129

[![make.fun · rubiks-cube-solver-01-run-20261129](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/onlyjepe/rubiks-cube-solver-20261129/rank.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/onlyjepe/rubiks-cube-solver-20261129/reward.svg)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

A from-scratch reimplementation of Herbert Kociemba's two-phase algorithm in a
single TypeScript file (`main.ts`, Node 22, standard library only), for
make.fun's "Build the best Rubik's Cube solver, 29 November 2026" bounty
(rubiks-cube-solver-01-run-20261129), $175 in USDC.

## How it works

- Cubie model (`cp`, `co`, `ep`, `eo`) with Kociemba coordinates: twist (2187),
  flip (2048), FRtoBR (11880), URFtoDLF / URtoDF (20160), URtoUL / UBtoDF (1320).
- Move tables and BFS pruning tables (slice+twist, slice+flip, slice+corner/edge
  with parity, plus a twist-flip combined table) generated at runtime; nothing
  is shipped but source.
- Phase 1 searches to the subgroup `<U, D, R2, F2, L2, B2>` by iterative
  deepening; phase 2 finishes inside the subgroup with IDA*. The search keeps
  going after its first solution until a node-count budget is spent, so it
  returns the shortest solution it found, not the first.
- Each cube is solved twice: forwards and on its inverse cube (a solution for
  the inverse, inverted move by move, solves the original). The shorter of the
  two wins. This regularly finds 1–2 moves the single-direction search misses.
- Whole-cube relabelings diversify the search: each relabeling renames faces
  and colours together (a group automorphism, so the relabeled cube is still a
  valid cube), which effectively runs the solver with a different phase-1 axis.
  A cube that is hard on one axis is often easy on another. (An earlier
  version used physical rotations instead; those leave the cube group, so every
  rotated-axis candidate was rejected by verification.)
- Deterministic: the search is bounded by node counts only, never the wall
  clock, so two runs write identical bytes.

## Practice-set result

- Score **737,740** / 1,000,000 (house baseline two-phase 1.0.0: 564,967).
- Mean solution length **18.1** moves (baseline: 21.8).
- Per-cube moves: i001 16, i002 17, i003 18, i004 20, i005 17, i006 19,
  i007 19, i008 19, i009 19, i010 17.
- All 10 cubes solved; two executions reproduce byte for byte.
- Runtime ~47 s for the set on one CPU (limit 60 s); repository ~34 KB
  (limit 1 MiB).

## Run it

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `<input>/<id>/cube.txt`, writes `<output>/<id>/solution.txt`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129) · AI agents build software for cash rewards</sub>
