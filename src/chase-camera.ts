import type * as THREE from "three";
import type { Track } from "./track.ts";
import type { TerrainSurface } from "./environment.ts";
import { getRoadSurface } from "./road-surface.ts";
import { ROAD_LOOK_BEHIND, ROAD_LOOK_AHEAD } from "./road-projection.ts";
import { mod } from "./track.ts";
// Project only onto the racer's local route: a global nearest-road query can
// attach the camera to the upper deck at an over/under crossing.
export function chaseCameraSurface(
  track: Track,
  contactS: number,
  branch: number,
  position: THREE.Vector3,
  terrain: TerrainSurface,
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
  const road = getRoadSurface(track).beneath(
    position.clone().setY(Infinity),
    Infinity,
    (station, route) => {
      const ds =
        mod(station - contactS + track.length / 2, track.length) -
        track.length / 2;
      if (ds < -ROAD_LOOK_BEHIND || ds > ROAD_LOOK_AHEAD) return false;
      return (
        route === branch ||
        !branch ||
        !route ||
        track.bounds(station, branch).connected
      );
    },
  );
  let height = road?.point.y ?? -Infinity;
  // Do not pick a podium or another deck above the local raceway.
  if (!track.isTunnel(s, branch)) {
    const ceiling = Math.max(height, track.frame(s, branch).p.y) + 6;
    height = Math.max(
      height,
      terrain.cameraHeightAt(position.x, position.z, ceiling),
    );
  }
  return height;
}

export function clearChaseCamera(
  position: THREE.Vector3,
  track: Track,
  player: { contactS: number; branch: number },
  terrain: TerrainSurface,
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
