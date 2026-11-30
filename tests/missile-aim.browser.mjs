import { chromium, expect } from "@playwright/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";

async function productHash() {
  const files = execFileSync(
    "git",
    [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "src",
      "public",
    ],
    { encoding: "utf8" },
  )
    .split("\0")
    .filter(Boolean)
    .sort();
  const hash = createHash("sha256");
  for (const file of files) {
    hash.update(file);
    hash.update(await readFile(file));
  }
  return hash.digest("hex");
}

const url = process.env.SOURCE_URL || "http://127.0.0.1:5234";
const output = process.env.OUTPUT_DIR || "test-artifacts/missile-aim";
const evasionOnly = process.env.MISSILE_EVASION_ONLY === "1";
const cases = [
  ["desktop", { width: 1000, height: 625 }, "chase"],
  ["mobile", { width: 844, height: 390 }, "first-person"],
];
const report = {
  head: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
  sourceSha256: await productHash(),
  cases: [],
  evasion: null,
  errors: [],
};
await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: [
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
try {
  for (const [device, viewport, view] of cases) {
    if (evasionOnly && device !== "desktop") continue;
    if (process.env.MISSILE_DEVICE && process.env.MISSILE_DEVICE !== device)
      continue;
    const mobile = device === "mobile";
    const page = await browser.newPage({
      viewport,
      isMobile: mobile,
      hasTouch: mobile,
    });
    page.on("pageerror", (error) => report.errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") report.errors.push(message.text());
    });
    await page.route("**/__missile_fixture__.html", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
      }),
    );
    await page.goto(`${url}/__missile_fixture__.html`);
    await page.evaluate(async (view) => {
      const source = await (await fetch("/src/world.ts")).text();
      const threePath = source.match(
        /from\s+["']([^"']*\/three\.js[^"']*)["']/,
      )[1];
      const [
        { World },
        { Race, CRAFT },
        { makeTrack, TRACK_INDEX },
        THREE,
        { missileForward, missileObstruction },
      ] = await Promise.all([
        import("/src/world.ts"),
        import("/src/race.ts"),
        import("/src/track.ts"),
        import(threePath),
        import("/src/missile-aim.ts"),
      ]);
      const canvas = document.querySelector("canvas");
      const world = new World(canvas);
      world.quality = "retro";
      world.resize();
      world.setView(view);
      const track = makeTrack(TRACK_INDEX.COAST);
      const loaded = new Promise((resolve, reject) => {
        THREE.DefaultLoadingManager.onLoad = resolve;
        THREE.DefaultLoadingManager.onError = (url) => reject(new Error(url));
      });
      world.build(track);
      let race;
      function place(r, s, lane, speed = 75) {
        const f = track.frame(s);
        r.s = r.contactS = s;
        r.position.copy(f.p).addScaledVector(f.right, lane);
        r.position.y += 2.2;
        r.yaw = Math.atan2(f.tangent.x, f.tangent.z);
        r.pitch = -Math.asin(f.tangent.y);
        r.velocity.copy(f.tangent).multiplyScalar(speed);
        r.speed = speed;
        r.x = r.aiLane = lane;
        r.aiFire = Infinity;
        r.gate = Math.floor((s / track.length) * 32) + 1;
        r.checkpoint = { s, branch: 0, gate: r.gate };
      }
      function resetRace() {
        race = new Race(
          track,
          0,
          "race",
          0,
          world.environment.terrain.simulation,
        );
        race.countdown = 0;
        race.pickups = [];
      }
      function setup(start, gap, targetLane = 0) {
        resetRace();
        for (const r of race.racers) {
          const offset = [0, gap, gap + 42][r.id] ?? 260 + r.id * 22;
          place(r, start + offset, [0, targetLane, 8][r.id] ?? 0);
        }
        race.player.weapon = "MISSILE";
        world.setupRacers(race, CRAFT);
        world.setView(view);
      }
      setup(track.length * 0.02, 52, -4.5);
      const assetDeadline = AbortSignal.timeout(30_000);
      await Promise.race([
        loaded,
        new Promise((_, reject) =>
          assetDeadline.addEventListener(
            "abort",
            () => reject(new Error("COAST assets did not finish loading")),
            { once: true },
          ),
        ),
      ]);
      const input = { throttle: true, steer: 0, air: 0 };
      const sprite = world.missileIndicator.sprite;
      function obstruction() {
        const [player, rival] = race.racers;
        const line = rival.position.clone().sub(player.position);
        return {
          distance: line.length(),
          degrees: THREE.MathUtils.radToDeg(
            missileForward(player).angleTo(line),
          ),
          fraction: missileObstruction(race, player.position, rival.position),
        };
      }
      let evasion;
      window.missileQA = {
        setupEvasion(turn) {
          resetRace();
          race.racers = race.racers.slice(0, 2);
          const [player, shooter] = race.racers;
          place(player, 2220, -4, 150);
          place(shooter, 2045, -4, 150);
          world.setupRacers(race, CRAFT);
          world.setView(view);
          shooter.weapon = "MISSILE";
          race.fire(shooter);
          const shot = race.shots[0];
          evasion = {
            turn,
            shot,
            tick: 0,
            maxStep: 0,
            recovered: false,
            wall: false,
            end: null,
          };
          return {
            target: shot?.target,
            racers: [player, shooter].map((racer) => ({
              position: racer.position.toArray(),
              velocity: racer.velocity.toArray(),
              shield: racer.shield,
            })),
            shot: shot?.position.toArray(),
            velocity: shot?.velocity.toArray(),
            life: shot?.life,
          };
        },
        stepEvasion(ticks) {
          const [player, shooter] = race.racers;
          const { shot } = evasion;
          for (let n = 0; n < ticks; n++) {
            const before = player.position.clone();
            const shotBefore = shot.position.clone();
            const lifeBefore = shot.life;
            evasion.tick++;
            const steer = evasion.turn
              ? evasion.tick <= 35
                ? -1
                : evasion.tick <= 72
                  ? 1
                  : 0
              : 0;
            race.update(1 / 120, {
              throttle: 1,
              steer,
              airLeft: steer > 0 ? 1 : 0,
              airRight: steer < 0 ? 1 : 0,
            });
            evasion.maxStep = Math.max(
              evasion.maxStep,
              player.position.distanceTo(before),
            );
            evasion.recovered ||= Boolean(player.recoveredThisStep);
            evasion.wall ||= Boolean(player.wallTouched);
            if (!evasion.end && !race.shots.includes(shot)) {
              const shotStep = Math.min(
                1 / 120,
                lifeBefore / race.classSpec.pace,
              );
              const intendedEnd = shotBefore
                .clone()
                .addScaledVector(shot.velocity, shotStep);
              const geometry = missileObstruction(
                race,
                shotBefore,
                intendedEnd,
              );
              evasion.end = {
                time: race.time,
                target: shot.target,
                distance: shot.position.distanceTo(player.position),
                lifeBefore,
                geometry: Number.isFinite(geometry) ? geometry : null,
                actualFraction:
                  shot.position.distanceTo(shotBefore) /
                  intendedEnd.distanceTo(shotBefore),
                shot: shot.position.toArray(),
              };
            }
          }
          world.draw(race, ticks / 120);
          return {
            time: race.time,
            player: player.position.toArray(),
            shields: [player.shield, shooter.shield],
            maxStep: evasion.maxStep,
            recovered: evasion.recovered,
            wall: evasion.wall,
            end: evasion.end,
            image: canvas.toDataURL("image/png").split(",")[1],
          };
        },
        bend() {
          for (let start = 120; start < track.length - 480; start += 10) {
            for (const gap of [90, 125, 165, 195]) {
              place(race.player, start, 0);
              place(race.racers[1], start + gap, 0);
              const { distance, degrees, fraction } = obstruction();
              if (
                degrees < 12 &&
                distance < 215 &&
                fraction > 0.15 &&
                fraction < 0.85
              ) {
                setup(start, gap);
                return { start, gap };
              }
            }
          }
          throw new Error(
            "No real COAST geometry crossed an in-cone sightline",
          );
        },
        obstruction,
        aim(angle) {
          const r = race.player;
          const tangent = track.frame(r.contactS).tangent;
          r.yaw = Math.atan2(tangent.x, tangent.z) + angle;
          r.yawRate = 0;
        },
        fire() {
          race.fire();
        },
        frame(ticks, capture = true, compare = true) {
          for (let tick = 0; tick < ticks; tick++) race.update(1 / 120, input);
          const target = race.missileTarget;
          world.draw(race, ticks / 120);
          const projected = sprite.position.clone().project(world.camera);
          const image = capture
            ? canvas.toDataURL("image/png").split(",")[1]
            : null;
          const cue = sprite.visible;
          let cueCount = 0;
          world.scene.traverseVisible((object) => {
            if (object.name === sprite.name) cueCount++;
          });
          let cuePixels = null;
          if (compare) {
            const gl = world.renderer.getContext();
            const { width, height } = canvas;
            const read = () => {
              const pixels = new Uint8Array(width * height * 4);
              gl.readPixels(
                0,
                0,
                width,
                height,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                pixels,
              );
              return pixels;
            };
            const actual = read();
            sprite.visible = false;
            world.renderer.render(world.scene, world.camera);
            const reference = read();
            sprite.visible = cue;
            const x = ((projected.x + 1) * width) / 2;
            const y = ((projected.y + 1) * height) / 2;
            cuePixels = { count: 0, maxDistance: 0 };
            for (let pixel = 0; pixel < width * height; pixel++) {
              const index = pixel * 4;
              if (
                actual[index] === reference[index] &&
                actual[index + 1] === reference[index + 1] &&
                actual[index + 2] === reference[index + 2]
              )
                continue;
              cuePixels.count++;
              cuePixels.maxDistance = Math.max(
                cuePixels.maxDistance,
                Math.hypot((pixel % width) - x, Math.floor(pixel / width) - y),
              );
            }
          }
          return {
            time: race.time,
            target: target?.id ?? null,
            cue,
            cueCount,
            cuePixels,
            view: world.view,
            playerVisible: world.ships[0].visible,
            depthTest: sprite.material.depthTest,
            screen: projected.toArray(),
            alignment: target
              ? sprite.position.distanceTo(world.ships[target.id].position)
              : null,
            opponents: race.racers.slice(1, 3).map((r) => r.position.toArray()),
            shields: race.racers.map((r) => r.shield),
            hits: race.racers.map((r) => r.weaponHit),
            blasts: world.weaponEffects.blasts.length,
            shots: race.shots.map(({ type, target }) => ({ type, target })),
            resolution: [canvas.width, canvas.height],
            image,
          };
        },
      };
    }, view);
    async function proveEvasion() {
      const runs = [];
      for (const turn of [false, true]) {
        const initial = await page.evaluate(
          (turn) => window.missileQA.setupEvasion(turn),
          turn,
        );
        expect(initial.target).toBe(0);
        const frames = [];
        for (const ticks of [35, 13, 48]) {
          const frame = await page.evaluate(
            (ticks) => window.missileQA.stepEvasion(ticks),
            ticks,
          );
          await writeFile(
            `${output}/desktop-${turn ? "evade" : "straight"}-${frames.length}.png`,
            Buffer.from(frame.image, "base64"),
          );
          delete frame.image;
          frames.push(frame);
        }
        runs.push({ initial, frames });
      }
      const [straight, evade] = runs;
      report.evasion = { straight, evade };
      await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));
      expect(straight.initial).toEqual(evade.initial);
      for (const { frames } of runs) {
        const final = frames.at(-1);
        expect(final.recovered).toBe(false);
        expect(final.wall).toBe(false);
        expect(final.maxStep).toBeLessThan(2);
        expect(final.end?.target).toBe(0);
        expect(final.end.lifeBefore).toBeGreaterThan(1);
      }
      expect(straight.frames.at(-1).shields[0]).toBeLessThan(100);
      const avoided = evade.frames.at(-1);
      expect(avoided.shields).toEqual([100, 100]);
      expect(avoided.end.time).toBeLessThan(straight.frames.at(-1).end.time);
      expect(avoided.end.distance).toBeGreaterThan(50);
      expect(avoided.end.geometry).toBeGreaterThan(0);
      expect(avoided.end.geometry).toBeLessThan(1);
      expect(avoided.end.actualFraction).toBeCloseTo(avoided.end.geometry, 8);
    }
    if (evasionOnly) {
      await proveEvasion();
      await page.close();
      continue;
    }
    let frameNumber = 0;
    async function capture(label, ticks, compare = true) {
      const frame = await page.evaluate(
        ({ ticks, compare }) => window.missileQA.frame(ticks, true, compare),
        { ticks, compare },
      );
      if (frame.image) {
        const number = String(frameNumber++).padStart(2, "0");
        await writeFile(
          `${output}/${device}-${number}-${label}.png`,
          Buffer.from(frame.image, "base64"),
        );
      }
      delete frame.image;
      return frame;
    }
    const acquired = await capture("acquired", 6);
    await page.evaluate(() => window.missileQA.aim(0.44));
    const lost = await capture("off-angle", 6);
    await page.evaluate(() => window.missileQA.aim(0));
    const reacquired = await capture("reacquired", 6);
    await page.evaluate(() => window.missileQA.fire());
    const fired = await capture("fired", 0);
    const flight = [];
    for (const ticks of [6, 6, 6, 6, 12])
      flight.push(await capture("flight", ticks, false));
    const bend = await page.evaluate(() => window.missileQA.bend());
    const blocked = await capture("blocked", 6);
    const obstruction = await page.evaluate(() =>
      window.missileQA.obstruction(),
    );
    report.cases.push({
      device,
      view,
      acquired,
      lost,
      reacquired,
      fired,
      flight,
      bend: { ...bend, ...obstruction, frame: blocked },
    });
    await writeFile(`${output}/report.json`, JSON.stringify(report, null, 2));

    expect(acquired.resolution).toEqual([
      Math.round(viewport.width * 0.55),
      Math.round(viewport.height * 0.55),
    ]);
    for (const frame of [acquired, reacquired]) {
      expect(frame.target).toBe(1);
      expect(frame.cue).toBe(true);
      expect(frame.depthTest).toBe(true);
      expect(frame.alignment).toBeLessThan(2);
      expect(frame.screen.every((point) => Math.abs(point) < 1)).toBe(true);
      expect(Math.abs(frame.screen[0])).toBeGreaterThan(0.015);
      expect(frame.cueCount).toBe(1);
      expect(frame.cuePixels.count).toBeGreaterThan(10);
      expect(frame.cuePixels.maxDistance).toBeLessThan(60);
      expect(frame.view).toBe(view);
      expect(frame.playerVisible).toBe(view === "chase");
    }
    for (const frame of [lost, fired, ...flight]) {
      expect(frame.target).toBeNull();
      expect(frame.cue).toBe(false);
      expect(frame.cueCount).toBe(0);
      if (frame.cuePixels) expect(frame.cuePixels.count).toBe(0);
    }
    expect(fired.shots).toEqual([{ type: "MISSILE", target: 1 }]);
    for (const [id, before] of acquired.opponents.entries()) {
      const displacement = before.map(
        (value, axis) => reacquired.opponents[id][axis] - value,
      );
      expect(Math.hypot(...displacement)).toBeGreaterThan(3);
    }
    const hit = flight.find((frame) => frame.hits[1] > 0);
    expect(hit?.blasts).toBeGreaterThan(0);
    expect(hit.shields[1]).toBeLessThan(fired.shields[1]);
    expect(hit.shields.filter((_, id) => id !== 1)).toEqual(
      fired.shields.filter((_, id) => id !== 1),
    );
    expect(obstruction.degrees).toBeLessThan(16);
    expect(obstruction.distance).toBeLessThan(220);
    expect(obstruction.fraction).toBeLessThan(1);
    expect(blocked.target).toBeNull();
    expect(blocked.cue).toBe(false);
    expect(blocked.cueCount).toBe(0);
    expect(blocked.cuePixels.count).toBe(0);
    if (!mobile) await proveEvasion();
    await page.close();
  }
  expect(report.errors).toEqual([]);
  expect(await productHash()).toBe(report.sourceSha256);
  if (evasionOnly) expect(report.evasion).not.toBeNull();
  else expect(report.cases.length).toBeGreaterThan(0);
  console.log(
    `PASS ${report.cases.length} moving AI missile aim cases; ${report.evasion ? 1 : 0} matched evasion replay`,
  );
} finally {
  await browser.close();
}
