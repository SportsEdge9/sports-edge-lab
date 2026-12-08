# IMPORT NHL — operational workflow
Effective 2026-12-08. Command: IMPORT NHL.

1. Recover completed NHL evaluations and available exports for the requested date; no engine reruns or repeat uploads solely for publication.
2. Match by ET date, away team and home team. Use official NHL ID when known; otherwise use `snapshot-YYYYMMDD-AWAY-HOME`, with identity_verified false. Never reuse placeholder official IDs.
3. Convert to existing SEL_NHL_REPORT_V1 public feed format. Preserve original numerical forecasts separately from CHET FINAL; retain actual wager classifications and disclose missing inputs. Do not fabricate provenance, prices or hashes. Existing validator retains basic timestamp and data consistency checks. Freeze hashes, embargo release and complete report sections are optional. Missing evidence is disclosed, not a publication blocker.
4. Merge into nhl-public-reports.json without overwriting unrelated historical reports. Publish available completed reports directly to main; missing prop data or other matchups do not prevent partial publication. Report missing items.
5. Return commit and publication result; distinguish commit from verified deployment. No staged approvals or unnecessary diagnostics.

Official NHL ID dependency removed from report validation in ee20f49059fbca363b3571aeb336285f2fc0dfdf and homepage wager eligibility in 8b771593310ba03af80a6d6fad75ffc8463d658b. All other wager criteria remain unchanged. No changes to engines, NFL or NCAA. This procedure documents the command; successful end-to-end import and deployment have not yet been demonstrated.

2026-12-08 simplification: commit e4ab1f6ffba662908d6be39729e5323d053d8e47 removes mandatory freeze hashes, embargo release and complete sections. Personal research publication must not depend on unnecessary certification, repeated approvals or complete prop prices. Preserve genuine wager criteria and historical records. End-to-end import remains untested.

## On-demand operation
All NHL commands may run at any time and repeatedly during the day. Previous suggested daily times are optional guidance, not prerequisites. Missing timestamps must not block publication; retain actual timestamps when available and never invent them. Pregame and postgame information must remain distinguishable. This instruction supersedes earlier mandatory timing procedures. Implementation of remaining timestamp validator changes is pending.
