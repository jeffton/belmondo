import * as THREE from "three";

type Cell = { xyz: number[]; rgb: number[]; uv: number[] };
type Point = THREE.Vector3;

// Corner colours carry cast shadows and bounced light without extra render passes.
export class PalmFacets {
  private cells = new Map<string, Cell>();
  private tint = new THREE.Color();
  private material: THREE.MeshBasicMaterial;

  private name: string;
  private tile: number;

  constructor(name: string, map?: THREE.Texture, tile = 288) {
    this.name = name;
    this.tile = tile;
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      ...(map ? { map } : {}),
    });
  }

  private cell(p: Point) {
    const key = `${Math.floor(p.x / this.tile)}:${Math.floor(p.z / this.tile)}`;
    let cell = this.cells.get(key);
    if (!cell) {
      cell = { xyz: [], rgb: [], uv: [] };
      this.cells.set(key, cell);
    }
    return cell;
  }

  private vertex(cell: Cell, p: Point, color: number, u: number, v: number) {
    this.tint.setHex(color);
    cell.xyz.push(p.x, p.y, p.z);
    cell.rgb.push(this.tint.r, this.tint.g, this.tint.b);
    if (this.material.map) cell.uv.push(u, v);
  }

  triangle(a: Point, b: Point, c: Point, color: number, tip = color) {
    const cell = this.cell(a);
    for (const p of [a, b, c])
      this.vertex(
        cell,
        p,
        p === c ? tip : color,
        (p.x + p.z * 0.37) / 32,
        p.y / 30,
      );
  }

  quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    bottom: number,
    top = bottom,
    u = 0,
    end = 1,
  ) {
    const cell = this.cell(a);
    this.vertex(cell, a, bottom, u, 0);
    this.vertex(cell, b, bottom, end, 0);
    this.vertex(cell, c, top, end, 1);
    this.vertex(cell, a, bottom, u, 0);
    this.vertex(cell, c, top, end, 1);
    this.vertex(cell, d, top, u, 1);
  }

  finish(parent: THREE.Object3D) {
    for (const { xyz, rgb, uv } of this.cells.values()) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(xyz, 3),
      );
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
      if (uv.length)
        geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.name = this.name;
      parent.add(mesh);
    }
  }
}
