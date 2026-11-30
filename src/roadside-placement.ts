import * as THREE from "three";
import {
  roadFrame,
  roadSurfaceEdge,
  type RoadSurfaceFrame,
} from "./road-cross-section.ts";
import type { Track } from "./track.ts";

export function horizontalRoadRight(frame: RoadSurfaceFrame) {
  return new THREE.Vector3(frame.tangent.z, 0, -frame.tangent.x).normalize();
}

export function roadsideOffset(
  track: Track,
  frame: RoadSurfaceFrame,
  side: number,
  depth: number,
) {
  const right = horizontalRoadRight(frame);
  return Math.max(
    ...[-depth / 2, 0, depth / 2].map((z) => {
      const nearby = roadFrame(track, frame.u * track.length + z, frame.branch);
      const crest = roadSurfaceEdge(nearby, side);
      return crest.sub(frame.p).dot(right) * side;
    }),
  );
}
