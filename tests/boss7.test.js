import { test } from "node:test";
import assert from "node:assert/strict";
import { RunnerModel, EnemyKind } from "../site/runner-model-boss7.js";

const DT = 0.05;
const BOSS_AT = 450;

function tickN(m, n, dt = DT) {
  for (let i = 0; i < n; i++) m.tick(dt);
}

function freshBoss(seed = 7) {
  const m = new RunnerModel();
  m.reset(seed);
  m.start();
  m._startBossFight();
  return m;
}

function toLane(m, lane) {
  while (m.lane > lane) m.move(-1);
  while (m.lane < lane) m.move(1);
}

// Auto-controller for a full real-tick kill: stomp supply mice, hold
// center+slide through the swipe, leave the locked lane for the charge,
// jump charged through the stagger.
function control(m) {
  const b = m.boss;
  if (!b) return;
  if (b.phase === "supply" || b.phase === "arrive") {
    toLane(m, 1);
    const mouse = m.enemies.some(
      (e) => !e.resolved && e.kind === EnemyKind.Mouse && e.z < 10 && e.z > -1,
    );
    if (mouse && m.jumpRemaining <= 0) m.jump();
  } else if (b.phase === "sideTell" || b.phase === "sideAttack") {
    toLane(m, 1);
    m.slide();
  } else if (b.phase === "rearTell" || b.phase === "rearAttack") {
    const hit = Array.isArray(b.attackLanes) ? b.attackLanes : [b.attackLane];
    toLane(m, [0, 1, 2].find((l) => !hit.includes(l)));
  } else if (b.phase === "stagger") {
    toLane(m, 1);
    if (m.jumpRemaining <= 0) m.jump();
  } else {
    toLane(m, 1);
  }
}

test("sideAttack hits at 0.3s unless center+slide; boss faces rabbit", () => {
  for (let lane = 0; lane < 3; lane++) {
    for (const action of ["stand", "jump", "slide"]) {
      const m = freshBoss(lane * 10 + action.length);
      m.lane = lane;
      if (action === "jump") m.jump();
      if (action === "slide") m.slide();
      m._enterBossPhase("sideAttack");
      tickN(m, 8); // 0.4s: past the 0.3s hit, still inside the 0.65s swipe
      const safe = lane === 1 && action === "slide";
      assert.equal(m.health, safe ? 3 : 2, `lane ${lane} ${action}`);
    }
  }
  // Facing fix: rabbit worldZ 0 minus wolf worldZ (-b.z) gives +b.z.
  const m = freshBoss(3);
  m.lane = 1;
  m._enterBossPhase("sideAttack");
  tickN(m, 2);
  const b = m.boss;
  const px = (m.lane - 1) * 2.8;
  assert.ok(
    Math.abs(b.yaw - Math.atan2(px - b.x, b.z)) < 1e-9,
    `yaw ${b.yaw} faces rabbit`,
  );
});

test("rearTell locks TWO lanes behind; safe lane evades, either hit lane damages", () => {
  const cases = [
    { side: 1, lane: 0, lanes: [0, 1] },
    { side: 1, lane: 1, lanes: [1, 2] },
    { side: 1, lane: 2, lanes: [2, 1] },
    { side: -1, lane: 0, lanes: [0, 1] },
    { side: -1, lane: 1, lanes: [1, 0] },
    { side: -1, lane: 2, lanes: [2, 1] },
  ];
  for (const c of cases) {
    const m = freshBoss(11);
    m.boss.side = c.side;
    m.lane = c.lane;
    m._enterBossPhase("rearTell");
    assert.deepEqual(m.boss.attackLanes, c.lanes, `side ${c.side} lane ${c.lane}`);
    assert.equal(m.boss.attackLane, c.lane);
    m.tick(DT);
    assert.ok(m.boss.z < 0, "boss waits behind the player");
  }

  // Stay in EACH hit lane: damage, no stagger, fight loops.
  for (const stay of [1, 2]) {
    const m = freshBoss(12);
    m.boss.side = 1;
    m.lane = 1;
    m._enterBossPhase("rearTell");
    assert.deepEqual(m.boss.attackLanes, [1, 2]);
    m.lane = stay;
    tickN(m, 55);
    assert.equal(m.health, 2, `staying in lane ${stay} is hit`);
    assert.notEqual(m.boss.phase, "stagger");
  }

  // The one remaining lane evades and opens the stagger.
  const m = freshBoss(11);
  m.boss.side = 1;
  m.lane = 0;
  m._enterBossPhase("rearTell");
  assert.deepEqual(m.boss.attackLanes, [0, 1]);
  tickN(m, 10);
  m.lane = 2;
  assert.deepEqual(m.boss.attackLanes, [0, 1], "locked lanes hold after player moves");
  tickN(m, 24);
  const b = m.boss;
  const p0 = Math.min(1, b.phaseTime / b.phaseDuration);
  const pos = m._rearPoint(p0);
  const ahead = m._rearPoint(Math.min(1, p0 + 0.02));
  assert.ok(
    Math.abs(b.yaw - Math.atan2(ahead.x - pos.x, pos.z - ahead.z)) < 1e-9,
    `tangent yaw ${b.yaw}`,
  );
  tickN(m, 20);
  assert.equal(m.health, 3);
  assert.equal(m.boss.phase, "stagger");

  // Center + slide does NOT evade a rear charge covering the centre.
  const m2 = freshBoss(13);
  m2.boss.side = -1;
  m2.lane = 1;
  m2._enterBossPhase("rearTell");
  assert.deepEqual(m2.boss.attackLanes, [1, 0]);
  m2.slide();
  tickN(m2, 55);
  assert.equal(m2.health, 2);
});

