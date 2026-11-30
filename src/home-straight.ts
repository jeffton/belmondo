import { MathUtils, Vector3 } from "three";
import { mod } from "./track-math.ts";

export type HomeStraightPlan = {
  approach: number;
  runIn: number;
  venueLength: number;
} & ({ departure: number; heading: number } | { departure: null });

const vertical = new Vector3(0, 1, 0);

function transition(
  a: Vector3,
  b: Vector3,
  velocityA: Vector3,
  velocityB: Vector3,
  accelerationA: Vector3,
  accelerationB: Vector3,
  span: number,
) {
  const scale = span * span * 0.05;
  const first = a.clone().addScaledVector(velocityA, span / 5);
  const second = a
    .clone()
    .addScaledVector(velocityA, (2 * span) / 5)
    .addScaledVector(accelerationA, scale);
  const third = b
    .clone()
    .addScaledVector(velocityB, (-2 * span) / 5)
    .addScaledVector(accelerationB, scale);
  const fourth = b.clone().addScaledVector(velocityB, -span / 5);
  return (t: number) => {
    const k = 1 - t;
    return a
      .clone()
      .multiplyScalar(k ** 5)
      .addScaledVector(first, 5 * k ** 4 * t)
      .addScaledVector(second, 10 * k ** 3 * t ** 2)
      .addScaledVector(third, 10 * k ** 2 * t ** 3)
      .addScaledVector(fourth, 5 * k * t ** 4)
      .addScaledVector(b, t ** 5);
  };
}

export function shapeHomeStraight(
  plan: HomeStraightPlan,
  base: { p: Vector3 }[],
  length: number,
  finishS: number,
) {
  const count = base.length - 1;
  const pitch = length / count;
  const position = (s: number) => {
    const sample = mod(s, length) / pitch;
    const i = Math.floor(sample);
    return base[i].p.clone().lerp(base[i + 1].p, sample - i);
  };
  const radius = 3 * pitch;
  const velocity = (s: number) =>
    position(s + radius)
      .sub(position(s - radius))
      .multiplyScalar(0.5 / radius);
  const acceleration = (s: number) =>
    position(s + radius)
      .add(position(s - radius))
      .addScaledVector(position(s), -2)
      .multiplyScalar(1 / radius ** 2);

  const approachS = (plan.approach - 1) * length;
  const line = position(finishS);
  const forward = velocity(finishS - 10 * pitch);
  if (plan.departure !== null)
    forward
      .normalize()
      .applyAxisAngle(vertical, MathUtils.degToRad(plan.heading));
  const gridMetric = plan.departure === null ? forward.length() : 1;
  const firstGridS = finishS - plan.runIn / gridMetric;
  const grid = (s: number) =>
    plan.departure === null
      ? position(s)
      : line.clone().addScaledVector(forward, s - finishS);

  // The actual timing plane lies inside a sampled road cell. Use the same
  // grid tangent for both vertices of that cell so interpolation keeps its
  // world crossing exact, even when the new grid faces a different direction.
  const gridIn = Math.floor(firstGridS / pitch) * pitch;
  const gridOut = Math.ceil(finishS / pitch) * pitch;
  const straight = new Vector3();
  const entry = transition(
    position(approachS),
    grid(gridIn),
    velocity(approachS),
    forward,
    acceleration(approachS),
    straight,
    gridIn - approachS,
  );
  const departureS = plan.departure === null ? gridIn : plan.departure * length;
  const last =
    plan.departure === null
      ? Math.round(gridIn / pitch) - 1
      : Math.floor(departureS / pitch);
  const exit =
    plan.departure === null
      ? null
      : transition(
          grid(gridOut),
          position(departureS),
          forward,
          velocity(departureS),
          straight,
          acceleration(departureS),
          departureS - gridOut,
        );
  const reference = new Map<number, Vector3>();
  for (let i = Math.ceil(approachS / pitch); i <= last; i++) {
    const s = i * pitch;
    const p =
      s < gridIn
        ? entry((s - approachS) / (gridIn - approachS))
        : exit && s > gridOut
          ? exit((s - gridOut) / (departureS - gridOut))
          : grid(s);
    const index = mod(i, count);
    reference.set(index, base[index].p);
    base[index].p = p;
  }
  base[count].p.copy(base[0].p);
  return reference;
}
