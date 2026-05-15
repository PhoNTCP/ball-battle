import * as Phaser from "phaser";
import { SKILL_READY_HOLD_MS, type SkillBallActor, type SkillContext } from "./types";

const SAIYAN_LOW_HP_MULTIPLIER = 1.15;
const GOKU_ATTACK_BASELINE = 10;
const HEAVY_DAMAGE_WINDOW_MS = 1300;
const HEAVY_DAMAGE_THRESHOLD = 28;
const BURST_DURATION_MS = 1500;
const BURST_SPEED_MULTIPLIER = 1.55;
export const GOKU_DASH_COOLDOWN_MS = 12000;
const DASH_CHARGE_MS = 1500;
const DASH_MAX_DURATION_MS = 7000;
const DASH_SPEED = 2000;
const DASH_HIT_LIMIT = 5;
export const GOKU_WAVE_COOLDOWN_MS = 25000;
const WAVE_CHARGE_MS = 1100;
const WAVE_RANGE = 880;
const WAVE_VISUAL_EXTRA_LENGTH = 170;
const WAVE_VISUAL_HEIGHT = 190;
const WAVE_DAMAGE = 6.2;
const WAVE_KNOCKBACK = 260;
const WAVE_DURATION_MS = 3000;
const WAVE_TICK_INTERVAL_MS = 250;
const WAVE_AWAKENED_RANGE_MULTIPLIER = 1.18;
const WAVE_AWAKENED_SIZE_MULTIPLIER = 1.45;
const WAVE_AWAKENED_DAMAGE_MULTIPLIER = 1.35;
const WAVE_AWAKENED_KNOCKBACK_MULTIPLIER = 1.65;
const AWAKENING_DURATION_MS = 800000;
export const GOKU_AWAKENING_COOLDOWN_MS = 26000;
export const GOKU_AWAKENING_EVASION_BONUS = 0.35;
const AWAKENING_SPEED_MULTIPLIER = 1.75;
const AFTERSHOCK_DAMAGE = 6;
const AFTERSHOCK_RADIUS = 86;

