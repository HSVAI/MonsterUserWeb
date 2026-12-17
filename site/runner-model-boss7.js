export const EnemyKind = {
  Mouse: "Mouse",
  Hawk: "Hawk",
  Human: "Human",
  Arrow: "Arrow",
  Fox: "Fox",
  WolfJump: "WolfJump",
  WolfSlide: "WolfSlide",
  WolfLane: "WolfLane",
  WolfWeak: "WolfWeak",
  WolfBoss: "WolfBoss",
};

const SpawnZ = 60;
const HitZ = 0;
const JumpDuration = 1.05;
const SlideDuration = 1.15;
const StompThreshold = 0.12;
const InvulnDuration = 1.2;
const FirstWolfAt = 450;
const BossEveryMeters = 450;
const BossGap = 45;
const IntroGap = 38;
const NormalGap = 48;
const HumanArrowLead = 25;
const GraceExtra = 0.16;
const BufferWindow = 0.18;
const BufferTTL = 0.2;

const LaneX = 2.8;

const BossDurations = {
  arrive: 1.2,
  supply: 8,
  sideTell: 1.5,
  sideAttack: 0.65,
  dropBack: 1.15,
  rearTell: 1.5,
  rearAttack: 1.1,
  stagger: 3,
  hit: 1,
  defeat: 1.5,
};

const SupplyAt = [0, 1.5, 3, 4.5];

const IntroKinds = [
  EnemyKind.Mouse,
  EnemyKind.Mouse,
  EnemyKind.Hawk,
  EnemyKind.Mouse,
  EnemyKind.Human,
  EnemyKind.Mouse,
  EnemyKind.Fox,
  EnemyKind.Mouse,
];

// Kinds allowed in simultaneous pairs once 3 wolves are down. Pairs are
// rejected whenever their covered lanes would leave the player no safe lane.
const PairKinds = [EnemyKind.Mouse, EnemyKind.Hawk, EnemyKind.Fox];

const VariedKinds = [
  EnemyKind.Mouse,
  EnemyKind.Hawk,
  EnemyKind.Human,
  EnemyKind.Fox,
];

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

export class RunnerModel {
  constructor() {
    this.onFeedback = null;
    this._rng = mulberry32(0);
    this.reset(0);
  }

  get jumpHeight() {
    if (this.jumpRemaining <= 0) return 0;
    let t = 1 - this.jumpRemaining / JumpDuration;
    if (t < 0) t = 0;
    if (t > 1) t = 1;
    return Math.sin(t * Math.PI) * 2.0;
  }

  get isSliding() {
    return this.slideRemaining > 0;
  }

  reset(seed) {
    this._rng = mulberry32(seed >>> 0);
    this.enemies = [];
    this.lane = 1;
    this.health = 3;
    this.charge = 0;
    this.mice = 0;
    this.wolves = 0;
    this.distance = 0;
    this.travelDistance = 0;
    this.elapsed = 0;
    this.jumpRemaining = 0;
    this.slideRemaining = 0;
    this.jumpGrace = 0;
    this.slideGrace = 0;
    this._buffered = null;
    this._bufferT = 0;
    this.invulnerable = 0;
    this.running = false;
    this.gameOver = false;
    this.message = "";
    this.speed = 12;
    this._nextId = 1;
    this._introIndex = 0;
    this._variedCount = 0;
    this._nextSpawnAt = 8;
    this._bossActive = false;
    this._bossCount = 0;
    this.boss = null;
  }

  start() {
    if (this.gameOver) return;
    this.running = true;
  }

  move(direction) {
    if (!this.running || this.gameOver) return;
    const step = Math.sign(direction);
    if (step === 0) return;
    let next = this.lane + step;
    if (next < 0) next = 0;
    if (next > 2) next = 2;
    if (next !== this.lane) {
      this.lane = next;
      this._emit("move");
    }
  }

  jump() {
    if (!this.running || this.gameOver) return;
    if (this.jumpRemaining > 0) {
      if (this.jumpRemaining < BufferWindow) {
        this._buffered = "jump";
        this._bufferT = BufferTTL;
      }
      return;
    }
    if (this.slideRemaining > 0) {
      if (this.slideRemaining < BufferWindow) {
        this._buffered = "jump";
        this._bufferT = BufferTTL;
        return;
      }
      this._startJump();
      return;
    }
    this._startJump();
  }

