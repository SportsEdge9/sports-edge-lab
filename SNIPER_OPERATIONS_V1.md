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

## IMPORT SNIPER — permanent execution instructions and website binding
Trigger: exact ChatGPT command IMPORT SNIPER. No manual upload, separate publish command, API key, odds retrieval, or website redesign. Use main.
1. Retrieve the completed native frozen report and its exact retained input under reports/sniper/<Monday ISO date>/ on main. Use actual retained filenames; do not substitute an older week or draft for the requested/current week. If absent, identify the missing artifact and stop.
2. Validate SEL_NFL_REPORT_V1, single incoming report, FROZEN, research_only=true, week, source_ref, freeze_time and SHA-256 of JSON.stringify(parsed retained input) against lean_sha256. Verify unique game IDs, complete retained fixture list including non-target and unavailable games, home/away and selected-side quote assignment, source evidence, timestamps and classifications. Compare against the direct adapter contract; never reevaluate or mutate the freeze.
3. Read current nfl-public-reports.json and blob SHA. Execute scripts/sniper-import.mjs mergeSniper with the current feed and native report. If unavailable, use its identical deterministic merge semantics only, documenting that limitation. Preserve every unrelated report and top-level field. Identical existing freeze is a no-op; conflicting freeze is a hard stop. Publish only the merged feed through a SHA-guarded main update. On concurrent conflict, refetch before retrying.
4. Read back the published feed. Confirm exact frozen object equality, seal, week, unique fixture count, eligible research target count and unrelated report preservation. Record commit or already-imported status.
5. Website mapping: sniper.html reads nfl-public-reports.json directly. Each sniper.games entry must produce one expandable details card, including non-target/unavailable fixtures. Summary shows away/home logos and matchup, kickoff if present, frozen selected-side spread, latest comparable review spread, signed movement, signal and rationale. Clicking the summary expands/collapses in place; clicking a ranked target opens its corresponding card, never a Game Center. Expanded card exposes every retained game field, including reason code, confidence, independent evaluation records, source evidence, FanDuel/Pinnacle observations, opener, freeze timestamp, price, market review, closing line, CLV and settlement when available. Missing fields display unavailable; never invent data. Preserve the approved logo, scope metrics, ranking table, Market Movers artwork and mobile layout. Rank values only when supported by the retained evaluation. Scope metrics use verified results only.
6. Check published page code and feed compatibility. Browser acceptance requires verifying that N retained games produce N matchup cards for the imported week, each opens and closes, both team logos or text fallbacks appear, actual evaluation content matches native report, target clicks open the correct card, no Game Center redirects, and desktop/mobile layouts are usable. If browser access is unavailable, explicitly mark rendering UNVERIFIED; do not claim full certification.
7. Report compactly: week, games imported/expected, expandable evaluations available, research targets, freeze integrity, commit, feed readback and browser status. IMPORT SNIPER MARKET and IMPORT SNIPER CLV remain separate append-only operations; never rewrite the Monday freeze.

Status: website code and mobile shell implemented; user confirmed corrected mobile shell. First actual frozen report publication and populated dropdown certification pending.
