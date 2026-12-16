using System;
using System.Collections.Generic;

namespace MonsterRun
{
    public enum EnemyKind
    {
        Mouse,
        Hawk,
        Human,
        Arrow,
        Fox,
        WolfJump,
        WolfSlide,
        WolfLane,
        WolfWeak
    }

    public class Encounter
    {
        public int Id;
        public int Lane;
        public int Side;
        public EnemyKind Kind;
        public float Z;
        public bool Resolved;
        public bool Evaded;
    }

    public class RunnerModel
    {
        public const float SpawnZ = 60f;
        public const float HitZ = 0f;
        public const float JumpDuration = 1.05f;
        public const float SlideDuration = 1.15f;
        public const float StompThreshold = 0.12f;
        public const float InvulnDuration = 1.2f;
        public const float BossEveryMeters = 450f;

        public List<Encounter> Enemies = new List<Encounter>();
        public int Lane = 1;
        public int Health = 3;
        public int Charge = 0;
        public int Mice = 0;
        public int Wolves = 0;
        public float Distance = 0f;
        public float Elapsed = 0f;
        public float JumpRemaining = 0f;
        public float SlideRemaining = 0f;
        public float JumpGrace = 0f;
        public float SlideGrace = 0f;
        public float Invulnerable = 0f;
        public bool Running = false;
        public bool GameOver = false;
        public string Message = "";
        public float Speed = 12f;

        public event Action<string> Feedback;

        public float JumpHeight
        {
            get
            {
                if (JumpRemaining <= 0f) return 0f;
                float t = 1f - (JumpRemaining / JumpDuration);
                if (t < 0f) t = 0f;
                if (t > 1f) t = 1f;
                return (float)Math.Sin(t * Math.PI) * 2.0f;
            }
        }

        public bool IsSliding => SlideRemaining > 0f;

        private const float FirstWolfAt = 450f;
        private const float BossGap = 45f;
        private const float IntroGap = 38f;
        private const float NormalGap = 48f;
        private const float HumanArrowLead = 25f;
        private const float GraceExtra = 0.16f;
        private const float BufferWindow = 0.18f;
        private const float BufferTTL = 0.2f;

        private Random _rng;
        private int _seed;
        private int _nextId;
        private int _introIndex;
        private int _variedCount;
        private float _nextSpawnAt;
        private bool _bossActive;
        private int _bossStep;
        private int _bossCount;
        private List<int> _bossIds = new List<int>();
        private int _buffered; // 0 = none, 1 = jump, 2 = slide
        private float _bufferT;

        private static readonly EnemyKind[] IntroKinds =
        {
            EnemyKind.Mouse, EnemyKind.Mouse, EnemyKind.Hawk, EnemyKind.Mouse,
            EnemyKind.Human, EnemyKind.Mouse, EnemyKind.Fox, EnemyKind.Arrow
        };

        private static readonly EnemyKind[] VariedKinds =
        {
            EnemyKind.Mouse, EnemyKind.Hawk, EnemyKind.Human,
            EnemyKind.Arrow, EnemyKind.Fox
        };

        private static readonly EnemyKind[] BossKinds =
        {
            EnemyKind.WolfJump, EnemyKind.WolfSlide, EnemyKind.WolfLane, EnemyKind.WolfWeak
        };

        public RunnerModel()
        {
            _rng = new Random(0);
        }

        public void Reset(int seed)
        {
            _seed = seed;
            _rng = new Random(seed);
            Enemies = new List<Encounter>();
            Lane = 1;
            Health = 3;
            Charge = 0;
            Mice = 0;
            Wolves = 0;
            Distance = 0f;
            Elapsed = 0f;
            JumpRemaining = 0f;
            SlideRemaining = 0f;
            JumpGrace = 0f;
            SlideGrace = 0f;
            _buffered = 0;
            _bufferT = 0f;
            Invulnerable = 0f;
            Running = false;
            GameOver = false;
            Message = "";
            Speed = 12f;
            _nextId = 1;
            _introIndex = 0;
            _variedCount = 0;
            _nextSpawnAt = 8f;
            _bossActive = false;
            _bossStep = 0;
            _bossCount = 0;
            _bossIds = new List<int>();
        }

        public void Start()
        {
            if (GameOver) return;
            Running = true;
        }

        public void Move(int direction)
        {
            if (!Running || GameOver) return;
            int step = Math.Sign(direction);
            if (step == 0) return;
            int next = Lane + step;
            if (next < 0) next = 0;
            if (next > 2) next = 2;
            if (next != Lane)
            {
                Lane = next;
                Emit("move");
            }
        }

        public void Jump()
        {
            if (!Running || GameOver) return;
            if (JumpRemaining > 0f)
            {
                if (JumpRemaining < BufferWindow) { _buffered = 1; _bufferT = BufferTTL; }
                return;
            }
            if (SlideRemaining > 0f)
            {
                if (SlideRemaining < BufferWindow) { _buffered = 1; _bufferT = BufferTTL; return; }
                StartJump();
                return;
            }
            StartJump();
        }

