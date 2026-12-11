import * as THREE from "three";

export function buildMonsoonRotors(
  parent: THREE.Object3D,
  vents: THREE.Matrix4[],
) {
  const positions: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < 5; i++) {
    const bearing = (2 * Math.PI * i) / 5;
    const corner = (x: number, r: number, offset: number) => [
      x,
      r * Math.sin(bearing + offset),
      r * Math.cos(bearing + offset),
    ];
    const panel = (
      a: number[],
      b: number[],
      c: number[],
      d: number[],
      tint: number,
    ) => {
      positions.push(...a, ...b, ...c, ...a, ...c, ...d);
      const color = new THREE.Color(tint);
      for (let j = 0; j < 6; j++) colors.push(...color.toArray());
    };
    const leading = corner(0.48, 8.05, -0.03);
    const trailing = corner(-0.46, 8.05, 0.48);
    panel(
      corner(0.36, 2.4, -0.3),
      leading,
      trailing,
      corner(-0.36, 2.4, 0.33),
      0xffd697,
    );
    panel(
      leading,
      corner(0.44, 10.05, 0.12),
      corner(-0.45, 10.05, 0.53),
      trailing,
      0xe85228,
    );
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const blades = new THREE.InstancedMesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
    vents.length,
  );
  blades.name = "lock-12-ventilators";
  blades.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  parent.add(blades);
  const matrix = new THREE.Matrix4();
  return (time: number) => {
    vents.forEach((mount, i) => {
      matrix.makeRotationX(i * 1.7 + time * 1.49);
      blades.setMatrixAt(i, matrix.premultiply(mount));
    });
    blades.instanceMatrix.needsUpdate = true;
  };
}
