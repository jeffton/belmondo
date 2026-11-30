# Course geography

The racing floor and its sloping banks share a mesh profile. The lane stays level across the flat section; the suspension follows the bank when the craft steers beyond it. The bank’s outer crown is the boundary with the surrounding land, not an impact barrier. Fork medians open only once there is room between the two roads.

Palm Breaker’s coastal headlands, Solar Array’s sandstone pass, Faultline’s quarry bench, Cinderline’s basalt, Whiteout’s ice and Monsoon’s dry lock use graded native ground. Noctilucent combines reclaimed harbor land and working crossings. Vesper runs through paved roof plazas on occupied podiums above a separate street level.

`road-cross-section.ts` supplies the road triangles for rendering and suspension. `road-ground-profile.ts` identifies genuine bridges, tunnels and gaps. Natural ground and Vesper’s paving use the same crown vertices as the road. `terrain.ts` supplies the land surface and swept ground contact; surface contact alone never grants a sector gate or a pickup. Only engineered spans have exposed structure, protective faces and piers. A jump has an open launch and receiving area.

The OpenAI-image reference in [art/terrain-geography-reference.png](art/terrain-geography-reference.png) guides landform and foundation design; it is not a gameplay screenshot. Generated with `gpt-image-2.5-flare` on 11 November 2026.

CPU checks cover real mesh/height agreement, complete route clearances, open jump ravines, foundation footprints, transformed rock grounding and swept contact through intermediate terrain ridges. Visual acceptance requires full-route chase/first-person inspection and actual keyboard/touch runs; software-renderer timings are not mobile-device measurements.
