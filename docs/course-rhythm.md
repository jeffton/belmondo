# Circuit rhythm

Palm Breaker and Solar Array use alternating physical corners rather than continuous one-direction loops. The changes affect the shared road surface, banking, fork frames, projection, pickups and terrain. Race physics and player controls are unchanged.

| Circuit      | Prior length |   Length | Opposite-direction cornering | Corner sequence                          |
| ------------ | -----------: | -------: | ---------------------------: | ---------------------------------------- |
| Palm Breaker |     5.771 km | 5.867 km |                        420 m | R12°–L49°–R33°–L22°, then L21°–R22°–L79° |
| Solar Array  |     6.547 km | 6.622 km |                        334 m | L15°–R25°–L53°, then L47°–R14°–L31°      |
| Noctilucent  |     6.125 km | 6.125 km |            1,033 m, retained | R115°–L117°–L112°–R115°                  |

Plan-view measurements sample the final centre deck at 2,000 stations and classify corners tighter than 700 m radius. The previous Coast and Solar layouts had no opposite-direction corners at that threshold. Heading totals describe contiguous substantial turns, not hairpins. The finer existing 1,500-station, three-route radius guard remains authoritative for local kinks: every route must stay at or above 150 m radius. Measurement smoothing is not used to waive that guard.

Coast has a compact early waterfront sequence and a longer climbing reversal after its split. Solar's early bends continue into the mountain tunnel; its second sequence spans the split and rejoin. The finish straights, jump approach, ramp, gap and aligned landing retain their accepted geometry. Jump markings use actual runway metadata and physical surface metres. Noctilucent retains its two-level crossing, descent and layout identifier.

`coast-3` and `solar-3` isolate records from the previous layouts; existing browser record keys are not migrated or deleted.

## FAULTLINE

The quarry return uses compact, tangent-matched straight-and-arc geometry after its landing apron. Sustained 175-unit corners, 19-unit technical decks and wider climbing releases create successive line and speed decisions; the road crosses itself at separate elevations. BORE compresses and climbs into launch preparation, while BENCH crests and descends. The opening and ballistic runway remain fixed. Selected physical lap lengths are approximately 24% shorter than the preceding layout.

Heading reversals alone do not establish driving demand. FAULTLINE acceptance compares identical legal-input feedback steering with and without airbrakes, checks sector contacts and speed, and separately verifies clean expert completion, actual application input, camera readability and both forks. Automated success establishes fairness and control demand, not subjective enjoyment.

The reference principle is acceleration → preparation → linked corners → release. [Mega Mall's guide](https://wipeout.fandom.com/wiki/Mega_Mall) describes sacrificing one corner's exit to prepare for the following reversal; [Gare d’Europa's guide](https://www.neoseeker.com/wipeout-2097/faqs/142255-walkthrough.html) alternates fast stretches with technical combinations and elevation. These are design references, not copied layouts or claims that the original games share BELMONDO's physics. The earlier research used written guides; its linked videos were not analysed.

## Acceptance

CPU tests cover opposite steering demand, actual surface displacement, preserved finish/jump geometry, jump-marking clearance, the existing all-route radius guard, real AI through forks in all classes, all craft/pitch/class jumps, terrain sweeps, tunnel roof clearance and Night's crossing levels.

Five clean scripted single laps finished at 100 shield: Coast C1/C3 and Solar C2/C3 through keyboard events, and Night C3 through simulated gamepad input. Real CDP touch traversed both new Solar corner sequences at 100 shield. Clean full-touch-lap and analog-feel acceptance were not obtained: external-driver attempts failed on the unchanged jump approach. The cause is not established. See the local [QA summary](file:///var/tmp/belmondo-rhythm-gpu-summary.json) and [failed touch trace](file:///var/tmp/rhythm-solar-c2-touch-failed-slow-polling.json).

The following are diagnostic commands, not a passing-case matrix. Browser/GPU runs require a coordinator grant. The synthetic driver uses keyboard events, CDP multitouch or simulated gamepad input without modifying Race state or adding steering assistance:

```sh
export INTEGRATED_DRIVE_WALL_MS=${DRIVE_BUDGET_MS:?set the wall budget from a short pilot}
INTEGRATED_SCOPE=drive INTEGRATED_COURSE=0 INTEGRATED_CLASS=0 INTEGRATED_INPUT=keyboard INTEGRATED_LAPS=1 node tests/integrated.browser.mjs
INTEGRATED_SCOPE=drive INTEGRATED_COURSE=1 INTEGRATED_CLASS=1 INTEGRATED_INPUT=touch INTEGRATED_LAPS=1 node tests/integrated.browser.mjs
INTEGRATED_SCOPE=drive INTEGRATED_COURSE=0 INTEGRATED_CLASS=2 INTEGRATED_INPUT=keyboard INTEGRATED_LAPS=1 node tests/integrated.browser.mjs
INTEGRATED_SCOPE=drive INTEGRATED_COURSE=1 INTEGRATED_CLASS=2 INTEGRATED_INPUT=touch INTEGRATED_LAPS=1 node tests/integrated.browser.mjs
INTEGRATED_SCOPE=drive INTEGRATED_COURSE=2 INTEGRATED_CLASS=2 INTEGRATED_INPUT=controller INTEGRATED_LAPS=1 node tests/integrated.browser.mjs
```

Set `GAME_URL` to the isolated approved snapshot. Use `INTEGRATED_DRIVE_SECONDS` for a short throughput pilot, then set the wall budget for the complete trial on that renderer and host. Desktop drives use the game's LOW-RES setting at 480 × 300 unless `INTEGRATED_DRIVE_VIEWPORT` overrides it. On expiry the report includes elapsed wall time, draw and memory samples, and the completed motion trace. Use separate full-size renders for visual acceptance. Omit `INTEGRATED_LAPS` to drive the selected class to its real results screen and verify the saved record.
