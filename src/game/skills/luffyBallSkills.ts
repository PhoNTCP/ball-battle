import * as Phaser from "phaser";
import { SKILL_READY_HOLD_MS, type NarutoCloneActor, type SkillBallActor, type SkillContext } from "./types";

const RUBBER_COUNTER_REDUCTION = 0.35;
const GEAR_5_REDUCTION = 0.6;
export const RUBBER_PISTOL_COOLDOWN_MS = 1000;
export const GATLING_COOLDOWN_MS = 10000;
const GATLING_SHOTS = 20;
const GATLING_INTERVAL_MS = 85;
const GATLING_WINDUP_MS = 980;
const GATLING_CONE_DEGREES = 40;
const PISTOL_SPREAD_DEGREES = 12;
export const GIANT_PUNCH_COOLDOWN_MS = 13000;
const GIANT_PUNCH_CHARGE_MS = 1900;
const BAJRANG_GUN_LABEL = "Gomu Gomu no Bajrang Gun";
const BAJRANG_CENTER_RADIUS = 170;
const BAJRANG_OUTER_RADIUS = 460;
const GEAR_5_DURATION_MS = 800000;
export const GEAR_5_COOLDOWN_MS = 30000;

type PunchHit = { kind: "ball"; target: SkillBallActor } | { kind: "clone"; target: NarutoCloneActor };

export function updateLuffyBallSkills(context: SkillContext, ball: SkillBallActor, time: number) {
  const gearActive = ball.luffyGearUntil > time;

  if (gearActive) {
    ball.speedMultiplier = Math.max(ball.speedMultiplier, 1.28);
    updateGear5Visuals(context, ball, time);
  }

  if (ball.luffyActionLockUntil > time) {
    ball.body.setVelocity(0, 0);
    ball.speedMultiplier = 0;
    return;
  }

  if (time >= ball.lastLuffyPunchAt + RUBBER_PISTOL_COOLDOWN_MS + SKILL_READY_HOLD_MS) {
    ball.lastLuffyPunchAt = time;
    castRubberPistol(context, ball, "GUM PISTOL", 1, 1);
  }

  if (time >= ball.nextLuffyGatlingAt + SKILL_READY_HOLD_MS) {
    ball.nextLuffyGatlingAt = time + GATLING_COOLDOWN_MS;
    castGatling(context, ball);
  }

  if (time >= ball.nextLuffyGiantAt + SKILL_READY_HOLD_MS) {
    ball.nextLuffyGiantAt = time + GIANT_PUNCH_COOLDOWN_MS;
    chargeGiantPunch(context, ball, time, gearActive ? BAJRANG_GUN_LABEL : "GIANT PISTOL");
  }

  if (ball.data.currentHp / ball.data.maxHp <= 0.5 && time >= ball.nextUltimateAt + SKILL_READY_HOLD_MS && ball.luffyGearUntil <= time) {
    ball.nextUltimateAt = time + GEAR_5_COOLDOWN_MS;
    awakenGear5(context, ball, time);
  }
}

export function getLuffyCollisionDamageMultiplier(ball: SkillBallActor, time: number) {
  return ball.luffyGearUntil > time ? 1 - GEAR_5_REDUCTION : 1 - RUBBER_COUNTER_REDUCTION;
}

