const RECORD_ROUTE_REVISION = "short-run-ins-v1";

export function localRecordKey(
  layoutId: string,
  craft: number,
  mode: string,
  speedClass: { id: string; pace: number },
  laps: number,
) {
  return `${layoutId}-${craft}-${mode}-${speedClass.id}-${laps}laps-pace${speedClass.pace}-${RECORD_ROUTE_REVISION}`;
}
