# Prop Finder publishing contract — CURRENT NHL workflow (2026-12-08)

## Authoritative NHL instructions
These instructions supersede all previous NHL prop publishing procedures, including the V1.1 paper-only workflow below. Do not apply legacy paper eligibility, freeze, hash, timestamp, API, or execution-window requirements to the daily NHL research import.

1. Attach current-season MoneyPuck all_teams.csv, skaters.csv and goalies.csv (numbered download filenames accepted).
2. Run `RUN PROP MACHINE — NHL` using Prop_Machine_v1.2_FROZEN.zip (canonical backing file ID file_0000000017c081f5; resolve the actual package rather than assuming a filename is executable).
3. In the same conversation run `IMPORT PROPS — NHL`. Reuse the completed actual V1.2 results; do not rerun the engine or request another upload solely for publishing.
4. Publish the current slate to main in data/prop-machine-research.json, using nhl_v12_unpriced with date (Eastern slate date), engine, minimum_probability: 0.5, max_per_game: 20, and rows. Preserve the existing schema and all NFL data. Rows carry game (AWAY–HOME), team, player, market, line, projection, probability and available genuine source fields. Rank by model probability and retain up to 20 eligible selections per game, at least 50% probability. Never pad with fabricated results. Preserve actual player IDs when available.
5. Publish actual available prices in the existing compatible price-research feed, retaining unpriced selections when prices are unavailable. Never fabricate odds or EV; model reference lines are not sportsbook quotes. Research selections are not automatically official paper wagers.
6. The homepage Prop Finder and dedicated prop-finder.html must consume the same current NHL slate. The dedicated page reads nhl_v12_unpriced via sel-public-research.js (fix 8a6ba4f). Suppress prior-day NHL rows from the current view. Preserve NFL, artwork, portraits, filters and rankings. No separate website import command.
7. Report the actual publishing outcome, including any unavailable data or deployment issue. Check both destinations against the current slate when accessible; this is a post-publish check, not a prerequisite or approval gate.

The current NHL workflow is flexible: no required execution window, extra approvals, manual website uploads, or mandatory live pricing. Do not fall back to older NHL publishing procedures when current results are available.

## Optional post-publication pricing enhancement — UPDATE NHL PROP PRICES

Run this command in the same conversation only after IMPORT PROPS — NHL has completed and the projections are visible on the website. It is a separate optional process, never a prerequisite or automatic stage of import. Read the published current NHL slate, seek actual FanDuel quotes first and other accessible books second, and match exact player, game, market, line and side. Calculate EV and break-even only from actual odds and applicable model probability. Do not substitute a probability from another line. Preserve every original projection, probability, selection, and NFL record. Missing quotes remain unpriced. No new CSV upload or engine rerun is required for exact-line enrichment.

Implement and test pricing as an isolated overlay before enabling production writes. The overlay must enrich both website destinations without changing the working import, base projection feed, or frozen engine. If collection, matching, or overlay publication fails, leave the existing published slate intact. Repeat updates are optional. Never invent prices. This section authorizes the separate workflow design, not a claim that the pricing collector or overlay is already implemented.

## Legacy paper-test and NFL reference
The following historical contract remains for separately validated paper-test publishing and existing NFL integrations only. It is NOT the daily NHL research import procedure.

Prop Finder retains its approved artwork. Prop Machine V1.1 is a separate paper-test engine.
After each NFL/NHL prop run, save the complete raw frozen result and verified identity/game/quote metadata. Run `python scripts/publish_prop_machine.py result.json metadata.json` from the site repository, review the output and publish prop-machine-public.json to main. Preserve the other sport's picks. A PASS-only slate clears that slate's prior records. The homepage polls the feed every 60 seconds and displays at most three distinct upcoming players, engine WAGER then LEAN (paper labels only), then existing audited research fallback. Stale quotes (>2h), started games, synthetic rows, integer lines and invalid hashes/metadata are not eligible. Engine results remain unmodified. Current V1.1 EV is not validated for integer pushes; those are excluded. The existing game-report feeds are independent. No sample picks are published.
The live data collector and scheduled invocation are not included; a real run must supply actual market quotes, timestamps, source links, player IDs and kickoff times. NFL headshots require ESPN IDs; NHL headshots require official 7-digit IDs and team abbreviation. Raw evidence must be retained externally; the site checks metadata, not sportsbook provenance itself.

## One-command engine integration
From a clean authenticated website main checkout with the original V1.1 engine extracted externally:

```bash
python scripts/run_prop_finder.py real_slate.json verified_metadata.json --engine /path/to/prop_machine --archive /private/prop-archive --publish
```
The command runs the original engine, saves the raw slate, quote metadata, complete result and card under its freeze hash, updates only the public feed and pushes main. Omit --publish for local integration testing. Both sports use the same command. The standalone engine's *_frozen.json can also be submitted directly to the existing publisher. Every priced side must have exact verified quote metadata. A failed validation does not change the feed. No real data collector or scheduled invocation is bundled; those must supply the slate and metadata and call this command. No sample is eligible for public posting.

## Quote collection and archive adapter
`python scripts/collect_prop_inputs.py odds_snapshot.json --ledger /private/quote-ledger --base verified_game_player_data.json --out /private/prepared-slate`
The base object must contain league, slate_id, synthetic:false, identity_verified:true, as_of, engine-format games with kickoff, and engine-format players. Snapshot contains league, synthetic:false, captured_at, and quotes with game_id, player_id, market, line, book, side, odds, quote_time, source, price_verified:true and optional open_line. Store opening/current/closing snapshots by calling the same adapter with --ledger only. This preserves exact line, timestamp, book and price. Closing quotes must be captured before game start by the provider; the ledger alone does not certify a quote as closing. Provider acquisition and independent validation remain separate; this adapter does not fetch sportsbook data or infer player statistics. Never store raw quote archives in the public website repository. Run the regression suite with `python scripts/test_prop_finder.py` (isolated fixtures only; no public feed writes).