export function triggerLuffyRubberCounter(context: SkillContext, defender: SkillBallActor, attacker: SkillBallActor, impact: number, time: number) {
  if (time - defender.lastLuffyPunchAt < 220) {
    return;
  }

  const gearActive = defender.luffyGearUntil > time;
  const angle = Phaser.Math.Angle.Between(defender.sprite.x, defender.sprite.y, attacker.sprite.x, attacker.sprite.y);
  const knockback = (gearActive ? 780 : 560) + impact * 46;
  attacker.body.setMaxVelocity(Math.max(attacker.data.speed * 3, knockback));
  attacker.body.setVelocity(Math.cos(angle) * knockback, Math.sin(angle) * knockback);
  context.emitShockwave(defender.sprite.x, defender.sprite.y, gearActive ? 0xffffff : 0xffd05f, gearActive ? 220 : 160);
  context.showSkillName(defender.sprite.x, defender.sprite.y - defender.data.size - 28, "RUBBER COUNTER", gearActive ? "#ffffff" : "#ffdf5d", { skipDefaultSound: true });
  context.playSound("luffy-stretch-sfx", gearActive ? 0.24 : 0.18, 1600);
  emitLuffyImpact(context, attacker.sprite.x, attacker.sprite.y, gearActive ? 1.7 : 1.05, gearActive);
}

function castRubberPistol(context: SkillContext, source: SkillBallActor, label: string, damageScale: number, rangeScale: number) {
  const target = findNearestPunchTarget(context, source);
  const gearScale = getGearScale(source, context.scene.time.now, label);
  const range = 430 * rangeScale * gearScale;
  const angle = target ? Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y) : getFallbackPunchAngle(context, source);
  const damage = source.data.attack * damageScale * getGearDamageScale(source, context.scene.time.now);
  const knockback = 330 * damageScale * gearScale;
  context.showSkillName(source.sprite.x, source.sprite.y - source.data.size - 32, label, source.luffyGearUntil > context.scene.time.now ? "#ffffff" : "#ffdf5d", {
    skipDefaultSound: label !== "GUM PISTOL"
  });
  if (label !== "GUM PISTOL") {
    context.playSound("luffy-stretch-sfx", label.includes("GIANT") ? 0.28 : 0.2, 1200);
  }
  if (label === "GUM PISTOL") {
    const aimAngle = angle + Phaser.Math.DegToRad((context.rng() - 0.5) * PISTOL_SPREAD_DEGREES);
    const endX = source.sprite.x + Math.cos(aimAngle) * range;
    const endY = source.sprite.y + Math.sin(aimAngle) * range;
    const hits = findPunchHits(context, source, source.sprite.x, source.sprite.y, endX, endY, 22 * gearScale);

    drawRubberPunchToPoint(context, source, endX, endY, aimAngle, label, damageScale, gearScale);
    if (hits.length === 0) {
      return;
    }

    for (const hit of hits) {
      emitLuffyImpact(context, hit.target.sprite.x, hit.target.sprite.y, 1.05, source.luffyGearUntil > context.scene.time.now);
      context.emitShockwave(hit.target.sprite.x, hit.target.sprite.y, source.luffyGearUntil > context.scene.time.now ? 0xffffff : 0xffd05f, 115 * damageScale * gearScale);
      applyPunchDamage(context, source, hit, damage, formatDamageReason(label), aimAngle, knockback);
    }
  } else {
    const endX = source.sprite.x + Math.cos(angle) * range;
    const endY = source.sprite.y + Math.sin(angle) * range;
    const hits = findPunchHits(context, source, source.sprite.x, source.sprite.y, endX, endY, label.includes("GIANT") ? 54 * gearScale : 28 * gearScale);
    if (hits.length === 0) {
      drawRubberPunchToPoint(context, source, endX, endY, angle, label, damageScale, gearScale);
      return;
    }
    drawRubberPunchToPoint(context, source, endX, endY, angle, label, damageScale, gearScale);
    for (const hit of hits) {
      if (label.includes("GIANT")) {
        context.playSound("luffy-attack-sfx", 0.32, 2600);
        emitGiantImpact(context, hit.target.sprite.x, hit.target.sprite.y, gearScale);
      } else {
        emitLuffyImpact(context, hit.target.sprite.x, hit.target.sprite.y, label === "GUM GATLING" ? 0.82 : 1.05, source.luffyGearUntil > context.scene.time.now);
      }
      context.emitShockwave(hit.target.sprite.x, hit.target.sprite.y, source.luffyGearUntil > context.scene.time.now ? 0xffffff : 0xffd05f, 115 * damageScale * gearScale);
      applyPunchDamage(context, source, hit, damage, formatDamageReason(label), angle, knockback);
    }
  }
}

