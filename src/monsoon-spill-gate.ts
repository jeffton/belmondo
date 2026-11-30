import * as THREE from "three";
import type { courseArchitecture } from "./course-architecture.ts";
import type { EnvironmentSurface } from "./environment.ts";
import type { Track } from "./track.ts";

export const SPILL_GATE_STATION = 0.414;
const mouthWidth = 68;

export function spillParapetHeight(
  distance: number,
  water: number,
  parapet: number,
) {
  return THREE.MathUtils.lerp(
    water - 1,
    parapet,
    THREE.MathUtils.smoothstep(
      Math.abs(distance),
      mouthWidth / 2,
      mouthWidth / 2 + 9,
    ),
  );
}

function spillTexture() {
  const width = 64,
    height = 64,
    pixels = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = (2 * Math.PI * x) / width,
        v = (2 * Math.PI * y) / height;
      const fold = Math.cos(3 * u + 0.65 * Math.sin(v + u));
      const strand =
        0.5 +
        0.5 *
          Math.cos(
            7 * u + 0.8 * Math.sin(v + 2 * u) + 0.4 * Math.sin(2 * v - u),
          );
      const surge = THREE.MathUtils.smoothstep(
        Math.cos(v + 2 * Math.sin(2 * u)),
        -0.55,
        0.7,
      );
      const crest = strand * strand * (0.18 + 0.82 * surge);
      pixels.set(
        [
          119 + fold * 14 + 86 * crest,
          185 + fold * 9 + 52 * crest,
          187 + fold * 5 + 44 * crest,
          255,
        ],
        4 * (x + y * width),
      );
    }
  const texture = new THREE.DataTexture(pixels, width, height);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function buildSpillGate(
  site: ReturnType<typeof courseArchitecture>,
  track: Track,
  environment: EnvironmentSurface,
) {
  const station = SPILL_GATE_STATION * track.length;
  const f = track.frame(station);
  const forward = new THREE.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
  const right = new THREE.Vector3(forward.z, 0, -forward.x);
  const center = f.p.clone().addScaledVector(right, f.width + 95);
  const out = right
    .clone()
    .multiplyScalar(-0.84)
    .addScaledVector(forward, -0.54)
    .normalize();
  const across = new THREE.Vector3(out.z, 0, -out.x);
  const yaw = Math.atan2(out.x, out.z);
  const point = (x: number, y: number, z: number) =>
    center.clone().addScaledVector(out, z).addScaledVector(across, x).setY(y);
  const box = (
    kind: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) => site.box(kind, point(x, y, z), [w, h, d], yaw);
  const pool = f.p.y - 7;
  const deck = 42;
  for (const x of [-30, 30]) {
    const bed = point(x, 0, -10);
    const foot = environment.heightAt(bed.x, bed.z) - 2;
    box("wet", x, (deck + foot) / 2, -12, 9, deck - foot, 63);
    box("concrete", x, 52, -5, 8, 31, 22);
    box("cap", x, 67.5, -5, 10, 2.5, 24);
    box("machinery", x, 64.5, 5.8, 5, 6.5, 4);
  }
  box("machinery", 0, 63, -4, 61, 6, 15);
  box("cap", 0, 66.2, -4, 64, 1.4, 16);
  box("gate", 0, 54, 1.5, 52, 17, 4.8);
  box("machinery", 0, 47.6, 4.1, 51, 3.4, 1.5);
  for (const x of [-21, 0, 21]) box("gate", x, 55, 4.7, 2.6, 12, 3.8);
  const sill = deck - 1;
  box("wet", 0, (pool + sill) / 2, -22, 52, sill - pool, 40);

  const profile = [
    [-28, deck, 0.7],
    [-3, deck, 0.8],
    [3, deck - 0.9, 0.98],
    [8, deck - 5, 1],
    [12, deck - 14, 0.93],
    [15, pool + 10, 0.96],
    [17, pool + 2.2, 1.1],
    [21, pool + 1.5, 1.22],
    [29, pool + 1, 1.08],
    [34, pool - 0.18, 0.85],
  ];
  const position: number[] = [],
    uv: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const columns = 12;
  let length = 0;
  for (const [i, [z, y, brightness]] of profile.entries()) {
    if (i) length += Math.hypot(z - profile[i - 1][0], y - profile[i - 1][1]);
    for (let j = 0; j <= columns; j++) {
      const u = j / columns;
      const curl = Math.sin(u * 17) + 0.48 * Math.sin(u * 29 + 1);
      const spread = i > 5 ? (i - 5) * 0.85 : 0;
      const ripple = i > 1 && i < 7 ? Math.sin(((i - 1) * Math.PI) / 6) : 0;
      const serration = i === profile.length - 1 ? 3.1 * curl : 0;
      let vertex = point(
        (u - 0.5) * (52 + spread),
        y,
        z + curl * ripple + serration,
      );
      if (i === 0) {
        const inlet = track.frame(station + (u - 0.5) * mouthWidth);
        const bank = new THREE.Vector3(
          inlet.tangent.z,
          0,
          -inlet.tangent.x,
        ).normalize();
        vertex = inlet.p
          .clone()
          .addScaledVector(bank, inlet.width + 121)
          .setY(deck + 0.07);
      }
      position.push(...vertex.toArray());
      uv.push(u * 1.4, -length / 37);
      colors.push(brightness * 0.93, brightness, brightness);
      if (i && j) {
        const d = i * (columns + 1) + j,
          a = d - columns - 2;
        indices.push(a, d - 1, d, a, d, a + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(position, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const map = spillTexture();
  const sheet = new THREE.Mesh(
    geometry,
    new THREE.MeshLambertMaterial({ map, vertexColors: true }),
  );
  sheet.name = "sluice-discharge";
  site.root.add(sheet);
  environment.animateLandmark = (time) => {
    map.offset.y = (time * 0.57) % 1;
  };
}
