import { isDeepStrictEqual } from "node:util";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const [aPath, bPath, checksPath] = process.argv.slice(2);
if (!aPath || !bPath)
  throw Error(
    "Usage: node tests/course-drive-compare.mjs A/report.json B/report.json [art-checks.json]",
  );
const json = async (path) => JSON.parse(await readFile(path, "utf8"));
const [a, b, checks] = await Promise.all([
  json(aPath),
  json(bPath),
  checksPath ? json(checksPath) : {},
]);
const issues = [],
  diffs = [];
const equal = (name, left, right) => {
  if (!isDeepStrictEqual(left, right))
    issues.push(
      `${name} differs: ${JSON.stringify(left)} vs ${JSON.stringify(right)}`,
    );
};
const fields = (left, right, keys) =>
  keys.map((key) => [key, left[key], right[key]]);
const eqFields = (group, left, right, keys) => {
  for (const [key, l, r] of fields(left, right, keys))
    equal(`${group}.${key}`, l, r);
};
for (const [label, report] of [
  ["A", a],
  ["B", b],
]) {
  if (report.failure) issues.push(`${label}: ${report.failure}`);
  if (report.pageErrors?.length)
    issues.push(`${label} page errors: ${report.pageErrors.join("; ")}`);
  if (!report.setup || !report.terminal || !report.rows?.length)
    issues.push(`${label}: incomplete run`);
}
if (!a.terminal || !b.terminal || !a.setup || !b.setup)
  throw Error(issues.join("\n"));
equal("grid start", Boolean(a.grid), Boolean(b.grid));
eqFields("run", a, b, [
  "seedAt",
  "start",
  "end",
  "startSpeed",
  "marks",
  "fps",
  "clipStart",
  "viewport",
  "view",
  "quality",
  "gpu",
  "simulationHz",
  "worldDrawHz",
]);
eqFields("setup", a.setup, b.setup, [
  "trackIndex",
  "course",
  "trackLength",
  "finishStation",
  "requestedBranch",
  "pilotBranch",
  "initialBranch",
  "craftIndex",
  "classIndex",
  "speedClass",
  "canvas",
]);
eqFields("craft mechanics", a.setup.craft, b.setup.craft, [
  "speed",
  "thrust",
  "handling",
  "armor",
]);
equal("production events", a.events, b.events);
const physics = [
  "progress",
  "station",
  "raceStation",
  "gate",
  "lap",
  "steps",
  "raceTime",
  "sceneTime",
  "position",
  "velocity",
  "yaw",
  "pitch",
  "lateral",
  "speed",
  "branch",
  "contactBranch",
  "shield",
  "grounded",
  "deckGap",
  "camera",
  "input",
  "worldDraws",
  "trace",
];
for (const [label, report] of [
  ["A", a],
  ["B", b],
]) {
  if (!report.terminal.trace || !report.terminal.route)
    issues.push(`${label}: missing drive telemetry`);
}
eqFields("full drive", a.terminal, b.terminal, ["route", "countdown"]);
eqFields("terminal", a.terminal, b.terminal, physics);

const labelOf = (row) => row.special ?? String(row.mark);
const sampleIdentity = (row) => [
  labelOf(row),
  row.target ?? row.mark ?? null,
  row.steps,
];
equal("still sampling", a.rows.map(sampleIdentity), b.rows.map(sampleIdentity));
equal(
  "clip sampling",
  a.clips.map(({ file, steps }) => [file, steps]),
  b.clips.map(({ file, steps }) => [file, steps]),
);
const bRows = new Map(b.rows.map((row) => [labelOf(row), row]));
const bClips = new Map(b.clips.map((row) => [row.file, row]));
const aAssets = new Set(a.setup.loadedTextures),
  bAssets = new Set(b.setup.loadedTextures);
const removedAssets = [...aAssets].filter((asset) => !bAssets.has(asset));
const addedAssets = [...bAssets].filter((asset) => !aAssets.has(asset));
for (const asset of checks.requireAssets ?? []) {
  if (![...bAssets].some((loaded) => loaded.split("?")[0] === asset))
    issues.push(`Missing requested B texture: ${asset}`);
}
for (const asset of checks.forbidAssets ?? []) {
  if ([...bAssets].some((loaded) => loaded.split("?")[0] === asset))
    issues.push(`Forbidden B texture is loaded: ${asset}`);
}

