import * as THREE from "three";
import { lightStrip } from "./light-sources.ts";
import type { CircuitTextures, EnvironmentSurface } from "./environment.ts";
import { region, type Survey } from "./relief.ts";
import type { SiteLighting, SitePoint } from "./scenic-site.ts";
import type { Track } from "./track.ts";

const night = 0x242541,
  blue = 0x38647b,
  aluminium = 0x93abc3,
  brass = 0xcd8c66,
  porcelain = 0xffc48b,
  jade = 0x65efde,
  orchid = 0xfc6890;

function transmitter(s: Survey, height: number, signal: number) {
  const base = s.footing(0, 0, 125, 125, night, 62);
  const waist = height * 0.62;
  s.drum(blue, [0, (waist + base) / 2, 0], 62, 42, waist - base, 8);
  for (let i = 0; i < 8; i++) {
    const arm = (r: number, y: number): SitePoint => [
      r * Math.cos((i * Math.PI) / 4),
      y,
      r * Math.sin((i * Math.PI) / 4),
    ];
    s.beam(aluminium, arm(62, base), arm(44, waist), 9, 10);
    s.beam(
      { lit: signal },
      arm(58, base + (waist - base) * 0.44),
      arm(49, waist),
      3,
      5,
    );
    s.beam(brass, arm(42, waist), arm(13, height - 19), 9, 7);
  }
  s.drum(night, [0, waist + 6, 0], 62, 72, 15, 12);
  s.drum({ lit: porcelain }, [0, waist + 17, 0], 71, 72, 8, 12);
  s.drum(aluminium, [0, waist + 25, 0], 77, 62, 8, 12);
  s.drum(night, [0, height - 20, 0], 27, 24, 21, 12);
  s.drum({ lit: signal }, [0, height - 14, 0], 28, 27, 7, 12);
  s.drum(brass, [0, height + 24, 0], 10, 2, 69, 8);
  s.drum({ lit: 0xff674f }, [0, height + 60, 0], 4, 3, 8, 8);
}

function studioLine(s: Survey) {
  const y = 154;
  s.box(blue, [0, y, 0], [1000, 15, 34]);
  for (const side of [-1, 1])
    s.box({ lit: 0xbb78a6 }, [0, y + 3, side * 17], [1000, 4, 2]);
  for (const x of [-360, -195, -30, 135, 300]) {
    const ground = s.footing(x, 0, 42, 42, night);
    s.box(blue, [x, (ground + y) / 2, 0], [24, y - ground, 27]);
    for (const side of [-1, 1])
      s.beam(aluminium, [x, y - 59, 0], [x + 54 * side, y - 7, 0], 22, 10);
  }
}

export function studioExpress(s: Survey) {
  for (const x of [-112.5, -37.5, 37.5, 112.5]) {
    s.box(night, [x, 17, 0], [73, 21, 23]);
    s.box(brass, [x, 27, 0], [73, 5, 25]);
    for (const side of [-1, 1]) {
      s.box({ lit: porcelain }, [x, 19, side * 11], [58, 8, 3]);
      for (const dx of [-17, 0, 17])
        s.box(night, [x + dx, 19, side * 12], [4, 10, 3]);
    }
  }
}

