import * as THREE from "three";
import { World } from "../src/world.ts";
import { Race, CRAFT } from "../src/race.ts";
import { makeTrack, TRACKS, mod } from "../src/track.ts";
import { getRoadSurface, roadFrame } from "../src/road-surface.ts";
import { placeDrive, driveInput } from "./bank-redesign-drive.mjs";

const dt = 1 / 120;
const canvas = document.querySelector("canvas");
let world;
let track;

function poses(racer) {
  return {
    s: racer.contactS,
    u: mod(racer.contactS / track.length, 1),
    branch: racer.branch,
    speed: racer.speed,
    position: racer.position.toArray(),
    pitch: racer.pitch,
    yaw: racer.yaw,
    grounded: racer.grounded,
    shield: racer.shield,
    wall: !!racer.wallTouched,
    rescue: !!racer.recoveredThisStep,
  };
}

function sampleCrossSection(s, branch) {
  const frame = roadFrame(track, s, branch);
  const points = [];
  for (let x = frame.clipMin - 20; x <= frame.clipMax + 20; x += 0.5) {
    const p = frame.p.clone().addScaledVector(frame.right, x);
    const road = getRoadSurface(track).beneath(
      p.clone().addScaledVector(frame.up, 6),
      14,
    );
    points.push({
      x,
      road: road?.point.y ?? null,
      bank: p.y,
      terrain: world.environment.terrain.heightAt(p.x, p.z),
    });
  }
  return points;
}

function place(racer, s, branch, x, speed) {
  const frame = track.frame(s, branch);
  racer.s = racer.contactS = s;
  racer.branch = branch;
  racer.position.copy(frame.p).addScaledVector(frame.right, x);
  racer.position.y += 2.2;
  racer.grounded = true;
  racer.speed = speed;
  racer.velocity.copy(frame.tangent).multiplyScalar(speed);
  racer.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
  racer.pitch = -Math.asin(frame.tangent.y);
}

function configView() {
  world.resize();
  world.setView("chase");
  world.camera.fov = 68;
  world.camera.up.set(0, 1, 0);
  world.camera.updateProjectionMatrix();
  world.time = 4;
}

function results(race) {
  return {
    quality: world.quality,
    canvas: [canvas.width, canvas.height],
    viewport: [canvas.clientWidth, canvas.clientHeight],
    camera: world.camera.position.toArray(),
    cameraQ: world.camera.quaternion.toArray(),
    player: poses(race.player),
    render: { ...world.renderer.info.render },
    geometry: { ...world.renderer.info.memory },
  };
}

function fixtureRace(mode) {
  const terrain = world.environment.terrain;
  const race = new Race(track, 0, mode, 0, terrain.simulation ?? terrain);
  race.countdown = 0;
  world.setupRacers(race, CRAFT);
  return race;
}

window.bankQA = {
  names: TRACKS.map((track) => track.name),
  async build(index) {
    let didStart = false;
    const loaded = new Promise((resolve, reject) => {
      THREE.DefaultLoadingManager.onStart = () => {
        didStart = true;
      };
      THREE.DefaultLoadingManager.onError = (url) => reject(new Error(url));
      THREE.DefaultLoadingManager.onLoad = resolve;
    });
    const start = performance.now();
    world ??= new World(canvas);
    world.quality = "retro";
    track = makeTrack(index);
    world.build(track);
    fixtureRace("race");
    if (didStart) await loaded;
    await world.renderer.compileAsync(world.scene, world.camera);
    return { buildMs: performance.now() - start, length: track.length };
  },
  matched(u, branch, section = false, side = 1) {
    const s = u * track.length;
    const race = fixtureRace("race");
    configView();
    const speed = 130;
    const warmFrames = 16;
    const times = [];
    for (let i = 0; i <= warmFrames; i++) {
      const station = s - ((warmFrames - i) * speed) / 30;
      for (const r of race.racers) {
        place(
          r,
          station + (r.id ? r.id * 19 : 0),
          branch,
          r.id ? ((r.id % 3) - 1) * 7 : 0,
          speed,
        );
      }
      const before = performance.now();
      world.draw(race, 1 / 30);
      times.push(performance.now() - before);
    }
    const result = results(race);
    if (section) {
      const f = track.frame(s, branch);
      world.camera.up.set(0, 1, 0);
      const view =
        section === "bridge"
          ? [70, -31, -9, 52]
          : section === "low"
            ? [42, -18, 7, 58]
            : [40, -46, 38, 52];
      world.camera.position
        .copy(f.p)
        .addScaledVector(f.right, side * view[0])
        .addScaledVector(f.tangent, view[1]);
      world.camera.position.y = f.p.y + view[2];
      world.camera.lookAt(f.p);
      world.camera.fov = view[3];
      world.camera.updateProjectionMatrix();
      world.renderer.render(world.scene, world.camera);
      return {
        ...result,
        framing: results(race),
        crossSection: sampleCrossSection(s, branch),
      };
    }
    return { ...result, cpuSubmitMs: times.slice(4) };
  },
  prepareDrive(u, branch, side, options) {
    configView();
    const race = fixtureRace("trial");
    placeDrive(track, race, u, branch, side);
    world.draw(race, 1 / 30);
    this.drive = { race, step: 0, side, options };
    return results(race);
  },
  driveFrame(replayInput) {
    const { race, side, options } = this.drive;
    const r = race.player;
    const input =
      replayInput ?? driveInput(track, r, side, this.drive.step / 30, options);
    let touched = false;
    let rescued = false;
    let allGrounded = true;
    for (let sub = 0; sub < 4; sub++) {
      race.update(dt, input);
      touched ||= r.wallTouched;
      rescued ||= r.recoveredThisStep;
      allGrounded &&= r.grounded;
    }
    world.draw(race, 1 / 30);
    this.drive.step++;
    const frame = track.frame(r.contactS, r.branch);
    const relative = r.position.clone().sub(frame.p).dot(frame.right);
    const support = race.surface.beneath(r.position, 9);
    return {
      ...results(race),
      lateral: relative,
      width: frame.width,
      supportRise: support?.point.clone().sub(frame.p).dot(frame.up) ?? null,
      touched,
      rescued,
      allGrounded,
      input,
    };
  },
};
