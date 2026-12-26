export function localRecordKey(
  layoutId: string,
  craft: number,
  mode: string,
  speedClass: { id: string; pace: number },
  laps: number,
) {
  // Vesper's trophies and class unlocks belong to the venue, but lap times belong to the route.
  const route =
    layoutId === "vesper-1-finish-end" ? "vesper-2-finish-end" : layoutId;
  return `${route}-${craft}-${mode}-${speedClass.id}-${laps}laps-pace${speedClass.pace}`;
}
