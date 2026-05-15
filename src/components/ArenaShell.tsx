"use client";

import dynamic from "next/dynamic";
import { ARENA_MAPS } from "@/game/mapData";
import { BALL_ARCHETYPES } from "@/game/ballData";
import { useGameStore } from "@/store/useGameStore";
import type { ArenaTone, BallKind, BattleMode, MapType, SandboxConfig } from "@/game/types";
import { ShortsRecorderPanel } from "./ShortsRecorderPanel";

const GameCanvas = dynamic(() => import("./GameCanvas").then((mod) => mod.GameCanvas), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-sm text-[#a7afc2]">Loading arena...</div>
});

const maps = Object.values(ARENA_MAPS);
const arenaTones: Array<{ value: ArenaTone; label: string }> = [
  { value: "dark", label: "Dark" },
  { value: "slate", label: "Slate" },
  { value: "light", label: "Light" },
  { value: "paper", label: "Paper" }
];

export function ArenaShell() {
  const { config, runId, battleStarted, stats, setConfig, setRosterCount, startBattle, reroll } = useGameStore();
  const selectedMap = ARENA_MAPS[config.mapType];
  const plannedBallCount = getPlannedBallCount(config);

  return (
    <main className="min-h-screen px-4 py-4 text-[#f5f7fb] md:px-6">
      <div className="mx-auto flex max-w-[1520px] flex-col gap-4">
        <header className="flex flex-col justify-between gap-3 border-b border-[#303648] pb-4 lg:flex-row lg:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#27c0a8]">Sandbox Mode</p>
            <h1 className="mt-1 text-3xl font-bold tracking-normal md:text-4xl">Ball Status Battle Arena</h1>
          </div>
          <div className="grid grid-cols-3 gap-2 text-right text-sm">
            <Metric label="Alive" value={battleStarted ? stats.alive || plannedBallCount : plannedBallCount} />
            <Metric label="Time" value={`${stats.elapsedSeconds.toFixed(0)}s`} />
            <Metric label="State" value={battleStarted ? (stats.winner ? "Done" : "Running") : "Setup"} />
          </div>
        </header>

        <section className="grid gap-4 xl:h-[calc(100vh-116px)] xl:min-h-[560px] xl:grid-cols-[330px_minmax(0,1fr)_330px] xl:overflow-hidden">
          <aside className="min-h-0 overflow-y-auto rounded-lg border border-[#303648] bg-[#191b24] p-4">
            <div>
              <h2 className="text-lg font-semibold">Battle Setup</h2>
              <p className="mt-1 text-sm text-[#a7afc2]">{selectedMap.rule}</p>
            </div>

            <div className="mt-5 space-y-4">
              <label className="block">
                <span className="text-sm text-[#a7afc2]">Battle mode</span>
                <select
                  className="mt-1 w-full rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm"
                  value={config.battleMode}
                  onChange={(event) => setConfig("battleMode", event.target.value as BattleMode)}
                >
                  <option value="duel">1v1 Duel</option>
                  <option value="mixed">Mixed Auto Pool</option>
                  <option value="custom">Custom Roster</option>
                </select>
              </label>

              <label className="block">
                <span className="text-sm text-[#a7afc2]">Map</span>
                <select
                  className="mt-1 w-full rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm"
                  value={config.mapType}
                  onChange={(event) => setConfig("mapType", event.target.value as MapType)}
                >
                  {maps.map((map) => (
                    <option key={map.id} value={map.id}>
                      {map.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-sm text-[#a7afc2]">Arena tone</span>
                <select
                  className="mt-1 w-full rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm"
                  value={config.arenaTone}
                  onChange={(event) => setConfig("arenaTone", event.target.value as ArenaTone)}
                >
                  {arenaTones.map((tone) => (
                    <option key={tone.value} value={tone.value}>
                      {tone.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="text-sm text-[#a7afc2]">Seed</span>
                <input
                  className="mt-1 w-full rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm uppercase"
                  value={config.seed}
                  onChange={(event) => setConfig("seed", event.target.value.slice(0, 16).toUpperCase())}
                />
              </label>

              {config.battleMode === "duel" ? (
                <div className="grid grid-cols-2 gap-2">
                  <BallSelect label="Team 1" value={config.duel.teamA} onChange={(value) => setConfig("duel", { ...config.duel, teamA: value })} />
                  <BallSelect label="Team 2" value={config.duel.teamB} onChange={(value) => setConfig("duel", { ...config.duel, teamB: value })} />
                </div>
              ) : null}

              {config.battleMode === "mixed" ? (
                <>
                  <Slider label="Balls" min={6} max={36} value={config.ballCount} onChange={(value) => setConfig("ballCount", value)} />
                  <Slider label="Teams" min={2} max={6} value={config.teamCount} onChange={(value) => setConfig("teamCount", value)} />
                </>
              ) : null}

              {config.battleMode === "custom" ? (
                <div className="rounded-md border border-[#303648] bg-[#101116] p-3">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold text-[#a7afc2]">Custom roster</h3>
                    <span className="text-xs text-[#f5c84b]">{plannedBallCount} balls</span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {BALL_ARCHETYPES.map((ball) => (
                      <label key={ball.kind} className="rounded-md border border-[#303648] bg-[#191b24] p-2">
                        <span className="flex items-center gap-2 text-xs font-semibold">
                          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: ball.textColor }} />
                          <span className="truncate">{ball.name.replace(" Ball", "")}</span>
                        </span>
                        <input
                          className="mt-2 w-full rounded border border-[#303648] bg-[#101116] px-2 py-1 text-sm"
                          type="number"
                          min={0}
                          max={12}
                          value={config.roster[ball.kind]}
                          onChange={(event) => setRosterCount(ball.kind, Number(event.target.value))}
                        />
                      </label>
                    ))}
                  </div>
                  <div className="mt-3">
                    <Slider label="Teams" min={2} max={6} value={config.teamCount} onChange={(value) => setConfig("teamCount", value)} />
                  </div>
                </div>
              ) : null}

              <Slider label="Ball size" min={0.65} max={10} step={0.05} value={config.ballSizeScale} suffix="x" onChange={(value) => setConfig("ballSizeScale", value)} />
              <Slider label="Event every" min={4} max={18} value={config.eventFrequency} suffix="s" onChange={(value) => setConfig("eventFrequency", value)} />
              <Slider label="Sim speed" min={0.5} max={2} step={0.25} value={config.simulationSpeed} suffix="x" onChange={(value) => setConfig("simulationSpeed", value)} />

              <label className="flex items-center justify-between gap-3 rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm">
                <span>Arena compression</span>
                <input type="checkbox" checked={config.wallCompressionEnabled} onChange={(event) => setConfig("wallCompressionEnabled", event.target.checked)} />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm">
                <span>Battle music</span>
                <input type="checkbox" checked={config.bgmEnabled} onChange={(event) => setConfig("bgmEnabled", event.target.checked)} />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm">
                <span>Save Shorts video</span>
                <input type="checkbox" checked={config.shortsRecordingEnabled} onChange={(event) => setConfig("shortsRecordingEnabled", event.target.checked)} />
              </label>

              <label className="flex items-center justify-between gap-3 rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm">
                <span>Recording quality</span>
                <select
                  className="rounded border border-[#303648] bg-[#191b24] px-2 py-1 text-xs font-semibold"
                  value={config.recordingQuality}
                  onChange={(event) => setConfig("recordingQuality", event.target.value as typeof config.recordingQuality)}
                >
                  <option value="1080p">1080x1920</option>
                  <option value="1440p">1440x2560 recommended</option>
                </select>
              </label>

              <label className="flex items-center justify-between gap-3 rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm">
                <span>Sound effects</span>
                <input type="checkbox" checked={config.soundEnabled} onChange={(event) => setConfig("soundEnabled", event.target.checked)} />
              </label>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button className="rounded-md bg-[#f5c84b] px-3 py-2 text-sm font-bold text-[#15120a]" onClick={startBattle}>
                  {battleStarted ? "Restart" : "Start"}
                </button>
                <button className="rounded-md border border-[#303648] bg-[#222635] px-3 py-2 text-sm font-bold" onClick={reroll}>
                  Reroll
                </button>
              </div>
            </div>

            <div className="mt-6">
              <h3 className="text-sm font-semibold text-[#a7afc2]">Ball Pool</h3>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {BALL_ARCHETYPES.map((ball) => (
                  <div key={ball.kind} className="rounded-md border border-[#303648] bg-[#101116] p-2">
                    <div className="flex items-center gap-2">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: ball.textColor }} />
                      <span className="truncate text-xs font-semibold">{ball.name}</span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[#a7afc2]">{ball.skill}</p>
                  </div>
                ))}
              </div>
            </div>
          </aside>

          <section className="min-h-[520px] overflow-hidden rounded-lg border border-[#303648] bg-[#101116] xl:min-h-0">
            {battleStarted ? <GameCanvas key={runId} config={config} runId={runId} /> : <SetupPreview mapName={selectedMap.name} plannedBallCount={plannedBallCount} />}
          </section>

          <aside className="min-h-0 overflow-y-auto rounded-lg border border-[#303648] bg-[#191b24] p-4">
            <h2 className="text-lg font-semibold">Battle Telemetry</h2>
            <ShortsRecorderPanel stats={stats} battleStarted={battleStarted} enabled={config.shortsRecordingEnabled} quality={config.recordingQuality} runId={runId} />
            {stats.winner ? (
              <div className="mt-3 rounded-md border border-[#f5c84b] bg-[#2b2718] p-3">
                <p className="text-xs uppercase tracking-[0.16em] text-[#f5c84b]">Winner</p>
                <p className="mt-1 text-xl font-bold">{stats.winner}</p>
              </div>
            ) : null}

            <div className="mt-5">
              <h3 className="text-sm font-semibold text-[#a7afc2]">Leaders</h3>
              <div className="mt-2 space-y-2">
                {stats.leaders.length === 0 ? (
                  <p className="text-sm text-[#a7afc2]">Press Start to run the battle.</p>
                ) : (
                  stats.leaders.map((leader) => <LeaderCard key={leader.id} leader={leader} />)
                )}
              </div>
            </div>

            <div className="mt-5">
              <h3 className="text-sm font-semibold text-[#a7afc2]">Damage Summary</h3>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {stats.damageSummary.length === 0 ? (
                  <p className="col-span-2 text-sm text-[#a7afc2]">Damage totals will appear here.</p>
                ) : (
                  [0, 1].map((team) => <DamageTeamCard key={team} team={team} entries={stats.damageSummary.filter((entry) => entry.team === team)} />)
                )}
              </div>
            </div>
          </aside>
        </section>
      </div>
    </main>
  );
}

function teamColor(team: number) {
  return ["#4d8dff", "#ff6b5f", "#27c0a8", "#f5c84b", "#b277ff", "#ff8a3d"][team % 6];
}

type Leader = SandboxConfig extends never ? never : ReturnType<typeof useGameStore.getState>["stats"]["leaders"][number];
type DamageEntry = ReturnType<typeof useGameStore.getState>["stats"]["damageSummary"][number];

function LeaderCard({ leader }: { leader: Leader }) {
  const hpPct = Math.max(0, Math.min(100, leader.hp));
  const color = teamColor(leader.team);

  return (
    <div className="rounded-md border border-[#303648] bg-[#101116] p-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{leader.name}</p>
          <p className="mt-0.5 text-[11px] text-[#a7afc2]">
            Kills {leader.kills} - Damage {leader.damageDealt.toFixed(0)}
          </p>
        </div>
        <span className="shrink-0 rounded border border-[#303648] px-2 py-0.5 text-xs font-bold" style={{ color }}>
          T{leader.team + 1}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-[#a7afc2]">HP</span>
        <span className="font-bold text-[#f5f7fb]">
          {Math.ceil(leader.currentHp)} / {Math.ceil(leader.maxHp)}
        </span>
      </div>
      <div className="mt-1 h-2.5 rounded-full bg-[#303648]">
        <div className="h-2.5 rounded-full" style={{ width: `${hpPct}%`, backgroundColor: hpPct > 45 ? "#27c0a8" : "#ff6b5f" }} />
      </div>

      {leader.skillCooldowns.length > 0 ? (
        <div className="mt-3 grid grid-cols-2 gap-1.5">
          {leader.skillCooldowns.map((cooldown) => (
            <SkillBadge key={cooldown.label} label={cooldown.label} remaining={cooldown.remaining} duration={cooldown.duration} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function SkillBadge({ label, remaining, duration }: { label: string; remaining: number; duration: number }) {
  const locked = remaining < 0;
  const ready = remaining <= 0 && !locked;
  const progress = locked ? 0 : ready ? 100 : Math.max(0, Math.min(100, ((duration - remaining) / Math.max(0.1, duration)) * 100));

  return (
    <div className={`rounded border px-2 py-1.5 text-[11px] ${ready ? "border-[#27c0a8]/60 bg-[#122822]" : locked ? "border-[#303648] bg-[#171923]" : "border-[#f5c84b]/50 bg-[#252315]"}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="truncate font-semibold text-[#f5f7fb]">{label}</span>
        <span className={ready ? "font-bold text-[#27c0a8]" : locked ? "font-semibold text-[#8d98aa]" : "font-bold text-[#f5c84b]"}>
          {locked ? "Lock" : ready ? "Ready" : "Load"}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full bg-[#303648]">
        <div className="h-1.5 rounded-full transition-[width]" style={{ width: `${progress}%`, backgroundColor: ready ? "#27c0a8" : locked ? "#4b5266" : "#f5c84b" }} />
      </div>
    </div>
  );
}

function DamageTeamCard({ team, entries }: { team: number; entries: DamageEntry[] }) {
  const total = entries.reduce((sum, entry) => sum + entry.amount, 0);
  const top = entries[0] ?? null;
  const max = Math.max(1, ...entries.map((entry) => entry.amount));
  const color = teamColor(team);

  return (
    <div className="rounded-md border border-[#303648] bg-[#101116] p-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-bold" style={{ color }}>
          Team {team + 1}
        </span>
        <span className="text-xs font-bold text-[#f5f7fb]">{total.toFixed(0)}</span>
      </div>

      {top ? (
        <div className="mt-2 rounded border border-[#303648] bg-[#191b24] p-2">
          <p className="truncate text-[11px] font-bold text-[#f5f7fb]">{top.reason}</p>
          <p className="mt-0.5 truncate text-[10px] font-semibold" style={{ color }}>
            {top.source}
          </p>
          <p className="mt-1 text-[10px] text-[#a7afc2]">
            Top {top.amount.toFixed(0)} - {total > 0 ? ((top.amount / total) * 100).toFixed(0) : 0}%
          </p>
        </div>
      ) : (
        <p className="mt-2 text-[11px] text-[#8d98aa]">No damage yet.</p>
      )}

      <div className="mt-2 space-y-2">
        {entries.map((entry) => (
          <div key={entry.key}>
            <div className="flex justify-between gap-2 text-[10px]">
              <span className="truncate font-semibold text-[#f5f7fb]">{entry.reason}</span>
              <span className="font-bold text-[#ff6b5f]">{entry.amount.toFixed(0)}</span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-[#303648]">
              <div className="h-1.5 rounded-full" style={{ width: `${Math.max(4, Math.min(100, (entry.amount / max) * 100))}%`, backgroundColor: color }} />
            </div>
            <p className="mt-0.5 truncate text-[10px] text-[#8d98aa]">{entry.source}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

function BallSelect({ label, value, onChange }: { label: string; value: BallKind; onChange: (value: BallKind) => void }) {
  return (
    <label className="block">
      <span className="text-sm text-[#a7afc2]">{label}</span>
      <select
        className="mt-1 w-full rounded-md border border-[#303648] bg-[#101116] px-3 py-2 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value as BallKind)}
      >
        {BALL_ARCHETYPES.map((ball) => (
          <option key={ball.kind} value={ball.kind}>
            {ball.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function SetupPreview({ mapName, plannedBallCount }: { mapName: string; plannedBallCount: number }) {
  return (
    <div className="flex h-full min-h-[520px] items-center justify-center bg-[#101116] p-6 xl:min-h-0">
      <div className="max-w-md text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#27c0a8]">Ready Room</p>
        <h2 className="mt-2 text-2xl font-bold">Press Start to launch physics</h2>
        <p className="mt-3 text-sm text-[#a7afc2]">
          {plannedBallCount} balls queued for {mapName}. The battle scene is not running during setup.
        </p>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-md border border-[#303648] bg-[#191b24] px-3 py-2">
      <p className="text-xs text-[#a7afc2]">{label}</p>
      <p className="text-lg font-bold">{value}</p>
    </div>
  );
}

function Slider({
  label,
  min,
  max,
  step = 1,
  value,
  suffix = "",
  onChange
}: {
  label: string;
  min: number;
  max: number;
  step?: number;
  value: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex justify-between text-sm text-[#a7afc2]">
        <span>{label}</span>
        <span>
          {value}
          {suffix}
        </span>
      </span>
      <input
        className="mt-2 w-full accent-[#f5c84b]"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function getPlannedBallCount(config: SandboxConfig) {
  if (config.battleMode === "duel") {
    return 2;
  }

  if (config.battleMode === "custom") {
    return Object.values(config.roster).reduce((total, count) => total + count, 0);
  }

  return config.ballCount;
}
