# Token Launch Radar — Methodology (model radar-2)

Snapshot: `DefiLlama https://api.llama.fi/protocols, fetched 2026-11-14T01:18:33.201Z` — as of **2026-11-14**, floor **$50,000,000**,
**758** protocols in the snapshot, **40** on the watchlist.
Board: **226** rows (40 watchlist + 186 early), live view: **24** protocols.
All figures below come from the snapshot alone; no protocol name is special-cased and no network is used.

## What "pre-token" means

A protocol is pre-token when its DefiLlama record carries **no market cap, no CoinGecko id and no symbol**
— it *records* no token, never a claim that it has none. A protocol is rankable when it is pre-token, its
category is not `CEX`, and its name does not end in a version marker (`\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$`).
The board holds every watchlist slug, plus rankable protocols below the floor by TVL (up to 260; 186 available here).
Live-token protocols (not pre-token, category not `CEX`) are kept apart and shown with the market's own
market cap, never with a modelled value.

## The model

For each ranked protocol, the same function scores every row:

- `benchmark(category)` = median of `mcap_usd / tvl_usd` over live protocols (not pre-token,
  `mcap_usd > 0`, `tvl_usd > 0`) in the same category. A category needs at least **3**
  live protocols; below that the global median over all live protocols is used. Clamped to
  **[0.05, 2]**. Global median (raw): **0.2138**
  from **128** live protocols with a market cap and TVL.
- `base = tvl_usd × benchmark(category)`
- `growthPct = clamp(change_7d ?? 0, -60, 120)`;
  `growthMult = 1 + (growthPct / 100) × 0.5`
- `age` = days from `listed_at` to `as_of` (null when `listed_at` is null);
  `maturityMult = 0.6 + min(age ?? 365, 1095) / 1095 × 0.4`
- `chainMult = 1 + min(max(chains.length − 1, 0), 4) × 0.03`
- `implied = max(1, round(base × growthMult × maturityMult × chainMult))`

Ties break by slug ascending, so the board is deterministic: two runs produce byte-identical output.
Constants (as in `window.RADAR.model`): benchmark cap [0.05, 2],
min live 3, growth weight 0.5, growth clamp [-60, 120],
maturity floor 0.6 / range 0.4 / 1095 days / unknown age 365 days,
chain step 0.03, max 4 extra chains.

## Benchmarks per category

| Category | Median multiple (effective) | Live protocols | Fallback to global? |
|---|---:|---:|---|
| Canonical Bridge | 0.7464 | 8 | no |
| Basis Trading | 0.6544 | 7 | no |
| Bridge | 0.5567 | 6 | no |
| Dexs | 0.3424 | 11 | no |
| RWA | 0.2748 | 9 | no |
| Anchor BTC | 0.2138 | 0 | yes |
| CeDeFi | 0.2138 | 0 | yes |
| Chain | 0.2138 | 1 | yes |
| Collateral Markets | 0.2138 | 0 | yes |
| Crypto Card Issuer | 0.2138 | 0 | yes |
| Decentralized BTC | 0.2138 | 0 | yes |
| Derivatives | 0.2138 | 2 | yes |
| Dual-Token Stablecoin | 0.2138 | 1 | yes |
| Farm | 0.2138 | 0 | yes |
| Governance Incentives | 0.2138 | 0 | yes |
| Insurance | 0.2138 | 0 | yes |
| Interest Rate Derivatives | 0.2138 | 0 | yes |
| Leveraged Farming | 0.2138 | 1 | yes |
| Liquid Restaking | 0.2138 | 2 | yes |
| Liquidity Manager | 0.2138 | 1 | yes |
| Onchain Capital Allocator | 0.2138 | 2 | yes |
| Payments | 0.2138 | 2 | yes |
| Prediction Market | 0.2138 | 1 | yes |
| Restaking | 0.2138 | 2 | yes |
| Risk Curators | 0.2138 | 1 | yes |
| Stablecoin Wrapper | 0.2138 | 0 | yes |
| Staking Pool | 0.2138 | 2 | yes |
| Uncollateralized Lending | 0.2138 | 0 | yes |
| Yield | 0.1914 | 9 | no |
| CDP | 0.1687 | 3 | no |
| Yield Aggregator | 0.1510 | 4 | no |
| Indexes | 0.1477 | 3 | no |
| Lending | 0.1324 | 15 | no |
| Liquid Staking | 0.0500 | 9 | no |

