# NHL daily operations — V2.4 (December 8, 2026)

This is the authoritative production workflow. Supersedes prior mandatory dispatch, full-slate prerequisites, manual freeze/certification, timestamp gates and handoff requirements. Protected model code, historical forecasts and prospective research cohort definitions are unchanged.

## Daily workflow (ET)
- Night before: record FanDuel ML, puck lines, totals and prices as baseline.
- 11 AM: RUN NHL — one requested matchup; MASTER first, with CHET3 and HYBRID outputs retained separately for later cross-check. Collect current lines, morning skates, goalies, injuries, team form and matchup evidence. Compare early and current FanDuel lines; market direction REINFORCE / CONFLICT / NEUTRAL relative to independent prediction. Market direction informs but never automatically overrides CHET FINAL.
- Noon: SECOND DEEP DIVE — requested matchup, CHET independent second deep dive, automatic recording of independent predictions, cross-check and CHET FINAL.
- 12:30 PM: PROP MACHINE, emphasizing shots on goal, goals and goalie saves.
- 1 PM: IMPORT NHL (RUN IMPORT alias), publish completed reports.
- 5:30 PM: quick goalie, injury and odds update; reassess affected games only. No full rerun.

Times are guidance, not gates. PROP MACHINE, BIG VERN and SECOND DEEP DIVE run only when explicitly initiated by Jay. No routine uploads, separate approvals, mandatory APIs, certifications, manual freezes, or full-slate prerequisite. Missing inputs or engine access affect only the relevant section. Continue available analysis and label actual engine output separately from AI scouting. No invented forecasts, prices or model execution. Totals research only; no parlays.

## Command scope
RUN NHL and SECOND DEEP DIVE evaluate one requested game at a time. No full-slate prerequisite. Save each completed game independently. PROP MACHINE and IMPORT NHL retain their existing scope. NHL UPDATE performs the evening quick review only.

## MASTER V2.5 — approved production runtime
Automatically prepare independent scouting inputs from current matchup research. Remove manually prepared scouting-request files, mandatory reconciliation and certification, dependencies on other engines completing first, and full-slate prerequisites. Preserve existing predictive formulas. Actual missing data must be disclosed, never fabricated. V2.5 is the approved runtime version. Independent numerical execution was reported successful on a historical matchup; complete live scouting and current data retrieval remain unverified. Do not reintroduce removed administrative prerequisites.

## Locked RUN NHL — TEAM VS TEAM command
One explicitly named matchup per command. Automatically collect current team statistics, goaltending, injuries, lines, recent form, rest and special teams; prepare inputs without manual files. Execute actual MASTER V2.5, CHET3, HYBRID, NHL001/002/003 for that matchup, preserving existing model dependencies only where mathematically necessary. Compare overnight and current FanDuel moneyline, puck line, total and prices; record market direction. Save actual individual engine outputs and matchup report for later cross-check and import. No administrative gates, separate engine commands or full-slate prerequisites. Never substitute generic scouting for numerical execution or claim execution without outputs. SECOND DEEP DIVE without a named matchup uses the immediately preceding RUN NHL matchup and completes independent CHET, cross-check, CHET FINAL and final market evaluation. PROP MACHINE, BIG VERN (totals research), SECOND DEEP DIVE and IMPORT NHL remain separate user-initiated commands. This locks the operating process, not a claim of successful live runtime testing.

## Authoritative evaluation sequence (second deep dive is separately initiated)
1. MASTER: first comprehensive independent matchup evaluation.
2. CHET: second independent deep dive with fresh research into goaltending, injuries, line combinations, recent form, special teams, rest and tactical matchups. Do not expose MASTER, CHET3 or HYBRID predictions to CHET before its independent forecast.
3. Automatically freeze CHET's independent score, moneyline and puck-line predictions. This is internal recording, not a manual approval or publication gate.
4. Cross-check CHET against MASTER, CHET3 and HYBRID.
5. CHET FINAL: REINFORCE, REVERSE, NEUTRAL or PASS, followed by final market evaluation including overnight and current FanDuel moneyline, puck line, total and all prices, market direction, implied and projected probability, fair odds and expected value where supported. PASS retains directional predictions. Preserve independent predictions separately.

## Existing runtime and implementation references
Canonical private runtime /SEL_NHL_PRODUCTION_RUNTIME.zip, Library ID libfile_e708edbe7da08191a97a7d83386d501f, backing file file_0000000043c4820eaf885b8fa613dad2. Use run_nhl_production.py and existing protected engines when available: CHET3, Master/Hybrid, NHL001/002/003, CHET FINAL, Universal V2, PROP MACHINE V1.3 and totals audit. Raw intake helper is optional when needed; use current data. No mandatory archive retrieval before independent scouting. Preserve actual source and schema metadata internally, without user-facing gates.

## Report and import
Use existing SEL_NHL_REPORT_V1 native schema and nhl-run-import.cjs merge semantics. Save completed individual reports as they become available; merge same-date games without overwriting unrelated reports. Existing compact handoff paths /NHL/Reports/NHL_MATCHUPS.json, NHL_PROP_PROJECTIONS.json, NHL_PROP_PRICES.json are preferred when accessible; same-run report is equally acceptable. No required ZIP handoff. Import valid sections independently; preserve earlier forecasts, other sports and artwork. Publish to main using current file SHAs. Report actual publication outcome; do not claim deployment without evidence.

