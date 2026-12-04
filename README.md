# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/nhoxvuthanhtam/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/nhoxvuthanhtam/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token launch radar: every pre-token protocol in a sealed DefiLlama snapshot, priced by a model fitted on the snapshot's own tokened peers and ranked by implied value, each with a concrete farm plan. The model fits a log-log curve of market cap on TVL per category (slopes damped and anchored, thin categories shrunk toward the market fit, chain premia priced from peer residuals), then adjusts each protocol for its 7-day TVL momentum and its track record. The board ships with a static, offline dashboard: sortable and filterable, with a detail view per protocol showing the model's inputs and the farm steps, plus the already-tokened peer set shown apart at market values.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

The program (Node 22.18+, standard library only) reads the snapshot, writes `board.json` and `data.js`, copies `dashboard/` and `screenshots/` into the output directory, and writes `dossier.json` last. Open `out/dashboard/index.html` in a browser to use the radar; it renders fully offline. Two runs on the same snapshot write the same bytes.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