export function updateGokuBallSkills(context: SkillContext, ball: SkillBallActor, time: number) {
  const awakened = ball.gokuAwakenUntil > time;
  const lowHp = ball.data.currentHp / ball.data.maxHp < 0.5;
  const burstActive = time - ball.lastGokuBurstAt < BURST_DURATION_MS;
  ball.data.defense = ball.data.baseDefense;

  if (lowHp) {
    ball.speedMultiplier = Math.max(ball.speedMultiplier, SAIYAN_LOW_HP_MULTIPLIER);
  }

  if (burstActive) {
    ball.speedMultiplier = Math.max(ball.speedMultiplier, BURST_SPEED_MULTIPLIER);
  }

  if (ball.gokuBeamFireUntil > time) {
    ball.body.setVelocity(0, 0);
    ball.speedMultiplier = 0;
    if (time - ball.lastGokuTrailAt > 160) {
      ball.lastGokuTrailAt = time;
      context.vfx.chargeRing(ball.sprite.x, ball.sprite.y, awakened ? 0xeaf7ff : 0x8ed8ff);
    }
    return;
  } else if (ball.gokuBeamFireUntil > 0) {
    ball.gokuBeamFireUntil = 0;
  }

  if (ball.gokuBeamChargeUntil > time) {
    ball.body.setVelocity(0, 0);
    ball.speedMultiplier = 0;
    if (time - ball.lastGokuTrailAt > 115) {
      ball.lastGokuTrailAt = time;
      context.vfx.chargeRing(ball.sprite.x, ball.sprite.y, 0x8ed8ff);
      context.emitFlyingSprite("fx-magic", ball.sprite.x, ball.sprite.y, 0xeaf7ff, 22, 48, 520);
    }
    return;
  }

  if (ball.gokuBeamChargeUntil > 0 && time >= ball.gokuBeamChargeUntil) {
    releaseKamehamehaWave(context, ball, time);
  }

  if (ball.gokuChargeUntil > time) {
    ball.body.setVelocity(0, 0);
    ball.speedMultiplier = Math.max(ball.speedMultiplier, 0);
    if (time - ball.lastGokuTrailAt > 140) {
      ball.lastGokuTrailAt = time;
      context.vfx.chargeRing(ball.sprite.x, ball.sprite.y, 0xfff100);
    }
    return;
  }

  if (ball.gokuChargeUntil > 0 && time >= ball.gokuChargeUntil) {
    beginKamehamehaDash(context, ball, time);
  }

  if (ball.gokuDashUntil > time) {
    ball.data.defense = ball.data.baseDefense * 20;
    ball.speedMultiplier = Math.max(ball.speedMultiplier, 6);
    ball.body.setVelocity(Math.cos(ball.gokuDashAngle) * DASH_SPEED, Math.sin(ball.gokuDashAngle) * DASH_SPEED);
    if (time - ball.lastGokuTrailAt > 70) {
      ball.lastGokuTrailAt = time;
      context.vfx.whiteSpeedTrail(ball.sprite.x, ball.sprite.y, ball.gokuDashAngle, 150);
    }
  } else if (ball.gokuDashUntil > 0) {
    endKamehamehaDash(context, ball, "timeout");
  }

  if (awakened) {
    ball.speedMultiplier = Math.max(ball.speedMultiplier, AWAKENING_SPEED_MULTIPLIER);
    ball.data.damageAvoidChance = Math.max(ball.data.damageAvoidChance, Math.min(0.95, ball.data.baseDamageAvoidChance + GOKU_AWAKENING_EVASION_BONUS));
    ball.data.damageAvoidLabel = "ULTRA EVADE";
    updateAwakeningVfx(context, ball, time);
  }

  if (time >= ball.nextGokuBeamAt + SKILL_READY_HOLD_MS && ball.gokuDashUntil <= time && ball.gokuChargeUntil <= 0 && ball.gokuBeamChargeUntil <= 0 && ball.gokuBeamFireUntil <= time) {
    castKamehamehaWave(context, ball, time);
    return;
  }

  if (time >= ball.nextActiveAt + SKILL_READY_HOLD_MS && ball.gokuDashUntil <= time && ball.gokuChargeUntil <= 0 && ball.gokuBeamChargeUntil <= 0 && ball.gokuBeamFireUntil <= time) {
    ball.nextActiveAt = time + GOKU_DASH_COOLDOWN_MS;
    castKamehamehaDash(context, ball, time);
  }

  if (lowHp && time >= ball.nextUltimateAt + SKILL_READY_HOLD_MS) {
    ball.nextUltimateAt = time + GOKU_AWAKENING_COOLDOWN_MS;
    ball.gokuAwakenUntil = time + AWAKENING_DURATION_MS;
    context.showSkillName(ball.sprite.x, ball.sprite.y - 72, "ULTRA INSTINCT", "#eaf7ff", { skipDefaultSound: true });
    context.pushEvent(`${ball.data.name} awakens Ultra Instinct`);
    context.playSound("goku-teleport-sfx", 0.34, 1200);
    context.vfx.awakeningFlare(ball.sprite.x, ball.sprite.y);
  }
}

export function registerGokuDamageTaken(context: SkillContext, ball: SkillBallActor, amount: number, time: number) {
  if (time - ball.gokuDamageWindowStartAt > HEAVY_DAMAGE_WINDOW_MS) {
    ball.gokuDamageWindowStartAt = time;
    ball.gokuDamageWindowAmount = 0;
  }

  ball.gokuDamageWindowAmount += amount;

  if (ball.gokuDamageWindowAmount >= HEAVY_DAMAGE_THRESHOLD && time - ball.lastGokuBurstAt > BURST_DURATION_MS) {
    ball.lastGokuBurstAt = time;
    ball.gokuDamageWindowAmount = 0;
    context.showSkillName(ball.sprite.x, ball.sprite.y - 58, "SAIYAN SPIRIT", "#8ed8ff", { skipDefaultSound: true });
    context.pushEvent(`${ball.data.name} surges from Saiyan Spirit`);
    context.playSound("goku-grab-sfx", 0.24, 1200);
    context.vfx.chargeRing(ball.sprite.x, ball.sprite.y, 0x8ed8ff);
  }
}

export function tryGokuLightDodge(context: SkillContext, ball: SkillBallActor, impact: number, time: number) {
  if (ball.gokuAwakenUntil <= time || impact > 2.5 || context.rng() > 0.55) {
    return false;
  }

  const angle = ball.body.velocity.length() > 10 ? Math.atan2(ball.body.velocity.y, ball.body.velocity.x) : context.rng() * Math.PI * 2;
  ball.body.setVelocity(Math.cos(angle + 0.9) * ball.data.speed * 1.35, Math.sin(angle + 0.9) * ball.data.speed * 1.35);
  context.vfx.whiteSpeedTrail(ball.sprite.x, ball.sprite.y, angle, 120);
  context.showSkillName(ball.sprite.x, ball.sprite.y - 48, "DODGE", "#eaf7ff", { skipDefaultSound: true });
  context.playSound("goku-teleport-sfx", 0.1, 1600);
  return true;
}

