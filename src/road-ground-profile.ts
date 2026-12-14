import { elevatedDesign } from "./elevated-structures.ts";
import { isCoastLayout, type Track } from "./track.ts";

export type RoadStructure = "ground" | "bridge" | "enclosed" | "gap";
export type GroundSpan = readonly [start: number, end: number, branch?: number];

const authoredCanalStations: Record<string, number[]> = {
  "PALM BREAKER": [0.215],
  "KAISEKI COAST": [0.215],
  NOCTILUCENT: [0.135, 0.5],
};

export const roadStepCount = (track: Track) => Math.ceil(track.length / 5);

const profiles = new WeakMap<Track, ReturnType<typeof buildProfile>>();

function buildProfile(track: Track) {
  const { name, layoutId, tunnel } = track.config;
  const sections: Partial<Track["config"]["sections"]> =
    track.config.sections ?? {};
  const bridge: GroundSpan[] = [];
  const enclosed: GroundSpan[] = [];
  const elevated = elevatedDesign(track);
  if (elevated) bridge.push([...elevated.range, elevated.branch]);
  if (sections.upperBridge) bridge.push(sections.upperBridge);
  const damDeck = sections.damDeck as GroundSpan | undefined;
  if (damDeck) bridge.push(damDeck);
  if (name === "WHITEOUT") bridge.push([0.795, 0.815, -1]);
  if (name === "FAULTLINE") {
    const steps = roadStepCount(track);
    const station = (u: number) => Math.round(u * steps) / steps;
    bridge.push([station(0.324), station(0.34), 1]);
  }
  if (name === "NOCTILUCENT" && sections.hillOverpass)
    bridge.push([...sections.hillOverpass, 1]);
  if (name === "VESPER CIRCUIT")
    bridge.push([0.296, 0.306, 1], [0.334, 0.344, 1]);
  const canal = authoredCanalStations[name] ?? [];
  for (const u of canal) {
    const half = 53 / track.length;
    bridge.push([u - half, u + half, 0]);
  }
  if (sections.headlandBore) enclosed.push([...sections.headlandBore, -1]);
  if (sections.pressureConduit)
    enclosed.push([...sections.pressureConduit, -1]);
  if (tunnel && !isCoastLayout(layoutId) && !sections.pressureConduit) {
    const branches =
      track.config.tunnelBranches ?? (track.config.night ? [-1] : [0]);
    for (const branch of branches) enclosed.push([...tunnel, branch]);
  }
  return { bridge, enclosed, canal };
}

function roadGroundProfile(track: Track) {
  let profile = profiles.get(track);
  if (!profile) {
    profile = buildProfile(track);
    profiles.set(track, profile);
  }
  return profile;
}

export const MONSOON_LOW_RACE = [0.265, 0.55] as const;

function monsoonWaterSpans(track: Track, side: number): readonly GroundSpan[] {
  const spillway = track.config.sections?.spillwayDive;
  return track.config.name === "MONSOON" && side === 1 && spillway
    ? [spillway, MONSOON_LOW_RACE]
    : [];
}

export function monsoonWaterEdge(track: Track, u: number, side: number) {
  return monsoonWaterSpans(track, side).some(
    ([start, end]) => u >= start && u <= end,
  );
}

export function monsoonWaterEdgeStations(track: Track, side: number) {
  return monsoonWaterSpans(track, side).flatMap(([start, end]) => [start, end]);
}

/** The load-bearing tunnel plinth takes the place of the shoulder beyond the contact face. */
export function tunnelShoulderRoom(track: Track, u: number, branch: number) {
  let distance = Infinity;
  for (const [start, end, route] of roadGroundProfile(track).enclosed) {
    if (route !== undefined && route !== 0 && route !== branch) continue;
    distance = Math.min(
      distance,
      Math.max(start - u, 0, u - end) * track.length,
    );
  }
  const t = Math.min(1, distance / 28);
  return t * t * (3 - 2 * t);
}

export function roadCanals(track: Track) {
  return roadGroundProfile(track).canal;
}

export function roadStructureStations(track: Track, branch?: number) {
  const { bridge, enclosed } = roadGroundProfile(track);
  return [...bridge, ...enclosed].flatMap(([start, end, route]) =>
    branch === undefined || route === undefined || branch === route
      ? [start, end]
      : [],
  );
}

export function bridgeApproachGrade(track: Track, u: number, branch: number) {
  const span = roadGroundProfile(track).bridge.find(
    ([start, end, route]) =>
      u >= start && u <= end && (route === undefined || route === branch),
  );
  if (!span) return 1;
  const distance = Math.min(u - span[0], span[1] - u) * track.length;
  const t = Math.min(1, distance / 65);
  return 1 - t * t * (3 - 2 * t);
}

export function roadStructure(
  track: Track,
  u: number,
  branch = 0,
): RoadStructure {
  if (track.gap(u)) return "gap";
  const { bridge, enclosed } = roadGroundProfile(track);
  const includes = ([start, end, routeBranch]: GroundSpan) =>
    u >= start &&
    u <= end &&
    (routeBranch === undefined || routeBranch === branch);
  if (bridge.some(includes)) return "bridge";
  if (enclosed.some(includes)) return "enclosed";
  return "ground";
}
