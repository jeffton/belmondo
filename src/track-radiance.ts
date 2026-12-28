import * as THREE from "three";
import { circuitVolume, volumeShader } from "./circuit-light-volume.ts";
import type { Track } from "./track.ts";
import type { CraftTrails } from "./craft-trails.ts";
import type { CraftShadow } from "./craft-shadow.ts";
import { lightCraftShadow } from "./craft-penumbra.ts";
import {
  finishShader,
  weatheringPlate,
  type Finish,
} from "./landscape-finish.ts";

// One hardware 2×2 PCF lookup at the circuit's fixed shadow texel scale.
const keyFilter = `
#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
float circuitShadow(highp sampler2DShadow depth,vec2 size,float strength,float bias,float radius,vec4 coord) {
  if(any(lessThan(coord.xyz,vec3(0.0))) || any(greaterThan(coord.xyz,vec3(1.0)))) return 1.0;
  return mix(1.0,texture(depth,coord.xyz+vec3(0.0,0.0,bias)),strength);
}
#define getShadow circuitShadow
#endif
`;

const wakeShader = `
uniform int wakeCount;
uniform vec3 wakeMin;
uniform vec3 wakeMax;
uniform vec3 wakeStart[RACER_COUNT];
uniform vec3 wakeOffset[RACER_COUNT];
uniform vec4 wakePath[RACER_COUNT];
uniform vec3 wakeColor[RACER_COUNT];

vec3 wakeLight(vec3 p, vec3 n) {
  if(wakeCount==0 || any(lessThan(p,wakeMin)) || any(greaterThan(p,wakeMax))) return vec3(0.0);
  vec3 illumination = vec3(0.0);
  for(int i = 0; i < wakeCount; i++) {
    vec3 delta = wakeStart[i] - p;
    vec4 path = wakePath[i];
    float t = clamp(-dot(delta, path.xyz) * path.w, 0.0, 1.0);
    delta += path.xyz * t;
    vec3 side = wakeOffset[i];
    float side2 = dot(side,side);
    float axis = dot(delta,side);
    float d2 = dot(delta,delta) + side2 - 2.0 * abs(axis);
    if(d2>=24.0)continue;
    float falloff = 1.0 - d2 / 24.0;
    float steering = clamp(2.0 * axis / side2,-1.0,1.0);
    float facing = max(0.0, dot(delta - steering * side,n) * inversesqrt(d2 + 0.5));
    illumination += wakeColor[i] * ((1.0-t)*(1.0-t)*falloff*falloff*(0.08+facing));
  }
  return illumination;
}
`;

const wakeContribution =
  "reflectedLight.directDiffuse += (0.046 + scatter) * wakeLight(p,n);";

const receive = `
  #include <lights_fragment_end>
  vec3 p = cameraPosition - (vViewPosition * mat3(viewMatrix));
  vec3 n = normal * mat3(viewMatrix);
  vec3 aim;
  vec4 lamps = circuitLight(p,n,aim);
  reflectedLight.directDiffuse *= 1.0 - lamps.a * 0.58;
  reflectedLight.directSpecular *= 1.0 - lamps.a * 0.86;
  reflectedLight.indirectDiffuse *= 1.0 - lamps.a * 0.39;
  vec3 scatter = 0.25 * sqrt(diffuseColor.rgb) + 0.62 * diffuseColor.rgb;
  reflectedLight.directDiffuse += lamps.rgb * (0.03 + scatter);
  ${wakeContribution}
`;

const animatedCasters = new Set([
  "spectators",
  "vesper-city-traffic",
  "dock-hoist-trolley",
  "dock-hoist-reeving",
  "dock-hoist-cassette",
  "solar-receiver-jaw",
  "lock-12-ventilators",
  "monsoon-wheel-fabric",
  "whiteout-dish-fabric",
  "palm-rim-fabric",
  "palm-lido-gondolas",
  "palm-cable-cars",
  "night-tracking-dish-fabric",
  "vesper-studio-express-fabric",
  "palm-quay-trolley",
  "quarry-ore-carriers",
  "quarry-winding-wheels-fabric",
  "faultline-bucket-wheel",
  "solar-tracking-dishes-fabric",
]);

