import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, expect } from "@playwright/test";
import { createServer } from "vite";
import { toKilometresPerHour } from "../src/units.ts";

const root = resolve(process.env.SOURCE_ROOT || ".");
const source = execFileSync("git", ["rev-parse", "HEAD"], {
  cwd: root,
  encoding: "utf8",
}).trim();
const out = resolve(process.env.ARTIFACT_DIR || "test-artifacts/race-finish");
const reference = process.env.BASELINE === "1";
const baseline =
  process.env.BASELINE_REPORT &&
  JSON.parse(await readFile(process.env.BASELINE_REPORT, "utf8"));
const server = await createServer({
  root,
  server: { host: "127.0.0.1", port: 0 },
});
await server.listen();
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
const scenes = [
  ["palm-coast", "COAST", 0.121, false],
  ["palm-chevron", "COAST", 0.6508, false],
  ["noctilucent-floodlight", "NOCTILUCENT", 0.115, true],
  ["noctilucent-chevron", "NOCTILUCENT", 0.1335, true],
  ["palm-boost-approach", "COAST", 0.0598, false],
  ["palm-boost-close", "COAST", 0.06275, false],
  ["palm-weapon-approach", "COAST", 0.2048, false],
  ["palm-weapon-close", "COAST", 0.20775, false],
  ["noctilucent-boost", "NOCTILUCENT", 0.145, false],
  ["noctilucent-weapon", "NOCTILUCENT", 0.205, false],
];
const selection = process.env.SCENES?.split(",");
const motion = process.env.MOTION === "1";
const devices = motion
  ? [["desktop", 1000, 624, false]]
  : [
      ["desktop", 1280, 800, false],
      ["phone", 390, 844, true],
      ["compact", 320, 568, true],
    ];
const samples = [];
const errors = [];

await mkdir(out, { recursive: true });
const html = (await readFile(resolve(root, "index.html"), "utf8"))
  .replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "")
  .replace(
    "</head>",
    ["style", "console-menu", "race-hud"]
      .map((sheet) => `<link rel="stylesheet" href="/src/${sheet}.css">`)
      .join("") + "</head>",
  );

function rgb(style) {
  return style.match(/[\d.]+/g).map(Number);
}

function luminance(style) {
  return rgb(style)
    .slice(0, 3)
    .reduce((sum, channel, i) => {
      const s = channel / 255;
      const linear = s > 0.04045 ? ((s + 0.055) / 1.055) ** 2.4 : s / 12.92;
      return sum + [0.2126, 0.7152, 0.0722][i] * linear;
    }, 0);
}

function edgeMetrics(frames) {
  return [0, 1].map((side) => {
    const values = frames.map((frame) => frame.edge[side]);
    assert(
      values.every(Number.isFinite),
      "edge probe is visible throughout the replay",
    );
    return {
      mean: values.reduce((sum, value) => sum + value, 0) / values.length,
      delta:
        values
          .slice(1)
          .reduce((sum, value, i) => sum + Math.abs(value - values[i]), 0) /
        (values.length - 1),
    };
  });
}