export function triggerGokuAftershock(context: SkillContext, source: SkillBallActor, primaryTarget: SkillBallActor, time: number) {
  if (source.gokuAwakenUntil <= time) {
    return;
  }

  context.emitShockwave(primaryTarget.sprite.x, primaryTarget.sprite.y, 0xeaf7ff, AFTERSHOCK_RADIUS * 2);
  for (const ball of context.balls) {
    if (ball === source || ball === primaryTarget || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }

    const distance = Phaser.Math.Distance.Between(primaryTarget.sprite.x, primaryTarget.sprite.y, ball.sprite.x, ball.sprite.y);
    if (distance <= AFTERSHOCK_RADIUS + ball.data.size) {
      const angle = Phaser.Math.Angle.Between(primaryTarget.sprite.x, primaryTarget.sprite.y, ball.sprite.x, ball.sprite.y);
      context.applySkillDamage(source, ball, gokuSkillDamage(source, AFTERSHOCK_DAMAGE), "Ultra Instinct aftershock", angle, 260);
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const distance = Phaser.Math.Distance.Between(primaryTarget.sprite.x, primaryTarget.sprite.y, clone.sprite.x, clone.sprite.y);
    if (distance <= AFTERSHOCK_RADIUS + clone.radius) {
      const angle = Phaser.Math.Angle.Between(primaryTarget.sprite.x, primaryTarget.sprite.y, clone.sprite.x, clone.sprite.y);
      context.damageClone(source, clone, gokuSkillDamage(source, AFTERSHOCK_DAMAGE), "Ultra Instinct aftershock", angle, 260);
    }
  }
}

export function registerGokuDashHit(context: SkillContext, ball: SkillBallActor, reason: "wall" | "obstacle" | "target", time: number) {
  if (ball.gokuDashUntil <= time || time - ball.lastGokuDashHitAt < 130) {
    return;
  }

  ball.lastGokuDashHitAt = time;
  ball.gokuDashHits += 1;
  context.emitShockwave(ball.sprite.x, ball.sprite.y, reason === "target" ? 0xeaf7ff : 0xfff100, reason === "target" ? 260 : 220);
  if (reason === "wall") {
    context.playSound("sfx-wall-bounce", 0.52, 120);
  } else if (reason === "target") {
    context.playSound("goku-heavy-punch-sfx", 0.34, 180);
  }

  for (const target of context.balls) {
    if (target === ball || target.data.currentHp <= 0 || target.data.team === ball.data.team) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(ball.sprite.x, ball.sprite.y, target.sprite.x, target.sprite.y);
    if (distance <= 110 + target.data.size) {
      const angle = Phaser.Math.Angle.Between(ball.sprite.x, ball.sprite.y, target.sprite.x, target.sprite.y);
      context.applySkillDamage(ball, target, gokuSkillDamage(ball, reason === "target" ? 14 : 11), `Kaio-ken ${reason} shockwave`, angle, reason === "target" ? 980 : 780);
    }
  }
  for (const clone of context.getEnemyClones(ball)) {
    const distance = Phaser.Math.Distance.Between(ball.sprite.x, ball.sprite.y, clone.sprite.x, clone.sprite.y);
    if (distance <= 110 + clone.radius) {
      const angle = Phaser.Math.Angle.Between(ball.sprite.x, ball.sprite.y, clone.sprite.x, clone.sprite.y);
      context.damageClone(ball, clone, gokuSkillDamage(ball, reason === "target" ? 14 : 11), `Kaio-ken ${reason} shockwave`, angle, reason === "target" ? 980 : 780);
    }
  }

  if (ball.gokuDashHits >= DASH_HIT_LIMIT) {
    endKamehamehaDash(context, ball, "hit limit");
  }
}

export function setGokuDashAngle(ball: SkillBallActor, angle: number) {
  ball.gokuDashAngle = angle;
  if (ball.gokuDashUntil > 0) {
    ball.body.setVelocity(Math.cos(angle) * DASH_SPEED, Math.sin(angle) * DASH_SPEED);
  }
}

function castKamehamehaDash(context: SkillContext, source: SkillBallActor, time: number) {
  const target = context.findNearestEnemy(source);
  const angle = target
    ? Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y)
    : Math.atan2(source.body.velocity.y, source.body.velocity.x);

  context.showSkillName(source.sprite.x, source.sprite.y - 64, "Kaio-ken", "#ff4e5d", { skipDefaultSound: true });
  context.pushEvent(`${source.data.name} charges Kaio-ken`);
  context.playSound("goku-grab-sfx", 0.2, 900);
  context.vfx.chargeRing(source.sprite.x, source.sprite.y, 0xfff100);
  source.gokuDashAngle = angle;
  source.gokuDashHits = 0;
  source.gokuChargeUntil = time + DASH_CHARGE_MS;
  source.gokuDashUntil = 0;
  source.body.setVelocity(0, 0);
}

