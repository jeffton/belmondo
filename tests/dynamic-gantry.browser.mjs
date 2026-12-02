import { chromium } from "@playwright/test";
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

const url = process.env.SOURCE_URL || "http://127.0.0.1:5233";
const out = process.env.GANTRY_ARTIFACTS || "test-artifacts/dynamic-gantry";
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  args: [
    "--no-sandbox",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
  ],
});
const report = {
  method:
    "Bounded World/actual Race fixtures, seeded near timing gates; not human gameplay",
  cases: [],
  errors: [],
};
try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      viewport: mobile
        ? { width: 390, height: 844 }
        : { width: 1280, height: 720 },
      isMobile: mobile,
      hasTouch: mobile,
    });
    const page = await context.newPage();
    page.on("pageerror", (error) => report.errors.push(error.message));
    await page.route("**/__gantry_fixture__.html", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/fonts/interface.css"><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>',
      }),
    );
    await page.goto(`${url}/__gantry_fixture__.html`);
    await page.evaluate(async () => {
      const source = await (await fetch("/src/world.ts")).text();
      const threePath = source.match(
        /from\s+["']([^"']*\/three\.js[^"']*)["']/,
      )[1];
      const [{ World }, { Race, CRAFT }, { makeTrack }, THREE] =
        await Promise.all([
          import("/src/world.ts"),
          import("/src/race.ts"),
          import("/src/track.ts"),
          import(threePath),
        ]);
      const world = new World(document.querySelector("canvas"));
      world.quality = "retro";
      let race, track, labels, board, boardGeometry, boardTexture;
      const getBoard = () =>
        world.startGantry.assembly.getObjectByName("grid-signal-display");
      const checkBoard = () => {
        if (
          getBoard() !== board ||
          board.geometry !== boardGeometry ||
          board.material.map !== boardTexture
        )
          throw new Error("Signal update replaced the board or its resources");
        return boardTexture;
      };
      const drawSignal = (demo = false) => {
        world.draw(race, 0, demo);
        return checkBoard();
      };
      const errors = [];
      THREE.DefaultLoadingManager.onError = (path) => errors.push(path);
      const loaded = () =>
        new Promise((resolve) => {
          THREE.DefaultLoadingManager.onLoad = resolve;
        });
      window.gantryFixture = {
        async build(index) {
          const ready = loaded();
          track = makeTrack(index);
          world.build(track);
          race = new Race(track, 0, "trial");
          world.setupRacers(race, CRAFT);
          await ready;
          await Promise.all([
            document.fonts.load('700 208px "Belmondo Circuit"'),
            document.fonts.load('600 20px "Archivo"'),
          ]);
          await new Promise((resolve) => requestAnimationFrame(resolve));
          labels = [];
          board = getBoard();
          boardGeometry = board.geometry;
          boardTexture = board.material.map;
          const ctx = boardTexture.image.getContext("2d");
          const fillText = ctx.fillText.bind(ctx),
            fillRect = ctx.fillRect.bind(ctx);
          ctx.fillText = (text, ...args) => {
            labels.push(String(text));
            fillText(text, ...args);
          };
          ctx.fillRect = (...args) => {
            if (
              args[0] === 0 &&
              args[1] === 0 &&
              args[2] === 1024 &&
              args[3] === 256
            )
              labels = [];
            fillRect(...args);
          };
          drawSignal();
          return { course: track.config.name, lapCount: race.lapCount, errors };
        },
        step(stage) {
          if (stage === "reset") race = new Race(track, 0, "trial");
          else if (typeof stage === "number") {
            while (race.countdown > stage)
              race.update(Math.min(1 / 120, race.countdown - stage), {});
          } else if (stage === "lap") {
            while (race.time < 1.3) race.update(1 / 120, {});
          } else if (String(stage).startsWith("approach:")) {
            const lap = Number(stage.split(":")[1]);
            const p = race.player,
              s = track.finishS + lap * track.length - 100,
              frame = track.frame(s);
            p.lap = lap;
            p.s = p.contactS = s;
            p.gate = lap * 32;
            p.position.copy(frame.p);
            p.position.y += 2.2;
            p.velocity.copy(frame.tangent).multiplyScalar(50);
            p.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
          } else if (String(stage).startsWith("cross:")) {
            const lap = Number(stage.split(":")[1]),
              p = race.player;
            for (let i = 0; i < 600 && p.lap === lap; i++)
              race.update(1 / 120, { throttle: true });
            if (p.lap !== lap + 1 || race.finished !== (lap === race.lapCount))
              throw new Error("Timing crossing failed");
          }
          const version = drawSignal(stage === "demo").version;
          if (String(stage).startsWith("approach:")) {
            race.racers.push({
              lap: race.lapCount + 1,
              s: (race.lapCount + 1) * track.length,
            });
            world.startGantry.update(race);
            race.racers.pop();
            if (checkBoard().version !== version)
              throw new Error("AI changed player timing board");
          }
          world.startGantry.update(race, stage === "demo");
          if (checkBoard().version !== version)
            throw new Error("Unchanged state uploaded a texture");
          const expected =
            typeof stage === "number"
              ? stage
                ? String(stage)
                : "GO"
              : stage === "lap"
                ? "LAP 1"
                : stage === "demo"
                  ? "B/"
                  : stage === "reset"
                    ? "READY"
                    : Number(stage.split(":")[1]) === race.lapCount
                      ? "FINISH"
                      : `LAP ${Number(stage.split(":")[1]) + 1}`;
          if (!labels.includes(expected))
            throw new Error(`Expected ${expected}: ${labels.join(",")}`);
          if (String(stage).startsWith("approach:") && race.finished)
            throw new Error("Preview incorrectly finished race");
          return {
            stage,
            labels: [...labels],
            lap: race.player.lap,
            finished: race.finished,
            countdown: race.countdown,
            time: race.time,
            geometries: world.renderer.info.memory.geometries,
            textures: world.renderer.info.memory.textures,
            version,
          };
        },
        closeup() {
          const assembly = world.startGantry.assembly;
          const camera = new THREE.PerspectiveCamera(
            45,
            innerWidth / innerHeight,
            0.1,
            2000,
          );
          camera.position.copy(
            assembly.localToWorld(
              new THREE.Vector3(0, 10.5, innerWidth < 500 ? -68 : -30),
            ),
          );
          camera.lookAt(assembly.localToWorld(new THREE.Vector3(0, 10.5, 0)));
          world.renderer.render(world.scene, camera);
        },
        resources() {
          // Both cameras submit terrain lazily; establish the plateau after both views draw.
          drawSignal(true);
          drawSignal();
          const before = { ...world.renderer.info.memory };
          for (let lap = 1; lap <= race.lapCount; lap++) {
            race.player.lap = lap;
            race.finished = false;
            drawSignal();
            drawSignal(true);
          }
          drawSignal();
          return {
            before,
            after: { ...world.renderer.info.memory },
            texture: boardTexture.uuid,
          };
        },
      };
    });
    const courseCount = await page.evaluate(
      async () => (await import("/src/track.ts")).TRACKS.length,
    );
    for (let course = 0; course < courseCount; course++) {
      const prefix = `${mobile ? "mobile" : "desktop"}-course${course}`;
      const data = {
        profile: prefix,
        ...(await page.evaluate(
          (course) => window.gantryFixture.build(course),
          course,
        )),
        states: [],
      };
      for (const stage of [
        3,
        2,
        1,
        0,
        "lap",
        ...Array.from({ length: data.lapCount }, (_, i) => [
          `approach:${i + 1}`,
          `cross:${i + 1}`,
        ]).flat(),
        "demo",
        "reset",
      ]) {
        data.states.push(
          await page.evaluate(
            (stage) => window.gantryFixture.step(stage),
            stage,
          ),
        );
        if (
          [
            3,
            0,
            "lap",
            "approach:1",
            "cross:1",
            `approach:${data.lapCount}`,
            `cross:${data.lapCount}`,
          ].includes(stage)
        ) {
          await page.screenshot({
            path: `${out}/${prefix}-${stage}-chase.png`,
          });
          await page.evaluate(() => window.gantryFixture.closeup());
          await page.screenshot({
            path: `${out}/${prefix}-${stage}-board.png`,
          });
        }
      }
      // Resource loops must run after GO, not during the fresh reset countdown.
      await page.evaluate(() => {
        window.gantryFixture.step(0);
        window.gantryFixture.step("lap");
      });
      data.resources = await page.evaluate(() =>
        window.gantryFixture.resources(),
      );
      assert.deepEqual(data.resources.after, data.resources.before);
      assert.deepEqual(data.errors, []);
      report.cases.push(data);
    }
    await context.close();
  }
  assert.deepEqual(report.errors, []);
} finally {
  await browser.close();
  await writeFile(`${out}/report.json`, JSON.stringify(report, null, 2));
}
console.log(JSON.stringify(report, null, 2));
