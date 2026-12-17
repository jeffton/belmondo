import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import { build, preview } from "vite";
import { buildReceipt, sourceReceipt } from "./bank-redesign-provenance.mjs";

const VIEWPORT = { width: 1000, height: 625 };
const CONTACT_API_COMMIT = "7a9142cd4038a34b5e87adfb42a57727ad88b733";
const MIN_CHALLENGER_DARKENED_PIXELS = 4;
const MIN_CHALLENGER_CHANNEL_DELTA = 2;

const SCENARIOS = [
  {
    id: "solar-open-high",
    course: "SOLAR",
    u: 0.6,
    branch: 0,
    quality: "high",
    expectTunnel: false,
    expectNight: false,
  },
  {
    id: "solar-open-lowres",
    course: "SOLAR",
    u: 0.6,
    branch: 0,
    quality: "retro",
    expectTunnel: false,
    expectNight: false,
  },
  {
    id: "noctilucent-open-high",
    course: "NOCTILUCENT",
    u: 0.726,
    branch: 0,
    quality: "high",
    expectTunnel: false,
    expectNight: true,
  },
  {
    id: "noctilucent-open-lowres",
    course: "NOCTILUCENT",
    u: 0.726,
    branch: 0,
    quality: "retro",
    expectTunnel: false,
    expectNight: true,
  },
  {
    id: "noctilucent-tunnel-high",
    course: "NOCTILUCENT",
    u: 0.36,
    branch: -1,
    quality: "high",
    expectTunnel: true,
    expectNight: true,
  },
  {
    id: "noctilucent-tunnel-lowres",
    course: "NOCTILUCENT",
    u: 0.36,
    branch: -1,
    quality: "retro",
    expectTunnel: true,
    expectNight: true,
  },
].map((scenario) => ({
  warm: 12,
  craft: 0,
  speedClass: 0,
  speed: 110,
  mode: "race",
  view: "chase",
  viewport: VIEWPORT,
  ...scenario,
}));

const HTML = `<!doctype html><link rel="icon" href="data:,">
<style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style>
<canvas></canvas><script type="module" src="/craft-lighting.fixture.mjs"></script>`;

