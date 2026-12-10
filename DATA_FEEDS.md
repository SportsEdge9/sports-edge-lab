# SEL data feeds (automatic, no ChatGPT import)

Effective 2026-12-10. Engine results and ChatGPT write-ups reach the site as data files in `data/sel/`. GitHub keeps them up to date automatically, and ChatGPT no longer imports anything. **ChatGPT still owns layout and design**. Build pages that *read* these files.

## Rules for layout work
- Don't rename, move, delete or hand-edit anything in `data/sel/`, `scripts/import_sel_daily.py`, `scripts/import_writeup.py`, `.github/workflows/sel-daily-import.yml`, `.github/workflows/sel-writeup-intake.yml` or `.github/ISSUE_TEMPLATE/sel-writeup.yml`.
- Pages read the files with `fetch('./data/sel/nhl/latest.json', {cache:'no-store'})`.
- Show engine numbers exactly as they appear in the file. Never recalculate them.
- Write-ups are separate from engine results. Join them by `matchup` (for example `"PIT @ FLA"`). A game may have no write-up yet. Show the engine result anyway.
- Probabilities are 0–1 decimals (0.5758 means 57.6%). EV is a decimal (0.0721 means +7.2%). Odds are American.

## Where it shows today
- `sel-engine-feed.js` reads the files and fills the homepage NHL spots: NHL Top 5 (`#sel-engine-nhl-board`), the Prop Finder rows (`#sel-engine-props`) and Market Movers (`#sel-engine-movers`). It also builds the full card on `sel-sport.html?sport=nhl`.
- The old NHL Top 5 board is hidden, not deleted. NFL sections are unchanged.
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

## 2. ChatGPT write-ups: `data/sel/nhl/writeups/latest.json`
Created when the owner pastes ChatGPT's WEBSITE COPY into a **"SEL write-up"** GitHub issue. The issue closes automatically when it's saved. Daily history is in `writeups/YYYY-MM-DD.json`. Schema `SEL_SITE_WRITEUP_V1`:

| Field | Meaning |
|---|---|
| `date`, `sport`, `saved_utc` | slate date and when it was saved |
| `games[]` | `matchup`, `away`, `home`, `verdict` (SUPPORT / CAUTION / AGAINST or null), `text` (the write-up) |
| `market_movers[]` | one line of text each |
| `prop_notes[]` | one line of text each |
| `raw_text` | the full pasted text |

## Retired
ChatGPT's IMPORT NHL / IMPORT PROPS are no longer needed for the new engines (S1-R and Prop Machine v1.2.1). The older files (`nhl-public-reports.json`, `prop-machine-public.json`) are left as they are for the existing pages until the layout is moved to `data/sel/`.
