import * as Phaser from "phaser";
import { between } from "@/game/rng";

export class VfxManager {
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly rng: () => number
  ) {}

  flash(color = 0xffffff, alpha = 0.18, duration = 90) {
    const softAlpha = Math.min(alpha * 0.38, 0.055);
    const softDuration = Math.min(duration, 90);
    const overlay = this.scene.add.rectangle(0, 0, this.scene.scale.width, this.scene.scale.height, color, softAlpha).setOrigin(0).setDepth(90).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({ targets: overlay, alpha: 0, duration: softDuration, onComplete: () => overlay.destroy() });
  }

  shake(intensity = 0.006, duration = 140) {
    this.scene.cameras.main.shake(Math.min(duration, 140), intensity * 0.45);
  }

  shockwave(x: number, y: number, color: number, size: number, duration = 1800) {
    const wave = this.scene.add.image(x, y, "fx-shockwave").setTint(color).setDepth(12).setAlpha(0.78).setDisplaySize(28, 28).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: wave,
      displayWidth: size,
      displayHeight: size,
      alpha: 0,
      duration,
      ease: "Cubic.easeOut",
      onComplete: () => wave.destroy()
    });
  }

  burst(key: string, x: number, y: number, color: number, count: number, size: [number, number], distance: number, duration: number) {
    for (let i = 0; i < count; i += 1) {
      const angle = between(0, Math.PI * 2, this.rng);
      const sprite = this.scene.add
        .image(x, y, key)
        .setDepth(17)
        .setTint(color)
        .setAlpha(0.86)
        .setDisplaySize(between(size[0], size[1], this.rng), between(size[0], size[1], this.rng))
        .setAngle(between(0, 360, this.rng))
        .setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({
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
  }

  fireTrail(x: number, y: number, radius: number, duration: number) {
    const flame = this.scene.add
      .image(x, y, "fx-fire")
      .setDepth(4)
      .setTint(0xff8a2b)
      .setAlpha(0.62)
      .setDisplaySize(radius * 2.6, radius * 2.6)
      .setBlendMode(Phaser.BlendModes.ADD);
    const smoke = this.scene.add
      .image(x + between(-8, 8, this.rng), y + between(-8, 8, this.rng), "fx-smoke")
      .setDepth(3)
      .setTint(0x3a2a20)
      .setAlpha(0.24)
      .setDisplaySize(radius * 2.2, radius * 2.2);
    this.scene.tweens.add({
      targets: [flame, smoke],
      alpha: 0,
      scale: 1.55,
      duration: duration * 2.1,
      ease: "Cubic.easeOut",
      onComplete: () => {
        flame.destroy();
        smoke.destroy();
      }
    });
    if (this.rng() < 0.35) {
      this.burst("fx-fire", x, y, 0xffb13b, 2, [10, 18], 28, 1300);
    }
  }

  flameCone(x: number, y: number, angle: number, range: number, spread: number) {
    this.flash(0xff6b38, 0.12, 120);
    this.shake(0.004, 140);
    const core = this.scene.add
      .image(x + Math.cos(angle) * range * 0.45, y + Math.sin(angle) * range * 0.45, "fx-fire")
      .setDepth(15)
      .setTint(0xff8a2b)
      .setAlpha(0.5)
      .setDisplaySize(range * 0.95, range * 0.38)
      .setRotation(angle)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: core,
      alpha: 0,
      scale: 1.25,
      duration: 2400,
      ease: "Cubic.easeOut",
      onComplete: () => core.destroy()
    });
    for (let i = 0; i < 22; i += 1) {
      const particleAngle = between(angle - spread, angle + spread, this.rng);
      const distance = between(30, range, this.rng);
      const px = x + Math.cos(particleAngle) * distance;
      const py = y + Math.sin(particleAngle) * distance;
      const sprite = this.scene.add
        .image(x + Math.cos(particleAngle) * 18, y + Math.sin(particleAngle) * 18, i % 3 === 0 ? "fx-trace" : "fx-fire")
        .setDepth(16)
        .setTint(i % 3 === 0 ? 0xffdf5d : 0xff7c38)
        .setAlpha(0.88)
        .setDisplaySize(between(24, 48, this.rng), between(20, 42, this.rng))
        .setRotation(particleAngle)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({
        targets: sprite,
        x: px,
        y: py,
        alpha: 0,
        scale: 1.35,
        duration: between(1900, 2600, this.rng),
        ease: "Cubic.easeOut",
        onComplete: () => sprite.destroy()
      });
    }
  }

  infernoRing(x: number, y: number, radius: number) {
    this.flash(0xff6b38, 0.16, 130);
    this.shake(0.008, 220);
    this.shockwave(x, y, 0xff6b38, radius * 2.35, 2600);
    const core = this.scene.add.image(x, y, "fx-fire").setDepth(16).setTint(0xff8a2b).setAlpha(0.34).setDisplaySize(radius * 1.65, radius * 1.65).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: core,
      alpha: 0,
      scale: 1.7,
      duration: 2800,
      ease: "Cubic.easeOut",
      onComplete: () => core.destroy()
    });
    for (let i = 0; i < 34; i += 1) {
      const angle = (Math.PI * 2 * i) / 34;
      const sprite = this.scene.add
        .image(x + Math.cos(angle) * 22, y + Math.sin(angle) * 22, i % 4 === 0 ? "fx-trace" : "fx-fire")
        .setDepth(17)
        .setTint(i % 4 === 0 ? 0xffdf5d : 0xff8a2b)
        .setAlpha(0.92)
        .setDisplaySize(38, 38)
        .setRotation(angle)
        .setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({
        targets: sprite,
        x: x + Math.cos(angle) * radius,
        y: y + Math.sin(angle) * radius,
        alpha: 0,
        scale: 1.45,
        duration: 2600,
        ease: "Cubic.easeOut",
        onComplete: () => sprite.destroy()
      });
    }
  }

  updateIceAura(existing: Phaser.GameObjects.Image | undefined, x: number, y: number, radius: number, time: number) {
    const aura =
      existing && existing.active
        ? existing
        : this.scene.add.image(x, y, "fx-magic").setDepth(4).setTint(0xb9f2ff).setAlpha(0.44).setBlendMode(Phaser.BlendModes.ADD);
    aura.setPosition(x, y);
    aura.setDisplaySize(radius * 2.45, radius * 2.45);
    aura.setRotation(time / 1800);
    aura.setScale(1 + Math.sin(time / 260) * 0.035);
    return aura;
  }

  updateBlueAura(existing: Phaser.GameObjects.Image | undefined, x: number, y: number, radius: number, time: number) {
    const aura =
      existing && existing.active
        ? existing
        : this.scene.add.image(x, y, "fx-magic").setDepth(4).setTint(0x8ed8ff).setAlpha(0.5).setBlendMode(Phaser.BlendModes.ADD);
    aura.setPosition(x, y);
    aura.setDisplaySize(radius * 2.8, radius * 2.8);
    aura.setRotation(-time / 1400);
    aura.setScale(1 + Math.sin(time / 180) * 0.06);
    return aura;
  }

  chargeRing(x: number, y: number, color = 0x2f8cff) {
    this.flash(color, 0.08, 110);
    const ring = this.scene.add.image(x, y, "fx-shockwave").setDepth(18).setTint(color).setAlpha(0.86).setDisplaySize(180, 180).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: ring,
      displayWidth: 34,
      displayHeight: 34,
      alpha: 0,
      duration: 380,
      ease: "Cubic.easeIn",
      onComplete: () => ring.destroy()
    });
    this.burst("fx-magic", x, y, 0x8ed8ff, 10, [12, 24], 72, 520);
  }

  whiteSpeedTrail(x: number, y: number, angle: number, size = 90) {
    const trail = this.scene.add
      .image(x - Math.cos(angle) * 18, y - Math.sin(angle) * 18, "fx-trace")
      .setDepth(14)
      .setTint(0xeaf7ff)
      .setAlpha(0.74)
      .setDisplaySize(size, 26)
      .setRotation(angle)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: trail,
      alpha: 0,
      scaleX: 1.35,
      duration: 420,
      ease: "Cubic.easeOut",
      onComplete: () => trail.destroy()
    });
  }

  awakeningFlare(x: number, y: number) {
    this.flash(0xeaf7ff, 0.18, 150);
    this.shake(0.007, 220);
    this.shockwave(x, y, 0xeaf7ff, 360, 1600);
    this.shockwave(x, y, 0x2f8cff, 260, 1300);
    const core = this.scene.add.image(x, y, "fx-magic").setDepth(19).setTint(0xeaf7ff).setAlpha(0.72).setDisplaySize(210, 210).setBlendMode(Phaser.BlendModes.ADD);
    const blue = this.scene.add.image(x, y, "fx-magic").setDepth(18).setTint(0x2f8cff).setAlpha(0.55).setDisplaySize(310, 310).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: [core, blue],
      alpha: 0,
      scale: 1.8,
      duration: 1800,
      ease: "Cubic.easeOut",
      onComplete: () => {
        core.destroy();
        blue.destroy();
      }
    });
    this.burst("fx-magic", x, y, 0xeaf7ff, 24, [16, 38], 160, 1300);
    this.burst("fx-spark", x, y, 0x8ed8ff, 18, [10, 22], 130, 900);
  }

  kamehamehaDash(x: number, y: number, angle: number) {
    this.chargeRing(x, y, 0x2f8cff);
    this.flash(0x8ed8ff, 0.1, 90);
    const beam = this.scene.add
      .image(x + Math.cos(angle) * 92, y + Math.sin(angle) * 92, "fx-trace")
      .setDepth(16)
      .setTint(0x8ed8ff)
      .setAlpha(0.92)
      .setDisplaySize(290, 50)
      .setRotation(angle)
      .setBlendMode(Phaser.BlendModes.ADD);
    const core = this.scene.add
      .image(x + Math.cos(angle) * 115, y + Math.sin(angle) * 115, "fx-trace")
      .setDepth(17)
      .setTint(0xeaf7ff)
      .setAlpha(0.96)
      .setDisplaySize(260, 18)
      .setRotation(angle)
      .setBlendMode(Phaser.BlendModes.ADD);
    const flare = this.scene.add
      .image(x, y, "fx-magic")
      .setDepth(18)
      .setTint(0xeaf7ff)
      .setAlpha(0.86)
      .setDisplaySize(96, 96)
      .setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: [beam, core],
      alpha: 0,
      scaleX: 1.45,
      duration: 620,
      ease: "Cubic.easeOut",
      onComplete: () => {
        beam.destroy();
        core.destroy();
      }
    });
    this.scene.tweens.add({
      targets: flare,
      alpha: 0,
      scale: 1.7,
      duration: 520,
      ease: "Cubic.easeOut",
      onComplete: () => flare.destroy()
    });
  }

  kamehamehaWave(x: number, y: number, angle: number, range: number, duration = 520, scale = 1) {
    this.flash(0x8ed8ff, 0.16, 130);
    this.shake(0.009, 260);
    const startX = x + Math.cos(angle) * 28;
    const startY = y + Math.sin(angle) * 28;
    const midX = startX + Math.cos(angle) * range * 0.5;
    const midY = startY + Math.sin(angle) * range * 0.5;
    const endX = startX + Math.cos(angle) * range;
    const endY = startY + Math.sin(angle) * range;

    const beam = this.scene.add.image(midX, midY, "goku-wave").setDepth(22).setAlpha(0.94).setDisplaySize(range + 170 * scale, 190 * scale).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const muzzle = this.scene.add.image(x, y, "fx-magic").setDepth(24).setTint(0xeaf7ff).setAlpha(0.96).setDisplaySize(132 * scale, 132 * scale).setBlendMode(Phaser.BlendModes.ADD);
    const outer = this.scene.add.image(midX, midY, "fx-trace").setDepth(21).setTint(0x2f8cff).setAlpha(0.34).setDisplaySize(range, 92 * scale).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const purple = this.scene.add.image(midX, midY, "fx-trace").setDepth(20).setTint(0x8466ff).setAlpha(0.18).setDisplaySize(range * 1.04, 126 * scale).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const core = this.scene.add.image(midX, midY, "fx-trace").setDepth(23).setTint(0xffffff).setAlpha(1).setDisplaySize(range, 34 * scale).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const impact = this.scene.add.image(endX, endY, "fx-shockwave").setDepth(24).setTint(0xeaf7ff).setAlpha(0.96).setDisplaySize(96 * scale, 96 * scale).setBlendMode(Phaser.BlendModes.ADD);
    const fadeDuration = 360;
    const fadeDelay = Math.max(0, duration - fadeDuration);

    this.scene.tweens.add({
      targets: [beam, outer, purple, core],
      alpha: 0,
      scaleX: 1.05,
      delay: fadeDelay,
      duration: fadeDuration,
      ease: "Cubic.easeOut",
      onComplete: () => {
        beam.destroy();
        outer.destroy();
        purple.destroy();
        core.destroy();
      }
    });
    this.scene.tweens.add({
      targets: [muzzle, impact],
      alpha: 0,
      scale: 1.75,
      delay: fadeDelay,
      duration: fadeDuration,
      ease: "Cubic.easeOut",
      onComplete: () => {
        muzzle.destroy();
        impact.destroy();
      }
    });

    for (let i = 0; i < 18; i += 1) {
      const t = i / 17;
      const px = startX + Math.cos(angle) * range * t + between(-18, 18, this.rng);
      const py = startY + Math.sin(angle) * range * t + between(-18, 18, this.rng);
      const spark = this.scene.add.image(px, py, i % 2 ? "fx-spark" : "fx-magic").setDepth(24).setTint(i % 3 === 0 ? 0xffffff : 0x8ed8ff).setAlpha(0.86).setDisplaySize(18, 18).setBlendMode(Phaser.BlendModes.ADD);
      this.scene.tweens.add({
        targets: spark,
        x: px + Math.cos(angle + Math.PI / 2) * between(-36, 36, this.rng),
        y: py + Math.sin(angle + Math.PI / 2) * between(-36, 36, this.rng),
        alpha: 0,
        scale: 1.8,
        duration: between(360, 720, this.rng),
        ease: "Cubic.easeOut",
        onComplete: () => spark.destroy()
      });
    }
  }

  iceClub(x: number, y: number, hitX: number, hitY: number, angle: number) {
    this.flash(0xb9f2ff, 0.1, 120);
    this.shake(0.005, 160);
    const windup = this.scene.add.image(x, y, "fx-magic").setDepth(15).setTint(0xb9f2ff).setAlpha(0.82).setDisplaySize(150, 150).setBlendMode(Phaser.BlendModes.ADD);
    const club = this.scene.add.image(x, y, "fx-slash").setDepth(19).setTint(0xdff8ff).setAlpha(1).setDisplaySize(300, 118).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const trail = this.scene.add.image((x + hitX) / 2, (y + hitY) / 2, "fx-trace").setDepth(18).setTint(0xb9f2ff).setAlpha(0.75).setDisplaySize(230, 34).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const impact = this.scene.add.image(hitX, hitY, "fx-shockwave").setDepth(18).setTint(0xdff8ff).setAlpha(0.9).setDisplaySize(80, 80).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: [club, trail],
      x: hitX,
      y: hitY,
      alpha: 0,
      scaleX: 1.35,
      duration: 2300,
      ease: "Cubic.easeOut",
      onComplete: () => {
        club.destroy();
        trail.destroy();
      }
    });
    this.scene.tweens.add({
      targets: [windup, impact],
      alpha: 0,
      scale: 1.45,
      duration: 2400,
      ease: "Cubic.easeOut",
      onComplete: () => {
        windup.destroy();
        impact.destroy();
      }
    });
    this.burst("fx-magic", hitX, hitY, 0xb9f2ff, 20, [18, 34], 130, 2100);
    this.shockwave(hitX, hitY, 0xb9f2ff, 260, 2200);
  }

  iceSpike(x: number, y: number, endX: number, endY: number, angle: number) {
    this.flash(0xb9f2ff, 0.08, 100);
    const beam = this.scene.add.image((x + endX) / 2, (y + endY) / 2, "fx-trace").setDepth(14).setTint(0xdff8ff).setAlpha(0.72).setDisplaySize(Phaser.Math.Distance.Between(x, y, endX, endY), 36).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const spike = this.scene.add.image(x, y, "fx-trace").setDepth(16).setTint(0xb9f2ff).setAlpha(1).setDisplaySize(180, 30).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    const head = this.scene.add.image(x, y, "fx-magic").setDepth(17).setTint(0xdff8ff).setAlpha(0.95).setDisplaySize(42, 42).setRotation(angle).setBlendMode(Phaser.BlendModes.ADD);
    this.scene.tweens.add({
      targets: [spike, head],
      x: endX,
      y: endY,
      alpha: 0,
      duration: 2100,
      ease: "Cubic.easeOut",
      onComplete: () => {
        spike.destroy();
        head.destroy();
      }
    });
    this.scene.tweens.add({ targets: beam, alpha: 0, duration: 1900, onComplete: () => beam.destroy() });
    this.burst("fx-magic", x, y, 0xb9f2ff, 9, [12, 24], 95, 1800);
  }
}
