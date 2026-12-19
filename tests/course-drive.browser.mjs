import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { initializeCourseDrive } from "./course-drive.fixture.mjs";

const root = resolve(
  process.env.SOURCE_ROOT ?? fileURLToPath(new URL("../", import.meta.url)),
);
function gitRef() {
  const { status, stdout } = spawnSync(
    "git",
    ["rev-parse", "--show-prefix", "HEAD"],
    {
      cwd: root,
      encoding: "utf8",
    },
  );
  const [prefix, ref] = (stdout ?? "").split(/\r?\n/);
  return status === 0 && prefix === "" ? ref : null;
}
const sourceRef = process.env.SOURCE_REF ?? gitRef();
const course = process.env.COURSE || "NOCTILUCENT";
const craft = process.env.CRAFT || "STRIKER";
const speedClass = process.env.CLASS || "c1";
const branch = Number(process.env.BRANCH ?? 0);
const required = (name) => {
  assert(
    process.env[name]?.trim(),
    `Set ${name} (normalized progress before lap wrap)`,
  );
  return Number(process.env[name]);
};
const grid = process.env.GRID === "1";
const start = grid ? null : required("START"),
  end = grid ? null : required("END");
const seedAt = grid ? null : Number(process.env.SEED_AT ?? start);
const customMarks = (
  process.env.MARKS ?? (grid ? "0,.1,.2,.3,.4,.5,.6,.7,.8,.9" : "")
)
  .split(",")
  .filter((mark) => mark.trim())
  .map(Number);
const marks = [
  ...new Set(grid ? customMarks : [start, ...customMarks, end]),
].sort((a, b) => a - b);
const fps = Number(process.env.CLIP_FPS ?? 0);
const clipStart = grid ? null : Number(process.env.CLIP_START ?? start);
const minShield = Number(process.env.MIN_SHIELD ?? 100);
const startSpeed =
  process.env.START_SPEED === undefined
    ? null
    : Number(process.env.START_SPEED);
const stallSeconds = Number(process.env.STALL_SECONDS ?? 12);
const viewport = process.env.VIEWPORT || "desktop";
const view =
  process.env.VIEW || (viewport === "portrait" ? "cockpit" : "chase");
const quality = process.env.QUALITY || "retro";
const gpu = process.env.GPU || "sample";
const dimensions = {
  desktop: { width: 1000, height: 625 },
  portrait: { width: 390, height: 844 },
  landscape: { width: 844, height: 390 },
};
if (grid) {
  assert(
    customMarks.every((mark) => Number.isFinite(mark) && mark >= 0),
    "Grid MARKS must be finite and nonnegative",
  );
  assert(
    minShield >= 0 && minShield <= 100,
    "MIN_SHIELD must be within 0..100",
  );
} else {
  assert(
    seedAt >= 0 && seedAt <= start && start < end && end < 1,
    "Require 0 <= SEED_AT <= START < END < 1",
  );
  assert(
    customMarks.every((mark) => mark >= start && mark <= end),
    "MARKS must lie inside START..END",
  );
}
assert([-1, 0, 1].includes(branch), "BRANCH: -1, 0 or 1");
assert(
  Number.isInteger(fps) && fps >= 0 && fps <= 60,
  "CLIP_FPS: 0 (off) or 1..60",
);
assert(
  grid || (clipStart >= start && clipStart <= end),
  "CLIP_START must be inside START..END",
);
assert(
  startSpeed === null || (Number.isFinite(startSpeed) && startSpeed >= 0),
  "START_SPEED must be nonnegative and finite",
);
assert(
  stallSeconds > 0 && Number.isFinite(stallSeconds),
  "STALL_SECONDS must be positive and finite",
);
assert(
  Object.hasOwn(dimensions, viewport) &&
    ["chase", "cockpit"].includes(view) &&
    ["retro", "clean"].includes(quality) &&
    ["sample", "all"].includes(gpu),
  "Invalid view, quality or GPU policy",
);
const env = {
  grid,
  course,
  seedAt,
  start,
  end,
  marks,
  branch,
  craft,
  speedClass,
  startSpeed,
  stallSeconds,
  fps,
  clipStart,
  viewport,
  view,
  quality,
  gpu,
};
assert(
  process.env.ARTIFACT_DIR,
  "Set ARTIFACT_DIR to a fresh capture directory",
);
const out = resolve(process.env.ARTIFACT_DIR);
await mkdir(resolve(out, ".."), { recursive: true });
await mkdir(out);