function castGatling(context: SkillContext, source: SkillBallActor) {
  showLingeringSkillName(context, source.sprite.x, source.sprite.y - source.data.size - 34, "GUM GATLING", source.luffyGearUntil > context.scene.time.now ? "#ffffff" : "#ffdf5d", 1400);
  context.pushEvent(`${source.data.name} launches Gum Gatling`);
  context.playSound("luffy-gomu-sfx", 0.26, 2200);
  source.luffyActionLockUntil = context.scene.time.now + GATLING_WINDUP_MS + (GATLING_SHOTS - 1) * GATLING_INTERVAL_MS + 280;
  source.body.setVelocity(0, 0);
  const baseAngle = getGatlingBaseAngle(context, source);

  for (let i = 0; i < GATLING_SHOTS; i += 1) {
    context.scene.time.delayedCall(GATLING_WINDUP_MS + i * GATLING_INTERVAL_MS, () => {
      if (source.data.currentHp <= 0 || source.eliminated) {
        return;
      }
      if (i === 0) {
        context.playSound("luffy-stretch-sfx", 0.2, 1700);
      }
      fireGatlingShot(context, source, baseAngle);
    });
  }
}

function fireGatlingShot(context: SkillContext, source: SkillBallActor, baseAngle: number) {
  const label = "GUM GATLING";
  const gearScale = getGearScale(source, context.scene.time.now, label);
  const range = 430 * 0.95 * gearScale;
  const target = findNearestPunchTarget(context, source);
  const targetedAngle = target ? Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y) : baseAngle;
  const angle = targetedAngle + Phaser.Math.DegToRad((context.rng() - 0.5) * GATLING_CONE_DEGREES);
  const startX = source.sprite.x;
  const startY = source.sprite.y;
  const endX = startX + Math.cos(angle) * range;
  const endY = startY + Math.sin(angle) * range;
  const hits = findPunchHits(context, source, startX, startY, endX, endY, 18 * gearScale);

  drawRubberPunchToPoint(context, source, endX, endY, angle, label, 0.56, gearScale);
  if (hits.length === 0) {
    return;
  }

  const damage = source.data.attack * 0.56 * getGearDamageScale(source, context.scene.time.now);
  const knockback = 330 * 0.56 * gearScale;
  for (const hit of hits) {
    applyPunchDamage(context, source, hit, damage, "Gum Gatling", angle, knockback);
  }
}

function chargeGiantPunch(context: SkillContext, source: SkillBallActor, time: number, label: string) {
  const bajrangGun = label === BAJRANG_GUN_LABEL;
  source.luffyActionLockUntil = time + GIANT_PUNCH_CHARGE_MS + (bajrangGun ? 900 : 120);
  source.body.setVelocity(0, 0);
  context.showSkillName(source.sprite.x, source.sprite.y - source.data.size - 42, bajrangGun ? BAJRANG_GUN_LABEL : "CHARGE", source.luffyGearUntil > time ? "#ffffff" : "#ffdf5d", { skipDefaultSound: true });
  context.pushEvent(`${source.data.name} charges ${formatDamageReason(label)}`);
  context.playSound("luffy-gomu-sfx", 0.28, 2200);
  emitGearRing(context, source.sprite.x, source.sprite.y, bajrangGun ? 2.35 : source.luffyGearUntil > time ? 1.7 : 1.25, GIANT_PUNCH_CHARGE_MS + 180);
  emitRubberSpiral(context, source, bajrangGun ? 1.35 : source.luffyGearUntil > time ? 1.1 : 0.85, GIANT_PUNCH_CHARGE_MS + 180);

  context.scene.time.delayedCall(GIANT_PUNCH_CHARGE_MS, () => {
    if (source.data.currentHp <= 0 || source.eliminated) {
      return;
    }
    if (bajrangGun) {
      castBajrangGun(context, source);
      return;
    }
    castRubberPistol(context, source, label, 2.65, 2.15);
  });
}

