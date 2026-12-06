# NFL unified import — V2.2 DIRECT IMPORT
Effective 2026-12-06 ET. Supersedes V2.1 workflow requirements.

## RUN IMPORT
One command means use the latest completed NFL JSON for the requested slate, import it directly and publish its already-authorized display data using the existing feeds. Do not rerun NFL engines, reopen evaluation, request routine approvals, require a separate preview, create a new report, or rewrite the website for each slate. A normal RUN IMPORT command authorizes publication of the provided completed report to the existing website within its original classification. Do not require a separate publish command. If no file can be recovered, report that specific missing input once.

Use the existing SEL_NFL_REPORT_V1 JSON and date-independent feed routing. For research-only packets, preserve the source unchanged inside SEL_NFL_ARCHIVED_RESEARCH_V1 (research_only:true, official_cohort_eligible:false, source:original packet), at nfl-archived-research-YYYYMMDD.json for the relevant ET edition. Keep official reports and qualified paper entries in their existing official feeds. Do not promote research into official wagering or paper cohorts.

## Automatic handling, not extra user steps
Import available valid records and populate Featured Game, Top 5, Paper Test, Prop Finder, Underdog, Lock, Big Vern, Market Movers and Game Centers from existing report fields. Missing optional content is a display note, not a reason to redo the slate or withhold otherwise valid data. Skip identical duplicates. Retain original frozen forecasts and original timestamps. Reject or isolate invalid/conflicting records rather than inventing inputs. Keep essential schema, game identity and data integrity checks internal. Existing runtime may reject an invalid packet; report that specific failure rather than claim success.

Browser upload: choose/paste JSON and press IMPORT REPORTS once. Validation and saving occur in that action. A browser-only upload remains local; direct ChatGPT RUN IMPORT uses the existing GitHub publishing path when available.

After writing, perform one quick readback for the correct edition and report count. Return imported/published counts and any actual exception. No mandatory full browser audit, repeated validation, research review, hash report, or further approval loop. Deployment availability is separate from successful repository publication; do not claim live verification without evidence.

RUN NFL still produces the completed unified JSON from the approved engines. RUN IMPORT is only transport and display, not model execution. Preserve the earlier V2.1 test history in Git.

## Permanent independent Top 5 line predictions — NFL and NHL
Every RUN NFL and RUN NHL evaluation report includes its own ranked Top 5 line predictions, and the corresponding RUN IMPORT publishes those same rankings to the sport-specific homepage board. Keep NFL and NHL independent; neither sport can occupy the other's five slots. Preserve original pregame selections, lines and rankings after kickoff, with archived/research labels as appropriate. Use available predictions when fewer than five exist and explain any shortfall; never invent selections or promote research to official wagers. Carry the rankings in the existing unified report fields (including research_display.line_rank where applicable), with no separate user upload, command, approval or engine rerun. This is an automatic report/export/import requirement, not an additional blocking validation gate. Preserve the other sport's published data when importing either sport.