test("supply: wolf runs ahead weaving across the front, mice stream from beside it", () => {
  const m = freshBoss(41);
  const side = m.boss.side;
  m.lane = 1;
  m.invulnerable = 1000; // observation only: supply mice would otherwise hit
  m.boss.x = 0; // stagger-like centre position before supply
  m.boss.z = 3.3;
  m._enterBossPhase("supply");
  m.tick(DT);
  const expectedYaw = Math.atan2(side * 2.8 - 0, -(11 - 3.3));
  assert.ok(
    Math.abs(m.boss.yaw - expectedYaw) < 1e-9,
    `entry yaw ${m.boss.yaw} faces travel direction ${expectedYaw}`,
  );
  const zs = [];
  const xs = [];
  let sawMouse = false;
  for (let i = 0; i < 160; i++) {
    m.tick(DT);
    if (m.enemies.some((e) => e.kind === EnemyKind.Mouse && e.bossSupply)) sawMouse = true;
    if (!m.boss || m.boss.phase !== "supply") break;
    if (m.boss.phaseTime > 0.65) {
      zs.push(m.boss.z);
      xs.push(Math.abs(m.boss.x));
    }
  }
  assert.ok(zs.length > 120, `patrol sampled ${zs.length} ticks`);
  const range = Math.max(...zs) - Math.min(...zs);
  assert.ok(range > 2, `wolf z patrols instead of standing still (range ${range})`);
  assert.ok(Math.min(...xs) > 1.4, "wolf weaves across the front on its side");
  assert.ok(Math.min(...zs) > 8.5 && Math.max(...zs) < 13.5, "wolf runs ahead of the rabbit");
  assert.ok(sawMouse, "supply mice streamed out beside the wolf");
});

test("stagger: charged center jump hits; weak or off-lane lets fight persist", () => {
  // Charged center jump: damage, hp 3 -> 2.
  let m = freshBoss(21);
  m.lane = 1;
  m.charge = 100;
  m._enterBossPhase("stagger");
  m.jump();
  tickN(m, 15); // past the 0.65s vulnerable point
  assert.equal(m.boss.hp, 2);

  // Uncharged jump: no damage, loops back to supply/sideTell.
  m = freshBoss(22);
  m.lane = 1;
  m.charge = 0;
  m._enterBossPhase("stagger");
  m.jump();
  tickN(m, 65);
  assert.equal(m.boss.hp, 3);
  assert.ok(["supply", "sideTell"].includes(m.boss.phase));

  // Charged but off-center: miss, fight persists.
  m = freshBoss(23);
  m.lane = 0;
  m.charge = 100;
  m._enterBossPhase("stagger");
  m.jump();
  tickN(m, 65);
  assert.equal(m.boss.hp, 3);
  assert.ok(m.boss !== null);
});

test("real-tick auto-controller kills 3hp; distance held at 450 then resumes", () => {
  const m = new RunnerModel();
  m.reset(99);
  m.start();
  m.distance = BOSS_AT - 1; // trigger the fight on a real tick
  m._nextSpawnAt = 1e9; // no normal backlog at the threshold
  let held = true;
  let ticks = 0;
  while (m.boss !== null || m._bossCount === 0) {
    control(m);
    m.tick(1 / 60); // actual 60Hz ticks for the full kill
    if (m.boss) held = held && m.distance === BOSS_AT;
    if (++ticks > 18000) break;
  }
  assert.equal(m.boss, null);
  assert.equal(m._bossCount, 1);
  assert.equal(m.wolves, 1);
  assert.equal(m.health, 3);
  assert.ok(held, "metric distance pinned at 450 for the whole fight");
  const d0 = m.distance;
  tickN(m, 20);
  assert.ok(m.distance > d0, "distance resumes after the kill");
});

