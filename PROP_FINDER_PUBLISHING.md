# Prop Finder publishing contract
Prop Finder retains its approved artwork. Prop Machine V1.1 is a separate paper-test engine.
After each NFL/NHL prop run, save the complete raw frozen result and verified identity/game/quote metadata. Run `python scripts/publish_prop_machine.py result.json metadata.json` from the site repository, review the output and publish prop-machine-public.json to main. Preserve the other sport's picks. A PASS-only slate clears that slate's prior records. The homepage polls the feed every 60 seconds and displays at most three distinct upcoming players, engine WAGER then LEAN (paper labels only), then existing audited research fallback. Stale quotes (>2h), started games, synthetic rows, integer lines and invalid hashes/metadata are not eligible. Engine results remain unmodified. Current V1.1 EV is not validated for integer pushes; those are excluded. The existing game-report feeds are independent. No sample picks are published.
The live data collector and scheduled invocation are not included; a real run must supply actual market quotes, timestamps, source links, player IDs and kickoff times. NFL headshots require ESPN IDs; NHL headshots require official 7-digit IDs and team abbreviation. Raw evidence must be retained externally; the site checks metadata, not sportsbook provenance itself.

## One-command engine integration
From a clean authenticated website main checkout with the original V1.1 engine extracted externally:

```bash
python scripts/run_prop_finder.py real_slate.json verified_metadata.json --engine /path/to/prop_machine --archive /private/prop-archive --publish
```
The command runs the original engine, saves the raw slate, quote metadata, complete result and card under its freeze hash, updates only the public feed and pushes main. Omit --publish for local integration testing. Both sports use the same command. The standalone engine's *_frozen.json can also be submitted directly to the existing publisher. Every priced side must have exact verified quote metadata. A failed validation does not change the feed. No real data collector or scheduled invocation is bundled; those must supply the slate and metadata and call this command. No sample is eligible for public posting.