  slide() {
    if (!this.running || this.gameOver) return;
    if (this.slideRemaining > 0) {
      if (this.slideRemaining < BufferWindow) {
        this._buffered = "slide";
        this._bufferT = BufferTTL;
      }
      return;
    }
    if (this.jumpRemaining > 0) {
      if (this.jumpRemaining < BufferWindow) {
        this._buffered = "slide";
        this._bufferT = BufferTTL;
        return;
      }
      this._startSlide();
      return;
    }
    this._startSlide();
  }

  _startJump() {
    this.jumpRemaining = JumpDuration;
    this.slideRemaining = 0;
    this.jumpGrace = JumpDuration + GraceExtra;
    this.slideGrace = 0;
    this._buffered = null;
    this._bufferT = 0;
    this._emit("jump");
  }

  _startSlide() {
    this.slideRemaining = SlideDuration;
    this.jumpRemaining = 0;
    this.slideGrace = SlideDuration + GraceExtra;
    this.jumpGrace = 0;
    this._buffered = null;
    this._bufferT = 0;
    this._emit("slide");
  }

  tick(dt) {
    if (!this.running || this.gameOver) return;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) return;
    this.elapsed += dt;
    this.speed = this._speedFor(this.distance, this.wolves);
    // Scenery odometer always advances; metric distance holds during boss.
    this.travelDistance += this.speed * dt;
    if (this.jumpRemaining > 0) {
      this.jumpRemaining -= dt;
      if (this.jumpRemaining < 0) this.jumpRemaining = 0;
    }
    if (this.slideRemaining > 0) {
      this.slideRemaining -= dt;
      if (this.slideRemaining < 0) this.slideRemaining = 0;
    }
    if (this.jumpGrace > 0) {
      this.jumpGrace -= dt;
      if (this.jumpGrace < 0) this.jumpGrace = 0;
    }
    if (this.slideGrace > 0) {
      this.slideGrace -= dt;
      if (this.slideGrace < 0) this.slideGrace = 0;
    }
    if (this.invulnerable > 0) {
      this.invulnerable -= dt;
      if (this.invulnerable < 0) this.invulnerable = 0;
    }
    if (this._buffered !== null) {
      this._bufferT -= dt;
      if (this._bufferT <= 0) {
        this._buffered = null;
        this._bufferT = 0;
      }
    }
    if (
      this._buffered !== null &&
      this.jumpRemaining <= 0 &&
      this.slideRemaining <= 0
    ) {
      const b = this._buffered;
      if (b === "jump") this._startJump();
      else if (b === "slide") this._startSlide();
    }
    const hadBoss = this.boss !== null;
    if (!hadBoss) {
      this.distance += this.speed * dt;
    }
    this._updateSpawns();
    // Iterate over a snapshot so boss-spawned supply mice appended during
    // the boss update below are not processed twice in this tick.
    for (const e of this.enemies.slice()) {
      const prev = e.z;
      e.z -= this.speed * dt;
      if (!e.resolved && prev > HitZ && e.z <= HitZ) {
        e.resolved = true;
        this._resolve(e);
        if (this.gameOver) break;
      }
    }
    // Fix: resolved encounters keep moving (above) so they drain past -5
    // and are removed here; nothing accumulates.
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      if (this.enemies[i].z < -5) this.enemies.splice(i, 1);
    }
    if (this.boss) this._updateBoss(dt);
  }

  _bossBaseAt() {
    return FirstWolfAt + this._bossCount * BossEveryMeters;
  }

  // Endless pressure: speed climbs with distance and with each wolf down
  // (soft cap 36 m/s around 3km), so no plateau is ever truly safe.
  _speedFor(distance, wolves) {
    return Math.min(36, 12 + distance / 140 + wolves * 0.6);
  }

  // Seconds between encounters shrink as wolves fall; the metre floor
  // keeps the first runs unchanged (48m) and never drops below 26m.
  _spawnGap() {
    const timeGap = Math.max(0.8, 1.05 - Math.max(0, this.wolves - 9) * 0.02);
    const base = Math.max(26, 48 - this.wolves * 1.8);
    return Math.max(base, this.speed * timeGap);
  }

  _updateSpawns() {
    if (this._bossActive) return;
    const nextBossAt = this._bossBaseAt();
    if (!this.boss && this.distance >= nextBossAt) {
      // Hold metric distance exactly at the threshold so the fight cannot
      // be bypassed; travelDistance keeps scrolling scenery.
      this.distance = nextBossAt;
      this._startBossFight();
      return;
    }
    while (this.distance >= this._nextSpawnAt) {
      // Keep a 48m collision gap before the upcoming boss window so a
      // normal hit (spawn+60m) never overlaps the first wolf phase.
      if (this._nextSpawnAt > nextBossAt - SpawnZ - NormalGap) {
        this._nextSpawnAt = nextBossAt + BossGap + NormalGap;
        break;
      }
      this._spawnSingle();
      const gap = this._spawnGap();
      this._nextSpawnAt += this._introIndex < IntroKinds.length ? IntroGap : gap;
    }
  }

  _startBossFight() {
    this._bossActive = true;
    const side = this._rng() < 0.5 ? -1 : 1;
    this.boss = {
      id: this._nextId++,
      hp: 3,
      maxHp: 3,
      phase: "arrive",
      phaseTime: 0,
      phaseDuration: BossDurations.arrive,
      side,
      x: side * 5,
      z: 20,
      y: 0,
      yaw: 0,
      attackLane: 1,
      attackLanes: [1],
      weakLane: 1,
      vulnerable: false,
      cycle: 0,
      // Private interpolation / one-shot state (not part of renderer API).
      _fromX: side * 5,
      _fromZ: 20,
      _sideHitDone: false,
      _rearHitDone: false,
      _rearDodged: false,
      _staggerHitDone: false,
      _supplySpawned: 0,
    };
    this._faceRabbit();
  }

  _enterBossPhase(name) {
    const b = this.boss;
    b._fromX = b.x;
    b._fromZ = b.z;
    b.phase = name;
    b.phaseTime = 0;
    b.phaseDuration = BossDurations[name];
    b.vulnerable = false;
    b._sideHitDone = false;
    b._rearHitDone = false;
    b._rearDodged = false;
    b._staggerHitDone = false;
    b._supplySpawned = 0;
    b._recoil = 0;
    b._lastCharge = this.charge;
    if (name === "rearTell") {
      // Lock the target lanes on entry: no homing during the attack.
      // The diagonal charge is two lanes wide: the locked lane plus the
      // neighbour toward the side the wolf started from (or toward the
      // centre when the locked lane is already the outer edge).
      b.attackLane = this.lane;
      const towardSide = b.attackLane + b.side;
      const second =
        towardSide >= 0 && towardSide <= 2
          ? towardSide
          : b.attackLane - b.side;
      b.attackLanes = [b.attackLane, second];
    }
  }

  _loopBossFight() {
    const b = this.boss;
    // Flip sides (seeded draw keeps the rng stream deterministic for
    // API replay) so consecutive cycles vary.
    this._rng();
    b.side = -b.side;
    b.cycle++;
    if (this.charge >= 100) this._enterBossPhase("sideTell");
    else this._enterBossPhase("supply");
  }

  _playerX() {
    return (this.lane - 1) * LaneX;
  }

  _faceRabbit() {
    const b = this.boss;
    if (!b) return;
    b.yaw = Math.atan2(this._playerX() - b.x, b.z);
  }

  _rearPoint(p) {
    const b = this.boss;
    const sx = b.side * 6.3;
    const sz = -3.8;
    const mx = (b.attackLane - 1) * LaneX;
    const ex = -b.side * 4.8;
    const ez = 9;
    if (p <= 0.45) {
      const q = p / 0.45;
      return { x: lerp(sx, mx, q), z: lerp(sz, 0, q) };
    }
    const q = (p - 0.45) / 0.55;
    return { x: lerp(mx, ex, q), z: lerp(0, ez, q) };
  }

  _updateBoss(dt) {
    const b = this.boss;
    if (!b) return;
    // Metric distance stays pinned at the threshold for the whole fight.
    this.distance = this._bossBaseAt();
    b.phaseTime += dt;
    const t = b.phaseTime;
    switch (b.phase) {
      case "arrive": {
        const p = Math.min(1, t / b.phaseDuration);
        b.x = lerp(b._fromX, b.side * 4.7, p);
        b.z = lerp(b._fromZ, 6, p);
        this._faceRabbit();
        if (t >= b.phaseDuration) {
          if (this.charge >= 100) this._enterBossPhase("sideTell");
          else this._enterBossPhase("supply");
        }
        break;
      }
      case "supply": {
        const q = Math.min(1, t / 0.65);
        b.x = lerp(b._fromX, b.side * 2.8, q);
        b.z = lerp(b._fromZ, 11, q);
        if (q < 1) {
          // Face the travel direction while taking position so the wolf
          // never looks like it is backpedalling into place.
          b.yaw = Math.atan2(b.side * 2.8 - b._fromX, -(11 - b._fromZ));
        } else {
          if (this.charge > (b._lastCharge ?? 0)) b._recoil = 1;
          b._lastCharge = this.charge;
          b._recoil = Math.max(0, (b._recoil || 0) - dt * 2.2);
          // Run ahead of the rabbit, weaving across the front. Each stomp
          // makes it recoil back and to its side, then it settles again.
          b.x = b.side * 2.8 + Math.sin(t * 0.55) * 1.1 + b.side * b._recoil * 0.8;
          b.z = 11 + Math.sin(t * 0.9) * 1.5 + b._recoil * 2.5;
          this._faceRabbit();
        }
        while (
          b._supplySpawned < SupplyAt.length &&
          t >= SupplyAt[b._supplySpawned]
        ) {
          this.enemies.push({
            id: this._nextId++,
            lane: 1,
            side: 0,
            kind: EnemyKind.Mouse,
            // Mice stream out from beside/ahead of the wolf.
            z: b.z + 7,
            resolved: false,
            evaded: false,
            bossSupply: true,
          });
          b._supplySpawned++;
        }
        if (t >= b.phaseDuration) this._enterBossPhase("sideTell");
        break;
      }
      case "sideTell": {
        const p = Math.min(1, t / b.phaseDuration);
        b.x = lerp(b._fromX, b.side * 4.7, p);
        b.z = lerp(b._fromZ, 2, p);
        this._faceRabbit();
        if (t >= b.phaseDuration) this._enterBossPhase("sideAttack");
        break;
      }
      case "sideAttack": {
        b.x = b.side * 4.7;
        b.z = 2;
        this._faceRabbit();
        if (!b._sideHitDone && t >= 0.3) {
          b._sideHitDone = true;
          const sliding =
            this.slideRemaining > 0 || this.slideGrace > 0;
          if (this.lane === 1 && sliding) {
            this._emit("dodge");
          } else {
            this._damage("Wolf swipe!");
          }
        }
        if (t >= b.phaseDuration) this._enterBossPhase("dropBack");
        break;
      }
      case "dropBack": {
        const p = Math.min(1, t / b.phaseDuration);
        b.x = lerp(b._fromX, b.side * 6.3, p);
        b.z = lerp(b._fromZ, -3.8, p);
        this._faceRabbit();
        if (t >= b.phaseDuration) this._enterBossPhase("rearTell");
        break;
      }
      case "rearTell": {
        b.x = b.side * 6.3;
        b.z = -3.8;
        this._faceRabbit();
        if (t >= b.phaseDuration) this._enterBossPhase("rearAttack");
        break;
      }
      case "rearAttack": {
        const p = Math.min(1, t / b.phaseDuration);
        const ahead = this._rearPoint(Math.min(1, p + 0.02));
        const pos = this._rearPoint(p);
        b.x = pos.x;
        b.z = pos.z;
        // Yaw follows the charge tangent.
        b.yaw = Math.atan2(ahead.x - pos.x, pos.z - ahead.z);
        if (!b._rearHitDone && p >= 0.45) {
          b._rearHitDone = true;
          const hitLanes =
            Array.isArray(b.attackLanes) && b.attackLanes.length
              ? b.attackLanes
              : [b.attackLane];
          if (hitLanes.includes(this.lane)) {
            this._damage("Wolf charges through!");
          } else {
            b._rearDodged = true;
            this._emit("dodge");
          }
        }
        if (t >= b.phaseDuration) {
          if (b._rearDodged) this._enterBossPhase("stagger");
          else this._loopBossFight();
        }
        break;
      }
      case "stagger": {
        const q = Math.min(1, t / 0.65);
        b.x = lerp(b._fromX, 0, q);
        b.z = lerp(b._fromZ, 3.3, q);
        this._faceRabbit();
        const nowVulnerable = t >= 0.65 && !b._staggerHitDone;
        if (nowVulnerable && !b.vulnerable) this._emit("vulnerable");
        b.vulnerable = nowVulnerable;
        if (
          !b._staggerHitDone &&
          t >= 0.65 &&
          this.lane === 1 &&
          (this.jumpRemaining > 0 || this.jumpGrace > 0) &&
          this.charge >= 100
        ) {
          b._staggerHitDone = true;
          b.vulnerable = false;
          this.charge = 0;
          b.hp--;
          if (b.hp <= 0) {
            b.hp = 0;
            this.wolves++;
            this.message = "Wolf down!";
            this._emit("wolf");
            this._enterBossPhase("defeat");
          } else {
            this.message = "Wolf hit!";
            this._emit("wolf-hit");
            this._enterBossPhase("hit");
          }
        } else if (t >= b.phaseDuration) {
          this._loopBossFight();
        }
        break;
      }
      case "hit": {
        this._faceRabbit();
        if (t >= b.phaseDuration) {
          if (this.charge >= 100) this._enterBossPhase("sideTell");
          else this._enterBossPhase("supply");
        }
        break;
      }
      case "defeat": {
        if (t >= b.phaseDuration) {
          this.boss = null;
          this._bossActive = false;
          this._bossCount++;
          // Resume ordinary spawns after distance+48 on a later tick;
          // metric distance itself resumes NEXT tick, not this one.
          this._nextSpawnAt = this.distance + this._spawnGap();
        }
        break;
      }
      default:
        break;
    }
  }

  _nextKind() {
    if (this._variedCount % 2 === 0) {
      this._variedCount++;
      return EnemyKind.Mouse;
    }
    this._variedCount++;
    const r = this._rng();
    // Weighted: 50% mouse overall is guaranteed by the even-slot rule above;
    // odd slots sample the full set.
    const idx = Math.floor(r * VariedKinds.length);
    return VariedKinds[idx];
  }

  _randomLane() {
    return Math.floor(this._rng() * 3);
  }

  _pickSide(lane) {
    let side = this._rng() < 0.5 ? -1 : 1;
    if (lane + side < 0 || lane + side > 2) side = -side;
    return side;
  }

  _hawkLanes(lower) {
    return [lower, lower + 1];
  }

  _spawnSingle() {
    if (this._introIndex < IntroKinds.length) {
      const kind = IntroKinds[this._introIndex];
      this._introIndex++;
      const lane = 1;
      if (kind === EnemyKind.Human) {
        this._spawnHumanWave(lane);
      } else if (kind === EnemyKind.Hawk) {
        // Intro hawk spans lanes 1+2 (lower index 1).
        this.enemies.push({
          id: this._nextId++,
          lane: 1,
          lanes: this._hawkLanes(1),
          side: 1,
          kind,
          z: SpawnZ,
          resolved: false,
          evaded: false,
        });
      } else {
        const e = {
          id: this._nextId++,
          lane,
          side: 0,
          kind,
          z: SpawnZ,
          resolved: false,
          evaded: false,
        };
        if (kind === EnemyKind.Fox) e.side = this._pickSide(lane);
        this.enemies.push(e);
      }
      return;
    }
    const kind = this._nextKind();
    if (kind === EnemyKind.Human) {
      this._spawnHumanWave(this._randomLane());
      return;
    }
    // After 3 wolves, some slots spawn a simultaneous pair. A pair is only
    // kept when its covered lanes leave at least one safe lane.
    if (
      this.wolves >= 3 &&
      PairKinds.includes(kind) &&
      this._rng() <
        Math.min(0.45, 0.28 + Math.max(0, this.wolves - 3) * 0.02)
    ) {
      const first = this._makeEnemy(kind);
      for (let tries = 0; tries < 6; tries++) {
        const secondKind =
          PairKinds[Math.floor(this._rng() * PairKinds.length)];
        const second = this._makeEnemy(secondKind);
        const union = new Set([
          ...this._coveredLanes(first),
          ...this._coveredLanes(second),
        ]);
        if (union.size <= 2 && second.lane !== first.lane) {
          this.enemies.push(first, second);
          return;
        }
      }
      this.enemies.push(first);
      return;
    }
    this.enemies.push(this._makeEnemy(kind));
  }

  _makeEnemy(kind) {
    let lane = this._randomLane();
    if (kind === EnemyKind.Hawk) {
      // Hawks always occupy two adjacent lanes; lane 2 normalizes to
      // lower index 1 so no hawk ever spans [0,2].
      if (lane >= 2) lane = 1;
      return {
        id: this._nextId++,
        lane,
        lanes: this._hawkLanes(lane),
        side: 1,
        kind,
        z: SpawnZ,
        resolved: false,
        evaded: false,
      };
    }
    const e = {
      id: this._nextId++,
      lane,
      side: 0,
      kind,
      z: SpawnZ,
      resolved: false,
      evaded: false,
    };
    if (kind === EnemyKind.Fox) e.side = this._pickSide(lane);
    return e;
  }

  _coveredLanes(e) {
    if (e.kind === EnemyKind.Hawk) return this._hawkAffected(e);
    if (e.kind === EnemyKind.Fox) return [e.lane, e.lane + e.side];
    return [e.lane];
  }

  _spawnHumanWave(lane) {
    // Sword only: no arrow volley ahead of the melee human.
    this.enemies.push({
      id: this._nextId++,
      lane,
      side: 0,
      kind: EnemyKind.Human,
      z: SpawnZ,
      resolved: false,
      evaded: false,
    });
  }

  _hawkAffected(e) {
    if (Array.isArray(e.lanes) && e.lanes.length === 2) return e.lanes;
    // Legacy fixtures without lanes: derive an adjacent pair from lane.
    if (e.lane <= 0) return [0, 1];
    if (e.lane >= 2) return [1, 2];
    return [1, 2];
  }

  _resolve(e) {
    const jumping = this.jumpRemaining > 0 || this.jumpGrace > 0;
    const sliding = this.slideRemaining > 0 || this.slideGrace > 0;
    switch (e.kind) {
      case EnemyKind.Mouse:
        if (e.lane === this.lane) {
          if (jumping) {
            this.mice++;
            this.charge = Math.min(100, this.charge + 25);
            this.message = "Stomp! +25";
            e.evaded = true;
            this._emit("stomp");
          } else {
            // Running into a mouse without jumping hurts, like any enemy.
            this._damage("Mouse bump!");
          }
        }
        break;
      case EnemyKind.Hawk: {
        const affected = this._hawkAffected(e);
        if (!affected.includes(this.lane)) break;
        if (sliding) {
          e.evaded = true;
          this._emit("dodge");
          break;
        }
        this._damage("Hit by hawk!");
        break;
      }
      case EnemyKind.Human:
        if (e.lane !== this.lane) break;
        if (sliding) {
          e.evaded = true;
          this._emit("dodge");
          break;
        }
        this._damage("Hit by human!");
        break;
      case EnemyKind.Arrow:
        if (e.lane !== this.lane) break;
        if (sliding || jumping) {
          e.evaded = true;
          this._emit("dodge");
          break;
        }
        this._damage("Hit by arrow!");
        break;
      case EnemyKind.Fox:
        if (this.lane === e.lane || this.lane === e.lane + e.side) {
          this._damage("Fox got you!");
        }
        break;
      case EnemyKind.WolfJump:
        if (jumping) {
          e.evaded = true;
          this.message = "Wolf dodged!";
          this._emit("wolf");
        } else {
          this._damage("Jump the wolf!");
        }
        break;
      case EnemyKind.WolfSlide:
        if (sliding) {
          e.evaded = true;
          this.message = "Wolf dodged!";
          this._emit("wolf");
        } else {
          this._damage("Slide wolf!");
        }
        break;
      case EnemyKind.WolfLane:
        if (e.lane !== this.lane) {
          this.message = "Wolf dodged!";
          this._emit("wolf");
        } else {
          this._damage("Avoid wolf lane!");
        }
        break;
      case EnemyKind.WolfWeak:
        if (e.lane === this.lane && jumping && this.charge >= 100) {
          this.charge = 0;
          this.wolves++;
          this.message = "Wolf down!";
          e.evaded = true;
          this._emit("wolf");
        }
        break;
      default:
        break;
    }
  }

  _damage(msg) {
    if (this.invulnerable > 0) return;
    this.health--;
    this.invulnerable = InvulnDuration;
    this.message = msg || "Hit!";
    this._emit("hit");
    if (this.health <= 0) {
      this.health = 0;
      this.gameOver = true;
      this.running = false;
      this.message = "Game over";
    }
  }

  _emit(evt) {
    try {
      if (typeof this.onFeedback === "function") this.onFeedback(evt);
    } catch {
      // ignore listener errors
    }
  }
}
