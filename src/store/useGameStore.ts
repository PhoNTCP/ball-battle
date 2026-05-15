import { create } from "zustand";
import type { BallKind, BattleStats, MapType, SandboxConfig } from "@/game/types";

type GameStore = {
  config: SandboxConfig;
  runId: number;
  battleStarted: boolean;
  stats: BattleStats;
  setConfig: <K extends keyof SandboxConfig>(key: K, value: SandboxConfig[K]) => void;
  setRosterCount: (kind: BallKind, count: number) => void;
  startBattle: () => void;
  reroll: () => void;
  setStats: (stats: BattleStats) => void;
};

const defaultStats: BattleStats = {
  elapsedSeconds: 0,
  alive: 0,
  leadingTeam: null,
  winner: null,
  eventFeed: [],
  damageLog: [],
  damageSummary: [],
  leaders: []
};

function makeSeed() {
  return Math.random().toString(36).slice(2, 9).toUpperCase();
}

export const useGameStore = create<GameStore>((set, get) => ({
  config: {
    battleMode: "duel",
    mapType: "plain" as MapType,
    arenaTone: "dark",
    seed: "ARENA01",
    ballCount: 18,
    teamCount: 3,
    ballSizeScale: 1,
    duel: {
      teamA: "luffy",
      teamB: "goku"
    },
    roster: {
      goku: 1,
      luffy: 1,
      naruto: 1,
      guts: 1,
      fire: 2,
      ice: 2,
      electric: 2,
      poison: 2,
      tank: 1,
      speed: 2,
      vampire: 1,
      explosive: 2,
      shield: 2,
      magnet: 2
    },
    eventFrequency: 9,
    wallCompressionEnabled: true,
    bgmEnabled: true,
    shortsRecordingEnabled: false,
    recordingQuality: "1080p",
    soundEnabled: false,
    simulationSpeed: 1
  },
  runId: 0,
  battleStarted: false,
  stats: defaultStats,
  setConfig: (key, value) =>
    set((state) => ({
      config: {
        ...state.config,
        [key]: value
      },
      battleStarted: false,
      stats: defaultStats
    })),
  setRosterCount: (kind, count) =>
    set((state) => ({
      config: {
        ...state.config,
        roster: {
          ...state.config.roster,
          [kind]: count
        }
      },
      battleStarted: false,
      stats: defaultStats
    })),
  startBattle: () =>
    set((state) => ({
      runId: state.runId + 1,
      battleStarted: true,
      stats: defaultStats
    })),
  reroll: () => {
    const current = get().config;
    set((state) => ({
      runId: state.runId + 1,
      battleStarted: false,
      config: {
        ...current,
        seed: makeSeed()
      },
      stats: defaultStats
    }));
  },
  setStats: (stats) => set({ stats })
}));
