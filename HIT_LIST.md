# The Hit List

The homepage displays every requested targeted prop in a numbered Prop Finder style list directly below Prop Finder. `hit-list.html` opens the same list by itself; Prop Finder's navigation menu links to it. The new transparent logo is `assets/hit-list-logo.webp`.

Each row retains its original submission number, player photo, team, exact requested side/threshold/price, native engine tier, projection, final probability and EV. Expand a row to see every probability stage, market probability, break-even, fair odds, push probability and original cautions. PASS and rejected evaluations stay visible. Display formatting never recalculates an engine result or promotes a tier.

Matching Syndicate notes come from `data/sel/nhl/writeups/latest.json`. A note is displayed only when its slate, full player name, market, side and threshold match. Its original text and research verdict stay separate from the engine tier. Matchups come from the matching slate's existing game feed. No new personnel research is implied.

The initial eight results are copied from the published December 14 targeted run `49347118832-1` in `SportsEdge9/sel-daily`, source file `publish/targeted-props/nhl/latest.json` (Git blob `bac51e516dd3b9d248ac3ffb090a6c9dc441f336`). The original evaluated probabilities, EV, tiers and parity receipt are retained, along with the source run identity. These are saved submitted quotes, not live sportsbook prices.

The separate **The Hit List import** action copies the hosted targeted feed every 15 minutes or on manual dispatch. It writes only `data/sel/targeted-props/nhl/`, preserves the JSON bytes and archives each run. On a failed source fetch or validation it retains the last saved evaluations and fails visibly. It has no engine dependencies, never launches the engine, and leaves all existing daily workflows, cards and grading records untouched. The page refreshes its saved feed once per minute while visible and does not hide results because a game or date has passed.

Checks:

```sh
python -m unittest discover -s scripts -p test_hit_list_import.py -v
python scripts/check_hit_list_browser.py --output /tmp/hit-list-preview
```

The importer tests exercise byte preservation, all eight rows, rejection retention and failure isolation. The browser check covers the homepage and dedicated page, original numbering, probability labels, research matching, rejected selections, keyboard expansion, network failures and narrow mobile screens. Neither check runs an engine or changes a published selection.
