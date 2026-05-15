"use client";

import { useEffect, useRef } from "react";
import * as Phaser from "phaser";
import { ASSET_PATHS } from "@/game/assetPaths";
import { BALL_ARCHETYPES } from "@/game/ballData";
import { ARENA_MAPS, createMapSeed } from "@/game/mapData";
import { between, createRng, pick } from "@/game/rng";
import { FIRE_ACTIVE_COOLDOWN_MS, FIRE_ULTIMATE_COOLDOWN_MS, updateFireBallSkills } from "@/game/skills/fireBallSkills";
import { GOKU_AWAKENING_COOLDOWN_MS, GOKU_AWAKENING_EVASION_BONUS, GOKU_DASH_COOLDOWN_MS, GOKU_WAVE_COOLDOWN_MS, registerGokuDamageTaken, registerGokuDashHit, setGokuDashAngle, triggerGokuAftershock, tryGokuLightDodge, updateGokuBallSkills } from "@/game/skills/gokuBallSkills";
import { ICE_CLUB_COOLDOWN_MS, ICE_SPIKE_COOLDOWN_MS, updateIceBallSkills } from "@/game/skills/iceBallSkills";
import { GATLING_COOLDOWN_MS, GEAR_5_COOLDOWN_MS, GIANT_PUNCH_COOLDOWN_MS, getLuffyCollisionDamageMultiplier, RUBBER_PISTOL_COOLDOWN_MS, triggerLuffyRubberCounter, updateLuffyBallSkills } from "@/game/skills/luffyBallSkills";
import { cleanupNarutoSummons, KURAMA_STAMPEDE_COOLDOWN_MS, MULTI_SHADOW_CLONE_RUSH_COOLDOWN_MS, SHADOW_CLONE_PASSIVE_COOLDOWN_MS, TOAD_SUMMON_COOLDOWN_MS, updateNarutoBallSkills } from "@/game/skills/narutoBallSkills";
import type { NarutoCloneActor, NarutoKuramaActor, NarutoToadActor, SkillContext } from "@/game/skills/types";
import { VfxManager } from "@/game/vfx/VfxManager";
import type { ArenaTone, BallKind, BallRuntime, BattleStats, SandboxConfig, StatusType } from "@/game/types";
import { useGameStore } from "@/store/useGameStore";

type BallActor = {
  data: BallRuntime;
  body: Phaser.Physics.Arcade.Body;
  sprite: Phaser.GameObjects.Arc;
  visual: Phaser.GameObjects.Image;
  hpBar: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hpText: Phaser.GameObjects.Text;
  lastHitAt: number;
  lastWallBounceAt: number;
  lastFireTrailAt: number;
  lastIceSpikeAt: number;
  lastGokuTrailAt: number;
  lastGokuBurstAt: number;
  lastGokuDashHitAt: number;
  gokuChargeUntil: number;
  gokuDashUntil: number;
  gokuDashHits: number;
  gokuDashAngle: number;
  gokuBeamChargeUntil: number;
  gokuBeamFireUntil: number;
  gokuBeamAngle: number;
  nextGokuBeamAt: number;
  gokuAwakenUntil: number;
  gokuDamageWindowStartAt: number;
  gokuDamageWindowAmount: number;
  lastLuffyPunchAt: number;
  nextLuffyGatlingAt: number;
  nextLuffyGiantAt: number;
  luffyGearUntil: number;
  luffyActionLockUntil: number;
  luffyBaseSize: number;
  nextNarutoCloneAt: number;
  nextNarutoRushAt: number;
  nextNarutoToadAt: number;
  nextNarutoKuramaAt: number;
  narutoActionLockUntil: number;
  narutoKuramaChargeUntil: number;
  narutoSageUntil: number;
  narutoLastTrailAt: number;
  narutoComboTargetId: string;
  narutoComboWindowUntil: number;
  narutoComboCount: number;
  narutoClones: NarutoCloneActor[];
  narutoToad?: NarutoToadActor;
  narutoKurama?: NarutoKuramaActor;
  iceAuraVisual?: Phaser.GameObjects.Image;
  gokuAuraVisual?: Phaser.GameObjects.Image;
  luffyAuraVisual?: Phaser.GameObjects.Image;
  nextActiveAt: number;
  nextUltimateAt: number;
  ultimateUsed: boolean;
  speedMultiplier: number;
  eliminated: boolean;
};

type HazardZone = {
  shape: Phaser.GameObjects.Arc;
  expiresAt: number;
  damagePerSecond: number;
  status: StatusType;
  ownerId?: string;
  ownerTeam?: number;
};

type DamageOptions = {
  respectImmunity?: boolean;
  triggerImmunity?: boolean;
  immunityMs?: number;
};

const MIN_COLLISION_SOUND_INTERVAL = 80;

const DEFAULT_SOUND_CONFIG = {
  hitLight: {
    volume: 0.25,
    rateMin: 0.96,
    rateMax: 1.04
  },
  hitMedium: {
    volume: 0.35,
    rateMin: 0.94,
    rateMax: 1.06
  },
  hitHeavy: {
    volume: 0.5,
    rateMin: 0.92,
    rateMax: 1.03
  },
  wallBounce: {
    volume: 0.25,
    rateMin: 0.95,
    rateMax: 1.08
  },
  skillPop: {
    volume: 0.3,
    rateMin: 0.95,
    rateMax: 1.05
  }
} as const;

type DefaultSoundName = keyof typeof DEFAULT_SOUND_CONFIG;

const DEFAULT_SOUND_KEYS: Record<DefaultSoundName, string> = {
  hitLight: "sfx-hit-light",
  hitMedium: "sfx-hit-medium",
  hitHeavy: "sfx-hit-heavy",
  wallBounce: "sfx-wall-bounce",
  skillPop: "sfx-skill-pop"
};

const DEFAULT_SOUND_NAMES_BY_KEY = Object.fromEntries(Object.entries(DEFAULT_SOUND_KEYS).map(([name, key]) => [key, name])) as Record<string, DefaultSoundName>;

const ARENA_TONE_PALETTES: Record<ArenaTone, { tone: number; line: number; lineAlpha: number; accentAlpha: number; road: number; roadLine: number }> = {
  dark: { tone: 0x101116, line: 0x303648, lineAlpha: 0.38, accentAlpha: 0.65, road: 0x303743, roadLine: 0xf3f0dc },
  slate: { tone: 0x252a35, line: 0x667084, lineAlpha: 0.34, accentAlpha: 0.72, road: 0x454b59, roadLine: 0xf5e9b8 },
  light: { tone: 0xe8edf4, line: 0xaeb8c8, lineAlpha: 0.5, accentAlpha: 0.82, road: 0xc9d1df, roadLine: 0xffffff },
  paper: { tone: 0xf5f0e6, line: 0xcdbf9e, lineAlpha: 0.44, accentAlpha: 0.82, road: 0xd8ccb7, roadLine: 0xffffff }
};

type BallBattleWindow = Window & {
  __ballBattlePhaserGame?: Phaser.Game;
};

export function GameCanvas({ config, runId }: { config: SandboxConfig; runId: number }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const setStats = useGameStore((state) => state.setStats);

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current,
      backgroundColor: "#101116",
      scale: {
        mode: Phaser.Scale.RESIZE,
        width: hostRef.current.clientWidth,
        height: hostRef.current.clientHeight
      },
      physics: {
        default: "arcade",
        arcade: {
          debug: false,
          fps: 60
        }
      },
      scene: [new BattleScene(config, setStats)]
    });
    (window as BallBattleWindow).__ballBattlePhaserGame = game;

    return () => {
      if ((window as BallBattleWindow).__ballBattlePhaserGame === game) {
        delete (window as BallBattleWindow).__ballBattlePhaserGame;
      }
      game.destroy(true);
    };
  }, [config, runId, setStats]);

  return <div ref={hostRef} className="game-canvas h-full min-h-[520px] w-full xl:min-h-0" />;
}

class BattleScene extends Phaser.Scene {
  private readonly config: SandboxConfig;
  private readonly emitStats: (stats: BattleStats) => void;
  private rng: () => number = Math.random;
  private mapGraphics?: Phaser.GameObjects.Graphics;
  private balls: BallActor[] = [];
  private hazards: HazardZone[] = [];
  private obstacles: Phaser.GameObjects.Rectangle[] = [];
  private eventFeed: string[] = [];
  private damageLog: BattleStats["damageLog"] = [];
  private damageTotals = new Map<string, { team: number | null; source: string; reason: string; amount: number }>();
  private startedAt = 0;
  private nextEventAt = 0;
  private nextWallPulseAt = 0;
  private countdownStartedAt = 0;
  private battleActive = false;
  private statsEveryMs = 0;
  private lastSoundByKey = new Map<string, number>();
  private lastCollisionSoundAt = 0;
  private winner: string | null = null;
  private endedAt: number | null = null;
  private winnerOverlay?: Phaser.GameObjects.Container;
  private countdownOverlay?: Phaser.GameObjects.Container;
  private battleMusic?: Phaser.Sound.BaseSound;
  private vfx!: VfxManager;
  private map = ARENA_MAPS.city;
  private arenaBounds = new Phaser.Geom.Rectangle(36, 36, 900, 620);
  private wallInset = 0;
  private wallPulseGraphics?: Phaser.GameObjects.Graphics;

  constructor(config: SandboxConfig, emitStats: (stats: BattleStats) => void) {
    super(`BattleScene-${config.seed}`);
    this.config = config;
    this.emitStats = emitStats;
  }

