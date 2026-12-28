import * as THREE from "three";
import { lightStrip } from "./light-sources.ts";
import type { Track } from "./track.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { terrainFooting } from "./terrain-footprint.ts";

export type SitePoint = [number, number, number];
type Finish = number | { lit: number };

export interface LampSurface {
  map: THREE.Texture;
  uv: (vertices: THREE.Vector3[], uv: number[]) => void;
}

function faceBatch(surface?: LampSurface) {
  const positions: number[] = [];
  const colors: number[] = [];
  const uv: number[] = [];
  const indices: number[] = [];
  const tint = new THREE.Color();
  const normal = new THREE.Vector3();
  const edge = new THREE.Vector3();
  function emit(color: number, vertices: THREE.Vector3[]) {
    const first = positions.length / 3;
    tint.setHex(color);
    normal
      .subVectors(vertices[1], vertices[0])
      .cross(edge.subVectors(vertices[2], vertices[0]));
    const x = Math.abs(normal.x),
      y = Math.abs(normal.y),
      z = Math.abs(normal.z);
    for (const p of vertices) {
      positions.push(p.x, p.y, p.z);
      colors.push(tint.r, tint.g, tint.b);
      if (surface) continue;
      if (y > x && y > z) uv.push(p.x / 24, p.z / 24);
      else uv.push((x > z ? p.z : p.x) / 24, p.y / 24);
    }
    surface?.uv(vertices, uv);
    indices.push(first, first + 1, first + 2);
    if (vertices.length === 4) indices.push(first, first + 2, first + 3);
  }
  function mount(root: THREE.Group, name: string, material: THREE.Material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    root.add(mesh);
  }
  return { emit, mount, indices };
}

export type SiteLighting = "spill" | "self-lit";

export function scenicBatch(
  lighting: SiteLighting = "spill",
  surface?: LampSurface,
) {
  const solid = faceBatch(),
    lamps = faceBatch(surface);
  const lights: { start: THREE.Vector3; end: THREE.Vector3; color: number }[] =
    [];
  let parts = 0;
  function polygon(color: Finish, vertices: THREE.Vector3[]) {
    if (typeof color === "number") solid.emit(color, vertices);
    else lamps.emit(color.lit, vertices);
    parts++;
  }
  function mount(
    root: THREE.Group,
    name: string,
    textures: { concrete: THREE.Texture | null },
  ) {
    for (const { start, end, color } of lights)
      lightStrip(root, start, end, color, 25, 0.84);
    const options = { vertexColors: true, side: THREE.DoubleSide };
    if (solid.indices.length)
      solid.mount(
        root,
        name + "-fabric",
        new THREE.MeshLambertMaterial({
          ...options,
          map: textures.concrete,
          flatShading: true,
        }),
      );
    if (lamps.indices.length)
      lamps.mount(
        root,
        name + "-lamps",
        new THREE.MeshBasicMaterial({ ...options, map: surface?.map ?? null }),
      );
    return parts;
  }
  return { polygon, mount, lights: lighting === "spill" ? lights : null };
}

/** An upright survey frame: ground at site centre is zero even on a banked turn. */
export function scenicSite(
  scene: THREE.Object3D,
  name: string,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
  u: number,
  offset: number,
  branch = 0,
  angle = 0,
  surface?: LampSurface,
) {
  const f = track.frame(u * track.length, branch);
  const heading = Math.atan2(f.tangent.x, f.tangent.z);
  const origin = f.p
    .clone()
    .addScaledVector(
      new THREE.Vector3(Math.cos(heading), 0, -Math.sin(heading)),
      offset,
    );
  origin.y = environment.heightAt(origin.x, origin.z);
  const batch = scenicBatch("spill", surface);
  function finish() {
    const root = new THREE.Group();
    root.name = name;
    batch.mount(root, name, textures);
    scene.add(root);
    return root;
  }
  return {
    ...siteFrame(batch, origin, heading + angle, environment),
    deckY: f.p.y - origin.y,
    finish,
  };
}

