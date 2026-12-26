import assert from "node:assert/strict";
import { chromium } from "@playwright/test";

// Real World GPU/resource lifetime, independent of historical screenshot audits.
const url = process.env.SOURCE_URL || "http://127.0.0.1:5178";
const browser = await chromium.launch({
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/__world_lifecycle__.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><canvas></canvas>",
    }),
  );
  await page.goto(`${url}/__world_lifecycle__.html`);
  const report = await page.evaluate(async () => {
    const [{ World }, { Race, CRAFT }, { makeTrack, TRACK_INDEX }] =
      await Promise.all([
        import("/src/world.ts"),
        import("/src/race.ts"),
        import("/src/track.ts"),
      ]);
    const source = await (await fetch("/src/world.ts")).text();
    const threeURL = source.match(
      /from\s+["']([^"']*\/three\.js[^"']*)["']/,
    )[1];
    const THREE = await import(threeURL);
    const loaded = new Promise((resolve, reject) => {
      THREE.DefaultLoadingManager.onLoad = resolve;
      THREE.DefaultLoadingManager.onError = (asset) => reject(new Error(asset));
    });
    const world = new World(document.querySelector("canvas"));
    let track = makeTrack(TRACK_INDEX.COAST);
    world.build(track);
    const reset = (craft) => {
      const race = new Race(track, craft, "race");
      world.setupRacers(race, CRAFT);
      world.draw(race, 1 / 60);
      return race;
    };
    reset(0);
    await loaded;
    const lifecycle = [];
    for (let i = 0; i < 5; i++) {
      const previousShips = [...world.ships];
      world.sparkData[0].life = 1;
      reset(i % CRAFT.length);
      const geometries = new Set();
      world.scene.traverse((object) => {
        if (object.geometry) geometries.add(object.geometry);
      });
      lifecycle.push({
        children: world.scene.children.length,
        geometries: geometries.size,
        gpuGeometries: world.renderer.info.memory.geometries,
        ships: world.ships.length,
        oldDetached: previousShips.every(
          (ship) =>
            ship.parent === null && ship.userData.shadow.parent === null,
        ),
        sparksReset: world.sparkData.every((particle) => particle.life === 0),
      });
    }
    const assets = Object.values(world.flagshipAssets);
    const rebuilds = [];
    for (const index of [
      TRACK_INDEX.FAULTLINE,
      TRACK_INDEX.COAST,
      TRACK_INDEX.FAULTLINE,
      TRACK_INDEX.COAST,
    ]) {
      track = makeTrack(index);
      world.build(track);
      reset(0);
      rebuilds.push({
        coast: !!world.scene.getObjectByName("kaiseki-waterfront"),
        excavator: !!world.scene.getObjectByName("faultline-excavator"),
        gpuGeometries: world.renderer.info.memory.geometries,
        gpuTextures: world.renderer.info.memory.textures,
        sameTextures: Object.values(world.flagshipAssets).every(
          (map, i) => map === assets[i],
        ),
        imagesLoaded: assets.every((map) => map.image.width > 0),
      });
    }
    const casters = [];
    for (const [index, names, lit] of [
      [
        TRACK_INDEX.NOCTILUCENT,
        ["dock-hoist-trolley", "dock-hoist-reeving", "dock-hoist-cassette"],
        true,
      ],
      [TRACK_INDEX.SOLAR, ["solar-receiver-jaw"], true],
      [TRACK_INDEX.MONSOON, ["lock-12-ventilators"], false],
    ]) {
      track = makeTrack(index);
      world.build(track);
      const road = world.scene.getObjectByName("road-surface");
      casters.push({
        road: road.castShadow,
        lit,
        moving: names.map((name) => {
          const mesh = world.scene.getObjectByName(name);
          return [mesh.castShadow, mesh.receiveShadow];
        }),
      });
    }

    const race = reset(0);
    const rotor = world.scene.getObjectByName("monsoon-wheel-fabric");
    const axle = rotor.matrixWorld.clone();
    const canvas = world.renderer.domElement;
    const key = world.scene.children.find(
      (light) => light.isDirectionalLight && light.castShadow,
    );
    const depth = key.shadow.map.depthTexture;
    const waitFor = (event) =>
      new Promise((resolve) =>
        canvas.addEventListener(event, resolve, { once: true }),
      );
    const loss = waitFor("webglcontextlost");
    // Save the extension from the original context so that recovery is explicit.
    const extension = world.renderer
      .getContext()
      .getExtension("WEBGL_lose_context");
    extension.loseContext();
    await loss;
    const restored = waitFor("webglcontextrestored");
    await new Promise((resolve) => requestAnimationFrame(resolve));
    extension.restoreContext();
    await restored;
    const needsRefresh = key.shadow.needsUpdate;
    world.draw(race, 1 / 60);
    const restoredDepth = key.shadow.map.depthTexture !== depth;
    const shadowFrozen = !key.shadow.needsUpdate && !key.shadow.autoUpdate;
    const gl = world.renderer.getContext();
    const error = gl.getError();
    world.disposeScene();
    world.renderer.dispose();
    return {
      lifecycle,
      rebuilds,
      casters,
      liftedWater: !rotor.matrixWorld.equals(axle),
      frozenWheelShadow: rotor.castShadow,
      needsRefresh,
      restoredDepth,
      shadowFrozen,
      error,
    };
  });
  for (const field of ["children", "geometries", "gpuGeometries"])
    assert.equal(new Set(report.lifecycle.map((row) => row[field])).size, 1);
  for (const row of report.lifecycle) {
    assert.equal(row.ships, 8);
    assert.equal(row.oldDetached, true);
    assert.equal(row.sparksReset, true);
  }
  for (const [index, row] of report.rebuilds.entries()) {
    assert.equal(row.coast, index % 2 === 1);
    assert.equal(row.excavator, index % 2 === 0);
    assert.equal(row.sameTextures, true);
    assert.equal(row.imagesLoaded, true);
  }
  for (const index of [0, 1]) {
    assert.equal(
      report.rebuilds[index + 2].gpuGeometries,
      report.rebuilds[index].gpuGeometries,
    );
    assert.equal(
      report.rebuilds[index + 2].gpuTextures,
      report.rebuilds[index].gpuTextures,
    );
  }
  for (const { road, moving, lit } of report.casters) {
    assert.equal(road, true);
    assert.deepEqual(
      moving,
      moving.map(() => [false, lit]),
    );
  }
  assert.equal(report.liftedWater, true);
  assert.equal(report.frozenWheelShadow, false);
  assert.equal(report.needsRefresh, true);
  assert.equal(report.restoredDepth, true);
  assert.equal(report.shadowFrozen, true);
  assert.equal(report.error, 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS World restart/rebuild/restore: stable resources, moving props excluded, frozen shadow map rebuilt",
  );
} finally {
  await browser.close();
}
