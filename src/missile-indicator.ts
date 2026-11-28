import * as THREE from "three";

export class MissileIndicator {
  readonly sprite: THREE.Sprite;
  private cameraOffset = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 48;
    const ctx = canvas.getContext("2d")!;
    ctx.beginPath();
    ctx.moveTo(12, 10);
    ctx.lineTo(40, 34);
    ctx.moveTo(84, 10);
    ctx.lineTo(56, 34);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.lineWidth = 15;
    ctx.strokeStyle = "#241819";
    ctx.stroke();
    ctx.lineWidth = 8;
    ctx.strokeStyle = "#ffe4c9";
    ctx.stroke();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    this.sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map,
        alphaTest: 0.28,
        depthWrite: false,
        fog: false,
        toneMapped: false,
      }),
    );
    this.sprite.center.set(0.5, 0);
    this.sprite.name = "missile-aim";
    this.sprite.visible = false;
    scene.add(this.sprite);
  }

  update(
    target: THREE.Vector3 | undefined,
    camera: THREE.PerspectiveCamera,
    height: number,
  ) {
    this.sprite.visible = Boolean(target);
    if (!target) return;
    camera.getWorldDirection(this.cameraOffset);
    const depth =
      this.cameraOffset.dot(target) - this.cameraOffset.dot(camera.position);
    if (depth <= camera.near) {
      this.sprite.visible = false;
      return;
    }
    const worldPerPixel =
      (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / height;
    const width = THREE.MathUtils.clamp(
      6 + 24 * worldPerPixel,
      30 * worldPerPixel,
      44 * worldPerPixel,
    );
    this.sprite.position.copy(target);
    this.sprite.position.y += 1.8;
    this.sprite.scale.set(width, width * (48 / 96), 1);
  }
}