function castBajrangGun(context: SkillContext, source: SkillBallActor) {
  const bounds = context.getArenaBounds();
  const x = bounds.centerX;
  const y = bounds.centerY;
  const fist = context.scene.add
    .image(x, y - 520, "luffy-bajrang-fist")
    .setDepth(24)
    .setAlpha(0)
    .setDisplaySize(420, 780)
    .setBlendMode(Phaser.BlendModes.ADD);

  context.pushEvent(`${source.data.name} drops Bajrang Gun into the arena center`);
  context.playSound("luffy-attack-sfx", 0.38, 2600);
  context.vfx.flash(0xffffff, 0.12, 130);
  context.vfx.shake(0.006, 240);

  context.scene.tweens.add({
    targets: fist,
    y: y - 120,
    alpha: 0.98,
    scale: 1.14,
    duration: 620,
    ease: "Cubic.easeIn",
    onComplete: () => {
      applyBajrangGunDamage(context, source, x, y);
      emitBajrangImpact(context, x, y);
      context.emitShockwave(x, y, 0xff2744, BAJRANG_OUTER_RADIUS * 2.1);
      context.vfx.flash(0xffd8dd, 0.18, 180);
      context.vfx.shake(0.018, 520);
      context.scene.tweens.add({
        targets: fist,
        alpha: 0,
        scale: 1.34,
        duration: 520,
        ease: "Cubic.easeOut",
        onComplete: () => fist.destroy()
      });
    }
  });
}

function applyBajrangGunDamage(context: SkillContext, source: SkillBallActor, x: number, y: number) {
  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(x, y, ball.sprite.x, ball.sprite.y);
    if (distance > BAJRANG_OUTER_RADIUS + ball.data.size) {
      continue;
    }
    const directHit = distance <= BAJRANG_CENTER_RADIUS + ball.data.size;
    const angle = distance > 1 ? Phaser.Math.Angle.Between(x, y, ball.sprite.x, ball.sprite.y) : context.rng() * Math.PI * 2;
    const damage = source.data.attack * 2.65 * (directHit ? 3 : 2);
    context.applySkillDamage(source, ball, damage, directHit ? "Bajrang Gun direct hit" : "Bajrang Gun shockwave", angle, directHit ? 1450 : 920);
  }

  for (const clone of context.getEnemyClones(source)) {
    if (!clone.active || clone.hp <= 0) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(x, y, clone.sprite.x, clone.sprite.y);
    if (distance > BAJRANG_OUTER_RADIUS + clone.radius) {
      continue;
    }
    const directHit = distance <= BAJRANG_CENTER_RADIUS + clone.radius;
    const angle = distance > 1 ? Phaser.Math.Angle.Between(x, y, clone.sprite.x, clone.sprite.y) : context.rng() * Math.PI * 2;
    const damage = source.data.attack * 2.65 * (directHit ? 3 : 2);
    context.damageClone(source, clone, damage, directHit ? "Bajrang Gun direct hit" : "Bajrang Gun shockwave", angle, directHit ? 1450 : 920);
  }
}

function awakenGear5(context: SkillContext, source: SkillBallActor, time: number) {
  source.luffyGearUntil = time + GEAR_5_DURATION_MS;
  source.sprite.setFillStyle(0xffffff, 0.24);
  source.body.setMass(source.data.mass * 1.22);
  source.body.setMaxVelocity(source.data.speed * 2.1);
  source.visual.clearTint();
  source.visual.setTexture("luffy-gear5-ball-model");
  source.visual.setDisplaySize(source.data.size * 2.65, source.data.size * 2.65);
  context.showSkillName(source.sprite.x, source.sprite.y - 86, "GEAR 5 NIKA", "#ffffff");
  context.pushEvent(`${source.data.name} awakens Gear 5 Nika`);
  context.vfx.flash(0xffffff, 0.18, 160);
  context.vfx.shake(0.007, 240);
  context.emitShockwave(source.sprite.x, source.sprite.y, 0xffffff, 420);
  emitGearRing(context, source.sprite.x, source.sprite.y, 2.05, 1600);
  emitRubberSpiral(context, source, 1.15, 1300);
  context.vfx.burst("fx-magic", source.sprite.x, source.sprite.y, 0xffffff, 28, [16, 36], 170, 1250);
}

