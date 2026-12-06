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

## Operational status
The repo has the existing NHL website contract and direct merge helper. This document defines the chat orchestration; it does not install a full engine runtime or automatic server-side command dispatcher. A fresh complete slate evaluation through live deployment remains the end-to-end readiness check. Do not require the user to repeat routine validations or re-upload archived engines.
