export function observeDriveFrame() {
  const frames = window.qaDriveClock.advance(2);
  const resultRecords =
    frames.at(-1).state === "results"
      ? localStorage.getItem("nv-records")
      : null;
  return {
    frames,
    usedHeap: performance.memory?.usedJSHeapSize,
    resultRecords,
  };
}

export function installDriveClock() {
  const request = window.requestAnimationFrame.bind(window);
  const cancel = window.cancelAnimationFrame.bind(window);
  const pending = new Map();
  let id = 0;
  let interval;
  let timestamp = 0;
  let nativeOffset = 0;
  let resuming = false;

  function schedule(key, frame) {
    frame.native = request((now) => {
      pending.delete(key);
      if (resuming) {
        nativeOffset = timestamp - now;
        resuming = false;
      }
      timestamp = now + nativeOffset;
      frame.callback(timestamp);
    });
  }

  window.requestAnimationFrame = (callback) => {
    const key = ++id;
    const frame = { callback };
    pending.set(key, frame);
    if (interval === undefined) schedule(key, frame);
    return key;
  };
  window.cancelAnimationFrame = (key) => {
    const frame = pending.get(key);
    if (frame?.native !== undefined) cancel(frame.native);
    pending.delete(key);
  };

  window.qaDriveClock = {
    takeControl(step) {
      interval = step;
      for (const frame of pending.values()) cancel(frame.native);
    },
    advance(frames) {
      const samples = [];
      for (let i = 0; i < frames; i++) {
        timestamp += interval;
        for (const [key, frame] of [...pending])
          if (pending.delete(key)) frame.callback(timestamp);
        const telemetry = window.nullVector.telemetry;
        samples.push({ ...telemetry, frameTimestamp: timestamp });
        if (telemetry.state === "results") break;
      }
      return samples;
    },
    resume() {
      interval = undefined;
      resuming = true;
      for (const [key, frame] of pending) schedule(key, frame);
    },
  };
}