        public void Slide()
        {
            if (!Running || GameOver) return;
            if (SlideRemaining > 0f)
            {
                if (SlideRemaining < BufferWindow) { _buffered = 2; _bufferT = BufferTTL; }
                return;
            }
            if (JumpRemaining > 0f)
            {
                if (JumpRemaining < BufferWindow) { _buffered = 2; _bufferT = BufferTTL; return; }
                StartSlide();
                return;
            }
            StartSlide();
        }

        private void StartJump()
        {
            JumpRemaining = JumpDuration;
            SlideRemaining = 0f;
            JumpGrace = JumpDuration + GraceExtra;
            SlideGrace = 0f;
            _buffered = 0;
            _bufferT = 0f;
            Emit("jump");
        }

        private void StartSlide()
        {
            SlideRemaining = SlideDuration;
            JumpRemaining = 0f;
            SlideGrace = SlideDuration + GraceExtra;
            JumpGrace = 0f;
            _buffered = 0;
            _bufferT = 0f;
            Emit("slide");
        }

        public void Tick(float dt)
        {
            if (!Running || GameOver) return;
            if (dt > 0.05f) dt = 0.05f;
            if (dt <= 0f) return;

            Elapsed += dt;
            Speed = Math.Min(22f, 12f + Distance / 120f);
            Distance += Speed * dt;

            if (JumpRemaining > 0f)
            {
                JumpRemaining -= dt;
                if (JumpRemaining < 0f) JumpRemaining = 0f;
            }
            if (SlideRemaining > 0f)
            {
                SlideRemaining -= dt;
                if (SlideRemaining < 0f) SlideRemaining = 0f;
            }
            if (JumpGrace > 0f)
            {
                JumpGrace -= dt;
                if (JumpGrace < 0f) JumpGrace = 0f;
            }
            if (SlideGrace > 0f)
            {
                SlideGrace -= dt;
                if (SlideGrace < 0f) SlideGrace = 0f;
            }
            if (Invulnerable > 0f)
            {
                Invulnerable -= dt;
                if (Invulnerable < 0f) Invulnerable = 0f;
            }
            if (_buffered != 0)
            {
                _bufferT -= dt;
                if (_bufferT <= 0f) { _buffered = 0; _bufferT = 0f; }
            }
            if (_buffered != 0 && JumpRemaining <= 0f && SlideRemaining <= 0f)
            {
                if (_buffered == 1) StartJump();
                else StartSlide();
            }

            UpdateSpawns();

            for (int i = 0; i < Enemies.Count; i++)
            {
                Encounter e = Enemies[i];
                float prev = e.Z;
                e.Z -= Speed * dt;
                if (!e.Resolved && prev > HitZ && e.Z <= HitZ)
                {
                    e.Resolved = true;
                    Resolve(e);
                    if (GameOver) break;
                }
            }

            for (int i = Enemies.Count - 1; i >= 0; i--)
            {
                if (Enemies[i].Z < -5f)
                    Enemies.RemoveAt(i);
            }

            UpdateBossState();
        }

        private float BossBaseAt()
        {
            return FirstWolfAt + _bossCount * BossEveryMeters;
        }

        private void UpdateSpawns()
        {
            float baseAt = BossBaseAt();
            if (!_bossActive && Distance >= baseAt - SpawnZ)
            {
                _bossActive = true;
                _bossStep = 0;
                _bossIds = new List<int>();
            }

            if (_bossActive)
            {
                while (_bossStep < BossKinds.Length &&
                       Distance >= baseAt + _bossStep * BossGap - SpawnZ)
                {
                    SpawnBoss(BossKinds[_bossStep]);
                    _bossStep++;
                }
                return;
            }

            while (Distance >= _nextSpawnAt)
            {
                float nextBossAt = BossBaseAt();
                if (_nextSpawnAt > nextBossAt - SpawnZ - NormalGap)
                {
                    _nextSpawnAt = nextBossAt + BossKinds.Length * BossGap + NormalGap;
                    break;
                }
                SpawnSingle();
                float gap = Math.Max(NormalGap, 2f * Speed);
                _nextSpawnAt += _introIndex < IntroKinds.Length ? IntroGap : gap;
            }
        }

        private void UpdateBossState()
        {
            if (!_bossActive) return;
            if (_bossStep < BossKinds.Length) return;
            bool pending = false;
            for (int i = 0; i < Enemies.Count; i++)
            {
                if (!Enemies[i].Resolved && _bossIds.Contains(Enemies[i].Id))
                {
                    pending = true;
                    break;
                }
            }
            if (!pending)
            {
                _bossActive = false;
                _bossCount++;
                _bossIds = new List<int>();
                _nextSpawnAt = Distance + Math.Max(NormalGap, 2f * Speed);
            }
        }

        private EnemyKind NextKind()
        {
            if (_variedCount % 2 == 0)
            {
                _variedCount++;
                return EnemyKind.Mouse;
            }
            _variedCount++;
            return VariedKinds[_rng.Next(VariedKinds.Length)];
        }

