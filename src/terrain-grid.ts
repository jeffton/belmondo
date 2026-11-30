import * as THREE from "three";

export const TERRAIN_STEP = 23;

export function terrainGrid(heights: Float32Array, EXTENT: number) {
  const STEP = TERRAIN_STEP;
  const CELLS = (2 * EXTENT) / STEP;
  const STRIDE = CELLS + 1;
  function cellAt(x: number, z: number) {
    const gx = (x + EXTENT) / STEP,
      gz = (z + EXTENT) / STEP;
    if (gx < 0 || gz < 0 || gx >= CELLS || gz >= CELLS) return null;
    const ix = Math.floor(gx),
      iz = Math.floor(gz);
    return { ix, iz, u: gx - ix, v: gz - iz };
  }
  function heightAt(x: number, z: number) {
    const cell = cellAt(x, z);
    if (!cell) return -25;
    const { ix, iz, u, v } = cell;
    const a = heights[iz * STRIDE + ix],
      b = heights[iz * STRIDE + ix + 1];
    const c = heights[(iz + 1) * STRIDE + ix],
      d = heights[(iz + 1) * STRIDE + ix + 1];
    return u + v <= 1
      ? a + (b - a) * u + (c - a) * v
      : d + (c - d) * (1 - u) + (b - d) * (1 - v);
  }
  function sweepSurface(
    from: THREE.Vector3,
    to: THREE.Vector3,
    clearance = 1.1,
  ) {
    // Split the sweep at every crossed grid boundary and triangle diagonal.
    // Height difference is linear inside each exact rendered triangle.
    const delta = to.clone().sub(from);
    const times = [0, 1];
    for (const axis of ["x", "z"] as const) {
      if (delta[axis] === 0) continue;
      const low = Math.max(
        0,
        Math.ceil((Math.min(from[axis], to[axis]) + EXTENT) / STEP),
      );
      const high = Math.min(
        CELLS,
        Math.floor((Math.max(from[axis], to[axis]) + EXTENT) / STEP),
      );
      for (let n = low; n <= high; n++) {
        const t = (-EXTENT + n * STEP - from[axis]) / delta[axis];
        if (t > 0 && t < 1) times.push(t);
      }
    }
    times.sort((a, b) => a - b);
    const breaks = [...times];
    for (let i = 0; i < times.length - 1; i++) {
      const middle = (times[i] + times[i + 1]) / 2;
      const cell = cellAt(from.x + delta.x * middle, from.z + delta.z * middle);
      if (!cell || delta.x + delta.z === 0) continue;
      const diagonal = -2 * EXTENT + (cell.ix + cell.iz + 1) * STEP;
      const t = (diagonal - from.x - from.z) / (delta.x + delta.z);
      if (t > times[i] && t < times[i + 1]) breaks.push(t);
    }
    breaks.sort((a, b) => a - b);
    for (let i = 0; i < breaks.length - 1; i++) {
      const a = breaks[i],
        b = breaks[i + 1],
        middle = (a + b) / 2;
      const cell = cellAt(from.x + delta.x * middle, from.z + delta.z * middle);
      if (!cell) continue;
      // Get one triangle's plane, also valid at its boundary endpoints.
      const { ix, iz } = cell;
      const h00 = heights[iz * STRIDE + ix],
        h10 = heights[iz * STRIDE + ix + 1];
      const h01 = heights[(iz + 1) * STRIDE + ix],
        h11 = heights[(iz + 1) * STRIDE + ix + 1];
      const lower = cell.u + cell.v <= 1;
      const dx = (lower ? h10 - h00 : h11 - h01) / STEP;
      const dz = (lower ? h01 - h00 : h11 - h10) / STEP;
      const x0 = -EXTENT + ix * STEP,
        z0 = -EXTENT + iz * STEP;
      const plane = (x: number, z: number) =>
        lower
          ? h00 + (x - x0) * dx + (z - z0) * dz
          : h11 + (x - x0 - STEP) * dx + (z - z0 - STEP) * dz;
      const distance = (t: number) =>
        from.y +
        delta.y * t -
        clearance -
        plane(from.x + delta.x * t, from.z + delta.z * t);
      const da = distance(a),
        db = distance(b);
      if (da > 0 && db > 0) continue;
      const fraction = da <= 0 ? a : a + ((b - a) * da) / (da - db);
      const point = from.clone().addScaledVector(delta, fraction);
      point.y = plane(point.x, point.z);
      return {
        fraction,
        point,
        normal: new THREE.Vector3(-dx, 1, -dz).normalize(),
      };
    }
    return null;
  }
  return { heightAt, sweepSurface };
}