test("pause freezes the boss fight exactly", () => {
  const m = freshBoss(31);
  m._enterBossPhase("sideTell");
  tickN(m, 5);
  const snap = JSON.stringify({
    d: m.distance, t: m.travelDistance, e: m.elapsed, h: m.health,
    c: m.charge, l: m.lane, j: m.jumpRemaining, s: m.slideRemaining,
    en: m.enemies, b: m.boss,
  });
  m.running = false;
  tickN(m, 40);
  assert.equal(
    JSON.stringify({
      d: m.distance, t: m.travelDistance, e: m.elapsed, h: m.health,
      c: m.charge, l: m.lane, j: m.jumpRemaining, s: m.slideRemaining,
      en: m.enemies, b: m.boss,
    }),
    snap,
  );
  m.start();
  m.tick(DT);
  assert.ok(m.elapsed > JSON.parse(snap).e);
});

test("hawks span two adjacent lanes; same seed and inputs replay identically", () => {
  const m = new RunnerModel();
  m.reset(5);
  const hawks = [];
  for (let i = 0; i < 200; i++) {
    const before = m.enemies.length;
    m._spawnSingle();
    for (const e of m.enemies.slice(before)) {
      if (e.kind === EnemyKind.Hawk) hawks.push(e.lanes ?? [e.lane]);
    }
  }
  assert.ok(hawks.length > 0);
  for (const lanes of hawks) {
    assert.equal(lanes.length, 2);
    assert.equal(Math.abs(lanes[0] - lanes[1]), 1);
    assert.ok(lanes[0] >= 0 && lanes[1] <= 2);
  }

  const run = (seed) => {
    const k = new RunnerModel();
    k.reset(seed);
    k.start();
    k.distance = BOSS_AT - 1;
    k._nextSpawnAt = 1e9;
    for (let i = 0; i < 400; i++) {
      control(k);
      k.tick(DT);
    }
    return JSON.stringify({
      h: k.health, c: k.charge, d: k.distance, w: k.wolves,
      b: k.boss && { hp: k.boss.hp, ph: k.boss.phase, x: k.boss.x, z: k.boss.z },
      en: k.enemies.map((e) => [e.kind, e.lane, e.z]),
    });
  };
  assert.equal(run(77), run(77));
});

test("hawk collision matrix: lower 0/1 x lane 0/1/2 x stand/jump/slide", () => {
  for (const lower of [0, 1]) {
    for (let lane = 0; lane < 3; lane++) {
      for (const action of ["stand", "jump", "slide"]) {
        const m = new RunnerModel();
        m.reset(1000 + lower * 100 + lane * 10 + action.length);
        m.start();
        m._nextSpawnAt = 1e9;
        m.lane = lane;
        if (action === "jump") m.jump();
        if (action === "slide") m.slide();
        const affected = [lower, lower + 1];
        m.enemies.push({
          id: 9000 + lower * 10 + lane,
          lane: lower,
          lanes: [...affected],
          side: 1,
          kind: EnemyKind.Hawk,
          z: 0.1,
          resolved: false,
          evaded: false,
        });
        m.tick(1 / 60);
        const inLane = affected.includes(lane);
        const safe = !inLane || action === "slide";
        assert.equal(m.health, safe ? 3 : 2, `lower ${lower} lane ${lane} ${action}`);
      }
    }
  }
});

test("no auto-exit: idle boss holds hp3, distance 450, bounded arrays", () => {
  const m = new RunnerModel();
  m.reset(55);
  m.start();
  m.distance = BOSS_AT - 1; // trigger the fight on a real tick
  m._nextSpawnAt = 1e9; // no normal backlog at the threshold
  m.invulnerable = 1000; // observation only: hits cannot kill the observer
  tickN(m, 2);
  assert.ok(m.boss !== null, "boss triggered naturally");
  const t0 = m.travelDistance;
  const RT = 1 / 60;
  for (let i = 0; i < 1800; i++) m.tick(RT); // 30s without attacking
  assert.equal(m.boss.hp, 3);
  assert.equal(m.wolves, 0);
  assert.equal(m.distance, BOSS_AT);
  assert.ok(m.travelDistance > t0, "scenery odometer keeps advancing");
  assert.ok(m.enemies.length <= 12, `encounter array bounded, got ${m.enemies.length}`);
  assert.ok(m._nextSpawnAt > BOSS_AT, "no spawn backlog inside the fight");
});