const pngSignature = "89504e470d0a1a0a";
async function image(reportPath, row, dimensions, label) {
  const path = resolve(join(dirname(reportPath), row.file));
  try {
    const png = await readFile(path);
    if (png.length < 24 || png.subarray(0, 8).toString("hex") !== pngSignature)
      throw Error("not a PNG");
    equal(
      `${label} PNG dimensions`,
      [png.readUInt32BE(16), png.readUInt32BE(20)],
      dimensions,
    );
    return { path, sha: createHash("sha256").update(png).digest("hex") };
  } catch (error) {
    issues.push(`${label} missing/invalid art file: ${path}: ${error.message}`);
    return null;
  }
}
function imageRegion(path, [x, y, width, height]) {
  return execFileSync(
    "magick",
    [
      path,
      "-crop",
      `${width}x${height}+${x}+${y}`,
      "+repage",
      "-depth",
      "8",
      "rgba:-",
    ],
    { maxBuffer: width * height * 4 + 65536 },
  );
}
function changedFraction(aImage, bImage, region, dimensions, delta = 0) {
  const [x, y, width, height] = region;
  if (
    !region.every(Number.isInteger) ||
    x < 0 ||
    y < 0 ||
    width < 1 ||
    height < 1 ||
    x + width > dimensions[0] ||
    y + height > dimensions[1]
  )
    throw Error(`Invalid art region: ${region}`);
  if (aImage.sha === bImage.sha) return 0;
  const left = imageRegion(aImage.path, region),
    right = imageRegion(bImage.path, region);
  let changed = 0;
  for (let i = 0; i < left.length; i += 4) {
    if (
      left
        .subarray(i, i + 4)
        .some((channel, j) => Math.abs(channel - right[i + j]) > delta)
    )
      changed++;
  }
  return changed / (width * height);
}

const get = (value, path) =>
  path.split(".").reduce((object, key) => object?.[key], value);
const inspected = new Set();
async function compareSample(label, left, right, art) {
  if (!right) return;
  eqFields(label, left, right, physics);
  const [aImage, bImage] = await Promise.all([
    image(aPath, left, a.setup.canvas, `A ${label}`),
    image(bPath, right, b.setup.canvas, `B ${label}`),
  ]);
  const changed = aImage && bImage ? aImage.sha !== bImage.sha : null;
  const lighting =
    left.lighting || right.lighting
      ? ["nearest", "projectorWash", "materials", "shipVisible"].filter(
          (key) =>
            !isDeepStrictEqual(left.lighting?.[key], right.lighting?.[key]),
        )
      : [];
  if (art) {
    inspected.add(label);
    if (art.changed !== undefined && changed !== null) {
      const [width, height] = a.setup.canvas;
      equal(
        `${label} pixels changed`,
        changed &&
          changedFraction(
            aImage,
            bImage,
            [0, 0, width, height],
            a.setup.canvas,
          ) > 0,
        art.changed,
      );
    }
    for (const rule of art.regions ?? []) {
      if (!aImage || !bImage) continue;
      const fraction = changedFraction(
        aImage,
        bImage,
        rule.rect,
        a.setup.canvas,
        rule.delta,
      );
      console.log(
        `${label} art region ${rule.rect.join(",")}: ${(100 * fraction).toFixed(2)}% pixels changed`,
      );
      if (fraction < (rule.min ?? 0) || fraction > (rule.max ?? 1))
        issues.push(
          `${label} unexpected change in ${rule.rect.join(",")}: ${fraction}, expected ${rule.min ?? 0}..${rule.max ?? 1}`,
        );
    }
    for (const rule of art.metadata ?? []) {
      const have = get(right, rule.path);
      if (Object.hasOwn(rule, "equals"))
        equal(`${label} B ${rule.path}`, have, rule.equals);
      if (rule.changed !== undefined) {
        if (have === undefined)
          issues.push(`${label} missing B metadata: ${rule.path}`);
        else
          equal(
            `${label} metadata change: ${rule.path}`,
            !isDeepStrictEqual(get(left, rule.path), have),
            rule.changed,
          );
      }
    }
  }
  diffs.push({
    sample: label,
    step: left.steps,
    image: changed === null ? "missing" : changed ? "changed" : "same",
    calls: right.render.calls - left.render.calls,
    triangles: right.render.triangles - left.render.triangles,
    gpuDraws: right.gpuDraws - left.gpuDraws,
    lighting: lighting.join(", "),
  });
}

for (const row of a.rows) {
  const label = labelOf(row);
  await compareSample(label, row, bRows.get(label), checks.samples?.[label]);
}
for (const row of a.clips)
  await compareSample(
    row.file,
    row,
    bClips.get(row.file),
    checks.samples?.[row.file],
  );
for (const label of Object.keys(checks.samples ?? {}))
  if (!inspected.has(label))
    issues.push(`Art rule references absent sample: ${label}`);

console.table(diffs.filter((row) => !row.sample.startsWith("clip-")));
if (a.clips.length) {
  const clips = diffs.filter((row) => row.sample.startsWith("clip-"));
  console.log(
    `Matched ${clips.length} clip frames; ${clips.filter((row) => row.image === "changed").length} changed; max absolute deltas (calls/triangles) ${Math.max(0, ...clips.map((row) => Math.abs(row.calls)))}/${Math.max(0, ...clips.map((row) => Math.abs(row.triangles)))}`,
  );
}
if (removedAssets.length) console.log("Not loaded in B:", removedAssets);
if (addedAssets.length) console.log("Newly loaded in B:", addedAssets);
console.log(
  `A ${a.sourceRef ?? a.sourceRoot} → B ${b.sourceRef ?? b.sourceRoot}`,
);
console.log(
  "Compared full-drive input, physics and camera digests, plus sample states.",
);
if (!checksPath)
  console.log(
    "Art differences are reported, not judged; pass an art-checks JSON to enforce expectations.",
  );
if (issues.length) {
  for (const issue of issues) console.error(issue);
  process.exitCode = 1;
} else console.log("PASS");