function updateGear5Visuals(context: SkillContext, source: SkillBallActor, time: number) {
  const pulse = 1 + Math.sin(time / 150) * 0.04;
  source.sprite.setFillStyle(0xffffff, 0.22 + Math.sin(time / 210) * 0.05);
  source.visual.clearTint();
  source.visual.setTexture("luffy-gear5-ball-model");
  source.visual.setDisplaySize(source.data.size * 2.65 * pulse, source.data.size * 2.65 * pulse);

  if (context.rng() < 0.08) {
    context.emitFlyingSprite("fx-magic", source.sprite.x, source.sprite.y, 0xffffff, 18, 36, 520);
  }
}

function drawRubberPunch(context: SkillContext, source: SkillBallActor, target: SkillBallActor, angle: number, label: string, damageScale: number, gearScale: number) {
  drawRubberPunchToPoint(context, source, target.sprite.x, target.sprite.y, angle, label, damageScale, gearScale);
  if (label.includes("GIANT")) {
    emitGiantImpact(context, target.sprite.x, target.sprite.y, gearScale);
  } else {
    emitLuffyImpact(context, target.sprite.x, target.sprite.y, label === "GUM GATLING" ? 0.82 : 1.05, source.luffyGearUntil > context.scene.time.now);
  }
  context.emitShockwave(target.sprite.x, target.sprite.y, source.luffyGearUntil > context.scene.time.now ? 0xffffff : 0xffd05f, 115 * damageScale * gearScale);
}

function drawRubberPunchToPoint(context: SkillContext, source: SkillBallActor, endX: number, endY: number, angle: number, label: string, damageScale: number, gearScale: number) {
  const color = source.luffyGearUntil > context.scene.time.now ? 0xffffff : 0xffd05f;
  const distance = Phaser.Math.Distance.Between(source.sprite.x, source.sprite.y, endX, endY);
  const midX = (source.sprite.x + endX) / 2;
  const midY = (source.sprite.y + endY) / 2;
  const textureKey = getPunchTextureKey(label);
  const punchHeight = getPunchHeight(label) * gearScale;
  const punchWidth = Math.max(160, distance + source.data.size * 2.5) * (label.includes("GIANT") ? 1.12 : 1);
  const effectDuration = getPunchEffectDuration(label);
  const punch = context.scene.add
    .image(midX, midY, textureKey)
    .setDepth(18)
    .setAlpha(source.luffyGearUntil > context.scene.time.now ? 0.98 : 0.9)
    .setDisplaySize(punchWidth, punchHeight)
    .setRotation(angle)
    .setBlendMode(Phaser.BlendModes.ADD);

  if (source.luffyGearUntil > context.scene.time.now) {
    punch.setTint(0xffffff);
  }

  context.scene.tweens.add({
    targets: punch,
    scaleX: 0.68,
    scaleY: 1.08,
    alpha: 0,
    duration: effectDuration,
    ease: "Cubic.easeOut",
    onComplete: () => punch.destroy()
  });
}

