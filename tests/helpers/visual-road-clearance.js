import { indexRoadbed } from "../../src/terrain-roadbed.ts";

export function terrainOverRoad(terrain) {
  const count = terrain.prepared.roadbedChunks;
  return indexRoadbed(count ? terrain.geometries.slice(-count) : []);
}

export function localClearance(terrain, formation, point, structure) {
  const { x, y, z } = point;
  // Regular sky stays open. An authored bore instead requires a clear local
  // envelope; the simultaneous upper landscape is not its floor.
  if (structure !== "enclosed") return y - terrain.heightAt(x, z);
  return y - formation.heightAt(x, z, terrain.baseHeightAt(x, z), y + 25.95);
}