  preload() {
    this.load.image("ball-model", ASSET_PATHS.balls.shared.model);
    this.load.svg("goku-ball-model", ASSET_PATHS.balls.goku.model, { width: 128, height: 128 });
    this.load.svg("goku-ball-awakened-model", ASSET_PATHS.balls.goku.awakenedModel, { width: 128, height: 128 });
    this.load.svg("goku-aura-yellow", ASSET_PATHS.balls.goku.auraYellow, { width: 256, height: 320 });
    this.load.svg("goku-aura-blue", ASSET_PATHS.balls.goku.auraBlue, { width: 256, height: 320 });
    this.load.image("goku-awakened-aura", ASSET_PATHS.balls.goku.awakenedAura);
    this.load.image("goku-wave", ASSET_PATHS.balls.goku.wave);
    this.load.audio("goku-teleport-sfx", ASSET_PATHS.balls.goku.teleportSfx);
    this.load.audio("goku-grab-sfx", ASSET_PATHS.balls.goku.grabSfx);
    this.load.audio("goku-kamehameha-sfx", ASSET_PATHS.balls.goku.kamehamehaSfx);
    this.load.audio("goku-heavy-punch-sfx", ASSET_PATHS.balls.goku.heavyPunchSfx);
    this.load.svg("luffy-ball-model", ASSET_PATHS.balls.luffy.model, { width: 128, height: 128 });
    this.load.svg("luffy-gear5-ball-model", ASSET_PATHS.balls.luffy.gear5Model, { width: 128, height: 128 });
    this.load.image("luffy-gear5-aura", ASSET_PATHS.balls.luffy.gear5Aura);
    this.load.image("luffy-pistol-fist", ASSET_PATHS.balls.luffy.pistolFist);
    this.load.image("luffy-gatling-fist", ASSET_PATHS.balls.luffy.gatlingFist);
    this.load.image("luffy-giant-fist", ASSET_PATHS.balls.luffy.giantFist);
    this.load.image("luffy-bajrang-fist", ASSET_PATHS.balls.luffy.bajrangFist);
    this.load.image("luffy-bajrang-impact", ASSET_PATHS.balls.luffy.bajrangImpact);
    this.load.image("luffy-stretch-whip", ASSET_PATHS.balls.luffy.stretchWhip);
    this.load.image("luffy-impact-small", ASSET_PATHS.balls.luffy.impactSmall);
    this.load.image("luffy-impact-medium", ASSET_PATHS.balls.luffy.impactMedium);
    this.load.image("luffy-impact-large", ASSET_PATHS.balls.luffy.impactLarge);
    this.load.image("luffy-gear-ring", ASSET_PATHS.balls.luffy.gearRing);
    this.load.image("luffy-rubber-spiral", ASSET_PATHS.balls.luffy.rubberSpiral);
    this.load.image("luffy-giant-impact", ASSET_PATHS.balls.luffy.giantImpact);
    this.load.audio("luffy-attack-sfx", ASSET_PATHS.balls.luffy.attackSfx);
    this.load.audio("luffy-stretch-sfx", ASSET_PATHS.balls.luffy.stretchSfx);
    this.load.audio("luffy-gomu-sfx", ASSET_PATHS.balls.luffy.gomuSfx);
    this.load.svg("naruto-ball-model", ASSET_PATHS.balls.naruto.model, { width: 128, height: 128 });
    this.load.svg("naruto-chakra-model", ASSET_PATHS.balls.naruto.chakraModel, { width: 128, height: 128 });
    this.load.svg("naruto-clone", ASSET_PATHS.balls.naruto.clone, { width: 128, height: 128 });
    this.load.image("naruto-toad", ASSET_PATHS.balls.naruto.toad);
    ASSET_PATHS.balls.naruto.toads.forEach((path, index) => {
      this.load.image(`naruto-toad-${index}`, path);
    });
    this.load.image("naruto-kurama", ASSET_PATHS.balls.naruto.kurama);
    this.load.image("naruto-kunai", ASSET_PATHS.balls.naruto.kunai);
    this.load.image("naruto-shuriken", ASSET_PATHS.balls.naruto.shuriken);
    this.load.image("naruto-rasengan", ASSET_PATHS.balls.naruto.rasengan);
    this.load.image("naruto-rasengan-projectile", ASSET_PATHS.balls.naruto.rasenganProjectile);
    this.load.image("naruto-rasengan-impact", ASSET_PATHS.balls.naruto.rasenganImpact);
    this.load.image("naruto-chakra-burst", ASSET_PATHS.balls.naruto.chakraBurst);
    this.load.image("naruto-chakra-swipe", ASSET_PATHS.balls.naruto.chakraSwipe);
    this.load.image("naruto-clone-smoke", ASSET_PATHS.balls.naruto.cloneSmoke);
    this.load.image("naruto-sage-aura-sweep", ASSET_PATHS.balls.naruto.sageAuraSweep);
    this.load.image("naruto-sage-mode-aura", ASSET_PATHS.balls.naruto.sageModeAura);
    this.load.image("naruto-kurama-claw-swipe", ASSET_PATHS.balls.naruto.kuramaClawSwipe);
    this.load.image("naruto-kurama-impact", ASSET_PATHS.balls.naruto.kuramaImpact);
    this.load.image("naruto-toad-boss-slam-vfx", ASSET_PATHS.balls.naruto.toadBossSlam);
    this.load.image("naruto-toad-elder-seal-vfx", ASSET_PATHS.balls.naruto.toadElderSeal);
    this.load.image("naruto-toad-guard-crush-vfx", ASSET_PATHS.balls.naruto.toadGuardCrush);
    this.load.image("naruto-toad-ninja-slash-vfx", ASSET_PATHS.balls.naruto.toadNinjaSlash);
    this.load.image("naruto-toad-amulet-pulse-vfx", ASSET_PATHS.balls.naruto.toadAmuletPulse);
    this.load.image("naruto-toad-mystic-smoke-vfx", ASSET_PATHS.balls.naruto.toadMysticSmoke);
    this.load.image("naruto-toad-fire-breath-vfx", ASSET_PATHS.balls.naruto.toadFireBreath);
    this.load.image("naruto-toad-bubble-shot-vfx", ASSET_PATHS.balls.naruto.toadBubbleShot);
    this.load.audio("naruto-skill-effect-sfx", ASSET_PATHS.balls.naruto.skillEffectSfx);
    this.load.audio("naruto-rasengan-sfx", ASSET_PATHS.balls.naruto.rasenganSfx);
    this.load.audio("naruto-clone-sfx", ASSET_PATHS.balls.naruto.cloneSfx);
    this.load.image("impact-particle", ASSET_PATHS.vfx.impactParticle);
    this.load.image("block-large", ASSET_PATHS.maps.shared.blockLarge);
    this.load.image("block-square", ASSET_PATHS.maps.shared.blockSquare);
    this.load.image("laser", ASSET_PATHS.maps.shared.laser);
    this.load.image("laser-shooter", ASSET_PATHS.maps.shared.laserShooter);
    this.load.image("fx-fire", ASSET_PATHS.vfx.fire);
    this.load.image("fx-smoke", ASSET_PATHS.vfx.smoke);
    this.load.image("fx-spark", ASSET_PATHS.vfx.spark);
    this.load.image("fx-shockwave", ASSET_PATHS.vfx.shockwave);
    this.load.image("fx-slash", ASSET_PATHS.vfx.slash);
    this.load.image("fx-trace", ASSET_PATHS.vfx.trace);
    this.load.image("fx-magic", ASSET_PATHS.vfx.magic);
    this.load.audio("sfx-hit-light", ASSET_PATHS.sfx.hitLight);
    this.load.audio("sfx-hit-medium", ASSET_PATHS.sfx.hitMedium);
    this.load.audio("sfx-hit-heavy", ASSET_PATHS.sfx.hitHeavy);
    this.load.audio("sfx-wall-bounce", ASSET_PATHS.sfx.wallBounce);
    this.load.audio("sfx-skill-pop", ASSET_PATHS.sfx.skillPop);
    this.load.audio("battle-music", ASSET_PATHS.sfx.battleMusic);
  }

  create() {
    this.map = ARENA_MAPS[this.config.mapType];
    this.rng = createRng(`${this.config.seed}:${this.config.mapType}:${this.getPlannedBallCount()}:${this.config.teamCount}:${this.config.battleMode}`);
    this.vfx = new VfxManager(this, this.rng);
    this.startedAt = this.time.now;
    this.countdownStartedAt = this.time.now;
    this.nextEventAt = Number.POSITIVE_INFINITY;
    this.nextWallPulseAt = Number.POSITIVE_INFINITY;
    this.physics.world.timeScale = 1 / this.config.simulationSpeed;

    this.drawMap();
    this.refreshBounds();
    this.spawnBalls();
    this.createObstacles();
    this.physics.add.collider(
      this.balls.map((ball) => ball.sprite),
      this.balls.map((ball) => ball.sprite),
      (a, b) => this.handleBallCollision(a as Phaser.GameObjects.Arc, b as Phaser.GameObjects.Arc)
    );
    this.scale.on("resize", this.handleResize, this);
    this.pushEvent(`${this.map.name} loaded - seed ${this.config.seed}`);
    this.physics.pause();
    this.playBattleMusic();
    this.startCountdown();
  }

  update(time: number, delta: number) {
    if (!this.endedAt && this.battleActive) {
      this.applyPassiveForces(delta);
      this.applyStatusTicks(time, delta);
      this.updateHazards(time, delta);
      this.updateBallSkills(time);
      this.resolveActiveGokuDashBounds(time);
      this.keepCombatMoving();
    }
    this.updateBallHud();

    if (!this.endedAt && this.battleActive && time >= this.nextEventAt) {
      if (this.map.eventNames.length > 0) {
        this.triggerMapEvent(time);
      }
      this.nextEventAt = time + this.config.eventFrequency * 1000 * between(0.75, 1.35, this.rng);
    }

    if (!this.endedAt && this.battleActive && this.config.battleMode === "duel" && this.config.wallCompressionEnabled && time >= this.nextWallPulseAt) {
      this.pulseWalls();
      this.nextWallPulseAt = time + 5000;
    }

    if (time >= this.statsEveryMs) {
      this.emitStats(this.collectStats(time));
      this.statsEveryMs = time + 400;
    }

    if (this.battleActive) {
      this.checkWinner(time);
    }
  }

  private handleResize(gameSize: Phaser.Structs.Size) {
    this.drawMap();
    this.refreshBounds();
  }

