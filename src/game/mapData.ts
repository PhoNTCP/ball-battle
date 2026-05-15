import type { ArenaMap, MapSeed, MapType } from "./types";
import { createRng } from "./rng";

export const ARENA_MAPS: Record<MapType, ArenaMap> = {
  plain: {
    id: "plain",
    name: "Plain Arena",
    tone: 0x171a21,
    line: 0x374051,
    accent: 0xf5c84b,
    friction: 0.01,
    bounce: 0.98,
    eventNames: [],
    rule: "A clean arena with only walls, balls, and the periodic duel wall compression."
  },
  city: {
    id: "city",
    name: "City Chaos",
    tone: 0x202633,
    line: 0x3f4657,
    accent: 0xffcf4a,
    friction: 0.012,
    bounce: 0.98,
    eventNames: ["Random Car Rush", "Bus Heavy Crash", "Neon Sign Shock", "Bouncy Building Wall", "Road Oil Spill"],
    rule: "Traffic events cross the arena and bounce walls hit harder."
  },
  factory: {
    id: "factory",
    name: "Factory Hazard",
    tone: 0x25282b,
    line: 0x59606a,
    accent: 0xff7c38,
    friction: 0.018,
    bounce: 0.9,
    eventNames: ["Steam Burst", "Conveyor Speed Up", "Crusher Slam", "Fire Leak", "Magnet Pull"],
    rule: "Conveyors and machinery add directional force."
  },
  ice: {
    id: "ice",
    name: "Ice Lake",
    tone: 0x163347,
    line: 0x79d7ff,
    accent: 0xb9f2ff,
    friction: 0.003,
    bounce: 1.03,
    eventNames: ["Ice Crack", "Snow Storm", "Freeze Pulse", "Sliding Boost", "Ice Spike"],
    rule: "Low friction keeps balls sliding and Ice Balls gain a small bonus."
  },
  electric: {
    id: "electric",
    name: "Electric Grid",
    tone: 0x18172a,
    line: 0x7867ff,
    accent: 0xffe66d,
    friction: 0.01,
    bounce: 0.96,
    eventNames: ["Lightning Strike", "Electric Field", "Chain Shock", "Power Surge", "Blackout Moment"],
    rule: "Lightning strikes stun and Electric Balls hit harder."
  },
  lava: {
    id: "lava",
    name: "Lava Core",
    tone: 0x241817,
    line: 0xff6b38,
    accent: 0xffb13b,
    friction: 0.015,
    bounce: 0.91,
    eventNames: ["Lava Wave", "Fire Eruption", "Meteor Drop", "Burning Zone"],
    rule: "Heat zones burn targets and Fire Balls resist map damage."
  }
};

export function createMapSeed(seed: string, mapType: MapType, eventFrequency: number): MapSeed {
  const rng = createRng(`${seed}:${mapType}`);

  return {
    seed,
    mapType,
    obstacleDensity: 0.3 + rng() * 0.55,
    hazardLevel: 0.2 + rng() * 0.7,
    eventFrequency
  };
}
