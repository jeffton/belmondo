import type { Track, TrackFrame } from "./track.ts";
import type { EnvironmentSurface } from "./environment.ts";
import type { circuitTextures } from "./materials.ts";
import * as THREE from "three";
import { lightStrip } from "./light-sources.ts";
import { createAdvertising } from "./advertising.ts";
import { getWaterfrontDistricts } from "./course-geography.ts";
import { retainsCoastGallery } from "./coast-solar-landform.ts";
import { vegetationGeometry } from "./vegetation.ts";
import { buildCoastSkywayQuay } from "./coast-skyway-quay.ts";
import { frontageAnchor } from "./waterfront-frontage.ts";
import { buildPalmLandscape } from "./palm-landscape.ts";

const UP = new THREE.Vector3(0, 1, 0);

export function loadFlagshipAssets(): {
  frontage: THREE.Texture;
  mark: THREE.Texture;
  marinaSign: THREE.Texture;
} {
  const loader = new THREE.TextureLoader();
  const frontage = loader.load(
    "/art/openai-image-2026-11-11T17-36-07-009Z-ig_04f2669c5602f968016af4a757ff0487d2acc6752b83e2b65f.png",
  );
  const mark = loader.load("/art/belmondo-mark.png");
  const marinaSign = loader.load("/art/palm-marina.png");
  for (const map of [frontage, mark, marinaSign]) {
    map.colorSpace = THREE.SRGBColorSpace;
    map.magFilter = THREE.NearestFilter;
  }
  return { frontage, mark, marinaSign };
}

// Architectural modernist coastal bays: deep glazing, brise-soleil louvers,
// crisp colour blocks and illuminated graphic signage readable at 500+ km/h.
function createCoastalFrontageTexture(): THREE.Texture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const bays = [
    { bg: "#14303d", accent: "#ff654d", trim: "#53eee5", pattern: 0 },
    { bg: "#112838", accent: "#53eee5", trim: "#fff0d1", pattern: 1 },
    { bg: "#1b2e3a", accent: "#ffbe5c", trim: "#ff654d", pattern: 2 },
    { bg: "#102736", accent: "#ff654d", trim: "#fff0d1", pattern: 3 },
    { bg: "#17313d", accent: "#7ef0c8", trim: "#ffbe5c", pattern: 0 },
    { bg: "#142738", accent: "#ff7e57", trim: "#53eee5", pattern: 1 },
    { bg: "#1a2f3b", accent: "#53eee5", trim: "#ff654d", pattern: 2 },
    { bg: "#122938", accent: "#ffd07a", trim: "#7ef0c8", pattern: 3 },
  ];

  for (let idx = 0; idx < 8; idx++) {
    const col = idx % 4;
    const row = Math.floor(idx / 4);
    const x0 = col * 128;
    const y0 = row * 128;
    const bay = bays[idx];

    // Deep recessed architectural glazing base.
    ctx.fillStyle = bay.bg;
    ctx.fillRect(x0, y0, 128, 128);

    // Subtle sunlit sky reflection diagonal across the curtain glass.
    ctx.fillStyle = "rgba(130, 224, 240, 0.18)";
    ctx.beginPath();
    ctx.moveTo(x0 + 8, y0 + 118);
    ctx.lineTo(x0 + 54, y0 + 10);
    ctx.lineTo(x0 + 86, y0 + 10);
    ctx.lineTo(x0 + 40, y0 + 118);
    ctx.closePath();
    ctx.fill();

    // Brise-soleil horizontal sun louvers in upper half.
    ctx.fillStyle = "#efe6d2";
    for (let y = 14; y <= 46; y += 8) {
      ctx.fillRect(x0 + 8, y0 + y, 112, 3);
    }

    // Crisp structural mullions & deep sill.
    ctx.fillStyle = "#0b1a24";
    ctx.fillRect(x0, y0, 128, 6);
    ctx.fillRect(x0, y0 + 120, 128, 8);
    ctx.fillRect(x0, y0, 6, 128);
    ctx.fillRect(x0 + 122, y0, 6, 128);
    ctx.fillRect(x0 + 42, y0 + 54, 4, 66);
    ctx.fillRect(x0 + 82, y0 + 54, 4, 66);

    // Symmetrical modernist graphic fascia band (reads cleanly on either side).
    ctx.fillStyle = "#0e1d28";
    ctx.fillRect(x0 + 6, y0 + 54, 116, 26);
    ctx.fillStyle = bay.accent;
    ctx.fillRect(x0 + 6, y0 + 54, 116, 4);

    // Geometric architectural motif (mirror-safe on both sides of the circuit).
    ctx.fillStyle = bay.trim;
    if (bay.pattern === 0) {
      ctx.fillRect(x0 + 22, y0 + 64, 84, 6);
      ctx.fillStyle = bay.accent;
      ctx.fillRect(x0 + 52, y0 + 62, 24, 10);
    } else if (bay.pattern === 1) {
      for (const dx of [24, 48, 72, 96]) {
        ctx.fillRect(x0 + dx, y0 + 62, 10, 10);
      }
    } else if (bay.pattern === 2) {
      ctx.fillRect(x0 + 18, y0 + 62, 34, 9);
      ctx.fillStyle = bay.accent;
      ctx.fillRect(x0 + 76, y0 + 62, 34, 9);
    } else {
      ctx.beginPath();
      ctx.arc(x0 + 64, y0 + 67, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x0 + 20, y0 + 65, 28, 4);
      ctx.fillRect(x0 + 80, y0 + 65, 28, 4);
    }

    // Illuminated lower architectural colour blocks & recessed light bars.
    ctx.fillStyle = bay.trim;
    ctx.fillRect(x0 + 12, y0 + 92, 24, 20);
    ctx.fillStyle = bay.accent;
    ctx.fillRect(x0 + 92, y0 + 92, 24, 20);
    ctx.fillStyle = "rgba(255, 240, 209, 0.28)";
    ctx.fillRect(x0 + 50, y0 + 90, 28, 22);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  return texture;
}

