# SNIPER OPERATIONS — six-command contract
Approved December 7, 2026. Architecture locked; implementation and certification pending.

## Evaluation and publication
- RUN SNIPER: Monday 4–6 PM ET, execute existing preregistered ATS research in ChatGPT using timestamped early lines, freeze selections, original lines/prices and classifications; retain native report.
- IMPORT SNIPER: retrieve that report and publish to existing website feed without re-evaluation.
- RUN SNIPER MARKET: Tuesday, compare timestamped market observations with Monday freeze; retain separate native update, never alter original selections or eligibility.
- IMPORT SNIPER MARKET: publish market update only, preserving freeze.
- RUN SNIPER CLV: capture closing lines before each kickoff and calculate CLV relative to original frozen line; retain separate native update.
- IMPORT SNIPER CLV: publish CLV update only, preserving freeze and market observations.

## Constraints
Existing preregistration remains authority for research rules. FanDuel primary; retain any existing preregistered book checks. No additional models, unnecessary API calls, live website odds dependencies, manual conversions or historical archive requirements for publication. Website displays imported reports only. Preserve other NFL reports, prior frozen records, approved artwork and design. Missing data remains unavailable, never synthetic. ATS research only; no ML/totals or independently authorized wagers.

## Report and website
Every matchup with recorded ATS direction and supported signal, ranked research targets only where supported, team identifiers/logos, book, price, opener, frozen line, current review line, movement, rationale, probability/EV only if verified, settlement, CLV and research ROI where available. Positive market movement means worse number for SNIPER side. Scope metrics derive from verified settlements only. No green TARGET LOCKED unless separately authorized.

## Acceptance
Test all six commands end to end: correct team/spread assignment, immutable Monday freeze, Tuesday append-only review, pre-kickoff closing capture, CLV calculation, native report retrieval, idempotent publication preserving unrelated data, settlement and desktop/mobile rendering against locked design. Do not claim certification until tests pass. Current status: architecture locked; executable integration and certification pending.

## RUN SNIPER execution binding
1. Retrieve data-capture preregistration FINAL_PREREGISTRATION_WEEK14.md, REASON_CODES_PREREGISTRATION_V1_1.md and WEEK14_FINAL_ADDENDUM.md. For this approved direct workflow only, replace archive/API acquisition with timestamped public evidence; preserve all analytical rules, fixed measurement total 45 and calibration identity. Do not trigger paid capture.
2. Retrieve actual Wed–Tue NFL fixtures, named personnel and weather evidence, and authentic early engine outputs. Freeze independent SCOUT and other sources before SNIPER synthesis; unavailable sources remain explicitly null. Keep all games, not only targets.
3. Record each fixture's game_id, home_team, away_team, classification, current_ats_direction, reason_code, reason, evidence_ref, confidence, independent source records, and FanDuel selected-side quote (team, opponent, line, opponent_line, price, evidence_ref, observed_at). Pinnacle same-capture comparison and comparable Sunday opener are optional observations; never fabricate. Preserve source timestamps and reason notes.
4. Produce input with week (Monday ISO date), freeze_time UTC, source_ref and games; execute scripts/sniper-direct-report.mjs against the retained input. Retain immutable input and native SEL_NFL_REPORT_V1 output under reports/sniper/<week>/ on main, using create-only writes. No synthetic report in production. Rank only supported research targets; no official wagers.
5. IMPORT SNIPER retrieves that exact native report, checks the input seal and uses scripts/sniper-import.mjs mergeSniper against current nfl-public-reports.json; publish only the merged feed using current blob SHA. Never overwrite a conflicting freeze or rerun evaluation on import. Verify feed readback and approved sniper.html rendering. Missing source evidence is disclosed; no fabricated completeness.

Status: direct adapter installed; five isolated logic checks passed. Full execution, persistence, import and browser certification pending.
