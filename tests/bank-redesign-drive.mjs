import * as THREE from "three";

export function placeDrive(track, race, u, branch, side) {
  const s = u * track.length;
  const f = track.frame(s, branch);
  const racer = race.player;
  racer.s = racer.contactS = s;
  racer.branch = branch;
  racer.position.copy(f.p).addScaledVector(f.right, side * (f.width - 6));
  racer.position.y += 2.2;
  racer.grounded = true;
  racer.speed = 100;
  racer.velocity.copy(f.tangent).multiplyScalar(racer.speed);
  racer.yaw = Math.atan2(f.tangent.x, f.tangent.z);
  racer.pitch = -Math.asin(f.tangent.y);
  racer.checkpoint = { s, branch, gate: racer.gate };
  race.countdown = 0;
  race.time = 10;
}

export function driveInput(
  track,
  racer,
  side,
  seconds,
  { approach = 1.6, bank = 4, damping = 0.35 } = {},
) {
  const frame = track.frame(racer.contactS, racer.branch);
  const offset = side * (frame.width + (seconds < approach ? bank : -9));
  const lateralVelocity = racer.velocity.dot(frame.right);
  const ahead = track.frame(racer.contactS + 28, racer.branch);
  const point = ahead.p
    .clone()
    .addScaledVector(ahead.right, offset - damping * lateralVelocity);
  const desired = Math.atan2(
    point.x - racer.position.x,
    point.z - racer.position.z,
  );
  const error = Math.atan2(
    Math.sin(desired - racer.yaw),
    Math.cos(desired - racer.yaw),
  );
  return {
    throttle: Number(racer.speed < 110),
    steer: THREE.MathUtils.clamp(error * 4 - racer.yawRate * 0.35, -1, 1),
  };
}
