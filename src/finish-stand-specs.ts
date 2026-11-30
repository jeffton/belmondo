import { mod, type Track } from "./track.ts";
import { assertKnownEnvironment } from "./new-course-recipes.ts";

export function finishStandSpecs(track: Track) {
  assertKnownEnvironment(track);
  const start = track.finishVenueStartS;
  const length = track.finishS - start;
  const sections = Math.ceil(length / 48);
  const span = length / sections;
  const stands = [];
  for (let i = 0; i < sections; i++)
    for (const side of [-1, 1]) {
      stands.push({
        u: mod(start + (i + 0.5) * span, track.length) / track.length,
        side,
        width: side < 0 ? 22 : 24,
        length: span - 3,
        shoulder: 9,
        spectator: true,
        section: i,
      });
    }
  return stands;
}
