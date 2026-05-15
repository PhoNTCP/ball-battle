"use client";

import { useEffect, useRef, useState } from "react";
import type { BattleStats, SandboxConfig } from "@/game/types";

type RecorderStatus = "idle" | "recording" | "ready" | "unsupported" | "error";

type PhaserAudioBridge = {
  sound?: {
    context?: AudioContext;
    masterVolumeNode?: AudioNode;
  };
};

type BallBattleWindow = Window & {
  __ballBattlePhaserGame?: PhaserAudioBridge;
};

const BASE_OUTPUT_WIDTH = 1080;
const BASE_OUTPUT_HEIGHT = 1920;
const FPS = 60;
const FALLBACK_FPS = 30;

type RecordingQuality = SandboxConfig["recordingQuality"];
type RecordingPreset = { width: number; height: number; bitrate: number; label: string };

const RECORDING_QUALITY_PRESETS: Record<RecordingQuality, RecordingPreset> = {
  "1080p": { width: 1080, height: 1920, bitrate: 9_000_000, label: "1080x1920" },
  "1440p": { width: 1440, height: 2560, bitrate: 18_000_000, label: "1440x2560" }
};

type SaveResponse = {
  ok: boolean;
  fileName?: string;
  path?: string;
  error?: string;
};

export function ShortsRecorderPanel({
  stats,
  battleStarted,
  enabled,
  quality,
  runId
}: {
  stats: BattleStats;
  battleStarted: boolean;
  enabled: boolean;
  quality: RecordingQuality;
  runId: number;
}) {
  const statsRef = useRef(stats);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const frameRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioDestinationRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const audioSourceNodeRef = useRef<AudioNode | null>(null);
  const recordedRunIdRef = useRef<number | null>(null);
  const stopTimeoutRef = useRef<number | null>(null);
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [fileName, setFileName] = useState("");
  const [savedPath, setSavedPath] = useState("");
  const [errorText, setErrorText] = useState("");
  const [audioIncluded, setAudioIncluded] = useState(false);

  useEffect(() => {
    statsRef.current = stats;
  }, [stats]);

  useEffect(() => {
    if (typeof window !== "undefined" && !("MediaRecorder" in window)) {
      setStatus("unsupported");
    }

    return () => {
      stopAnimationLoop();
      cleanupAudioBridge();
      if (stopTimeoutRef.current !== null) {
        window.clearTimeout(stopTimeoutRef.current);
        stopTimeoutRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!enabled) {
      if (recorderRef.current?.state === "recording") {
        stopRecording();
      }
      recordedRunIdRef.current = null;
      setStatus((current) => (current === "recording" ? current : "idle"));
      return;
    }

    if (!battleStarted) {
      if (recorderRef.current?.state === "recording") {
        stopRecording();
      }
      recordedRunIdRef.current = null;
      return;
    }

    if (stats.winner && recorderRef.current?.state === "recording" && stopTimeoutRef.current === null) {
      stopTimeoutRef.current = window.setTimeout(() => {
        stopTimeoutRef.current = null;
        stopRecording();
      }, 1700);
      return;
    }

    if (!stats.winner && recordedRunIdRef.current !== runId && recorderRef.current?.state !== "recording") {
      recordedRunIdRef.current = runId;
      window.setTimeout(() => {
        void startRecording();
      }, 250);
    }
  }, [enabled, battleStarted, stats.winner, quality, runId]);

  const startRecording = async () => {
    if (!("MediaRecorder" in window)) {
      setStatus("unsupported");
      return;
    }

    const sourceCanvas = document.querySelector<HTMLCanvasElement>(".game-canvas canvas");
    if (!sourceCanvas) {
      setStatus("error");
      setErrorText("Start a battle before recording.");
      return;
    }

    setFileName("");
    setSavedPath("");

    const outputCanvas = document.createElement("canvas");
    const preset = RECORDING_QUALITY_PRESETS[quality];
    outputCanvas.width = preset.width;
    outputCanvas.height = preset.height;
    canvasRef.current = outputCanvas;

    const stream = captureCanvasStream(outputCanvas);
    const audioStream = await attachGameAudio();
    setAudioIncluded(Boolean(audioStream));
    audioStream?.getAudioTracks().forEach((track) => stream.addTrack(track));

    const mimeType = getMp4MimeType();
    if (!mimeType) {
      setStatus("error");
      setErrorText("This browser cannot record MP4 directly. Use Safari/Edge with MP4 MediaRecorder support, or add server-side transcoding.");
      stopAnimationLoop();
      cleanupAudioBridge();
      return;
    }

    chunksRef.current = [];
    setErrorText("");

    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: preset.bitrate,
      audioBitsPerSecond: audioStream ? 192_000 : undefined
    });
    recorderRef.current = recorder;

    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };
    recorder.onerror = () => {
      setStatus("error");
      setErrorText("MP4 recorder failed in this browser.");
      stopAnimationLoop();
      cleanupAudioBridge();
    };
    recorder.onstop = () => {
      stopAnimationLoop();
      cleanupAudioBridge();
      const blob = new Blob(chunksRef.current, { type: mimeType });
      void saveRecording(blob, `ball-battle-shorts-${new Date().toISOString().replace(/[:.]/g, "-")}.mp4`);
    };

    startAnimationLoop(sourceCanvas, outputCanvas, preset);
    recorder.start(1000);
    setStatus("recording");
  };

  const saveRecording = async (blob: Blob, name: string) => {
    setStatus("ready");
    setFileName(name);

    const formData = new FormData();
    formData.append("file", blob, name);

    try {
      const response = await fetch("/api/recordings", {
        method: "POST",
        body: formData
      });
      const payload = (await response.json()) as SaveResponse;
      if (!response.ok || !payload.ok || !payload.path) {
        throw new Error(payload.error ?? "Failed to save recording.");
      }
      setSavedPath(payload.path);
    } catch (error) {
      setStatus("error");
      setErrorText(error instanceof Error ? error.message : "Failed to save recording.");
    }
  };

  const stopRecording = () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
    }
  };

  const startAnimationLoop = (sourceCanvas: HTMLCanvasElement, outputCanvas: HTMLCanvasElement, preset: RecordingPreset) => {
    const ctx = outputCanvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const drawFrame = () => {
      drawShortsFrame(ctx, sourceCanvas, statsRef.current, preset);
      frameRef.current = window.requestAnimationFrame(drawFrame);
    };
    drawFrame();
  };

  const stopAnimationLoop = () => {
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  };

  const attachGameAudio = async () => {
    const sound = (window as BallBattleWindow).__ballBattlePhaserGame?.sound;
    if (!sound?.context || !sound.masterVolumeNode || !("createMediaStreamDestination" in sound.context)) {
      return null;
    }

    if (sound.context.state === "suspended") {
      await sound.context.resume();
    }

    const destination = sound.context.createMediaStreamDestination();
    sound.masterVolumeNode.connect(destination);
    audioSourceNodeRef.current = sound.masterVolumeNode;
    audioDestinationRef.current = destination;
    return destination.stream;
  };

  const cleanupAudioBridge = () => {
    if (audioSourceNodeRef.current && audioDestinationRef.current) {
      try {
        audioSourceNodeRef.current.disconnect(audioDestinationRef.current);
      } catch {
        // Already disconnected by Phaser shutdown.
      }
    }
    audioSourceNodeRef.current = null;
    audioDestinationRef.current = null;
  };

  const recording = status === "recording";

  return (
    <div className="mt-5 rounded-md border border-[#303648] bg-[#101116] p-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-[#a7afc2]">Shorts Recorder</h3>
        <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${recording ? "border-[#ff6b5f] text-[#ff6b5f]" : "border-[#303648] text-[#8d98aa]"}`}>
          {recording ? "REC" : enabled ? "AUTO" : "OFF"}
        </span>
      </div>

      <p className="mt-2 text-[11px] leading-relaxed text-[#8d98aa]">
        Toggle Save Shorts video before Start. Records only the Phaser canvas plus rendered telemetry HUD.
      </p>
      <p className="mt-1 text-[11px] text-[#8d98aa]">Output: MP4 {RECORDING_QUALITY_PRESETS[quality].label}, saved to project `recordings/`.</p>
      <p className="mt-1 text-[11px] text-[#8d98aa]">Audio: {recording ? (audioIncluded ? "game audio included" : "video only") : "auto if WebAudio is available"}</p>

      {savedPath ? <p className="mt-2 rounded border border-[#27c0a8]/60 bg-[#122822] px-2 py-1.5 text-[11px] font-bold text-[#27c0a8]">Saved: {savedPath}</p> : null}
      {fileName && !savedPath && status === "ready" ? <p className="mt-2 text-[11px] text-[#f5c84b]">Saving {fileName}...</p> : null}

      {status === "unsupported" ? <p className="mt-2 text-[11px] text-[#ff6b5f]">MediaRecorder is not supported in this browser.</p> : null}
      {errorText ? <p className="mt-2 text-[11px] text-[#ff6b5f]">{errorText}</p> : null}
    </div>
  );
}

function captureCanvasStream(canvas: HTMLCanvasElement) {
  try {
    return canvas.captureStream(FPS);
  } catch {
    return canvas.captureStream(FALLBACK_FPS);
  }
}

function drawShortsFrame(ctx: CanvasRenderingContext2D, sourceCanvas: HTMLCanvasElement, stats: BattleStats, preset: RecordingPreset) {
  const scale = preset.width / BASE_OUTPUT_WIDTH;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#101116";
  ctx.fillRect(0, 0, BASE_OUTPUT_WIDTH, BASE_OUTPUT_HEIGHT);
  drawGameArea(ctx, sourceCanvas);
  drawTopHud(ctx, stats);
  drawTelemetry(ctx, stats);
}

function drawGameArea(ctx: CanvasRenderingContext2D, sourceCanvas: HTMLCanvasElement) {
  const area = { x: 0, y: 0, width: BASE_OUTPUT_WIDTH, height: 1450 };
  const sourceRatio = sourceCanvas.width / Math.max(1, sourceCanvas.height);
  const targetRatio = area.width / area.height;
  let sx = 0;
  let sy = 0;
  let sw = sourceCanvas.width;
  let sh = sourceCanvas.height;

  if (sourceRatio > targetRatio) {
    sw = sourceCanvas.height * targetRatio;
    sx = (sourceCanvas.width - sw) / 2;
  } else {
    sh = sourceCanvas.width / targetRatio;
    sy = (sourceCanvas.height - sh) / 2;
  }

  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, area.x, area.y, area.width, area.height);
  const gradient = ctx.createLinearGradient(0, 0, 0, 210);
  gradient.addColorStop(0, "rgba(16,17,22,0.82)");
  gradient.addColorStop(1, "rgba(16,17,22,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, BASE_OUTPUT_WIDTH, 210);
}

function drawTopHud(ctx: CanvasRenderingContext2D, stats: BattleStats) {
  drawPill(ctx, 44, 36, 210, 64, "TIME", `${stats.elapsedSeconds.toFixed(0)}s`, "#f5c84b");
  drawPill(ctx, 278, 36, 210, 64, "ALIVE", `${stats.alive}`, "#27c0a8");
  drawPill(ctx, 512, 36, 250, 64, "LEAD", stats.leadingTeam === null ? "-" : `T${stats.leadingTeam + 1}`, "#4d8dff");

  if (stats.winner) {
    ctx.fillStyle = "rgba(16,17,22,0.82)";
    roundRect(ctx, 160, 650, 760, 168, 12);
    ctx.fill();
    ctx.strokeStyle = "#f5c84b";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.fillStyle = "#f5c84b";
    ctx.font = "700 56px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(stats.winner, BASE_OUTPUT_WIDTH / 2, 734, 700);
  }
}

function drawTelemetry(ctx: CanvasRenderingContext2D, stats: BattleStats) {
  const y = 1484;
  ctx.fillStyle = "#191b24";
  ctx.fillRect(0, 1450, BASE_OUTPUT_WIDTH, BASE_OUTPUT_HEIGHT - 1450);
  ctx.strokeStyle = "#303648";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 1450);
  ctx.lineTo(BASE_OUTPUT_WIDTH, 1450);
  ctx.stroke();

  ctx.fillStyle = "#f5f7fb";
  ctx.font = "700 36px Arial";
  ctx.textAlign = "left";
  ctx.fillText("Battle Telemetry", 44, y);

  const leaders = stats.leaders.slice(0, 3);
  leaders.forEach((leader, index) => {
    const cardY = 1520 + index * 112;
    const color = teamColor(leader.team);
    ctx.fillStyle = "#101116";
    roundRect(ctx, 44, cardY, 992, 88, 8);
    ctx.fill();
    ctx.strokeStyle = "#303648";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = "700 26px Arial";
    ctx.fillText(`T${leader.team + 1}`, 72, cardY + 34);
    ctx.fillStyle = "#f5f7fb";
    ctx.fillText(leader.name, 132, cardY + 34, 360);
    ctx.fillStyle = "#a7afc2";
    ctx.font = "700 20px Arial";
    ctx.fillText(`Kills ${leader.kills}   Damage ${leader.damageDealt.toFixed(0)}`, 132, cardY + 64, 420);

    const hpPct = Math.max(0, Math.min(1, leader.hp / 100));
    ctx.fillStyle = "#303648";
    roundRect(ctx, 590, cardY + 30, 390, 18, 9);
    ctx.fill();
    ctx.fillStyle = hpPct > 0.45 ? "#27c0a8" : "#ff6b5f";
    roundRect(ctx, 590, cardY + 30, 390 * hpPct, 18, 9);
    ctx.fill();
    ctx.fillStyle = "#f5f7fb";
    ctx.font = "700 20px Arial";
    ctx.textAlign = "right";
    ctx.fillText(`${Math.ceil(leader.currentHp)} / ${Math.ceil(leader.maxHp)}`, 980, cardY + 70);
    ctx.textAlign = "left";
  });

  const topDamage = stats.damageSummary[0];
  ctx.fillStyle = "#101116";
  roundRect(ctx, 44, 1868, 992, 36, 8);
  ctx.fill();
  ctx.fillStyle = "#a7afc2";
  ctx.font = "700 18px Arial";
  ctx.fillText(topDamage ? `Top damage: ${topDamage.source} - ${topDamage.reason} ${topDamage.amount.toFixed(0)}` : "Top damage: waiting for combat", 66, 1892, 948);
}

function drawPill(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, label: string, value: string, color: string) {
  ctx.fillStyle = "rgba(16,17,22,0.72)";
  roundRect(ctx, x, y, width, height, 8);
  ctx.fill();
  ctx.strokeStyle = "#303648";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#a7afc2";
  ctx.font = "700 15px Arial";
  ctx.textAlign = "left";
  ctx.fillText(label, x + 18, y + 23);
  ctx.fillStyle = color;
  ctx.font = "700 29px Arial";
  ctx.fillText(value, x + 18, y + 53, width - 36);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function teamColor(team: number) {
  return ["#4d8dff", "#ff6b5f", "#27c0a8", "#f5c84b", "#b277ff", "#ff8a3d"][team % 6];
}

function getMp4MimeType() {
  const candidates = [
    "video/mp4;codecs=h264,aac",
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4"
  ];

  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}
