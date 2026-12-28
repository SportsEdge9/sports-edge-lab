# SEL data feeds (automatic, no ChatGPT import)

Effective 2026-12-10. Engine results and ChatGPT write-ups reach the site as data files in `data/sel/`. GitHub keeps them up to date automatically, and ChatGPT no longer imports anything. **ChatGPT still owns layout and design**. Build pages that *read* these files.

## Rules for layout work
- Don't rename, move, delete or hand-edit anything in `data/sel/`, `scripts/import_sel_daily.py`, `scripts/import_writeup.py`, `.github/workflows/sel-daily-import.yml`, `.github/workflows/sel-writeup-intake.yml` or `.github/ISSUE_TEMPLATE/sel-writeup.yml`.
- Pages read the files with `fetch('./data/sel/nhl/latest.json', {cache:'no-store'})`.
- Show engine numbers exactly as they appear in the file. Never recalculate them.
- Write-ups are separate from engine results. Join them by `matchup` (for example `"PIT @ FLA"`). A game may have no write-up yet. Show the engine result anyway.
- Probabilities are 0–1 decimals (0.5758 means 57.6%). EV is a decimal (0.0721 means +7.2%). Odds are American.

## Where it shows today
- `sel-engine-feed.js` reads the files and fills the homepage spots: the Top 5 Line Predictions order (`top5`, drawn by `top-5.mjs` in `#sel-top5`) and the Prop Finder rows (`#sel-engine-props`). Market Movers is its own file, `market-movers.mjs`: NFL moves run from SNIPER's Monday DraftKings line (`sniper_baselines.monday.market_lines`) to the live DraftKings line on ESPN; other sports run from the opening line. Display only. `sel-engine-feed.js` also builds the full cards on `sel-sport.html?sport=nhl` and `?sport=nfl`.
- `sniper.html` (`#sel-engine-sniper`) shows NFL SNIPER from `data/sel/nfl/latest.json`, then NCAA football from `data/sel/ncaaf/sniper.json` (schema `SEL_NCAAF_SNIPER_V1`): THE MATRIX's picks 7-10 points off Monday's and Tuesday's lines. A saved baseline never changes.
- The old NHL and NFL Top 5 boards are hidden, not deleted. Other NFL sections (SNIPER, BIG VERN, Featured Game) are unchanged.
- Restyle freely, by editing the CSS in `sel-sport.html` or adding CSS for the ids above. Keep the `<script>` tags that load `sel-engine-feed.js`.
- New sports use the same page: `sel-sport.html?sport=nfl`, `ncaaf`, `nba`, `mlb` or `ncaab`, once their feed exists.

## 1. Engine results: `data/sel/nhl/latest.json`
Updated every 30 minutes from 1:25 to 6:55 pm ET. The engines run at 2:00 pm and 5:30 pm ET. Daily history is in `data/sel/nhl/YYYY-MM-DD.json`. Schema `SEL_SITE_NHL_V1`:

| Field | Meaning |
|---|---|
| `date`, `generated_utc` | slate date (ET) and when the engines ran |
| `engines.games`, `engines.props` | engine names and versions (S1-R, Prop Machine) |
| `games[]` | **every game on the slate**: `matchup`, `away`, `home`, `puck_drop_utc`, `engine_pick` (team), `rating` (Slight Edge / Clear Favourite / Strong Favourite / Mismatch), `stars` (0–3), `projected_total`, `ml_win_prob.away/.home`, `puckline.away/.home` (`line`, `cover_prob`), `probable_goalies` (`confirmed` is always false) |
| `plays[]` | moneyline and puck line **plays**: `matchup`, `market` (`ml`/`puckline`), `team`, `line`, `price`, `book`, `model_prob`, `market_prob`, `blended_prob`, `ev`, `fair_odds`, `tier` (WAGER/LEAN) |
| `props[]` | Prop Machine **plays**: `player`, `team`, `market` (sog/points/goals/assists/saves), `line`, `side`, `price`, `book`, `projection`, `model_prob`, `market_prob`, `ev`, `fair_odds`, `tier`, `cautions[]`, `puck_drop_utc` |

