import type { Vector3 } from "three";
import {
  missileHitFraction,
  missileObstruction,
  steerMissile,
} from "./missile-aim.ts";
import type { MissileShot, Race, Racer } from "./race.ts";

function advanceMissile(
  race: Race,
  shot: MissileShot,
  dt: number,
  classDt: number,
  fraction: number,
  previousPositions: ReadonlyMap<Racer, Vector3>,
) {
  steerMissile(race, shot, classDt);
  const from = shot.position;
  const to = from.clone().addScaledVector(shot.velocity, dt);
  const obstruction = missileObstruction(race, from, to);
  let impact = obstruction;
  let hit: Racer | undefined;
  for (const target of race.racers) {
    if (
      target.id === shot.owner ||
      target.eliminated ||
      target.finished ||
      target.recoveredThisStep
    )
      continue;
    const before = previousPositions.get(target) ?? target.position;
    const end =
      fraction === 1
        ? target.position
        : before.clone().lerp(target.position, fraction);
    const t = missileHitFraction(from, to, before, end);
    if (t >= impact || t > 1) continue;
    if (
      missileObstruction(
        race,
        from.clone().lerp(to, t),
        before.clone().lerp(end, t),
      ) <= 1
    )
      continue;
    impact = t;
    hit = target;
  }
  from.lerp(to, Math.min(1, impact));
  if (impact <= 1) {
    if (hit) race.damage(hit, 28, "MISSILE");
    shot.life = 0;
  }
}

export function advanceOrdnance(
  race: Race,
  dt: number,
  classDt: number,
  previousPositions: ReadonlyMap<Racer, Vector3>,
) {
  for (const shot of race.shots) {
    const step = Math.min(classDt, shot.life);
    if (shot.type === "MISSILE" && step > 0)
      advanceMissile(
        race,
        shot,
        dt * (step / classDt),
        step,
        step / classDt,
        previousPositions,
      );
    shot.life -= step;
  }
  race.shots = race.shots.filter((s) => s.life > 0);
  for (const mine of race.mines) {
    mine.life -= classDt;
    for (const r of race.racers)
      if (
        !r.eliminated &&
        !r.finished &&
        r.id !== mine.owner &&
        r.position.distanceTo(mine.position) < 5
      ) {
        race.damage(r, 24, "MINE");
        mine.life = 0;
        break;
      }
  }
  race.mines = race.mines.filter((m) => m.life > 0);
}
