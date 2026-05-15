import * as Phaser from "phaser";
import type { StatusType } from "@/game/types";
import { SKILL_READY_HOLD_MS, type NarutoCloneActor, type SkillBallActor, type SkillContext } from "./types";

export const SHADOW_CLONE_PASSIVE_COOLDOWN_MS = 8000;
export const MULTI_SHADOW_CLONE_RUSH_COOLDOWN_MS = 12000;
export const TOAD_SUMMON_COOLDOWN_MS = 14000;
export const KURAMA_STAMPEDE_COOLDOWN_MS = 32000;

const NARUTO_ATTACK_BASELINE = 7;
const BASIC_ATTACK_INTERVAL_MS = 5000;
const WEAPON_RANGE = 760;
const WEAPON_WIDTH = 24;
const WEAPON_DAMAGE = 4;
const CLONE_RADIUS = 12;
const CLONE_SPEED = 155;
const CLONE_DAMAGE_SCALE = 0.78;
const CLONE_MAX_COUNT = 12;
const CLONE_THROW_DELAY_AFTER_MAIN_MS = 360;
const RASENGAN_RANGE = 620;
const RASENGAN_WIDTH = 42;
const RASENGAN_DAMAGE = 20;
const RASENGAN_SPLASH_RADIUS = 96;
const RASENGAN_CHARGE_MS = 2400;
const SAGE_CHARGE_MS = 900;
const SAGE_SWEEP_CHARGE_MS = 1000;
const SAGE_SWEEP_RANGE = 360;
const SAGE_SWEEP_ARC = Phaser.Math.DegToRad(92);
const SAGE_SWEEP_DAMAGE = 16;
const TOAD_CHARGE_MS = 2200;
const TOAD_ATTACK_INTERVAL_MS = 900;
const TOAD_MIN_ATTACKS = 2;
const TOAD_MAX_ATTACKS = 4;
const TOAD_EXIT_LINGER_MS = 1400;
const KURAMA_STRIKE_CHARGE_MS = 2200;
const KURAMA_ATTACK_INTERVAL_MS = 850;
const KURAMA_MIN_ATTACKS = 2;
const KURAMA_MAX_ATTACKS = 4;
const KURAMA_EXIT_LINGER_MS = 1500;
const KURAMA_RANGE = 760;
const KURAMA_DAMAGE = 28;
const KURAMA_KNOCKBACK = 980;

type ToadVariant = {
  key: string;
  label: string;
  weight: number;
  display: [number, number];
  damage: number;
  knockback: number;
  attack: "slam" | "smoke" | "spit" | "guard" | "fire" | "bubble" | "shock";
  vfxKey: string;
};

type NarutoHit = { kind: "ball"; target: SkillBallActor } | { kind: "clone"; target: NarutoCloneActor };

const TOAD_VARIANTS: ToadVariant[] = [
  { key: "naruto-toad-0", label: "BOSS TOAD", weight: 0.08, display: [210, 140], damage: 32, knockback: 980, attack: "slam", vfxKey: "naruto-toad-boss-slam-vfx" },
  { key: "naruto-toad-1", label: "ELDER TOAD", weight: 0.1, display: [140, 112], damage: 24, knockback: 520, attack: "shock", vfxKey: "naruto-toad-elder-seal-vfx" },
  { key: "naruto-toad-2", label: "GUARD TOAD", weight: 0.12, display: [104, 118], damage: 20, knockback: 760, attack: "guard", vfxKey: "naruto-toad-guard-crush-vfx" },
  { key: "naruto-toad-3", label: "NINJA TOAD", weight: 0.16, display: [102, 100], damage: 18, knockback: 500, attack: "spit", vfxKey: "naruto-toad-ninja-slash-vfx" },
  { key: "naruto-toad-4", label: "AMULET TOAD", weight: 0.14, display: [112, 100], damage: 21, knockback: 620, attack: "shock", vfxKey: "naruto-toad-amulet-pulse-vfx" },
  { key: "naruto-toad-5", label: "MYSTIC TOAD", weight: 0.14, display: [112, 100], damage: 19, knockback: 420, attack: "smoke", vfxKey: "naruto-toad-mystic-smoke-vfx" },
  { key: "naruto-toad-6", label: "FIRE TOAD", weight: 0.12, display: [90, 82], damage: 22, knockback: 470, attack: "fire", vfxKey: "naruto-toad-fire-breath-vfx" },
  { key: "naruto-toad-7", label: "BUBBLE TOAD", weight: 0.14, display: [82, 72], damage: 14, knockback: 360, attack: "bubble", vfxKey: "naruto-toad-bubble-shot-vfx" }
];

export function updateNarutoBallSkills(context: SkillContext, ball: SkillBallActor, time: number) {
  const sageActive = ball.narutoSageUntil > time;
  updateNarutoClones(context, ball, time);

  if (sageActive) {
    applySageBuffs(context, ball, time);
  }

  if (!sageActive && !ball.ultimateUsed && ball.data.currentHp / ball.data.maxHp <= 0.5 && time >= ball.nextNarutoKuramaAt + SKILL_READY_HOLD_MS && ball.narutoKuramaChargeUntil <= time) {
    ball.ultimateUsed = true;
    chargeSageMode(context, ball, time);
  }

  if (ball.narutoKuramaChargeUntil > time || ball.narutoActionLockUntil > time) {
    ball.body.setVelocity(0, 0);
    ball.speedMultiplier = 0;
    if (time - ball.narutoLastTrailAt > 150) {
      ball.narutoLastTrailAt = time;
      context.vfx.chargeRing(ball.sprite.x, ball.sprite.y, sageActive ? 0xffdf5d : 0xffb02e);
    }
    return;
  }

  if (ball.narutoKuramaChargeUntil > 0 && time >= ball.narutoKuramaChargeUntil) {
    activateSageMode(context, ball, time);
  }

  if (time >= ball.nextActiveAt) {
    ball.nextActiveAt = time + BASIC_ATTACK_INTERVAL_MS;
    if (sageActive) {
      castSageAuraSweep(context, ball, time);
    } else {
      throwNinjaWeapon(context, ball, ball.sprite.x, ball.sprite.y, narutoSkillDamage(ball, NARUTO_ATTACK_BASELINE + WEAPON_DAMAGE), "Kunai throw", 1.0);
      scheduleShadowCloneVolley(context, ball, time);
    }
  }

  if (!sageActive && time >= ball.nextNarutoCloneAt + SKILL_READY_HOLD_MS) {
    ball.nextNarutoCloneAt = time + SHADOW_CLONE_PASSIVE_COOLDOWN_MS;
    spawnShadowClone(context, ball, time);
    context.showSkillName(ball.sprite.x, ball.sprite.y - ball.data.size - 30, "SHADOW CLONE", "#ffdf5d", { skipDefaultSound: true });
    context.pushEvent(`${ball.data.name} creates a Shadow Clone`);
    context.playSound("naruto-clone-sfx", 0.3, 900);
  }

  if (time >= ball.nextNarutoRushAt + SKILL_READY_HOLD_MS) {
    ball.nextNarutoRushAt = time + MULTI_SHADOW_CLONE_RUSH_COOLDOWN_MS;
    castRasenganProjectile(context, ball, time);
  }

  if (time >= ball.nextNarutoToadAt + SKILL_READY_HOLD_MS) {
    ball.nextNarutoToadAt = time + TOAD_SUMMON_COOLDOWN_MS;
    if (sageActive) {
      castKuramaWideStrike(context, ball);
    } else {
      summonRandomToad(context, ball);
    }
  }

}

