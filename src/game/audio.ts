import type { Phase } from "@contracts/game";

type Sfx = "tap" | "card" | "night" | "vote" | "win";
type AudioListener = () => void;

const DEFAULT_VOLUME = 0.42;
const SILENCE = 0.0001;
const MUSIC_URL = "/audio/moonlit-piano.mp3";
const MUSIC_BASE_VOLUME = 0.62;
const PHASE_MUSIC_LEVEL: Record<Phase, number> = {
  lobby: 0.9,
  reveal: 0.72,
  night: 0.64,
  discussion: 0.78,
  voting: 0.72,
  results: 0.85,
};

function storedVolume() {
  const raw = localStorage.getItem("moonlit-volume");
  if (raw === null) return DEFAULT_VOLUME;
  const value = Number(raw);
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : DEFAULT_VOLUME;
}

class MoonlitAudio {
  private context?: AudioContext;
  private master?: GainNode;
  private musicElement?: HTMLAudioElement;
  private playbackRequested = false;
  private musicPlayPromise: Promise<void> | null = null;
  private narrationActive = false;
  private phase: Phase = "lobby";
  private muted = localStorage.getItem("moonlit-muted") === "true";
  private volume = storedVolume();
  private listeners = new Set<AudioListener>();

  get isMuted() {
    return this.muted;
  }

  get currentVolume() {
    return this.volume;
  }

  get isPlaying() {
    return this.playbackRequested && !this.muted && this.volume > 0 && Boolean(
      this.musicElement && !this.musicElement.paused && !this.musicElement.ended,
    );
  }

  private shouldPlayMusic() {
    return this.playbackRequested && !this.muted && this.volume > 0;
  }

  private recoverMusicPlayback() {
    // 浏览器的手势、音频会话切换可能暂停媒体；这与用户主动静音分开处理。
    queueMicrotask(() => {
      const music = this.musicElement;
      if (!music?.paused || !this.shouldPlayMusic()) return;
      void this.syncMusicPlayback().catch(() => this.emit());
    });
  }

  subscribe(listener: AudioListener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    this.listeners.forEach((listener) => listener());
  }

  async start() {
    this.playbackRequested = true;
    try {
      if (!this.context) this.build();
      if (!this.musicElement) this.buildMusic();
      if (this.context && this.context.state !== "running") await this.context.resume();
      this.applyMaster();
      await this.syncMusicPlayback();
      this.emit();
      return this.isPlaying;
    } catch {
      this.emit();
      return false;
    }
  }

  private build() {
    const AudioContextClass = window.AudioContext;
    if (!AudioContextClass) return;
    const context = new AudioContextClass();
    const master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    this.context = context;
    this.master = master;
    this.applyMaster();

    context.onstatechange = () => {
      // 钢琴使用独立的 HTMLAudioElement，操作音效挂起不应连带暂停音乐。
      if (context.state === "running") this.recoverMusicPlayback();
      this.emit();
    };
  }

  private buildMusic() {
    const music = new Audio(MUSIC_URL);
    music.loop = true;
    music.preload = "auto";
    music.setAttribute("playsinline", "");
    music.addEventListener("play", () => this.emit());
    music.addEventListener("pause", () => {
      this.emit();
      if (this.shouldPlayMusic()) this.recoverMusicPlayback();
    });
    music.addEventListener("error", () => this.emit());
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") this.recoverMusicPlayback();
    });
    window.addEventListener("pageshow", () => this.recoverMusicPlayback());
    this.musicElement = music;
    this.applyMusicVolume();
  }

  private applyMaster() {
    if (!this.context || !this.master) return;
    const target = this.muted ? 0 : this.volume;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setTargetAtTime(target, this.context.currentTime, 0.08);
  }

  private applyMusicVolume() {
    if (!this.musicElement) return;
    const narrationDuck = this.narrationActive ? 0.18 : 1;
    this.musicElement.volume = this.muted
      ? 0
      : Math.min(1, this.volume * MUSIC_BASE_VOLUME * PHASE_MUSIC_LEVEL[this.phase] * narrationDuck);
  }

  private async syncMusicPlayback() {
    const music = this.musicElement;
    if (!music) return;
    this.applyMusicVolume();
    if (!this.shouldPlayMusic()) {
      music.pause();
      return;
    }
    if (!music.paused) return;
    if (!this.musicPlayPromise) {
      const request = music.play();
      this.musicPlayPromise = request;
      const clearRequest = () => {
        if (this.musicPlayPromise === request) this.musicPlayPromise = null;
      };
      void request.then(clearRequest, clearRequest);
    }
    await this.musicPlayPromise;
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    localStorage.setItem("moonlit-muted", String(muted));
    this.applyMaster();
    if (muted) this.musicElement?.pause();
    else void this.syncMusicPlayback();
    this.emit();
  }

  setVolume(volume: number) {
    this.volume = Number.isFinite(volume) ? Math.max(0, Math.min(1, volume)) : DEFAULT_VOLUME;
    localStorage.setItem("moonlit-volume", String(this.volume));
    if (this.volume > 0 && this.muted) {
      this.muted = false;
      localStorage.setItem("moonlit-muted", "false");
    }
    this.applyMaster();
    if (this.volume === 0) this.musicElement?.pause();
    else void this.syncMusicPlayback();
    this.emit();
  }

  setNarrationActive(active: boolean) {
    if (this.narrationActive === active) return;
    this.narrationActive = active;
    this.applyMusicVolume();
  }

  setPhase(phase: Phase) {
    this.phase = phase;
    this.applyMusicVolume();
  }

  countdownTick(remaining: number) {
    if (!this.context || this.context.state !== "running") return;
    const seconds = Math.max(1, Math.min(5, Math.round(remaining)));
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(seconds === 1 ? 880 : 660, now);
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(SILENCE, now + 0.16);
    oscillator.connect(gain);
    // 倒计时属于语音法官，不随背景音乐一起静音。
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.18);
  }

  sfx(type: Sfx) {
    if (!this.context || !this.master || this.muted || this.volume === 0 || this.context.state !== "running") return;
    const settings: Record<Sfx, [number, number, number, OscillatorType]> = {
      tap: [330, 0.06, 0.035, "sine"],
      card: [196, 0.28, 0.06, "triangle"],
      night: [110, 0.7, 0.07, "sine"],
      vote: [146.83, 0.34, 0.075, "triangle"],
      win: [523.25, 0.75, 0.07, "sine"],
    };
    const [frequency, duration, level, wave] = settings[type];
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);
    if (type === "win") oscillator.frequency.exponentialRampToValueAtTime(frequency * 1.5, now + duration);
    if (type === "night") oscillator.frequency.exponentialRampToValueAtTime(73.42, now + duration);
    gain.gain.setValueAtTime(level, now);
    gain.gain.exponentialRampToValueAtTime(SILENCE, now + duration);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }
}

export const audio = new MoonlitAudio();