        private int RandomLane()
        {
            return _rng.Next(0, 3);
        }

        private void SpawnSingle()
        {
            if (_introIndex < IntroKinds.Length)
            {
                EnemyKind kind = IntroKinds[_introIndex];
                _introIndex++;
                int lane = 1;
                if (kind == EnemyKind.Human)
                {
                    SpawnHumanWave(lane);
                }
                else
                {
                    Encounter e = new Encounter { Id = _nextId++, Lane = lane, Side = 0, Kind = kind, Z = SpawnZ };
                    if (kind == EnemyKind.Fox)
                        e.Side = PickValidSide(lane);
                    Enemies.Add(e);
                }
                return;
            }

            EnemyKind k = NextKind();
            int l = RandomLane();
            if (k == EnemyKind.Human)
            {
                SpawnHumanWave(l);
                return;
            }
            Encounter e2 = new Encounter { Id = _nextId++, Lane = l, Side = 0, Kind = k, Z = SpawnZ };
            if (k == EnemyKind.Fox)
                e2.Side = PickValidSide(l);
            Enemies.Add(e2);
        }

        private void SpawnHumanWave(int lane)
        {
            Encounter arrow = new Encounter
            {
                Id = _nextId++,
                Kind = EnemyKind.Arrow,
                Lane = lane,
                Side = 0,
                Z = SpawnZ - HumanArrowLead
            };
            Encounter human = new Encounter
            {
                Id = _nextId++,
                Kind = EnemyKind.Human,
                Lane = lane,
                Side = 0,
                Z = SpawnZ
            };
            Enemies.Add(arrow);
            Enemies.Add(human);
        }

        private void SpawnBoss(EnemyKind kind)
        {
            int lane = 1;
            if (kind == EnemyKind.WolfLane || kind == EnemyKind.WolfWeak)
                lane = RandomLane();
            Encounter e = new Encounter
            {
                Id = _nextId++,
                Kind = kind,
                Lane = lane,
                Z = SpawnZ,
                Side = 0
            };
            _bossIds.Add(e.Id);
            Enemies.Add(e);
        }

        private int PickValidSide(int lane)
        {
            int side = _rng.Next(0, 2) == 0 ? -1 : 1;
            if (lane + side < 0 || lane + side > 2) side = -side;
            return side;
        }

        private void Resolve(Encounter e)
        {
            bool jumping = JumpRemaining > 0f || JumpGrace > 0f;
            bool sliding = SlideRemaining > 0f || SlideGrace > 0f;
            switch (e.Kind)
            {
                case EnemyKind.Mouse:
                    if (e.Lane == Lane && jumping)
                    {
                        Mice++;
                        Charge = Math.Min(100, Charge + 25);
                        Message = "Stomp! +25";
                        e.Evaded = true;
                        Emit("stomp");
                    }
                    break;
                case EnemyKind.Hawk:
                    if (e.Lane != Lane) break;
                    if (sliding) { e.Evaded = true; Emit("dodge"); break; }
                    Damage("Hit by hawk!");
                    break;
                case EnemyKind.Human:
                    if (e.Lane != Lane) break;
                    if (sliding) { e.Evaded = true; Emit("dodge"); break; }
                    Damage("Hit by human!");
                    break;
                case EnemyKind.Arrow:
                    if (e.Lane != Lane) break;
                    if (sliding || jumping) { e.Evaded = true; Emit("dodge"); break; }
                    Damage("Hit by arrow!");
                    break;
                case EnemyKind.Fox:
                    if (Lane == e.Lane || Lane == e.Lane + e.Side) Damage("Fox got you!");
                    break;
                case EnemyKind.WolfJump:
                    if (jumping) { e.Evaded = true; Message = "Wolf dodged!"; Emit("wolf"); }
                    else Damage("Jump the wolf!");
                    break;
                case EnemyKind.WolfSlide:
                    if (sliding) { e.Evaded = true; Message = "Wolf dodged!"; Emit("wolf"); }
                    else Damage("Slide wolf!");
                    break;
                case EnemyKind.WolfLane:
                    if (e.Lane != Lane) { Message = "Wolf dodged!"; Emit("wolf"); }
                    else Damage("Avoid wolf lane!");
                    break;
                case EnemyKind.WolfWeak:
                    if (e.Lane == Lane && jumping && Charge >= 100)
                    {
                        Charge = 0;
                        Wolves++;
                        Message = "Wolf down!";
                        e.Evaded = true;
                        Emit("wolf");
                    }
                    break;
            }
        }

        private void Damage(string msg)
        {
            if (Invulnerable > 0f) return;
            Health--;
            Invulnerable = InvulnDuration;
            Message = "Hit!";
            if (!string.IsNullOrEmpty(msg)) Message = msg;
            Emit("hit");
            if (Health <= 0)
            {
                Health = 0;
                GameOver = true;
                Running = false;
                Message = "Game over";
            }
        }

        private void Emit(string evt)
        {
            try { Feedback?.Invoke(evt); } catch { }
        }
    }
}