"Fallback to global" means the category has fewer than 3 live protocols with a
market cap and TVL, so the global median 0.2138 is used as its benchmark.

## Top 10

| Rank | Slug | Name | Category | TVL | 7d % | Age (days) | Benchmark | Growth × | Maturity × | Chain × | Base | Implied value |
|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | steakhouse-financial | Steakhouse Financial | Risk Curators | $2,753,981,495 | -2.1935% | 543 | 0.2138 | 0.9890 | 0.7984 | 1.1200 | $588,810,218 | $520,715,622 |
| 2 | gauntlet | Gauntlet | Risk Curators | $1,577,685,462 | 5.645% | 543 | 0.2138 | 1.0282 | 0.7984 | 1.1200 | $337,314,293 | $310,125,594 |
| 3 | veda | Veda | Onchain Capital Allocator | $1,563,415,482 | -8.2898% | 632 | 0.2138 | 0.9586 | 0.8309 | 1.1200 | $334,263,325 | $298,163,027 |
| 4 | usdd | USDD | CDP | $1,055,793,606 | -2.8062% | 611 | 0.1687 | 0.9860 | 0.8232 | 1.0600 | $178,113,765 | $153,239,260 |
| 5 | upshift | Upshift | Onchain Capital Allocator | $499,083,733 | 8.3117% | 710 | 0.2138 | 1.0416 | 0.8594 | 1.1200 | $106,705,729 | $106,970,723 |
| 6 | bittensor-dtao | Bittensor dTAO | Dexs | $376,026,255 | -6.5592% | 56 | 0.3424 | 0.9672 | 0.6205 | 1.0000 | $128,764,459 | $77,272,598 |
| 7 | nonce-capital | Nonce Capital | Risk Curators | $513,783,671 | -9.7377% | 45 | 0.2138 | 0.9513 | 0.6164 | 1.0300 | $109,848,623 | $66,350,507 |
| 8 | onre | OnRe | RWA | $308,882,355 | 0.1082% | 488 | 0.2748 | 1.0005 | 0.7783 | 1.0000 | $84,874,707 | $66,090,736 |
| 9 | opentrade | OpenTrade | RWA | $241,501,527 | -1.642% | 708 | 0.2748 | 0.9918 | 0.8586 | 1.0600 | $66,359,800 | $59,901,375 |
| 10 | plume-vaults | Plume Vaults | RWA | $211,537,977 | -3.081% | 749 | 0.2748 | 0.9846 | 0.8736 | 1.1200 | $58,126,415 | $55,997,088 |

## Farm plans

Every row carries 6 steps, each `Action. Cost: …. Time: ….`: (1) a fresh wallet holding only farming funds,
seed phrase offline; (2) the category's core action with a capital tier from TVL (≥ $5B → $250, ≥ $1B → $150,
≥ $100M → $100, otherwise $50) on the first chain; (3) a second qualifying action — the core action repeated on
a second chain when multi-chain, otherwise a second feature of the same protocol; (4) one qualifying action a
week; (5) hold at least 60 / 45 / 30 days (age < 180 / < 365 / otherwise; 30 when age is unknown); (6) before
withdrawing, open the protocol's official points/rewards page, claim only from a link it publishes, and log
wallet, date and transactions. Steps are derived from the protocol's own record (category, chains, TVL, age).

## Validation

- `boardIssue`: **null — no issue**
- Board rows: 226 (range 100–4000: pass)
- Watchlist covered: 40 / 40 (pass)
- Ranks exactly 1..226, implied value non-increasing with rank: pass
- Implied values: all integers, positive, ≤ 1e14: pass
- Implied range: $214,229 – $520,715,622; all equal: no (pass)
- Farm steps: 1356 steps, each 6 per row, 124–268 characters (range 20–600: pass)
- Live rows: 24 (top 24 by market cap, each with `mcap_tvl_ratio`)
- Determinism: run the generator twice and compare bytes (see validation log) — outputs must be byte-identical.