## 1b. NFL engine results: `data/sel/nfl/latest.json`
Schema `SEL_SITE_NFL_V1`. It is updated on each NFL run (Tue, Thu, Sat, Sun, Mon) and shown while that week's games are upcoming.
`games[]` has: `matchup`, `kickoff_utc`, `engine_pick`, `home_win_prob`, `engine_home_spread` and `market_home_spread` (both from the home team's side, e.g. +3.7 = home team getting 3.7), `engine_total`, `market_total`, `qb`, `qb_flags[]`, `wind_mph`, `dome`. Also `plays[]` (WAGER/LEAN), `early[]` (the week's frozen EARLY/SNIPER picks; shown with `gap` and `caution`, never with a cover % or EV), `totals_audit[]` (not picks) and `props[]` (same fields as NHL, with `kickoff_utc`).

## 1c. NCAA football engine results: `data/sel/ncaaf/latest.json`
Schema `SEL_SITE_NCAAF_V1` (THE MATRIX). Updated after the 10:31 am and 5:01 pm ET runs, August to January; shown on `sel-sport.html?sport=ncaaf` while the games are upcoming.
Same football fields as NFL (`engine_home_spread`, `market_home_spread` from ESPN's line, `home_win_prob`, `engine_total`), plus `rating`, `stars` (0-3: how closely the play matches MATRIX's proven zones, not win chance), `strength[]` (ATS 7-10 ZONE / E1 SPLIT / SHORT DOG ML), `flags[]`, `bowl`, `away_name`/`home_name`. Team codes are ESPN's (`NAVY @ ARMY`). `plays[]` holds the best bets (max 3). No props, no totals plays.
NCAA write-ups (issue form Sport: NCAA) are saved to `data/sel/ncaaf/writeups/`.