export function cleanupNarutoSummons(ball: SkillBallActor) {
  for (const clone of ball.narutoClones) {
    destroyClone(clone);
  }
  ball.narutoClones = [];
  if (ball.narutoToad) {
    ball.narutoToad.sprite.destroy();
    ball.narutoToad.visual.destroy();
    ball.narutoToad.hpBar.destroy();
    ball.narutoToad = undefined;
  }
  if (ball.narutoKurama) {
    ball.narutoKurama.sprite.destroy();
    ball.narutoKurama.visual.destroy();
    ball.narutoKurama.hpBar.destroy();
    ball.narutoKurama = undefined;
  }
}

function applySageBuffs(context: SkillContext, source: SkillBallActor, time: number) {
  source.speedMultiplier = Math.max(source.speedMultiplier, 1.42);
  source.data.defense = Math.max(source.data.defense, source.data.baseDefense + 8);
  source.data.damageAvoidChance = Math.max(source.data.damageAvoidChance, Math.min(0.65, source.data.baseDamageAvoidChance + 0.26));
  source.data.damageAvoidLabel = "SAGE SENSE";
  source.data.shieldUntil = Math.max(source.data.shieldUntil, time + 220);

  if (time - source.narutoLastTrailAt > 260) {
    source.narutoLastTrailAt = time;
    drawSageModeAura(context, source.sprite.x, source.sprite.y, 0.72, 780);
  }
}

function chargeSageMode(context: SkillContext, source: SkillBallActor, time: number) {
  source.narutoKuramaChargeUntil = time + SAGE_CHARGE_MS;
  source.narutoActionLockUntil = source.narutoKuramaChargeUntil + 120;
  source.body.setVelocity(0, 0);
  context.showSkillName(source.sprite.x, source.sprite.y - source.data.size - 44, "SAGE MODE", "#ffdf5d", { skipDefaultSound: true });
  context.pushEvent(`${source.data.name} gathers Sage chakra`);
  context.playSound("naruto-skill-effect-sfx", 0.28, 1300);
  drawChakraBurst(context, source.sprite.x, source.sprite.y, 1.12, 1200);
}

function activateSageMode(context: SkillContext, source: SkillBallActor, time: number) {
  source.narutoKuramaChargeUntil = 0;
  source.narutoSageUntil = Number.POSITIVE_INFINITY;
  for (const clone of source.narutoClones) {
    popCloneSmoke(context, clone.sprite.x, clone.sprite.y);
    destroyClone(clone);
  }
  source.narutoClones = [];
  source.body.setMaxVelocity(source.data.speed * 2.05);
  context.showSkillName(source.sprite.x, source.sprite.y - source.data.size - 52, "SAGE MODE", "#ffdf5d");
  context.pushEvent(`${source.data.name} enters Sage Mode`);
  context.emitShockwave(source.sprite.x, source.sprite.y, 0xffdf5d, 420);
  drawChakraBurst(context, source.sprite.x, source.sprite.y, 1.4, 1500);
}

function castRasenganProjectile(context: SkillContext, source: SkillBallActor, time: number) {
  source.narutoActionLockUntil = time + RASENGAN_CHARGE_MS + 180;
  source.body.setVelocity(0, 0);
  context.showSkillName(source.sprite.x, source.sprite.y - source.data.size - 34, "RASENGAN", "#8ed8ff", { skipDefaultSound: true });
  context.pushEvent(`${source.data.name} charges Rasengan`);
  context.playSound("naruto-rasengan-sfx", 0.34, 1400);
  drawRasenganCharge(context, source.sprite.x, source.sprite.y, source.narutoSageUntil > time ? 1.25 : 1, RASENGAN_CHARGE_MS + 260);

  context.scene.time.delayedCall(RASENGAN_CHARGE_MS, () => {
    if (source.data.currentHp <= 0 || source.eliminated) {
      return;
    }
    releaseRasenganProjectile(context, source, context.scene.time.now);
  });
}

function releaseRasenganProjectile(context: SkillContext, source: SkillBallActor, time: number) {
  const target = context.findNearestEnemy(source);
  const angle = target ? Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y) : getFallbackAngle(context, source);
  const damage = narutoSkillDamage(source, RASENGAN_DAMAGE) * (source.narutoSageUntil > time ? 1.35 : 1);
  const width = RASENGAN_WIDTH * (source.narutoSageUntil > time ? 1.25 : 1);
  const endX = source.sprite.x + Math.cos(angle) * RASENGAN_RANGE;
  const endY = source.sprite.y + Math.sin(angle) * RASENGAN_RANGE;
  const hits = findLineHits(context, source, source.sprite.x, source.sprite.y, endX, endY, width, RASENGAN_RANGE);

  context.pushEvent(`${source.data.name} throws Rasengan`);
  drawRasenganProjectile(context, source.sprite.x, source.sprite.y, endX, endY, angle, source.narutoSageUntil > time ? 1.25 : 1);

  if (hits.length === 0) {
    return;
  }

  const splashed = new Set<string>();
  for (const hit of hits) {
    const hitX = hit.target.sprite.x;
    const hitY = hit.target.sprite.y;
    splashed.add(hit.kind === "ball" ? hit.target.data.id : hit.target.id);
    context.emitShockwave(hitX, hitY, 0x8ed8ff, 240);
    drawRasenganImpact(context, hitX, hitY, source.narutoSageUntil > time ? 1.15 : 1);
    applyNarutoHitDamage(context, source, hit, damage, "Rasengan projectile", angle, 720);
    applyRasenganSplash(context, source, hitX, hitY, damage * 0.42, splashed);
  }
}

