import * as THREE from "three";
import type { Track } from "./track.ts";

export function freezeDaylight(
  key: THREE.DirectionalLight,
  track: Track,
  direction: THREE.Vector3,
) {
  const rotation = new THREE.Matrix4().lookAt(
    direction,
    new THREE.Vector3(),
    key.up,
  );
  const inverse = rotation.clone().transpose();
  const bounds = new THREE.Box3();
  const point = new THREE.Vector3();
  for (let s = 0; s < track.length; s += 25) {
    const [start, end] = track.config.split;
    const u = s / track.length;
    for (const branch of u > start && u < end ? [-1, 1] : [0]) {
      bounds.expandByPoint(
        point.copy(track.frame(s, branch).p).applyMatrix4(inverse),
      );
    }
  }
  const center = bounds.getCenter(point).applyMatrix4(rotation);
  const size = bounds.getSize(new THREE.Vector3());
  // Include adjacent districts and the terrain facing the circuit, not the whole skybox.
  const w = size.x * 0.5 + 300;
  const h = size.y * 0.5 + 300;
  const depth = size.z * 0.5 + 1250;
  key.target.position.copy(center);
  key.target.updateMatrixWorld();
  key.position.copy(center).addScaledVector(direction, depth);

  const shadow = key.shadow;
  shadow.autoUpdate = false;
  shadow.needsUpdate = true;
  shadow.camera.left = -w;
  shadow.camera.right = w;
  shadow.camera.bottom = -h;
  shadow.camera.top = h;
  shadow.camera.near = 1;
  shadow.camera.far = depth * 2;
  shadow.camera.updateProjectionMatrix();
  shadow.mapSize.set(2048, Math.ceil((2048 * h) / w));
  const footprint = (2 * w) / shadow.mapSize.x;
  shadow.normalBias = footprint * 1.35;
  shadow.bias = (-footprint * 0.55) / shadow.camera.far;
  shadow.radius = 0.8;
  shadow.intensity = 0.84;
  key.castShadow = true;
}
