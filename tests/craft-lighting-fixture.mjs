export const MIN_CHALLENGER_DARKENED_PIXELS = 4;
export const MIN_CHALLENGER_CHANNEL_DELTA = 2;

export const FIXTURE_SOURCE = `import * as THREE from "three";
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
