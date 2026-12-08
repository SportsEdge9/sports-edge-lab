# UPDATE NHL PROP PRICES

Optional post-import enhancement. RUN PROP MACHINE — NHL and IMPORT PROPS — NHL remain unchanged. No pricing dependency may be added to either command.

- Use free public sportsbook quotes; prefer FanDuel, accept other books.
- Target about 50% of original projections, not a minimum or publication gate. Prioritize shots on goal, goalie saves, goals, then points and assists; prioritize higher model probabilities within markets and attempt each matchup.
- Match slate, player, game, market, side and exact threshold. Standard and alternate lines are both eligible.
- If exact pricing is unavailable, an additional standard or alternate threshold may be backfilled only with an actual V1.2 probability calculated for that threshold. Preserve the original row. If individual threshold calculation is unavailable, skip backfill rather than modify the engine or estimate a probability.
- Calculate EV and break-even from actual odds and model probability. Missing prices remain blank. No required timestamps, published citations, certification, paid API, or coverage threshold.
- Write only independent overlay data; never replace original projections. Both homepage and Prop Finder should consume the optional overlay and fall back to original projections if absent.

Implementation status: overlay builder exists; collection, backfill support, display integration and end-to-end tests pending. This document is a specification, not evidence of operational readiness.
