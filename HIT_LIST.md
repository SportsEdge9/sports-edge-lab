# The Hit List

The homepage displays **Top 3** targeted props in a numbered Prop Finder style list directly below Prop Finder. Only published WAGER/LEAN evaluations qualify, ranked by native tier, then EV, then final probability. When fewer than three qualify, it shows the available selections without adding a PASS. `hit-list.html` is the **View all evaluations** page and retains every submitted request, including passes and rejections; Prop Finder's navigation menu also links to it. The new transparent logo is `assets/hit-list-logo.webp`.

The homepage uses rank numbers 1–3; each expanded evaluation retains its original request number. View all keeps original submission order and numbers. Rows include player photos, team, exact requested side/threshold/price, native engine tier, projection, final probability and EV. Expand a row to see every probability stage, market probability, break-even, fair odds, push probability and original cautions. Display formatting never recalculates an engine result or promotes a tier.

Matching Syndicate notes come from `data/sel/nhl/writeups/latest.json`. A note is displayed only when its slate, full player name, market, side and threshold match. Its original text and research verdict stay separate from the engine tier. Matchups come from the matching slate's existing game feed. No new personnel research is implied.

The initial eight results are copied from the published December 14 targeted run `49347118832-1` in `SportsEdge9/sel-daily`, source file `publish/targeted-props/nhl/latest.json` (Git blob `bac51e516dd3b9d248ac3ffb090a6c9dc441f336`). The original evaluated probabilities, EV, tiers and parity receipt are retained, along with the source run identity. These are saved submitted quotes, not live sportsbook prices.

The separate **The Hit List import** action copies the hosted targeted feed every 15 minutes or on manual dispatch. It writes only `data/sel/targeted-props/nhl/`, preserves the JSON bytes and archives each run. On a failed source fetch or validation it retains the last saved evaluations and fails visibly. It has no engine dependencies, never launches the engine, and leaves all existing daily workflows, cards and grading records untouched. The page refreshes its saved feed once per minute while visible and does not hide results because a game or date has passed.

Checks:

```sh
python -m unittest discover -s scripts -p test_hit_list_import.py -v
python scripts/check_hit_list_browser.py --output /tmp/hit-list-preview
```

The importer tests exercise byte preservation, all eight rows, rejection retention and failure isolation. The browser check covers the homepage and dedicated page, original numbering, probability labels, research matching, rejected selections, keyboard expansion, network failures and narrow mobile screens. Neither check runs an engine or changes a published selection.

## Independent grading

**The Hit List grading** is a separate GitHub action, scheduled twice each hour and available on demand. It captures imported targeted run archives and reads official NHL final box scores. It writes only `data/sel/hit-list/ledger.json` and `report.txt`. It never imports engine code or writes to official card/tracker files, the Syndicate Deep Dive ledger or The Boss’s Card.

The homepage displays the cumulative published Top 3 record, net units and ROI. The full Hit List page adds results history for two cohorts: every unique selection that appeared in a Top 3 snapshot, and the complete targeted research archive including PASS/rejected requests. The cohorts overlap intentionally and are never added together. A selection that moves out of the current Top 3 remains in the results history.

Repeated imports of the same player/game/side/threshold do not count as additional bets. Every run remains linked in observations. The first research evaluation and the first qualifying Top 3 evaluation keep their respective original quotes, projections, probabilities, EV and tiers. If a PASS later qualifies, research and Top 3 can have different original quotes; each receives its own payout and applicable action rule. Later repricing never overwrites either snapshot. Original source IDs remain available for audit. These are hypothetical records at submitted, potentially unverified quotes, not actual sportsbook settlements or personal wagers. Archive discovery is not proof of a pregame bet or a prospective backtest.

Only a confirmed final game is settled. Identity must match official game ID, player ID, name and team. Missing players or missing required statistics remain UNRESOLVED; an absent row is not treated as zero or a confirmed scratch. Nonfinal games stay OPEN. Explicit cancellation is VOID. Shortened/limited-stat games need review. FanDuel full-game player props require time on ice; a zero-time active DraftKings skater can still have action. Full-game FD/DK goalie saves require a confirmed starter. Unrecognized action-rule cases remain unresolved rather than guessing a void. Postponed/interrupted games and exceptional sportsbook rules can require manual review. Regulation and overtime are included via official player statistics; shootout totals are not added.

Rules references: [FanDuel New York, US Ice Hockey player markets](https://policies.fanduel.com/SB/NY/2026-10-15T13-55-08.html) and [DraftKings hockey rules](https://sportsbook.draftkings.com/help/sport-rules/hockey). These standard rules do not assert that the submitted quote or a personal ticket was independently verified.

Each selection risks a hypothetical 1u. A win at +150 earns +1.5u; a win at -125 earns +0.8u; a loss is -1u; push/void net 0u. ROI divides net units by settled action stakes, including pushes and excluding voids. Hit rate excludes pushes/voids. Open and unresolved rows contribute no stake or return. Source failures preserve prior settlements. Changed official final statistics create a correction audit without changing the original selection or quote.

```sh
python -m unittest discover -s scripts -p 'test_hit_list*.py' -v
python scripts/grade_hit_list.py
```

`--capture-only` creates or updates the independent ledger from published archives without fetching results. Automated runs retain official source URLs, verification time, box-score hashes and relevant participation evidence. Runs with source failures report them in Actions logs while preserving unresolved records for a later retry.
