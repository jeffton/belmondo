# Lighting performance comparison

Run from the checkout containing this harness. Each target is a clean local worktree at the supplied revision, with its locked dependencies installed. The harness verifies the tracked source and builds a temporary Vite fixture from the target's actual World and Race. It does not launch the game UI or write into either target.

```sh
node tests/lighting-performance.browser.mjs /path/to/baseline 975f34a /tmp/lighting-before.json
node tests/lighting-performance.browser.mjs /path/to/candidate <sha> /tmp/lighting-after.json
node tests/lighting-performance.browser.mjs --compare /tmp/lighting-before.json /tmp/lighting-after.json
```

Append one scenario ID for a pilot: `night-freight-trial`, `night-freight-pack-lowres`, `vesper-market-pack`, or `solar-trial-lowres`. Run serially on the same host without competing captures; repeat close results in alternating order.

Each scene uses the chase camera, Raptor in Induction class, a real one- or eight-craft race, two 120 Hz physics steps per 60 Hz render, 20 untimed warm frames and 40 measured frames. The comparison rejects differences in the sampled craft and camera trajectories, race settings, renderer, or drawing buffer. The run fails on browser, shader, asset, or GL errors.

Timings report p50/p95 of CPU submission (`World.draw`) and that same draw through framebuffer readback and completed GL work. Physics is outside the measurement. Readback and synchronization add overhead; submission can include driver stalls. Calls and triangles are Three's per-draw counters. Chromium SwiftShader numbers are relative diagnostics, not hardware GPU time, frame-rate, or mobile device claims.
