import type { Track } from "./track.ts";

/** Walk real deck metres, including ramp slope, without crossing the missing deck. */
export function offsetAlongDeck(track: Track, station: number, metres: number) {
  let remaining = Math.abs(metres);
  const direction = Math.sign(metres);
  while (remaining > 0) {
    const next = station + direction * 2;
    const distance = track.frame(station).p.distanceTo(track.frame(next).p);
    if (distance >= remaining)
      return station + (direction * 2 * remaining) / distance;
    station = next;
    remaining -= distance;
  }
  return station;
}

export function getJumpMarkingLayout(track: Track) {
  if (track.config.jump === null) return [];
  const launch = track.config.jump * track.length - 0.000001;
  const landing =
    (track.config.jump + track.config.gapLength!) * track.length + 0.000001;
  return [
    {
      kind: "approach",
      start: offsetAlongDeck(track, launch, -80),
      end: launch,
    },
    {
      kind: "landing",
      start: landing,
      end: offsetAlongDeck(track, landing, 44),
    },
  ];
}
