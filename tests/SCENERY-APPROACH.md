# Moving landmarks: native chase evidence

`scenery-approach.browser.mjs` captures the actual `Race` and `World` in Chromium SwiftShader, using LOWRES chase on desktop (1000 × 625) and mobile portrait (390 × 844). A trial craft is staged once before the approach. The existing feedback pilot supplies legal controls at 120 Hz, and the normal chase camera settles during warm-up. No race state or camera is repositioned during a run.

## Matched capture

From the BELMONDO checkout, after installing its locked dependencies:

```sh
npx playwright install chromium
qa=$(mktemp -d)
base=1c3c48d
candidate=3dbdaf7dc768cd36b5cbf56b8b557828a49c4dbf
for sha in "$base" "$candidate"; do
  mkdir "$qa/$sha-src"
  git archive "$sha" | tar -x -C "$qa/$sha-src"
  ln -s "$PWD/node_modules" "$qa/$sha-src/node_modules"
done
```

Use these windows for the release comparison, including the quay's closest pass at about `.850`:

```sh
printf '%s\n' '[
  ["sluice","MONSOON",0.354,0,0.54,3,0,["desktop","mobile"]],
  ["receiver","SOLAR",0.634,0,0.68,2.75,0,["desktop","mobile"]],
  ["quay","NOCTILUCENT",0.792,0,0.74,3.2,0,["desktop","mobile"]]
]' > "$qa/shots.json"

for sha in "$base" "$candidate"; do
  SOURCE_ROOT="$qa/$sha-src" SOURCE_SHA="$sha" \
    ARTIFACT_DIR="$qa/$sha" CASES="$qa/shots.json" \
    node tests/scenery-approach.browser.mjs
done
node tests/scenery-approach.browser.mjs "$qa/$base" "$qa/$candidate" > "$qa/matched.json"
```

Shot fields: label, course, initial lap fraction, branch, warm-up seconds, capture seconds, initial world time and device list. The strongest windows are about `.38–.40` for Monsoon, `.65–.68` for Solar (earlier on portrait) and `.824–.850` for Noctilucent. In the desktop view, the Monsoon gate ends up screen-left, Solar is screen-right, and the raised Noctilucent hoist approaches screen-right.

The capture verifies product files, package lockfile and pilot against the named Git tree, before and after each run. The comparator also verifies the harness hash and every sampled step's simulation time, progress, player position/status and camera pose across revisions. The output contains scene draw calls and submitted triangles at 15 samples per simulation second; the world is rendered at a fixed 30 Hz. These are workload counts, not hardware FPS, frame times or unsampled peaks.

To make a side-by-side clip (switch `shot` for the other courses and devices):

```sh
shot=quay-desktop
ffmpeg -framerate 15 -i "$qa/$base/$shot/%04d.png" \
  -framerate 15 -i "$qa/$candidate/$shot/%04d.png" \
  -filter_complex '[0:v][1:v]hstack,pad=ceil(iw/2)*2:ceil(ih/2)*2' \
  -c:v libx264 -pix_fmt yuv420p -movflags +faststart "$qa/$shot.mp4"
```

Left is baseline; right is candidate. Keep the matching report with the clips.

## Isolate mechanism motion

For Solar and Noctilucent, compare the normal pass with a second pass on the **same candidate**. The fixture calls the actual landmark animation hook with a constant phase on the locked side; the simulation, camera and other effects continue normally on both sides. `first-frame` uses the phase of each shot's first recorded frame, so the two clips start with the same mechanism pose. A numeric value locks to an explicit scene time instead.

```sh
printf '%s\n' '[
  ["receiver","SOLAR",0.634,0,0.68,2.75,0,["desktop","mobile"]],
  ["quay","NOCTILUCENT",0.792,0,0.74,3.2,0,["desktop","mobile"]],
  ["receiver-closing","SOLAR",0.634,0,0.68,2.75,1.62,["mobile"]]
]' > "$qa/motion-shots.json"

SOURCE_ROOT="$qa/$candidate-src" SOURCE_SHA="$candidate" \
  ARTIFACT_DIR="$qa/moving" CASES="$qa/motion-shots.json" \
  node tests/scenery-approach.browser.mjs
LOCK_LANDMARK_PHASE=first-frame \
  SOURCE_ROOT="$qa/$candidate-src" SOURCE_SHA="$candidate" \
  ARTIFACT_DIR="$qa/locked" CASES="$qa/motion-shots.json" \
  node tests/scenery-approach.browser.mjs
node tests/scenery-approach.browser.mjs "$qa/locked" "$qa/moving" > "$qa/motion.json"
```

The phase-zero quay pass shows unloading at race pace. To see the other phases closer, use `0.811` as the initial lap fraction, `0.40` seconds of warm-up and a two-second capture, with initial scene times `0.2` (lifting) and `4.2` (lowering). The comparison requires one normally animated pass and identical product content on both sides. It does not hold the camera still.
