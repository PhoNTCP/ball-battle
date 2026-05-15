# Ball Status Battle Arena

Web-based 2D simulation battle game built with Next.js, TypeScript, Phaser 3, Zustand, and Tailwind CSS.

## Feature Progress

- [x] Project scaffold with Next.js app router, TypeScript, Tailwind CSS, Phaser 3, and Zustand.
- [x] Sandbox setup UI for map, seed, ball count, team count, event frequency, sound toggle, and simulation speed.
- [x] Start-gated battle flow: setup changes do not run physics until Start is pressed.
- [x] Detailed battle selection with 1v1 Duel, Mixed Auto Pool, Custom Roster, and global ball size control.
- [x] Phaser canvas gameplay surface using Arcade Physics for autonomous ball battles.
- [x] Ball archetypes with stats, teams, HP bars, status labels, collision damage, critical hits, and passive effects.
- [x] Seeded map generation with distinct City, Factory, Ice, Electric, and Lava arena rules.
- [x] Random map events, hazards, particles, event feed, scoreboard, winner detection, replay, and reroll controls.
- [x] Free CC0 Kenney assets wired in for ball visuals, impact particles, start/event sounds, and collision sounds.
- [x] Event-specific VFX for traffic, lightning, steam, lava/fire, magnet, crusher, conveyor, oil, arena pulse, and decorated obstacles/buildings.
- [x] Fire Ball skill kit: passive fire trail, 10s Flame Cone active, and 5s Inferno Ring ultimate below 50% HP.
- [x] Ice Ball skill kit: cold aura temporary slow, 10s Ice Club with wall-slam bonus, and 10s Ice Spike ultimate below 50% HP.
- [x] Asset-based VFX pipeline for skill effects with sprite textures, additive blend, flash, shake, and sound sync hooks.
- [ ] Richer per-ball sound profiles and ambient map loops.
- [ ] Tournament and evolution modes.

## Run Locally

```bash
npm.cmd install
npm.cmd run dev
```

Open `http://localhost:3000`.

## Current Scope

The first playable phase focuses on Sandbox Mode. Gameplay renders through Phaser canvas/WebGL, while React handles controls and battle telemetry around the arena.

## Third-Party Assets

Assets are grouped by purpose under `public/assets`: per-ball files live in `balls/<kind>`, shared ball sprites in `balls/shared`, map props in `maps/shared`, effects in `vfx/shared`, sounds in `sfx/shared`, and license notes in `licenses`.

- Kenney Impact Sounds: https://kenney.nl/assets/impact-sounds
- Kenney Interface Sounds: https://kenney.nl/assets/interface-sounds
- Kenney Rolling Ball Assets: https://kenney.nl/assets/rolling-ball-assets
- Kenney Particle Pack: https://kenney.nl/assets/particle-pack