export function siteFrame(
  { polygon, lights }: ReturnType<typeof scenicBatch>,
  origin: THREE.Vector3,
  yaw: number,
  environment: EnvironmentSurface,
) {
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const point = ([x, y, z]: SitePoint) =>
    origin
      .clone()
      .addScaledVector(right, x)
      .addScaledVector(forward, z)
      .setY(origin.y + y);
  function ground(x: number, z: number) {
    const p = point([x, 0, z]);
    return environment.heightAt(p.x, p.z) - origin.y;
  }
  function face(
    color: Finish,
    a: SitePoint,
    b: SitePoint,
    c: SitePoint,
    d?: SitePoint,
  ) {
    const vertices = (d ? [a, b, c, d] : [a, b, c]).map(point);
    polygon(color, vertices);
    if (lights && typeof color !== "number") {
      const [a, b, c, d] = vertices;
      lights.push({
        start: a.clone().lerp(d ?? c, 0.5),
        end: b.clone().lerp(c, 0.5),
        color: color.lit,
      });
    }
  }
  function prism(
    color: Finish,
    a: THREE.Vector3,
    b: THREE.Vector3,
    across: THREE.Vector3,
    along: THREE.Vector3,
  ) {
    const corners = (p: THREE.Vector3) => [
      p.clone().sub(across).sub(along),
      p.clone().add(across).sub(along),
      p.clone().add(across).add(along),
      p.clone().sub(across).add(along),
    ];
    if (lights && typeof color !== "number") {
      const mid = a.clone().lerp(b, 0.5);
      const axis = [across, along, b.clone().sub(mid)].reduce((p, q) =>
        p.lengthSq() > q.lengthSq() ? p : q,
      );
      lights.push({
        start: mid.clone().sub(axis),
        end: mid.add(axis),
        color: color.lit,
      });
    }
    const bottom = corners(a),
      top = corners(b);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      polygon(color, [bottom[i], top[i], top[j], bottom[j]]);
    }
    polygon(color, bottom);
    polygon(color, top.reverse());
  }
  function box(
    color: Finish,
    [x, y, z]: SitePoint,
    [width, height, depth]: SitePoint,
    rotation = 0,
  ) {
    const theta = yaw + rotation;
    prism(
      color,
      point([x, y - height / 2, z]),
      point([x, y + height / 2, z]),
      new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta)).multiplyScalar(
        width / 2,
      ),
      new THREE.Vector3(Math.sin(theta), 0, Math.cos(theta)).multiplyScalar(
        depth / 2,
      ),
    );
  }
  function beam(
    color: Finish,
    from: SitePoint,
    to: SitePoint,
    width: number,
    depth = width,
  ) {
    const a = point(from),
      b = point(to);
    const axis = b.clone().sub(a).normalize();
    const across =
      axis.x === 0 && axis.z === 0
        ? right.clone()
        : new THREE.Vector3(axis.z, 0, -axis.x).normalize();
    const along = across.clone().cross(axis);
    prism(
      color,
      a,
      b,
      across.multiplyScalar(width / 2),
      along.multiplyScalar(depth / 2),
    );
  }
  function drum(
    color: Finish,
    [x, y, z]: SitePoint,
    base: number,
    crown: number,
    height: number,
    sides = 10,
  ) {
    const lo = point([x, y - height / 2, z]),
      hi = point([x, y + height / 2, z]);
    const ring = (center: THREE.Vector3, radius: number) =>
      Array.from({ length: sides }, (_, i) => {
        const a = (i * Math.PI * 2) / sides - yaw;
        return center
          .clone()
          .add(
            new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius),
          );
      });
    const bottom = ring(lo, base),
      top = ring(hi, crown);
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      if (base) polygon(color, [lo, bottom[i], bottom[j]]);
      if (crown) polygon(color, [hi, top[j], top[i]]);
      if (!base) polygon(color, [lo, top[i], top[j]]);
      else if (!crown) polygon(color, [bottom[i], hi, bottom[j]]);
      else polygon(color, [bottom[i], top[i], top[j], bottom[j]]);
    }
  }
  function footing(
    x: number,
    z: number,
    width: number,
    depth: number,
    color: Finish,
    minimumY = -Infinity,
  ) {
    const { substrate, surface } = terrainFooting(
      environment.terrain,
      point([x, 0, z]),
      right,
      forward,
      width,
      depth,
    );
    const top = Math.max(surface - origin.y + 0.5, minimumY);
    const bottom = substrate - origin.y - 2;
    box(color, [x, (bottom + top) / 2, z], [width, top - bottom, depth]);
    return top;
  }
  return { point, ground, footing, box, beam, drum, face };
}
