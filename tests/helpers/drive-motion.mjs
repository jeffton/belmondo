import assert from "node:assert/strict";

export const simulationStep = 1 / 120;

export function motionSample(frame) {
  const {
    state,
    frameTimestamp,
    countdown,
    time,
    lap,
    progress,
    branch,
    grounded,
    height,
    shield,
    worldPosition,
    velocity,
    lateralPosition,
  } = frame;
  return {
    state,
    frameTimestamp,
    countdown,
    time,
    lap,
    progress,
    branch,
    grounded,
    height,
    shield,
    worldPosition,
    velocity,
    lateralPosition,
  };
}

export function validateMotion(previous, current, track, frameInterval) {
  const dt = current.time - previous.time;
  const frameDt = (current.frameTimestamp - previous.frameTimestamp) / 1000;
  const epsilon = 1e-8;
  assert(
    Math.abs(frameDt - frameInterval) <= epsilon &&
      dt >= -epsilon &&
      dt <= frameDt + simulationStep + epsilon,
    `Telemetry skipped a driven frame: clock ${frameDt}s, simulation ${dt}s`,
  );
  if (
    previous.state === "race" &&
    current.state === "race" &&
    previous.countdown === 0 &&
    current.countdown === 0
  )
    assert(
      Math.abs(dt - frameDt) <= simulationStep + epsilon,
      `Active simulation did not track its driven frame: clock ${frameDt}s, simulation ${dt}s`,
    );
  assert(
    current.lap >= previous.lap && current.lap <= previous.lap + 1,
    "Lap progress cannot jump during the driven route",
  );
  if (current.lap > previous.lap) {
    const finish = track.frame(track.finishS);
    const sideOfPlane = (position) => {
      const [x, y, z] = position;
      return (
        (x - finish.p.x) * finish.tangent.x +
        (y - finish.p.y) * finish.tangent.y +
        (z - finish.p.z) * finish.tangent.z
      );
    };
    assert(
      sideOfPlane(previous.worldPosition) <= epsilon &&
        sideOfPlane(current.worldPosition) >= -epsilon,
      "Lap increment did not cross the physical timing plane",
    );
  }

  // The stopwatch freezes at the result, but the frame's remaining fixed
  // updates can still advance the finish coast. Bound the activity by the
  // real frame's maximum fixed steps, not by the frozen stopwatch.
  const movementDt =
    previous.state === "race" && current.state === "results"
      ? Math.ceil((frameDt - epsilon) / simulationStep) * simulationStep
      : dt;
  const before = previous.progress * track.length;
  const canonicalDelta = (current.progress - previous.progress) * track.length;
  // The coordinate seam is not the lap timing line. Unwrap adjacent physical
  // station samples independently of which side of the timing line they face.
  const delta =
    canonicalDelta - Math.round(canonicalDelta / track.length) * track.length;
  const movement = current.worldPosition.map(
    (v, i) => v - previous.worldPosition[i],
  );
  const speed = Math.max(
    Math.hypot(...previous.velocity),
    Math.hypot(...current.velocity),
  );
  const metric = Math.min(
    ...[before, before + delta / 2, before + delta].map(
      (s) => track.frame(s, current.branch).metric,
    ),
  );
  // Race's road-contact window permits a local correction of up to three metres.
  assert(
    delta <= Math.max(Math.hypot(...movement), speed * movementDt) / metric + 3,
    `Station advance ${delta}m exceeds physical movement over ${movementDt}s`,
  );
  assert(
    -delta <= (speed * movementDt) / metric + 3,
    `Backwards checkpoint jump ${-delta}m over ${movementDt}s`,
  );
  const alongPlane = ([x, , z]) => Math.hypot(x, z);
  const planarSpeed = Math.max(
    alongPlane(previous.velocity),
    alongPlane(current.velocity),
  );
  assert(
    alongPlane(movement) <= planarSpeed * movementDt + 3,
    `World-plane snap ${alongPlane(movement)}m over ${movementDt}s`,
  );
  const verticalSpeed = Math.max(
    Math.abs(previous.velocity[1]),
    Math.abs(current.velocity[1]),
  );
  assert(
    Math.abs(movement[1]) <= verticalSpeed * movementDt + 3,
    `Vertical snap ${movement[1]}m across road/landing over ${movementDt}s (endpoint speed ${verticalSpeed}m/s)`,
  );
}