function summonRandomToad(context: SkillContext, source: SkillBallActor) {
  const variant = pickToadVariant(context);
  const time = context.scene.time.now;
  const attackCount = randomInt(context, TOAD_MIN_ATTACKS, TOAD_MAX_ATTACKS);
  const point = getEdgeSummonPoint(context, Math.max(variant.display[0], variant.display[1]) * 0.5);
  const x = point.x;
  const y = point.y;
  const firstTarget = context.findNearestEnemy(source);
  const facing = firstTarget ? Phaser.Math.Angle.Between(x, y, firstTarget.sprite.x, firstTarget.sprite.y) : point.angle;
  source.narutoActionLockUntil = time + TOAD_CHARGE_MS + 160;
  source.body.setVelocity(0, 0);
  const sprite = context.scene.add.circle(x, y, Math.max(22, variant.display[0] * 0.18), 0xb44625, 0.14).setStrokeStyle(3, 0xffdf5d, 0.7).setDepth(4.8);
  const visual = context.scene.add.image(x, y, variant.key).setDepth(18).setAlpha(0.86).setDisplaySize(variant.display[0], variant.display[1]).setRotation(Math.sin(facing) * 0.035);
  const hpBar = context.scene.add.graphics().setDepth(8);
  source.narutoToad = {
    sprite,
    visual,
    hpBar,
    hp: 1,
    maxHp: 1,
    radius: Math.max(22, variant.display[0] * 0.18),
    expiresAt: time + TOAD_CHARGE_MS + (attackCount - 1) * TOAD_ATTACK_INTERVAL_MS + TOAD_EXIT_LINGER_MS,
    nextAttackAt: 0,
    active: true
  };
  context.showSkillName(x, y - variant.display[1] * 0.45, variant.label, "#ffdf5d", { skipDefaultSound: true });
  context.pushEvent(`${source.data.name} summons ${variant.label} at the arena edge`);
  context.playSound("naruto-skill-effect-sfx", 0.26, 1200);
  popCloneSmoke(context, x, y);
  drawToadChargeVfx(context, variant, x, y, TOAD_CHARGE_MS + 260);
  for (let i = 0; i < attackCount; i += 1) {
    context.scene.time.delayedCall(TOAD_CHARGE_MS + i * TOAD_ATTACK_INTERVAL_MS, () => {
      if (source.data.currentHp <= 0 || source.eliminated || !visual.active) {
        return;
      }
      const target = findNearestEnemyToPoint(context, source, x, y);
      if (target) {
        const aim = Phaser.Math.Angle.Between(x, y, target.sprite.x, target.sprite.y);
        visual.setRotation(Math.sin(aim) * 0.04);
      }
      drawToadChargeVfx(context, variant, x, y, 420);
      executeToadAttack(context, source, variant, x, y);
    });
  }
  context.scene.time.delayedCall(TOAD_CHARGE_MS + attackCount * TOAD_ATTACK_INTERVAL_MS + TOAD_EXIT_LINGER_MS, () => {
    visual.destroy();
    sprite.destroy();
    hpBar.destroy();
    if (source.narutoToad?.visual === visual) {
      source.narutoToad = undefined;
    }
  });
}

function castKuramaWideStrike(context: SkillContext, source: SkillBallActor) {
  const time = context.scene.time.now;
  const attackCount = randomInt(context, KURAMA_MIN_ATTACKS, KURAMA_MAX_ATTACKS);
  const point = getEdgeSummonPoint(context, 112);
  const x = point.x;
  const y = point.y;
  const target = context.findNearestEnemy(source);
  const angle = target ? Phaser.Math.Angle.Between(x, y, target.sprite.x, target.sprite.y) : point.angle;
  source.narutoActionLockUntil = time + KURAMA_STRIKE_CHARGE_MS + 180;
  source.body.setVelocity(0, 0);
  const kurama = context.scene.add.image(x, y, "naruto-kurama").setDepth(24).setAlpha(0.62).setDisplaySize(250, 198).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
  context.showSkillName(source.sprite.x, source.sprite.y - source.data.size - 38, "KURAMA STRIKE", "#ff8a1f", { skipDefaultSound: true });
  context.pushEvent(`${source.data.name} calls Kurama at the arena edge`);
  context.playSound("naruto-skill-effect-sfx", 0.3, 1300);
  drawChakraBurst(context, x, y, 1.0, KURAMA_STRIKE_CHARGE_MS + 360);

  context.scene.tweens.add({
    targets: kurama,
    alpha: 0.92,
    displayWidth: 275,
    displayHeight: 218,
    duration: KURAMA_STRIKE_CHARGE_MS,
    ease: "Cubic.easeOut"
  });

  for (let i = 0; i < attackCount; i += 1) {
    context.scene.time.delayedCall(KURAMA_STRIKE_CHARGE_MS + i * KURAMA_ATTACK_INTERVAL_MS, () => {
      if (source.data.currentHp <= 0 || source.eliminated || !kurama.active) {
        return;
      }
      const latestTarget = findNearestEnemyToPoint(context, source, x, y);
      const aim = latestTarget ? Phaser.Math.Angle.Between(x, y, latestTarget.sprite.x, latestTarget.sprite.y) : angle;
      kurama.setRotation(aim);
      const effectX = latestTarget ? latestTarget.sprite.x : x + Math.cos(aim) * KURAMA_RANGE * 0.58;
      const effectY = latestTarget ? latestTarget.sprite.y : y + Math.sin(aim) * KURAMA_RANGE * 0.58;
      releaseKuramaWideStrike(context, source, kurama, x, y, aim, effectX, effectY, i === attackCount - 1);
    });
  }

  context.scene.time.delayedCall(KURAMA_STRIKE_CHARGE_MS + attackCount * KURAMA_ATTACK_INTERVAL_MS + KURAMA_EXIT_LINGER_MS, () => {
    if (kurama.active) {
      kurama.destroy();
    }
  });
}

