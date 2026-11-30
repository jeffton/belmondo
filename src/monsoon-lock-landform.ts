import * as THREE from "three";
import type { Track } from "./track.ts";

export function carveMonsoonLock(
  track: Track,
  lowerCell: (x: number, z: number, ceiling: number) => void,
  profile: "scenery" | "simulation" = "scenery",
) {
  const [start, end] = track.config.sections.dryLock!;
  const n = Math.ceil(((end - start - 0.02) * track.length) / 10);
  for (let i = 0; i <= n; i++) {
    const f = track.frame(
      (start + 0.01 + ((end - start - 0.02) * i) / n) * track.length,
    );
    const right = new THREE.Vector3(f.tangent.z, 0, -f.tangent.x).normalize();
    const startOffset = profile === "simulation" ? 7 : 3;
    for (
      let offset = f.width + startOffset;
      offset <= f.width + 204;
      offset += 3
    ) {
      const p = f.p.clone().addScaledVector(right, offset);
      if (profile === "simulation") {
        lowerCell(p.x, p.z, offset < f.width + 111 ? f.p.y - 18 : 26);
        continue;
      }
      const shore = offset - f.width;
      const raceDepth = THREE.MathUtils.lerp(
        10.25,
        18,
        THREE.MathUtils.smoothstep(shore, 35, 68),
      );
      lowerCell(p.x, p.z, shore < 111 ? f.p.y - raceDepth : 26);
    }
  }
}
