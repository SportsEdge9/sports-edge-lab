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
