export async function initializeCourseDrive(options) {
  const {
    course,
    craft,
    speedClass,
    branch,
    seedAt,
    start,
    end,
    marks,
    clipStart,
    fps,
    viewport,
    view,
    quality,
    gpu,
    startSpeed,
    stallSeconds,
    grid,
  } = options;
  const source = await (await fetch("/src/world.ts")).text();
  const threeURL = source.match(/from\s+["']([^"']*\/three\.js[^"']*)["']/)[1];
  const [
    THREE,
    { World },
    { Race, CRAFT, SPEED_CLASSES },
    { HOVER, GATES },
    { TRACKS, TRACK_INDEX, makeTrack },
    { playerPilot },
    { noctilucentLightingPlan },
  ] = await Promise.all([
    import(threeURL),
    import("/src/world.ts"),
    import("/src/race.ts"),
    import("/src/race-rules.ts"),
    import("/src/track.ts"),
    import("/tests/helpers/player-pilot.js"),
    import("/src/noctilucent-lighting.ts"),
  ]);

  function namedIndex(label, value, entries, aliases = {}) {
    const name = value.toUpperCase();
    const index = /^\d+$/.test(name)
      ? Number(name)
      : (aliases[name] ??
        entries.findIndex((spec) =>
          [spec.name, spec.id, spec.team].some(
            (id) => id?.toUpperCase() === name,
          ),
        ));
    if (!entries[index]) throw Error(`Unknown ${label}: ${value}`);
    return index;
  }

  const trackIndex = namedIndex("course", course, TRACKS, TRACK_INDEX);
  const craftIndex = namedIndex("craft", craft, CRAFT);
  const classIndex = namedIndex("class", speedClass, SPEED_CLASSES);
  const track = makeTrack(trackIndex);
  const assets = new Set();
  const loaded = new Promise((resolve, reject) => {
    THREE.DefaultLoadingManager.onLoad = resolve;
    THREE.DefaultLoadingManager.onProgress = (url) => assets.add(url);
    THREE.DefaultLoadingManager.onError = (url) =>
      reject(Error(`Texture failed: ${url}`));
  });

  const canvas = document.querySelector("canvas");
  const world = new World(canvas);
  world.quality = quality;
  world.resize();
  world.setView(view === "cockpit" ? "first-person" : view);
  world.build(track);
  const race = new Race(
    track,
    craftIndex,
    "trial",
    classIndex,
    world.environment.terrain.simulation,
  );
  world.setupRacers(race, CRAFT);
  const player = race.player;
  const [splitStart, splitEnd] = track.config.split;
  const pilotBranch = branch || -1;
  if (!grid) {
    if (track.gap(seedAt))
      throw Error(
        "Seed is over a deck gap; set SEED_AT to a supported approach",
      );
    const s = seedAt * track.length;
    const initialBranch =
      seedAt > splitStart && seedAt < splitEnd ? pilotBranch : 0;
    const frame = track.frame(s, initialBranch);
    const maxInitialSpeed = CRAFT[craftIndex].speed * race.classSpec.pace;
    race.countdown = 0;
    player.s = player.contactS = s;
    player.branch = initialBranch;
    player.gate = Math.max(
      1,
      Math.floor(((s - track.finishS) / track.length) * GATES) + 1,
    );
    player.checkpoint = { s, branch: initialBranch, gate: player.gate };
    player.position.copy(frame.p).addScaledVector(frame.up, HOVER);
    player.yaw = Math.atan2(frame.tangent.x, frame.tangent.z);
    player.pitch = -Math.asin(frame.tangent.y);
    player.speed =
      startSpeed ?? Math.min(145 * race.classSpec.pace, maxInitialSpeed);
    if (player.speed > maxInitialSpeed)
      throw Error(`START_SPEED exceeds nominal limit ${maxInitialSpeed}`);
    player.velocity.copy(frame.tangent).multiplyScalar(player.speed);
  }
  const initialProgress = player.contactS / track.length;
  const initialBranch = player.branch;
  const gridCountdown = race.countdown;
  const markPlan = marks
    .map((mark) => ({
      mark,
      target: grid && mark < initialProgress ? mark + 1 : mark,
    }))
    .sort((a, b) => a.target - b.target);
  const lapLine = 1 + track.finishS / track.length;
  const lateMark = grid && markPlan.find(({ target }) => target > lapLine);
  if (lateMark)
    throw Error(
      `Mark ${lateMark.mark} is beyond the first lap line at ${lapLine}`,
    );

  await loaded;
  for (const asset of ["/art/craft-league-atlas.png", "/art/craft-exhaust.png"])
    if (!assets.has(asset))
      throw Error(`Missing warmed craft texture ${asset}`);

  const projectors = noctilucentLightingPlan(track).flatMap((mount) =>
    mount.heads.map((head, index) => ({ mount, head, index })),
  );
  const renderer = world.renderer;
  const render = renderer.render.bind(renderer);
  let gpuDraw = true,
    gpuDraws = 0,
    worldDraws = 0,
    steps = 0;
  let nextMark = 0,
    clipFrame = 0,
    firstClipDraw = null;
  let bestProgress = initialProgress,
    bestStep = 0,
    lastInput = null;
  let minShield = player.shield,
    wallTicks = 0,
    midpoint = null,
    launchStep = null;
  const inside = { "-1": 0, 0: 0, 1: 0 },
    outside = { "-1": 0, 0: 0, 1: 0 };
  const bytes = new DataView(new ArrayBuffer(8));
  let physicsTrace = 2166136261,
    inputTrace = 2166136261,
    cameraTrace = 2166136261;
  function digest(hash, values) {
    for (const value of values) {
      bytes.setFloat64(0, Number(value), true);
      hash = Math.imul(hash ^ bytes.getUint32(0, true), 16777619);
      hash = Math.imul(hash ^ bytes.getUint32(4, true), 16777619);
    }
    return hash >>> 0;
  }
  function tracePhysics() {
    inputTrace = digest(inputTrace, [
      lastInput.throttle,
      lastInput.steer,
      lastInput.airLeft,
      lastInput.airRight,
      lastInput.pitch,
      lastInput.launchIntent ?? false,
    ]);
    physicsTrace = digest(physicsTrace, [
      player.contactS,
      player.s,
      player.gate,
      player.lap,
      player.shield,
      player.speed,
      player.branch,
      player.grounded,
      player.recoveredThisStep ?? false,
      player.eliminated,
      player.position.x,
      player.position.y,
      player.position.z,
      player.velocity.x,
      player.velocity.y,
      player.velocity.z,
      player.yaw,
      player.pitch,
      player.boost,
      player.surge,
      player.x,
      player.wallTouched ?? false,
      race.countdown,
    ]);
  }
  const events = [];
  const pending = [];
  let burstSeed = 120158;
  function burstRandom() {
    burstSeed = (Math.imul(burstSeed, 1664525) + 1013904223) >>> 0;
    return burstSeed / 4294967296;
  }
  function burst({ kind, text }) {
    const random = Math.random;
    Math.random = burstRandom;
    try {
      world.burst(player, kind, text);
    } finally {
      Math.random = random;
    }
  }
  renderer.render = (...args) => {
    if (!gpuDraw) return;
    gpuDraws++;
    render(...args);
  };
  function draw(delta, submit) {
    gpuDraw = submit || gpu === "all";
    world.draw(race, delta);
    worldDraws++;
    const c = world.camera;
    cameraTrace = digest(cameraTrace, [
      ...c.position.toArray(),
      ...c.quaternion.toArray(),
      c.fov,
      c.aspect,
    ]);
  }

  function uniformValue(value) {
    if (
      value === null ||
      ["number", "boolean", "string"].includes(typeof value)
    )
      return value;
    if (Array.isArray(value) || ArrayBuffer.isView(value))
      return Array.from(value, uniformValue);
    if (value?.isColor) return [value.r, value.g, value.b];
    if (value?.isTexture)
      return value.image?.src ? new URL(value.image.src).pathname : value.name;
    return value?.toArray?.();
  }

  function lightingTelemetry() {
    const ship = world.ships[player.id];
    const materials = new Map();
    ship.traverse((object) => {
      if (!object.isMesh) return;
      for (const material of Array.isArray(object.material)
        ? object.material
        : [object.material]) {
        if (materials.has(material)) continue;
        const properties = renderer.properties.get(material);
        const shaderFields =
          /light|project|wash|emissive|diffuse|specular|paint|livery|hull|tint/i;
        const uniforms = Object.fromEntries(
          Object.entries(material.uniforms ?? {}).map(([key, { value }]) => [
            key,
            uniformValue(value),
          ]),
        );
        const linkedUniforms = Object.fromEntries(
          Object.entries(properties.uniforms ?? {})
            .filter(([name]) => shaderFields.test(name))
            .map(([name, { value }]) => [name, uniformValue(value)]),
        );
        materials.set(material, {
          mesh: object.name,
          type: material.type,
          name: material.name,
          color: material.color?.toArray(),
          emissive: material.emissive?.toArray(),
          emissiveIntensity: material.emissiveIntensity,
          specular: material.specular?.toArray(),
          shininess: material.shininess,
          roughness: material.roughness,
          metalness: material.metalness,
          map: material.map?.image?.src
            ? new URL(material.map.image.src).pathname
            : undefined,
          customUniforms: uniforms,
          linkedUniforms,
          lightingUniformNames: properties.currentProgram
            ?.getUniforms?.()
            .seq.map(({ id }) => id)
            .filter((name) => shaderFields.test(name)),
        });
      }
    });
    const deck = track.frame(player.contactS, player.branch).p;
    const wash = world.lighting.projectorWash;
    const sampleWash = (point) =>
      wash?.(point, new THREE.Color(0))?.toArray() ?? null;
    const nearest = projectors
      .map(({ mount, head, index }) => ({
        district: mount.district,
        branch: mount.branch,
        head: index,
        progress: head.center / track.length,
        distance: head.aimPoint.distanceTo(player.position),
        aim: head.aimPoint.toArray(),
        apex: head.apex.toArray(),
        color: mount.tint.toArray(),
        width: head.width,
        length: head.length,
        haze: head.haze,
      }))
      .sort((a, b) => a.distance - b.distance)[0];
    return {
      nearest,
      projectorWash: {
        hull: sampleWash(player.position),
        deck: sampleWash(deck),
      },
      shipVisible: ship.visible,
      materials: [...materials.values()],
    };
  }

  function telemetry() {
    const { camera } = world;
    const { calls, triangles, lines, points } = renderer.info.render;
    return {
      progress: player.contactS / track.length,
      station: player.contactS,
      raceStation: player.s,
      gate: player.gate,
      lap: player.lap,
      steps,
      raceTime: race.time,
      sceneTime: world.time,
      input: lastInput,
      position: player.position.toArray(),
      velocity: player.velocity.toArray(),
      yaw: player.yaw,
      pitch: player.pitch,
      lateral: player.x,
      speed: player.speed,
      branch: player.branch,
      contactBranch: player.contactBranch ?? null,
      shield: player.shield,
      grounded: player.grounded,
      deckGap: track.gap(player.contactS / track.length),
      camera: {
        position: camera.position.toArray(),
        quaternion: camera.quaternion.toArray(),
        fov: camera.fov,
        aspect: camera.aspect,
      },
      countdown: race.countdown,
      worldDraws,
      gpuDraws,
      render: { calls, triangles, lines, points },
      trace: { input: inputTrace, physics: physicsTrace, camera: cameraTrace },
      route: {
        requestedBranch: branch,
        pilotBranch,
        inside: { ...inside },
        outside: { ...outside },
        midpoint,
        minShield,
        wallTicks,
        launchStep,
        recovered: Boolean(player.recoveredThisStep),
        eliminated: player.eliminated,
        lapTimes: [...race.laps],
      },
      ...(track.config.name === "NOCTILUCENT"
        ? { lighting: lightingTelemetry() }
        : {}),
    };
  }

  function sample() {
    const u = player.contactS / track.length;
    const attained = [];
    while (
      nextMark < markPlan.length &&
      markPlan[nextMark].target <= u + Number.EPSILON
    )
      attained.push(markPlan[nextMark++]);
    const special =
      grid && steps === 0 ? "grid" : grid && player.lap >= 2 ? "lap-2" : null;
    const renderFrame = steps / 2;
    if (
      fps &&
      firstClipDraw === null &&
      (grid ? race.countdown === 0 : u >= clipStart - Number.EPSILON)
    )
      firstClipDraw = renderFrame;
    const clip =
      fps &&
      firstClipDraw !== null &&
      (renderFrame - firstClipDraw) * fps >= clipFrame * 60;
    return {
      attained,
      special,
      clipFrame: clip ? clipFrame++ : null,
      done: grid ? special === "lap-2" : nextMark === markPlan.length,
    };
  }

  function output(sample, error = null) {
    const capture =
      sample.attained.length || sample.special || sample.clipFrame !== null;
    return {
      ...sample,
      error,
      row: telemetry(),
      events: events.splice(0),
      png: capture ? canvas.toDataURL("image/png").split(",")[1] : null,
    };
  }

  const first = sample();
  draw(0, true);
  window.advanceCourseDrive = () => {
    for (let work = 0; work < 240; work++) {
      const wasGrounded = player.grounded;
      const previousBranch = player.branch;
      lastInput = playerPilot(track, player, pilotBranch, classIndex);
      race.update(1 / 120, lastInput);
      steps++;
      tracePhysics();
      const progress = player.contactS / track.length;
      const eventState = {
        steps,
        progress,
        branch: player.branch,
        shield: player.shield,
        speed: player.speed,
      };
      minShield = Math.min(minShield, player.shield);
      if (player.wallTouched) wallTicks++;
      if (race.countdown === 0) {
        launchStep ??= steps;
        const u = ((progress % 1) + 1) % 1;
        const within = u > splitStart && u < splitEnd;
        (within ? inside : outside)[player.branch]++;
        if (within && !midpoint && u >= (splitStart + splitEnd) / 2)
          midpoint = eventState;
      }
      if (player.grounded !== wasGrounded)
        events.push({
          ...eventState,
          kind: player.grounded ? "landing" : "takeoff",
        });
      if (player.branch !== previousBranch)
        events.push({ ...eventState, kind: "branch", previousBranch });
      for (const event of race.events)
        events.push({ ...eventState, kind: "race-event", event: { ...event } });
      pending.push(...race.events.splice(0));
      if (progress > bestProgress || race.countdown > 0) {
        bestProgress = progress;
        bestStep = steps;
      }
      if (!grid && progress >= 1)
        return {
          attained: [],
          clipFrame: null,
          done: false,
          error: "Lap wrapped before the final render sample",
          row: telemetry(),
          events: events.splice(0),
          png: null,
        };
      const error =
        player.recoveredThisStep || player.eliminated
          ? "Player recovery or elimination"
          : steps - bestStep > stallSeconds * 120
            ? "No forward progress"
            : grid && progress >= lapLine + 1 / GATES && player.lap < 2
              ? "Passed the lap line without the ordered gates"
              : null;
      if (steps % 2 !== 0 && !error) continue;
      for (const event of pending.splice(0))
        if (["hit", "scrape", "land"].includes(event.kind)) burst(event);
      const frame = sample();
      draw(
        steps % 2 === 0 ? 1 / 60 : 1 / 120,
        frame.attained.length > 0 ||
          frame.special ||
          frame.clipFrame !== null ||
          error,
      );
      if (
        error ||
        frame.attained.length ||
        frame.special ||
        frame.clipFrame !== null
      )
        return output(frame, error);
    }
    return {
      events: events.splice(0),
      progress: player.contactS / track.length,
      steps,
    };
  };

  return {
    setup: {
      courseKey: Object.keys(TRACK_INDEX).find(
        (key) => TRACK_INDEX[key] === trackIndex,
      ),
      course: track.config.name,
      trackIndex,
      trackLength: track.length,
      finishStation: track.finishS,
      seedAt,
      start,
      end,
      initialProgress,
      gridCountdown,
      lapLine,
      finishGate: GATES + 1,
      split: [splitStart, splitEnd],
      markPlan,
      requestedBranch: branch,
      pilotBranch,
      initialBranch,
      craft: CRAFT[craftIndex],
      craftIndex,
      speedClass: race.classSpec,
      classIndex,
      viewport,
      canvas: [canvas.width, canvas.height],
      loadedTextures: [...assets].sort(),
    },
    first: output(first),
  };
}
