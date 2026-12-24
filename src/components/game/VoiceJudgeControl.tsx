import { AudioLines, Mic2, Pause, Play, RotateCcw } from "lucide-react";
import type { VoiceJudgeController } from "@/game/useVoiceJudge";

function buttonLabel(status: VoiceJudgeController["status"], waitSeconds: number) {
  if (status === "waiting") return waitSeconds > 0 ? `${waitSeconds} 秒后播报，人声倒计时中，点击立即播放` : "正在准备语音主持";
  if (status === "playing") return "暂停语音主持";
  if (status === "paused") return "继续语音主持";
  if (status === "ended") return "重播语音主持";
  if (status === "error") return "重试语音主持";
  return "播放语音主持";
}

function actionLabel(status: VoiceJudgeController["status"]) {
  if (status === "playing") return "暂停";
  if (status === "paused") return "继续";
  if (status === "waiting") return "立即播放";
  if (status === "ended") return "重播";
  if (status === "error") return "重试";
  return "播放";
}

export function VoiceJudgeControl({ voice }: { voice: VoiceJudgeController }) {
  const label = buttonLabel(voice.status, voice.waitSeconds);
  return (
    <button
      className={`icon-button voice-judge-control is-${voice.status}`}
      type="button"
      onClick={() => void voice.toggle()}
      disabled={!voice.cue}
      aria-label={label}
      title={`${label}（本设备）`}
    >
      {voice.status === "playing" ? <Pause aria-hidden="true" /> : voice.status === "waiting" ? <span className="voice-judge-countdown" aria-hidden="true">{voice.waitSeconds || "…"}</span> : voice.status === "ended" ? <RotateCcw aria-hidden="true" /> : <Mic2 aria-hidden="true" />}
    </button>
  );
}

export function LobbyVoiceJudge({ voice }: { voice: VoiceJudgeController }) {
  const status = voice.error || ({
    off: "点击播放 · 后续换段前等待 5 秒",
    waiting: voice.waitSeconds > 0 ? `${voice.waitSeconds} 秒后播报 · ${voice.cue?.title ?? "语音主持"}` : `正在准备 · ${voice.cue?.title ?? "语音主持"}`,
    playing: `正在播报 · ${voice.cue?.title ?? "语音主持"}`,
    paused: "已暂停 · 点击继续当前阶段",
    ended: "本段已播完 · 下阶段等待 5 秒",
    error: "播放失败 · 点击重试",
  } as const)[voice.status];

  return (
    <section className={`settings-section voice-judge-section is-${voice.status}`} aria-label="语音法官">
      <div className="voice-judge-copy">
        <span className="voice-judge-symbol"><AudioLines aria-hidden="true" /></span>
        <div><strong>语音法官</strong><small aria-live="polite">{status}</small></div>
      </div>
      <div className="voice-judge-actions">
        <button className="game-button secondary voice-judge-toggle" type="button" onClick={() => void voice.toggle()} disabled={!voice.cue} aria-label={buttonLabel(voice.status, voice.waitSeconds)}>
          {voice.status === "playing" ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
          {actionLabel(voice.status)}
        </button>
        <button className="icon-button voice-replay-button" type="button" onClick={() => void voice.replay()} disabled={!voice.cue} aria-label="从头重播主持语音" title="从头重播主持语音">
          <RotateCcw aria-hidden="true" />
        </button>
      </div>
      <p className="voice-judge-note">自动换段等待 5 秒，中文人声依次播报“五、四、三、二、一”并配轻提示音；可立即播放。本设备独立播报，围坐游玩时一台设备开启即可。</p>
    </section>
  );
}
