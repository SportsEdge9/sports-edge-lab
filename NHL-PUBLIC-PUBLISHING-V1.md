# NHL public report publishing V1

Command: PUBLISH NHL REPORTS. Use the same direct GitHub publishing process as NCAA, not browser-local import.

- Public feed: nhl-public-reports.json (schema SEL_NHL_REPORT_V1, reports array).
- Consumers: homepage-v14.html, nhl-schedule.html, nhl-pregame.html.
- Each row is a final pregame snapshot; prior published rows must be retained unchanged. No synthetic records or retrospective pregame forecasts.
- Required row fields: sport NHL, phase final_review, game_id (verified 10-digit official NHL ID), identity_verified true, away/home (NHL abbreviations), kickoff (zoned ISO), game_date (ET), as_of (zoned ISO strictly before kickoff), freeze_sha256 (actual frozen artifact SHA-256), embargo_released true, synthetic false, report (full narrative), summary.decision (WAGER/LEAN/PASS), engines and sections.
- engines use existing V14 keys chet3, master, hybrid, nhl001, nhl002, nhl003; frozen scores use awayScore/homeScore/asOf and awayWinProbability if available. Hybrid is not an independent numerical model. summary.away_score/home_score, if supplied, must match frozen CHET3. Include summary.ml/pl directional information.
- sections must include rink, lineup, market, bowman, ice, cross, chet, audit; missing evidence must explicitly say unavailable. Preserve independently frozen records, confidence deterioration and missing input flags.
- WAGER homepage eligibility additionally requires wager_gate_passed true, paper_only false, homepage.pick with decision WAGER, market ML or PL, team, selection, line for PL, odds (American integer), book FanDuel, executable true, source HTTPS URL, quoted_at zoned ISO current ET date and no later than as_of, probability (0–1), probability_status calibrated or uncalibrated, model_agreement true, units >0. No forced selections; no totals or parlays. These are publication gates, not a new model rulebook.
- Explicitly verify source identity, freeze hash against original bytes, decision and price evidence before publishing. Client validation cannot authenticate those attestations. Preserve paper-only and PASS decisions. Missing market or incomplete independent scouting must not be promoted into WAGER.
- Use a single public feed commit, after validation, and verify production homepage, schedule and direct game URL. Never publish test fixtures.
- Homepage preserves Top 5 Line Predictions and adds a separate Top 5 Best Bets: eligible picks ordered by estimated EV, then model probability minus break-even probability, then stable key, one selection per game. NFL legacy BETs require comparable numerical probability; NCAA WAGER rule gates remain intact. No sport has reserved ranks. Estimated EV is not proof of calibrated edge. Lock remains explicit; no automatic lock.

Merge locally with: node nhl-publish-merge.cjs nhl-public-reports.json finalized-nhl-reports.json
This command validates structure and immutable rows and prints merged JSON to stdout; it does not publish or authenticate the provenance. A publisher must perform the evidence checks above, review the output and commit using the current blob SHA.
