import type { Track } from "./track.ts";
import { assertKnownEnvironment } from "./new-course-recipes.ts";

export function finishStandSpecs(track: Track) {
  assertKnownEnvironment(track);
  const [start, end] = track.config.sections.finishStraight;
  const sections = Math.ceil(((end - start) * track.length) / 48);
  const span = ((end - start) * track.length) / sections;
  const stands = [];
  for (let i = 0; i < sections; i++)
    for (const side of [-1, 1]) {
      stands.push({
        u: (start + ((i + 0.5) * (end - start)) / sections) % 1,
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