const FIXTURE_SOURCE = `import * as THREE from "three";
import { World } from "/src/world.ts";
import { Race, CRAFT, SPEED_CLASSES } from "/src/race.ts";
import { HOVER, GATES } from "/src/race-rules.ts";
import { makeTrack, TRACK_INDEX } from "/src/track.ts";
import { getRoadSurface } from "/src/road-surface.ts";
import { SHADOW_SURFACE_OFFSET } from "/src/craft-shadow.ts";
import { playerPilot } from "/tests/helpers/player-pilot.js";

const DT = 1 / 120;
const LEAD_IN_DISTANCE = 23;

function seedRace(world, track, { u, branch, mode, craft, speedClass, speed }) {
  const race = new Race(
    track,
    craft,
    mode,
    speedClass,
    world.environment.terrain.simulation,
  );
  race.countdown = 0;
  const gridOrigin = race.player.s;
  const seedS = u * track.length - LEAD_IN_DISTANCE;
  for (const racer of race.racers) {
    const s = seedS + racer.s - gridOrigin;
    const frame = track.frame(s, branch);
    racer.s = racer.contactS = s;
    racer.branch = branch;
    racer.gate = Math.max(
      1,
      Math.floor(((s - track.finishS) / track.length) * GATES) + 1,
    );
    racer.checkpoint = { s, branch, gate: racer.gate };
    racer.position
      .copy(frame.p)
      .addScaledVector(frame.up, HOVER)
      .addScaledVector(frame.right, racer.x);
    racer.grounded = true;
    racer.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    racer.pitch = -Math.asin(frame.tangent.y);
    racer.speed = speed;
    racer.velocity.copy(frame.tangent).multiplyScalar(speed);
  }
  world.setupRacers(race, CRAFT);
  return race;
}

function samplePose(racer) {
  return [
    racer.id,
    racer.craft,
    racer.contactS,
    racer.branch,
    racer.speed,
    racer.grounded,
    racer.shield,
    ...racer.position.toArray(),
    ...racer.velocity.toArray(),
    racer.yaw,
    racer.pitch,
  ];
}

async function buildScene(canvas, track, config) {
  let started = false;
  const loaded = new Promise((resolve, reject) => {
    THREE.DefaultLoadingManager.onStart = () => {
      started = true;
    };
    THREE.DefaultLoadingManager.onLoad = resolve;
    THREE.DefaultLoadingManager.onError = (url) =>
      reject(Error(\`Asset failed: \${url}\`));
  });
  const world = new World(canvas);
  world.quality = config.quality;
  world.setView(config.view);
  world.resize();
  world.build(track);
  const race = seedRace(world, track, config);
  if (started) await loaded;
  await world.renderer.compileAsync(world.scene, world.camera);
  return { world, race };
}

function inspectShadow(world, gl, surface, race, racer, ship) {
  const projection = ship.userData.shadowProjection;
  const mesh = projection.mesh;
  const geometry = mesh.geometry;
  const posAttr = geometry.getAttribute("position");
  const uvAttr = geometry.getAttribute("uv");
  const count = geometry.drawRange.count;

  let allFinite = Boolean(posAttr && uvAttr && count > 0);
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let minY = Infinity;
  let maxY = -Infinity;
  let uvMin = Infinity;
  let uvMax = -Infinity;

  if (posAttr && uvAttr && count > 0) {
    const pos = posAttr.array;
    const uv = uvAttr.array;
    for (let i = 0; i < count; i++) {
      const x = pos[i * 3];
      const y = pos[i * 3 + 1];
      const z = pos[i * 3 + 2];
      const u = uv[i * 2];
      const v = uv[i * 2 + 1];
      if (
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        !Number.isFinite(z) ||
        !Number.isFinite(u) ||
        !Number.isFinite(v)
      ) {
        allFinite = false;
      }
      sumX += x;
      sumY += y;
      sumZ += z;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (u < uvMin) uvMin = u;
      if (v < uvMin) uvMin = v;
      if (u > uvMax) uvMax = u;
      if (v > uvMax) uvMax = v;
    }
  }

  const centroidX = count > 0 ? sumX / count : NaN;
  const centroidY = count > 0 ? sumY / count : NaN;
  const centroidZ = count > 0 ? sumZ / count : NaN;

  const centroidToOwnShipXZ = Math.hypot(
    centroidX - racer.position.x,
    centroidZ - racer.position.z,
  );
  let centroidToNearestOtherShipXZ = Infinity;
  for (const other of race.racers) {
    if (other.id === racer.id) continue;
    const d = Math.hypot(
      centroidX - other.position.x,
      centroidZ - other.position.z,
    );
    if (d < centroidToNearestOtherShipXZ) centroidToNearestOtherShipXZ = d;
  }

  const ground = surface.beneath(racer.position, Infinity);
  const groundPoint = ground ? [ground.point.x, ground.point.y, ground.point.z] : null;
  const expectedHeight = ground ? racer.position.y - ground.point.y : NaN;

  const hasContactApi = Boolean(projection.contact && projection.attitude);
  const contactError =
    hasContactApi && ground
      ? Math.hypot(
          projection.contact.x - ground.point.x,
          projection.contact.y - ground.point.y,
          projection.contact.z - ground.point.z,
        )
      : null;
  const attitudeCosError = hasContactApi
    ? Math.abs(projection.attitude.x - Math.cos(racer.yaw))
    : null;
  const attitudeSinError = hasContactApi
    ? Math.abs(projection.attitude.y - Math.sin(racer.yaw))
    : null;
  const attitudeHeightError =
    hasContactApi && ground
      ? Math.abs(projection.attitude.z - expectedHeight)
      : null;

  const matProps = world.renderer.properties.get(mesh.material);
  const program = matProps?.currentProgram;
  const programLinked = Boolean(
    program?.program && gl.getProgramParameter(program.program, gl.LINK_STATUS),
  );
  const uniformNames =
    program?.getUniforms?.().seq.map(({ id }) => id) ?? [];
  const linkedShadowUniforms = uniformNames.filter((name) =>
    /^shadow|^nocturnal$|^wake/.test(name),
  );
  const uniforms = matProps?.uniforms ?? {};
  const uniformBindingsMatchProjection = hasContactApi
    ? uniforms.shadowContact?.value === projection.contact &&
      uniforms.shadowAttitude?.value === projection.attitude
    : null;
  const nocturnalUniform =
    typeof uniforms.nocturnal?.value === "number"
      ? uniforms.nocturnal.value
      : null;

  const ndc = racer.position.clone().project(world.camera);
  const inFrustum =
    Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1 && ndc.z >= -1 && ndc.z <= 1;

  return {
    id: racer.id,
    craft: CRAFT[racer.craft].name,
    isPlayer: racer.id === race.player.id,
    shipVisible: ship.visible,
    positionError: ship.position.distanceTo(racer.position),
    inFrustum,
    ndc: [ndc.x, ndc.y, ndc.z],
    shadowVisible: mesh.visible,
    vertexCount: count,
    allFinite,
    centroid: [centroidX, centroidY, centroidZ],
    shadowMinY: minY,
    shadowMaxY: maxY,
    racerY: racer.position.y,
    groundPoint,
    expectedHeight,
    shadowSurfaceOffset: SHADOW_SURFACE_OFFSET,
    uvMin,
    uvMax,
    centroidToOwnShipXZ,
    centroidToNearestOtherShipXZ,
    opacity: mesh.material.opacity,
    fog: mesh.material.fog,
    programCacheKey: mesh.material.customProgramCacheKey?.() ?? null,
    programLinked,
    linkedShadowUniforms,
    nocturnalUniform,
    hasContactApi,
    margin: projection.margin ?? 0,
    contact: hasContactApi ? projection.contact.toArray() : null,
    attitude: hasContactApi ? projection.attitude.toArray() : null,
    contactError,
    attitudeCosError,
    attitudeSinError,
    attitudeHeightError,
    uniformBindingsMatchProjection,
  };
}

function probeChallengerShadow(world, gl, race) {
  const width = gl.drawingBufferWidth;
  const height = gl.drawingBufferHeight;
  const vertex = new THREE.Vector3();

  const candidates = race.racers
    .filter((racer) => racer.id !== race.player.id)
    .map((racer) => {
      const ndc = racer.position.clone().project(world.camera);
      return { racer, ndc };
    })
    .filter(
      ({ ndc }) =>
        Math.abs(ndc.x) <= 1 &&
        Math.abs(ndc.y) <= 1 &&
        ndc.z >= -1 &&
        ndc.z <= 1,
    )
    .sort((a, b) => a.ndc.z - b.ndc.z);

  for (const { racer } of candidates) {
    const ship = world.ships[racer.id];
    const mesh = ship.userData.shadowProjection.mesh;
    const posAttr = mesh.geometry.getAttribute("position");
    const count = mesh.geometry.drawRange.count;
    if (!posAttr || count <= 0) continue;

    let minX = width;
    let maxX = -1;
    let minY = height;
    let maxY = -1;
    for (let i = 0; i < count; i++) {
      vertex.fromBufferAttribute(posAttr, i).project(world.camera);
      if (vertex.z < -1 || vertex.z > 1) continue;
      const sx = Math.floor(((vertex.x + 1) * 0.5) * width);
      const sy = Math.floor(((vertex.y + 1) * 0.5) * height);
      if (sx < minX) minX = sx;
      if (sx > maxX) maxX = sx;
      if (sy < minY) minY = sy;
      if (sy > maxY) maxY = sy;
    }

    const x0 = Math.max(0, minX - 2);
    const y0 = Math.max(0, minY - 2);
    const x1 = Math.min(width - 1, maxX + 2);
    const y1 = Math.min(height - 1, maxY + 2);
    const boxW = x1 - x0 + 1;
    const boxH = y1 - y0 + 1;
    if (boxW <= 0 || boxH <= 0) continue;

    const before = new Uint8Array(boxW * boxH * 4);
    const after = new Uint8Array(boxW * boxH * 4);
    world.renderer.render(world.scene, world.camera);
    gl.finish();
    gl.readPixels(x0, y0, boxW, boxH, gl.RGBA, gl.UNSIGNED_BYTE, before);

    mesh.visible = false;
    world.renderer.render(world.scene, world.camera);
    gl.finish();
    gl.readPixels(x0, y0, boxW, boxH, gl.RGBA, gl.UNSIGNED_BYTE, after);

    mesh.visible = true;
    world.renderer.render(world.scene, world.camera);
    gl.finish();
    const err = gl.getError();
    if (err !== gl.NO_ERROR)
      throw Error(\`WebGL error \${err} during challenger shadow probe\`);

    let changedPixels = 0;
    let darkenedPixels = 0;
    let maxChannelDelta = 0;
    let sumDelta = 0;
    for (let i = 0; i < before.length; i += 4) {
      const dr = after[i] - before[i];
      const dg = after[i + 1] - before[i + 1];
      const db = after[i + 2] - before[i + 2];
      const absMax = Math.max(Math.abs(dr), Math.abs(dg), Math.abs(db));
      const absSum = Math.abs(dr) + Math.abs(dg) + Math.abs(db);
      if (absMax > maxChannelDelta) maxChannelDelta = absMax;
      if (absSum >= 3) {
        changedPixels++;
        sumDelta += absSum;
      }
      if (dr + dg + db > 0) darkenedPixels++;
    }

    if (
      darkenedPixels >= ${MIN_CHALLENGER_DARKENED_PIXELS} &&
      maxChannelDelta >= ${MIN_CHALLENGER_CHANNEL_DELTA}
    ) {
      return {
        challengerId: racer.id,
        box: [x0, y0, boxW, boxH],
        totalPixels: boxW * boxH,
        changedPixels,
        darkenedPixels,
        maxChannelDelta,
        meanDelta: changedPixels > 0 ? sumDelta / changedPixels : 0,
      };
    }
  }
  return null;
}

window.runCraftLighting = async (config) => {
  const track = makeTrack(TRACK_INDEX[config.course]);
  const canvas = document.querySelector("canvas");
  const { world, race } = await buildScene(canvas, track, config);
  const renderer = world.renderer;
  renderer.info.autoReset = false;
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const debug = gl.getExtension("WEBGL_debug_renderer_info");

  const firstPoses = race.racers.map(samplePose);
  let steps = 0;

  for (let frame = 0; frame < config.warm; frame++) {
    for (let step = 0; step < 2; step++) {
      race.update(
        DT,
        playerPilot(track, race.player, config.branch, config.speedClass),
      );
      steps++;
      for (const racer of race.racers) {
        if (racer.recoveredThisStep)
          throw Error(\`Racer \${racer.id} rescued on step \${steps}\`);
        if (racer.eliminated)
          throw Error(\`Racer \${racer.id} eliminated on step \${steps}\`);
      }
    }
    renderer.info.reset();
    world.draw(race, 2 * DT);
    if (renderer.getRenderTarget())
      throw Error("Draw did not leave the default framebuffer bound");
    const err = gl.getError();
    if (err !== gl.NO_ERROR)
      throw Error(\`WebGL error \${err} on frame \${frame}\`);
  }

  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  gl.finish();
  const finalErr = gl.getError();
  if (finalErr !== gl.NO_ERROR)
    throw Error(\`WebGL error \${finalErr} after finish\`);

  const surface = getRoadSurface(track);
  const shadowObjects = new Set();
  const shadowGeometries = new Set();
  for (const ship of world.ships) {
    shadowObjects.add(ship.userData.shadowProjection);
    shadowGeometries.add(ship.userData.shadowProjection.mesh.geometry);
  }

  let minPairwiseShipDist = Infinity;
  for (let i = 0; i < race.racers.length; i++) {
    for (let j = i + 1; j < race.racers.length; j++) {
      const d = race.racers[i].position.distanceTo(race.racers[j].position);
      if (d < minPairwiseShipDist) minPairwiseShipDist = d;
    }
  }

  const ships = race.racers.map((racer) =>
    inspectShadow(world, gl, surface, race, racer, world.ships[racer.id]),
  );

  const player = race.player;
  const playerU = (((player.contactS / track.length) % 1) + 1) % 1;
  const { calls, triangles } = renderer.info.render;
  const camera = world.camera;

  window.probeChallengerShadow = () => probeChallengerShadow(world, gl, race);

  return {
    track: track.config.name,
    night: Boolean(track.config.night),
    craft: CRAFT[config.craft].name,
    speedClass: SPEED_CLASSES[config.speedClass].name,
    mode: race.mode,
    racers: race.racers.length,
    view: world.view,
    quality: world.quality,
    viewport: [canvas.clientWidth, canvas.clientHeight],
    canvas: [canvas.width, canvas.height],
    drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight],
    devicePixelRatio,
    renderer: gl.getParameter(debug?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER),
    three: THREE.REVISION,
    steps,
    raceTime: race.time,
    sceneTime: world.time,
    playerU,
    inTunnel: track.isTunnel(player.contactS, player.branch),
    firstPoses,
    lastPoses: race.racers.map(samplePose),
    camera: [
      ...camera.position.toArray(),
      ...camera.quaternion.toArray(),
      camera.fov,
      camera.aspect,
    ],
    render: { calls, triangles },
    uniqueShadows: shadowObjects.size,
    uniqueGeometries: shadowGeometries.size,
    minPairwiseShipDist,
    ships,
  };
};
`;