## 1d. NCAA basketball engine results: `data/sel/ncaab/latest.json`
Schema `SEL_SITE_NCAAB_V1` (SEL NCAAB ENGINE). Updated after each NCAAB card run, which the owner starts by hand. It's a daily sport, so `sel-sport.html?sport=ncaab` and the homepage Top 5 board's NCAAB tab show only today's card.
`games[]` has the same football-style fields: `engine_home_spread` (the engine's fair line), `market_home_spread` (ESPN), `home_win_prob`, `engine_total`, `market_total`, `rating` (WAGER/LEAN/PASS) and `stars` (3 = WAGER, 2 = LEAN, 1 = 3+ points off the line). It also has `tipoff_utc` (also as `kickoff_utc`), `projected_score.away/.home`, `ats_pick`/`ats_cover_prob`/`ats_tier`, `ml_pick`/`ml_prob`/`ml_tier`, `total_lean` (research only, never a play), `low_data`, `neutral`, and ESPN team ids for logos.
`plays[]` holds the best 3 (`market` spread/ml), never filled with PASS. `props` is empty. NCAAB write-ups (issue form Sport: NCAAB, simple GAME REPORTS format) are saved to `data/sel/ncaab/writeups/`. THE RUN DOWN has an `ncaab` section.

## 1e. Full Prop Finder board: `data/sel/prop-board/nhl.json` and `nfl.json`
Schema `SEL_SITE_PROP_BOARD_V1`, imported with the other feeds after every card run. The file has **every** prop the engine evaluated. `prop-finder.html` shows them in the searchable Prop Chart, through `prop-board.mjs` and `prop-board.css`. It opens on the best 50 (positive EV, highest blended % first, `LIST_MAX`); "All props" or a name search covers the whole board. **Implied** is `implied_prob` (break-even at the price) and **Blended** is `final_prob`. `hits` ({l5, l10, season}: [hits, games] for the listed side and line) and `role` are optional context from sel-daily's `sel/prop_context.py`; without them the chart shows a dash. `prop-notes.mjs` adds the words: a short explanation made only from those numbers, and the owner's research (verdict and reason from PROP NOTES in `writeups/latest.json`, reason tags from `data/sel/research-props/nhl.json`). Research is matched on player, team, market and line, and only when the write-up covers that game.
- `props[]`: `player`, `team`, `opponent`, `matchup`, `market`, `market_label`, `side`, `line`, `projection`, `final_prob`, `book`, `price`, `other_prices`, `implied_prob`, `fair_odds`, `ev`, `tier` (WAGER / LEAN / PASS / UNPRICED), `min_lean`, `min_wager` (worst price that still qualifies, or null if no price would), `second_opinion` (or null), `cautions[]`, `start_utc`, `score`.
- `score` (0-100) is the average of the prop's probability rank and EV rank within its sport. The combined order lists plus-EV props first, then by `score`.
- **Display only.** Being on the board doesn't make a prop a pick. Grading, THE RUN DOWN, the homepage top props, The Hit List and The Boss's Card don't read it. Don't use it to count results.
- Restyle freely in `prop-board.css`; keep the `data-pb` attributes. The earlier Prop Finder view and Paper Test are in the folded section below the board.

## 1f. Game Lab: `data/sel/game-lab/nhl.json`, `nfl.json` and `ncaaf.json`
**Tracking only, never picks.** Shown by `game-lab.html` (`?sport=nfl`, `?sport=ncaaf`, NHL without it). Don't mix it into official results, THE RUN DOWN or The Boss's Card. sel-daily combines the engine, the sportsbooks and the owner's research; this site only displays it.
Football schema `SEL_SITE_FOOTBALL_LAB_V1`: `games[]` with `margin` and `total` (each `engine`, `books`, `numbers`, `combined`; margin is home minus away; `total` is null for NCAA), `far` (engine 10+ points off the line, never marked), `qb_checked[]`, `facts[]` (`points` is [team, change] or null) and `bets[]` (`need` is the break-even chance, `combined`, `gap`, `look`). Also `record` and `results[]`.
A write-up can carry an `ENGINE FACTS` block. The lab reads it from `raw_text`; pages never show it.

## 2. ChatGPT write-ups: `data/sel/nhl/writeups/latest.json`
Created when the owner pastes ChatGPT's WEBSITE COPY into a **"SEL write-up"** GitHub issue. The issue closes automatically when it's saved. Daily history is in `writeups/YYYY-MM-DD.json`. Schema `SEL_SITE_WRITEUP_V1`:

| Field | Meaning |
|---|---|
| `date`, `sport`, `saved_utc` | slate date and when it was saved |
| `games[]` | `matchup`, `away`, `home`, `verdict` (SUPPORT / CAUTION / AGAINST or null), `text` (the write-up) |
| `market_movers[]` | one line of text each |
| `prop_notes[]` | one line of text each |
| `raw_text` | the full pasted text |

A heading can be the card's codes (`DUKE @ ARIZ`) or full names (`DUKE @ ARIZONA`, `Steelers @ Jaguars`). Names come from the engine cards. If no game can be read, `latest.json` keeps the last good write-up.
A **SNIPER market import** (first line `SEL NFL SNIPER MARKET IMPORT`) is a list of lines, not research. It is saved to `data/sel/<sport>/line-imports/<date>-<baseline>.json` and never touches the write-ups. No page shows it yet.

## NFL Mondays: `data/sel/nfl/current-week.json`
On Mondays `latest.json` is already next week's card. That night's game is in this file (same schema). `SEL_ENGINE.load('nfl')` adds it, unchanged, until the game is over.

## NFL Pregame Center: `nfl-game.html`
`nfl-game.html` lists the week; `?game=<game_id or AWAY-HOME>&date=<kickoff day>` opens one game. Homepage, Top 5, Market Movers and the schedule's GAME REPORT links go here. It reads `data/sel/nfl/`, `prop-board/nfl.json` and `writeups/`, and uses `nflSelections` and `nflResearchNote` from `sel-engine-feed.js`. `games[].market` holds the card's DK/FD odds; without it only odds SNIPER saved in the same run are shown. The spread has no blended %: no cover % beat a coin flip in testing.

## NCAA Football Pregame: `ncaa-game.html`
Same layout as the NFL page: `?game=<ESPN game id>&date=<kickoff day>`. The QB check reads `qb` and the QB CHECK text in `qb_flags`. `games[].market` holds DK/FD odds; without it the card's one moneyline pair is shown and the spread has no price. THE SYNDICATE REPORT keeps the long research.

## Retired
ChatGPT's IMPORT NHL / IMPORT PROPS are no longer needed for the new engines (S1-R and Prop Machine v1.2.1). The older files (`nhl-public-reports.json`, `prop-machine-public.json`) are left as they are for the existing pages until the layout is moved to `data/sel/`.

## Need % (every priced bet)
`need.mjs` is the one place that sets the win % a price calls for: break-even + 3 points (`CUSHION`), for games and props alike, with no minimum win chance. THE RUN DOWN still lists only props at 55% or better; sel-daily applies that. The Hit List, the Top 6, the homepage props and the engine cards all show its result: CLEARS / THIN / SHORT when the feed has the card's final chance, or just the need % when it doesn't (NCAA games, NFL EARLY picks). NFL-G1 spread and moneyline plays are priced at the books' fair chance, so their final chance is `market_prob`. `cheat-sheet.html` is the bet checklist and calculator. Display only: it never changes an engine number, tier, pick or grade. Use `need()` rather than copying the math.

## Team logos (ChatGPT may edit)
Every engine block on the site gets its logos from one function in `sel-engine-feed.js`, which uses:
1. `team-logos.json` (site root) first. It holds per-sport overrides keyed by the team code exactly as the feed writes it, for example `{"ncaaf": {"NAVY": "./assets/logos/ncaaf/navy.png"}}`. **ChatGPT may edit this file and add image files under `assets/logos/<sport>/`.**
2. Otherwise the league's public logo: NHL.com for NHL, ESPN for NFL, and ESPN by team id for NCAA football. The NCAA feed carries `home_team_id`/`away_team_id`.
3. If an image fails to load, the team code shows instead.
Other pages can use `SEL_ENGINE.logoUrl(sport, code)` or `SEL_ENGINE.teamLogo(sport, code)` to show the same logos.

## THE SYNDICATE REPORT (NCAA football)
`syndicate-report.html?game=<ESPN game id>&date=<YYYY-MM-DD>` is opened by THE SYNDICATE REPORT button on the NCAA Game Center (it replaces VIEW FULL ANALYSIS for college games only).
- Engine data: `data/sel/ncaaf/latest.json` (or the dated file), read-only, shown exactly as published.
- Research: ChatGPT's **THE SKINNY**, posted with WEBSITE COPY (Sport: NCAA). Inside each `AWAY @ HOME` block, these headings become report sections, saved as `games[].sections.<id> = {title, text, sources[]}`: THE BOSS'S TAKE (`boss_take`), THE DOSSIER (`dossier`), THE GAME WITHIN THE GAME (`game_within_game`), THE INSIDE SCOOP (`inside_scoop`), FOLLOW THE MONEY (`follow_money`), THE MATRIX (`matrix`), SECOND DEEP DIVE (`second_deep_dive`), THE FINAL VERDICT (`final_verdict`). `Sources:` lines attach to their section, and an `Updated:` line under the heading becomes `report_updated`. Write-ups without these headings still save as plain `text`.
- Artwork: `assets/syndicate/` (header, logo, button). Restyle freely; keep the element ids `#preSyndicate` and `#synRoot`.

## THE RUN DOWN (graded results)
`rundown.html` (linked from the homepage under the Top 5 boards) reads `data/sel/rundown/latest.json`, schema `SEL_SITE_RUNDOWN_V1`, imported with the other feeds. It's built by sel-daily's graders from their own records, so nothing is re-graded on the site.
- `sports.<ncaaf|nfl|nhl>.summary[]`: `group`, `bets`, `wins`, `losses`, `pushes`, `units`, `roi`, `hit_rate` (0-1).
- `sports.<sport>.results[]` (newest first): `date`, `matchup`, `away`, `home`, team ids (NCAA), `pick`, `market`, `tier`, `result` (WIN/LOSS/PUSH), `units`, plus `flags` and `cohort` for NCAA ("all" = MATRIX's every-game record, shown as TRACK).
Logos come from the shared logo resolver (team-logos.json overrides apply). Restyle freely; keep `#rdRoot`.


## D4 PHENOM (live)
`d4-phenom.html` reads the private D4 Worker's public outputs directly: `https://phenom-private-test.jyburns9.workers.dev/d4/today.json` (live 4th-quarter calls) and `/d4/results.json` (graded). THE RUN DOWN adds D4's graded Q4 ML record from the same `results.json`. The Worker address is one constant at the top of each page's script.

## Hosting
The site is served by Cloudflare Pages at https://sports-edge-lab.pages.dev, behind Cloudflare Access (email one-time PIN, Family policy, one-month session). Cloudflare rebuilds on every push to `main`, including the bot's engine imports. All in-site links are relative, so nothing in the pages depends on the address.
