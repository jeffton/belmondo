import { DoubleSide } from "three";

export function withDoubleSidedMeshes(root, cast) {
  const sides = new Map();
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    for (const material of [mesh.material].flat()) {
      if (!sides.has(material)) sides.set(material, material.side);
      material.side = DoubleSide;
    }
  });
  try {
    return cast();
  } finally {
    for (const [material, side] of sides) material.side = side;
  }
}
