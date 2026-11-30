# Moving landmarks: native chase evidence

`scenery-approach.browser.mjs` captures the actual `Race` and `World` in Chromium SwiftShader, using LOWRES chase on desktop (1000 × 625) and mobile portrait (390 × 844). A trial craft is staged once before the approach. The existing feedback pilot supplies legal controls at 120 Hz, and the normal chase camera settles during warm-up. No race state or camera is repositioned during a run.

## Matched capture

From the BELMONDO checkout, after installing its locked dependencies:

```sh
npx playwright install chromium
qa=$(mktemp -d)
base=1c3c48d
candidate=64788590cec95b6788072e544233258975da8480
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