function releaseKuramaWideStrike(context: SkillContext, source: SkillBallActor, kurama: Phaser.GameObjects.Image, x: number, y: number, angle: number, effectX: number, effectY: number, finalStrike: boolean) {
  const swipe = context.scene.add.image(effectX, effectY, "naruto-kurama-claw-swipe").setDepth(23).setAlpha(0.82).setDisplaySize(430, 192).setRotation(rotationFor("kurama-claw", angle)).setBlendMode(Phaser.BlendModes.ADD);
  context.emitShockwave(effectX, effectY, 0xff8a1f, 390);

  for (const enemy of context.balls) {
    if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team) {
      continue;
    }
    const toEnemy = Phaser.Math.Angle.Between(x, y, enemy.sprite.x, enemy.sprite.y);
    const distance = Phaser.Math.Distance.Between(x, y, enemy.sprite.x, enemy.sprite.y);
    if (distance <= KURAMA_RANGE + enemy.data.size && Math.abs(Phaser.Math.Angle.Wrap(toEnemy - angle)) <= Phaser.Math.DegToRad(72)) {
      context.applySkillDamage(source, enemy, narutoSkillDamage(source, KURAMA_DAMAGE), "Kurama wide strike", angle, KURAMA_KNOCKBACK, "burn");
      drawKuramaImpact(context, enemy.sprite.x, enemy.sprite.y, 0.82);
      scheduleChakraBurn(context, source, enemy, angle);
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const toClone = Phaser.Math.Angle.Between(x, y, clone.sprite.x, clone.sprite.y);
    const distance = Phaser.Math.Distance.Between(x, y, clone.sprite.x, clone.sprite.y);
    if (distance <= KURAMA_RANGE + clone.radius && Math.abs(Phaser.Math.Angle.Wrap(toClone - angle)) <= Phaser.Math.DegToRad(72)) {
      context.damageClone(source, clone, narutoSkillDamage(source, KURAMA_DAMAGE), "Kurama wide strike", angle, KURAMA_KNOCKBACK);
      drawKuramaImpact(context, clone.sprite.x, clone.sprite.y, 0.82);
    }
  }

  context.scene.tweens.add({
    targets: swipe,
    alpha: 0,
    displayWidth: 500,
    displayHeight: 224,
    duration: 1700,
    ease: "Cubic.easeOut",
    onComplete: () => swipe.destroy()
  });

  if (finalStrike) {
    context.scene.tweens.add({
      targets: kurama,
      alpha: 0,
      displayWidth: 300,
      displayHeight: 238,
      duration: 1700,
      ease: "Cubic.easeOut"
    });
  }
}

function castSageAuraSweep(context: SkillContext, source: SkillBallActor, time: number) {
  const target = context.findNearestEnemy(source);
  const angle = target ? Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, target.sprite.x, target.sprite.y) : getFallbackAngle(context, source);
  source.narutoActionLockUntil = time + SAGE_SWEEP_CHARGE_MS + 80;
  source.body.setVelocity(0, 0);
  drawSageModeAura(context, source.sprite.x, source.sprite.y, 0.7, SAGE_SWEEP_CHARGE_MS + 360);
  context.scene.time.delayedCall(SAGE_SWEEP_CHARGE_MS, () => {
    if (source.data.currentHp <= 0 || source.eliminated) {
      return;
    }
    releaseSageAuraSweep(context, source, angle);
  });

  if (time - source.narutoLastTrailAt > 460) {
    source.narutoLastTrailAt = time;
    context.showSkillName(source.sprite.x, source.sprite.y - source.data.size - 30, "SAGE SWEEP", "#ffdf5d");
  }
}

function releaseSageAuraSweep(context: SkillContext, source: SkillBallActor, angle: number) {
  const damage = narutoSkillDamage(source, SAGE_SWEEP_DAMAGE + NARUTO_ATTACK_BASELINE * 0.7);
  drawSageSweep(context, source.sprite.x, source.sprite.y, angle);

  for (const enemy of context.balls) {
    if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team) {
      continue;
    }
    const toEnemy = Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, enemy.sprite.x, enemy.sprite.y);
    const distance = Phaser.Math.Distance.Between(source.sprite.x, source.sprite.y, enemy.sprite.x, enemy.sprite.y);
    if (distance <= SAGE_SWEEP_RANGE + enemy.data.size && Math.abs(Phaser.Math.Angle.Wrap(toEnemy - angle)) <= SAGE_SWEEP_ARC / 2) {
      context.applySkillDamage(source, enemy, damage, "Sage aura sweep", toEnemy, 620, "stun");
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const toClone = Phaser.Math.Angle.Between(source.sprite.x, source.sprite.y, clone.sprite.x, clone.sprite.y);
    const distance = Phaser.Math.Distance.Between(source.sprite.x, source.sprite.y, clone.sprite.x, clone.sprite.y);
    if (distance <= SAGE_SWEEP_RANGE + clone.radius && Math.abs(Phaser.Math.Angle.Wrap(toClone - angle)) <= SAGE_SWEEP_ARC / 2) {
      context.damageClone(source, clone, damage, "Sage aura sweep", toClone, 620);
    }
  }
}

function executeToadAttack(context: SkillContext, source: SkillBallActor, variant: ToadVariant, x: number, y: number) {
  const target = findNearestEnemyToPoint(context, source, x, y);
  const angle = target ? Phaser.Math.Angle.Between(x, y, target.sprite.x, target.sprite.y) : getFallbackAngle(context, source);

  if (variant.attack === "slam" || variant.attack === "guard") {
    toadLineAttack(context, source, variant, x, y, angle, variant.attack === "slam" ? 640 : 540, variant.attack === "slam" ? 110 : 86, variant.attack === "slam" ? "Boss toad slam" : "Guard toad crush");
    return;
  }

  if (variant.attack === "shock" || variant.attack === "smoke") {
    const radius = variant.attack === "shock" ? 360 : 300;
    context.emitShockwave(x, y, variant.attack === "shock" ? 0xffdf5d : 0xe5e7eb, radius * 2);
    drawToadAreaVfx(context, variant, x, y, variant.attack === "shock" ? 1.05 : 0.9, 1050);
    for (const enemy of context.balls) {
      if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team) {
        continue;
      }
      const distance = Phaser.Math.Distance.Between(x, y, enemy.sprite.x, enemy.sprite.y);
      if (distance <= radius + enemy.data.size) {
        const hitAngle = Phaser.Math.Angle.Between(x, y, enemy.sprite.x, enemy.sprite.y);
        context.applySkillDamage(source, enemy, narutoSkillDamage(source, variant.damage), variant.attack === "shock" ? "Elder toad shock" : "Mystic toad smoke", hitAngle, variant.knockback, variant.attack === "smoke" ? "slow" : "stun");
      }
    }
    for (const clone of context.getEnemyClones(source)) {
      const distance = Phaser.Math.Distance.Between(x, y, clone.sprite.x, clone.sprite.y);
      if (distance <= radius + clone.radius) {
        const hitAngle = Phaser.Math.Angle.Between(x, y, clone.sprite.x, clone.sprite.y);
        context.damageClone(source, clone, narutoSkillDamage(source, variant.damage), variant.attack === "shock" ? "Elder toad shock" : "Mystic toad smoke", hitAngle, variant.knockback);
      }
    }
    return;
  }

  if (variant.attack === "fire" || variant.attack === "bubble" || variant.attack === "spit") {
    const projectileRange = variant.attack === "fire" ? 720 : 660;
    const endX = x + Math.cos(angle) * projectileRange;
    const endY = y + Math.sin(angle) * projectileRange;
    drawToadProjectileVfx(context, variant, x, y, endX, endY, angle);
    const hits = findLineHits(context, source, x, y, endX, endY, 46, projectileRange);
    for (const hit of hits) {
      applyNarutoHitDamage(context, source, hit, narutoSkillDamage(source, variant.damage), `${variant.label} shot`, angle, variant.knockback, variant.attack === "fire" ? "burn" : variant.attack === "bubble" ? "slow" : "poison");
    }
  }
}