const rows = [],
  clips = [],
  events = [],
  pageErrors = [];
function markName(mark) {
  const full = String(mark);
  const rounded = mark.toFixed(3);
  return Number(rounded) === mark ? rounded : full;
}

async function saveSample(sample) {
  events.push(...sample.events);
  if (!sample.png) return;
  const image = Buffer.from(sample.png, "base64");
  if (sample.clipFrame !== null) {
    const file = `clip-${String(sample.clipFrame).padStart(6, "0")}.png`;
    await writeFile(join(out, file), image);
    clips.push({ file, ...sample.row });
  }
  if (sample.special) {
    const file = `${sample.special}.png`;
    await writeFile(join(out, file), image);
    rows.push({ special: sample.special, file, ...sample.row });
  }
  for (const { mark, target } of sample.attained) {
    const file = `u-${markName(mark)}.png`;
    await writeFile(join(out, file), image);
    rows.push({ mark, target, file, ...sample.row });
  }
}

const server = await createServer({
  root,
  configFile: false,
  server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
});
let browser, setup, terminal, failure;
const timer = Date.now();
try {
  await server.listen();
  browser = await chromium.launch({
    args: [
      "--no-sandbox",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
    ],
  });
  const page = await browser.newPage({ viewport: dimensions[viewport] });
  const url = new URL(server.resolvedUrls.local[0]);
  page.on("pageerror", (e) => pageErrors.push(e.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  await page.route("**/*", (route) => {
    const req = new URL(route.request().url());
    if (req.origin !== url.origin) return route.abort();
    if (req.pathname === "/__course_drive__.html")
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><meta name=viewport content='width=device-width, initial-scale=1'><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>",
      });
    return route.continue();
  });
  await page.goto(new URL("__course_drive__.html", url).href);
  const { setup: session, first } = await page.evaluate(
    initializeCourseDrive,
    env,
  );
  setup = session;
  let sample = first;
  for (;;) {
    await saveSample(sample);
    if (sample.error || sample.done) {
      terminal = sample.row;
      if (sample.error)
        throw Error(
          `${sample.error} at u=${terminal.progress} (tick ${terminal.steps})`,
        );
      break;
    }
    sample = await page.evaluate(() => window.advanceCourseDrive());
  }
  assert.deepEqual(pageErrors, []);
  const { width, height } = dimensions[viewport];
  const scale = quality === "retro" ? 0.55 : Math.min(1, 1500 / width);
  assert.deepEqual(
    setup.canvas,
    [Math.round(width * scale), Math.round(height * scale)],
    "Render-buffer dimensions",
  );
  assert.deepEqual(
    rows.filter((row) => row.mark !== undefined).map(({ mark }) => mark),
    setup.markPlan.map(({ mark }) => mark),
    "Missing or out-of-order marks",
  );
  if (grid) {
    const route = terminal.route;
    const activeFork = setup.split[1] > setup.split[0];
    const failures = [];
    if (
      !setup.gridCountdown ||
      rows[0].special !== "grid" ||
      rows[0].speed !== 0 ||
      rows[0].lap !== 1 ||
      terminal.lap !== 2 ||
      route.lapTimes.length !== 1 ||
      !(route.lapTimes[0] > 0) ||
      terminal.gate !== setup.finishGate
    )
      failures.push("Expected stock starting grid and an ordered first lap");
    if (route.minShield < minShield)
      failures.push(
        `Shield reached ${route.minShield}, expected >= ${minShield}`,
      );
    if (route.outside[-1] || route.outside[1] || !route.outside[0])
      failures.push("Expected main branch outside the fork");
    if (activeFork && route.midpoint?.branch !== setup.pilotBranch)
      failures.push(
        `Fork midpoint drove ${route.midpoint?.branch}, requested ${setup.pilotBranch}`,
      );
    assert(!failures.length, failures.join("; "));
  }
  console.log(
    `Captured ${rows.length} stills and ${clips.length} clip frames: ${out}`,
  );
} catch (error) {
  failure = error.message;
  throw error;
} finally {
  await Promise.all([
    browser?.close(),
    server.close(),
    writeFile(
      join(out, "report.json"),
      JSON.stringify(
        {
          sourceRoot: root,
          sourceRef,
          ...env,
          simulationHz: 120,
          worldDrawHz: 60,
          setup,
          rows,
          clips,
          events,
          terminal,
          failure,
          pageErrors,
          ...(grid ? { minShield } : {}),
          elapsedMs: Date.now() - timer,
        },
        null,
        2,
      ),
    ),
  ]);
}
