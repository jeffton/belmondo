import * as THREE from "three";
import { circuitVolume, volumeShader } from "./circuit-light-volume.ts";
import type { Track } from "./track.ts";
import type { CraftTrails } from "./craft-trails.ts";

// One hardware 2×2 PCF lookup at the circuit's fixed shadow texel scale.
const keyFilter = `
#include <shadowmap_pars_fragment>
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF)
float circuitShadow(highp sampler2DShadow depth,vec2 size,float strength,float bias,float radius,vec4 coord) {
  if(any(lessThan(coord.xy,vec2(0.0))) || any(greaterThan(coord.xyz,vec3(1.0)))) return 1.0;
  return mix(1.0,texture(depth,coord.xyz+vec3(0.0,0.0,bias)),strength);
}
#define getShadow circuitShadow
#endif
`;

const wakeShader = `
uniform int wakeCount;
uniform vec3 wakeStart[RACER_COUNT];
uniform vec3 wakeOffset[RACER_COUNT];
uniform vec4 wakePath[RACER_COUNT];
uniform vec3 wakeColor[RACER_COUNT];

vec3 wakeLight(vec3 p, vec3 n) {
  vec3 illumination = vec3(0.0);
  for(int i = 0; i < wakeCount; i++) {
    vec3 delta = wakeStart[i] - p;
    if (dot(delta, delta) > 576.0) continue;
    vec4 path = wakePath[i];
    float t = clamp(-dot(delta, path.xyz) * path.w, 0.0, 1.0);
    delta += path.xyz * t;
    vec3 side = wakeOffset[i];
    delta -= sign(dot(delta, side)) * side;
    float d2 = dot(delta, delta);
    float falloff = max(0.0, 1.0 - d2 / 24.0);
    float facing = max(0.0, dot(delta, n) * inversesqrt(d2 + 0.5));
    illumination += wakeColor[i] * ((1.0-t)*(1.0-t)*falloff*falloff*(0.08+facing));
  }
  return illumination;
}
`;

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
  if (dot(vViewPosition, vViewPosition) < 22500.0) {
    float fade = 1.0 - smoothstep(10000.0,22500.0,dot(vViewPosition,vViewPosition));
    reflectedLight.directDiffuse += (0.046 + scatter) * wakeLight(p,n) * fade;
  }
`;

export function lightReceivers(
  scene: THREE.Object3D,
  track: Track,
  trails: CraftTrails,
) {
  const volume = circuitVolume(scene, track);
  const materials = new WeakSet<THREE.Material>();
  const glow = trails.wake;
  const uniforms = {
    ...volume.uniforms,
    wakeStart: { value: glow.start },
    wakePath: { value: glow.path },
    wakeOffset: { value: glow.offset },
    wakeColor: { value: glow.color },
    wakeCount: glow.count,
  };

  function bind(node: THREE.Object3D) {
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
    material.customProgramCacheKey = () => key + ":track-radiance";
    material.onBeforeCompile = function (shader, renderer) {
      compile.call(this, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader =
        volumeShader +
        wakeShader.replaceAll("RACER_COUNT", String(glow.start.length)) +
        shader.fragmentShader
          .replace("#include <shadowmap_pars_fragment>", keyFilter)
          .replace("#include <lights_fragment_end>", receive);
    };
  }
  scene.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node.material.transparent) return;
    bind(node);
    if (node.name === "spectators" || node.name === "vesper-city-traffic")
      return;
    if (
      node.receiveShadow ||
      node.name.startsWith("coast-bore-") ||
      node.name === "tunnel-lining"
    ) {
      node.castShadow = true;
      node.material.shadowSide = THREE.DoubleSide;
    }
  });
  return { bind, dispose: volume.dispose };
}
