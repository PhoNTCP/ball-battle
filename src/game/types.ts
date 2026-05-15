export type MapType = "plain" | "city" | "factory" | "ice" | "electric" | "lava";

export type BallKind =
  | "goku"
  | "luffy"
  | "naruto"
  | "guts"
  | "fire"
  | "ice"
  | "electric"
  | "poison"
  | "tank"
  | "speed"
  | "vampire"
  | "explosive"
  | "shield"
  | "magnet";

export type StatusType = "burn" | "slow" | "stun" | "poison" | "shield" | "none";

export type BattleMode = "duel" | "mixed" | "custom";
export type ArenaTone = "dark" | "slate" | "light" | "paper";

export type MapSeed = {
  seed: string;
  mapType: MapType;
  obstacleDensity: number;
  hazardLevel: number;
  eventFrequency: number;
};

export type BallArchetype = {
  kind: BallKind;
  name: string;
  color: number;
  textColor: string;
  hp: number;
  attack: number;
  defense: number;
  speed: number;
  mass: number;
  bounce: number;
  criticalChance: number;
  evasion: number;
  size: number;
  status: StatusType;
  skill: string;
};

export type BallRuntime = BallArchetype & {
  id: string;
  team: number;
  maxHp: number;
  currentHp: number;
  kills: number;
  damageDealt: number;
  baseDefense: number;
  baseDamageAvoidChance: number;
  damageAvoidChance: number;
  damageAvoidLabel: string;
  damageImmuneUntil: number;
  statusUntil: Partial<Record<StatusType, number>>;
  shieldUntil: number;
};

export type ArenaMap = {
  id: MapType;
  name: string;
  tone: number;
  line: number;
  accent: number;
  friction: number;
  bounce: number;
  eventNames: string[];
  rule: string;
};

export type BattleStats = {
  elapsedSeconds: number;
  alive: number;
  leadingTeam: number | null;
  winner: string | null;
  eventFeed: string[];
  damageLog: Array<{
    time: string;
    timeDetails: string[];
    source: string;
    target: string;
    amount: number;
    reason: string;
  }>;
  damageSummary: Array<{
    key: string;
    team: number | null;
    source: string;
    reason: string;
    amount: number;
    percent: number;
  }>;
  leaders: Array<{
    id: string;
    name: string;
    team: number;
    hp: number;
    currentHp: number;
    maxHp: number;
    kills: number;
    damageDealt: number;
    skillCooldowns: Array<{
      label: string;
      remaining: number;
      duration: number;
    }>;
  }>;
};

export type SandboxConfig = {
  battleMode: BattleMode;
  mapType: MapType;
  arenaTone: ArenaTone;
  seed: string;
  ballCount: number;
  teamCount: number;
  ballSizeScale: number;
  duel: {
    teamA: BallKind;
    teamB: BallKind;
  };
  roster: Record<BallKind, number>;
  eventFrequency: number;
  wallCompressionEnabled: boolean;
  bgmEnabled: boolean;
  shortsRecordingEnabled: boolean;
  recordingQuality: "1080p" | "1440p";
  soundEnabled: boolean;
  simulationSpeed: number;
};
