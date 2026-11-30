# Course geography

The flat racing lane meets a single inclined shoulder. The shoulder crosses the collision rail at wing height: steer into it and the craft scrapes the edge rather than climbing it. Outside the rail the shoulder continues to the terrain. Broad diagonal stripes follow both shoulders through straights and bends. All eight circuits use chalk paint over graphite on the banks. Scuffs expose the road surface, and local lighting shades the paint. Fork medians open only where the two roads separate.

Palm Breaker’s coastal headlands, Solar Array’s sandstone pass, Faultline’s quarry bench, Cinderline’s basalt, Whiteout’s ice and Monsoon’s dry lock use graded native ground. Noctilucent combines reclaimed harbor land and working crossings. Vesper runs through paved roof plazas on occupied podiums above a separate street level.

`road-cross-section.ts` builds the visible shoulder around the racing bounds. `road-ground-profile.ts` identifies bridges, tunnel plinths and gaps. Natural ground and Vesper’s paving meet the outer crown; exposed spans have their own supporting fascia and piers. The simulation uses the racing deck, original rail profile and its own terrain heightfield for suspension, weapon impacts, camera clearance and recovery. A jump keeps its open launch and receiving area.

The OpenAI-image reference in [art/terrain-geography-reference.png](art/terrain-geography-reference.png) guides landform and foundation design; it is not a gameplay screenshot. Generated with `gpt-image-2.5-flare` on 11 November 2026.

CPU checks cover real mesh/height agreement, complete route clearances, open jump ravines, foundation footprints, transformed rock grounding and swept contact through intermediate terrain ridges. Visual acceptance requires full-route chase/first-person inspection and actual keyboard/touch runs; software-renderer timings are not mobile-device measurements.
