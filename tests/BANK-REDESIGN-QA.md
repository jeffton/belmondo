# Guideway renovation QA

Use separate disposable source trees for each revision. The controlled browser
fixture copies its three files into that tree and creates a separate `qa-dist`;
do not run two controlled captures against the same tree concurrently. The actual
app check serves the normal `dist`, using no mocked scene or worker.

```sh
rev=$(git rev-parse HEAD)
mkdir -p "$snapshot"
git archive "$rev" | tar -x -C "$snapshot"
ln -s "$PWD/node_modules" "$snapshot/node_modules"
(cd "$snapshot" && npm run build)
node tests/bank-redesign.browser.mjs "$snapshot" "$output/chase" "$rev"
REPEATS=1 node tests/bank-redesign-app.browser.mjs "$snapshot" "$output/app.json" "$rev"
cp tests/bank-redesign-{provenance,race}.mjs "$snapshot/tests/"
BELMONDO_REPO="$PWD" CLASS=0 sh -c 'cd "$1" && node tests/bank-redesign.race.mjs "$2" "$3"' \
  sh "$snapshot" "$output/pack.json" "$rev"
```

Pair identically named chase, portrait and profile frames. The chase fixture
moves a controlled C1 grid through the same authored station and world-space
pose in both revisions. These shots exercise the production renderer, craft
models, LOWRES scaling and chase camera, not full production-app input.

For a driving comparison, record `DRIVES` (JSON arrays: course, station
fraction, branch, side, approach settings) on the baseline. Run the candidate
with the same cases, `VERIFY_PHYSICS=1`, and `REPLAY` pointing to the baseline
report. The same controls feed four 120 Hz physics steps per output frame.
The comparison checks craft pose, rail contact, recovery, and road support;
the striped banks are scenery, not a new driving surface.
`DRIVE_ONLY=1` suppresses the standard 24-shot matrix. `EXTRAS`
accepts arrays of label, course, station, branch, framing (`false`, `low`,
`bridge`) and side. Example drive cases:

```sh
export DRIVES='[[0,0.568,0,1,{"approach":1.6,"bank":5.9,"damping":0.45}],[6,0.164,0,-1,{"approach":1.6,"bank":5.9,"damping":0.25}]]'
```

The full pack test makes all eight racers NPCs and disables firing to isolate
driving, keeping pickups and collisions active. A grid sanity check runs for
each craft/class combination. Reports show finish ordering and count, rescues,
rail touches and simulation execution time to compare with the same baseline
case.

Render counters are descriptive; SwiftShader timing is not target device FPS.
The presentable cold-start mark covers the first real app navigation. Later
course loads occur inside that page and use the actual worker and staged scene.
Reports identify an exact tree using per-file Git blob checks and hash the
built artifacts separately. `diagnostics-only` is an explicitly unverified
working-tree smoke option.