function castKamehamehaWave(context: SkillContext, source: SkillBallActor, time: number) {
  const target = context.findNearestEnemy(source);
  const angle = target
    ? Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y)
    : Math.atan2(source.body.velocity.y, source.body.velocity.x);

  source.gokuBeamAngle = Number.isFinite(angle) ? angle : 0;
  source.gokuBeamChargeUntil = time + WAVE_CHARGE_MS;
  source.nextGokuBeamAt = time + GOKU_WAVE_COOLDOWN_MS;
  source.body.setVelocity(0, 0);
  context.showSkillName(source.sprite.x, source.sprite.y - 70, "Kamehameha", "#eaf7ff", { skipDefaultSound: true });
  context.pushEvent(`${source.data.name} gathers Kamehameha`);
  context.playSound("goku-grab-sfx", 0.22, 900);
  context.vfx.chargeRing(source.sprite.x, source.sprite.y, 0x8ed8ff);
}

function releaseKamehamehaWave(context: SkillContext, source: SkillBallActor, time: number) {
  const latestTarget = context.findNearestEnemy(source);
  const angle = latestTarget
    ? Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, latestTarget.sprite.x, latestTarget.sprite.y)
    : source.gokuBeamAngle;
  source.gokuBeamAngle = Number.isFinite(angle) ? angle : source.gokuBeamAngle;
  const awakened = source.gokuAwakenUntil > time;
  const range = WAVE_RANGE * (awakened ? WAVE_AWAKENED_RANGE_MULTIPLIER : 1);
  const visualScale = awakened ? WAVE_AWAKENED_SIZE_MULTIPLIER : 1;
  const startX = source.sprite.x + Math.cos(angle) * (source.data.size + 8);
  const startY = source.sprite.y + Math.sin(angle) * (source.data.size + 8);
  const endX = startX + Math.cos(angle) * range;
  const endY = startY + Math.sin(angle) * range;
  const visualOverflow = (WAVE_VISUAL_EXTRA_LENGTH * visualScale) / 2;
  const hitStartX = startX - Math.cos(angle) * visualOverflow;
  const hitStartY = startY - Math.sin(angle) * visualOverflow;
  const hitEndX = endX + Math.cos(angle) * visualOverflow;
  const hitEndY = endY + Math.sin(angle) * visualOverflow;
  const hitRadius = (WAVE_VISUAL_HEIGHT * visualScale) / 2;
  const hitLength = range + WAVE_VISUAL_EXTRA_LENGTH * visualScale;

  source.gokuBeamChargeUntil = 0;
  source.gokuBeamFireUntil = time + WAVE_DURATION_MS;
  source.body.setVelocity(0, 0);
  context.pushEvent(`${source.data.name} fires Kamehameha`);
  context.playSound("goku-kamehameha-sfx", 0.36, 1800);
  context.vfx.kamehamehaWave(source.sprite.x, source.sprite.y, angle, range, WAVE_DURATION_MS, visualScale);
  scheduleKamehamehaDamageTicks(context, source, hitStartX, hitStartY, hitEndX, hitEndY, angle, hitLength, hitRadius, awakened);

  source.lastGokuTrailAt = time;
}

function scheduleKamehamehaDamageTicks(context: SkillContext, source: SkillBallActor, startX: number, startY: number, endX: number, endY: number, angle: number, hitLength: number, hitRadius: number, awakened: boolean) {
  const tickCount = Math.floor(WAVE_DURATION_MS / WAVE_TICK_INTERVAL_MS);
  for (let tick = 0; tick < tickCount; tick += 1) {
    context.scene.time.delayedCall(tick * WAVE_TICK_INTERVAL_MS, () => {
      if (source.data.currentHp <= 0 || source.eliminated) {
        return;
      }

      source.body.setVelocity(0, 0);
      applyKamehamehaDamageTick(context, source, startX, startY, endX, endY, angle, hitLength, hitRadius, awakened, tick);
    });
  }
}