test("speed keeps climbing with distance and wolves; gap seconds shrink", () => {
  const m = new RunnerModel();
  m.reset(3);
  m.start();
  assert.equal(m._speedFor(0, 0), 12);
  assert.ok(m._speedFor(450, 0) > m._speedFor(0, 0), "faster by first boss");
  assert.ok(m._speedFor(1800, 3) > m._speedFor(900, 0), "keeps climbing");
  assert.ok(m._speedFor(4950, 10) > m._speedFor(2700, 5), "no plateau at 4950 approach");
  assert.equal(m._speedFor(4950, 10), 36);
  assert.equal(m._speedFor(99999, 99), 36);
  m.distance = 4950;
  m.wolves = 10;
  m.tick(1 / 60);
  assert.equal(m.speed, 36, "live speed at 4950m with 10 wolves");
  assert.ok(m._speedFor(0, 0) < m._speedFor(0, 5), "wolf kills also raise speed");

  const fresh = (wolves, speed) => {
    const k = new RunnerModel();
    k.reset(4);
    k.start();
    k.wolves = wolves;
    k.speed = speed;
    return k;
  };
  assert.equal(fresh(0, 12)._spawnGap(), 48, "opening gap unchanged");
  const g9 = fresh(9, 36)._spawnGap();
  assert.ok(g9 / 36 <= 1.05 + 1e-9, `9 wolves: gap seconds ${g9 / 36} at the 1.05s tier`);
  const g20 = fresh(20, 36)._spawnGap();
  assert.ok(g20 / 36 < g9 / 36, "gap seconds keep shrinking past 9 wolves");
  assert.ok(fresh(20, 36)._spawnGap() >= 26, "metre floor respected");
});

test("pairs only after 3 wolves, always leave a safe lane", () => {
  const countPairs = (seed, wolves) => {
    const m = new RunnerModel();
    m.reset(seed);
    m.start();
    m._introIndex = 99; // post-intro spawns only
    m.wolves = wolves;
    let pairs = 0;
    for (let i = 0; i < 600; i++) {
      const before = m.enemies.length;
      m._spawnSingle();
      const added = m.enemies.slice(before);
      // Human wave is arrow(z35)+human(z60); pairs share SpawnZ.
      if (added.length === 2 && added.every((a) => a.z === 60)) {
        pairs++;
        const union = new Set(added.flatMap((a) => m._coveredLanes(a)));
        assert.ok(union.size <= 2, `pair leaves a safe lane: ${[...union]}`);
        assert.notEqual(added[0].lane, added[1].lane);
      }
    }
    return pairs;
  };
  assert.equal(countPairs(1234, 0), 0, "no pairs before 3 wolves");
  assert.equal(countPairs(1234, 2), 0, "no pairs at 2 wolves");
  assert.ok(countPairs(1234, 3) > 20, "pairs appear after 3 wolves");
  assert.ok(countPairs(777, 8) > 20, "pairs keep spawning later");
});

test("mouse contact without jumping damages; jumping stomps; other lane safe", () => {
  const run = (lane, action) => {
    const m = new RunnerModel();
    m.reset(2024);
    m.start();
    m._nextSpawnAt = 1e9;
    m.lane = lane;
    if (action === "jump") m.jump();
    if (action === "slide") m.slide();
    m.enemies.push({
      id: 7001,
      lane: 1,
      side: 0,
      kind: EnemyKind.Mouse,
      z: 0.1,
      resolved: false,
      evaded: false,
    });
    m.tick(1 / 60);
    return m;
  };
  const bumped = run(1, "stand");
  assert.equal(bumped.health, 2, "standing into a mouse hurts");
  assert.equal(bumped.mice, 0);
  const slid = run(1, "slide");
  assert.equal(slid.health, 2, "sliding into a mouse also hurts");
  const stomped = run(1, "jump");
  assert.equal(stomped.health, 3, "jumping stomps safely");
  assert.equal(stomped.mice, 1);
  assert.equal(stomped.charge, 25);
  const aside = run(0, "stand");
  assert.equal(aside.health, 3, "mouse in another lane is harmless");
  assert.equal(aside.mice, 0);
});

test("human is sword-only: no arrows spawn anywhere", () => {
  const m = new RunnerModel();
  m.reset(99);
  m.start();
  m._spawnHumanWave(1);
  assert.equal(m.enemies.length, 1, "human wave is a single melee human");
  assert.equal(m.enemies[0].kind, EnemyKind.Human);

  const kinds = new Set();
  const m2 = new RunnerModel();
  m2.reset(1234);
  m2.start();
  m2._introIndex = 99;
  for (let i = 0; i < 800; i++) {
    const before = m2.enemies.length;
    m2._spawnSingle();
    for (const e of m2.enemies.slice(before)) kinds.add(e.kind);
  }
  assert.ok(!kinds.has(EnemyKind.Arrow), `no arrows spawned, got ${[...kinds]}`);
  assert.ok(kinds.has(EnemyKind.Human), "humans still spawn");
});

test("damage window opening emits one clear vulnerable event", () => {
  const m = freshBoss(31);
  const events = [];
  m.onFeedback = (a) => events.push(a);
  m._enterBossPhase("stagger");
  tickN(m, 50);
  assert.equal(
    events.filter((a) => a === "vulnerable").length,
    1,
    `vulnerable emitted once, got ${JSON.stringify(events)}`,
  );
  assert.equal(m.boss.vulnerable, true);
});
