import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "@playwright/test";
import { preview } from "vite";
import { prepareRaceSetup } from "./helpers/setup-menu.mjs";
import { TRACKS } from "../src/track.ts";
import { buildReceipt, sourceReceipt } from "./bank-redesign-provenance.mjs";

const [root, out, revision] = process.argv.slice(2);
const source = await sourceReceipt(resolve(root), revision);
const appBuild = await buildReceipt(resolve(root, "dist"));
const courses =
  process.env.COURSE?.split(",").map(Number) ?? TRACKS.map((_, index) => index);
const repetitions = Number(process.env.REPEATS || 2);
const viewports =
  process.env.VIEWPORT === "both" ? ["desktop", "portrait"] : ["desktop"];
const server = await preview({
  root: resolve(root),
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const report = {
  source,
  appBuild,
  renderer: "Chromium SwiftShader (not hardware FPS)",
  runs: [],
  errors: [],
};

async function open(viewport) {
  const mobile = viewport === "portrait";
  const page = await browser.newPage({
    viewport: mobile
      ? { width: 390, height: 844 }
      : { width: 1000, height: 625 },
    isMobile: mobile,
    hasTouch: mobile,
  });
  page.on("pageerror", (error) => report.errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") report.errors.push(message.text());
  });
  await page.addInitScript(
    (layoutIds) => {
      localStorage.setItem(
        "nv-progression",
        JSON.stringify({
          version: 1,
          classes: {
            c1: Object.fromEntries(
              layoutIds.map((id) => [id, { bestPosition: 1, won: true }]),
            ),
          },
        }),
      );
      window.qaTasks = [];
      new PerformanceObserver((list) => {
        window.qaTasks.push(
          ...list
            .getEntries()
            .map((e) => ({ start: e.startTime, ms: e.duration })),
        );
      }).observe({ type: "longtask", buffered: true });
    },
    TRACKS.map((track) => track.layoutId),
  );
  return page;
}

async function timings(page, start) {
  return page.evaluate((start) => {
    const t = window.nullVector.telemetry;
    return {
      elapsedMs: performance.now() - start,
      longTasks: window.qaTasks
        .filter((e) => e.start >= start)
        .map((e) => e.ms),
      track: t.loadedTrack,
      load: t.trackLoadTiming,
      calls: t.drawCalls,
      triangles: t.triangles,
      resources: t.resources,
      state: t.state,
      render: t.render,
      position: t.position,
      countdown: t.countdown,
      laps: t.laps,
      lap: t.lap,
      shield: t.shield,
      grounded: t.grounded,
    };
  }, start);
}

async function gridFrames(page) {
  return page.evaluate(async () => {
    const samples = [];
    let previous = await new Promise(requestAnimationFrame);
    for (let i = 0; i < 20; i++) {
      const now = await new Promise(requestAnimationFrame);
      const { countdown, position, drawCalls, triangles } =
        window.nullVector.telemetry;
      samples.push({
        ms: now - previous,
        countdown,
        position,
        drawCalls,
        triangles,
      });
      previous = now;
    }
    return samples;
  });
}

try {
  for (const viewport of viewports)
    for (let run = 0; run < repetitions; run++) {
      const page = await open(viewport);
      try {
        await page.goto(server.resolvedUrls.local[0], {
          waitUntil: "domcontentloaded",
        });
        await page.waitForFunction(
          () => window.nullVector?.telemetry.state === "menu",
        );
        const cold = await timings(page, 0);
        for (const index of courses) {
          const mark = await page.evaluate(() => performance.now());
          await prepareRaceSetup(page, { mode: "race", trackIndex: index });
          await page.waitForFunction((index) => {
            const t = window.nullVector.telemetry;
            return !t.trackLoading && t.loadedTrack === index;
          }, index);
          const prepared = await timings(page, mark);
          await page.locator("#start").click();
          await page.waitForFunction(
            () => window.nullVector.telemetry.state === "race",
          );
          const grid = await timings(page, mark);
          assert.equal(grid.track, index);
          assert.equal(grid.position, 8);
          assert.equal(grid.lap, 1);
          assert.equal(grid.laps, 3);
          assert.equal(grid.shield, 100);
          assert(
            grid.grounded &&
              grid.countdown > 0 &&
              grid.triangles > 0 &&
              grid.render === "retro",
          );
          const frames = await gridFrames(page);
          const liveGrid = frames.filter((f) => f.countdown > 0);
          assert(
            liveGrid.length > 0 && liveGrid.every((f) => f.position === 8),
          );
          report.runs.push({
            viewport,
            run,
            index,
            cold,
            prepared,
            grid,
            frames,
          });
          await writeFile(out, JSON.stringify(report, null, 2));
          console.log(
            JSON.stringify({
              viewport,
              run,
              index,
              elapsedMs: cold.elapsedMs,
              load: prepared.load,
              gridCalls: grid.calls,
              gridTriangles: grid.triangles,
              gridFrameMedianMs: liveGrid
                .map((f) => f.ms)
                .sort((a, b) => a - b)[Math.floor(liveGrid.length / 2)],
            }),
          );
          await page.keyboard.press("Escape");
          await page.locator("#quit").click();
          await page.waitForFunction(
            () => window.nullVector.telemetry.state === "menu",
          );
        }
      } finally {
        await page.close();
      }
    }
  assert.equal(
    report.runs.length,
    repetitions * viewports.length * courses.length,
  );
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
  await writeFile(out, JSON.stringify(report, null, 2));
}