function toadLineAttack(context: SkillContext, source: SkillBallActor, variant: ToadVariant, x: number, y: number, angle: number, range: number, width: number, reason: string) {
  const endX = x + Math.cos(angle) * range;
  const endY = y + Math.sin(angle) * range;
  const slash = context.scene.add.image((x + endX) / 2, (y + endY) / 2, variant.vfxKey).setDepth(22).setAlpha(0.9).setDisplaySize(range * (variant.attack === "slam" ? 1.15 : 1), width * (variant.attack === "slam" ? 2.7 : 2.3)).setRotation(rotationFor(variant.attack === "slam" ? "toad-slam" : "toad-guard", angle)).setBlendMode(Phaser.BlendModes.ADD);
  context.emitShockwave(endX, endY, 0xffb02e, 220);
  context.scene.tweens.add({ targets: slash, alpha: 0, scaleX: 1.3, scaleY: 1.12, duration: 1450, ease: "Cubic.easeOut", onComplete: () => slash.destroy() });

  for (const enemy of context.balls) {
    if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team) {
      continue;
    }
    const lineDistance = distancePointToSegment(enemy.sprite.x, enemy.sprite.y, x, y, endX, endY);
    const forward = getProjectedDistance(enemy.sprite.x, enemy.sprite.y, x, y, endX, endY);
    if (forward >= 0 && forward <= range && lineDistance <= width / 2 + enemy.data.size) {
      context.applySkillDamage(source, enemy, narutoSkillDamage(source, variant.damage), reason, angle, variant.knockback);
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const lineDistance = distancePointToSegment(clone.sprite.x, clone.sprite.y, x, y, endX, endY);
    const forward = getProjectedDistance(clone.sprite.x, clone.sprite.y, x, y, endX, endY);
    if (forward >= 0 && forward <= range && lineDistance <= width / 2 + clone.radius) {
      context.damageClone(source, clone, narutoSkillDamage(source, variant.damage), reason, angle, variant.knockback);
    }
  }
}

function updateNarutoClones(context: SkillContext, source: SkillBallActor, time: number) {
  if (source.narutoSageUntil > time) {
    return;
  }

  for (const clone of [...source.narutoClones]) {
    if (!clone.active) {
      continue;
    }

    if (clone.hp <= 0 || source.data.currentHp <= 0) {
      popCloneSmoke(context, clone.sprite.x, clone.sprite.y);
      destroyClone(clone);
      continue;
    }

    updateCloneHpBar(clone);
    positionCloneLikeDecoy(context, source, clone, time);
    soakCloneHits(context, source, clone, time);
    if (time >= clone.nextThrowAt) {
      clone.nextThrowAt = source.nextActiveAt + CLONE_THROW_DELAY_AFTER_MAIN_MS + context.rng() * 520;
      throwNinjaWeapon(context, source, clone.sprite.x, clone.sprite.y, source.data.attack * CLONE_DAMAGE_SCALE + clone.damage, "Shadow Clone shuriken", CLONE_DAMAGE_SCALE);
    }
  }

  source.narutoClones = source.narutoClones.filter((clone) => clone.active);
}

function spawnShadowClone(context: SkillContext, source: SkillBallActor, time: number) {
  if (source.narutoClones.length >= CLONE_MAX_COUNT) {
    const oldest = source.narutoClones[0];
    if (oldest) {
      popCloneSmoke(context, oldest.sprite.x, oldest.sprite.y);
      destroyClone(oldest);
    }
  }

  const angle = getFallbackAngle(context, source) + (context.rng() - 0.5) * Math.PI;
  const x = source.sprite.x + Math.cos(angle) * 48;
  const y = source.sprite.y + Math.sin(angle) * 48;
  const sprite = context.scene.add.circle(x, y, CLONE_RADIUS, 0xf5b66f, 0.28).setStrokeStyle(3, 0xe5e7eb, 0.9).setDepth(5.2);
  const visual = context.scene.add.image(x, y, "naruto-clone").setDepth(6.2).setAlpha(0.82).setDisplaySize(source.data.size * 2.42, source.data.size * 2.42);
  const hpBar = context.scene.add.graphics().setDepth(7.2);
  const hp = Math.max(1, source.data.currentHp * 0.1);
  const clone: NarutoCloneActor = {
    id: `${source.data.id}-clone-${time}-${source.narutoClones.length}`,
    ownerId: source.data.id,
    team: source.data.team,
    sprite,
    visual,
    hpBar,
    hp,
    maxHp: hp,
    radius: CLONE_RADIUS,
    speed: CLONE_SPEED,
    damage: narutoSkillDamage(source, WEAPON_DAMAGE * 0.55),
    expiresAt: Number.POSITIVE_INFINITY,
    chargeUntil: 0,
    nextThrowAt: source.nextActiveAt + CLONE_THROW_DELAY_AFTER_MAIN_MS + context.rng() * 520,
    hitIds: new Set<string>(),
    active: true,
    kind: "decoy"
  };
  source.narutoClones.push(clone);
  popCloneSmoke(context, x, y);
  return clone;
}

function scheduleShadowCloneVolley(context: SkillContext, source: SkillBallActor, time: number) {
  source.narutoClones.forEach((clone, index) => {
    const delay = CLONE_THROW_DELAY_AFTER_MAIN_MS + index * 110 + context.rng() * 90;
    clone.nextThrowAt = time + BASIC_ATTACK_INTERVAL_MS + delay;
    context.scene.time.delayedCall(delay, () => {
      if (source.data.currentHp <= 0 || source.eliminated || !clone.active || clone.hp <= 0 || source.narutoSageUntil > context.scene.time.now) {
        return;
      }
      throwNinjaWeapon(context, source, clone.sprite.x, clone.sprite.y, source.data.attack * CLONE_DAMAGE_SCALE + clone.damage, "Shadow Clone shuriken", CLONE_DAMAGE_SCALE);
    });
  });
}

