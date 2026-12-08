# Token Launch Radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/seed949/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/seed949/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Pre-token protocols, ranked by what a token would be worth if the protocol's
record stayed as it is — built for the [make.fun bounty
"Build the best token launch radar"](https://make.fun/bounty/token-radar-01)
(`token-radar-01`).

## The model (radar-2)

One function scores every row, from the sealed snapshot's own figures only —
no protocol name is special-cased, no network is used:

```
benchmark(category) = median(mcap_usd / tvl_usd) over live protocols in the
                      same category (≥ 3 live, else the global median),
                      clamped to [0.05, 2.0]
base                = tvl_usd × benchmark(category)
growthMult          = 1 + (clamp(change_7d, −60, 120) / 100) × 0.5
maturityMult        = 0.6 + min(age ?? 365, 1095) / 1095 × 0.4
chainMult           = 1 + min(max(chains − 1, 0), 4) × 0.03
implied             = max(1, round(base × growthMult × maturityMult × chainMult))
```

- **Board: 226 rows** — all 40 watchlist protocols, plus 186 rankable
  pre-token protocols below the $50M floor, by TVL. Rank 1 is Steakhouse
  Financial at $520,715,622 of implied value.
- **Live view: 24 protocols** with real market caps, kept apart from the
  ranking and used as the benchmark source.
- **Farm plans:** 6 concrete steps per row — action, cost and time — derived
  from each protocol's own category, chains, TVL and age.
- **The dashboard recomputes every row** from the figures it shows and checks
  the board's number: with full-precision benchmarks the recomputation
  matches the board exactly on all 226 rows.

See [METHODOLOGY.md](METHODOLOGY.md) for the full write-up: benchmark table
per category, top 10 with the breakdown, and the validation results.

## Run it

Node 22.18+ (the grader runs Node 22.23.4), standard library only:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

That writes `out/board.json`, `out/data.js`, `out/dashboard/`,
`out/screenshots/` and `out/dossier.json`. Run it twice: both runs write
byte-identical output.

## Layout

- `main.ts` — entry program: reads the snapshot, builds the board, writes
  the outputs and the dossier.
- `lib/model.ts` — the radar-2 model: snapshot parsing, benchmarks, implied
  value, farm plans, the board check.
- `dashboard/` — the static page: `index.html`, `app.css`, `app.js`. No
  framework, no network; it reads `data.js` beside it.
- `screenshots/` — the three dossier screenshots: the board, a protocol's
  detail view, a filtered view.
- `vendor/makefun-board.ts` — the kit's dossier library (`buildDossier`).

## License

MIT — see [LICENSE](LICENSE).
