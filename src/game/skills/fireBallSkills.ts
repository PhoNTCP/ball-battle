import * as Phaser from "phaser";
import { SKILL_READY_HOLD_MS, type SkillBallActor, type SkillContext } from "./types";

const FIRE_TRAIL_INTERVAL_MS = 180;
const FIRE_TRAIL_DURATION_MS = 2000;
export const FIRE_ACTIVE_COOLDOWN_MS = 10000;
export const FIRE_ULTIMATE_COOLDOWN_MS = 5000;
const FIRE_TRAIL_RADIUS = 34;
const FLAME_CONE_DAMAGE = 18;
const INFERNO_RING_DAMAGE = 28;

export function updateFireBallSkills(context: SkillContext, ball: SkillBallActor, time: number) {
  const speed = ball.body.velocity.length();

  if (speed > 65 && time - ball.lastFireTrailAt >= FIRE_TRAIL_INTERVAL_MS) {
    ball.lastFireTrailAt = time;
    createFirePatch(context, ball, ball.sprite.x, ball.sprite.y, FIRE_TRAIL_RADIUS, FIRE_TRAIL_DURATION_MS, "Fire Trail");
  }

  if (time >= ball.nextActiveAt + SKILL_READY_HOLD_MS) {
    ball.nextActiveAt = time + FIRE_ACTIVE_COOLDOWN_MS;
    castFireCone(context, ball);
  }

  if (ball.data.currentHp / ball.data.maxHp <= 0.5 && time >= ball.nextUltimateAt + SKILL_READY_HOLD_MS) {
    ball.nextUltimateAt = time + FIRE_ULTIMATE_COOLDOWN_MS;
    castFireRing(context, ball);
  }
}

function createFirePatch(context: SkillContext, owner: SkillBallActor, x: number, y: number, radius: number, duration: number, reason: string) {
  const shape = context.scene.add.circle(x, y, radius, 0xff6b38, 0.001);
  shape.setDepth(3);
  context.hazards.push({
    shape,
    expiresAt: context.scene.time.now + duration,
    damagePerSecond: 2,
    status: "burn",
    ownerId: owner.data.id,
    ownerTeam: owner.data.team
  });
  context.vfx.fireTrail(x, y, radius, duration);
  context.scene.time.delayedCall(duration, () => shape.destroy());

  if (context.rng() < 0.18) {
    context.pushEvent(reason);
  }
}

function castFireCone(context: SkillContext, source: SkillBallActor) {
  const target = context.findNearestEnemy(source);
  if (!target) {
    return;
  }

  const originX = source.sprite.x;
  const originY = source.sprite.y;
  const angle = Phaser.Math.Angle.Between(originX, originY, target.sprite.x, target.sprite.y);
  context.showSkillName(originX, originY - 62, "FLAME CONE", "#ffb13b");
  const range = 230;
  const spread = Phaser.Math.DegToRad(34);
  context.vfx.flameCone(originX, originY, angle, range, spread);

  context.pushEvent(`${source.data.name} casts Flame Cone`);

  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(originX, originY, ball.sprite.x, ball.sprite.y);
    const targetAngle = Phaser.Math.Angle.Between(originX, originY, ball.sprite.x, ball.sprite.y);
    if (distance <= range && Math.abs(Phaser.Math.Angle.Wrap(targetAngle - angle)) <= spread) {
      context.applySkillDamage(source, ball, FLAME_CONE_DAMAGE, "Flame Cone", angle, 430, "burn");
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const distance = Phaser.Math.Distance.Between(originX, originY, clone.sprite.x, clone.sprite.y);
    const targetAngle = Phaser.Math.Angle.Between(originX, originY, clone.sprite.x, clone.sprite.y);
    if (distance <= range && Math.abs(Phaser.Math.Angle.Wrap(targetAngle - angle)) <= spread) {
      context.damageClone(source, clone, FLAME_CONE_DAMAGE, "Flame Cone", angle, 430);
    }
  }
}

function castFireRing(context: SkillContext, source: SkillBallActor) {
  const x = source.sprite.x;
  const y = source.sprite.y;
  const radius = 190;

  context.showSkillName(x, y - 72, "INFERNO RING", "#ffb13b");
  context.pushEvent(`${source.data.name} unleashes Inferno Ring`);
  context.vfx.infernoRing(x, y, radius);

  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(x, y, ball.sprite.x, ball.sprite.y);
    if (distance <= radius) {
      const angle = Phaser.Math.Angle.Between(x, y, ball.sprite.x, ball.sprite.y);
      context.applySkillDamage(source, ball, INFERNO_RING_DAMAGE, "Inferno Ring", angle, 560, "burn");
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const distance = Phaser.Math.Distance.Between(x, y, clone.sprite.x, clone.sprite.y);
    if (distance <= radius + clone.radius) {
      const angle = Phaser.Math.Angle.Between(x, y, clone.sprite.x, clone.sprite.y);
      context.damageClone(source, clone, INFERNO_RING_DAMAGE, "Inferno Ring", angle, 560);
    }
  }
}