function skyport(s: Survey) {
  const y = 194;
  s.footing(0, 0, 89, 1540, night, y - 14);
  s.box(aluminium, [0, y - 8, 0], [94, 13, 1540]);
  s.box({ lit: jade }, [0, y - 2, 0], [96, 4, 1540]);
  for (let i = -4; i < 4; i++) {
    const z = i * 192;
    const rib = (k: number, x: number): SitePoint => {
      const t = k / 8;
      const lift = (i === -3 || i === 3 ? 110 : 73) * Math.sin(t * Math.PI);
      return [x, y + 33 + lift * (0.65 - x / 150), z + 192 * t];
    };
    s.box(blue, [0, y + 14, z + 96], [80, 31, 191]);
    s.box(
      { lit: i % 2 ? 0x6593ae : 0xaa837f },
      [-44, y - 44, z + 96],
      [2, 10, 106],
    );
    s.box(
      { lit: i % 3 ? 0x78a6c9 : porcelain },
      [-40, y + 14, z + 96],
      [2, 14, 166],
    );
    for (let k = 0; k < 8; k++) {
      const edge = rib(k, -53),
        next = rib(k + 1, -53);
      s.face(aluminium, edge, next, rib(k + 1, 44), rib(k, 44));
      s.beam(blue, edge, next, 10, 13);
      const lens = ([, h, z]: SitePoint, rise: number): SitePoint => [
        -58.4,
        h + rise,
        z,
      ];
      s.face(
        { lit: jade },
        lens(edge, -3),
        lens(next, -3),
        lens(next, 3),
        lens(edge, 3),
      );
      const foot: SitePoint = [-41, y + 30, edge[2]];
      s.beam(aluminium, foot, edge, 6);
      s.face(
        blue,
        [-41.5, y, edge[2] - 3],
        [-41.5, y, edge[2] + 3],
        [-41.5, y + 30, edge[2] + 3],
        [-41.5, y + 30, edge[2] - 3],
      );
    }
  }
  for (const z of [-576, 384]) {
    s.drum(night, [0, y + 69, z], 25, 11, 140);
    s.drum(aluminium, [0, y + 144, z], 16, 43, 16);
    s.drum({ lit: porcelain }, [0, y + 157, z], 40, 43, 11);
    s.drum(blue, [0, y + 167, z], 49, 32, 10);
    s.drum(brass, [0, y + 191, z], 6, 2, 43);
    s.drum({ lit: 0xff604f }, [0, y + 214, z], 3, 2, 6);
  }
}

function operaHotel(s: Survey, high: number, glow: number) {
  const base = s.footing(0, 0, 136, 94, night, 67);
  s.box(blue, [0, (base + high) / 2, 0], [92, high - base, 81]);
  for (const side of [-1, 1]) {
    const x = side * 55;
    const top = high + side * 23;
    s.box(aluminium, [x, (base + top) / 2, 0], [24, top - base, 89]);
    s.box(night, [x, top, 0], [22, 38, 72]);
    s.box(brass, [x, top + 23, 0], [10, 30, 52]);
    s.box({ lit: glow }, [x, top - 28, -44], [7, 57, 4]);
    s.box({ lit: porcelain }, [x, top + 26, -26], [5, 17, 3]);
  }
  for (let y = high - 8; y > base + 14; y -= 26) {
    const turn = (i: number, r: number, rise: number): SitePoint => [
      r * Math.cos((i * Math.PI) / 8),
      y + rise,
      -32 - r * 0.56 * Math.sin((i * Math.PI) / 8),
    ];
    for (let j = 0; j < 8; j++) {
      const wall = (
        tint: number | { lit: number },
        r: number,
        from: number,
        to: number,
      ) =>
        s.face(
          tint,
          turn(j, r, from),
          turn(j + 1, r, from),
          turn(j + 1, r, to),
          turn(j, r, to),
        );
      wall({ lit: j % 3 === 0 ? 0x756888 : porcelain }, 45, -4, 5);
      s.face(night, turn(j, 45, 5), turn(j + 1, 45, 5), [0, y + 5, -32]);
      wall(brass, 48, -7, -4);
      wall({ lit: glow }, 48, -9, -7);
      s.face(night, turn(j, 48, -9), turn(j + 1, 48, -9), [0, y - 9, -32]);
      s.face(aluminium, turn(j, 48, -4), turn(j + 1, 48, -4), [0, y - 4, -32]);
      s.face(
        night,
        turn(j - 0.05, 45.4, -4),
        turn(j + 0.05, 45.4, -4),
        turn(j + 0.05, 45.4, 5),
        turn(j - 0.05, 45.4, 5),
      );
    }
  }
}

