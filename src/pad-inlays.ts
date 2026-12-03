import * as THREE from "three";

const speedWing =
  "M12 223C35 191 66 138 88 64L108 23C99 79 105 145 87 209C58 210 33 215 12 223Z";
const speedWingFace =
  "M24 216C46 182 72 133 94 61L103 36C94 101 99 146 84 203C63 205 42 209 24 216Z";
const speedWingVein =
  "M42 211C66 169 89 108 103 36C94 101 99 146 84 203C68 205 54 207 42 211Z";
const speedSpine =
  "M123 15H133C134 83 145 164 161 204C139 199 117 199 95 204C111 164 121 83 123 15Z";
const speedSpineFace =
  "M125 19H131C133 83 144 162 156 199C138 195 118 195 100 199C112 160 123 82 125 19Z";
const speedSpineVein =
  "M127 20H129C130 92 137 163 145 197C134 195 122 195 111 197C119 162 126 92 127 20Z";

const burst = [
  ["M15 61L72 67L67 26L119 72L122 117L70 111L35 95L48 83Z", "coral"],
  ["M197 29L190 61L237 69L188 104L135 120L137 80L154 59Z", "cream"],
  ["M112 130L122 157L57 215L32 228L59 182L21 167L64 143Z", "cream"],
  ["M136 132L184 131L221 157L209 169L232 220L174 202L137 166Z", "coral"],
] as const;

export function makePadInlay(boost: boolean) {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const gradient = (top: string, bottom: string) => {
    const tone = ctx.createLinearGradient(0, 0, 0, size);
    tone.addColorStop(0.1, top);
    tone.addColorStop(0.92, bottom);
    return tone;
  };
  const fills = {
    jade: gradient("#79a99d", "#508b85"),
    cream: gradient("#f5e8c5", "#e7d0a6"),
    coral: gradient("#e9ac93", "#ce846e"),
  };
  const fill = (d: string, color: string | CanvasGradient) => {
    ctx.fillStyle = color;
    ctx.fill(new Path2D(d));
  };

  if (boost) {
    for (const mirrored of [false, true]) {
      ctx.save();
      if (mirrored) ctx.transform(-1, 0, 0, 1, size, 0);
      fill(speedWing, "#3a4945");
      fill(speedWingFace, fills.jade);
      fill(speedWingVein, fills.cream);
      ctx.restore();
    }
    fill(speedSpine, "#3a4945");
    fill(speedSpineFace, fills.jade);
    fill(speedSpineVein, fills.cream);
  } else {
    ctx.lineJoin = "bevel";
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#61554a";
    for (const [d, color] of burst) {
      const fragment = new Path2D(d);
      ctx.stroke(fragment);
      ctx.fillStyle = fills[color];
      ctx.fill(fragment);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  return texture;
}