function applyKamehamehaDamageTick(context: SkillContext, source: SkillBallActor, startX: number, startY: number, endX: number, endY: number, angle: number, hitLength: number, hitRadius: number, awakened: boolean, tick: number) {
  for (const ball of context.balls) {
    if (ball === source || ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }

    const lineDistance = distancePointToSegment(ball.sprite.x, ball.sprite.y, startX, startY, endX, endY);
    const forwardDistance = getProjectedDistanceOnSegment(ball.sprite.x, ball.sprite.y, startX, startY, endX, endY);
    if (forwardDistance >= 0 && forwardDistance <= hitLength && lineDistance <= hitRadius + ball.data.size) {
      const falloff = Phaser.Math.Clamp(1 - forwardDistance / (hitLength * 1.2), 0.42, 1);
      const damage = gokuSkillDamage(source, WAVE_DAMAGE) * falloff * (awakened ? WAVE_AWAKENED_DAMAGE_MULTIPLIER : 1);
      const knockback = WAVE_KNOCKBACK * (awakened ? WAVE_AWAKENED_KNOCKBACK_MULTIPLIER : 1) * (tick === 0 ? 1 : 0.28);
      context.applySkillDamage(source, ball, damage, tick === 0 ? "Kamehameha wave" : "Kamehameha beam tick", angle, knockback);
      if (tick % 2 === 0) {
        context.emitShockwave(ball.sprite.x, ball.sprite.y, awakened ? 0xeaf7ff : 0x8ed8ff, awakened ? 120 : 88);
      }
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const lineDistance = distancePointToSegment(clone.sprite.x, clone.sprite.y, startX, startY, endX, endY);
    const forwardDistance = getProjectedDistanceOnSegment(clone.sprite.x, clone.sprite.y, startX, startY, endX, endY);
    if (forwardDistance >= 0 && forwardDistance <= hitLength && lineDistance <= hitRadius + clone.radius) {
      const falloff = Phaser.Math.Clamp(1 - forwardDistance / (hitLength * 1.2), 0.42, 1);
      const damage = gokuSkillDamage(source, WAVE_DAMAGE) * falloff * (awakened ? WAVE_AWAKENED_DAMAGE_MULTIPLIER : 1);
      const knockback = WAVE_KNOCKBACK * (awakened ? WAVE_AWAKENED_KNOCKBACK_MULTIPLIER : 1) * (tick === 0 ? 1 : 0.28);
      context.damageClone(source, clone, damage, tick === 0 ? "Kamehameha wave" : "Kamehameha beam tick", angle, knockback);
      if (tick % 2 === 0) {
        context.emitShockwave(clone.sprite.x, clone.sprite.y, awakened ? 0xeaf7ff : 0x8ed8ff, awakened ? 120 : 88);
      }
    }
  }
}

function beginKamehamehaDash(context: SkillContext, source: SkillBallActor, time: number) {
  context.pushEvent(`${source.data.name} releases Kaio-ken`);
  context.playSound("goku-teleport-sfx", 0.3, 700);
  context.vfx.kamehamehaDash(source.sprite.x, source.sprite.y, source.gokuDashAngle);
  source.gokuChargeUntil = 0;
  source.gokuDashUntil = time + DASH_MAX_DURATION_MS;
  source.gokuDashHits = 0;
  source.lastGokuDashHitAt = 0;
  source.body.setVelocity(Math.cos(source.gokuDashAngle) * DASH_SPEED, Math.sin(source.gokuDashAngle) * DASH_SPEED);
}

function endKamehamehaDash(context: SkillContext, source: SkillBallActor, reason: string) {
  source.gokuDashUntil = 0;
  source.gokuChargeUntil = 0;
  source.gokuDashHits = 0;
  source.body.setVelocity(source.body.velocity.x * 0.28, source.body.velocity.y * 0.28);
  context.pushEvent(`${source.data.name} dash ends (${reason})`);
  context.emitShockwave(source.sprite.x, source.sprite.y, 0x8ed8ff, 180);
}

function gokuSkillDamage(source: SkillBallActor, tunedDamage: number) {
  return source.data.attack * (tunedDamage / GOKU_ATTACK_BASELINE);
}

function updateAwakeningVfx(context: SkillContext, ball: SkillBallActor, time: number) {
  if (time - ball.lastGokuTrailAt > 90) {
    ball.lastGokuTrailAt = time;
    const angle = Math.atan2(ball.body.velocity.y, ball.body.velocity.x);
    context.vfx.whiteSpeedTrail(ball.sprite.x, ball.sprite.y, angle, 92);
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

function getProjectedDistanceOnSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;

  if (lengthSquared === 0) {
    return 0;
  }

  const t = ((px - x1) * dx + (py - y1) * dy) / lengthSquared;
  return t * Math.sqrt(lengthSquared);
}
