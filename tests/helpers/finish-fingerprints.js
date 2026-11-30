import { createHash } from "node:crypto";

export const digest = (value) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");

export function touchesHome(track, [approach, departure], ...stations) {
  const step = track.length / Math.ceil(track.length / 3);
  const reach = (Math.ceil(45 / step) + 6 + 1) * step;
  return (
    Math.min(...stations) <= departure * track.length + reach ||
    Math.max(...stations) >= approach * track.length - reach
  );
}

export function isHomeRoadFace(track, window, { sa, sb, sc }) {
  const [splitStart, splitEnd] = track.config.split.map(
    (u) => u * track.length,
  );
  return (
    (Math.max(sa, sb, sc) < splitStart || Math.min(sa, sb, sc) > splitEnd) &&
    touchesHome(track, window, sa, sb, sc)
  );
}

export function triangles(surface) {
  const result = [];
  const visit = (node) => {
    if (node.triangle) result.push(node.triangle);
    else {
      visit(node.left);
      visit(node.right);
    }
  };
  visit(surface.root);
  return result;
}

export function roadFingerprint(faces) {
  return [
    faces.length,
    digest(
      faces
        .map((t) =>
          [...t.a.toArray(), ...t.b.toArray(), ...t.c.toArray()].join(","),
        )
        .sort(),
    ),
  ];
}

export function intersectsWork(from, to, limits) {
  const left = Math.min(from.x, to.x),
    right = Math.max(from.x, to.x);
  const near = Math.min(from.z, to.z),
    far = Math.max(from.z, to.z);
  return limits.some(
    ([x0, z0, x1, z1]) => left <= x1 && right >= x0 && near <= z1 && far >= z0,
  );
}

export function podiumFingerprint(geometries, limits) {
  const outside = [],
    home = [];
  for (const geometry of geometries) {
    const attributes = ["position", "color", "uv"].map((name) =>
      geometry.getAttribute(name),
    );
    const [positions] = attributes;
    for (let i = 0; i < geometry.index.count; i += 3) {
      const vertices = [0, 1, 2].map((offset) =>
        geometry.index.getX(i + offset),
      );
      const x =
        vertices.reduce((sum, vertex) => sum + positions.getX(vertex), 0) / 3;
      const z =
        vertices.reduce((sum, vertex) => sum + positions.getZ(vertex), 0) / 3;
      const values = vertices.flatMap((vertex) =>
        attributes.flatMap((a) =>
          a.array
            .slice(vertex * a.itemSize, (vertex + 1) * a.itemSize)
            .join(","),
        ),
      );
      const p = { x, z };
      const partition = intersectsWork(p, p, limits) ? home : outside;
      partition.push(values.join(","));
    }
  }
  return {
    outside: [outside.length, digest(outside.sort())],
    home: [home.length, digest(home.sort())],
  };
}

export function gridFingerprint(heights, extent, step, limits) {
  const local = Buffer.allocUnsafe(heights.byteLength);
  const outside = Buffer.allocUnsafe(heights.byteLength);
  const bytes = Buffer.from(
    heights.buffer,
    heights.byteOffset,
    heights.byteLength,
  );
  let localCount = 0,
    outsideCount = 0;
  const stride = (2 * extent) / step + 1;
  for (let i = 0; i < heights.length; i++) {
    const p = {
      x: (i % stride) * step - extent,
      z: Math.floor(i / stride) * step - extent,
    };
    if (intersectsWork(p, p, limits))
      bytes.copy(local, localCount++ * 4, i * 4, (i + 1) * 4);
    else bytes.copy(outside, outsideCount++ * 4, i * 4, (i + 1) * 4);
  }
  const hash = (bytes, count) =>
    createHash("sha256")
      .update(bytes.subarray(0, count * 4))
      .digest("hex");
  return {
    local: [localCount, hash(local, localCount)],
    outside: [outsideCount, hash(outside, outsideCount)],
  };
}
