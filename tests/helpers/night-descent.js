import { roadFrame } from "../../src/road-surface.ts";
import { pilotInputs } from "../pilot-inputs.js";
import { playerPilot } from "./player-pilot.js";

export const descentStep = 1 / 120;

export function descentGateWitness(track) {
  const gate = roadFrame(track, track.finishS + (26 * track.length) / 32);
  return (previous, position) => {
    const before = previous.clone().sub(gate.p).dot(gate.tangent);
    const after = position.clone().sub(gate.p).dot(gate.tangent);
    if (!(before < 0 && after >= 0)) return false;
    const crossing = previous.clone().lerp(position, before / (before - after));
    const lateral = crossing.sub(gate.p).dot(gate.right);
    return lateral < gate.edgeLeft.x || lateral > gate.edgeRight.x;
  };
}

// Seed a viable approach at the edge of NOCTILUCENT's steep final descent.
// After this point all travel, including flight, uses the real race solver.
export function startNightDescent(race, gate = 26) {
  const { track, player } = race;
  const s = 0.843 * track.length;
  const frame = track.frame(s);
  race.countdown = 0;
  player.contactS = s;
  player.s = s;
  player.gate = gate;
  player.checkpoint = { s, branch: 0, gate };
  player.yaw = Math.atan2(frame.tangent.x, frame.tangent.z) - 0.22;
  player.pitch = -Math.asin(frame.tangent.y);
  player.position.copy(frame.p).addScaledVector(frame.right, -16);
  player.position.y += 2.2;
  player.velocity.set(
    Math.sin(player.yaw) * 175,
    175 * frame.tangent.y,
    Math.cos(player.yaw) * 175,
  );
}

export function advanceNightDescent(race) {
  const { track, player } = race;
  const controls = playerPilot(track, player, -1, 0);
  const u = player.contactS / track.length;
  const descentExit = track.config.sections.descent[1];
  if (u >= 0.88 && u < descentExit) {
    const air = controls.airLeft - controls.airRight;
    const target = 136;
    const slowing = Math.min(1, Math.max(0, (player.speed - target) / 18));
    const coupled = pilotInputs({
      throttle: controls.throttle && player.speed < target + 3,
      steer: controls.steer,
      air,
      slowing,
    });
    coupled.airLeft = Math.max(coupled.airLeft, controls.airLeft);
    coupled.airRight = Math.max(coupled.airRight, controls.airRight);
    race.update(descentStep, coupled);
    return;
  }
  race.update(descentStep, controls);
}
