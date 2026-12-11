import * as THREE from "three";
import type { Race } from "./race.ts";
import { mod, type Track } from "./track.ts";
import { SPEED_CLASSES } from "./speed-classes.ts";

type Point = [number, number, number];
const cream = 0xffe6ac;
const ivory = 0xfffbe0;
const gold = 0xffcd86;
const coral = 0xfa4340;
const red = 0xac2542;
const shadow = 0xc07b77;
const petrol = 0x234859;
const glass = 0x143248;

// A single cut-paper silhouette, including the paintwork. The underside needs
// to keep the poster's blue reflected light even when the liner rolls away.
function buildLiner() {
  const vertices: number[] = [];
  const colors: number[] = [];
  const color = new THREE.Color();
  function panel(a: Point, b: Point, c: Point, d: Point, ink: number) {
    vertices.push(...a, ...b, ...c, ...a, ...c, ...d);
    color.setHex(ink);
    for (let i = 0; i < 6; i++) colors.push(color.r, color.g, color.b);
  }
  function skin(a: Point[], b: Point[], inks: number[]) {
    for (let i = 1; i < a.length; i++)
      panel(a[i - 1], a[i], b[i], b[i - 1], inks[i - 1]);
  }
  const body: Point[] = [
    [-46, 0, 3.2],
    [-35, 3.2, 1.5],
    [-23, 5.2, 0.3],
    [-15, 5.8, 0],
    [22, 5.8, 0],
    [32, 5.2, -0.3],
    [39, 3.6, -1.2],
    [45, 1.8, -2.1],
    [49, 0, -2.4],
  ];
  function fuselage(sign: number) {
    function hull([z, r, h]: Point): Point[] {
      return [
        [0, 1],
        [0.72, 0.8],
        [0.96, 0.53],
        [1, 0.18],
        [1, -0.38],
        [0.91, -0.6],
        [0.58, -0.88],
        [0, -1],
      ].map(([x, y]) => [sign * x * r * 1.23, h + y * r * 1.35, z]);
    }
    for (let i = 1; i < body.length; i++) {
      const windows = i === 6 ? glass : i > 2 && i < 6 ? petrol : cream;
      skin(hull(body[i - 1]), hull(body[i]), [
        ivory,
        cream,
        windows,
        coral,
        gold,
        shadow,
        petrol,
      ]);
    }
    for (let z = -13; z < 22; z += 5) {
      panel(
        [sign * 7.2, 1.4, z],
        [sign * 6.92, 4.1, z],
        [sign * 6.92, 4.1, z + 1.3],
        [sign * 7.2, 1.4, z + 1.3],
        cream,
      );
    }
  }
  function wings(sign: number) {
    function foil(
      x: number,
      y: number,
      z: number,
      chord: number,
      thick: number,
    ): Point[] {
      return [
        [0, 0],
        [-0.16, 1],
        [-0.78, 0.56],
        [-1, 0],
        [-0.94, -0.38],
        [-0.26, -0.82],
        [0, 0],
      ].map(([u, v]) => [sign * x, y + v * thick, z + u * chord]);
    }
    const root = foil(3, -0.8, 19, 38, 2.5);
    const elbow = foil(19, -0.3, 5, 23, 1.9);
    const wrist = foil(35, 1, -13, 11, 1);
    const tip = foil(43, 2.3, -21, 7, 0.6);
    const sail = foil(45, 6, -24, 4, 0);
    skin(root, elbow, [ivory, cream, coral, red, cream, gold]);
    skin(elbow, wrist, [ivory, cream, coral, red, cream, gold]);
    skin(wrist, tip, [cream, coral, red, red, coral, gold]);
    skin(tip, sail, [ivory, cream, coral, red, coral, cream]);
    skin(foil(0, 3, -26, 18, 1.2), foil(18, 5, -42, 6, 0), [
      ivory,
      cream,
      coral,
      red,
      shadow,
      gold,
    ]);
  }
  function tail(sign: number) {
    const fin = (
      height: number,
      z: number,
      length: number,
      width: number,
    ): [Point, Point, Point, Point] => [
      [0, height, z],
      [sign * width, height, z - length * 0.25],
      [sign * width, height, z - length * 0.87],
      [0, height, z - length],
    ];
    const rudder = [
      fin(2, -19, 25, 2.2),
      fin(10, -27, 18, 1.5),
      fin(18, -36, 11, 1),
      fin(23, -41, 7, 0.6),
    ];
    skin(rudder[0], rudder[1], [ivory, cream, gold]);
    skin(rudder[1], rudder[2], [cream, coral, red]);
    skin(rudder[2], rudder[3], [ivory, cream, red]);
    panel(...rudder[3], ivory);
  }
  function engine(sign: number) {
    function ring(z: number, radius: number): Point[] {
      return Array.from({ length: 11 }, (_, i) => {
        const a = (i * Math.PI) / 5;
        return [
          sign * (12 + radius * Math.sin(a)),
          -3.2 + radius * Math.cos(a),
          z,
        ];
      });
    }
    const cowling = [
      ivory,
      cream,
      coral,
      gold,
      shadow,
      shadow,
      gold,
      coral,
      cream,
      ivory,
    ];
    const band = (ink: number) => Array(10).fill(ink);
    skin(ring(9, 0), ring(9, 3.1), band(glass));
    skin(ring(9, 3.1), ring(7, 3.8), band(coral));
    skin(ring(7, 3.8), ring(-14, 3.8), cowling);
    skin(ring(-14, 3.8), ring(-18, 3.4), band(red));
    skin(ring(-18, 3.4), ring(-21, 2.9), band(petrol));
    skin(ring(-21, 2.9), ring(-21, 2.25), band(gold));
    skin(ring(-21, 2.25), ring(-20, 1.5), band(coral));
    skin(ring(-20, 1.5), ring(-20, 0), band(ivory));
  }
  for (const sign of [-1, 1]) {
    fuselage(sign);
    wings(sign);
    tail(sign);
    engine(sign);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(vertices, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  const liner = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
    }),
  );
  liner.name = "coral-air";
  return liner;
}

