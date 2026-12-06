# Unified NFL / NHL publishing — December 6, 2026

## Publishing inputs
After final evaluation, export one batch containing the following feed payloads. The authenticated publisher splits the batch into the existing website JSON files. Preserve all prior entries; reject conflicts at a frozen identity/timestamp rather than overwriting. A browser-only import is a preview, not publication.

| Destination | Payload |
| --- | --- |
| nfl-public-reports.json | SEL_NFL_REPORT_V1, reports[]; exact ESPN event ID, teams, ET game_date, kickoff, phase, as_of, original report, summary, engines, madden; synthetic:false, identity_verified:true, embargo_released:true, freeze_sha256 |
| nhl-public-reports.json | SEL_NHL_REPORT_V1, reports[]; existing validated NHL public format and official NHL game ID |
| universal-paper-reports-v2.json | SEL_UNIVERSAL_PAPER_V2, paper_only:true, reports[]; existing V2 decisions for both sports; exact selection and quote snapshot; live_approved:false |
| prop-machine-public.json | SEL_PROP_MACHINE_PUBLIC_V1, picks[]; exact final frozen engine release, game/player IDs, kickoff, quoted price, freeze time/hash, projection, probability, EV, paper tier, source and verified identity/price flags |
| BIG VERN | Existing Week 13 frozen forecast rows and separate book-reference adapter; preserve both V4 and V4.1, record frozen market total separately from latest book reference, add actual total only after settlement |

For December 6, do not replace the 13 already supplied BIG VERN Week 13 forecasts. Final PROP MACHINE version is not yet confirmed; current website adapter supports exact v1.1/v1.2 identifiers only. A later release must be explicitly verified before extending the allowlist. Never relabel engine output to pass the gate.

## Verification before production deployment
- NFL feed has a real final report and opens in a new browser without a prior local import.
- NHL public report still opens; its frozen scores are unchanged.
- Featured Game and Top 5 Line Predictions include eligible NFL/NHL records; PASS is allowed for directional prediction boards, not a wager.
- Prop Finder only displays verified PROP MACHINE results; fewer than three is valid.
- Both Game Centers show their exact matching prop records.
- Paper Test has both sports once their genuine reports exist; no test fixture or fake odds are published.
- BIG VERN displays independent forecasts and sportsbook total separately. Missing current book reference remains unavailable.
- Verify date and event links, mobile layout, repeat publication, stale quotes, and frozen-history conflicts in a clean browser before marking READY.

This branch adds read-side wiring, not a public unauthenticated upload endpoint. Feed publishing requires an authenticated repository write and deployment. No engine evaluation or live wager is executed by the website. The final production smoke test is still outstanding.
