import type * as THREE from "three";
import type { Track, TrackFrame } from "./track.ts";
import type { TerrainSurface } from "./environment.ts";

type CameraTerrain = Pick<TerrainSurface, "heightAt">;
// Project only onto the racer's local route: a global nearest-road query can
// attach the camera to the upper deck at an over/under crossing.
export function chaseCameraSurface(
  track: Track,
  contactS: number,
  branch: number,
  position: THREE.Vector3,
  terrain: CameraTerrain,
) {
  let s = contactS;
  for (let i = 0; i < 5; i++) {
    const f = track.frame(s, branch);
    const dx = position.x - f.p.x;
    const dz = position.z - f.p.z;
    // Find the actual banked cross-section in XZ. The horizontal tangent
    // is not perpendicular to its right vector when grade and bank combine.
    s +=
      (dx * f.right.z - dz * f.right.x) /
      ((f.tangent.x * f.right.z - f.tangent.z * f.right.x) * f.metric);
  }
  const f = track.frame(s, branch);
  const dx = position.x - f.p.x;
  const dz = position.z - f.p.z;
  const dy = -(f.up.x * dx + f.up.z * dz) / f.up.y;
  const lateral = dx * f.right.x + dy * f.right.y + dz * f.right.z;
  let height = -Infinity;
  if (!track.gap(f.u) && Math.abs(lateral) <= f.width) height = f.p.y + dy;
  // Bored tunnel roofs are above the road, not a camera floor.
  if (!track.isTunnel(s, branch))
    height = Math.max(height, terrain.heightAt(position.x, position.z));
  return height;
}

export function clearChaseCamera(
  position: THREE.Vector3,
  track: Track,
  player: { contactS: number; branch: number },
  terrain: CameraTerrain,
  clearance: number,
) {
  position.y = Math.max(
    position.y,
    chaseCameraSurface(
      track,
      player.contactS,
      player.branch,
      position,
      terrain,
    ) + clearance,
  );
}