Existing feeds: nhl-public-reports.json; universal-paper-reports-v2.json (official eligible records only); prop-machine-public.json (eligible entries only); data/prop-machine-research.json; data/prop-machine-price-research.json. Preserve existing homepage and game center rendering, Featured Game, NHL Top 5 Line Predictions, Prop Finder, Dog of Day, Lock, Market Movers and totals audit. Research remains explicitly labeled. Preserve exact player/game identity and actual observed pregame prices; absent quotes remain unpriced. No invented selections. Retain alternate lines and negative EV research. Existing official cohort eligibility rules remain unchanged but never block publication of valid research.

Bowman exports game-specific matchup, five-on-five, special teams, goaltending, personnel, injuries, lines, form, rest/travel, tactical advantage/counterargument, players to watch, risks and independent verdict. Show CHET FINAL and CHET3 directions separately when actually available. Preserve approved artwork and historical records. No daily HTML edits.

Historical implementation details remain available in Git history, not active operating instructions.

## Runtime recovery — verified December 8, 2026
For each new RUN NHL chat, read this GitHub file first and automatically materialize the canonical backing file `file_0000000043c4820eaf885b8fa613dad2` using Files raw-file materialization. This exact ID successfully returned the 82,643,870-byte `SEL_NHL_PRODUCTION_RUNTIME.zip` at `/mnt/data/files/SEL_NHL_PRODUCTION_RUNTIME.zip` on December 8. Use the returned local path (not a presumed persistent sandbox path), inspect/extract the package and execute its existing entry point. Do not substitute the V24 archive or ask for routine user uploads. This confirms raw-byte recovery, not live engine execution or future-chat access. If recovery fails, continue available analysis and disclose the affected engines only. No changes to model formulas or daily workflow.

## V2.4 locked orchestration
RUN NHL executes MASTER, CHET3, HYBRID, NHL001/002/003 for the requested matchup, saves outputs and compares market direction. Do not automatically invoke props, BIG VERN/totals or SECOND DEEP DIVE/CHET FINAL. Prepare available matched historical records, temporarily exclude unmatched records without inventing results, disclose cutoff, and continue unaffected components after a failure. Preserve model formulas and mathematically necessary dependencies. Use matchup-only scope; do not default to a full auxiliary run. This instruction supersedes conflicting older runtime defaults. Permanent executable installation and fresh-chat execution remain unverified; this is the approved operating contract, not proof of execution.

## Canonical runtime override — V2.6
Use /SEL_NHL_PRODUCTION_RUNTIME_V26.zip, Library ID libfile_f8750da821348191a74c97db908dfb64, backing file file_000000005018820e8ea5af2ff3aa0fe7. This supersedes all earlier runtime identifiers above. Materialize automatically and run run_nhl_production.py with --game AWAY HOME; default matchups stage exports native report without invoking props or totals. Original nested archives retained. Python compilation and ZIP integrity checked; fresh-chat live execution and automatic data acquisition remain unverified. Core engines still share their existing core subprocess; do not claim independent fault isolation within it.

## Permanent one-attachment intake override — December 8
For every RUN NHL, recover V2.6 automatically, locate the user's MoneyPuck all_teams CSV, and prepare the existing runner's intake internally. Use NHL.com schedule and official results via web research when direct API access fails. Extract completed game-level results and advanced team statistics from MoneyPuck; reconcile missing games and shootouts against official NHL results, never infer winners from tied regulation scores. Construct the runner's expected schedule.json, teams_current.csv and official_finals.csv in its intake directory using its actual schema. Execute --game AWAY HOME. No separate schedule/results uploads or mandatory API, no model formula changes. If any data remains unavailable, disclose actual cutoff and affected outputs; continue supported analysis. This is the permanent operating instruction; executable automation and fresh-chat end-to-end success remain unverified.

## Mandatory RUN NHL prompt wording — December 8
Every RUN NHL prompt must explicitly instruct: Recover and materialize `SEL_NHL_PRODUCTION_RUNTIME_V26.zip` using canonical backing file `file_000000005018820e8ea5af2ff3aa0fe7` (Library ID `libfile_f8750da821348191a74c97db908dfb64`), not the inaccessible duplicate copies under /NHL. Extract the actual executable package and run `run_nhl_production.py --game AWAY HOME` with the existing intake schema and uploaded MoneyPuck CSV. Execute CHET3, original MASTER and HYBRID in Python; preserve actual independent outputs and report exact failures. Recover nested dependencies from the package. No new model changes, manual upload requirements or administrative gates. The explicit recovery path succeeded in the Rangers–Hurricanes conversation; future-chat execution is not guaranteed. This wording is part of the standard RUN NHL command, not an additional user command.

## Short command alias
`RUN NHL V26 — TEAM VS TEAM` (including ordinary hyphen separators) explicitly invokes the canonical V2.6 recovery and execution procedure above. Read this operating contract, materialize the canonical backing file, extract dependencies, prepare intake from the attached MoneyPuck CSV and current NHL data, and execute CHET3, MASTER and HYBRID in Python. This short command replaces the need to paste the expanded prompt; ordinary RUN NHL remains supported. No new gates or model changes.
