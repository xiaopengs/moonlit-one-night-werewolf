import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomView } from "@contracts/game";
import { audio } from "./audio";
import { voiceCueFor, type VoiceCue } from "./voice";

export type VoiceStatus = "off" | "waiting" | "playing" | "paused" | "ended" | "error";
const VOICE_VOLUME = 0.9;
export const VOICE_GAP_SECONDS = 5;

export function useVoiceJudge(view: RoomView | null) {
  const cue = view ? voiceCueFor(view) : null;
  const cueRef = useRef<VoiceCue | null>(cue);
  cueRef.current = cue;
  const mediaRef = useRef<HTMLAudioElement | null>(null);
  const enabledRef = useRef(false);
  const statusRef = useRef<VoiceStatus>("off");
  const requestRef = useRef(0);
  const switchingRef = useRef(false);
  const lastCueRef = useRef<string | null>(null);
  const gapTimeoutRef = useRef<number | null>(null);
  const countdownIntervalRef = useRef<number | null>(null);
  const [status, setStatus] = useState<VoiceStatus>("off");
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [error, setError] = useState("");

  const updateStatus = useCallback((next: VoiceStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const clearGap = useCallback(() => {
    if (gapTimeoutRef.current !== null) {
      window.clearTimeout(gapTimeoutRef.current);
      gapTimeoutRef.current = null;
    }
    if (countdownIntervalRef.current !== null) {
      window.clearInterval(countdownIntervalRef.current);
      countdownIntervalRef.current = null;
    }
    setWaitSeconds(0);
  }, []);

  const playbackError = useCallback((cause: unknown) => {
    clearGap();
    const name = cause instanceof DOMException ? cause.name : "";
    setError(name === "NotAllowedError"
      ? "浏览器暂停了自动播报，请点击继续语音主持。"
      : "语音暂时加载失败，请检查网络后点击重试。");
    updateStatus("error");
    audio.setNarrationActive(false);
  }, [clearGap, updateStatus]);

  useEffect(() => {
    const media = new Audio();
    media.preload = "auto";
    media.volume = VOICE_VOLUME;
    mediaRef.current = media;

    const onPlay = () => {
      setError("");
      audio.setNarrationActive(true);
      if (statusRef.current !== "waiting") updateStatus("playing");
    };
    let interruptionRecovery: Promise<void> | null = null;
    const onPause = () => {
      if (statusRef.current !== "waiting") audio.setNarrationActive(false);
      const unexpectedlyPaused = !switchingRef.current &&
        enabledRef.current &&
        !media.ended &&
        statusRef.current === "playing";
      if (unexpectedlyPaused) {
        // 页面手势或系统音频会话可能打断播放；自动续播，不重置当前语音位置。
        if (!interruptionRecovery) {
          interruptionRecovery = media.play().catch(() => {
            if (enabledRef.current && statusRef.current === "playing") {
              setError("播放被浏览器中断，请点击继续语音主持。");
              updateStatus("paused");
            }
          }).finally(() => {
            interruptionRecovery = null;
          });
        }
        return;
      }
      if (
        !switchingRef.current &&
        enabledRef.current &&
        !media.ended &&
        statusRef.current !== "waiting" &&
        statusRef.current !== "error" &&
        statusRef.current !== "paused"
      ) {
        updateStatus("paused");
      }
    };
    const onEnded = () => {
      if (statusRef.current === "waiting") return;
      audio.setNarrationActive(false);
      updateStatus("ended");
    };
    const onError = () => {
      if (enabledRef.current && media.error) playbackError(new Error("voice media error"));
    };
    media.addEventListener("play", onPlay);
    media.addEventListener("pause", onPause);
    media.addEventListener("ended", onEnded);
    media.addEventListener("error", onError);

    return () => {
      enabledRef.current = false;
      requestRef.current += 1;
      clearGap();
      media.pause();
      media.removeAttribute("src");
      media.load();
      mediaRef.current = null;
      audio.setNarrationActive(false);
      media.removeEventListener("play", onPlay);
      media.removeEventListener("pause", onPause);
      media.removeEventListener("ended", onEnded);
      media.removeEventListener("error", onError);
    };
  }, [clearGap, playbackError, updateStatus]);

  const playCue = useCallback(async (next: VoiceCue) => {
    const media = mediaRef.current;
    if (!media) {
      playbackError(new Error("voice is not ready"));
      return;
    }
    clearGap();
    enabledRef.current = true;
    const request = ++requestRef.current;
    switchingRef.current = true;
    try {
      if (media.getAttribute("src") !== next.src) {
        media.src = next.src;
        media.load();
      } else {
        media.currentTime = 0;
      }
      media.volume = VOICE_VOLUME;
      setError("");
      updateStatus("playing");
      await media.play();
    } catch (cause) {
      if (request === requestRef.current && (cause instanceof DOMException ? cause.name : "") !== "AbortError") {
        playbackError(cause);
      }
    } finally {
      if (request === requestRef.current) switchingRef.current = false;
    }
  }, [clearGap, playbackError, updateStatus]);

  const resume = useCallback(async () => {
    const media = mediaRef.current;
    const current = cueRef.current;
    if (!media || !current) return;
    clearGap();
    enabledRef.current = true;
    const request = ++requestRef.current;
    try {
      setError("");
      await media.play();
    } catch (cause) {
      if (request === requestRef.current) playbackError(cause);
    }
  }, [clearGap, playbackError]);

  const speakCountdown = useCallback(async (remaining: number, request: number, cueId: string) => {
    const media = mediaRef.current;
    const seconds = Math.max(1, Math.min(5, Math.round(remaining)));
    if (!media || request !== requestRef.current || cueRef.current?.id !== cueId || statusRef.current !== "waiting") return;
    switchingRef.current = true;
    try {
      const src = `/voice/countdown-${seconds}.mp3`;
      if (media.getAttribute("src") !== src) {
        media.src = src;
        media.load();
      } else {
        media.currentTime = 0;
      }
      media.volume = 1;
      await media.play();
    } catch (cause) {
      if (request === requestRef.current && (cause instanceof DOMException ? cause.name : "") !== "AbortError") {
        playbackError(cause);
      }
    } finally {
      if (request === requestRef.current) switchingRef.current = false;
    }
  }, [playbackError]);

  const scheduleGap = useCallback((next: VoiceCue) => {
    const media = mediaRef.current;
    if (!media) return;
    clearGap();
    enabledRef.current = true;
    const request = ++requestRef.current;
    updateStatus("waiting");
    audio.setNarrationActive(true);
    media.pause();
    setError("");
    setWaitSeconds(VOICE_GAP_SECONDS);
    audio.countdownTick(VOICE_GAP_SECONDS);
    void speakCountdown(VOICE_GAP_SECONDS, request, next.id);

    const deadline = Date.now() + VOICE_GAP_SECONDS * 1000;
    let lastTick = VOICE_GAP_SECONDS;
    countdownIntervalRef.current = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setWaitSeconds(remaining);
      if (remaining > 0 && remaining < lastTick) {
        lastTick = remaining;
        audio.countdownTick(remaining);
        void speakCountdown(remaining, request, next.id);
      }
    }, 250);
    gapTimeoutRef.current = window.setTimeout(() => {
      const current = cueRef.current;
      if (!enabledRef.current || request !== requestRef.current || current?.id !== next.id) {
        clearGap();
        return;
      }
      void playCue(current);
    }, VOICE_GAP_SECONDS * 1000);
  }, [clearGap, playCue, speakCountdown, updateStatus]);

  useEffect(() => {
    const currentId = cue?.id ?? null;
    if (lastCueRef.current === currentId) return;
    lastCueRef.current = currentId;
    const media = mediaRef.current;

    if (!cue || !view) {
      clearGap();
      enabledRef.current = false;
      requestRef.current += 1;
      media?.pause();
      updateStatus("off");
      setError("");
      return;
    }
    if (!enabledRef.current || !media) return;

    if (statusRef.current === "paused") {
      clearGap();
      requestRef.current += 1;
      switchingRef.current = true;
      media.src = cue.src;
      media.load();
      switchingRef.current = false;
      updateStatus("paused");
      return;
    }
    scheduleGap(cue);
  }, [cue, view, clearGap, scheduleGap, updateStatus]);

  const toggle = useCallback(async () => {
    const current = cueRef.current;
    const media = mediaRef.current;
    if (!current || !media) return;
    void audio.start();
    if (statusRef.current === "playing") {
      enabledRef.current = true;
      requestRef.current += 1;
      updateStatus("paused");
      media.pause();
      audio.setNarrationActive(false);
      return;
    }
    if (statusRef.current === "waiting") {
      await playCue(current);
      return;
    }
    if (statusRef.current === "paused" && media.getAttribute("src") === current.src && !media.ended) {
      await resume();
      return;
    }
    await playCue(current);
  }, [playCue, resume, updateStatus]);

  const replay = useCallback(async () => {
    void audio.start();
    if (cueRef.current) await playCue(cueRef.current);
  }, [playCue]);

  return { cue, status, waitSeconds, error, toggle, replay };
}

export type VoiceJudgeController = ReturnType<typeof useVoiceJudge>;
