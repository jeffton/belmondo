import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  copyFile,
  mkdtemp,
  readdir,
  rm,
  symlink,
  writeFile,
  readFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { buildReceipt, sourceReceipt } from "./bank-redesign-provenance.mjs";

const desktop = { width: 1000, height: 625 };
const mobile = { width: 390, height: 844 };
const scenarios = [
  {
    id: "night-freight-trial",
    course: "NOCTILUCENT",
    u: 0.112,
    mode: "trial",
    quality: "high",
    viewport: desktop,
  },
  {
    id: "night-freight-pack-lowres",
    course: "NOCTILUCENT",
    u: 0.112,
    mode: "race",
    quality: "retro",
    viewport: mobile,
  },
  {
    id: "vesper-market-pack",
    course: "VESPER",
    u: 0.515,
    branch: -1,
    mode: "race",
    quality: "high",
    viewport: desktop,
  },
  {
    id: "solar-trial-lowres",
    course: "SOLAR",
    u: 0.4,
    mode: "trial",
    quality: "retro",
    viewport: mobile,
  },
].map((scenario) => ({
  warm: 20,
  frames: 40,
  branch: 0,
  craft: 1,
  speedClass: 0,
  speed: 110,
  view: "chase",
  ...scenario,
}));
const metrics = ["submitMs", "completeMs", "calls", "triangles"];
const html = `<!doctype html><link rel="icon" href="data:,">
<style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style>
<canvas></canvas><script type="module" src="/lighting-performance.fixture.mjs"></script>`;

function scenarioResult(config, sample) {
  const { rows, ...state } = sample;
  const { width, height } = config.viewport;
  const scale = config.quality === "retro" ? 0.55 : 1;
  assert.deepEqual(state.viewport, [width, height]);
  assert.deepEqual(state.canvas, [
    Math.round(width * scale),
    Math.round(height * scale),
  ]);
  assert.deepEqual(state.drawingBuffer, state.canvas);
  assert.equal(state.devicePixelRatio, 1);
  assert.equal(state.view, config.view);
  assert.equal(state.quality, config.quality);
  assert.equal(state.mode, config.mode);
  assert.equal(state.racers, config.mode === "race" ? 8 : 1);
  assert.equal(state.steps, 2 * (config.warm + config.frames));
  assert.equal(rows.length, config.frames);
  assert.match(state.renderer, /SwiftShader/i);
  assert(
    rows.every(
      (row) =>
        row.calls > 0 && row.triangles > 0 && row.completeMs >= row.submitMs,
    ),
  );
  const poses = rows.map((row) => row.state);
  const first = poses[0].racers[0];
  const last = poses.at(-1).racers[0];
  assert(
    last[1] > first[1] &&
      Math.min(...poses.map((pose) => pose.racers[0][3])) > 50,
    `${config.id}: expected a continuously moving player`,
  );
  state.poseHash = createHash("sha256")
    .update(JSON.stringify(poses))
    .digest("hex");
  state.first = poses[0];
  state.last = poses.at(-1);

  const stats = Object.fromEntries(
    metrics.map((key) => {
      const values = rows.map((row) => row[key]).sort((a, b) => a - b);
      const quantile = (q) => values[Math.ceil(values.length * q) - 1];
      return [key, { p50: quantile(0.5), p95: quantile(0.95) }];
    }),
  );
  return {
    config,
    state,
    stats,
    samples: rows.map(({ state, ...row }) => row),
  };
}

async function run(target, revision, output, selected) {
  const source = await sourceReceipt(target, revision);
  const selectedScenarios = scenarios.filter(
    ({ id }) => !selected || id === selected,
  );
  assert(selectedScenarios.length, `Unknown scene: ${selected}`);
  const root = await mkdtemp(join(tmpdir(), "belmondo-lighting-render-"));
  let server, browser;
  try {
    await Promise.all([
      writeFile(join(root, "index.html"), html),
      copyFile(
        new URL("./lighting-performance.fixture.mjs", import.meta.url),
        join(root, "lighting-performance.fixture.mjs"),
      ),
      ...["src", "tests", "node_modules"].map((item) =>
        symlink(join(target, item), join(root, item)),
      ),
    ]);
    const options = {
      root,
      configFile: false,
      logLevel: "error",
      build: { copyPublicDir: false },
    };
    await build(options);
    const fixtureBuild = await buildReceipt(join(root, "dist"));
    const publicPath = join(target, "public");
    await Promise.all(
      (await readdir(publicPath)).map((item) =>
        symlink(join(publicPath, item), join(root, "dist", item)),
      ),
    );
    server = await preview({
      ...options,
      preview: { host: "127.0.0.1", port: 0 },
    });
    browser = await chromium.launch({
      args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
    });
    const report = {
      source,
      fixtureBuild,
      browser: browser.version(),
      rows: [],
    };
    for (const config of selectedScenarios) {
      const page = await browser.newPage({ viewport: config.viewport });
      try {
        const errors = [];
        page.on("pageerror", (error) => errors.push(error.message));
        page.on("console", (message) => {
          if (message.type() === "error") errors.push(message.text());
        });
        page.on("response", (response) => {
          if (response.status() >= 400)
            errors.push(`${response.status()} ${response.url()}`);
        });
        await page.goto(server.resolvedUrls.local[0]);
        await page.waitForFunction(() => window.benchmarkLighting);
        const sample = await page.evaluate(
          (config) => window.benchmarkLighting(config),
          config,
        );
        assert.deepEqual(errors, [], config.id);
        const row = scenarioResult(config, sample);
        report.rows.push(row);
        console.log(config.id, JSON.stringify(row.stats));
      } finally {
        await page.close();
      }
    }
    await writeFile(output, JSON.stringify(report, null, 2) + "\n");
  } finally {
    await browser?.close();
    if (server) await new Promise((done) => server.httpServer.close(done));
    await rm(root, { force: true, recursive: true });
  }
}

async function compare(beforePath, afterPath) {
  const [before, after] = await Promise.all(
    [beforePath, afterPath].map(async (path) =>
      JSON.parse(await readFile(path, "utf8")),
    ),
  );
  assert(before.source.verified && after.source.verified);
  assert.equal(before.browser, after.browser, "Different Chromium versions");
  assert.deepEqual(
    before.rows.map((row) => row.config),
    after.rows.map((row) => row.config),
  );
  console.log(
    `${before.source.revision} → ${after.source.revision} (Chromium SwiftShader; not hardware FPS)`,
  );
  for (const [i, baseline] of before.rows.entries()) {
    const candidate = after.rows[i];
    assert.deepEqual(baseline.state, candidate.state, baseline.config.id);
    console.log(
      baseline.config.id,
      JSON.stringify(
        Object.fromEntries(
          metrics.map((key) => [
            key,
            Object.fromEntries(
              ["p50", "p95"].map((q) => [
                q,
                [baseline.stats[key][q], candidate.stats[key][q]],
              ]),
            ),
          ]),
        ),
      ),
    );
  }
}

const args = process.argv.slice(2);
if (args.length === 3 && args[0] === "--compare") {
  await compare(args[1], args[2]);
} else {
  assert(
    args.length === 3 || args.length === 4,
    "Usage: node tests/lighting-performance.browser.mjs ROOT REVISION OUTPUT.json [SCENARIO] | --compare BEFORE.json AFTER.json",
  );
  await run(resolve(args[0]), args[1], resolve(args[2]), args[3]);
}