function expectsContactApi(target, source) {
  if (!source.verified) return false;
  try {
    execFileSync(
      "git",
      [
        "-C",
        target,
        "merge-base",
        "--is-ancestor",
        CONTACT_API_COMMIT,
        source.revision,
      ],
      { stdio: "ignore" },
    );
    return true;
  } catch (error) {
    if (error?.status === 1) return false;
    throw error;
  }
}

function validateScenario(
  config,
  sample,
  challengerResponse,
  expectContactApi,
) {
  const { width, height } = config.viewport;
  const scale = config.quality === "retro" ? 0.55 : 1;
  assert.deepEqual(sample.viewport, [width, height], `${config.id}: viewport`);
  assert.deepEqual(
    sample.canvas,
    [Math.round(width * scale), Math.round(height * scale)],
    `${config.id}: canvas`,
  );
  assert.deepEqual(
    sample.drawingBuffer,
    sample.canvas,
    `${config.id}: drawingBuffer`,
  );
  assert.equal(sample.devicePixelRatio, 1, `${config.id}: dpr`);
  assert.equal(sample.view, config.view, `${config.id}: view`);
  assert.equal(sample.quality, config.quality, `${config.id}: quality`);
  assert.equal(sample.mode, "race", `${config.id}: mode`);
  assert.equal(sample.craft, "STRIKER", `${config.id}: player craft`);
  assert.equal(sample.racers, 8, `${config.id}: racer count`);
  assert.equal(sample.steps, 2 * config.warm, `${config.id}: steps`);
  assert.match(sample.renderer, /SwiftShader/i, `${config.id}: renderer`);
  assert.equal(
    sample.night,
    config.expectNight,
    `${config.id}: expected night=${config.expectNight}`,
  );
  assert.equal(
    sample.inTunnel,
    config.expectTunnel,
    `${config.id}: expected inTunnel=${config.expectTunnel}`,
  );
  assert(
    Math.abs(sample.playerU - config.u) < 0.005,
    `${config.id}: playerU ${sample.playerU.toFixed(4)} far from target ${config.u}`,
  );
  assert(
    sample.render.calls > 0 && sample.render.triangles > 0,
    `${config.id}: empty render`,
  );

  for (let i = 0; i < 8; i++) {
    const first = sample.firstPoses[i];
    const last = sample.lastPoses[i];
    assert(
      last[2] > first[2] && last[4] > 50,
      `${config.id}: racer ${i} did not move continuously forward`,
    );
  }

  assert.equal(sample.uniqueShadows, 8, `${config.id}: unique CraftShadows`);
  assert.equal(sample.uniqueGeometries, 8, `${config.id}: unique geometries`);
  assert(
    sample.minPairwiseShipDist > 1.5,
    `${config.id}: overlapping ships (${sample.minPairwiseShipDist})`,
  );

  for (const ship of sample.ships) {
    const label = `${config.id} ship ${ship.id}`;
    assert.equal(
      ship.hasContactApi,
      expectContactApi,
      `${label}: expected contact API=${expectContactApi}`,
    );
    assert.equal(ship.shipVisible, true, `${label}: ship visible`);
    assert(ship.positionError < 1e-4, `${label}: ship/racer position drift`);
    assert.equal(ship.shadowVisible, true, `${label}: shadow visible`);
    assert(
      ship.vertexCount > 0 && ship.vertexCount % 3 === 0,
      `${label}: invalid vertexCount ${ship.vertexCount}`,
    );
    assert.equal(ship.allFinite, true, `${label}: non-finite shadow vertices`);
    assert(
      ship.uvMin >= -1e-4 && ship.uvMax <= 1 + 1e-4,
      `${label}: UV out of range [${ship.uvMin}, ${ship.uvMax}]`,
    );
    assert(
      ship.centroidToOwnShipXZ < 3.5,
      `${label}: shadow centroid far from ship (${ship.centroidToOwnShipXZ})`,
    );
    assert(
      ship.centroidToOwnShipXZ < ship.centroidToNearestOtherShipXZ,
      `${label}: shadow closer to another ship (${ship.centroidToOwnShipXZ} vs ${ship.centroidToNearestOtherShipXZ})`,
    );
    assert(ship.groundPoint !== null, `${label}: missing road contact`);
    assert(
      ship.centroid[1] < ship.racerY &&
        ship.shadowMaxY <= ship.racerY + ship.shadowSurfaceOffset + 1e-3,
      `${label}: shadow above ship (${ship.centroid[1]} / ${ship.shadowMaxY} vs ${ship.racerY})`,
    );
    assert(
      Math.abs(
        ship.centroid[1] - (ship.groundPoint[1] + ship.shadowSurfaceOffset),
      ) < 1.2,
      `${label}: shadow Y not seated on deck`,
    );
    assert(
      ship.opacity > 0 && ship.opacity <= 0.4,
      `${label}: unexpected opacity ${ship.opacity}`,
    );
    assert.equal(ship.programLinked, true, `${label}: shadow program unlinked`);

    if (expectContactApi) {
      assert(
        ship.contactError !== null && ship.contactError < 1e-4,
        `${label}: contact mismatch (${ship.contactError})`,
      );
      assert(
        ship.attitudeCosError !== null && ship.attitudeCosError < 1e-5,
        `${label}: attitude.x mismatch (${ship.attitudeCosError})`,
      );
      assert(
        ship.attitudeSinError !== null && ship.attitudeSinError < 1e-5,
        `${label}: attitude.y mismatch (${ship.attitudeSinError})`,
      );
      assert(
        ship.attitudeHeightError !== null &&
          ship.attitudeHeightError < 1e-4 &&
          ship.attitude[2] > 0,
        `${label}: attitude.z mismatch (${ship.attitudeHeightError})`,
      );
      assert(ship.margin > 0, `${label}: expected positive shadow margin`);
      assert.equal(
        ship.programCacheKey,
        "craft-penumbra",
        `${label}: expected craft-penumbra shader`,
      );
      assert.equal(ship.fog, false, `${label}: expected fog=false`);
      assert.equal(
        ship.nocturnalUniform,
        Number(config.expectNight),
        `${label}: nocturnal uniform mismatch`,
      );
      for (const uniform of [
        "shadowContact",
        "shadowAttitude",
        "shadowKey",
        "shadowBounds",
        "nocturnal",
      ]) {
        assert(
          ship.linkedShadowUniforms.includes(uniform),
          `${label}: missing linked uniform ${uniform}`,
        );
      }
      assert.equal(
        ship.uniformBindingsMatchProjection,
        true,
        `${label}: shader uniforms not bound to per-ship projection`,
      );
    }
  }

  const visibleChallengers = sample.ships.filter(
    (ship) => !ship.isPlayer && ship.inFrustum,
  );
  assert(
    visibleChallengers.length >= 1,
    `${config.id}: expected at least one visible challenger in frustum`,
  );
  assert(
    challengerResponse &&
      challengerResponse.challengerId !== 0 &&
      challengerResponse.darkenedPixels >= MIN_CHALLENGER_DARKENED_PIXELS &&
      challengerResponse.maxChannelDelta >= MIN_CHALLENGER_CHANNEL_DELTA,
    `${config.id}: no visible challenger shadow response (${JSON.stringify(challengerResponse)})`,
  );

  const deterministicState = {
    track: sample.track,
    night: sample.night,
    craft: sample.craft,
    speedClass: sample.speedClass,
    mode: sample.mode,
    racers: sample.racers,
    view: sample.view,
    quality: sample.quality,
    viewport: sample.viewport,
    canvas: sample.canvas,
    drawingBuffer: sample.drawingBuffer,
    devicePixelRatio: sample.devicePixelRatio,
    steps: sample.steps,
    raceTime: sample.raceTime,
    sceneTime: sample.sceneTime,
    playerU: sample.playerU,
    inTunnel: sample.inTunnel,
    firstPoses: sample.firstPoses,
    lastPoses: sample.lastPoses,
    camera: sample.camera,
  };
  const poseHash = createHash("sha256")
    .update(JSON.stringify(deterministicState))
    .digest("hex");

  return {
    config,
    state: { ...deterministicState, poseHash },
    lighting: {
      hasContactApi: expectContactApi,
      margin: sample.ships[0].margin,
      programCacheKey: sample.ships[0].programCacheKey,
      render: sample.render,
      visibleChallengers: visibleChallengers.map((ship) => ship.id),
      challengerResponse,
      ships: sample.ships,
    },
  };
}