  private playBattleMusic() {
    if (!this.config.bgmEnabled || !this.cache.audio.exists("battle-music")) {
      return;
    }

    this.battleMusic = this.sound.add("battle-music", { loop: true, volume: 0.18 });
    this.battleMusic.play();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.battleMusic?.stop();
      this.battleMusic?.destroy();
      this.battleMusic = undefined;
    });
  }

  private stopBattleMusic() {
    if (!this.battleMusic?.isPlaying) {
      return;
    }

    this.battleMusic.stop();
  }

  private startCountdown() {
    const labels = ["3", "2", "1", "FIGHT"];
    labels.forEach((label, index) => {
      this.time.delayedCall(index * 850, () => this.showCountdownLabel(label));
    });
    this.time.delayedCall(labels.length * 850, () => this.beginBattle());
  }

  private showCountdownLabel(label: string) {
    this.countdownOverlay?.destroy();
    const x = this.scale.width / 2;
    const y = this.scale.height / 2;
    const isFight = label === "FIGHT";
    const backdrop = this.add.rectangle(0, 0, isFight ? 360 : 190, isFight ? 126 : 154, 0x080a10, 0.72).setStrokeStyle(3, isFight ? 0xf5c84b : this.map.accent, 0.95);
    const text = this.add
      .text(0, isFight ? -4 : -10, label, {
        color: isFight ? "#f5c84b" : "#ffffff",
        fontFamily: "Arial",
        fontSize: isFight ? "54px" : "86px",
        fontStyle: "bold"
      })
      .setOrigin(0.5);
    text.setStroke("#101116", isFight ? 9 : 12);
    text.setShadow(0, 6, "#000000", 12, true, true);
    const subtitle = this.add
      .text(0, isFight ? 42 : 52, isFight ? "Battle begins" : "Ready", {
        color: "#a7afc2",
        fontFamily: "Arial",
        fontSize: "15px",
        fontStyle: "bold"
      })
      .setOrigin(0.5);

    this.countdownOverlay = this.add.container(x, y, [backdrop, text, subtitle]).setDepth(90).setAlpha(0).setScale(0.82);
    this.tweens.add({
      targets: this.countdownOverlay,
      alpha: { from: 0, to: 1 },
      scale: { from: 0.82, to: 1 },
      duration: 160,
      ease: "Back.easeOut"
    });
    this.tweens.add({
      targets: this.countdownOverlay,
      alpha: 0,
      scale: 1.08,
      delay: 620,
      duration: 210,
      ease: "Cubic.easeIn"
    });
  }

  private beginBattle() {
    if (this.battleActive || this.endedAt) {
      return;
    }

    const timerOffset = this.time.now - this.countdownStartedAt;
    this.shiftBattleTimers(timerOffset);
    this.startedAt = this.time.now;
    this.nextEventAt = this.time.now + this.config.eventFrequency * 1000;
    this.nextWallPulseAt = this.time.now + 5000;
    this.battleActive = true;
    this.countdownOverlay?.destroy();
    this.countdownOverlay = undefined;
    this.physics.resume();
    this.pushEvent("Battle begins");
  }

  private shiftBattleTimers(offset: number) {
    for (const ball of this.balls) {
      ball.data.shieldUntil = this.shiftTimer(ball.data.shieldUntil, offset);
      for (const status of Object.keys(ball.data.statusUntil) as StatusType[]) {
        const statusUntil = ball.data.statusUntil[status];
        if (statusUntil !== undefined) {
          ball.data.statusUntil[status] = this.shiftTimer(statusUntil, offset);
        }
      }
      ball.data.damageImmuneUntil = this.shiftTimer(ball.data.damageImmuneUntil, offset);
      ball.lastHitAt = this.shiftTimer(ball.lastHitAt, offset);
      ball.lastWallBounceAt = this.shiftTimer(ball.lastWallBounceAt, offset);
      ball.lastFireTrailAt = this.shiftTimer(ball.lastFireTrailAt, offset);
      ball.lastIceSpikeAt = this.shiftTimer(ball.lastIceSpikeAt, offset);
      ball.lastGokuTrailAt = this.shiftTimer(ball.lastGokuTrailAt, offset);
      ball.lastGokuBurstAt = this.shiftTimer(ball.lastGokuBurstAt, offset);
      ball.lastGokuDashHitAt = this.shiftTimer(ball.lastGokuDashHitAt, offset);
      ball.gokuDamageWindowStartAt = this.shiftTimer(ball.gokuDamageWindowStartAt, offset);
      ball.nextActiveAt = this.shiftTimer(ball.nextActiveAt, offset);
      ball.nextUltimateAt = this.shiftTimer(ball.nextUltimateAt, offset);
      ball.nextGokuBeamAt = this.shiftTimer(ball.nextGokuBeamAt, offset);
      ball.lastLuffyPunchAt = this.shiftTimer(ball.lastLuffyPunchAt, offset);
      ball.nextLuffyGatlingAt = this.shiftTimer(ball.nextLuffyGatlingAt, offset);
      ball.nextLuffyGiantAt = this.shiftTimer(ball.nextLuffyGiantAt, offset);
      ball.nextNarutoCloneAt = this.shiftTimer(ball.nextNarutoCloneAt, offset);
      ball.nextNarutoRushAt = this.shiftTimer(ball.nextNarutoRushAt, offset);
      ball.nextNarutoToadAt = this.shiftTimer(ball.nextNarutoToadAt, offset);
      ball.nextNarutoKuramaAt = this.shiftTimer(ball.nextNarutoKuramaAt, offset);
    }
  }

  private shiftTimer(value: number, offset: number) {
    return value === 0 || !Number.isFinite(value) ? value : value + offset;
  }

  private drawMap() {
    const width = this.scale.width;
    const height = this.scale.height;
    const palette = ARENA_TONE_PALETTES[this.config.arenaTone];
    this.arenaBounds = new Phaser.Geom.Rectangle(36, 36, Math.max(280, width - 72), Math.max(280, height - 72));

    this.mapGraphics?.destroy();
    const g = this.add.graphics();
    this.mapGraphics = g;
    g.setDepth(-10);
    g.fillStyle(palette.tone, 1);
    g.fillRect(0, 0, width, height);
    g.lineStyle(1, palette.line, palette.lineAlpha);

    const gap = this.config.mapType === "electric" ? 42 : 64;
    for (let x = 0; x < width; x += gap) {
      g.lineBetween(x, 0, x, height);
    }
    for (let y = 0; y < height; y += gap) {
      g.lineBetween(0, y, width, y);
    }

    g.lineStyle(6, this.map.accent, palette.accentAlpha);
    g.strokeRoundedRect(this.arenaBounds.x, this.arenaBounds.y, this.arenaBounds.width, this.arenaBounds.height, 8);
    this.drawWallPulseBounds();

    if (this.config.mapType === "city") {
      g.fillStyle(palette.road, 0.9);
      g.fillRect(0, height * 0.48, width, 78);
      g.lineStyle(3, palette.roadLine, 0.6);
      for (let x = 24; x < width; x += 86) {
        g.lineBetween(x, height * 0.54, x + 42, height * 0.54);
      }
    }

    if (this.config.mapType === "ice") {
      g.lineStyle(2, 0xb9f2ff, 0.28);
      for (let i = 0; i < 14; i += 1) {
        const x = between(70, width - 70, this.rng);
        const y = between(70, height - 70, this.rng);
        g.lineBetween(x - 18, y, x + 24, y + between(-18, 18, this.rng));
      }
    }
  }

  private createObstacles() {
    if (this.config.mapType === "plain") {
      return;
    }

    const seed = createMapSeed(this.config.seed, this.config.mapType, this.config.eventFrequency);
    const count = Math.round(seed.obstacleDensity * (this.config.battleMode === "duel" ? 4 : 7));
    this.obstacles = [];

    for (let i = 0; i < count; i += 1) {
      const x = between(this.arenaBounds.left + 80, this.arenaBounds.right - 80, this.rng);
      const y = between(this.arenaBounds.top + 80, this.arenaBounds.bottom - 80, this.rng);
      const w = between(42, 92, this.rng);
      const h = between(18, 64, this.rng);
      const rect = this.add.rectangle(x, y, w, h, this.map.line, 0.82).setStrokeStyle(2, this.map.accent, 0.55);
      rect.setDepth(2);
      this.decorateObstacle(x, y, w, h, i);
      this.physics.add.existing(rect, true);
      this.obstacles.push(rect);
    }

    this.physics.add.collider(
      this.balls.map((ball) => ball.sprite),
      this.obstacles,
      (ballObject, obstacleObject) => this.handleObstacleCollision(ballObject as Phaser.GameObjects.Arc, obstacleObject as Phaser.GameObjects.Rectangle)
    );
  }

  private spawnBalls() {
    const spawnPlan = this.createSpawnPlan();

    for (let i = 0; i < spawnPlan.length; i += 1) {
      const plan = spawnPlan[i];
      const template = BALL_ARCHETYPES.find((ball) => ball.kind === plan.kind) ?? BALL_ARCHETYPES[0];
      const team = plan.team;
      const mapBonus = this.getMapBonus(template.kind);
      const size = Math.max(9, Math.round(template.size * this.config.ballSizeScale));
      const spawnTime = this.time.now;
      const data: BallRuntime = {
        ...template,
        size,
        hp: Math.round(template.hp * mapBonus.hp),
        attack: Math.round(template.attack * mapBonus.attack),
        speed: Math.round(template.speed * mapBonus.speed),
        id: `${template.kind}-${i}`,
        team,
        maxHp: Math.round(template.hp * mapBonus.hp),
        currentHp: Math.round(template.hp * mapBonus.hp),
        kills: 0,
        damageDealt: 0,
        baseDefense: template.defense,
        baseDamageAvoidChance: template.evasion,
        damageAvoidChance: template.evasion,
        damageAvoidLabel: "EVADE",
        damageImmuneUntil: 0,
        statusUntil: {},
        shieldUntil: template.kind === "shield" ? spawnTime + 3000 : 0
      };

      const spawnPoint = this.getSpawnPoint(i, spawnPlan.length);
      const x = spawnPoint.x;
      const y = spawnPoint.y;
      const sprite = this.add.circle(x, y, data.size, data.color, 0.18).setStrokeStyle(3, this.teamColor(team), 0.95);
      sprite.setDepth(5);
      const visualKey = data.kind === "goku" ? "goku-ball-model" : data.kind === "luffy" ? "luffy-ball-model" : data.kind === "naruto" ? "naruto-ball-model" : "ball-model";
      const visualScale = data.kind === "goku" ? 2.45 : data.kind === "luffy" ? 2.65 : data.kind === "naruto" ? 2.62 : 2.35;
      const visual = this.add.image(x, y, visualKey).setDepth(6).setDisplaySize(data.size * visualScale, data.size * visualScale);
      if (data.kind !== "goku" && data.kind !== "luffy" && data.kind !== "naruto") {
        visual.setTint(data.color);
      }
      const label = this.add
        .text(x, y - 3, this.getBallShortName(data.name), {
          color: "#ffffff",
          fontFamily: "Arial",
          fontSize: "10px",
          fontStyle: "bold"
        })
        .setOrigin(0.5)
        .setDepth(9);
      label.setStroke("#101116", 4);
      const hpText = this.add
        .text(x, y + 9, `${Math.ceil(data.currentHp)}`, {
          color: "#ffffff",
          fontFamily: "Arial",
          fontSize: "10px",
          fontStyle: "bold"
        })
        .setOrigin(0.5)
        .setDepth(9);
      hpText.setStroke("#101116", 4);
      const hpBar = this.add.graphics();
      hpBar.setDepth(8);
      const gokuAuraVisual = data.kind === "goku" ? this.add.image(x, y, "goku-aura-yellow").setDepth(4.5).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0) : undefined;
      const luffyAuraVisual = data.kind === "luffy" ? this.add.image(x, y, "luffy-gear5-aura").setDepth(4.5).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0) : undefined;

      this.physics.add.existing(sprite);
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      body.setCircle(data.size);
      body.setMass(data.mass);
      body.setBounce(data.bounce * this.map.bounce);
      body.setCollideWorldBounds(true, data.bounce, data.bounce);
      body.onWorldBounds = true;
      const angle = between(0, Math.PI * 2, this.rng);
      body.setVelocity(Math.cos(angle) * data.speed, Math.sin(angle) * data.speed);
      body.setDrag(data.speed * this.map.friction);
      body.setMaxVelocity(data.kind === "goku" ? data.speed * 5 : data.speed * 1.35);

      sprite.setData("actorIndex", this.balls.length);
      this.balls.push({
        data,
        body,
        sprite,
        visual,
        hpBar,
        label,
        hpText,
        lastHitAt: 0,
        lastWallBounceAt: 0,
        lastFireTrailAt: 0,
        lastIceSpikeAt: spawnTime,
        lastGokuTrailAt: 0,
        lastGokuBurstAt: 0,
        lastGokuDashHitAt: 0,
        gokuChargeUntil: 0,
        gokuDashUntil: 0,
        gokuDashHits: 0,
        gokuDashAngle: 0,
        gokuBeamChargeUntil: 0,
        gokuBeamFireUntil: 0,
        gokuBeamAngle: 0,
        nextGokuBeamAt: this.getRandomInitialCooldownUntil(spawnTime, GOKU_WAVE_COOLDOWN_MS),
        gokuAwakenUntil: 0,
        gokuDamageWindowStartAt: spawnTime,
        gokuDamageWindowAmount: 0,
        lastLuffyPunchAt: this.getRandomInitialLastCastAt(spawnTime, RUBBER_PISTOL_COOLDOWN_MS),
        nextLuffyGatlingAt: this.getRandomInitialCooldownUntil(spawnTime, GATLING_COOLDOWN_MS),
        nextLuffyGiantAt: this.getRandomInitialCooldownUntil(spawnTime, GIANT_PUNCH_COOLDOWN_MS),
        luffyGearUntil: 0,
        luffyActionLockUntil: 0,
        luffyBaseSize: size,
        nextNarutoCloneAt: this.getRandomInitialCooldownUntil(spawnTime, SHADOW_CLONE_PASSIVE_COOLDOWN_MS),
        nextNarutoRushAt: this.getRandomInitialCooldownUntil(spawnTime, MULTI_SHADOW_CLONE_RUSH_COOLDOWN_MS),
        nextNarutoToadAt: this.getRandomInitialCooldownUntil(spawnTime, TOAD_SUMMON_COOLDOWN_MS),
        nextNarutoKuramaAt: this.getRandomInitialCooldownUntil(spawnTime, KURAMA_STAMPEDE_COOLDOWN_MS),
        narutoActionLockUntil: 0,
        narutoKuramaChargeUntil: 0,
        narutoSageUntil: 0,
        narutoLastTrailAt: 0,
        narutoComboTargetId: "",
        narutoComboWindowUntil: 0,
        narutoComboCount: 0,
        narutoClones: [],
        gokuAuraVisual,
        luffyAuraVisual,
        nextActiveAt: this.getInitialActiveCooldownUntil(data.kind, spawnTime),
        nextUltimateAt: this.getInitialUltimateCooldownUntil(data.kind, spawnTime),
        ultimateUsed: false,
        speedMultiplier: 1,
        eliminated: false
      });
    }

    this.physics.world.on("worldbounds", this.handleWorldBounds, this);
  }

  private handleWorldBounds(body: Phaser.Physics.Arcade.Body) {
    const sprite = body.gameObject as Phaser.GameObjects.Arc;
    const actorIndex = sprite.getData("actorIndex");
    const actor = this.balls[actorIndex];
    const now = this.time.now;

    if (!actor || actor.data.currentHp <= 0) {
      return;
    }

    if (actor.data.kind === "goku" && actor.gokuDashUntil > now) {
      actor.lastWallBounceAt = now;
      registerGokuDashHit(this.createSkillContext(), actor, "wall", now);
      this.reflectGokuDashFromWall(actor);
      return;
    }

    if (now - actor.lastWallBounceAt < 90) {
      return;
    }

    actor.lastWallBounceAt = now;
    this.playDefaultSound("wallBounce", 120);
    if (actor.data.kind === "goku") {
      registerGokuDashHit(this.createSkillContext(), actor, "wall", now);
    }
    const baseSpeed = Math.max(actor.body.velocity.length(), actor.data.speed * 0.75);
    const speed = Math.min(baseSpeed * 1.06 + 8, actor.data.speed * 1.9);
    const currentAngle = Math.atan2(actor.body.velocity.y, actor.body.velocity.x);
    const jitter = between(0.16, 0.42, this.rng) * (this.rng() > 0.5 ? 1 : -1);
    const centerAngle = Phaser.Math.Angle.Between(actor.sprite.x, actor.sprite.y, this.getCurrentBounds().centerX, this.getCurrentBounds().centerY);
    const angle = Phaser.Math.Angle.RotateTo(currentAngle, centerAngle, 0.38) + jitter;

    actor.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
  }

  private getInitialActiveCooldownUntil(kind: BallKind, time: number) {
    if (kind === "goku") {
      return this.getRandomInitialCooldownUntil(time, GOKU_DASH_COOLDOWN_MS);
    }
    if (kind === "fire") {
      return this.getRandomInitialCooldownUntil(time, FIRE_ACTIVE_COOLDOWN_MS);
    }
    if (kind === "ice") {
      return this.getRandomInitialCooldownUntil(time, ICE_CLUB_COOLDOWN_MS);
    }
    if (kind === "naruto") {
      return this.getRandomInitialCooldownUntil(time, 5000);
    }

    return time;
  }

  private getInitialUltimateCooldownUntil(kind: BallKind, time: number) {
    if (kind === "goku") {
      return this.getRandomInitialCooldownUntil(time, GOKU_AWAKENING_COOLDOWN_MS);
    }
    if (kind === "fire") {
      return this.getRandomInitialCooldownUntil(time, FIRE_ULTIMATE_COOLDOWN_MS);
    }
    if (kind === "luffy") {
      return this.getRandomInitialCooldownUntil(time, GEAR_5_COOLDOWN_MS);
    }
    if (kind === "naruto") {
      return this.getRandomInitialCooldownUntil(time, KURAMA_STAMPEDE_COOLDOWN_MS);
    }

    return time;
  }

  private getRandomInitialCooldownUntil(time: number, cooldownMs: number) {
    return time + cooldownMs * between(0.15, 1, this.rng);
  }

  private getRandomInitialLastCastAt(time: number, cooldownMs: number) {
    const remaining = cooldownMs * between(0.15, 1, this.rng);
    return time - (cooldownMs - remaining);
  }

  private handleBallCollision(firstSprite: Phaser.GameObjects.Arc, secondSprite: Phaser.GameObjects.Arc) {
    const first = this.balls[firstSprite.getData("actorIndex")];
    const second = this.balls[secondSprite.getData("actorIndex")];
    const now = this.time.now;

    if (!first || !second || first.data.currentHp <= 0 || second.data.currentHp <= 0 || first.data.team === second.data.team) {
      return;
    }

    if (now - first.lastHitAt < 180 && now - second.lastHitAt < 180) {
      return;
    }

    first.lastHitAt = now;
    second.lastHitAt = now;
    const impact = Phaser.Math.Distance.Between(first.body.velocity.x, first.body.velocity.y, second.body.velocity.x, second.body.velocity.y) / 90;
    const firstDamage = this.damageBall(first, second, impact, now);
    const secondDamage = this.damageBall(second, first, impact, now);
    this.playDamageSound(Math.max(firstDamage, secondDamage));
    this.addImpactParticles((first.sprite.x + second.sprite.x) / 2, (first.sprite.y + second.sprite.y) / 2, this.map.accent);
  }

  private handleObstacleCollision(ballSprite: Phaser.GameObjects.Arc, obstacle: Phaser.GameObjects.Rectangle) {
    const actor = this.balls[ballSprite.getData("actorIndex")];
    const now = this.time.now;
    if (!actor || actor.data.kind !== "goku" || actor.data.currentHp <= 0) {
      return;
    }

    registerGokuDashHit(this.createSkillContext(), actor, "obstacle", now);
    if (actor.gokuDashUntil > now) {
      this.reflectGokuDashFromObstacle(actor, obstacle);
    }
  }

  private resolveActiveGokuDashBounds(time: number) {
    for (const actor of this.balls) {
      if (actor.data.kind !== "goku" || actor.data.currentHp <= 0 || actor.gokuDashUntil <= time) {
        continue;
      }

      const bounds = this.getCurrentBounds();
      const radius = actor.data.size;
      const nearLeft = actor.sprite.x <= bounds.left + radius + 2;
      const nearRight = actor.sprite.x >= bounds.right - radius - 2;
      const nearTop = actor.sprite.y <= bounds.top + radius + 2;
      const nearBottom = actor.sprite.y >= bounds.bottom - radius - 2;
      const vx = Math.cos(actor.gokuDashAngle);
      const vy = Math.sin(actor.gokuDashAngle);
      const movingIntoWall = (nearLeft && vx < 0) || (nearRight && vx > 0) || (nearTop && vy < 0) || (nearBottom && vy > 0);

      if (!movingIntoWall) {
        continue;
      }

      registerGokuDashHit(this.createSkillContext(), actor, "wall", time);
      this.reflectGokuDashFromWall(actor);
    }
  }

  private reflectGokuDashFromWall(actor: BallActor) {
    const bounds = this.getCurrentBounds();
    const vx = Math.cos(actor.gokuDashAngle);
    const vy = Math.sin(actor.gokuDashAngle);
    const hitLeft = actor.sprite.x <= bounds.left + actor.data.size + 3;
    const hitRight = actor.sprite.x >= bounds.right - actor.data.size - 3;
    const hitTop = actor.sprite.y <= bounds.top + actor.data.size + 3;
    const hitBottom = actor.sprite.y >= bounds.bottom - actor.data.size - 3;
    const reflectedX = hitLeft || hitRight ? -vx : vx;
    const reflectedY = hitTop || hitBottom ? -vy : vy;
    const angle = Math.atan2(reflectedY, reflectedX);
    const clampedX = Phaser.Math.Clamp(actor.sprite.x, bounds.left + actor.data.size + 4, bounds.right - actor.data.size - 4);
    const clampedY = Phaser.Math.Clamp(actor.sprite.y, bounds.top + actor.data.size + 4, bounds.bottom - actor.data.size - 4);

    actor.sprite.setPosition(clampedX, clampedY);
    actor.body.reset(clampedX, clampedY);
    actor.visual.setPosition(clampedX, clampedY);
    setGokuDashAngle(actor, this.getGokuDashAngleTowardEnemy(actor) ?? angle);
  }

  private getGokuDashAngleTowardEnemy(actor: BallActor) {
    const target = this.findNearestEnemy(actor);
    if (!target) {
      return null;
    }

    return Phaser.Math.Angle.Between(actor.sprite.x, actor.sprite.y, target.sprite.x, target.sprite.y);
  }

  private reflectGokuDashFromObstacle(actor: BallActor, obstacle: Phaser.GameObjects.Rectangle) {
    const dx = actor.sprite.x - obstacle.x;
    const dy = actor.sprite.y - obstacle.y;
    const obstacleBody = obstacle.body as Phaser.Physics.Arcade.StaticBody | undefined;
    const halfWidth = (obstacleBody?.width ?? obstacle.width) / 2;
    const halfHeight = (obstacleBody?.height ?? obstacle.height) / 2;
    const sideBias = Math.abs(dx / Math.max(1, halfWidth)) - Math.abs(dy / Math.max(1, halfHeight));
    const reflectedX = sideBias > 0 ? -actor.body.velocity.x : actor.body.velocity.x;
    const reflectedY = sideBias <= 0 ? -actor.body.velocity.y : actor.body.velocity.y;
    const angle = Math.atan2(reflectedY, reflectedX);

    actor.sprite.x += Math.cos(angle) * 8;
    actor.sprite.y += Math.sin(angle) * 8;
    actor.body.reset(actor.sprite.x, actor.sprite.y);
    actor.visual.setPosition(actor.sprite.x, actor.sprite.y);
    setGokuDashAngle(actor, angle);
  }

  private damageBall(attacker: BallActor, target: BallActor, impact: number, now: number) {
    if (target.data.kind === "goku" && tryGokuLightDodge(this.createSkillContext(), target, impact, now)) {
      this.pushDamageLog(attacker, target, 0, "Ultra Instinct dodge");
      return 0;
    }

    const crit = this.rng() < attacker.data.criticalChance;
    const shielded = target.data.shieldUntil > now;
    const saiyanAttackBonus = attacker.data.kind === "goku" && attacker.data.currentHp / attacker.data.maxHp < 0.5 ? 1.15 : 1;
    const awakenedAttackBonus = attacker.data.kind === "goku" && attacker.gokuAwakenUntil > now ? 1.18 : 1;
    const dashActive = attacker.data.kind === "goku" && attacker.gokuDashUntil > now;
    let amount = Math.max(1, attacker.data.attack * saiyanAttackBonus * awakenedAttackBonus + impact * attacker.data.mass - target.data.defense * 0.55);
    amount *= dashActive ? 2.7 : 1;
    amount *= crit ? 1.85 : 1;
    amount *= shielded ? 0.25 : 1;
    if (target.data.kind === "luffy") {
      amount *= getLuffyCollisionDamageMultiplier(target, now);
    }

    amount = this.applyDamageToBall(target, amount, "damage");
    if (amount <= 0) {
      this.pushDamageLog(attacker, target, 0, "blocked collision");
      return 0;
    }
    attacker.data.damageDealt += amount;
    this.showDamageText(target.sprite.x, target.sprite.y - target.data.size - 14, amount, crit, shielded);
    this.pushDamageLog(attacker, target, amount, `${crit ? "critical " : ""}${shielded ? "shielded " : ""}collision`.trim());

    if (target.data.kind === "goku") {
      registerGokuDamageTaken(this.createSkillContext(), target, amount, now);
    }

    if (target.data.kind === "luffy") {
      triggerLuffyRubberCounter(this.createSkillContext(), target, attacker, impact, now);
    }

    if (attacker.data.status !== "none" && attacker.data.status !== "slow" && this.rng() < 0.32) {
      target.data.statusUntil[attacker.data.status] = now + 2800;
    }

    if (attacker.data.kind === "vampire") {
      attacker.data.currentHp = Math.min(attacker.data.maxHp, attacker.data.currentHp + amount * 0.3);
    }

    if (target.data.currentHp <= 0) {
      attacker.data.kills += 1;
      this.eliminate(target, attacker);
    }

    if (attacker.data.kind === "goku") {
      if (dashActive) {
        const angle = Phaser.Math.Angle.Between(attacker.sprite.x, attacker.sprite.y, target.sprite.x, target.sprite.y);
        const knockback = 1850;
        target.body.setMaxVelocity(Math.max(target.data.speed * 7, knockback));
        target.body.setVelocity(Math.cos(angle) * knockback, Math.sin(angle) * knockback);
        this.time.delayedCall(0, () => {
          if (target.data.currentHp > 0 && target.body.enable) {
            target.body.setMaxVelocity(Math.max(target.data.speed * 7, knockback));
            target.body.setVelocity(Math.cos(angle) * knockback, Math.sin(angle) * knockback);
          }
        });
        registerGokuDashHit(this.createSkillContext(), attacker, "target", now);
      }
      triggerGokuAftershock(this.createSkillContext(), attacker, target, now);
    }

    return amount;
  }

  private applyDamageToBall(target: BallActor, amount: number, reason: string, options: DamageOptions = {}) {
    if (amount <= 0 || target.data.currentHp <= 0) {
      return 0;
    }

    const respectImmunity = options.respectImmunity ?? true;
    const triggerImmunity = options.triggerImmunity ?? true;
    const immunityMs = options.immunityMs ?? 250;

    if (respectImmunity && target.data.damageImmuneUntil > this.time.now) {
      return 0;
    }

    if (target.data.damageAvoidChance > 0 && this.rng() < target.data.damageAvoidChance) {
      this.showSkillName(target.sprite.x, target.sprite.y - target.data.size - 22, target.data.damageAvoidLabel, "#eaf7ff");
      this.addImpactParticles(target.sprite.x, target.sprite.y, 0x8ed8ff);
      if (this.rng() < 0.35) {
        this.pushEvent(`${target.data.name} evades ${reason}`);
      }
      return 0;
    }

    target.data.currentHp = Math.max(0, target.data.currentHp - amount);
    if (triggerImmunity && immunityMs > 0) {
      target.data.damageImmuneUntil = this.time.now + immunityMs;
    }
    return amount;
  }

  private eliminate(target: BallActor, attacker: BallActor | string) {
    if (target.eliminated) {
      return;
    }

    target.eliminated = true;
    target.data.currentHp = 0;
    target.hpText.setText("0");
    target.hpBar.clear();
    target.body.enable = false;
    this.playDeathAnimation(target);
    const sourceName = typeof attacker === "string" ? attacker : `${attacker.data.name} T${attacker.data.team + 1}`;
    this.pushEvent(`${sourceName} eliminated ${target.data.name} T${target.data.team + 1}`);

    if (target.data.kind === "explosive") {
      this.createHazard(target.sprite.x, target.sprite.y, 86, 900, 22, "burn", 0xff8a2b);
      this.pushEvent("Explosive death blast");
    }

    if (target.data.kind === "naruto") {
      cleanupNarutoSummons(target);
    }
  }

  private applyPassiveForces(delta: number) {
    const alive = this.balls.filter((ball) => ball.data.currentHp > 0);

    for (const ball of alive) {
      if (ball.data.kind === "luffy" && ball.luffyActionLockUntil > this.time.now) {
        ball.body.setVelocity(0, 0);
        continue;
      }

      if (ball.data.kind === "naruto" && (ball.narutoActionLockUntil > this.time.now || ball.narutoKuramaChargeUntil > this.time.now)) {
        ball.body.setVelocity(0, 0);
        continue;
      }

      if (ball.data.kind === "magnet") {
        for (const other of alive) {
          if (other === ball || other.data.team === ball.data.team) {
            continue;
          }
          const distance = Phaser.Math.Distance.Between(ball.sprite.x, ball.sprite.y, other.sprite.x, other.sprite.y);
          if (distance < 180) {
            this.physics.moveToObject(other.sprite, ball.sprite, 38);
          }
        }
      }

      if (ball.data.kind === "shield" && this.time.now > ball.data.shieldUntil + 4500) {
        ball.data.shieldUntil = this.time.now + 1800;
      }

      if (ball.body.velocity.length() < ball.data.speed * 0.32) {
        const angle = between(0, Math.PI * 2, this.rng);
        ball.body.setVelocity(ball.body.velocity.x + Math.cos(angle) * delta * 0.08, ball.body.velocity.y + Math.sin(angle) * delta * 0.08);
      }

      this.enforceTemporarySpeedMultiplier(ball);
    }
  }

  private applyStatusTicks(time: number, delta: number) {
    for (const ball of this.balls) {
      if (ball.data.currentHp <= 0) {
        continue;
      }

      const poisonActive = (ball.data.statusUntil.poison ?? 0) > time;
      const burnActive = (ball.data.statusUntil.burn ?? 0) > time;
      const stunActive = (ball.data.statusUntil.stun ?? 0) > time;

      if (poisonActive || burnActive) {
        this.applyDamageToBall(ball, (poisonActive ? 4.2 : 3.2) * (delta / 1000), poisonActive ? "poison" : "burn", {
          respectImmunity: false,
          triggerImmunity: false
        });
      }

      if (stunActive) {
        ball.body.setVelocity(ball.body.velocity.x * 0.94, ball.body.velocity.y * 0.94);
      }

      this.enforceTemporarySpeedMultiplier(ball);

      if (ball.data.currentHp <= 0) {
        this.eliminate(ball, ball);
      }
    }
  }

  private updateBallSkills(time: number) {
    for (const ball of this.balls) {
      ball.speedMultiplier = 1;
      ball.data.damageAvoidChance = ball.data.baseDamageAvoidChance;
      ball.data.damageAvoidLabel = "EVADE";
    }

    for (const ball of this.balls) {
      if (ball.data.kind === "goku" && ball.gokuAwakenUntil > time) {
        ball.data.damageAvoidChance = Math.min(0.95, ball.data.baseDamageAvoidChance + GOKU_AWAKENING_EVASION_BONUS);
        ball.data.damageAvoidLabel = "ULTRA EVADE";
      }
    }

    for (const ball of this.balls) {
      if (ball.data.currentHp <= 0 || ball.eliminated) {
        continue;
      }

      const skillContext = this.createSkillContext();

      if (ball.data.kind === "goku") {
        updateGokuBallSkills(skillContext, ball, time);
      }

      if (ball.data.kind === "fire") {
        updateFireBallSkills(skillContext, ball, time);
      }

      if (ball.data.kind === "ice") {
        updateIceBallSkills(skillContext, ball, time);
      }

      if (ball.data.kind === "luffy") {
        updateLuffyBallSkills(skillContext, ball, time);
      }

      if (ball.data.kind === "naruto") {
        updateNarutoBallSkills(skillContext, ball, time);
      }
    }
  }

  private createSkillContext(): SkillContext {
    return {
      scene: this,
      balls: this.balls,
      getEnemyClones: (source) => this.getEnemyNarutoClones(source as BallActor),
      damageClone: (source, clone, amount, reason, knockbackAngle, knockback) =>
        this.damageNarutoClone(source as BallActor, clone as NarutoCloneActor, amount, reason, knockbackAngle, knockback),
      hazards: this.hazards,
      rng: this.rng,
      findNearestEnemy: (source) => this.findNearestEnemy(source as BallActor),
      getArenaBounds: () => Phaser.Geom.Rectangle.Clone(this.getCurrentBounds()),
      applySkillDamage: (source, target, amount, reason, knockbackAngle, knockback, status) =>
        this.applySkillDamage(source as BallActor, target as BallActor, amount, reason, knockbackAngle, knockback, status),
      emitFlyingSprite: (key, x, y, color, size, distance, duration) => this.emitFlyingSprite(key, x, y, color, size, distance, duration),
      emitShockwave: (x, y, color, size) => this.emitShockwave(x, y, color, size),
      showSkillName: (x, y, name, color, options) => this.showSkillName(x, y, name, color, options),
      vfx: this.vfx,
      pushEvent: (message) => this.pushEvent(message),
      playSound: (key, volume, cooldownMs) => this.playSound(key, volume, cooldownMs),
      damageLog: this.damageLog
    };
  }

  private triggerMapEvent(time: number) {
    const eventName = pick(this.map.eventNames, this.rng);
    this.pushEvent(eventName);
    this.showEventBanner(eventName);

    if (eventName.includes("Car") || eventName.includes("Bus")) {
      const horizontal = this.rng() > 0.4;
      const y = between(this.arenaBounds.top + 70, this.arenaBounds.bottom - 70, this.rng);
      const x = horizontal ? this.arenaBounds.left - 120 : between(this.arenaBounds.left + 70, this.arenaBounds.right - 70, this.rng);
      const vehicle = this.add.rectangle(x, horizontal ? y : -80, horizontal ? 130 : 52, horizontal ? 38 : 130, 0xf5c84b, 0.9);
      vehicle.setDepth(4);
      this.emitCarTrail(vehicle, horizontal);
      this.physics.add.existing(vehicle);
      const body = vehicle.body as Phaser.Physics.Arcade.Body;
      body.setAllowGravity(false);
      body.setVelocity(horizontal ? 620 : 0, horizontal ? 0 : 620);
      this.physics.add.overlap(vehicle, this.balls.map((ball) => ball.sprite), (_, ballObject) => {
        const ball = this.balls[(ballObject as Phaser.GameObjects.Arc).getData("actorIndex")];
        if (ball?.data.currentHp > 0) {
          const amount = 24;
          const applied = this.applyDamageToBall(ball, amount, eventName);
          this.showDamageText(ball.sprite.x, ball.sprite.y - ball.data.size - 14, applied, false, false);
          this.pushDamageLog(eventName, ball, applied, "map event");
          ball.body.setVelocity(ball.body.velocity.x + (horizontal ? 420 : 0), ball.body.velocity.y + (horizontal ? 0 : 420));
          if (ball.data.currentHp <= 0) {
            this.eliminate(ball, eventName);
          }
        }
      });
      this.time.delayedCall(2800, () => vehicle.destroy());
      return;
    }

    if (eventName.includes("Lightning") || eventName.includes("Shock") || eventName.includes("Power")) {
      const x = between(this.arenaBounds.left + 80, this.arenaBounds.right - 80, this.rng);
      const y = between(this.arenaBounds.top + 80, this.arenaBounds.bottom - 80, this.rng);
      this.createHazard(x, y, 94, 1700, 18, "stun", 0xffe66d);
      this.emitLightningEffect(x, y);
      return;
    }

    if (eventName.includes("Steam") || eventName.includes("Snow") || eventName.includes("Freeze")) {
      const x = between(this.arenaBounds.left + 80, this.arenaBounds.right - 80, this.rng);
      const y = between(this.arenaBounds.top + 80, this.arenaBounds.bottom - 80, this.rng);
      this.createHazard(x, y, 115, 1800, 10, "none", this.map.accent);
      this.emitSteamEffect(x, y);
      return;
    }

    if (eventName.includes("Lava") || eventName.includes("Fire") || eventName.includes("Meteor") || eventName.includes("Burning")) {
      const x = between(this.arenaBounds.left + 80, this.arenaBounds.right - 80, this.rng);
      const y = between(this.arenaBounds.top + 80, this.arenaBounds.bottom - 80, this.rng);
      this.createHazard(x, y, 120, 2100, 19, "burn", 0xff6b38);
      this.emitFireEffect(x, y);
      return;
    }

    if (eventName.includes("Magnet")) {
      this.emitMagnetEffect(this.arenaBounds.centerX, this.arenaBounds.centerY);
    } else if (eventName.includes("Crusher")) {
      this.emitCrusherEffect();
    } else if (eventName.includes("Conveyor") || eventName.includes("Sliding")) {
      this.emitConveyorEffect();
    } else if (eventName.includes("Oil")) {
      this.emitOilEffect();
    } else if (eventName.includes("Ice") || eventName.includes("Freeze")) {
      this.emitIceEffect();
    } else {
      this.emitArenaPulse(this.map.accent);
    }

    for (const ball of this.balls) {
      if (ball.data.currentHp > 0) {
        ball.body.setVelocity(ball.body.velocity.x * 1.18, ball.body.velocity.y * 1.18);
      }
    }
  }

  private createHazard(x: number, y: number, radius: number, duration: number, damage: number, status: StatusType, color: number) {
    const shape = this.add.circle(x, y, radius, color, 0.22).setStrokeStyle(2, color, 0.95);
    shape.setDepth(3);
    this.emitShockwave(x, y, color, radius * 2);
    this.hazards.push({ shape, expiresAt: this.time.now + duration, damagePerSecond: damage, status });
  }

  private applySkillDamage(source: BallActor, target: BallActor, amount: number, reason: string, knockbackAngle: number, knockback: number, status: StatusType = "none") {
    amount = this.applyDamageToBall(target, amount, reason);
    if (amount <= 0) {
      this.pushDamageLog(source, target, 0, "blocked skill");
      return;
    }
    if (status !== "none") {
      target.data.statusUntil[status] = this.time.now + 3200;
    }
    source.data.damageDealt += amount;
    this.playDamageSound(amount);
    if (reason.startsWith("Kaio-ken") || reason.startsWith("Kamehameha") || reason.startsWith("Gum") || reason.startsWith("Giant") || reason.startsWith("Gear 5") || reason.startsWith("Bajrang") || reason.startsWith("Shadow") || reason.startsWith("Clone") || reason.startsWith("Gamabunta") || reason.startsWith("Kurama") || reason.startsWith("Chakra") || reason.startsWith("Rasengan") || reason.startsWith("Sage") || reason.includes("toad")) {
      target.body.setMaxVelocity(Math.max(target.data.speed * 4.2, knockback));
    }
    target.body.setVelocity(Math.cos(knockbackAngle) * knockback, Math.sin(knockbackAngle) * knockback);
    this.showDamageText(target.sprite.x, target.sprite.y - target.data.size - 14, amount, false, false, true);
    this.pushDamageLog(source, target, amount, reason);
    this.addImpactParticles(target.sprite.x, target.sprite.y, 0xff8a2b);

    if (target.data.kind === "goku") {
      registerGokuDamageTaken(this.createSkillContext(), target, amount, this.time.now);
    }

    if (target.data.currentHp <= 0) {
      source.data.kills += 1;
      this.eliminate(target, source);
    }
  }

  private getEnemyNarutoClones(source: BallActor) {
    return this.balls.flatMap((ball) => (ball.data.team === source.data.team || ball.data.currentHp <= 0 ? [] : ball.narutoClones.filter((clone) => clone.active && clone.hp > 0)));
  }

  private damageNarutoClone(source: BallActor, clone: NarutoCloneActor, amount: number, reason: string, knockbackAngle: number, knockback: number) {
    if (!clone.active || clone.hp <= 0 || amount <= 0) {
      return;
    }
    clone.hp -= amount;
    source.data.damageDealt += amount;
    clone.sprite.setPosition(clone.sprite.x + Math.cos(knockbackAngle) * Math.min(28, knockback * 0.025), clone.sprite.y + Math.sin(knockbackAngle) * Math.min(28, knockback * 0.025));
    clone.visual.setPosition(clone.sprite.x, clone.sprite.y);
    this.showDamageText(clone.sprite.x, clone.sprite.y - clone.radius - 14, amount, false, false, true);
    this.pushDamageLog(source, this.balls.find((ball) => ball.data.id === clone.ownerId) ?? source, amount, `${reason} clone`);
    this.addImpactParticles(clone.sprite.x, clone.sprite.y, 0xe5e7eb);
    if (clone.hp <= 0) {
      this.emitFlyingSprite("fx-smoke", clone.sprite.x, clone.sprite.y, 0xe5e7eb, 34, 28, 680);
      clone.active = false;
      clone.sprite.destroy();
      clone.visual.destroy();
      clone.hpBar?.destroy();
    }
  }

  private decorateObstacle(x: number, y: number, width: number, height: number, index: number) {
    if (this.config.mapType === "city") {
      const building = this.add.image(x, y, width > height ? "block-large" : "block-square").setDepth(2.15).setTint(0x9aa7bb).setDisplaySize(width, height);
      for (let i = 0; i < Math.max(2, Math.floor(width / 20)); i += 1) {
        this.add.rectangle(x - width * 0.34 + i * 18, y - height * 0.18, 5, 7, i % 2 ? 0xf5c84b : 0x27c0a8, 0.8).setDepth(2.2);
      }
      if (index % 2 === 0) {
        this.add.rectangle(x, y - height / 2 - 5, width * 0.55, 6, this.map.accent, 0.75).setDepth(2.2);
      }
      building.setAlpha(0.92);
      return;
    }

    if (this.config.mapType === "factory") {
      this.add.image(x - width * 0.35, y, "laser-shooter").setDepth(2.2).setTint(0xff7c38).setDisplaySize(22, 22);
      this.add.image(x + width * 0.1, y, "laser").setDepth(2.2).setTint(0xff7c38).setDisplaySize(Math.max(24, width * 0.7), 8);
      return;
    }

    if (this.config.mapType === "electric") {
      this.add.image(x, y, "laser").setDepth(2.2).setTint(0xffe66d).setDisplaySize(width, 7);
      this.add.image(x - width / 2, y, "laser-shooter").setDepth(2.25).setTint(0x7867ff).setDisplaySize(20, 20);
      this.add.image(x + width / 2, y, "laser-shooter").setDepth(2.25).setTint(0x7867ff).setDisplaySize(20, 20);
      return;
    }

    this.add.image(x, y, width > height ? "block-large" : "block-square").setDepth(2.15).setTint(this.map.line).setDisplaySize(width, height).setAlpha(0.9);
  }

  private showEventBanner(eventName: string) {
    const label = this.add
      .text(this.arenaBounds.centerX, this.arenaBounds.top + 34, eventName, {
        color: "#ffffff",
        fontFamily: "Arial",
        fontSize: "18px",
        fontStyle: "bold"
      })
      .setOrigin(0.5)
      .setDepth(30);
    label.setStroke("#101116", 5);
    this.tweens.add({
      targets: label,
      y: label.y - 18,
      alpha: 0,
      duration: 1200,
      ease: "Cubic.easeOut",
      onComplete: () => label.destroy()
    });
  }

  private emitShockwave(x: number, y: number, color: number, size: number) {
    const wave = this.add.image(x, y, "fx-shockwave").setTint(color).setDepth(12).setAlpha(0.72).setDisplaySize(20, 20);
    this.tweens.add({
      targets: wave,
      displayWidth: size,
      displayHeight: size,
      alpha: 0,
      duration: 620,
      ease: "Cubic.easeOut",
      onComplete: () => wave.destroy()
    });
  }

  private emitLightningEffect(x: number, y: number) {
    const bolt = this.add.image(x, y - 60, "fx-spark").setDepth(16).setTint(0xffe66d).setDisplaySize(96, 160).setAngle(between(-18, 18, this.rng));
    const flash = this.add.rectangle(x, y, 12, 240, 0xfff5a8, 0.7).setDepth(15).setAngle(between(-14, 14, this.rng));
    this.emitShockwave(x, y, 0xffe66d, 210);
    this.tweens.add({ targets: [bolt, flash], alpha: 0, scale: 1.2, duration: 420, onComplete: () => { bolt.destroy(); flash.destroy(); } });
    for (let i = 0; i < 12; i += 1) {
      this.emitFlyingSprite("fx-spark", x, y, 0xffe66d, 10, 70, 360);
    }
  }

  private emitSteamEffect(x: number, y: number) {
    for (let i = 0; i < 18; i += 1) {
      const smoke = this.add.image(x + between(-25, 25, this.rng), y + between(-16, 16, this.rng), "fx-smoke").setDepth(13).setTint(0xdce8ef).setAlpha(0.42).setDisplaySize(26, 26);
      this.tweens.add({
        targets: smoke,
        y: smoke.y - between(60, 130, this.rng),
        x: smoke.x + between(-45, 45, this.rng),
        displayWidth: between(65, 130, this.rng),
        displayHeight: between(65, 130, this.rng),
        alpha: 0,
        duration: between(900, 1500, this.rng),
        ease: "Cubic.easeOut",
        onComplete: () => smoke.destroy()
      });
    }
  }

  private emitFireEffect(x: number, y: number) {
    this.emitShockwave(x, y, 0xff6b38, 230);
    for (let i = 0; i < 14; i += 1) {
      this.emitFlyingSprite("fx-fire", x, y, 0xff8a2b, 28, 95, 680);
    }
    for (let i = 0; i < 8; i += 1) {
      this.emitFlyingSprite("fx-smoke", x, y, 0x35313a, 35, 65, 1100);
    }
  }

  private emitMagnetEffect(x: number, y: number) {
    for (let i = 0; i < 3; i += 1) {
      this.time.delayedCall(i * 140, () => this.emitShockwave(x, y, 0xb277ff, 180 + i * 90));
    }
    for (const ball of this.balls) {
      if (ball.data.currentHp > 0) {
        this.addLineEffect(x, y, ball.sprite.x, ball.sprite.y, 0xb277ff, 420);
      }
    }
  }

  private emitCrusherEffect() {
    const y = this.arenaBounds.centerY;
    const top = this.add.rectangle(this.arenaBounds.centerX, this.arenaBounds.top - 40, this.arenaBounds.width * 0.62, 34, 0xff7c38, 0.85).setDepth(14);
    const bottom = this.add.rectangle(this.arenaBounds.centerX, this.arenaBounds.bottom + 40, this.arenaBounds.width * 0.62, 34, 0xff7c38, 0.85).setDepth(14);
    this.tweens.add({ targets: top, y: y - 50, duration: 260, yoyo: true, hold: 140, onComplete: () => top.destroy() });
    this.tweens.add({ targets: bottom, y: y + 50, duration: 260, yoyo: true, hold: 140, onComplete: () => bottom.destroy() });
    this.time.delayedCall(260, () => this.emitShockwave(this.arenaBounds.centerX, y, 0xff7c38, 260));
  }

  private emitConveyorEffect() {
    for (let i = 0; i < 8; i += 1) {
      const arrow = this.add.image(this.arenaBounds.left + i * (this.arenaBounds.width / 7), this.arenaBounds.centerY, "fx-trace").setDepth(13).setTint(this.map.accent).setAlpha(0.55).setDisplaySize(70, 24);
      this.tweens.add({
        targets: arrow,
        x: arrow.x + 90,
        alpha: 0,
        duration: 750,
        ease: "Cubic.easeOut",
        onComplete: () => arrow.destroy()
      });
    }
  }

  private emitOilEffect() {
    for (let i = 0; i < 5; i += 1) {
      const x = between(this.arenaBounds.left + 80, this.arenaBounds.right - 80, this.rng);
      const y = between(this.arenaBounds.top + 80, this.arenaBounds.bottom - 80, this.rng);
      const spill = this.add.ellipse(x, y, between(70, 120, this.rng), between(25, 46, this.rng), 0x05070a, 0.58).setDepth(3).setStrokeStyle(1, 0x59606a, 0.45);
      this.tweens.add({ targets: spill, alpha: 0, duration: 2200, delay: 800, onComplete: () => spill.destroy() });
    }
  }

  private emitIceEffect() {
    for (let i = 0; i < 10; i += 1) {
      this.emitFlyingSprite("fx-magic", between(this.arenaBounds.left + 80, this.arenaBounds.right - 80, this.rng), between(this.arenaBounds.top + 80, this.arenaBounds.bottom - 80, this.rng), 0xb9f2ff, 24, 45, 900);
    }
  }

  private emitArenaPulse(color: number) {
    this.emitShockwave(this.arenaBounds.centerX, this.arenaBounds.centerY, color, Math.min(this.arenaBounds.width, this.arenaBounds.height) * 0.75);
  }

  private emitCarTrail(vehicle: Phaser.GameObjects.Rectangle, horizontal: boolean) {
    this.time.addEvent({
      delay: 80,
      repeat: 24,
      callback: () => {
        if (!vehicle.active) {
          return;
        }
        const smoke = this.add.image(vehicle.x + (horizontal ? -60 : 0), vehicle.y + (horizontal ? 0 : -60), "fx-smoke").setDepth(3).setTint(0x59606a).setAlpha(0.36).setDisplaySize(32, 32);
        this.tweens.add({ targets: smoke, alpha: 0, scale: 1.7, duration: 650, onComplete: () => smoke.destroy() });
      }
    });
  }

  private addLineEffect(x1: number, y1: number, x2: number, y2: number, color: number, duration: number) {
    const line = this.add.graphics().setDepth(13);
    line.lineStyle(2, color, 0.72);
    line.lineBetween(x1, y1, x2, y2);
    this.tweens.add({ targets: line, alpha: 0, duration, onComplete: () => line.destroy() });
  }

  private emitFlyingSprite(key: string, x: number, y: number, color: number, size: number, distance: number, duration: number) {
    const angle = between(0, Math.PI * 2, this.rng);
    const sprite = this.add.image(x, y, key).setDepth(17).setTint(color).setAlpha(0.82).setDisplaySize(size, size).setAngle(between(0, 360, this.rng));
    this.tweens.add({
      targets: sprite,
      x: x + Math.cos(angle) * between(distance * 0.35, distance, this.rng),
      y: y + Math.sin(angle) * between(distance * 0.35, distance, this.rng),
      alpha: 0,
      scale: 0.25,
      duration,
      ease: "Cubic.easeOut",
      onComplete: () => sprite.destroy()
    });
  }

  private updateHazards(time: number, delta: number) {
    this.hazards = this.hazards.filter((hazard) => {
      if (time >= hazard.expiresAt) {
        hazard.shape.destroy();
        return false;
      }

      for (const ball of this.balls) {
        if (ball.data.currentHp <= 0) {
          continue;
        }
        if (hazard.ownerId === ball.data.id || hazard.ownerTeam === ball.data.team) {
          continue;
        }
        const distance = Phaser.Math.Distance.Between(ball.sprite.x, ball.sprite.y, hazard.shape.x, hazard.shape.y);
        if (distance < hazard.shape.displayWidth / 2 + ball.data.size) {
          const resisted = (this.config.mapType === "lava" && ball.data.kind === "fire") || (this.config.mapType === "electric" && ball.data.kind === "electric");
          const amount = this.applyDamageToBall(ball, (resisted ? hazard.damagePerSecond * 0.35 : hazard.damagePerSecond) * (delta / 1000), "floor damage", {
            respectImmunity: false,
            triggerImmunity: false
          });
          if (hazard.status !== "none") {
            ball.data.statusUntil[hazard.status] = time + 2200;
          }
          if (this.rng() < 0.05) {
            this.addImpactParticles(ball.sprite.x, ball.sprite.y, this.map.accent);
          }
          if (amount > 0 && this.rng() < 0.08) {
            this.showDamageText(ball.sprite.x, ball.sprite.y - ball.data.size - 14, amount, false, resisted);
            this.pushDamageLog("Map Hazard", ball, amount, resisted ? "resisted floor" : "floor damage");
          }
          if (ball.data.currentHp <= 0) {
            this.eliminate(ball, "Map Hazard");
          }
        }
      }
      return true;
    });
  }

  private updateBallHud() {
    for (const ball of this.balls) {
      if (ball.data.currentHp <= 0) {
        continue;
      }

      ball.visual.setPosition(ball.sprite.x, ball.sprite.y);
      if (ball.data.kind === "goku") {
        const awakened = ball.gokuAwakenUntil > this.time.now;
        this.updateGokuAura(ball, awakened);
        ball.visual.setRotation(0);
        ball.visual.setTexture(awakened ? "goku-ball-awakened-model" : "goku-ball-model");
        ball.visual.setDisplaySize(ball.data.size * (awakened ? 2.65 : 2.45), ball.data.size * (awakened ? 2.65 : 2.45));
      } else if (ball.data.kind === "luffy") {
        const gearActive = ball.luffyGearUntil > this.time.now;
        this.updateLuffyAura(ball, gearActive);
        ball.visual.setRotation(0);
        ball.visual.clearTint();
        ball.visual.setTexture(gearActive ? "luffy-gear5-ball-model" : "luffy-ball-model");
        ball.visual.setDisplaySize(ball.data.size * 2.65, ball.data.size * 2.65);
      } else if (ball.data.kind === "naruto") {
        const sageActive = ball.narutoSageUntil > this.time.now;
        ball.visual.setRotation(0);
        ball.visual.clearTint();
        ball.visual.setTexture(sageActive ? "naruto-chakra-model" : "naruto-ball-model");
        ball.visual.setDisplaySize(ball.data.size * (sageActive ? 2.82 : 2.62), ball.data.size * (sageActive ? 2.82 : 2.62));
      } else {
        ball.visual.rotation += ball.body.velocity.length() * 0.00018;
      }
      ball.label.setPosition(ball.sprite.x, ball.sprite.y - 3);
      ball.hpText.setPosition(ball.sprite.x, ball.sprite.y + 9);
      ball.hpText.setText(`${Math.ceil(ball.data.currentHp)}`);
      ball.hpBar.clear();
      const width = ball.data.size * 2.2;
      const pct = Phaser.Math.Clamp(ball.data.currentHp / ball.data.maxHp, 0, 1);
      ball.hpBar.fillStyle(0x101116, 0.9);
      ball.hpBar.fillRoundedRect(ball.sprite.x - width / 2, ball.sprite.y - ball.data.size - 12, width, 5, 2);
      ball.hpBar.fillStyle(pct > 0.45 ? 0x27c0a8 : 0xff6b5f, 1);
      ball.hpBar.fillRoundedRect(ball.sprite.x - width / 2, ball.sprite.y - ball.data.size - 12, width * pct, 5, 2);

      const statusActive = Object.entries(ball.data.statusUntil).some(([, until]) => until > this.time.now);
      ball.sprite.setAlpha(statusActive ? 0.75 + Math.sin(this.time.now / 90) * 0.18 : 1);
      ball.visual.setAlpha(statusActive ? 0.82 + Math.sin(this.time.now / 90) * 0.14 : 1);
      ball.sprite.setStrokeStyle(ball.data.shieldUntil > this.time.now ? 5 : 3, ball.data.shieldUntil > this.time.now ? 0xffffff : this.teamColor(ball.data.team), 0.95);
    }
  }

  private keepCombatMoving() {
    for (const ball of this.balls) {
      if (ball.data.currentHp <= 0) {
        continue;
      }

      const speed = ball.body.velocity.length();
      if (ball.data.kind === "luffy" && ball.luffyActionLockUntil > this.time.now) {
        ball.body.setVelocity(0, 0);
        ball.speedMultiplier = 0;
        continue;
      }

      if (ball.data.kind === "naruto" && (ball.narutoActionLockUntil > this.time.now || ball.narutoKuramaChargeUntil > this.time.now)) {
        ball.body.setVelocity(0, 0);
        ball.speedMultiplier = 0;
        continue;
      }

      if (ball.data.kind === "goku" && (ball.gokuChargeUntil > this.time.now || ball.gokuBeamChargeUntil > this.time.now || ball.gokuBeamFireUntil > this.time.now || ball.gokuDashUntil > this.time.now)) {
        this.enforceTemporarySpeedMultiplier(ball);
        continue;
      }

      if (speed < 35) {
        const angle = between(0, Math.PI * 2, this.rng);
        ball.body.setVelocity(Math.cos(angle) * ball.data.speed * 0.65 * ball.speedMultiplier, Math.sin(angle) * ball.data.speed * 0.65 * ball.speedMultiplier);
      }

      this.enforceTemporarySpeedMultiplier(ball);
    }
  }

  private updateGokuAura(ball: BallActor, awakened: boolean) {
    const aura = ball.gokuAuraVisual;
    if (!aura || !aura.active) {
      return;
    }

    const time = this.time.now;
    const burstActive = time - ball.lastGokuBurstAt < 1500;
    const charging = ball.gokuChargeUntil > time || ball.gokuBeamChargeUntil > time;
    const visible = awakened || charging;
    if (!visible) {
      aura.setAlpha(0);
      return;
    }

    const pulse = 1 + Math.sin(time / (awakened ? 86 : 110)) * (awakened ? 0.075 : 0.055);
    const chargeUntil = Math.max(ball.gokuChargeUntil, ball.gokuBeamChargeUntil);
    const chargeDuration = ball.gokuBeamChargeUntil > time ? 1100 : 720;
    const chargeProgress = charging ? Phaser.Math.Clamp(1 - (chargeUntil - time) / chargeDuration, 0, 1) : 1;
    const baseWidth = ball.data.size * (awakened ? 7.4 : burstActive ? 7.0 : 6.5) * (0.72 + chargeProgress * 0.28);
    const baseHeight = ball.data.size * (awakened ? 9.0 : burstActive ? 8.35 : 7.75) * (0.72 + chargeProgress * 0.28);

    aura.setTexture(awakened ? "goku-awakened-aura" : "goku-aura-yellow");
    aura.setPosition(ball.sprite.x, ball.sprite.y - ball.data.size * (awakened ? 0 : 0.34));
    aura.setDisplaySize(awakened ? ball.data.size * 7.8 * pulse : baseWidth * pulse, awakened ? ball.data.size * 7.8 * pulse : baseHeight * pulse);
    aura.setAlpha(awakened ? 0.92 : 0.38 + chargeProgress * 0.52);
    aura.setRotation(awakened ? time / 950 : Math.sin(time / 240) * 0.018);
  }

  private updateLuffyAura(ball: BallActor, gearActive: boolean) {
    const aura = ball.luffyAuraVisual;
    if (!aura || !aura.active) {
      return;
    }

    if (!gearActive) {
      aura.setAlpha(0);
      return;
    }

    const time = this.time.now;
    const pulse = 1 + Math.sin(time / 150) * 0.055;
    const size = ball.data.size * 7.35 * pulse;
    aura.setTexture("luffy-gear5-aura");
    aura.setPosition(ball.sprite.x, ball.sprite.y);
    aura.setDisplaySize(size, size);
    aura.setAlpha(0.84 + Math.sin(time / 220) * 0.08);
    aura.setRotation(-time / 1100);
  }

  private enforceTemporarySpeedMultiplier(ball: BallActor) {
    if (ball.data.kind === "goku" && ball.gokuDashUntil > this.time.now) {
      return;
    }

    if (ball.data.kind === "goku" && ball.gokuAwakenUntil > this.time.now) {
      ball.speedMultiplier = Math.max(ball.speedMultiplier, 1.35);
    }

    const maxSpeed = ball.data.speed * 1.35 * ball.speedMultiplier;
    const currentSpeed = ball.body.velocity.length();

    if (ball.data.kind !== "goku" && ball.body.maxVelocity.x > ball.data.speed * 1.35) {
      if (currentSpeed < ball.data.speed * 1.7) {
        ball.body.setMaxVelocity(ball.data.speed * 1.35);
      } else {
        return;
      }
    }

    if (currentSpeed > maxSpeed) {
      ball.body.velocity.normalize().scale(maxSpeed);
    }
  }

  private checkWinner(time: number) {
    if (this.winner) {
      return;
    }

    const alive = this.balls.filter((ball) => ball.data.currentHp > 0);
    const teams = new Set(alive.map((ball) => ball.data.team));
    if (alive.length <= 1 || teams.size <= 1 || time - this.startedAt > 180000) {
      const winnerBall = alive.sort((a, b) => b.data.currentHp - a.data.currentHp)[0] ?? null;
      this.endedAt = time;
      this.winner = winnerBall ? `${winnerBall.data.name} Win` : "No survivor";
      this.pushEvent(`Battle ended - ${this.winner}`);
      this.showWinnerOverlay(this.winner);
      this.stopBattleMusic();
      this.emitStats(this.collectStats(time));
      this.time.delayedCall(1300, () => {
        this.physics.pause();
        this.emitStats(this.collectStats(this.endedAt ?? this.time.now));
      });
    }
  }

  private collectStats(time: number): BattleStats {
    const cooldownTime = this.battleActive ? time : this.countdownStartedAt;
    const alive = this.balls.filter((ball) => ball.data.currentHp > 0);
    const teamHp = new Map<number, number>();
    for (const ball of alive) {
      teamHp.set(ball.data.team, (teamHp.get(ball.data.team) ?? 0) + ball.data.currentHp);
    }
    const leadingTeam = [...teamHp.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

    return {
      elapsedSeconds: this.battleActive ? ((this.endedAt ?? time) - this.startedAt) / 1000 : 0,
      alive: alive.length,
      leadingTeam,
      winner: this.winner,
      eventFeed: this.eventFeed,
      damageLog: this.damageLog,
      damageSummary: this.collectDamageSummary(),
      leaders: [...this.balls]
        .sort((a, b) => a.data.team - b.data.team || a.data.id.localeCompare(b.data.id))
        .slice(0, 5)
        .map((ball) => ({
          id: ball.data.id,
          name: ball.data.name,
          team: ball.data.team,
          hp: (ball.data.currentHp / ball.data.maxHp) * 100,
          currentHp: ball.data.currentHp,
          maxHp: ball.data.maxHp,
          kills: ball.data.kills,
          damageDealt: ball.data.damageDealt,
          skillCooldowns: this.getSkillCooldowns(ball, cooldownTime)
        }))
    };
  }

  private getSkillCooldowns(ball: BallActor, time: number) {
    if (ball.data.kind === "goku") {
      return [
        {
          label: ball.gokuBeamChargeUntil > time ? "Beam" : ball.gokuChargeUntil > time ? "Charge" : ball.gokuDashUntil > time ? `Dash ${ball.gokuDashHits}/4` : "Dash",
          duration: GOKU_DASH_COOLDOWN_MS / 1000,
          remaining:
            ball.gokuBeamChargeUntil > time
              ? Math.max(0, (ball.gokuBeamChargeUntil - time) / 1000)
              : ball.gokuBeamFireUntil > time
                ? Math.max(0, (ball.gokuBeamFireUntil - time) / 1000)
              : ball.gokuChargeUntil > time
                ? Math.max(0, (ball.gokuChargeUntil - time) / 1000)
                : ball.gokuDashUntil > time
                  ? 0
                : Math.max(0, (ball.nextActiveAt - time) / 1000)
        },
        {
          label: "Wave",
          duration: GOKU_WAVE_COOLDOWN_MS / 1000,
          remaining: Math.max(0, (ball.nextGokuBeamAt - time) / 1000)
        },
        {
          label: ball.gokuAwakenUntil > time ? "Awake" : "Instinct",
          duration: GOKU_AWAKENING_COOLDOWN_MS / 1000,
          remaining:
            ball.gokuAwakenUntil > time
              ? Math.max(0, (ball.gokuAwakenUntil - time) / 1000)
              : ball.data.currentHp / ball.data.maxHp <= 0.5
                ? Math.max(0, (ball.nextUltimateAt - time) / 1000)
                : -1
        }
      ];
    }

    if (ball.data.kind === "fire") {
      return [
        { label: "Cone", duration: FIRE_ACTIVE_COOLDOWN_MS / 1000, remaining: Math.max(0, (ball.nextActiveAt - time) / 1000) },
        {
          label: "Ring",
          duration: FIRE_ULTIMATE_COOLDOWN_MS / 1000,
          remaining: ball.data.currentHp / ball.data.maxHp <= 0.5 ? Math.max(0, (ball.nextUltimateAt - time) / 1000) : -1
        }
      ];
    }

    if (ball.data.kind === "ice") {
      return [
        { label: "Club", duration: ICE_CLUB_COOLDOWN_MS / 1000, remaining: Math.max(0, (ball.nextActiveAt - time) / 1000) },
        {
          label: "Spike",
          duration: ICE_SPIKE_COOLDOWN_MS / 1000,
          remaining: ball.data.currentHp / ball.data.maxHp <= 0.5 ? Math.max(0, (ball.lastIceSpikeAt + ICE_SPIKE_COOLDOWN_MS - time) / 1000) : -1
        }
      ];
    }

    if (ball.data.kind === "luffy") {
      return [
        { label: "Pistol", duration: RUBBER_PISTOL_COOLDOWN_MS / 1000, remaining: Math.max(0, (ball.lastLuffyPunchAt + RUBBER_PISTOL_COOLDOWN_MS - time) / 1000) },
        { label: "Gatling", duration: GATLING_COOLDOWN_MS / 1000, remaining: Math.max(0, (ball.nextLuffyGatlingAt - time) / 1000) },
        { label: ball.luffyGearUntil > time ? "Bajrang" : "Giant", duration: GIANT_PUNCH_COOLDOWN_MS / 1000, remaining: Math.max(0, (ball.nextLuffyGiantAt - time) / 1000) },
        {
          label: ball.luffyGearUntil > time ? "Gear 5" : "Nika",
          duration: GEAR_5_COOLDOWN_MS / 1000,
          remaining:
            ball.luffyGearUntil > time
              ? Math.max(0, (ball.luffyGearUntil - time) / 1000)
              : ball.data.currentHp / ball.data.maxHp <= 0.5
                ? Math.max(0, (ball.nextUltimateAt - time) / 1000)
                : -1
        }
      ];
    }

    if (ball.data.kind === "naruto") {
      const hpGateOpen = ball.data.currentHp / ball.data.maxHp <= 0.5;
      return [
        { label: ball.narutoSageUntil > time ? "Stats+" : "Clone", duration: SHADOW_CLONE_PASSIVE_COOLDOWN_MS / 1000, remaining: ball.narutoSageUntil > time ? 0 : Math.max(0, (ball.nextNarutoCloneAt - time) / 1000) },
        { label: "Rasengan", duration: MULTI_SHADOW_CLONE_RUSH_COOLDOWN_MS / 1000, remaining: Math.max(0, (ball.nextNarutoRushAt - time) / 1000) },
        { label: ball.narutoSageUntil > time ? "Kurama" : "Toad", duration: TOAD_SUMMON_COOLDOWN_MS / 1000, remaining: Math.max(0, (ball.nextNarutoToadAt - time) / 1000) },
        {
          label: ball.narutoSageUntil > time ? "Sage On" : "Sage",
          duration: KURAMA_STAMPEDE_COOLDOWN_MS / 1000,
          remaining: ball.narutoSageUntil > time ? 0 : ball.narutoKuramaChargeUntil > time ? Math.max(0, (ball.narutoKuramaChargeUntil - time) / 1000) : hpGateOpen ? Math.max(0, (ball.nextNarutoKuramaAt - time) / 1000) : -1
        }
      ];
    }

    return [];
  }

  private pushEvent(message: string) {
    const seconds = ((this.time.now - this.startedAt) / 1000).toFixed(0).padStart(2, "0");
    this.eventFeed = [`${seconds}s - ${message}`, ...this.eventFeed].slice(0, 8);
  }

  private pushDamageLog(source: BallActor | string, target: BallActor, amount: number, reason: string) {
    const seconds = ((this.time.now - this.startedAt) / 1000).toFixed(1);
    const sourceName = typeof source === "string" ? source : `${source.data.name} T${source.data.team + 1}`;
    const sourceTeam = typeof source === "string" ? null : source.data.team;
    const targetName = `${target.data.name} T${target.data.team + 1}`;
    const summaryKey = `${sourceName}|${reason}`;
    const total = this.damageTotals.get(summaryKey);
    if (total) {
      total.amount += amount;
    } else {
      this.damageTotals.set(summaryKey, { team: sourceTeam, source: sourceName, reason, amount });
    }
    const existingIndex = this.damageLog.findIndex((entry) => entry.source === sourceName && entry.target === targetName && entry.reason === reason);

    if (existingIndex >= 0) {
      const existing = this.damageLog[existingIndex];
      const updated = {
        ...existing,
        time: `${seconds}s`,
        timeDetails: [...existing.timeDetails, `${seconds}s`].slice(-20),
        amount: existing.amount + amount
      };
      this.damageLog = [updated, ...this.damageLog.filter((_, index) => index !== existingIndex)].slice(0, 12);
      return;
    }

    this.damageLog = [{ time: `${seconds}s`, timeDetails: [`${seconds}s`], source: sourceName, target: targetName, amount, reason }, ...this.damageLog].slice(0, 12);
  }

  private collectDamageSummary(): BattleStats["damageSummary"] {
    const entries = [...this.damageTotals.entries()]
      .map(([key, value]) => ({ key, ...value }))
      .filter((entry) => entry.amount > 0)
      .sort((a, b) => b.amount - a.amount);
    const maxDamage = Math.max(1, ...entries.map((entry) => entry.amount));

    return entries.map((entry) => ({
      ...entry,
      percent: (entry.amount / maxDamage) * 100
    }));
  }

  private addImpactParticles(x: number, y: number, color: number) {
    for (let i = 0; i < 8; i += 1) {
      const dot = this.add
        .image(x, y, "impact-particle")
        .setTint(color)
        .setAlpha(0.95)
        .setDisplaySize(between(5, 10, this.rng), between(5, 10, this.rng));
      this.tweens.add({
        targets: dot,
        x: x + between(-38, 38, this.rng),
        y: y + between(-38, 38, this.rng),
        alpha: 0,
        scale: 0.2,
        duration: 360,
        onComplete: () => dot.destroy()
      });
    }
  }

  private playDeathAnimation(target: BallActor) {
    const x = target.sprite.x;
    const y = target.sprite.y;
    const color = target.data.color;
    const teamColor = this.teamColor(target.data.team);

    this.addImpactParticles(x, y, teamColor);

    for (let i = 0; i < 14; i += 1) {
      const angle = (Math.PI * 2 * i) / 14 + between(-0.22, 0.22, this.rng);
      const speed = between(70, 190, this.rng);
      const shard = this.add.circle(x, y, between(2.5, 6, this.rng), i % 2 === 0 ? color : teamColor, 0.95).setDepth(18);
      this.tweens.add({
        targets: shard,
        x: x + Math.cos(angle) * speed,
        y: y + Math.sin(angle) * speed,
        alpha: 0,
        scale: 0.25,
        duration: 900,
        ease: "Cubic.easeOut",
        onComplete: () => shard.destroy()
      });
    }

    this.tweens.add({
      targets: [target.sprite, target.visual],
      alpha: 0,
      scale: 1.85,
      duration: 520,
      ease: "Cubic.easeOut",
      onComplete: () => {
        target.sprite.setVisible(false);
        target.visual.setVisible(false);
        target.iceAuraVisual?.destroy();
        target.gokuAuraVisual?.destroy();
        target.luffyAuraVisual?.destroy();
      }
    });

    this.tweens.add({
      targets: [target.label, target.hpText],
      y: "-=16",
      alpha: 0,
      duration: 650,
      ease: "Cubic.easeOut",
      onComplete: () => {
        target.label.setVisible(false);
        target.hpText.setVisible(false);
      }
    });
  }

  private showDamageText(x: number, y: number, amount: number, crit: boolean, shielded: boolean, emphasized = false) {
    if (amount <= 0) {
      return;
    }

    const fontSize = emphasized ? (crit ? 36 : 32) : crit ? 26 : 20;
    const label = `${shielded ? "-" : ""}${Math.ceil(amount)}${crit ? "!" : ""}`;
    const backdrop = this.add
      .rectangle(x, y + 1, Math.max(emphasized ? 68 : 42, label.length * fontSize * (emphasized ? 0.72 : 0.62)), fontSize + (emphasized ? 20 : 12), 0x101116, emphasized ? 0.78 : 0.62)
      .setOrigin(0.5)
      .setDepth(emphasized ? 38 : 19);
    const text = this.add
      .text(x, y, label, {
        color: emphasized ? "#fff3a8" : shielded ? "#88b5ff" : crit ? "#ffdf5d" : "#ff6b5f",
        fontFamily: "Arial",
        fontSize: `${fontSize}px`,
        fontStyle: "bold"
      })
      .setOrigin(0.5)
      .setDepth(emphasized ? 39 : 20);
    text.setStroke("#101116", emphasized ? 10 : 7);
    text.setShadow(0, emphasized ? 5 : 3, "#000000", emphasized ? 8 : 5, true, true);
    this.tweens.add({
      targets: [text, backdrop],
      y: y - (emphasized ? 70 : 52),
      alpha: 0,
      scale: emphasized ? 1.18 : 1.08,
      duration: emphasized ? 1800 : 900,
      ease: "Cubic.easeOut",
      onComplete: () => {
        text.destroy();
        backdrop.destroy();
      }
    });
  }

  private showSkillName(x: number, y: number, name: string, color = "#ffffff", options?: { skipDefaultSound?: boolean }) {
    if (!options?.skipDefaultSound && name !== "DODGE" && name !== "ULTRA EVADE") {
      this.playDefaultSound("skillPop", 160);
    }
    const text = this.add
      .text(x, y, name, {
        color,
        fontFamily: "Arial",
        fontSize: "18px",
        fontStyle: "bold"
      })
      .setOrigin(0.5)
      .setDepth(30);
    text.setStroke("#101116", 5);
    this.tweens.add({
      targets: text,
      y: y - 28,
      alpha: 0,
      scale: 1.12,
      duration: 950,
      ease: "Cubic.easeOut",
      onComplete: () => text.destroy()
    });
  }

  private showWinnerOverlay(message: string) {
    this.winnerOverlay?.destroy();
    const x = this.arenaBounds.centerX;
    const y = this.arenaBounds.centerY;
    const panel = this.add.rectangle(0, 0, 420, 132, 0x101116, 0.82).setStrokeStyle(3, this.map.accent, 0.95);
    const title = this.add
      .text(0, -18, message, {
        color: "#ffffff",
        fontFamily: "Arial",
        fontSize: "32px",
        fontStyle: "bold"
      })
      .setOrigin(0.5);
    title.setStroke("#101116", 6);
    const subtitle = this.add
      .text(0, 28, `Time ${(((this.endedAt ?? this.time.now) - this.startedAt) / 1000).toFixed(1)}s`, {
        color: "#f5c84b",
        fontFamily: "Arial",
        fontSize: "16px",
        fontStyle: "bold"
      })
      .setOrigin(0.5);
    this.winnerOverlay = this.add.container(x, y, [panel, title, subtitle]).setDepth(80).setAlpha(0);
    this.tweens.add({
      targets: this.winnerOverlay,
      alpha: 1,
      scale: { from: 0.86, to: 1 },
      duration: 360,
      ease: "Back.easeOut"
    });
  }

  private getBallShortName(name: string) {
    return name.replace(" Ball", "").slice(0, 5).toUpperCase();
  }

  private getMapBonus(kind: string) {
    if (this.config.mapType === "ice" && kind === "ice") {
      return { hp: 1.08, attack: 1.08, speed: 1.15 };
    }
    if (this.config.mapType === "electric" && kind === "electric") {
      return { hp: 1, attack: 1.18, speed: 1.1 };
    }
    if (this.config.mapType === "lava" && kind === "fire") {
      return { hp: 1.12, attack: 1.12, speed: 1 };
    }
    if (this.config.mapType === "lava" && kind === "ice") {
      return { hp: 0.88, attack: 0.9, speed: 0.95 };
    }
    return { hp: 1, attack: 1, speed: 1 };
  }

  private teamColor(team: number) {
    return [0x4d8dff, 0xff6b5f, 0x27c0a8, 0xf5c84b, 0xb277ff, 0xff8a3d][team % 6];
  }

  private createSpawnPlan(): Array<{ kind: BallKind; team: number }> {
    if (this.config.battleMode === "duel") {
      return [
        { kind: this.config.duel.teamA, team: 0 },
        { kind: this.config.duel.teamB, team: 1 }
      ];
    }

    if (this.config.battleMode === "custom") {
      const plan: Array<{ kind: BallKind; team: number }> = [];
      for (const ball of BALL_ARCHETYPES) {
        const count = Math.max(0, Math.min(12, this.config.roster[ball.kind] ?? 0));
        for (let i = 0; i < count; i += 1) {
          plan.push({ kind: ball.kind, team: plan.length % this.config.teamCount });
        }
      }
      return plan.length > 1 ? plan : [{ kind: "fire", team: 0 }, { kind: "ice", team: 1 }];
    }

    return Array.from({ length: this.config.ballCount }, (_, index) => ({
      kind: BALL_ARCHETYPES[index % BALL_ARCHETYPES.length].kind,
      team: index % this.config.teamCount
    }));
  }

  private getPlannedBallCount() {
    return this.createSpawnPlan().length;
  }

  private playSound(key: string, volume: number, cooldownMs = 80) {
    const lastPlayedAt = this.lastSoundByKey.get(key) ?? 0;
    if (!this.config.soundEnabled || this.time.now - lastPlayedAt < cooldownMs || !this.cache.audio.exists(key)) {
      return;
    }

    const soundName = DEFAULT_SOUND_NAMES_BY_KEY[key];
    const soundConfig = soundName ? DEFAULT_SOUND_CONFIG[soundName] : undefined;
    const resolvedVolume = soundConfig?.volume ?? volume;
    const rate = soundConfig ? between(soundConfig.rateMin, soundConfig.rateMax, this.rng) : 1;

    this.lastSoundByKey.set(key, this.time.now);
    this.sound.play(key, { volume: resolvedVolume, rate });
  }

  private playDefaultSound(soundName: DefaultSoundName, cooldownMs = 80) {
    this.playSound(DEFAULT_SOUND_KEYS[soundName], DEFAULT_SOUND_CONFIG[soundName].volume, cooldownMs);
  }

  private playDamageSound(amount: number) {
    if (amount <= 0) {
      return;
    }

    if (!this.config.soundEnabled || this.time.now - this.lastCollisionSoundAt < MIN_COLLISION_SOUND_INTERVAL) {
      return;
    }

    this.lastCollisionSoundAt = this.time.now;

    if (amount < 10) {
      this.playDefaultSound("hitLight", 0);
    } else if (amount <= 15) {
      this.playDefaultSound("hitMedium", 0);
    } else {
      this.playDefaultSound("hitHeavy", 0);
    }
  }

  private refreshBounds() {
    const bounds = this.getCurrentBounds();
    this.physics.world.setBounds(
      bounds.x,
      bounds.y,
      bounds.width,
      bounds.height,
      true,
      true,
      true,
      true
    );
  }

  private getCurrentBounds() {
    const maxInset = this.getMaxWallInset();
    const inset = Math.min(this.wallInset, maxInset);
    return new Phaser.Geom.Rectangle(
      this.arenaBounds.x + inset,
      this.arenaBounds.y + inset,
      Math.max(220, this.arenaBounds.width - inset * 2),
      Math.max(220, this.arenaBounds.height - inset * 2)
    );
  }

  private getMaxWallInset() {
    const minWidth = Math.max(220, this.arenaBounds.width * 0.5);
    const minHeight = Math.max(220, this.arenaBounds.height * 0.5);
    return Math.max(
      0,
      Math.min(
        (this.arenaBounds.width - minWidth) / 2,
        (this.arenaBounds.height - minHeight) / 2
      )
    );
  }

  private getSpawnPoint(index: number, total: number) {
    if (this.config.battleMode === "duel" && total === 2) {
      return {
        x: this.arenaBounds.x + this.arenaBounds.width * (index === 0 ? 0.28 : 0.72),
        y: this.arenaBounds.centerY
      };
    }

    return {
      x: between(this.arenaBounds.left + 50, this.arenaBounds.right - 50, this.rng),
      y: between(this.arenaBounds.top + 50, this.arenaBounds.bottom - 50, this.rng)
    };
  }

  private findNearestEnemy(source: BallActor) {
    let nearest: BallActor | null = null;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (const ball of this.balls) {
      if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
        continue;
      }

      const distance = Phaser.Math.Distance.Between(source.sprite.x, source.sprite.y, ball.sprite.x, ball.sprite.y);
      if (distance < nearestDistance) {
        nearest = ball;
        nearestDistance = distance;
      }
    }

    return nearest;
  }

  private pulseWalls() {
    const maxInset = this.getMaxWallInset();
    if (maxInset <= 0 || this.wallInset >= maxInset) {
      return;
    }

    this.wallInset = Math.min(maxInset, this.wallInset + 24);
    this.refreshBounds();
    this.drawWallPulseBounds();
    this.pushEvent("Arena walls compress");
    const bounds = this.getCurrentBounds();
    for (const ball of this.balls) {
      if (ball.data.currentHp <= 0) {
        continue;
      }

      const clampedX = Phaser.Math.Clamp(ball.sprite.x, bounds.left + ball.data.size, bounds.right - ball.data.size);
      const clampedY = Phaser.Math.Clamp(ball.sprite.y, bounds.top + ball.data.size, bounds.bottom - ball.data.size);
      const wasHit = clampedX !== ball.sprite.x || clampedY !== ball.sprite.y;

      if (wasHit) {
        ball.sprite.setPosition(clampedX, clampedY);
        ball.visual.setPosition(clampedX, clampedY);
        const angle = Phaser.Math.Angle.Between(clampedX, clampedY, bounds.centerX, bounds.centerY) + between(-0.28, 0.28, this.rng);
        const speed = Math.max(ball.data.speed * 1.55, 430);
        ball.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
        this.addImpactParticles(clampedX, clampedY, this.map.accent);
      }
    }
  }

  private drawWallPulseBounds() {
    this.wallPulseGraphics?.destroy();
    if (this.wallInset <= 0 || !this.config.wallCompressionEnabled) {
      return;
    }

    const bounds = this.getCurrentBounds();
    const g = this.add.graphics();
    this.wallPulseGraphics = g;
    g.setDepth(4);
    g.fillStyle(0x0b0d13, 0.66);
    g.fillRect(this.arenaBounds.left, this.arenaBounds.top, this.arenaBounds.width, bounds.top - this.arenaBounds.top);
    g.fillRect(this.arenaBounds.left, bounds.bottom, this.arenaBounds.width, this.arenaBounds.bottom - bounds.bottom);
    g.fillRect(this.arenaBounds.left, bounds.top, bounds.left - this.arenaBounds.left, bounds.height);
    g.fillRect(bounds.right, bounds.top, this.arenaBounds.right - bounds.right, bounds.height);
    g.fillStyle(0xff3b2f, 0.14);
    g.fillRect(this.arenaBounds.left, this.arenaBounds.top, this.arenaBounds.width, bounds.top - this.arenaBounds.top);
    g.fillRect(this.arenaBounds.left, bounds.bottom, this.arenaBounds.width, this.arenaBounds.bottom - bounds.bottom);
    g.fillRect(this.arenaBounds.left, bounds.top, bounds.left - this.arenaBounds.left, bounds.height);
    g.fillRect(bounds.right, bounds.top, this.arenaBounds.right - bounds.right, bounds.height);
    g.lineStyle(2, 0xff6b5f, 0.4);
    const stripeStep = 28;
    const drawHorizontalStripes = (x: number, y: number, width: number, height: number) => {
      if (width <= 0 || height <= 0) {
        return;
      }

      for (let sx = x - height; sx < x + width; sx += stripeStep) {
        g.lineBetween(sx, y, sx + height, y + height);
      }
    };
    const drawVerticalStripes = (x: number, y: number, width: number, height: number) => {
      if (width <= 0 || height <= 0) {
        return;
      }

      for (let sy = y - width; sy < y + height; sy += stripeStep) {
        g.lineBetween(x, sy, x + width, sy + width);
      }
    };
    drawHorizontalStripes(this.arenaBounds.left, this.arenaBounds.top, this.arenaBounds.width, bounds.top - this.arenaBounds.top);
    drawHorizontalStripes(this.arenaBounds.left, bounds.bottom, this.arenaBounds.width, this.arenaBounds.bottom - bounds.bottom);
    drawVerticalStripes(this.arenaBounds.left, bounds.top, bounds.left - this.arenaBounds.left, bounds.height);
    drawVerticalStripes(bounds.right, bounds.top, this.arenaBounds.right - bounds.right, bounds.height);
    g.lineStyle(5, this.map.accent, 0.95);
    g.strokeRoundedRect(bounds.x, bounds.y, bounds.width, bounds.height, 8);
    g.fillStyle(this.map.accent, 0.075);
    g.fillRoundedRect(bounds.x, bounds.y, bounds.width, bounds.height, 8);
    this.tweens.add({
      targets: g,
      alpha: 0.65,
      duration: 220,
      yoyo: true
    });
  }
}
