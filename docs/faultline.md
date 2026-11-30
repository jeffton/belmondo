# FAULTLINE

Fifth circuit: a reclaimed highland megaquarry. The upper-rim esses lead to two independent alignments: the elevated **BENCH**, exposed above the excavation, and the descending **BORE**, enclosed by copper-coloured mineral walls. A shared launch crosses the central pit. Lower extraction shelves weave beneath the high approach before climbing through the reclaimed uplands.

## Driving

The physical launch arc begins with zero additional slope and curvature, then progressively steepens into takeoff. Its roughly 253-metre opening retains a broad, lower receiving apron. Craft follow the ordinary ballistic integrator: pitch and finite TURBO affect flight, but neither added lift, steering assistance nor landing repositioning is applied. The mandatory flight does not require TURBO or a boost pad.

BORE and BENCH use independently authored three-dimensional curves, with distinct elevation and corner profiles. BORE compresses into a rising exit; BENCH crests and descends into the shared launch setup. Connected, coplanar entry and exit decks permit lane selection. The quarry bench meets the native hillside; the transport bore retains its protective lining. Each route has its own ordered sectors. Weapon rewards are equal on both routes.

After the clear receiving apron, a compact extraction circuit links sustained 175-unit corners, staggered apexes and climbing releases. Technical sections narrow to 19 units; the reclaimed climb opens to 23. Entering a reversal too fast costs the following line, while differential airbraking provides rotation. Tangent-matched joins preserve the receiving straight and home approach. Terrain, banking, projection, scenery and pickups follow the physical deck. Race controls and physics are unchanged.

Both selected routes carry three boost and six weapon pads. Branch rewards are equal; laterally offset weapons invite a different preparation line, and a reclaimed-climb boost rewards the exit from the technical sequence. The ballistic launch and receiving apron remain clear of pickups.

Recovery distinguishes forward airborne travel inside the receiving straight from lost racers. Sideways loss, stalling, reversal, passing the receiving straight and falling below the road retain recovery. Post-finish presentation does not alter the frozen race result.

## Landscape

Warm ironstone, chalk, copper and slate bands separate the quarry faces. Grassy benches, highland groves, gorse and rock outcrops break up the reclaimed rim. Turquoise water fills a retained cut beside BENCH and collects in the abandoned sump; the working excavator stands on its dry extraction apron. Orange and teal transfer structures, mineral-bore portals and the large excavator provide course-scale landmarks.

Visible terrain and collision queries share the worker-serialized heightfield. Scenery placement checks both split routes. Spatial instancing groups vegetation and industrial structures for frustum culling.

## Stored data

The stable layout ID is `faultline-1-finish-end`. Records, wins, trophies and previously unlocked circuits remain stored. The selected physical routes are approximately 24% shorter than the preceding layout, making historical FAULTLINE lap times incomparable; the game does not delete them. The previous seven circuits keep their geometry and identifiers.

## Verification

Ballistic tests exercise craft, speed class, pitch, TURBO and failed-flight recovery. Player-control and eight-ship simulations exercise ordered laps, both fork choices, contacts and landings through the production integrator. Geometry checks cover branch lengths, scenery clearance and the grade-separated crossing. Desktop and mobile race-camera captures cover both complete routes, the launch, landing and menu lifecycle.

Physical-distance curvature exposes an existing CINDERLINE corner at stations 0.1485–0.1490 with approximately 147-unit radius; the former station-distance calculation reported approximately 245. The previous 150-unit test claim was false there. Accepted local deck-position fixtures preserve that geometry, and an independent position-only circle checks the corrected measurement. The 95/150-unit guards elsewhere and all flight cases remain intact; CINDERLINE geometry is unchanged.

At 844×390 LOWRES, six normalized-station chase-camera views submit 1,571 draw calls and 1,074,626 triangles in total, versus 2,201 calls and 1,295,618 triangles on `d615c52`. The changed route gives different world-space views at the same stations. These are renderer submission counts, not physical-phone FPS.