function findPunchHits(context: SkillContext, source: SkillBallActor, startX: number, startY: number, endX: number, endY: number, width: number) {
  const hits: Array<{ hit: PunchHit; distance: number }> = [];
  const candidates: PunchHit[] = [
    ...context.balls
      .filter((ball) => ball !== source && ball.data.currentHp > 0 && ball.data.team !== source.data.team)
      .map((target) => ({ kind: "ball" as const, target })),
    ...context.getEnemyClones(source).map((target) => ({ kind: "clone" as const, target }))
  ];

  for (const candidate of candidates) {
    const target = candidate.target;
    const radius = candidate.kind === "ball" ? candidate.target.data.size : candidate.target.radius;
    if (candidate.kind === "clone" && (!candidate.target.active || candidate.target.hp <= 0)) {
      continue;
    }

    const lineDistance = distancePointToSegment(target.sprite.x, target.sprite.y, startX, startY, endX, endY);
    if (lineDistance > width + radius) {
      continue;
    }

    const forwardDistance = Phaser.Math.Distance.Between(startX, startY, target.sprite.x, target.sprite.y);
    const angleToBall = Phaser.Math.Angle.Between(startX, startY, target.sprite.x, target.sprite.y);
    const punchAngle = Phaser.Math.Angle.Between(startX, startY, endX, endY);
    if (Math.abs(Phaser.Math.Angle.Wrap(angleToBall - punchAngle)) > Phaser.Math.DegToRad(18)) {
      continue;
    }

    hits.push({ hit: candidate, distance: forwardDistance });
  }

  return hits.sort((a, b) => a.distance - b.distance).map((entry) => entry.hit);
}

function applyPunchDamage(context: SkillContext, source: SkillBallActor, hit: PunchHit, damage: number, reason: string, angle: number, knockback: number) {
  if (hit.kind === "clone") {
    context.damageClone(source, hit.target, damage, reason, angle, knockback);
    return;
  }

  context.applySkillDamage(source, hit.target, damage, reason, angle, knockback);
}

function getGatlingBaseAngle(context: SkillContext, source: SkillBallActor) {
  const target = findNearestPunchTarget(context, source);
  if (target) {
    return Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y);
  }

  return getFallbackPunchAngle(context, source);
}

function findNearestPunchTarget(context: SkillContext, source: SkillBallActor) {
  let target: { sprite: Phaser.GameObjects.Arc } | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }

    const distance = Phaser.Math.Distance.Between(source.sprite.x, source.sprite.y, ball.sprite.x, ball.sprite.y);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      target = ball;
    }
  }

  for (const clone of context.getEnemyClones(source)) {
    if (!clone.active || clone.hp <= 0) {
      continue;
    }

    const distance = Phaser.Math.Distance.Between(source.sprite.x, source.sprite.y, clone.sprite.x, clone.sprite.y);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      target = clone;
    }
  }

  return target;
}

function getFallbackPunchAngle(context: SkillContext, source: SkillBallActor) {
  if (source.body.velocity.length() > 8) {
    return Math.atan2(source.body.velocity.y, source.body.velocity.x);
  }

  return context.rng() * Math.PI * 2;
}

function showLingeringSkillName(context: SkillContext, x: number, y: number, name: string, color: string, duration: number) {
  const text = context.scene.add
    .text(x, y, name, {
      color,
      fontFamily: "Arial",
      fontSize: "18px",
      fontStyle: "bold"
    })
    .setOrigin(0.5)
    .setDepth(30);
  text.setStroke("#101116", 5);
  context.scene.tweens.add({
    targets: text,
    y: y - 18,
    alpha: 0,
    scale: 1.08,
    duration,
    ease: "Cubic.easeOut",
    onComplete: () => text.destroy()
  });
}

function emitLuffyImpact(context: SkillContext, x: number, y: number, scale: number, gearActive: boolean) {
  const key = scale > 1.4 ? "luffy-impact-large" : scale > 0.95 ? "luffy-impact-medium" : "luffy-impact-small";
  const hit = context.scene.add
    .image(x, y, key)
    .setDepth(20)
    .setAlpha(gearActive ? 0.98 : 0.9)
    .setDisplaySize(105 * scale, 92 * scale)
    .setBlendMode(Phaser.BlendModes.ADD);
  if (gearActive) {
    hit.setTint(0xffffff);
  }
  context.scene.tweens.add({
    targets: hit,
    alpha: 0,
    scale: 1.45,
    duration: 540,
    ease: "Cubic.easeOut",
    onComplete: () => hit.destroy()
  });
}