async function run(target, revision, outDir, selected) {
  const source = await sourceReceipt(target, revision);
  const expectContactApi = expectsContactApi(target, source);
  const selectedScenarios = SCENARIOS.filter(
    ({ id }) => !selected || id === selected,
  );
  assert(selectedScenarios.length, `Unknown scenario: ${selected}`);
  await mkdir(outDir, { recursive: true });

  const root = await mkdtemp(join(tmpdir(), "belmondo-craft-lighting-"));
  let server;
  let browser;
  try {
    await Promise.all([
      writeFile(join(root, "index.html"), HTML),
      writeFile(join(root, "craft-lighting.fixture.mjs"), FIXTURE_SOURCE),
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
    const baseUrl = server.resolvedUrls.local[0];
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
          const type = message.type();
          const text = message.text();
          if (
            type === "error" ||
            (type === "warning" &&
              /WebGLProgram|Shader Error|GL_INVALID|INVALID_OPERATION/i.test(
                text,
              ))
          ) {
            errors.push(`${type}: ${text}`);
          }
        });
        page.on("request", (request) => {
          const url = request.url();
          if (!url.startsWith(baseUrl) && !url.startsWith("data:")) {
            errors.push(`unexpected external request: ${url}`);
          }
        });
        page.on("requestfailed", (request) => {
          errors.push(
            `requestfailed: ${request.failure()?.errorText ?? "unknown"} ${request.url()}`,
          );
        });
        page.on("response", (response) => {
          if (response.status() >= 400) {
            errors.push(`${response.status()} ${response.url()}`);
          }
        });

        await page.goto(baseUrl);
        await page.waitForFunction(() => window.runCraftLighting);
        const sample = await page.evaluate(
          (scenario) => window.runCraftLighting(scenario),
          config,
        );

        const pngName = `${config.id}.png`;
        const pngPath = join(outDir, pngName);
        await page.screenshot({ path: pngPath });
        const pngBytes = await readFile(pngPath);
        assert(pngBytes.length > 4096, `${config.id}: suspiciously small PNG`);
        const pngSha256 = createHash("sha256").update(pngBytes).digest("hex");

        const challengerResponse = await page.evaluate(() =>
          window.probeChallengerShadow(),
        );
        assert.deepEqual(errors, [], config.id);

        const row = {
          ...validateScenario(
            config,
            sample,
            challengerResponse,
            expectContactApi,
          ),
          capture: { file: pngName, bytes: pngBytes.length, sha256: pngSha256 },
        };
        report.rows.push(row);
        console.log(
          config.id,
          JSON.stringify({
            playerU: Number(row.state.playerU.toFixed(4)),
            inTunnel: row.state.inTunnel,
            contactApi: row.lighting.hasContactApi,
            margin: row.lighting.margin,
            challengerProbe: {
              id: row.lighting.challengerResponse.challengerId,
              darkenedPx: row.lighting.challengerResponse.darkenedPixels,
              maxDelta: row.lighting.challengerResponse.maxChannelDelta,
            },
            calls: row.lighting.render.calls,
            triangles: row.lighting.render.triangles,
            pngBytes: row.capture.bytes,
          }),
        );
      } finally {
        await page.close();
      }
    }

    await writeFile(
      join(outDir, "report.json"),
      JSON.stringify(report, null, 2) + "\n",
    );
  } finally {
    try {
      await browser?.close();
    } finally {
      try {
        if (server) await new Promise((done) => server.httpServer.close(done));
      } finally {
        await rm(root, { force: true, recursive: true });
      }
    }
  }
}

