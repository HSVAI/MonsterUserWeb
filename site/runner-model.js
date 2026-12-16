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

const IntroKinds = [
  EnemyKind.Mouse,
  EnemyKind.Mouse,
  EnemyKind.Hawk,
  EnemyKind.Mouse,
  EnemyKind.Human,
  EnemyKind.Mouse,
  EnemyKind.Fox,
  EnemyKind.Arrow,
];

const VariedKinds = [
  EnemyKind.Mouse,
  EnemyKind.Hawk,
  EnemyKind.Human,
  EnemyKind.Arrow,
  EnemyKind.Fox,
];

const BossKinds = [
  EnemyKind.WolfJump,
  EnemyKind.WolfSlide,
  EnemyKind.WolfLane,
  EnemyKind.WolfWeak,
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
    this._bossStep = 0;
    this._bossCount = 0;
    this._bossIds = [];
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
    this.speed = Math.min(22, 12 + this.distance / 120);
    this.distance += this.speed * dt;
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
    this._updateSpawns();
    for (const e of this.enemies) {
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
    this._updateBossState();
  }

  _bossBaseAt() {
    return FirstWolfAt + this._bossCount * BossEveryMeters;
  }

  _updateSpawns() {
    const baseAt = this._bossBaseAt();
    if (!this._bossActive && this.distance >= baseAt - SpawnZ) {
      this._bossActive = true;
      this._bossStep = 0;
      this._bossIds = [];
    }
    if (this._bossActive) {
      while (
        this._bossStep < BossKinds.length &&
        this.distance >= baseAt + this._bossStep * BossGap - SpawnZ
      ) {
        this._spawnBoss(BossKinds[this._bossStep]);
        this._bossStep++;
      }
      return;
    }
    while (this.distance >= this._nextSpawnAt) {
      // Keep a 48m collision gap before the upcoming boss window so a
      // normal hit (spawn+60m) never overlaps the first wolf hit.
      const nextBossAt = this._bossBaseAt();
      if (this._nextSpawnAt > nextBossAt - SpawnZ - NormalGap) {
        this._nextSpawnAt = nextBossAt + BossKinds.length * BossGap + NormalGap;
        break;
      }
      this._spawnSingle();
      const gap = Math.max(NormalGap, 2 * this.speed);
      this._nextSpawnAt += this._introIndex < IntroKinds.length ? IntroGap : gap;
    }
  }

  _updateBossState() {
    if (!this._bossActive) return;
    if (this._bossStep < BossKinds.length) return;
    const pending = this.enemies.some(
      (e) => !e.resolved && this._bossIds.includes(e.id)
    );
    if (!pending) {
      this._bossActive = false;
      this._bossCount++;
      this._bossIds = [];
      this._nextSpawnAt = this.distance + Math.max(NormalGap, 2 * this.speed);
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

  _spawnSingle() {
    if (this._introIndex < IntroKinds.length) {
      const kind = IntroKinds[this._introIndex];
      this._introIndex++;
      const lane = 1;
      if (kind === EnemyKind.Human) {
        this._spawnHumanWave(lane);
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
    const lane = this._randomLane();
    if (kind === EnemyKind.Human) {
      this._spawnHumanWave(lane);
      return;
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
    this.enemies.push(e);
  }

  _spawnHumanWave(lane) {
    // Arrow rides ~25m ahead (closer to player) so it arrives ~2s earlier.
    const arrow = {
      id: this._nextId++,
      lane,
      side: 0,
      kind: EnemyKind.Arrow,
      z: SpawnZ - HumanArrowLead,
      resolved: false,
      evaded: false,
    };
    const human = {
      id: this._nextId++,
      lane,
      side: 0,
      kind: EnemyKind.Human,
      z: SpawnZ,
      resolved: false,
      evaded: false,
    };
    this.enemies.push(arrow);
    this.enemies.push(human);
  }

  _spawnBoss(kind) {
    // Sequential 45m steps are each individually beatable; lanes chosen so
    // no step demands two poses at once.
    let lane = 1;
    if (kind === EnemyKind.WolfLane || kind === EnemyKind.WolfWeak) {
      lane = this._randomLane();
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
    this._bossIds.push(e.id);
    this.enemies.push(e);
  }

  _resolve(e) {
    const jumping = this.jumpRemaining > 0 || this.jumpGrace > 0;
    const sliding = this.slideRemaining > 0 || this.slideGrace > 0;
    switch (e.kind) {
      case EnemyKind.Mouse:
        if (e.lane === this.lane && jumping) {
          this.mice++;
          this.charge = Math.min(100, this.charge + 25);
          this.message = "Stomp! +25";
          e.evaded = true;
          this._emit("stomp");
        }
        break;
      case EnemyKind.Hawk:
        if (e.lane !== this.lane) break;
        if (sliding) {
          e.evaded = true;
          this._emit("dodge");
          break;
        }
        this._damage("Hit by hawk!");
        break;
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