function emitGiantImpact(context: SkillContext, x: number, y: number, gearScale: number) {
  const impact = context.scene.add
    .image(x, y + 18 * gearScale, "luffy-giant-impact")
    .setDepth(19)
    .setAlpha(0.96)
    .setDisplaySize(430 * gearScale, 92 * gearScale)
    .setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({
    targets: impact,
    alpha: 0,
    scale: 1.18,
    duration: 3000,
    ease: "Cubic.easeOut",
    onComplete: () => impact.destroy()
  });
}

function emitBajrangImpact(context: SkillContext, x: number, y: number) {
  const impact = context.scene.add
    .image(x, y + 24, "luffy-bajrang-impact")
    .setDepth(23)
    .setAlpha(0.98)
    .setDisplaySize(900, 820)
    .setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({
    targets: impact,
    alpha: 0,
    scale: 1.22,
    duration: 1800,
    ease: "Cubic.easeOut",
    onComplete: () => impact.destroy()
  });
}

function emitGearRing(context: SkillContext, x: number, y: number, scale: number, duration = 980) {
  const ring = context.scene.add.image(x, y, "luffy-gear-ring").setDepth(21).setAlpha(0.92).setDisplaySize(210 * scale, 135 * scale).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({
    targets: ring,
    alpha: 0,
    scale: 1.55,
    duration,
    ease: "Cubic.easeOut",
    onComplete: () => ring.destroy()
  });
}

function emitRubberSpiral(context: SkillContext, source: SkillBallActor, scale: number, duration = 760) {
  const angle = source.body.velocity.length() > 8 ? Math.atan2(source.body.velocity.y, source.body.velocity.x) : 0;
  const spiral = context.scene.add
    .image(source.sprite.x, source.sprite.y, "luffy-rubber-spiral")
    .setDepth(17)
    .setAlpha(0.86)
    .setDisplaySize(360 * scale, 106 * scale)
    .setRotation(angle)
    .setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({
    targets: spiral,
    x: source.sprite.x + Math.cos(angle) * 92,
    y: source.sprite.y + Math.sin(angle) * 92,
    alpha: 0,
    scaleX: 1.25,
    duration,
    ease: "Cubic.easeOut",
    onComplete: () => spiral.destroy()
  });
}

function getPunchTextureKey(label: string) {
  if (label === "GUM GATLING") {
    return "luffy-gatling-fist";
  }
  if (label.includes("GIANT")) {
    return "luffy-giant-fist";
  }
  return "luffy-pistol-fist";
}

function getPunchHeight(label: string) {
  if (label === "GUM GATLING") {
    return 58;
  }
  if (label.includes("GIANT")) {
    return 84;
  }
  return 42;
}

function getPunchEffectDuration(label: string) {
  if (label === "GUM GATLING") {
    return 1000;
  }
  if (label.includes("GIANT")) {
    return 3000;
  }
  return 620;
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

function getGearScale(source: SkillBallActor, time: number, label: string) {
  return source.luffyGearUntil > time && label.includes("GIANT") ? 2 : 1;
}

function getGearDamageScale(source: SkillBallActor, time: number) {
  return source.luffyGearUntil > time ? 1.45 : 1;
}

function formatDamageReason(label: string) {
  if (label === "GUM PISTOL") {
    return "Gum Pistol";
  }
  if (label === "GUM GATLING") {
    return "Gum Gatling";
  }
  if (label === "GIANT PISTOL") {
    return "Giant Pistol";
  }
  if (label === "GIANT PUNCH") {
    return "Gear 5 Giant Punch";
  }
  if (label === BAJRANG_GUN_LABEL) {
    return "Gomu Gomu no Bajrang Gun";
  }
  return label;
}