async function verifyReportCaptures(reportPath, report) {
  const dir = dirname(reportPath);
  for (const row of report.rows) {
    const pngPath = join(dir, row.capture.file);
    const bytes = await readFile(pngPath);
    assert.equal(
      bytes.length,
      row.capture.bytes,
      `${row.config.id}: PNG byte length mismatch at ${pngPath}`,
    );
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    assert.equal(
      sha256,
      row.capture.sha256,
      `${row.config.id}: PNG SHA-256 mismatch at ${pngPath}`,
    );
  }
}

async function compare(beforePath, afterPath) {
  const [before, after] = await Promise.all(
    [beforePath, afterPath].map(async (path) =>
      JSON.parse(await readFile(path, "utf8")),
    ),
  );
  assert(
    before.source.verified && after.source.verified,
    "Both reports must have verified source receipts",
  );
  await Promise.all([
    verifyReportCaptures(beforePath, before),
    verifyReportCaptures(afterPath, after),
  ]);
  assert.equal(before.browser, after.browser, "Different Chromium versions");
  assert.deepEqual(
    before.rows.map((row) => row.config),
    after.rows.map((row) => row.config),
    "Scenario configs differ",
  );
  console.log(
    `${before.source.revision.slice(0, 7)} → ${after.source.revision.slice(0, 7)} (paired deterministic poses; Chromium ${before.browser})`,
  );
  for (const [i, base] of before.rows.entries()) {
    const next = after.rows[i];
    assert.deepEqual(
      base.state,
      next.state,
      `${base.config.id}: simulated state/poses diverged`,
    );
    console.log(
      base.config.id,
      JSON.stringify({
        poseHash: base.state.poseHash.slice(0, 12),
        contactApi: [base.lighting.hasContactApi, next.lighting.hasContactApi],
        margin: [base.lighting.margin, next.lighting.margin],
        visibleChallengers: next.lighting.visibleChallengers,
        calls: [base.lighting.render.calls, next.lighting.render.calls],
        triangles: [
          base.lighting.render.triangles,
          next.lighting.render.triangles,
        ],
        pngChanged: base.capture.sha256 !== next.capture.sha256,
      }),
    );
  }
}

const args = process.argv.slice(2);
if (args.length === 3 && args[0] === "--compare") {
  await compare(resolve(args[1]), resolve(args[2]));
} else {
  assert(
    args.length === 3 || args.length === 4,
    "Usage: node tests/craft-lighting.browser.mjs ROOT REVISION OUT_DIR [SCENARIO] | --compare BEFORE/report.json AFTER/report.json",
  );
  await run(resolve(args[0]), args[1], resolve(args[2]), args[3]);
}
