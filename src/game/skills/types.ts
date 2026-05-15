import type * as Phaser from "phaser";
import type { VfxManager } from "@/game/vfx/VfxManager";
import type { BallRuntime, BattleStats, StatusType } from "@/game/types";

export const SKILL_READY_HOLD_MS = 900;

export type NarutoCloneActor = {
  id: string;
  ownerId: string;
  team: number;
  sprite: Phaser.GameObjects.Arc;
  visual: Phaser.GameObjects.Image;
  hpBar?: Phaser.GameObjects.Graphics;
  hp: number;
  maxHp: number;
  radius: number;
  speed: number;
  damage: number;
  expiresAt: number;
  chargeUntil: number;
  nextThrowAt: number;
  hitIds: Set<string>;
  active: boolean;
  kind: "decoy" | "rush";
};

export type NarutoToadActor = {
  sprite: Phaser.GameObjects.Arc;
  visual: Phaser.GameObjects.Image;
  hpBar: Phaser.GameObjects.Graphics;
  hp: number;
  maxHp: number;
  radius: number;
  expiresAt: number;
  nextAttackAt: number;
  active: boolean;
};

export type NarutoKuramaActor = {
  sprite: Phaser.GameObjects.Arc;
  visual: Phaser.GameObjects.Image;
  hpBar: Phaser.GameObjects.Graphics;
  hp: number;
  maxHp: number;
  radius: number;
  nextAttackAt: number;
  active: boolean;
};

export type SkillBallActor = {
  data: BallRuntime;
  body: Phaser.Physics.Arcade.Body;
  sprite: Phaser.GameObjects.Arc;
  visual: Phaser.GameObjects.Image;
  hpBar: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
  hpText: Phaser.GameObjects.Text;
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
  lastGutsSlashAt: number;
  gutsArsenalLockUntil: number;
  gutsBerserkerUntil: number;
  gutsBerserkerStartKills: number;
  gutsUltimateCheckAt: number;
  gutsExhaustedUntil: number;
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
  gutsSwordVisual?: Phaser.GameObjects.Rectangle;
  nextActiveAt: number;
  nextUltimateAt: number;
  ultimateUsed: boolean;
  speedMultiplier: number;
  eliminated: boolean;
};

export type SkillHazardZone = {
  shape: Phaser.GameObjects.Arc;
  expiresAt: number;
  damagePerSecond: number;
  status: StatusType;
  ownerId?: string;
  ownerTeam?: number;
};

export type SkillContext = {
  scene: Phaser.Scene;
  balls: SkillBallActor[];
  getEnemyClones: (source: SkillBallActor) => NarutoCloneActor[];
  damageClone: (source: SkillBallActor, clone: NarutoCloneActor, amount: number, reason: string, knockbackAngle: number, knockback: number) => void;
  hazards: SkillHazardZone[];
  rng: () => number;
  findNearestEnemy: (source: SkillBallActor) => SkillBallActor | null;
  getArenaBounds: () => Phaser.Geom.Rectangle;
  applySkillDamage: (source: SkillBallActor, target: SkillBallActor, amount: number, reason: string, knockbackAngle: number, knockback: number, status?: StatusType) => void;
  eliminateBall: (target: SkillBallActor, attacker: SkillBallActor | string) => void;
  emitFlyingSprite: (key: string, x: number, y: number, color: number, size: number, distance: number, duration: number) => void;
  emitShockwave: (x: number, y: number, color: number, size: number) => void;
  showSkillName: (x: number, y: number, name: string, color?: string, options?: { skipDefaultSound?: boolean }) => void;
  vfx: VfxManager;
  pushEvent: (message: string) => void;
  playSound: (key: string, volume: number, cooldownMs?: number) => void;
  damageLog: BattleStats["damageLog"];
};
