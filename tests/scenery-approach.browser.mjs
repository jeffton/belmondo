import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const devices = {
  desktop: { width: 1000, height: 625 },
  mobile: { width: 390, height: 844 },
};
const fps = 15;
const renderHz = 30;
const cases = [
  ["sluice", "MONSOON", 0.354, 0, 0.54, 3, 0, ["desktop", "mobile"]],
  ["receiver", "SOLAR", 0.634, 0, 0.68, 2.75, 0, ["desktop", "mobile"]],
  ["quay", "NOCTILUCENT", 0.792, 0, 0.74, 2.35, 0, ["desktop", "mobile"]],
];
const fixture = fileURLToPath(import.meta.url);
const repo = fileURLToPath(new URL("..", import.meta.url));
const verifiedPaths = [
  "src",
  "public",
  "package.json",
  "package-lock.json",
  "tsconfig.json",
  "tests/helpers/player-pilot.js",
  "tests/pilot-inputs.js",
];

function lockedTime(lock, phase, warmupFrames) {
  if (lock === undefined) return null;
  if (lock !== "first-frame") return Number(lock);
  const draws = ((warmupFrames + 1) * renderHz) / fps;
  for (let i = 0; i < draws; i++) phase += 1 / renderHz;
  return phase;
}

async function capture() {
  const shots = process.env.CASES
    ? JSON.parse(await readFile(process.env.CASES, "utf8"))
    : cases;
  const lock = process.env.LOCK_LANDMARK_PHASE;
  if (lock !== undefined && lock !== "first-frame") {
    assert(
      lock.trim() && Number.isFinite(Number(lock)),
      "Invalid landmark lock phase",
    );
  }
  const root = resolve(process.env.SOURCE_ROOT || ".");
  const out = resolve(process.env.ARTIFACT_DIR);
  const head = git(repo, [
    "rev-parse",
    `${process.env.SOURCE_SHA || "HEAD"}^{commit}`,
  ]).trim();
  const source = await verifySource(root, head);
  const harness = createHash("sha256")
    .update(await readFile(fixture))
    .digest("hex");
  await mkdir(out);
  const server = await createServer({
    root,
    cacheDir: `${out}/vite-cache`,
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  let browser;
  const report = { head, source, harness, fps, cases: {} };
  try {
    await server.listen();
    browser = await chromium.launch({
      args: [
        "--no-sandbox",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
      ],
    });
    for (const shot of shots) {
      const [id, course, station, branch, warmup, seconds, phase, viewports] =
        shot;
      const warmupFrames = Math.round(warmup * fps);
      const lockedPhase = lockedTime(lock, phase, warmupFrames);
      for (const device of viewports) {
        const key = `${id}-${device}`;
        const viewport = devices[device];
        const page = await browser.newPage({
          viewport,
          isMobile: device === "mobile",
          hasTouch: device === "mobile",
        });
        const errors = [];
        const dir = `${out}/${key}`;
        await mkdir(dir, { recursive: true });
        try {
          page.on("pageerror", (error) => errors.push(error.message));
          page.on("console", (message) => {
            if (message.type() === "error") errors.push(message.text());
          });
          await page.route("**/__scenery-approach__.html", (route) =>
            route.fulfill({
              contentType: "text/html",
              body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#000}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
            }),
          );
          await page.goto(
            `${server.resolvedUrls.local[0]}__scenery-approach__.html`,
          );
          await page.evaluate(prepare, {
            course,
            station,
            branch,
            phase,
            fps,
            renderHz,
            lockedPhase,
          });
          const start = await page.evaluate(
            (frames) => window.advance(frames),
            warmupFrames,
          );
          const frames = [];
          for (let index = 0; index < Math.round(seconds * fps); index++) {
            const frame = await page.evaluate(() => window.advance(1));
            assert.deepEqual(
              frame.canvas,
              [
                Math.round(viewport.width * 0.55),
                Math.round(viewport.height * 0.55),
              ],
              key,
            );
            assert(
              frame.station > (frames.at(-1) || start).station,
              `${key}: flight stopped progressing`,
            );
            if (index === 0 && lock === "first-frame") {
              assert.equal(frame.sceneTime, lockedPhase, key);
            }
            frames.push(frame);
            await page.screenshot({
              path: `${dir}/${String(index).padStart(4, "0")}.png`,
            });
          }
          assert.deepEqual(errors, [], key);
          report.cases[key] = { shot, viewport, lockedPhase, start, frames };
          console.log(
            `${key}: ${frames.length} frames, ${frames[0].station.toFixed(1)}–${frames.at(-1).station.toFixed(1)} m`,
          );
        } finally {
          await page.close();
        }
      }
    }
  } finally {
    try {
      await browser?.close();
    } finally {
      await server.close();
    }
  }
  assert.equal(await verifySource(root, head), source);
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
}

async function prepare({
  course,
  station,
  branch,
  phase,
  fps,
  renderHz,
  lockedPhase,
}) {
  const source = await (await fetch("/src/world.ts")).text();
  const threePath = source.match(/from\s+["']([^"']*\/three\.js[^"']*)["']/)[1];
  const [
    THREE,
    { World },
    { Race, CRAFT },
    { makeTrack, TRACK_INDEX },
    { playerPilot },
  ] = await Promise.all([
    import(threePath),
    import("/src/world.ts"),
    import("/src/race.ts"),
    import("/src/track.ts"),
    import("/tests/helpers/player-pilot.js"),
  ]);
  const track = makeTrack(TRACK_INDEX[course]);
  const world = new World(document.querySelector("canvas"));
  world.quality = "retro";
  world.resize();
  world.setView("chase");
  const loaded = new Promise((resolve, reject) => {
    const deadline = AbortSignal.timeout(30_000);
    deadline.addEventListener(
      "abort",
      () => reject(new Error(`Assets did not load for ${course}`)),
      { once: true },
    );
    THREE.DefaultLoadingManager.onLoad = resolve;
    THREE.DefaultLoadingManager.onError = (url) => reject(new Error(url));
  });
  world.build(track);
  if (lockedPhase !== null) {
    const environment = world.environment;
    const animate = environment.animateLandmark;
    if (!animate) throw Error(`${course}: no landmark callback to lock`);
    environment.animateLandmark = () => animate.call(environment, lockedPhase);
  }
  const race = new Race(
    track,
    1,
    "trial",
    0,
    world.environment.terrain.simulation,
  );
  const p = race.player;
  const s = station * track.length;
  const frame = track.frame(s, branch);
  const speed = 120;
  race.countdown = 0;
  p.s = p.contactS = s;
  p.branch = p.contactBranch = branch;
  p.position.copy(frame.p).addScaledVector(frame.up, 2.2);
  p.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
  p.pitch = -Math.asin(frame.tangent.y);
  p.velocity.copy(frame.tangent).multiplyScalar(speed);
  p.speed = speed;
  p.gate = Math.floor(station * 32) + 1;
  p.checkpoint = { s, branch, gate: p.gate };
  world.time = phase;
  world.setupRacers(race, CRAFT);
  await loaded;

  let ticks = 0;
  window.advance = (frames) => {
    for (let i = 0; i < frames; i++) {
      for (let j = 0; j < 120 / fps; j++) {
        race.update(1 / 120, playerPilot(track, p, branch, 0));
        if (p.recoveredThisStep)
          throw Error(`${course}: unexpected recovery at ${p.contactS}`);
        ticks++;
        if ((j + 1) % (120 / renderHz) === 0) world.draw(race, 1 / renderHz);
      }
    }
    const { calls, triangles } = world.renderer.info.render;
    return {
      sceneTime: world.time,
      ticks,
      station: p.contactS,
      position: p.position.toArray(),
      speed: p.speed,
      grounded: p.grounded,
      shield: p.shield,
      branch: p.branch,
      camera: [
        ...world.camera.position.toArray(),
        ...world.camera.quaternion.toArray(),
        world.camera.fov,
      ],
      canvas: [
        world.renderer.domElement.width,
        world.renderer.domElement.height,
      ],
      calls,
      triangles,
    };
  };
}

async function verifySource(root, head) {
  const tree = git(repo, ["ls-tree", "-rz", head, "--", ...verifiedPaths]);
  const entries = tree
    .split("\0")
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf("\t");
      return {
        path: line.slice(tab + 1),
        blob: line.slice(0, tab).split(" ")[2],
      };
    });
  const paths = entries.map(({ path }) => path);
  const hashes = git(
    root,
    ["hash-object", "--stdin-paths"],
    `${paths.join("\n")}\n`,
  )
    .trim()
    .split("\n");
  for (const [i, { path, blob }] of entries.entries()) {
    assert.equal(hashes[i], blob, `${path} does not match ${head}`);
  }
  const contents = await Promise.all(
    ["src", "public"].map((dir) =>
      readdir(`${root}/${dir}`, { recursive: true, withFileTypes: true }),
    ),
  );
  const files = contents
    .flat()
    .filter((file) => !file.isDirectory())
    .map((file) => relative(root, resolve(file.parentPath, file.name)));
  assert.deepEqual(
    files.sort(),
    paths.filter((path) => /^(src|public)\//.test(path)).sort(),
    "Unexpected product files",
  );
  return createHash("sha256").update(tree).digest("hex");
}

function git(root, args, input) {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    input,
  });
}