function throwNinjaWeapon(context: SkillContext, source: SkillBallActor, x: number, y: number, damage: number, reason: string, scale: number) {
  const target = findNearestEnemyToPoint(context, source, x, y);
  const angle = target ? Phaser.Math.Angle.Between(x, y, target.sprite.x, target.sprite.y) : getFallbackAngle(context, source);
  const spread = Phaser.Math.DegToRad((context.rng() - 0.5) * 7);
  const aim = angle + spread;
  const endX = x + Math.cos(aim) * WEAPON_RANGE;
  const endY = y + Math.sin(aim) * WEAPON_RANGE;
  const hits = findLineHits(context, source, x, y, endX, endY, WEAPON_WIDTH * scale, WEAPON_RANGE);
  drawNinjaWeapon(context, x, y, endX, endY, aim, scale);

  if (hits.length === 0) {
    return;
  }

  for (const hit of hits) {
    applyNarutoHitDamage(context, source, hit, damage, reason, aim, 150 * scale);
  }
}

function findLineHits(context: SkillContext, source: SkillBallActor, startX: number, startY: number, endX: number, endY: number, width: number, range: number) {
  const hits: Array<{ hit: NarutoHit; forward: number }> = [];
  for (const enemy of context.balls) {
    if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team) {
      continue;
    }
    const lineDistance = distancePointToSegment(enemy.sprite.x, enemy.sprite.y, startX, startY, endX, endY);
    const forward = getProjectedDistance(enemy.sprite.x, enemy.sprite.y, startX, startY, endX, endY);
    if (forward >= 0 && forward <= range && lineDistance <= enemy.data.size + width) {
      hits.push({ hit: { kind: "ball", target: enemy }, forward });
    }
  }
  for (const clone of context.getEnemyClones(source)) {
    const lineDistance = distancePointToSegment(clone.sprite.x, clone.sprite.y, startX, startY, endX, endY);
    const forward = getProjectedDistance(clone.sprite.x, clone.sprite.y, startX, startY, endX, endY);
    if (forward >= 0 && forward <= range && lineDistance <= clone.radius + width) {
      hits.push({ hit: { kind: "clone", target: clone }, forward });
    }
  }
  return hits.sort((a, b) => a.forward - b.forward).map((entry) => entry.hit);
}

function applyNarutoHitDamage(context: SkillContext, source: SkillBallActor, hit: NarutoHit, damage: number, reason: string, angle: number, knockback: number, status: StatusType = "none") {
  if (hit.kind === "clone") {
    context.damageClone(source, hit.target, damage, reason, angle, knockback);
    return;
  }

  context.applySkillDamage(source, hit.target, damage, reason, angle, knockback, status);
}

function narutoSkillDamage(source: SkillBallActor, tunedDamage: number) {
  return source.data.attack * (tunedDamage / NARUTO_ATTACK_BASELINE);
}

function applyRasenganSplash(context: SkillContext, source: SkillBallActor, x: number, y: number, damage: number, splashed: Set<string>) {
  for (const enemy of context.balls) {
    if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team || splashed.has(enemy.data.id)) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(x, y, enemy.sprite.x, enemy.sprite.y);
    if (distance <= RASENGAN_SPLASH_RADIUS + enemy.data.size) {
      splashed.add(enemy.data.id);
      const splashAngle = Phaser.Math.Angle.Between(x, y, enemy.sprite.x, enemy.sprite.y);
      context.applySkillDamage(source, enemy, damage, "Rasengan splash", splashAngle, 360);
    }
  }

  for (const clone of context.getEnemyClones(source)) {
    if (!clone.active || clone.hp <= 0 || splashed.has(clone.id)) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(x, y, clone.sprite.x, clone.sprite.y);
    if (distance <= RASENGAN_SPLASH_RADIUS + clone.radius) {
      splashed.add(clone.id);
      const splashAngle = Phaser.Math.Angle.Between(x, y, clone.sprite.x, clone.sprite.y);
      context.damageClone(source, clone, damage, "Rasengan splash", splashAngle, 360);
    }
  }
}

function drawNinjaWeapon(context: SkillContext, x: number, y: number, endX: number, endY: number, angle: number, scale: number) {
  const distance = Phaser.Math.Distance.Between(x, y, endX, endY);
  const useKunai = context.rng() > 0.45;
  const trail = context.scene.add.image(x, y, "fx-trace").setDepth(18).setTint(0xdbeafe).setAlpha(0.86).setDisplaySize(155 * scale, 22 * scale).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
  const glint = context.scene.add.image(x, y, "fx-spark").setDepth(20).setTint(0xffffff).setAlpha(0.92).setDisplaySize(22 * scale, 22 * scale).setBlendMode(Phaser.BlendModes.ADD);
  const blade = context.scene.add
    .image(x, y, useKunai ? "naruto-kunai" : "naruto-shuriken")
    .setDepth(19)
    .setAlpha(1)
    .setDisplaySize(useKunai ? 32 * scale : 48 * scale, useKunai ? 104 * scale : 48 * scale)
    .setRotation(rotationFor(useKunai ? "kunai" : "shuriken", angle))
    .setBlendMode(Phaser.BlendModes.NORMAL);
  context.scene.tweens.add({
    targets: [trail, blade, glint],
    x: x + Math.cos(angle) * distance,
    y: y + Math.sin(angle) * distance,
    alpha: 0,
    duration: 620,
    ease: "Cubic.easeOut",
    onComplete: () => {
      trail.destroy();
      blade.destroy();
      glint.destroy();
    }
  });
}

function drawRasenganProjectile(context: SkillContext, x: number, y: number, endX: number, endY: number, angle: number, scale: number) {
  const orb = context.scene.add.image(x, y, "naruto-rasengan-projectile").setDepth(21).setAlpha(0.9).setDisplaySize(160 * scale, 96 * scale).setRotation(rotationFor("rasengan-projectile", angle)).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({
    targets: orb,
    x: endX,
    y: endY,
    alpha: 0,
    scale: 1.32,
    duration: 760,
    ease: "Cubic.easeOut",
    onComplete: () => orb.destroy()
  });
}

function drawRasenganCharge(context: SkillContext, x: number, y: number, scale: number, duration: number) {
  const orb = context.scene.add.image(x, y, "naruto-rasengan").setDepth(21).setAlpha(0.78).setDisplaySize(78 * scale, 78 * scale).setBlendMode(Phaser.BlendModes.ADD);
  const ring = context.scene.add.image(x, y, "naruto-rasengan-impact").setDepth(20).setAlpha(0.42).setDisplaySize(118 * scale, 118 * scale).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: [orb, ring], alpha: 0, scale: 1.35, duration, ease: "Cubic.easeOut", onComplete: () => { orb.destroy(); ring.destroy(); } });
}