function runningSurface(name: string) {
  return (
    name === "road-surface" ||
    name === "road-structure" ||
    name === "tunnel-lining" ||
    name.startsWith("vesper-interchange-") ||
    name === "whiteout-icecut-gallery"
  );
}

export function lightReceivers(
  scene: THREE.Scene,
  track: Track,
  trails: CraftTrails,
) {
  const volume = circuitVolume(scene, track);
  const relief = weatheringPlate(track.config.name);
  const materials = new WeakSet<THREE.Material>();
  const glow = trails.wake;
  const uniforms = {
    ...volume.uniforms,
    wakeStart: { value: glow.start },
    wakePath: { value: glow.path },
    wakeOffset: { value: glow.offset },
    wakeColor: { value: glow.color },
    wakeCount: glow.count,
    wakeMin: { value: glow.box.min },
    wakeMax: { value: glow.box.max },
  };

  const wakeCode = wakeShader.replaceAll(
    "RACER_COUNT",
    String(glow.start.length),
  );
  function bindRock(material: THREE.MeshBasicMaterial) {
    if (materials.has(material)) return;
    materials.add(material);
    const coord = "varying vec3 vRockPoint;\n";
    material.customProgramCacheKey = () => "rock-radiance";
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader =
        coord +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvRockPoint=(modelMatrix*vec4(transformed,1.0)).xyz;",
        );
      shader.fragmentShader =
        coord +
        volumeShader +
        wakeCode +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
        vec3 n=normalize(cross(dFdx(vRockPoint),dFdy(vRockPoint)));
        vec3 aim;
        vec4 lamps=circuitLight(vRockPoint,n,aim);
        outgoingLight += (0.03+0.48*sqrt(diffuseColor.rgb))*(lamps.rgb + wakeLight(vRockPoint,n));
        #include <opaque_fragment>
        `,
        );
    };
  }

  function bind(node: THREE.Object3D, wakes = true) {
    if (!(node instanceof THREE.Mesh)) return;
    const material = node.material;
    if (
      !(
        material instanceof THREE.MeshLambertMaterial ||
        material instanceof THREE.MeshPhongMaterial
      ) ||
      material.transparent
    )
      return;
    node.receiveShadow = true;
    if (materials.has(material)) return;
    materials.add(material);
    const compile = material.onBeforeCompile;
    const key = material.customProgramCacheKey();
    const finish: Finish | undefined = material.map?.userData.landscape;
    material.customProgramCacheKey = () =>
      `${key}:track-radiance:${wakes}:${finish}`;
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      if (finish)
        shader.uniforms.landscapeMap = {
          value: finish === "stone" ? relief : scene.background,
        };
      const lighting = wakes ? receive : receive.replace(wakeContribution, "");
      shader.fragmentShader =
        (finish ? "uniform sampler2D landscapeMap;\n" : "") +
        volumeShader +
        (wakes ? wakeCode : "") +
        shader.fragmentShader
          .replace("#include <shadowmap_pars_fragment>", keyFilter)
          .replace(
            "#include <lights_fragment_end>",
            finish ? `${lighting}\n{${finishShader[finish]}}\n` : lighting,
          );
    };
  }
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node.material.transparent) return;
    bind(node, runningSurface(node.name));
    if (
      node.material instanceof THREE.MeshBasicMaterial &&
      (node.name === "coast-bore-lining" ||
        node.name === "coast-bore-shell" ||
        node.material.userData.rockReceiver)
    )
      bindRock(node.material);
    if (animatedCasters.has(node.name)) return;
    if (
      node.receiveShadow ||
      node.name.startsWith("coast-bore-") ||
      node.name === "tunnel-lining"
    ) {
      node.castShadow = true;
      node.material.shadowSide = THREE.DoubleSide;
    }
  });
  return {
    bind,
    shadow(projection: CraftShadow, direction: THREE.Vector3, night: boolean) {
      projection.margin = 2.4;
      lightCraftShadow(projection, direction, night, uniforms, wakeCode);
    },
    dispose() {
      volume.dispose();
      relief.dispose();
    },
  };
}