async function compare(baseDir, candidateDir) {
  const [base, candidate] = await Promise.all(
    [baseDir, candidateDir].map(async (dir) =>
      JSON.parse(await readFile(`${dir}/report.json`, "utf8")),
    ),
  );
  assert.equal(base.fps, candidate.fps);
  assert.equal(base.harness, candidate.harness);
  assert.deepEqual(Object.keys(base.cases), Object.keys(candidate.cases));
  const matches = [];
  for (const [key, before] of Object.entries(base.cases)) {
    const after = candidate.cases[key];
    assert.deepEqual(after.shot, before.shot, key);
    assert.deepEqual(after.viewport, before.viewport, key);
    assert.equal(after.frames.length, before.frames.length, key);
    if (after.lockedPhase !== null || before.lockedPhase !== null) {
      assert.equal(
        base.head,
        candidate.head,
        `${key}: lock proof must use the same commit`,
      );
      assert.equal(
        base.source,
        candidate.source,
        `${key}: lock proof must use the same files`,
      );
      assert(
        (before.lockedPhase === null) !== (after.lockedPhase === null),
        `${key}: lock proof needs one normally animated pass`,
      );
    }
    function match(a, b, index) {
      const {
        calls: beforeCalls,
        triangles: beforeTriangles,
        ...beforeState
      } = a;
      const { calls: afterCalls, triangles: afterTriangles, ...afterState } = b;
      assert.deepEqual(
        afterState,
        beforeState,
        `${key} frame ${index}: unmatched flight/camera`,
      );
      return { beforeCalls, afterCalls, beforeTriangles, afterTriangles };
    }
    match(before.start, after.start, "warmup");
    const frames = before.frames.map((frame, i) =>
      match(frame, after.frames[i], i),
    );
    matches.push({
      key,
      phase: before.shot[6],
      lockedPhases: [before.lockedPhase, after.lockedPhase],
      frames,
    });
  }
  console.log(
    JSON.stringify(
      {
        base: base.head,
        candidate: candidate.head,
        samplesPerSimSecond: base.fps,
        matches,
      },
      null,
      2,
    ),
  );
}

const [base, candidate] = process.argv.slice(2);
if (base) await compare(base, candidate);
else await capture();
