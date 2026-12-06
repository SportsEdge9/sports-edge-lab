# NHL production operating commands — V2.0 (2026-12-06 ET)

User interface: RUN NHL and RUN IMPORT (in the NHL project). No routine user uploads, diagnostic prompts, manual conversions, or approval loops.

## RUN NHL
1. Recover retained approved runtime from Library, not from a new user upload. Permanent source references:
   - /NHL/CHET3-NHL/Prospective Testing/NHL_OPERATIONAL_V1_1_20261201.zip
   - /NHL/CHET3-NHL/Prospective Testing/NHL_MASTER_HYBRID_RECOVERY_20261203.zip
   - /NHL/NHL_Totals_Lab_V3_infra_r1.zip (audit only)
   - /NHL/SEL_UNIVERSAL_WAGER_SYSTEM_V2_0.zip
   - latest approved, verified PROP MACHINE release from shared Library; retain prior approved release if newer one is unverified.
   - /NHL/NHL_DEC06_BLOCKER_RECOVERY.zip and /NHL/NHL_20261206_ENGINE_RECOVERY_REPORT.zip are recovery references, not daily dependencies.
2. Pull current schedule, game IDs, history/stats, goalies/personnel, odds and player markets automatically. Execute CHET3, Master, Hybrid, NHL-001/002/003, second matchup review, CHET final, Universal V2 paper test, PROP MACHINE and totals audit. Preserve original pregame freezes. Missing price/personnel/engine affects only relevant output; carry other valid forecasts forward with explicit unavailable/research labels. Never fabricate a forecast, quote, timestamp, official admission, or wager.
3. Emit the complete native website report directly as SEL_NHL_REPORT_V1, one record per official game, using nhl-public-report-v1.js contract. Save latest dated artifact to Library /NHL/Reports/ (new convention) and retain history. Include rink, lineup, market, bowman, ice, cross, chet, audit; engine forecasts and market evaluations, summary, featured flag, player props, totals and research classifications. Also emit any verified native official Paper Test and PROP MACHINE feed entries as part of same handoff, never promote research records. No mandatory intermediate artifact or manual format conversion.

## RUN IMPORT
Retrieve latest appropriate dated NHL report automatically from Library or current run; publish to SportsEdge9/sports-edge-lab main. Use nhl-run-import.cjs merge semantics with native NHL report parser and current feed SHA (or run Node locally then commit the updated feed). Preserve unrelated dates, existing frozen forecasts, and other sports. Exact duplicate is a no-op. Invalid/conflicting rows are retained separately without blocking valid rows. Never rewrite old forecasts. Update native official paper/prop feeds only with actual eligible entries from same handoff, preserving other sports. No page redesign or daily HTML edits. Publish one concise receipt: reports added/updated/unchanged, unavailable sections, and actual deployment status. Do not claim live deployment unless verified.

## Website population contract
- nhl-public-reports.json: NHL schedule, game centers, NHL Featured Game, separate NHL Top 5 Line Predictions, market context, research Paper Test fallback, and game-level research props.
- universal-paper-reports-v2.json: official paper records only; current homepage also shows clearly labeled research fallback.
- prop-machine-public.json: eligible PROP MACHINE entries only; existing homepage research fallback remains labeled.
- Homepage: Prop Finder Top 3 across sports, Dog of the Day eligible underdog, Lock of the Day explicitly approved, Market Movers supported by observed odds, plus complete NHL game cards and book/model total audit. Empty qualifying selections display an honest no-selection status, not fictitious picks.
- Never remove approved artwork, logos, portraits, navigation, or NFL/CFB feeds.

## Installed runtime (December 6, 2026)
- Recover exactly one private Library archive `/SEL_NHL_PRODUCTION_RUNTIME_V2.zip` (Library ID `libfile_1973852ef0188191a1dbe6852c8d3cba`). No user upload. SHA-256 `fd44b4549e8ae3d4f542ad76b97263adf4bfe5aff451966fb6304316bc526912`. It contains protected core, Master recovery, Universal V2, PROP MACHINE V1.3 OddsPapi activation, retained Totals V3 base, and `run_nhl_production.py` with native exporter. Totals infra_r1 is not the same version and must not be substituted silently.
- Current input workflow `.github/workflows/nhl-daily-intake.yml` can be triggered by updating `runtime/nhl-intake-request.json` on main, or manually dispatching; download `nhl-daily-intake` artifact into the private runtime `intake/latest`. No date-specific code edits. Workflow run 47688442669 succeeded; 475 prior finals reconciled through Dec 5. Core replay and fresh Dec 6 pregame run succeeded, 6/6 A, B numeric, C shadow, 002/003 stages; unpriced PROP MACHINE research yielded 816 projections using bundled stats through Dec 4. V2 tests 16/16 and prop tests 24/24 passed. No approved wager, full Master evidence, live price/personnel verification, or Totals V3 execution certified. 
- Execute `python run_nhl_production.py` from extracted runtime, using current intake. It produces a native report in `reports/<timestamp>/SEL_NHL_REPORT_V1.json` without manual conversion. Existing published forecasts must not be replaced by reruns. Keep a canonical dated daily report in Library `/NHL/Reports/` and publish using the existing native importer. Current package runs core and unpriced props; V2 evaluates supplied evidence only. Current live priced props, original independent Master and Totals V3 still require their respective source inputs/installation. Do not claim a fully autonomous workflow or live deployment until verified. No need for user to re-upload the five retained engine archives.
