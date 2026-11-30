import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { createServer } from "vite";

const server = await createServer({ server: { host: "127.0.0.1", port: 0 } });
await server.listen();
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 576 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  await page.route("**/__fork_cues__.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style><canvas></canvas>",
    }),
  );
  await page.goto(`${server.resolvedUrls.local[0]}__fork_cues__.html`);
  await page.evaluate(async (baseline) => {
    const source = await (await fetch("/src/world.ts")).text();
    const threePath = source.match(
      /from\s+["']([^"']*\/three\.js[^"']*)["']/,
    )[1];
    const [{ World }, { Race, CRAFT }, { makeTrack }, { playerPilot }, THREE] =
      await Promise.all([
        import("/src/world.ts"),
        import("/src/race.ts"),
        import("/src/track.ts"),
        import("/tests/helpers/player-pilot.js"),
        import(threePath),
      ]);
    const [
      { roadEdgeProfile, roadFrame, roadPoint, roadStations, roadShoulderToe },
      { forkCueLayout },
    ] = baseline
      ? [{}, {}]
      : await Promise.all([
          import("/src/road-cross-section.ts"),
          import("/src/fork-cues.ts"),
        ]);
    const world = new World(document.querySelector("canvas"));
    let track, race, fork, cue, paintOpacity, roads;
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    function pixels() {
      const gl = world.renderer.getContext();
      const bytes = new Uint8Array(
        gl.drawingBufferWidth * gl.drawingBufferHeight * 4,
      );
      gl.readPixels(
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        bytes,
      );
      return bytes;
    }
    function place(player, s, branch, speed, lateral = 0) {
      const frame = track.frame(s, branch);
      player.s = player.contactS = s;
      player.branch = s >= track.config.split[0] * track.length ? branch : 0;
      player.gate = Math.floor((s / track.length) * 32) + 1;
      player.checkpoint = { s, branch: player.branch, gate: player.gate };
      player.position
        .copy(frame.p)
        .addScaledVector(frame.right, lateral)
        .addScaledVector(frame.up, 2.2);
      player.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
      player.pitch = -Math.asin(frame.tangent.y);
      player.speed = speed;
      player.velocity.copy(frame.tangent).multiplyScalar(speed);
    }
    window.fixture = {
      async course(index) {
        track = makeTrack(index);
        const loaded = new Promise((resolve, reject) => {
          THREE.DefaultLoadingManager.onLoad = resolve;
          THREE.DefaultLoadingManager.onError = reject;
        });
        if (baseline) {
          fork = track.config.split[0] * track.length;
          while (track.bounds(fork, -1).connected) fork += 0.5;
        } else {
          cue = forkCueLayout(track, roadStations(track));
          fork = cue.tip;
        }
        world.build(track);
        paintOpacity = undefined;
        roads = world.scene.children.filter((child) =>
          child.geometry?.hasAttribute("forkCueDistance"),
        );
        const [road] = roads;
        if (road) {
          const compile = road.material.onBeforeCompile.bind(road.material);
          const key = road.material.customProgramCacheKey();
          road.material.customProgramCacheKey = () => key;
          road.material.onBeforeCompile = (shader, renderer) => {
            compile(shader, renderer);
            paintOpacity = shader.uniforms.forkCueOpacity;
          };
        }
        race = new Race(
          track,
          1,
          "trial",
          1,
          baseline ? null : world.environment.terrain.simulation,
        );
        world.setupRacers(race, CRAFT);
        await loaded;
        return {
          name: track.config.name,
          signs: world.scene.children.filter(
            ({ name }) =>
              name === "split-warning" || name === "fork-destination-board",
          ).length,
        };
      },
      render(quality, offset, branch, lateral) {
        world.quality = quality;
        world.resize();
        const { player } = race;
        world.setView("chase");
        race.countdown = 0;
        const station = fork + offset;
        if (branch) {
          const { innerSide, clipMin, clipMax } = track.bounds(station, branch);
          lateral = (innerSide < 0 ? clipMin : clipMax) * 0.7;
        }
        place(player, station, branch, 155, lateral);
        world.camera.fov = 68 + player.speed * 0.085;
        world.camera.updateProjectionMatrix();
        world.draw(race, 1 / 60);
        return {
          pixels: world.renderer.domElement.width,
          calls: world.renderer.info.render.calls,
        };
      },
      visiblePaint(branch = 0) {
        world.renderer.render(world.scene, world.camera);
        const original = paintOpacity.value;
        const enabled = pixels();
        paintOpacity.value = 0;
        world.renderer.render(world.scene, world.camera);
        const disabled = pixels();
        paintOpacity.value = original;
        const changed = (channel, index) =>
          Math.abs(channel - disabled[index]) > 2;
        if (!branch) return enabled.some(changed);

        const { drawingBufferWidth: width, drawingBufferHeight: height } =
          world.renderer.getContext();
        const coverage = { deck: 0, painted: 0, bank: 0, spill: 0 };
        const opaque = [];
        world.scene.traverseVisible((object) => {
          if (
            object.isMesh &&
            object.material.visible &&
            !object.material.transparent
          )
            opaque.push(object);
        });
        raycaster.layers.mask = world.camera.layers.mask;
        function inspect(point, bank) {
          const pixel = point.clone().project(world.camera);
          const x = Math.floor((pixel.x + 1) * width * 0.5);
          const y = Math.floor((pixel.y + 1) * height * 0.5);
          if (
            x < 0 ||
            x >= width ||
            y < 0 ||
            y >= height ||
            pixel.z > 1 ||
            pixel.z < -1
          )
            return;
          pointer.set(
            ((x + 0.5) * 2) / width - 1,
            ((y + 0.5) * 2) / height - 1,
          );
          raycaster.setFromCamera(pointer, world.camera);
          const [hit] = raycaster.intersectObjects(roads, false);
          if (!hit || hit.point.distanceTo(point) > 2) return;
          const { face, object, uv, barycoord } = hit;
          const vertices = [face.a, face.b, face.c];
          const bankAttr = object.geometry.getAttribute("deckBank");
          if (vertices.some((i) => Boolean(bankAttr.getY(i)) !== bank)) return;
          const s = uv.y * 32;
          if (s <= cue.tip || s >= cue.runout) return;
          const attr = object.geometry.getAttribute("forkCueDistance");
          const distance =
            barycoord.x * attr.getX(face.a) +
            barycoord.y * attr.getX(face.b) +
            barycoord.z * attr.getX(face.c);
          const widthAtStation =
            (cue.halfWidth * (cue.runout - s)) / (cue.runout - cue.tip);
          if (Math.abs(distance) >= widthAtStation) return;
          raycaster.far = hit.distance - 0.02;
          const blocked = raycaster.intersectObjects(opaque, false).length > 0;
          raycaster.far = Infinity;
          if (blocked) return;
          const i = (y * width + x) * 4;
          const differs = enabled
            .subarray(i, i + 3)
            .some((v, c) => changed(v, i + c));
          if (bank) {
            coverage.bank++;
            if (differs) coverage.spill++;
          } else {
            coverage.deck++;
            if (differs) coverage.painted++;
          }
        }
        for (let metres = 20; metres <= 54; metres += 2) {
          const frame = roadFrame(track, fork + metres, branch);
          const inner = frame.innerSide;
          const toe = roadShoulderToe(frame, inner);
          for (const inset of [0.7, 1.1, 1.6, 2.1])
            inspect(roadPoint(frame, toe - inner * inset, 0), false);
          const edge = roadEdgeProfile(frame, inner);
          if (edge.rise)
            for (const upslope of [0.13, 0.25, 0.4])
              inspect(
                roadPoint(
                  frame,
                  THREE.MathUtils.lerp(toe, edge.x, upslope),
                  edge.rise * upslope,
                ),
                true,
              );
        }
        return coverage;
      },
      drive(quality, branch) {
        world.quality = quality;
        world.resize();
        world.setView("chase");
        const trial = new Race(
          track,
          1,
          "trial",
          1,
          world.environment.terrain.simulation,
        );
        trial.countdown = 0;
        world.setupRacers(trial, CRAFT);
        const { player } = trial;
        const start = fork - 255;
        place(
          player,
          start,
          branch,
          125,
          start < track.config.split[0] * track.length ? branch * 9 : 0,
        );
        let contact = false,
          rescue = false;
        let mark = -190;
        for (let step = 0; step < 840 && player.contactS < fork + 86; step++) {
          trial.update(1 / 120, playerPilot(track, player, branch, 1));
          contact ||= player.wallTouched;
          rescue ||= player.recoveredThisStep;
          if (player.contactS >= fork + mark) {
            world.draw(trial, 1 / 60);
            mark += 20;
          }
        }
        world.draw(trial, 1 / 60);
        return {
          contact,
          rescue,
          branch: player.branch,
          advance: player.contactS - fork,
        };
      },
    };
  }, Boolean(process.env.FORK_BASELINE));
  const indexes = process.env.FORK_COURSES
    ? process.env.FORK_COURSES.split(",").map(Number)
    : [0, 1, 2, 3, 4, 5, 6, 7];
  for (const index of indexes) {
    const course = await page.evaluate(
      (index) => window.fixture.course(index),
      index,
    );
    assert.equal(
      course.signs,
      process.env.FORK_BASELINE ? ([0, 4].includes(index) ? 7 : 6) : 0,
      course.name,
    );
    const bankSamples = { [-1]: 0, [1]: 0 };
    for (const quality of ["retro", "high"]) {
      await page.setViewportSize(
        quality === "retro"
          ? { width: 430, height: 800 }
          : { width: 960, height: 576 },
      );
      for (const [view, offset, branch, lateral] of [
        ["point", -220, 0, -7],
        ["early", -145, 0, -7],
        ["approach", -125, 0, 0],
        ["decision", -55, 0, 0],
        ["nose", -23, 0, -7],
        ["negative", 15, -1, 0],
        ["positive", 15, 1, 0],
        ["past-negative", 110, -1, 0],
        ["past-positive", 110, 1, 0],
      ]) {
        const sample = await page.evaluate(
          (args) => window.fixture.render(...args),
          [quality, offset, branch, lateral],
        );
        assert.equal(sample.pixels, quality === "retro" ? 237 : 960);
        assert.ok(sample.calls > 0);
        if (process.env.FORK_CAPTURES)
          await page.screenshot({
            path: `${process.env.FORK_CAPTURES}/${index}-${quality}-${view}.png`,
          });
        if (
          !process.env.FORK_BASELINE &&
          (view === "decision" || (index === 0 && view === "point") || branch)
        ) {
          const past = view.startsWith("past-");
          const observed = await page.evaluate(
            (branch) => window.fixture.visiblePaint(branch),
            past ? 0 : branch,
          );
          const label = `${course.name}: ${quality} paint at ${view}`;
          if (!past && branch) {
            assert(
              observed.painted > 0,
              `${label} ${JSON.stringify(observed)}`,
            );
            assert.equal(
              observed.spill,
              0,
              `${label} ${JSON.stringify(observed)}`,
            );
            bankSamples[branch] += observed.bank;
          } else assert.equal(observed, !past, label);
        }
      }
    }
    if (!process.env.FORK_BASELINE) {
      for (const branch of [-1, 1])
        assert(
          bankSamples[branch] > 0,
          `${course.name}: no visible bank within the cue footprint for branch ${branch}`,
        );
      for (const quality of ["retro", "high"]) {
        await page.setViewportSize(
          quality === "retro"
            ? { width: 960, height: 576 }
            : { width: 430, height: 800 },
        );
        for (const branch of [-1, 1]) {
          const result = await page.evaluate(
            ([quality, branch]) => window.fixture.drive(quality, branch),
            [quality, branch],
          );
          assert.deepEqual(
            {
              contact: result.contact,
              rescue: result.rescue,
              branch: result.branch,
            },
            { contact: false, rescue: false, branch },
            course.name,
          );
          assert.ok(result.advance >= 86, course.name);
        }
      }
    }
    console.log(course.name, { bankSamples });
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