type Lantern = { center: THREE.Vector3; tint: number };

function lightLanterns(scene: THREE.Object3D, lamps: Lantern[]) {
  const halo = new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
      varying vec2 offset;
      varying vec3 tint;
      varying float visibility;
      void main() {
        vec4 p = modelViewMatrix * instanceMatrix[3];
        visibility = 1.0 - smoothstep(230.0, 750.0, -p.z);
        offset = position.xy;
        tint = instanceColor;
        p.xy += offset;
        // Project the glow just in front of the paper, along the same sightline.
        p.xyz *= 1.0 - 5.0 / max(10.0, -p.z);
        gl_Position = projectionMatrix * p;
      }
    `,
    fragmentShader: `
      varying vec2 offset;
      varying vec3 tint;
      varying float visibility;
      void main() {
        float r2 = dot(offset, offset);
        float core = exp2(-0.18 * r2);
        float haze = 0.29 * exp2(-0.029 * r2);
        vec3 amber = mix(tint, vec3(1.0, 0.72, 0.30), core);
        gl_FragColor = vec4(amber, visibility * (0.66 * core + haze));
        #include <colorspace_fragment>
      }
    `,
  });
  const lights = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(32, 32),
    halo,
    lamps.length,
  );
  lights.name = "vesper-lantern-glow";
  const placement = new THREE.Matrix4();
  lamps.forEach(({ center, tint }, i) => {
    lights.setMatrixAt(i, placement.makeTranslation(center));
    lights.setColorAt(i, new THREE.Color(tint));
    lightStrip(lights, center, center, tint, 55, 0.94);
  });
  scene.add(lights);
}

function lanterns(
  s: Survey,
  lamps: Lantern[],
  deck: number,
  left: number,
  right: number,
  slope: number,
) {
  const wire = (n: number): SitePoint => {
    const x = n === 0 ? left : n === 8 ? right : (n - 4) * 10.5;
    const t = (x - left) / (right - left);
    return [x, deck + 38 + 49 * (t - 0.5) ** 2, slope * (2 * t - 1)];
  };
  for (const n of [0, 8]) {
    const [x, y, z] = wire(n);
    const socket = s.footing(x, z, 6, 6, night, y - 14);
    s.box(brass, [x, socket + 1, z], [8, 2, 8]);
    s.box(brass, [x, (socket + y + 4) / 2, z], [3, y + 4 - socket, 3]);
    s.box({ lit: porcelain }, [x, y + 4, z], [4, 2, 4]);
  }
  for (let j = 1; j <= 8; j++) {
    const knot = wire(j);
    s.beam(night, wire(j - 1), knot, 0.8);
    if (j === 8) continue;
    const [x, y, z] = knot;
    const [upper, lower, tint] =
      j % 3 === 1
        ? [0xffc66a, 0xff8842, 0xffac51]
        : j % 2
          ? [0xff4e5e, 0xdc3046, 0xff4952]
          : [0xff7339, 0xe84328, 0xff6532];
    s.drum(brass, [x, y - 5, z], 2.1, 1.7, 11, 5);
    s.drum({ lit: upper }, [x, y - 4, z], 4.1, 2.4, 4, 6);
    s.drum({ lit: lower }, [x, y - 8, z], 2.5, 4.1, 4, 6);
    s.box(0xe3542a, [x, y - 12, z], [1.4, 3.2, 1.4]);
    lamps.push({ center: s.point([x, y - 6, z]), tint });
  }
}

function skywalk(
  s: Survey,
  height: number,
  left: number,
  right: number,
  light: number,
) {
  for (const x of [left, right]) {
    const inward = -Math.sign(x);
    s.footing(x, 0, 10, 21, blue, height - 8);
    s.box(night, [x, height, 0], [13, 23, 28]);
    s.box(aluminium, [x + inward * 4, height - 10, 0], [21, 5, 29]);
    for (const z of [-8, 8])
      s.beam(
        aluminium,
        [x, height - 25, z],
        [x + inward * 13, height - 10, z],
        5,
      );
  }
  const span = right - left;
  const mid = (right + left) / 2;
  s.box(night, [mid, height, 0], [span, 17, 19]);
  s.box(aluminium, [mid, height - 8, 0], [span, 4, 24]);
  s.box(blue, [mid, height + 8, 0], [span, 3, 26]);
  s.box({ lit: light }, [mid, height - 10, -9], [span, 2, 4]);
  const arc = (n: number): SitePoint => [
    left + (n * span) / 12,
    height + 7 + 34 * Math.sin((n * Math.PI) / 12),
    -7,
  ];
  for (let i = 0; i < 12; i++) {
    const x = left + (span * i) / 12;
    const end = x + span / 12 - 1;
    s.face(
      { lit: [0xd98b72, porcelain, 0x8e829b, 0x897a90, porcelain][i % 5] },
      [x + 1, height - 4, -9.8],
      [end, height - 4, -9.8],
      [end, height + 5, -9.8],
      [x + 1, height + 5, -9.8],
    );
    s.beam(aluminium, arc(i), arc(i + 1), 6, 5);
    if (i % 2 === 1) s.beam(brass, arc(i), [x, height + 7, -7], 2);
    s.beam({ lit: light }, arc(i), arc(i + 1), 7, 2);
  }
}

export function buildVesperMidtown(
  scene: THREE.Object3D,
  track: Track,
  textures: CircuitTextures,
  environment: EnvironmentSurface,
) {
  const district = (name: string, lighting: SiteLighting) =>
    region(
      scene,
      "vesper-" + name,
      { ...textures, concrete: textures.paint },
      environment,
      lighting,
    );
  const station = (block: ReturnType<typeof region>, u: number) => {
    const f = track.frame(u * track.length);
    const site = block.local(
      f.p.x,
      f.p.z,
      Math.atan2(f.tangent.x, f.tangent.z),
    );
    return { site, deck: f.p.y };
  };
  const studios = district("broadcast-line", "self-lit");
  transmitter(studios.local(-92, -268), 345, orchid);
  studioLine(studios.local(408, -268));
  transmitter(studios.local(908, -268), 270, jade);
  operaHotel(studios.local(-91, -24, 1.57), 216, orchid);
  operaHotel(studios.local(131, -94, 2.7), 177, jade);
  operaHotel(studios.local(-217, -536, 1.86), 247, porcelain);
  studios.finish();
  const apron = district("east-air-terminal", "self-lit");
  skyport(apron.local(1575, 830));
  operaHotel(apron.local(1110, 1988), 299, orchid);
  apron.finish();
  const festival = district("lantern-festival", "spill");
  const lamps: Lantern[] = [];
  for (const [u, left, right, skew] of [
    [0.446, -88, 65, 10],
    [0.484, -64, 58, -14],
    [0.537, -89, 64, 15],
    [0.583, -75, 89, -10],
    [0.606, -60, 64, -12],
  ]) {
    const { site, deck } = station(festival, u);
    lanterns(site, lamps, deck, left, right, skew);
  }
  festival.finish();
  lightLanterns(scene, lamps);
  const hotel = district("opera-hotel", "self-lit");
  operaHotel(hotel.local(-971, 1241, -Math.PI / 2), 170, orchid);
  hotel.finish();
  const links = district("skywalks", "spill");
  for (const [u, elevation, leftFacade, rightFacade, light] of [
    [0.652, 44, -56, 46, jade],
    [0.713, 65, -75, 65, porcelain],
    [0.766, 40, -46, 75, orchid],
    [0.789, 56, -81, 56, jade],
  ]) {
    const { site, deck } = station(links, u);
    skywalk(site, deck + elevation, leftFacade, rightFacade, light);
  }
  links.finish();
}
