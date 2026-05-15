import * as Phaser from "phaser";
import { SKILL_READY_HOLD_MS, type SkillBallActor, type SkillContext } from "./types";

const ICE_AURA_RADIUS = 118;
const ICE_AURA_MULTIPLIER = 0.6;
export const ICE_CLUB_COOLDOWN_MS = 6000;
export const ICE_SPIKE_COOLDOWN_MS = 1000;
const ICE_CLUB_DAMAGE = 16;
const ICE_SPIKE_DAMAGE = 5;

export function updateIceBallSkills(context: SkillContext, ball: SkillBallActor, time: number) {
  applyColdAura(context, ball, time);

  if (time >= ball.nextActiveAt + SKILL_READY_HOLD_MS) {
    ball.nextActiveAt = time + ICE_CLUB_COOLDOWN_MS;
    castIceClub(context, ball);
  }

  if (ball.data.currentHp / ball.data.maxHp <= 0.5 && time - ball.lastIceSpikeAt >= ICE_SPIKE_COOLDOWN_MS + SKILL_READY_HOLD_MS) {
    ball.lastIceSpikeAt = time;
    shootIceSpike(context, ball);
  }
}

function applyColdAura(context: SkillContext, source: SkillBallActor, time: number) {
  if (!source.iceAuraVisual || !source.iceAuraVisual.active) {
    source.iceAuraVisual = context.vfx.updateIceAura(undefined, source.sprite.x, source.sprite.y, ICE_AURA_RADIUS, time);
  }

  source.iceAuraVisual = context.vfx.updateIceAura(source.iceAuraVisual, source.sprite.x, source.sprite.y, ICE_AURA_RADIUS, time);

  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }

    const distance = Phaser.Math.Distance.Between(source.sprite.x, source.sprite.y, ball.sprite.x, ball.sprite.y);
    if (distance <= ICE_AURA_RADIUS) {
      if (ball.data.kind === "goku" && (ball.gokuDashUntil > time || ball.gokuChargeUntil > time)) {
        continue;
      }

      ball.speedMultiplier = Math.min(ball.speedMultiplier, ICE_AURA_MULTIPLIER);
      if (context.rng() < 0.025) {
        context.emitFlyingSprite("fx-magic", ball.sprite.x, ball.sprite.y, 0xb9f2ff, 16, 26, 420);
      }
    }
  }
}

function castIceClub(context: SkillContext, source: SkillBallActor) {
  const target = context.findNearestEnemy(source);
  if (!target) {
    return;
  }

  const angle = Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y);
  const reach = 150;
  const hitX = source.sprite.x + Math.cos(angle) * reach;
  const hitY = source.sprite.y + Math.sin(angle) * reach;
  context.showSkillName(source.sprite.x, source.sprite.y - 64, "ICE CLUB", "#dff8ff");
  context.vfx.iceClub(source.sprite.x, source.sprite.y, hitX, hitY, angle);
  context.pushEvent(`${source.data.name} swings Ice Club`);

  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }

    const distance = Phaser.Math.Distance.Between(hitX, hitY, ball.sprite.x, ball.sprite.y);
    const targetAngle = Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, ball.sprite.x, ball.sprite.y);
    if (distance <= 95 && Math.abs(Phaser.Math.Angle.Wrap(targetAngle - angle)) <= Phaser.Math.DegToRad(55)) {
      const slamBonus = willSlamIntoWall(context, ball, angle) ? 10 : 0;
      context.applySkillDamage(source, ball, ICE_CLUB_DAMAGE + slamBonus, slamBonus > 0 ? "Ice Club wall slam" : "Ice Club", angle, 620, "slow");
      ball.speedMultiplier = Math.min(ball.speedMultiplier, 0.72);
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const distance = Phaser.Math.Distance.Between(hitX, hitY, clone.sprite.x, clone.sprite.y);
    const targetAngle = Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, clone.sprite.x, clone.sprite.y);
    if (distance <= 95 + clone.radius && Math.abs(Phaser.Math.Angle.Wrap(targetAngle - angle)) <= Phaser.Math.DegToRad(55)) {
      context.damageClone(source, clone, ICE_CLUB_DAMAGE, "Ice Club", angle, 620);
    }
  }
}

function shootIceSpike(context: SkillContext, source: SkillBallActor) {
  const target = context.findNearestEnemy(source);
  if (!target) {
    return;
  }

  const angle = Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y);
  context.showSkillName(source.sprite.x, source.sprite.y - 64, "ICE SPIKE", "#dff8ff");
  const range = 520;
  const startX = source.sprite.x + Math.cos(angle) * (source.data.size + 8);
  const startY = source.sprite.y + Math.sin(angle) * (source.data.size + 8);
  const endX = startX + Math.cos(angle) * range;
  const endY = startY + Math.sin(angle) * range;
  context.vfx.iceSpike(startX, startY, endX, endY, angle);

  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }

    const distanceToLine = distancePointToSegment(ball.sprite.x, ball.sprite.y, startX, startY, endX, endY);
    const forwardDistance = Phaser.Math.Distance.Between(startX, startY, ball.sprite.x, ball.sprite.y);
    const angleToBall = Phaser.Math.Angle.Between(startX, startY, ball.sprite.x, ball.sprite.y);
    if (forwardDistance <= range && distanceToLine <= ball.data.size + 12 && Math.abs(Phaser.Math.Angle.Wrap(angleToBall - angle)) <= Phaser.Math.DegToRad(18)) {
      context.applySkillDamage(source, ball, ICE_SPIKE_DAMAGE, "Ice Spike", angle, 280, "slow");
      ball.speedMultiplier = Math.min(ball.speedMultiplier, 0.78);
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const distanceToLine = distancePointToSegment(clone.sprite.x, clone.sprite.y, startX, startY, endX, endY);
    const forwardDistance = Phaser.Math.Distance.Between(startX, startY, clone.sprite.x, clone.sprite.y);
    const angleToClone = Phaser.Math.Angle.Between(startX, startY, clone.sprite.x, clone.sprite.y);
    if (forwardDistance <= range && distanceToLine <= clone.radius + 12 && Math.abs(Phaser.Math.Angle.Wrap(angleToClone - angle)) <= Phaser.Math.DegToRad(18)) {
      context.damageClone(source, clone, ICE_SPIKE_DAMAGE, "Ice Spike", angle, 280);
    }
  }
}

function distancePointToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared === 0) {
    return Phaser.Math.Distance.Between(px, py, x1, y1);
  }

  const t = Phaser.Math.Clamp(((px - x1) * dx + (py - y1) * dy) / lengthSquared, 0, 1);
  const closestX = x1 + t * dx;
  const closestY = y1 + t * dy;
  return Phaser.Math.Distance.Between(px, py, closestX, closestY);
}

function willSlamIntoWall(context: SkillContext, target: SkillBallActor, angle: number) {
  const worldBounds = context.scene.physics.world.bounds;
  const projectedX = target.sprite.x + Math.cos(angle) * 140;
  const projectedY = target.sprite.y + Math.sin(angle) * 140;
  return projectedX < worldBounds.x + target.data.size || projectedX > worldBounds.right - target.data.size || projectedY < worldBounds.y + target.data.size || projectedY > worldBounds.bottom - target.data.size;
}