// An occupied waterfront in six acts. Architecture is authored in road frames;
// its geometry is collected into material/spatial batches, never per-shop meshes.
export function buildFlagship(
  scene: THREE.Object3D,
  track: Track,
  textures: ReturnType<typeof circuitTextures>,
  environment: EnvironmentSurface,
  assets: ReturnType<typeof loadFlagshipAssets>,
): { group: THREE.Group } {
  const group = new THREE.Group();
  group.name = "kaiseki-waterfront";
  scene.add(group);
  const advertising = createAdvertising(group);
  let tenant = 0;
  const surface = (
    color: THREE.ColorRepresentation,
    map?: THREE.Texture,
    specular = 0x26343c,
    shininess = 14,
  ) =>
    new THREE.MeshPhongMaterial({
      color,
      ...(map ? { map } : {}),
      specular,
      shininess,
      flatShading: true,
      side: THREE.DoubleSide,
    });
  const ceramic = surface(0xfce3c0, textures.concrete, 0x3b352c, 12);
  const dark = surface(0x31454a, textures.paint, 0x385058, 18);
  const metal = surface(0x3a9694, undefined, 0x7fd8d6, 36);
  const glass = surface(0x1f5564, undefined, 0x9ce8f5, 58);
  const vermilion = surface(0xe2624c, textures.paint, 0x52342e, 20);
  const light = (color: THREE.ColorRepresentation) =>
    new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const cyan = light(0x5ef5ec);
  const warm = light(0xffcf82);
  const foliage = surface(0x4b6a44, undefined, 0x182418, 6);
  const graphicFrontage = createCoastalFrontageTexture() ?? assets.frontage;
  const frontage = new THREE.MeshBasicMaterial({
    map: graphicFrontage,
    side: THREE.DoubleSide,
  });
  const mark = new THREE.MeshBasicMaterial({
    map: assets.mark,
    side: THREE.DoubleSide,
  });
  type SheetFace = { points: THREE.Vector3[]; uv: [number, number][] };
  type ChunkKey = string;
  const sheets = new Map<THREE.Material, Map<ChunkKey, SheetFace[]>>();
  const beams = new Map<THREE.Material, Map<ChunkKey, THREE.Matrix4[]>>();
  const transform = new THREE.Object3D();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const quadUV: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];

  function roomUV(index: number, upper = false): [number, number][] {
    const u = (index % 4) / 4;
    const v = index < 4 ? 0.5 : 0;
    return [
      [u + 0.002, v + (upper ? 0.12 : 0.002)],
      [u + 0.248, v + (upper ? 0.12 : 0.002)],
      [u + 0.248, v + (upper ? 0.38 : 0.498)],
      [u + 0.002, v + (upper ? 0.38 : 0.498)],
    ];
  }
  function frame(u: number, branch = 0): TrackFrame {
    return track.frame(u * track.length, branch);
  }
  function point(f: TrackFrame, x: number, y: number, z = 0): THREE.Vector3 {
    // Architecture stays vertical even where the race deck climbs.
    const forward = new THREE.Vector3(f.tangent.x, 0, f.tangent.z).normalize();
    return f.p
      .clone()
      .addScaledVector(f.right, x)
      .addScaledVector(UP, y)
      .addScaledVector(forward, z);
  }
  function bucket<T>(
    collection: Map<THREE.Material, Map<ChunkKey, T[]>>,
    material: THREE.Material,
    p: THREE.Vector3,
  ): T[] {
    if (!collection.has(material)) collection.set(material, new Map());
    const chunks = collection.get(material)!;
    const key = `${Math.floor(p.x / 256)}:${Math.floor(p.z / 256)}`;
    if (!chunks.has(key)) chunks.set(key, []);
    return chunks.get(key)!;
  }
  function beam(
    material: THREE.Material,
    a: THREE.Vector3,
    b: THREE.Vector3,
    width: number,
    depth = width,
  ): void {
    if (material === cyan || material === warm)
      lightStrip(
        group,
        a,
        b,
        material === cyan ? cyan.color : warm.color,
        23,
        0.55,
      );
    const delta = b.clone().sub(a);
    transform.position.copy(a).lerp(b, 0.5);
    transform.quaternion.setFromUnitVectors(UP, delta.clone().normalize());
    transform.scale.set(width, delta.length(), depth);
    transform.updateMatrix();
    bucket(beams, material, transform.position).push(transform.matrix.clone());
  }
  function sheet(
    points: THREE.Vector3[],
    material: THREE.Material,
    uv: [number, number][] = quadUV,
  ): void {
    const center = points
      .reduce((p, v) => p.add(v), new THREE.Vector3())
      .multiplyScalar(0.25);
    bucket(sheets, material, center).push({ points, uv });
  }
  function panel(
    f: TrackFrame,
    x: number,
    bottom: number,
    top: number,
    a: number,
    b: number,
    material: THREE.Material,
    uv: [number, number][] = quadUV,
  ): void {
    sheet(
      [
        point(f, x, bottom, a),
        point(f, x, bottom, b),
        point(f, x, top, b),
        point(f, x, top, a),
      ],
      material,
      uv,
    );
  }
  function slab(
    f: TrackFrame,
    near: number,
    far: number,
    y: number,
    a: number,
    b: number,
    material: THREE.Material,
  ): void {
    sheet(
      [
        point(f, near, y, a),
        point(f, far, y, a),
        point(f, far, y, b),
        point(f, near, y, b),
      ],
      material,
    );
  }
  function sign(
    f: TrackFrame,
    side: number,
    x: number,
    y: number,
    z: number,
    size: number,
  ): void {
    advertising.facade(
      point(f, side * (x - 0.2), y + size / 2, z),
      Math.atan2(-side * f.right.x, -side * f.right.z),
      size,
      tenant++,
    );
    beam(
      cyan,
      point(f, side * (x - 0.12), y - 0.25, z - size * 0.5),
      point(f, side * (x - 0.12), y + size + 0.25, z - size * 0.5),
      0.18,
      0.24,
    );
  }

  // Continuous folded podiums follow both real edges of a bay, including branch
  // narrowing. The facade has deep shop recesses and occupied upper terraces.
  function district(
    start: number,
    end: number,
    branch: number,
    side: number,
    variant = 0,
  ): void {
    const bays = Math.ceil(((end - start) * track.length) / 25);
    const workshop = variant === 2;
    const roofHeight = (i: number) => {
      const court = Math.cos(((i / bays) * 3 + side * 0.28) * Math.PI);
      return workshop ? 15 + (i % 2) * 3 : 27 + Math.round(court * 3) * 3;
    };
    for (let i = 0; i < bays; i++) {
      const a = frame(start + ((end - start) * i) / bays, branch);
      const b = frame(start + ((end - start) * (i + 1)) / bays, branch);
      const u = start + ((end - start) * (i + 0.5)) / bays;
      const f = frame(u, branch);
      const w = f.width;
      const half = a.p.distanceTo(b.p) * 0.45;
      for (const section of [a, f, b])
        section.p = frontageAnchor(
          track,
          section.u * track.length,
          branch,
          side,
        );
      const tall = roofHeight(i);
      const profile = [
        [5, -5],
        [5, 9],
        [3.5, 10],
        [3.5, 11],
        [13, 11],
        [13, tall - 5],
        [18, tall],
        [34, tall],
        [34, -5],
      ];
      for (let j = 0; j < profile.length - 1; j++) {
        // These two elevations are genuinely open shop/balcony bays. An
        // opaque skin here would bury the recessed facade and glazing.
        if (j === 0 || j === 4) continue;
        const [x1, y1] = profile[j];
        const [x2, y2] = profile[j + 1];
        sheet(
          [
            point(a, side * (a.width + x1), y1),
            point(b, side * (b.width + x1), y1),
            point(b, side * (b.width + x2), y2),
            point(a, side * (a.width + x2), y2),
          ],
          j === 2 || j === 3 ? vermilion : ceramic,
        );
      }
      const back = (section: TrackFrame, y: number) =>
        point(section, side * (section.width + 16.5), y);
      sheet(
        [back(a, 10), back(b, 10), back(b, tall - 1.5), back(a, tall - 1.5)],
        glass,
      );
      for (const end of [a, b]) {
        const gable = (x: number, y: number) =>
          point(end, side * (end.width + x), y);
        const exposed = end === a ? i === 0 : i === bays - 1;
        if (exposed) {
          const left = gable(5, -5),
            right = gable(34, -5);
          const foot = (p: THREE.Vector3) =>
            p.clone().setY(environment.heightAt(p.x, p.z) - 1);
          sheet([foot(left), foot(right), right, left], dark);
          sheet([left, right, gable(34, 9), gable(5, 9)], ceramic);
          sheet(
            [gable(5, 9), gable(34, 9), gable(34, 10), gable(3.5, 10)],
            vermilion,
          );
          sheet(
            [gable(3.5, 10), gable(34, 10), gable(34, 11), gable(3.5, 11)],
            metal,
          );
        }
        if (end === a && i > 0) continue;
        const ridge = exposed ? tall : Math.max(tall, roofHeight(i + 1));
        const lintel = Math.max(11, ridge - 5);
        if (lintel > 11)
          sheet(
            [
              gable(13, 11),
              gable(34, 11),
              gable(34, lintel),
              gable(13, lintel),
            ],
            ceramic,
          );
        sheet(
          [
            gable(13, lintel),
            gable(34, lintel),
            gable(34, ridge),
            gable(18, ridge),
          ],
          ceramic,
        );
      }
      // The corner radius is actual geometry; the turquoise soffit still
      // reads on a steep angle, rather than becoming a painted strip.
      const edge = [
        [-half, 5.4],
        [-half * 0.88, 3.6],
        [-half * 0.68, 2.9],
        [half * 0.68, 2.9],
        [half * 0.88, 3.6],
        [half, 5.4],
      ];
      for (let j = 1; j < edge.length; j++) {
        const [[za, xa], [zb, xb]] = [edge[j - 1], edge[j]];
        const eyebrow = (y: number, x: number, z: number) =>
          point(f, side * (w + x), y, z);
        sheet(
          [
            eyebrow(9.2, xa, za),
            eyebrow(9.2, xb, zb),
            eyebrow(10.1, xb, zb),
            eyebrow(10.1, xa, za),
          ],
          vermilion,
        );
        sheet(
          [
            eyebrow(9.2, 6.5, za),
            eyebrow(9.2, 6.5, zb),
            eyebrow(9.2, xb, zb),
            eyebrow(9.2, xa, za),
          ],
          metal,
        );
      }
      sheet(
        [
          point(a, side * (a.width + 5), -5),
          point(b, side * (b.width + 5), -5),
          point(b, side * (b.width + 5), 0),
          point(a, side * (a.width + 5), 0),
        ],
        dark,
      );
      // Shops occupy a grounded urban terrace, not another viaduct on stilts.
      for (const offset of [5, 34]) {
        const topA = point(a, side * (a.width + offset), -5);
        const topB = point(b, side * (b.width + offset), -5);
        const footA = topA
          .clone()
          .setY(environment.heightAt(topA.x, topA.z) - 0.8);
        const footB = topB
          .clone()
          .setY(environment.heightAt(topB.x, topB.z) - 0.8);
        sheet([topA, topB, footB, footA], dark);
      }
      slab(f, side * (w + 5), side * (w + 34), -5, -half, half, dark);
      panel(f, side * (w + 6.5), 0, 8.7, -half, half, dark);
      // Only the interior glazing is sampled from the image. Physical jambs,
      // recessed rooms and folded awnings supply the facade's actual depth.
      for (let shop = 0; shop < 3; shop++) {
        const span = (half * 2) / 3;
        const z = -half + (shop + 0.5) * span;
        const left = z - span / 2 + 0.45;
        const right = z + span / 2 - 0.45;
        panel(
          f,
          side * (w + 6.15),
          0.7,
          6.15,
          left,
          right,
          frontage,
          roomUV((i * 3 + shop + variant * 5) % 8),
        );
        for (const edge of [left - 0.22, right + 0.22])
          beam(
            ceramic,
            point(f, side * (w + 5.1), 0, edge),
            point(f, side * (w + 5.1), 8.8, edge),
            0.45,
            0.7,
          );
        sheet(
          [
            point(f, side * (w + 3.8), 6.3, left - 0.2),
            point(f, side * (w + 3.8), 6.3, right + 0.2),
            point(f, side * (w + 6.4), 6.9, right + 0.2),
            point(f, side * (w + 6.4), 6.9, left - 0.2),
          ],
          (i + shop + variant) % 3 === 0 ? vermilion : metal,
        );
        beam(
          warm,
          point(f, side * (w + 4.4), 6.15, left),
          point(f, side * (w + 4.4), 6.15, right),
          0.08,
          0.12,
        );
      }
      for (const z of [-half, 0, half]) {
        beam(
          metal,
          point(f, side * (w + 4.8), -4, z),
          point(f, side * (w + 4.8), 9.6, z),
          0.45,
          0.55,
        );
      }
      // Broad asymmetrical awnings read at speed; neon is architectural trim.
      const neon = i % 3 === 0 ? warm : cyan;
      beam(
        neon,
        point(f, side * (w + 3.35), 10, -half * 0.62),
        point(f, side * (w + 3.35), 10, half * 0.62),
        0.18,
        0.3,
      );
      // Upper galleries are occasional inhabited details, not a continuous
      // identical balcony belt around the lap. Workshops have low sawtooth roofs.
      for (let y = 14; !workshop && i % 3 !== 1 && y < tall - 5; y += 5) {
        slab(
          f,
          side * (w + 10),
          side * (w + 17),
          y - 1.5,
          -half,
          half,
          ceramic,
        );
        panel(
          f,
          side * (w + 13.15),
          y - 1.1,
          y + 1.7,
          -half + 1,
          half - 1,
          glass,
        );
        beam(
          metal,
          point(f, side * (w + 10), y, -half),
          point(f, side * (w + 10), y, half),
          0.18,
          0.2,
        );
        for (const z of [-half, 0, half]) {
          beam(
            metal,
            point(f, side * (w + 10), y - 1.4, z),
            point(f, side * (w + 10), y, z),
            0.15,
          );
        }
        // Warm window recesses, projecting planters and service pipes make the
        // gallery inhabited in silhouette as well as in the interior atlas.
        if ((i + Math.floor(y)) % 2 === 0) {
          panel(
            f,
            side * (w + 13.05),
            y - 0.8,
            y + 1.4,
            -half + 1.2,
            -half * 0.4,
            frontage,
            roomUV((i + Math.floor(y) + variant) % 8, true),
          );
          beam(
            ceramic,
            point(f, side * (w + 10.5), y - 1.2, half * 0.3),
            point(f, side * (w + 10.5), y - 1.2, half * 0.8),
            0.7,
            1.2,
          );
          for (const z of [half * 0.35, half * 0.6, half * 0.8]) {
            sheet(
              [
                point(f, side * (w + 9.8), y - 0.9, z - 0.7),
                point(f, side * (w + 9.5), y + 0.4, z),
                point(f, side * (w + 9.8), y - 0.9, z + 0.8),
                point(f, side * (w + 10.2), y - 2.4, z),
              ],
              foliage,
            );
          }
        }
        if ((i + Math.floor(y)) % 3 === 0)
          beam(
            warm,
            point(f, side * (w + 12.9), y + 1.6, -half + 1),
            point(f, side * (w + 12.9), y + 1.6, 0),
            0.13,
            0.2,
          );
      }
      beam(
        metal,
        point(f, side * (w + 4.5), -3, half - 1.6),
        point(f, side * (w + 4.5), 8.5, half - 1.6),
        0.3,
        0.4,
      );
      beam(
        metal,
        point(f, side * (w + 4.5), 8.5, half - 1.6),
        point(f, side * (w + 7), 9.2, half - 1.6),
        0.3,
        0.4,
      );
      if (variant === 1 && i === Math.floor(bays / 2))
        sign(f, side, w + 4.65, 10.5, 0, 7.2);
      if (workshop) {
        for (const z of [-half * 0.65, 0, half * 0.65]) {
          sheet(
            [
              point(f, side * (w + 18), tall, z - 3),
              point(f, side * (w + 29), tall + 5, z - 3),
              point(f, side * (w + 29), tall + 5, z + 3),
              point(f, side * (w + 18), tall, z + 3),
            ],
            metal,
          );
          panel(f, side * (w + 29), tall, tall + 5, z - 3, z + 3, glass);
        }
      }
      // Roof services and sloping vent fins break the parapet silhouette.
      for (let j = 0; !workshop && tall >= 30 && j < 3; j++) {
        const z = -half * 0.65 + j * half * 0.65;
        beam(
          metal,
          point(f, side * (w + 23), tall + 0.5, z),
          point(f, side * (w + 29), tall + 3.2, z),
          1.5,
          2.4,
        );
      }
      if (i % 4 === 2) {
        beam(
          vermilion,
          point(f, side * (w + 29), tall, 0),
          point(f, side * (w + 29), tall + 12, 0),
          1.3,
          2,
        );
        beam(
          cyan,
          point(f, side * (w + 28), tall + 4, 0),
          point(f, side * (w + 28), tall + 10, 0),
          0.22,
          0.3,
        );
      }
    }
  }

  // 01: opposed shopping galleries, then open sail gardens.
  for (const spec of getWaterfrontDistricts(track)) {
    // The headland town and shipyard own this shoreline, including its recesses.
    if (!retainsCoastGallery(spec[0])) continue;
    district(...(spec as [number, number, number, number, number]));
  }
  const quayMaterials = {
    concrete: ceramic,
    deck: glass,
    lining: dark,
    steel: metal,
    signal: vermilion,
  };
  const skyway = buildCoastSkywayQuay(
    track,
    environment.heightAt,
    (points, kind, uv) => sheet(points, quayMaterials[kind], uv),
  );
  group.add(skyway.hoist);
  environment.animateLandmark = skyway.update;
  buildPalmLandscape(group, track, environment);

  // 02: a scalloped ferry hall, gangways and mooring structures share one quay.
  const terminal = frame(0.232);
  const baseY = terminal.p.y - 7;
  const terminalPoint = (x: number, y: number, z: number) => {
    const p = point(terminal, terminal.width + 57 + x, 0, z);
    p.y = baseY + y;
    return p;
  };
  const roofY = (z: number) => 15 + 18 * (1 - Math.abs(z) / 72);
  for (let z = -72; z < 72; z += 8) {
    const y = roofY(z),
      next = roofY(z + 8);
    sheet(
      [
        terminalPoint(-27, y, z),
        terminalPoint(0, y + 5, z),
        terminalPoint(0, next + 5, z + 8),
        terminalPoint(-27, next, z + 8),
      ],
      ceramic,
    );
    sheet(
      [
        terminalPoint(0, y + 5, z),
        terminalPoint(29, y - 6, z),
        terminalPoint(29, next - 6, z + 8),
        terminalPoint(0, next + 5, z + 8),
      ],
      ceramic,
    );
    beam(
      vermilion,
      terminalPoint(-27, y - 1, z),
      terminalPoint(0, y + 4, z),
      0.5,
      0.7,
    );
    sheet(
      [
        terminalPoint(-27, 1, z),
        terminalPoint(-27, 1, z + 8),
        terminalPoint(-27, next, z + 8),
        terminalPoint(-27, y, z),
      ],
      glass,
    );
    beam(
      vermilion,
      terminalPoint(-27.5, y, z),
      terminalPoint(-27.5, next, z + 8),
      0.5,
      0.7,
    );
    beam(
      metal,
      terminalPoint(-27.3, 0, z),
      terminalPoint(-27.3, y, z),
      0.4,
      0.5,
    );
    if (z % 16 === 0)
      beam(
        warm,
        terminalPoint(-27.7, 4, z),
        terminalPoint(-27.7, y - 2, z),
        0.18,
        0.25,
      );
  }
  sheet(
    [
      terminalPoint(-33, 0, -78),
      terminalPoint(37, 0, -78),
      terminalPoint(37, 0, 78),
      terminalPoint(-33, 0, 78),
    ],
    dark,
  );
  // The ferry hall sits on a filled terminal quay; only gangways retain piles.
  const quay = [
    terminalPoint(-33, 0, -78),
    terminalPoint(37, 0, -78),
    terminalPoint(37, 0, 78),
    terminalPoint(-33, 0, 78),
  ];
  for (let i = 0; i < quay.length; i++) {
    const a = quay[i],
      b = quay[(i + 1) % quay.length];
    const segments = Math.ceil(a.distanceTo(b) / 12);
    for (let j = 0; j < segments; j++) {
      const pa = a.clone().lerp(b, j / segments),
        pb = a.clone().lerp(b, (j + 1) / segments);
      sheet(
        [
          pa,
          pb,
          pb.clone().setY(environment.heightAt(pb.x, pb.z) - 1),
          pa.clone().setY(environment.heightAt(pa.x, pa.z) - 1),
        ],
        ceramic,
      );
    }
  }
  for (const z of [-70, -35, 0, 35, 70]) {
    for (const x of [-31, 34, 66]) {
      const p = terminalPoint(x, -1, z);
      beam(
        ceramic,
        new THREE.Vector3(p.x, environment.heightAt(p.x, p.z) - 3, p.z),
        p,
        2.8,
        3.5,
      );
    }
    if (z !== 0) {
      sheet(
        [
          terminalPoint(29, 0, z - 3),
          terminalPoint(74, -1.5, z - 3),
          terminalPoint(74, -1.5, z + 3),
          terminalPoint(29, 0, z + 3),
        ],
        ceramic,
      );
      beam(metal, terminalPoint(71, -12, z), terminalPoint(71, 8, z), 1.4, 1.8);
      beam(warm, terminalPoint(71, 7, z), terminalPoint(71, 9, z), 1.5, 2);
    }
  }
  sheet(
    [
      terminalPoint(-27.8, 8, -44),
      terminalPoint(-27.8, 8, -18),
      terminalPoint(-27.8, 16, -18),
      terminalPoint(-27.8, 16, -44),
    ],
    mark,
  );

  // The existing promenade quay gets planted islands and a wide enamel sign.
  // Keep the landing corridor open; the airport is a separate structure.
  const palmGeometry = vegetationGeometry("palm");
  const promenadePalms = new THREE.InstancedMesh(
    palmGeometry,
    new THREE.MeshLambertMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
    5,
  );
  for (const [i, z] of [-66, -48, 30, 51, 70].entries()) {
    const planter = terminalPoint(-30.6, 0, z);
    beam(vermilion, planter, planter.clone().addScaledVector(UP, 1.5), 4, 5.1);
    beam(
      foliage,
      planter.clone().addScaledVector(UP, 1.5),
      planter.clone().addScaledVector(UP, 1.7),
      3.5,
      4.6,
    );
    transform.position.copy(planter).addScaledVector(UP, 1.65);
    transform.scale.setScalar(1.3 + (i % 3) * 0.14);
    transform.rotation.set(0, i * 1.33, 0);
    transform.updateMatrix();
    promenadePalms.setMatrixAt(i, transform.matrix);
  }
  promenadePalms.computeBoundingSphere();
  group.add(promenadePalms);
  sheet(
    [
      terminalPoint(-28.25, 10, -13),
      terminalPoint(-28.25, 10, 26),
      terminalPoint(-28.25, 19, 26),
      terminalPoint(-28.25, 19, -13),
    ],
    new THREE.MeshBasicMaterial({
      map: assets.marinaSign,
      side: THREE.DoubleSide,
    }),
  );

  for (const [material, chunks] of sheets) {
    for (const faces of chunks.values()) {
      const positions = [],
        uv = [];
      for (const face of faces) {
        for (const i of [0, 2, 1, 0, 3, 2]) {
          positions.push(...face.points[i].toArray());
          uv.push(...face.uv[i]);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3),
      );
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geometry.computeVertexNormals();
      geometry.computeBoundingSphere();
      group.add(new THREE.Mesh(geometry, material));
    }
  }
  for (const [material, chunks] of beams) {
    for (const matrices of chunks.values()) {
      const mesh = new THREE.InstancedMesh(cube, material, matrices.length);
      matrices.forEach((matrix, i: number) => mesh.setMatrixAt(i, matrix));
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  }
  advertising.finish();
  return { group };
}
