import * as THREE from "three";
import type { MissileShot, Race, Racer } from "./race.ts";
import { mod } from "./track.ts";

export const MISSILE_RANGE = 220;
export const MISSILE_LIFE = 3;
const MISSILE_SPEED = 320;
const HIT_RADIUS = 5;
const SIGHT_COS = Math.cos(THREE.MathUtils.degToRad(16));
const LAUNCH_ASSIST = THREE.MathUtils.degToRad(10);
const LEAD_COS = Math.cos(LAUNCH_ASSIST);
const PURSUIT_COS = Math.cos(THREE.MathUtils.degToRad(42));
const TURN_RATE = THREE.MathUtils.degToRad(34);

export function missileSpeed(race: Race) {
  return MISSILE_SPEED * race.classSpec.pace;
}

export function missileForward({ yaw, pitch }: Racer) {
  const horizontal = Math.cos(pitch);
  return new THREE.Vector3(
    Math.sin(yaw) * horizontal,
    -Math.sin(pitch),
    Math.cos(yaw) * horizontal,
  );
}

function interceptTime(
  offset: THREE.Vector3,
  motion: THREE.Vector3,
  speed: number,
) {
  const a = speed ** 2 - motion.lengthSq();
  const b = offset.dot(motion);
  const c = offset.lengthSq();
  const discriminant = b * b + a * c;
  if (discriminant < 0) return Infinity;
  const closing = Math.sqrt(discriminant) - b;
  return closing > 0 ? c / closing : Infinity;
}

function turnToward(
  direction: THREE.Vector3,
  lead: THREE.Vector3,
  maxAngle: number,
) {
  const error = direction.angleTo(lead);
  if (error <= maxAngle) return direction.copy(lead);
  const axis = new THREE.Vector3().crossVectors(direction, lead).normalize();
  return direction.applyAxisAngle(axis, maxAngle);
}

export function missileObstruction(
  race: Race,
  from: THREE.Vector3,
  to: THREE.Vector3,
) {
  return race.surface.missileObstacles.firstImpact(
    race.surface,
    race.terrain,
    from,
    to,
  );
}

export interface MissileAim {
  target: Racer;
  lead: THREE.Vector3;
}

export function chooseMissileAim(
  race: Race,
  source: Racer,
  previous?: Racer,
): MissileAim | null {
  if (source.recoveredThisStep) return null;
  const origin = source.position;
  const forward = missileForward(source);
  const { track } = race;
  const speed = missileSpeed(race);
  const candidates = [];
  for (const target of race.racers) {
    if (
      target === source ||
      target.eliminated ||
      target.finished ||
      target.protect > 0 ||
      target.recoveredThisStep
    )
      continue;
    const offset = target.position.clone().sub(origin);
    const distance = offset.length();
    if (
      distance === 0 ||
      distance > MISSILE_RANGE ||
      offset.dot(forward) < distance * SIGHT_COS
    )
      continue;
    const stationGap =
      mod(target.contactS - source.contactS + track.length / 2, track.length) -
      track.length / 2;
    if (Math.abs(stationGap) > MISSILE_RANGE * 1.25) continue;
    if (
      source.branch &&
      target.branch &&
      source.branch !== target.branch &&
      !track.bounds(source.contactS, source.branch).connected &&
      !track.bounds(target.contactS, target.branch).connected
    )
      continue;
    const time = interceptTime(offset, target.velocity, speed);
    const classTime = time * race.classSpec.pace;
    if (classTime >= MISSILE_LIFE) continue;
    const intercept = target.position
      .clone()
      .addScaledVector(target.velocity, time);
    const lead = intercept.clone().sub(origin).normalize();
    const alignment = forward.dot(lead);
    if (alignment < LEAD_COS) continue;
    const score =
      Math.acos(Math.min(1, alignment)) +
      classTime * 0.18 -
      (target === previous ? 0.035 : 0);
    candidates.push({ target, lead, intercept, time, score });
  }
  candidates.sort((a, b) => a.score - b.score || a.target.id - b.target.id);
  for (const aim of candidates) {
    if (
      race.racers.some(
        (other) =>
          other !== source &&
          other !== aim.target &&
          !other.eliminated &&
          !other.finished &&
          !other.recoveredThisStep &&
          missileHitFraction(
            origin,
            aim.intercept,
            other.position,
            other.position.clone().addScaledVector(other.velocity, aim.time),
          ) < 1,
      )
    )
      continue;
    if (missileObstruction(race, origin, aim.target.position) <= 1) continue;
    if (
      !aim.intercept.equals(aim.target.position) &&
      missileObstruction(race, origin, aim.intercept) <= 1
    )
      continue;
    return aim;
  }
  return null;
}

export function missileLaunchDirection(source: Racer, aim: MissileAim | null) {
  const forward = missileForward(source);
  return aim ? aim.lead : forward;
}

export function steerMissile(race: Race, shot: MissileShot, classDt: number) {
  if (shot.target === undefined) return;
  const target = race.racers[shot.target];
  if (
    target &&
    !target.eliminated &&
    !target.finished &&
    !target.recoveredThisStep
  ) {
    const speed = missileSpeed(race);
    const offset = target.position.clone().sub(shot.position);
    const current = shot.velocity.clone().divideScalar(speed);
    const time = interceptTime(offset, target.velocity, speed);
    if (
      current.dot(offset) > offset.length() * PURSUIT_COS &&
      time * race.classSpec.pace < shot.life &&
      missileObstruction(race, shot.position, target.position) > 1
    ) {
      const lead = offset.addScaledVector(target.velocity, time).normalize();
      if (current.dot(lead) > PURSUIT_COS) {
        shot.velocity
          .copy(turnToward(current, lead, TURN_RATE * classDt))
          .multiplyScalar(speed);
        return;
      }
    }
  }
  shot.target = undefined;
}

export function missileHitFraction(
  from: THREE.Vector3,
  to: THREE.Vector3,
  targetFrom: THREE.Vector3,
  targetTo: THREE.Vector3,
): number {
  const offset = from.clone().sub(targetFrom);
  const c = offset.lengthSq() - HIT_RADIUS ** 2;
  const movement = to.clone().sub(from).sub(targetTo).add(targetFrom);
  const b = offset.dot(movement);
  if (b > 0) return Infinity;
  if (c <= 0) return 0;
  const discriminant = b * b - movement.lengthSq() * c;
  if (discriminant < 0) return Infinity;
  return c / (Math.sqrt(discriminant) - b);
}