function drawSageSweep(context: SkillContext, x: number, y: number, angle: number) {
  const swipe = context.scene.add.image(x + Math.cos(angle) * 138, y + Math.sin(angle) * 138, "naruto-sage-aura-sweep").setDepth(22).setAlpha(0.82).setDisplaySize(380, 220).setRotation(rotationFor("sage-sweep", angle)).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: swipe, alpha: 0, scaleX: 1.28, scaleY: 1.16, duration: 1150, ease: "Cubic.easeOut", onComplete: () => swipe.destroy() });
  context.emitShockwave(x, y, 0xffdf5d, 210);
}

function positionCloneLikeDecoy(context: SkillContext, source: SkillBallActor, clone: NarutoCloneActor, time: number) {
  const target = context.findNearestEnemy(source);
  const centerAngle = target ? Phaser.Math.Angle.Between(target.sprite.x, target.sprite.y, source.sprite.x, source.sprite.y) : getFallbackAngle(context, source);
  const index = source.narutoClones.indexOf(clone);
  const orbit = centerAngle + (Math.PI * 2 * index) / Math.max(1, source.narutoClones.length) + Math.sin(time / 900 + index) * 0.18;
  const desiredX = source.sprite.x + Math.cos(orbit) * (68 + (index % 3) * 18);
  const desiredY = source.sprite.y + Math.sin(orbit) * (68 + (index % 3) * 18);
  clone.sprite.setPosition(Phaser.Math.Linear(clone.sprite.x, desiredX, 0.035), Phaser.Math.Linear(clone.sprite.y, desiredY, 0.035));
  clone.visual.setPosition(clone.sprite.x, clone.sprite.y);
  clone.visual.setRotation(0);
  if (context.rng() < 0.035) {
    context.emitFlyingSprite("fx-smoke", clone.sprite.x, clone.sprite.y, 0xe5e7eb, 16, 20, 520);
  }
  tauntEnemiesTowardClone(context, source, clone);
}

function soakCloneHits(context: SkillContext, source: SkillBallActor, clone: NarutoCloneActor, time: number) {
  for (const enemy of context.balls) {
    if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(enemy.sprite.x, enemy.sprite.y, clone.sprite.x, clone.sprite.y);
    if (distance > enemy.data.size + clone.radius + 10) {
      continue;
    }
    const angle = Phaser.Math.Angle.Between(enemy.sprite.x, enemy.sprite.y, clone.sprite.x, clone.sprite.y);
    enemy.body.setVelocity(enemy.body.velocity.x + Math.cos(angle) * 22, enemy.body.velocity.y + Math.sin(angle) * 22);
    if (time % 420 < 18) {
      clone.hp -= Math.max(3, enemy.data.attack * 0.72);
      context.emitFlyingSprite("fx-smoke", clone.sprite.x, clone.sprite.y, 0xe5e7eb, 18, 24, 520);
    }
  }
}

function tauntEnemiesTowardClone(context: SkillContext, source: SkillBallActor, clone: NarutoCloneActor) {
  for (const enemy of context.balls) {
    if (enemy.data.currentHp <= 0 || enemy.data.team === source.data.team) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(clone.sprite.x, clone.sprite.y, enemy.sprite.x, enemy.sprite.y);
    if (distance > 205) {
      continue;
    }
    const angle = Phaser.Math.Angle.Between(enemy.sprite.x, enemy.sprite.y, clone.sprite.x, clone.sprite.y);
    enemy.body.setVelocity(enemy.body.velocity.x + Math.cos(angle) * 8, enemy.body.velocity.y + Math.sin(angle) * 8);
  }
}

function scheduleChakraBurn(context: SkillContext, source: SkillBallActor, target: SkillBallActor, angle: number) {
  for (let i = 1; i <= 4; i += 1) {
    context.scene.time.delayedCall(i * 650, () => {
      if (source.data.currentHp <= 0 || target.data.currentHp <= 0 || source.eliminated || target.eliminated) {
        return;
      }
      context.applySkillDamage(source, target, narutoSkillDamage(source, 4.2), "Chakra burn", angle, 120, "burn");
    });
  }
}

function popCloneSmoke(context: SkillContext, x: number, y: number) {
  const smoke = context.scene.add.image(x, y, "naruto-clone-smoke").setDepth(21).setAlpha(0.88).setDisplaySize(110, 78);
  context.scene.tweens.add({ targets: smoke, alpha: 0, scale: 1.35, duration: 900, ease: "Cubic.easeOut", onComplete: () => smoke.destroy() });
  context.vfx.burst("fx-smoke", x, y, 0xe5e7eb, 4, [12, 22], 42, 620);
}

function drawChakraBurst(context: SkillContext, x: number, y: number, scale: number, duration: number) {
  const burst = context.scene.add.image(x, y + 4, "naruto-chakra-burst").setDepth(20).setAlpha(0.82).setDisplaySize(210 * scale, 180 * scale).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: burst, alpha: 0, scale: 1.28, duration, ease: "Cubic.easeOut", onComplete: () => burst.destroy() });
}

function drawSageModeAura(context: SkillContext, x: number, y: number, scale: number, duration: number) {
  const aura = context.scene.add.image(x, y, "naruto-sage-mode-aura").setDepth(17).setAlpha(0.58).setDisplaySize(150 * scale, 210 * scale).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: aura, alpha: 0, scale: 1.2, duration, ease: "Cubic.easeOut", onComplete: () => aura.destroy() });
}

function drawRasenganImpact(context: SkillContext, x: number, y: number, scale: number) {
  const impact = context.scene.add.image(x, y, "naruto-rasengan-impact").setDepth(23).setAlpha(0.9).setDisplaySize(150 * scale, 150 * scale).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: impact, alpha: 0, scale: 1.45, duration: 850, ease: "Cubic.easeOut", onComplete: () => impact.destroy() });
}

function drawKuramaImpact(context: SkillContext, x: number, y: number, scale: number) {
  const impact = context.scene.add.image(x, y, "naruto-kurama-impact").setDepth(24).setAlpha(0.86).setDisplaySize(210 * scale, 190 * scale).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: impact, alpha: 0, scale: 1.35, duration: 950, ease: "Cubic.easeOut", onComplete: () => impact.destroy() });
}

