import assert from "node:assert/strict";
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  symlink,
  writeFile,
} from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { buildReceipt, sourceReceipt } from "./bank-redesign-provenance.mjs";

const [root, out, revision] = process.argv
  .slice(2)
  .map((value, i) => (i < 2 ? resolve(value) : value));
const source = await sourceReceipt(root, revision);
const selected = process.env.COURSE?.split(",").map(Number);
const drives = JSON.parse(process.env.DRIVES || "[]");
const driveOnly = process.env.DRIVE_ONLY === "1";
const verifyPhysics = process.env.VERIFY_PHYSICS === "1";
const baselineRevision = "965fb5b93472812d7bcebb73e0c64a5c43a24394";
const replayReport =
  process.env.REPLAY && JSON.parse(await readFile(process.env.REPLAY, "utf8"));
const replay = replayReport?.drives;
if (verifyPhysics) {
  assert(drives.length > 0 && replay, "physics proof requires baseline replay");
  assert(source.verified, "physics proof requires a verified candidate tree");
  assert.notEqual(
    source.revision,
    baselineRevision,
    "candidate must differ from baseline",
  );
  assert.equal(
    replayReport.source?.verified,
    true,
    "baseline replay must come from a verified tree",
  );
  assert.equal(
    replayReport.source.revision,
    baselineRevision,
    "baseline replay must come from the last pre-redesign release",
  );
  assert.equal(replay.length, drives.length);
}
const stations = JSON.parse(process.env.STATIONS || "{}");
const extras = JSON.parse(process.env.EXTRAS || "[]");
const configured = [
  [0.566, 0],
  [0.4, 0],
  [0.36, 0],
  [0.135, 0],
  [0.125, 0],
  [0.161, 0],
  [0.106, 0],
  [0.52, 0],
];
const viewports = [
  ["desktop", 1000, 625],
  ["portrait", 390, 844],
];
await mkdir(out, { recursive: true });
const input = "tests/bank-redesign.fixture.html";
for (const file of [
  input,
  input.replace(".html", ".mjs"),
  "tests/bank-redesign-drive.mjs",
]) {
  await copyFile(
    fileURLToPath(new URL("../" + file, import.meta.url)),
    resolve(root, file),
  );
}
const buildOptions = {
  outDir: "qa-dist",
  copyPublicDir: false,
  rollupOptions: { input: resolve(root, input) },
};
await build({
  root,
  configFile: false,
  build: buildOptions,
  logLevel: "error",
});
const fixtureBuild = await buildReceipt(resolve(root, "qa-dist"));
for (const asset of await readdir(resolve(root, "public"))) {
  await symlink(
    resolve(root, "public", asset),
    resolve(root, "qa-dist", asset),
  );
}
const server = await preview({
  root,
  configFile: false,
  build: buildOptions,
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  args: [
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
const report = {
  source,
  fixtureBuild,
  renderer: "Chromium SwiftShader (not hardware FPS)",
  verifyPhysics,
  baselineSource: replayReport?.source,
  captures: [],
  errors: [],
};
try {
  const page = await browser.newPage({
    viewport: { width: 1000, height: 625 },
  });
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("response", (response) => {
    if (response.status() >= 400)
      report.errors.push(`${response.status()} ${response.url()}`);
  });
  page.on("console", (message) => {
    if (message.type() === "error") report.errors.push(message.text());
  });
  await page.goto(server.resolvedUrls.local[0] + input);
  await page.waitForFunction(() => window.bankQA);
  const names = await page.evaluate(() => window.bankQA.names);
  let activeIndex, scene;
  async function ensureCourse(index) {
    if (activeIndex !== index) {
      scene = await page.evaluate((i) => window.bankQA.build(i), index);
      activeIndex = index;
    }
    return scene;
  }
  for (const [index, course] of names.entries()) {
    if (driveOnly || (selected && !selected.includes(index))) continue;
    const [u, branch] = stations[index] ?? configured[index];
    const scene = await ensureCourse(index);
    const row = { index, course, u, branch, scene, views: {} };
    report.captures.push(row);
    for (const [name, width, height] of viewports) {
      await page.setViewportSize({ width, height });
      const result = await page.evaluate(
        ([u, branch]) => window.bankQA.matched(u, branch),
        [u, branch],
      );
      assert.deepEqual(result.viewport, [width, height]);
      assert.deepEqual(result.canvas, [
        Math.round(width * 0.55),
        Math.round(height * 0.55),
      ]);
      assert.equal(result.quality, "retro");
      assert.equal(result.player.u.toFixed(9), u.toFixed(9));
      assert.equal(result.player.branch, branch);
      assert.equal(result.player.speed, 130);
      assert(result.render.triangles > 0);
      row.views[name] = result;
      await page
        .locator("canvas")
        .screenshot({ path: resolve(out, `${index}-${name}.png`) });
    }
    await page.setViewportSize({ width: 1000, height: 625 });
    row.section = await page.evaluate(
      ([u, branch]) => window.bankQA.matched(u, branch, true),
      [u, branch],
    );
    await page
      .locator("canvas")
      .screenshot({ path: resolve(out, `${index}-section.png`) });
    console.log(
      JSON.stringify({
        course,
        u,
        branch,
        buildMs: scene.buildMs,
        desktop: row.views.desktop.render,
        portrait: row.views.portrait.render,
      }),
    );
  }
  for (const [label, index, u, branch, mode, side] of extras) {
    await ensureCourse(index);
    await page.setViewportSize({ width: 1000, height: 625 });
    const result = await page.evaluate(
      (args) => window.bankQA.matched(...args),
      [u, branch, mode, side],
    );
    (report.extras ??= []).push({
      label,
      index,
      u,
      branch,
      mode,
      side,
      result,
    });
    await page
      .locator("canvas")
      .screenshot({ path: resolve(out, label + ".png") });
  }
  for (const [i, [index, u, branch, side, options]] of drives.entries()) {
    await ensureCourse(index);
    await page.setViewportSize({ width: 640, height: 400 });
    const initial = await page.evaluate(
      (args) => window.bankQA.prepareDrive(...args),
      [u, branch, side, options],
    );
    if (replay) {
      assert.deepEqual(
        [index, u, branch, side, options],
        [
          replay[i].index,
          replay[i].u,
          replay[i].branch,
          replay[i].side,
          replay[i].options,
        ],
        "replay must start at the identical pose",
      );
      assert.deepEqual(initial.player, replay[i].initial.player);
    }
    const frames = [];
    const row = {
      index,
      course: names[index],
      u,
      branch,
      side,
      options,
      initial,
      frames,
    };
    (report.drives ??= []).push(row);
    const directory = resolve(out, `drive-${i}-${index}`);
    await mkdir(directory, { recursive: true });
    for (let frame = 0; frame < 84; frame++) {
      frames.push(
        await page.evaluate(
          (input) => window.bankQA.driveFrame(input),
          replay ? replay[i].frames[frame].input : null,
        ),
      );
      await page.locator("canvas").screenshot({
        path: resolve(directory, `${String(frame).padStart(3, "0")}.png`),
      });
    }
    const crestFrames = frames.filter(
      (f) => f.supportRise >= 0.5 && side * f.lateral > f.width,
    );
    const last = frames.at(-1);
    const maxRise = Math.max(...frames.map((f) => f.supportRise ?? 0));
    row.proof = {
      maxRise,
      supportedBankSeconds: crestFrames.length / 30,
      groundLostFrames: frames.filter((f) => !f.allGrounded).length,
      railFrames: frames.filter((f) => f.touched).length,
      rescueFrames: frames.filter((f) => f.rescued).length,
      shield: last.player.shield,
      finalLateral: last.lateral,
    };
    if (verifyPhysics) {
      const physics = ({
        player,
        lateral,
        supportRise,
        allGrounded,
        touched,
        rescued,
      }) => ({ player, lateral, supportRise, allGrounded, touched, rescued });
      assert.deepEqual(
        frames.map(physics),
        replay[i].frames.map(physics),
        `${row.course} must retain the baseline collision and driving response`,
      );
    }
    console.log(JSON.stringify({ course: row.course, drive: row.proof }));
  }
  if (!driveOnly)
    assert.equal(report.captures.length, selected?.length ?? names.length);
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
}
