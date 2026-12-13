# The Boss's Card

Jay's confirmed personal wagers live at `boss-card.html`, linked from the homepage.
The durable history is `data/boss-card/wagers.json` and is independent of engine and research imports.

## Add open or historical wagers

Use **Add a wager** on the page. The GitHub form accepts the original event date,
sport, selection, original American odds, units risked, and OPEN/WIN/LOSS/PUSH/VOID.
Completed historical wagers are included in the all-time record. No start-date limit applies.
Unknown historical odds or stakes can be left blank; their results count, while the
page explicitly labels financial totals as partial until sufficient details are added.
Only forms submitted or edited by the repository owner are processed.

For a ticket created through the form, **Update ticket** opens its original issue.
Edit its Result and final stat or score to settle it; editing a closed issue also triggers the import.
The issue number is the ticket's stable id, so repeated imports update one wager.
Two separate bets on the same selection use separate tickets.

ChatGPT can also prepare a batch of confirmed wagers. Run **The Boss's Card** in
GitHub Actions and paste a JSON object, list, or `{"wagers": [...]}` envelope.
For example (illustrative only; these are not recorded bets):

```json
[
  {"id":"example-old-ticket","date":"2026-11-01","sport":"nhl","pick":"Player under 2.5 shots","odds":-135,"risk_units":1,"result":"WIN","actual":"2 shots","book":"FanDuel"},
  {"id":"example-open-ticket","date":"2026-12-18","sport":"ncaaf","pick":"Team -3.5","odds":-110,"risk_units":0.5,"result":"OPEN"}
]
```

Settle an existing id with a partial update:

```json
{"id":"example-open-ticket","result":"LOSS","actual":"Lost by 3"}
```

Imports merge into history and never truncate it. A reused id cannot replace known
original date, sport, pick, odds, stake or sportsbook. Missing odds or stakes may be
filled later. Correct a mistaken original entry explicitly in the JSON through a reviewed commit.
Results and notes can be corrected on the existing id. No automatic outcome grading is implied.

## Accounting

Stakes are units **risked**. A 2u stake at -200 wins 1u net; a 1u stake at +150 wins
1.5u net. Losses lose the stake. Pushes and voids return zero profit. Open tickets
are excluded from net profit and ROI. Hit rate is wins / (wins + losses). ROI is
net profit / settled stake, including pushes and excluding voids. When historical
details are incomplete, profit and ROI use only tickets with sufficient accounting
details, and the page shows how many tickets are missing details.

Dates are event dates in America/New_York. All dates is the default; users can
filter by sport, today, the last seven days, or any specific historical date.
CSV export includes the currently filtered wagers.

## Artwork and visual tickets

The homepage button retains the supplied Big Vern logo. The page masthead and
combined wager board render `assets/boss-card/all-wagers.png` directly. Individual
tickets render `single-game.png`, `player-prop.png` and `parlay.png`; the tracker
renders `historical-tracker.png`. All five PNGs are byte-identical to the supplied
artwork. CSS positions them without editing the image files.

Opaque live-data regions cover the illustrated sample wagers, player identities,
prices, stakes, results, totals and chart. The original mascots, lettering, frames
and decorative artwork remain visible. Known matching Chiefs/Bills tiles and the
explicitly identified Detroit Lucas Raymond portrait can remain from the source;
other selections receive their actual logged identities or neutral fallbacks.
No illustrated sample bet or record is imported into the ledger. Readable details
and tables remain available beneath the art for small screens and accessibility.

The historical dashboard includes by-sport records, a bet-type breakdown, recent
ten results, and the last fifty accounted tickets on a cumulative units chart.
Earlier known returns carry forward into that chart. Missing accounting details
are disclosed, and open/void tickets never inflate settled returns.

Optional wager presentation fields:

- `bet_type`: `game`, `prop`, `parlay`, `other` or `unspecified`.
- `teams`: team codes or objects such as `{"code":"ALA","sport":"ncaaf","id":"333"}`.
  A matchup such as `KC @ BUF` also supplies two team logos automatically.
- `player` and optional `player_image`: official ESPN/NHL HTTPS image, or a local
  `./assets/` image. Missing or unavailable photos fall back to initials.
- `legs`: selection objects with `pick`, `sport`, optional `odds`, `teams`,
  `matchup` and `result`. A multi-leg ticket is one wager at its recorded combined
  odds and risked stake; individual legs never add independent stakes or returns.

These presentation fields are also available on the entry form. The form accepts
one parlay selection per line; batch JSON can supply separate sports and logos.
The shared site logo helper supplies team artwork and text fallbacks.

The optional Teams field accepts NFL/NHL full names, city names, nicknames and
abbreviations (for example Cleveland Browns, Browns, CLE, or KC Chiefs). Matchups
such as Atlanta @ Cleveland can supply both logos. Ambiguous or unrecognized human
names save without a logo rather than rejecting the wager. Invalid financial
inputs are still rejected; original odds, stakes and results remain authoritative.
Legacy forms headed Team codes remain supported.

## Validation

`python -m unittest discover -s scripts -p 'test_boss_card.py'`

`node --test scripts/boss-card.test.mjs`

Browser verification runs on pull requests with Playwright. It renders an empty
ledger and separate test-only fixtures for each ticket type, validates live values
and mobile width, and saves screenshots as `boss-card-visual-check`. Fixtures never
write to the wager ledger.