function drawToadAreaVfx(context: SkillContext, variant: ToadVariant, x: number, y: number, scale: number, duration: number) {
  const vfx = context.scene.add.image(x, y, variant.vfxKey).setDepth(22).setAlpha(0.88).setDisplaySize(230 * scale, 230 * scale).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: vfx, alpha: 0, scale: 1.28, duration: duration + 650, ease: "Cubic.easeOut", onComplete: () => vfx.destroy() });
}

function drawToadProjectileVfx(context: SkillContext, variant: ToadVariant, x: number, y: number, endX: number, endY: number, angle: number) {
  const width = variant.attack === "fire" ? 250 : variant.attack === "bubble" ? 92 : 210;
  const height = variant.attack === "fire" ? 120 : variant.attack === "bubble" ? 92 : 100;
  const projectile = context.scene.add.image(x, y, variant.vfxKey).setDepth(22).setAlpha(0.88).setDisplaySize(width, height).setRotation(rotationFor(variant.attack === "fire" ? "toad-fire" : variant.attack === "bubble" ? "toad-bubble" : "toad-spit", angle)).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: projectile, x: endX, y: endY, alpha: 0, scale: 1.2, duration: 980, ease: "Cubic.easeOut", onComplete: () => projectile.destroy() });
}

function drawToadChargeVfx(context: SkillContext, variant: ToadVariant, x: number, y: number, duration: number) {
  const charge = context.scene.add.image(x, y, variant.vfxKey).setDepth(17).setAlpha(0.34).setDisplaySize(120, 120).setBlendMode(Phaser.BlendModes.ADD);
  context.scene.tweens.add({ targets: charge, alpha: 0, scale: 1.45, duration, ease: "Cubic.easeOut", onComplete: () => charge.destroy() });
  context.emitShockwave(x, y, 0xffdf5d, 150);
}

function updateCloneHpBar(clone: NarutoCloneActor) {
  clone.hpBar?.clear();
  if (!clone.hpBar || !clone.active) {
    return;
  }
  const width = Math.max(34, clone.radius * 3.4);
  const height = 7;
  const pct = Phaser.Math.Clamp(clone.hp / clone.maxHp, 0, 1);
  const x = clone.sprite.x - width / 2;
  const y = clone.sprite.y - clone.radius - 15;
  clone.hpBar.fillStyle(0x05070b, 0.94);
  clone.hpBar.fillRoundedRect(x - 2, y - 2, width + 4, height + 4, 3);
  clone.hpBar.fillStyle(0x2a3344, 0.98);
  clone.hpBar.fillRoundedRect(x, y, width, height, 3);
  clone.hpBar.fillStyle(pct > 0.45 ? 0xe5e7eb : 0xff7a6e, 1);
  clone.hpBar.fillRoundedRect(x, y, width * pct, height, 3);
  clone.hpBar.lineStyle(1, 0xffffff, 0.82);
  clone.hpBar.strokeRoundedRect(x - 0.5, y - 0.5, width + 1, height + 1, 3);
}

function destroyClone(clone: NarutoCloneActor) {
  clone.active = false;
  clone.sprite.destroy();
  clone.visual.destroy();
  clone.hpBar?.destroy();
}

function pickToadVariant(context: SkillContext) {
  const total = TOAD_VARIANTS.reduce((sum, variant) => sum + variant.weight, 0);
  let roll = context.rng() * total;
  for (const variant of TOAD_VARIANTS) {
    roll -= variant.weight;
    if (roll <= 0) {
      return variant;
    }
  }
  return TOAD_VARIANTS[TOAD_VARIANTS.length - 1];
}

function randomInt(context: SkillContext, min: number, max: number) {
  return Math.floor(min + context.rng() * (max - min + 1));
}

function getEdgeSummonPoint(context: SkillContext, visualRadius: number) {
  const bounds = context.getArenaBounds();
  const margin = Math.max(42, Math.min(visualRadius * 0.55, 110));
  const side = randomInt(context, 0, 3);
  let x = bounds.centerX;
  let y = bounds.centerY;

  if (side === 0) {
    x = Phaser.Math.Linear(bounds.left + margin, bounds.right - margin, context.rng());
    y = bounds.top + margin * 0.35;
  } else if (side === 1) {
    x = bounds.right - margin * 0.35;
    y = Phaser.Math.Linear(bounds.top + margin, bounds.bottom - margin, context.rng());
  } else if (side === 2) {
    x = Phaser.Math.Linear(bounds.left + margin, bounds.right - margin, context.rng());
    y = bounds.bottom - margin * 0.35;
  } else {
    x = bounds.left + margin * 0.35;
    y = Phaser.Math.Linear(bounds.top + margin, bounds.bottom - margin, context.rng());
  }

  return {
    x,
    y,
    angle: Phaser.Math.Angle.Between(x, y, bounds.centerX, bounds.centerY)
  };
}

function rotationFor(kind: string, angle: number) {
  switch (kind) {
    case "kunai":
      return angle - Math.PI / 2;
    case "shuriken":
      return angle + Math.PI / 4;
    case "rasengan-projectile":
      return angle;
    case "sage-sweep":
      return angle + Math.PI;
    case "kurama-claw":
      return angle;
    case "toad-slam":
    case "toad-guard":
      return angle + Math.PI / 2;
    case "toad-fire":
      return angle;
    case "toad-bubble":
      return angle - Math.PI / 10;
    case "toad-spit":
      return angle + Math.PI / 8;
    default:
      return angle;
  }
}

function findNearestEnemyToPoint(context: SkillContext, source: SkillBallActor, x: number, y: number) {
  let nearest: SkillBallActor | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  for (const ball of context.balls) {
    if (ball.data.currentHp <= 0 || ball.data.team === source.data.team) {
      continue;
    }
    const distance = Phaser.Math.Distance.Between(x, y, ball.sprite.x, ball.sprite.y);
    if (distance < nearestDistance) {
      nearest = ball;
      nearestDistance = distance;
    }
  }
  return nearest;
}

function getFallbackAngle(context: SkillContext, source: SkillBallActor) {
  if (source.body.velocity.length() > 8) {
    return Math.atan2(source.body.velocity.y, source.body.velocity.x);
  }
  return context.rng() * Math.PI * 2;
}

function distancePointToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return Phaser.Math.Distance.Between(px, py, x1, y1);
  }
  const t = Phaser.Math.Clamp(((px - x1) * dx + (py - y1) * dy) / lengthSquared, 0, 1);
  return Phaser.Math.Distance.Between(px, py, x1 + t * dx, y1 + t * dy);
}

function getProjectedDistance(px: number, py: number, x1: number, y1: number, x2: number, y2: number) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    return 0;
  }
  const t = ((px - x1) * dx + (py - y1) * dy) / lengthSquared;
  return t * Math.sqrt(lengthSquared);
}
