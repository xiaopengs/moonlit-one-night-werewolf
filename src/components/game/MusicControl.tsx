import { useEffect, useState } from "react";
import { AudioLines, Pause, Play, Volume1, Volume2, VolumeX } from "lucide-react";
import { audio } from "@/game/audio";

function readAudioState() {
  return { muted: audio.isMuted, volume: audio.currentVolume, playing: audio.isPlaying };
}

function useAudioControls() {
  const [state, setState] = useState(readAudioState);

  useEffect(() => audio.subscribe(() => setState(readAudioState())), []);

  const toggle = async () => {
    const silent = audio.isMuted || audio.currentVolume === 0;
    if (!silent && audio.isPlaying) {
      audio.setMuted(true);
      return;
    }
    if (audio.currentVolume === 0) audio.setVolume(0.42);
    audio.setMuted(false);
    const started = await audio.start();
    if (started) audio.sfx("tap");
  };

  const setVolume = async (volume: number) => {
    audio.setVolume(volume);
    await audio.start();
  };

  return { state, toggle, setVolume };
}

export function MusicControl() {
  const { state, toggle, setVolume } = useAudioControls();
  const silent = state.muted || state.volume === 0;
  const active = state.playing && !silent;
  const label = silent ? "开启氛围音乐" : state.playing ? "静音" : "播放氛围音乐";

  return (
    <div className={`music-control${active ? " is-playing" : ""}`} aria-label="音乐设置">
      <button className="icon-button" type="button" onClick={() => void toggle()} aria-label={label} title={label}>
        {silent ? <VolumeX aria-hidden="true" /> : active ? <Volume2 aria-hidden="true" /> : <Volume1 aria-hidden="true" />}
      </button>
      <input
        aria-label="音乐音量"
        className="volume-slider"
        type="range"
        min="0"
        max="1"
        step="0.05"
        value={state.volume}
        onChange={(event) => void setVolume(Number(event.target.value))}
      />
    </div>
  );
}

export function LobbyAmbience() {
  const { state, toggle } = useAudioControls();
  const silent = state.muted || state.volume === 0;
  const active = state.playing && !silent;
  const status = active ? "轻柔钢琴 · 循环播放" : silent ? "已静音 · 点击恢复月夜钢琴" : "点击播放 · 不盖住发言";

  return (
    <section className={`settings-section ambience-section${active ? " is-playing" : ""}`} aria-label="大厅氛围音乐">
      <div className="ambience-copy">
        <span className="ambience-symbol"><AudioLines aria-hidden="true" /></span>
        <div><strong>月夜氛围音乐</strong><small aria-live="polite">{status}</small></div>
      </div>
      <button className="game-button secondary ambience-toggle" type="button" onClick={() => void toggle()} aria-label={active ? "静音大厅氛围音乐" : "播放大厅氛围音乐"}>
        {active ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}
        {active ? "静音" : "播放"}
      </button>
    </section>
  );
}
