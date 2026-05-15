# VFX Pipeline

Skill animation code should call `VfxManager` instead of drawing primary effects directly with Phaser Graphics.

Current pipeline responsibilities:

- asset-based flipbook-style sprite effects from `public/assets/vfx/shared`
- additive blend for elemental effects
- particle bursts using texture sprites
- screen flash and camera shake synced with skill casts
- small shape-based sensors may still exist for gameplay hit detection, but not as the main visual effect

Per-ball skill files under `src/game/skills` should keep gameplay logic only: cooldowns, targeting, hit detection, damage, and status application.
