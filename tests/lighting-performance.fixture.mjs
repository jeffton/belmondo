import * as THREE from "three";
import { World } from "/src/world.ts";
import { Race, CRAFT, SPEED_CLASSES } from "/src/race.ts";
import { HOVER, GATES } from "/src/race-rules.ts";
import { makeTrack, TRACK_INDEX } from "/src/track.ts";
import { playerPilot } from "/tests/helpers/player-pilot.js";

const dt = 1 / 120;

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
  for (const racer of race.racers) {
    const s = u * track.length + racer.s - gridOrigin;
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
      reject(Error(`Asset failed: ${url}`));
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

window.benchmarkLighting = async (config) => {
  const track = makeTrack(TRACK_INDEX[config.course]);
  const canvas = document.querySelector("canvas");
  const { world, race } = await buildScene(canvas, track, config);
  const renderer = world.renderer;
  renderer.info.autoReset = false;
  const gl = renderer.getContext();
  const pixel = new Uint8Array(4);
  const debug = gl.getExtension("WEBGL_debug_renderer_info");
  const rows = [];
  let steps = 0;

  // Read the just-rendered default framebuffer, then drain the GL queue.
  // This includes synchronization/readback overhead, not just GPU execution.
  function completeRender() {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    gl.finish();
  }

  for (let frame = -config.warm; frame < config.frames; frame++) {
    for (let step = 0; step < 2; step++) {
      race.update(
        dt,
        playerPilot(track, race.player, config.branch, config.speedClass),
      );
      steps++;
      if (race.player.recoveredThisStep)
        throw Error(`Player rescued on step ${steps}`);
    }
    renderer.info.reset();
    const start = performance.now();
    world.draw(race, 2 * dt);
    const submit = performance.now();
    completeRender();
    const done = performance.now();
    if (renderer.getRenderTarget())
      throw Error("Draw did not leave the default framebuffer bound");
    const error = gl.getError();
    if (error !== gl.NO_ERROR)
      throw Error(`WebGL error ${error} on frame ${frame}`);
    if (frame < 0) continue;
    const { calls, triangles } = renderer.info.render;
    const camera = world.camera;
    rows.push({
      submitMs: submit - start,
      completeMs: done - start,
      calls,
      triangles,
      state: {
        time: race.time,
        racers: race.racers.map(samplePose),
        camera: [
          ...camera.position.toArray(),
          ...camera.quaternion.toArray(),
          camera.fov,
          camera.aspect,
        ],
      },
    });
  }

  return {
    track: track.config.name,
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
    rows,
  };
};
