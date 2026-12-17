import * as THREE from "three";

export interface LightStrip {
  start: THREE.Vector3;
  end: THREE.Vector3;
  color: THREE.Color;
  radius: number;
  cover?: boolean;
  ceiling?: THREE.Vector3;
}

const strips = new WeakMap<THREE.Object3D, LightStrip[]>();

/** Register the world-space line of a luminous lens before its geometry is batched. */
export function lightStrip(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  color: THREE.ColorRepresentation,
  radius: number,
  strength: number,
  ceiling?: THREE.Vector3,
) {
  let sources = strips.get(parent);
  if (!sources) strips.set(parent, (sources = []));
  sources.push({
    start: a.clone(),
    end: b.clone(),
    color: new THREE.Color(color).multiplyScalar(strength),
    radius,
    ceiling,
  });
}

export function boxLight(
  parent: THREE.Object3D,
  transform: THREE.Matrix4,
  color: THREE.ColorRepresentation,
  radius: number,
  strength: number,
) {
  const size = new THREE.Vector3().setFromMatrixScale(transform);
  const side = Math.max(size.x, size.y, size.z);
  const axis = side === size.x ? 0 : side === size.y ? 1 : 2;
  const half = new THREE.Vector3()
    .setFromMatrixColumn(transform, axis)
    .multiplyScalar(0.5);
  const center = new THREE.Vector3().setFromMatrixPosition(transform);
  lightStrip(
    parent,
    center.clone().sub(half),
    center.add(half),
    color,
    radius,
    strength,
  );
}

export function skyCover(
  parent: THREE.Object3D,
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
) {
  let sources = strips.get(parent);
  if (!sources) strips.set(parent, (sources = []));
  sources.push({ start, end, radius, color: new THREE.Color(0), cover: true });
}

export function circuitSources(root: THREE.Object3D) {
  const sources: LightStrip[] = [];
  root.traverse((node) => {
    const lamps = strips.get(node);
    if (lamps) sources.push(...lamps);
  });
  return sources;
}