try {
  for (const [device, width, height, touch] of devices) {
    const page = await browser.newPage({
      viewport: { width, height },
      isMobile: touch,
      hasTouch: touch,
    });
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });
    page.on("response", (response) => {
      if (response.status() >= 400)
        errors.push(`${response.status()} ${response.url()}`);
    });
    await page.route("**/__race_finish__.html", (route) =>
      route.fulfill({ contentType: "text/html", body: html }),
    );
    await page.goto(`${server.resolvedUrls.local[0]}__race_finish__.html`);
    await page.evaluate(async (touch) => {
      const source = await (await fetch("/src/world.ts")).text();
      const threePath = source.match(
        /from\s+["']([^"']*\/three\.js[^"']*)["']/,
      )[1];
      const [
        { World },
        { Race, CRAFT },
        { makeTrack, TRACK_INDEX },
        { playerPilot },
        { createRaceHUD, createWeaponDisplay },
        { roadFrame, roadEdgeProfile, roadPoint },
        THREE,
      ] = await Promise.all([
        import("/src/world.ts"),
        import("/src/race.ts"),
        import("/src/track.ts"),
        import("/tests/helpers/player-pilot.js"),
        import("/src/app-race-displays.ts"),
        import("/src/road-cross-section.ts"),
        import(threePath),
      ]);
      document.querySelector("#menu").hidden = true;
      document.querySelector("#hud").hidden = false;
      document.body.classList.toggle("touch", touch);
      document.body.dataset.inputMode = touch ? "touch" : "keyboard";
      document.body.classList.add("race-active");
      await document.fonts.ready;

      const canvas = document.querySelector("#game");
      let trackIndex;
      let track;
      let world;
      const updateHUD = createRaceHUD(createWeaponDisplay());
      window.raceFinishSample = async (
        course,
        u,
        mode,
        quality = "retro",
        frames = 0,
      ) => {
        if (trackIndex !== TRACK_INDEX[course]) {
          trackIndex = TRACK_INDEX[course];
          track = makeTrack(trackIndex);
          let loading = false;
          const textures = new Promise((resolve, reject) => {
            THREE.DefaultLoadingManager.onStart = () => {
              loading = true;
            };
            THREE.DefaultLoadingManager.onLoad = resolve;
            THREE.DefaultLoadingManager.onError = (url) =>
              reject(new Error(url));
          });
          world ??= new World(canvas);
          world.build(track);
          if (loading) await textures;
        }
        world.quality = quality;
        world.resize();

        const race = new Race(
          track,
          0,
          "race",
          0,
          world.environment.terrain.simulation,
        );
        race.countdown = 0;
        race.time = 10;
        const target = u * track.length;
        for (const racer of race.racers) {
          const s = target - 104 + (racer.id === 0 ? 0 : (racer.id + 1) * 29);
          const f = track.frame(s, 0);
          racer.s = racer.contactS = s;
          racer.checkpoint = { s, branch: 0, gate: racer.gate };
          racer.position.copy(f.p).addScaledVector(f.up, 2.2);
          racer.position.addScaledVector(
            f.right,
            racer.id ? ((racer.id % 3) - 1) * 5 : 0,
          );
          racer.velocity.copy(f.tangent).multiplyScalar(118);
          racer.yaw = Math.atan2(f.tangent.x, f.tangent.z);
          racer.pitch = -Math.asin(f.tangent.y);
          racer.speed = 118;
          racer.aiFire = Infinity;
        }
        world.setupRacers(race, CRAFT);
        world.setView("chase");
        world.time = 4;
        const player = race.player;
        let controls;
        let step = 0;
        const advance = () => {
          controls = playerPilot(track, player, 0, 0);
          if (frames && player.speed >= 151) controls.throttle = 0;
          race.update(1 / 120, controls);
          if (player.recoveredThisStep)
            throw new Error("Unexpected rescue at test station");
          if (++step % 4 === 0) world.draw(race, 1 / 30);
        };
        do advance();
        while (player.contactS < target && step < 240);
        player.shield = mode === "critical" ? 24 : 100;
        race.updateCriticalShield();
        updateHUD(race, track, controls);
        world.draw(race, 0);
        const gl = world.renderer.getContext();
        gl.finish();

        if (frames) {
          const output = [];
          const pixels = new Uint8Array(4 * 3 * 3);
          const edgeScore = (side) => {
            const frame = roadFrame(track, player.contactS + 32, player.branch);
            const { toe, x, rise } = roadEdgeProfile(frame, side);
            const ndc = roadPoint(
              frame,
              toe + 0.075 * (x - toe),
              0.075 * rise,
            ).project(world.camera);
            const px = Math.floor(((ndc.x + 1) * canvas.width) / 2);
            const py = Math.floor(((ndc.y + 1) * canvas.height) / 2);
            if (
              px < 1 ||
              py < 1 ||
              px >= canvas.width - 1 ||
              py >= canvas.height - 1
            )
              return null;
            gl.readPixels(
              px - 1,
              py - 1,
              3,
              3,
              gl.RGBA,
              gl.UNSIGNED_BYTE,
              pixels,
            );
            let peak = 0;
            for (let i = 0; i < pixels.length; i += 4) {
              const [r, g, b] = [pixels[i], pixels[i + 1], pixels[i + 2]];
              const contrast = course === "COAST" ? r - b : Math.min(g, b) - r;
              peak = Math.max(peak, contrast);
            }
            return peak;
          };
          for (let i = 0; i < frames; i++) {
            do advance();
            while (step % 4);
            output.push({
              image: canvas.toDataURL("image/webp", 0.85).split(",")[1],
              speed: player.speed,
              progress: player.contactS / track.length,
              grounded: player.grounded,
              camera: world.camera.position.toArray(),
              cameraQ: world.camera.quaternion.toArray(),
              edge: [-1, 1].map(edgeScore),
              calls: world.renderer.info.render.calls,
              triangles: world.renderer.info.render.triangles,
            });
          }
          return { quality, canvas: [canvas.width, canvas.height], output };
        }

        const visual = (selector) => {
          const element = document.querySelector(selector);
          const style = getComputedStyle(element);
          return {
            visible: !!element.getClientRects().length,
            rect: element.getBoundingClientRect().toJSON(),
            color: style.color,
            face: style.backgroundColor,
            shadow: style.textShadow,
            boxShadow: style.boxShadow,
            size: parseFloat(style.fontSize),
          };
        };
        const shield = {
          panel: visual(".shield-instrument"),
          warning: visual("#shield-warning"),
          value: visual(".shield-value"),
          unit: visual(".shield-value small"),
          bar: visual("#shield-bar"),
          barTrack: visual(".shield-cells"),
        };
        return {
          course: track.config.name,
          u,
          progress: player.contactS / track.length,
          speed: player.speed,
          grounded: player.grounded,
          steps: step,
          raceTime: race.time,
          position: player.position.toArray(),
          camera: world.camera.position.toArray(),
          cameraQ: world.camera.quaternion.toArray(),
          canvas: [canvas.width, canvas.height],
          viewport: [canvas.clientWidth, canvas.clientHeight],
          quality: world.quality,
          draw: { ...world.renderer.info.render },
          resources: { ...world.renderer.info.memory },
          portal: !!world.scene.getObjectByName("course-graphics-sectors"),
          startGantry: !!world.scene.getObjectByName("grid-signal"),
          shield,
        };
      };
    }, touch);

    for (const [name, course, u, critical] of scenes) {
      if (selection && !selection.includes(name)) continue;
      if (motion) {
        if (!["palm-chevron", "noctilucent-floodlight"].includes(name))
          continue;
        for (const quality of ["retro", "clean"]) {
          const { canvas, output } = await page.evaluate(
            ([course, u, critical, quality]) =>
              window.raceFinishSample(
                course,
                u,
                critical ? "critical" : "normal",
                quality,
                48,
              ),
            [course, u, critical, quality],
          );
          const scale = quality === "retro" ? 0.55 : 1;
          assert.deepEqual(canvas, [
            Math.round(width * scale),
            Math.round(height * scale),
          ]);
          const dir = resolve(out, `${name}-${quality}`);
          await mkdir(dir, { recursive: true });
          const frames = [];
          for (const [i, { image, ...frame }] of output.entries()) {
            assert.ok(
              toKilometresPerHour(frame.speed) >= 350 &&
                toKilometresPerHour(frame.speed) <= 500,
              `${name}/${quality} frame ${i}: ${toKilometresPerHour(frame.speed).toFixed(1)} km/h`,
            );
            assert.ok(frame.grounded);
            await writeFile(
              resolve(dir, `${String(i).padStart(3, "0")}.webp`),
              Buffer.from(image, "base64"),
            );
            frames.push(frame);
          }
          const edges = edgeMetrics(frames);
          if (baseline) {
            const original = baseline.samples.find(
              (row) => row.name === name && row.quality === quality,
            );
            assert.deepEqual(canvas, original.canvas);
            assert.deepEqual(
              frames.map(({ edge, ...match }) => match),
              original.frames.map(({ edge, ...match }) => match),
            );
            const oldEdges = edgeMetrics(original.frames);
            for (const [side, edge] of edges.entries()) {
              assert.ok(
                edge.delta < oldEdges[side].delta,
                "the rendered edge pulses less while driving",
              );
              assert.ok(
                edge.mean >= oldEdges[side].mean,
                "the rendered edge remains luminous",
              );
            }
          }
          samples.push({ name, quality, canvas, edges, frames });
          console.log(
            name,
            quality,
            `${frames.length} simulated 30 Hz frames`,
            edges,
          );
        }
        continue;
      }
      if (device === "compact" && name !== "noctilucent-chevron") continue;
      const sample = await page.evaluate(
        ([course, u, critical]) =>
          window.raceFinishSample(course, u, critical ? "critical" : "normal"),
        [course, u, critical],
      );
      assert.deepEqual(sample.viewport, [width, height]);
      assert.deepEqual(sample.canvas, [
        Math.round(width * 0.55),
        Math.round(height * 0.55),
      ]);
      assert.equal(sample.quality, "retro");
      assert.ok(
        sample.grounded && sample.progress >= u && sample.speed > 90,
        JSON.stringify(sample),
      );
      assert.ok(sample.draw.triangles > 0);
      assert.equal(sample.startGantry, true);
      assert.equal(sample.shield.warning.visible, critical);
      await expect(page.locator("#shield-num")).toHaveText(
        critical ? "24" : "100",
      );
      if (!reference) {
        assert.equal(sample.portal, false);
        const { panel, bar, barTrack, warning, value, unit } = sample.shield;
        assert.equal(panel.boxShadow, "none");
        assert.ok(
          Math.abs(
            bar.rect.width / barTrack.rect.width - (critical ? 0.24 : 1),
          ) < 0.015,
        );
        assert.ok(
          value.rect.right <= panel.rect.right - 8,
          `shield readout fits inside the bevel (${JSON.stringify({ device, panel, warning, value })})`,
        );
        if (critical) {
          assert.equal(
            rgb(panel.face).length,
            3,
            "critical plate is opaque independent of the scene",
          );
          for (const text of [warning, value, unit]) {
            assert.equal(text.shadow, "none");
            const levels = [luminance(text.color), luminance(panel.face)].sort(
              (a, b) => a - b,
            );
            assert.ok((levels[1] + 0.05) / (levels[0] + 0.05) >= 4.5);
          }
          assert.ok(
            warning.rect.right <= value.rect.left - 4,
            "warning and number do not overlap",
          );
          assert.ok(warning.size >= 11 && value.size >= 18 && unit.size >= 11);
        }
      }
      if (baseline) {
        const original = baseline.samples.find(
          (row) => row.name === name && row.device === device,
        );
        assert.ok(original, `missing baseline sample ${name}/${device}`);
        for (const key of [
          "progress",
          "grounded",
          "speed",
          "steps",
          "raceTime",
          "position",
          "camera",
          "cameraQ",
          "canvas",
          "viewport",
        ])
          assert.deepEqual(
            sample[key],
            original[key],
            `matched ${key}: ${name}/${device}`,
          );
        assert.ok(
          sample.draw.calls <= original.draw.calls,
          `draw calls: ${name}/${device}`,
        );
        assert.ok(
          sample.draw.triangles <= original.draw.triangles,
          `triangles: ${name}/${device}`,
        );
      }
      await page.screenshot({ path: resolve(out, `${name}-${device}.png`) });
      samples.push({ name, device, ...sample });
      console.log(
        name,
        device,
        JSON.stringify({
          kmh: Math.round(toKilometresPerHour(sample.speed)),
          progress: sample.progress,
          calls: sample.draw.calls,
          triangles: sample.draw.triangles,
          textures: sample.resources.textures,
        }),
      );
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await writeFile(
    resolve(out, "report.json"),
    JSON.stringify({ source, root, motion, samples, errors }, null, 2),
  );
  await browser.close();
  await server.close();
}