// The shipyard's elevated launch rail runs parallel to the straight. Integrate
// ramped acceleration, climb and turn so there is no change of velocity at joins.
function ramp(distance: number, length: number) {
  if (distance <= 0) return 0;
  return distance < length
    ? (distance * distance) / (2 * length)
    : distance - length / 2;
}

function fly(liner: THREE.Mesh, seconds: number) {
  const run = 110 * ramp(seconds, 1.96);
  const lift = run - 62;
  const level = run - 223;
  const inbound = run - 126;
  const outbound = run - 267;
  const climb =
    0.5 * THREE.MathUtils.clamp((run - 107) / 131, 0, 1) -
    0.25 * THREE.MathUtils.clamp((run - 250) / 120, 0, 1);
  const bank = THREE.MathUtils.clamp(inbound / 100, 0, 1);
  const turn = THREE.MathUtils.clamp(outbound / 218, 0, 1);
  liner.position.set(
    76 - 0.62 * ramp(inbound, 100) + 1.28 * ramp(outbound, 218),
    107 + 0.56 * ramp(lift, 142) - 0.33 * ramp(level, 125),
    run - 47,
  );
  liner.rotation.set(
    -Math.atan(climb),
    Math.atan(-0.62 * bank + 1.28 * turn),
    0.16 * Math.sin(Math.PI * THREE.MathUtils.clamp((run - 180) / 116, 0, 1)) -
      0.57 * Math.sin(Math.PI * turn),
    "YXZ",
  );
}

export function buildCoralAir(scene: THREE.Object3D, track: Track) {
  const rail = new THREE.Group();
  const lip = track.frame(track.config.jump! * track.length);
  rail.position.copy(lip.p).setY(0);
  rail.rotation.y = Math.atan2(lip.tangent.x, lip.tangent.z);
  const liner = buildLiner();
  fly(liner, 0);
  rail.add(liner);
  scene.add(rail);
  const approach = track.config.sections.runway![0];
  let pilot: Race["player"];
  let lap: number;
  let launch: number | undefined;
  return (race: Race, demo: boolean) => {
    const { player, time, classSpec } = race;
    if (player !== pilot || player.lap !== lap) {
      pilot = player;
      lap = player.lap;
      launch = undefined;
      fly(liner, 0);
    }
    if (!demo && launch === undefined) {
      const u = mod(player.contactS, track.length) / track.length;
      if (u >= approach && u < track.config.jump!) launch = time;
    }
    if (launch !== undefined)
      fly(liner, ((time - launch) * classSpec.pace) / SPEED_CLASSES[0].pace);
  };
}
