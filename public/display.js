const videoA = document.querySelector("#video");
const videoAlt = document.querySelector("#video-alt");
const videoDecks = [videoA, videoAlt].filter(Boolean);
let activeDeckIndex = 0;
let video = videoDecks[0];
const bgmAudio = document.querySelector("#bgm-audio");
const bgmAudioAlt = document.querySelector("#bgm-audio-alt");
const bgmDecks = [bgmAudio, bgmAudioAlt].filter(Boolean);
const idle = document.querySelector("#idle");
const idleBackdrop = document.querySelector("#idle-backdrop");
const idleBgImg = document.querySelector("#idle-bg-img");
const idleBgVideo = document.querySelector("#idle-bg-video");
const idleClock = document.querySelector("#idle-clock");
const idleDate = document.querySelector("#idle-date");
const idleKicker = document.querySelector("#idle-kicker");
const idleNotes = document.querySelector("#idle-notes");
const idleQueue = document.querySelector("#idle-queue");
const idleBgm = document.querySelector("#idle-bgm");
const idleBgmTitle = document.querySelector("#idle-bgm-title");
const idleBgmBackdrop = document.querySelector("#idle-bgm-backdrop");
const idleBgmShowcase = document.querySelector("#idle-bgm-showcase");
const idleBgmCover = document.querySelector("#idle-bgm-cover");
const tvClock = document.querySelector("#tv-clock");
const screenDock = document.querySelector("#screen-dock");
const dockNowNum = document.querySelector("#dock-now-num");
const dockNowTable = document.querySelector("#dock-now-table");
const dockNowTitle = document.querySelector("#dock-now-title");
const dockNextZone = document.querySelector("#dock-next-zone");
const dockNextKicker = document.querySelector("#dock-next-kicker");
const screenProgress = document.querySelector("#screen-progress");
const progressBar = document.querySelector("#screen-progress-bar");
const unlock = document.querySelector("#unlock");
const unlockButton = document.querySelector("#unlock-button");
const screenPause = document.querySelector("#screen-pause");
const screenBell = document.querySelector("#screen-bell");
const screenBellNumber = document.querySelector("#screen-bell-number");
const screenBellLabel = document.querySelector("#screen-bell-label");
const screenBellMsg = document.querySelector("#screen-bell-msg");
const screenTickerViewport = document.querySelector("#screen-ticker-viewport");
const screenTickerTrack = document.querySelector("#screen-ticker-track");
const screenSearch = document.querySelector("#screen-search");
const screenSearchQuery = document.querySelector("#screen-search-query");
const screenSearchPitch = document.querySelector("#screen-search-pitch");
const screenSearchList = document.querySelector("#screen-search-list");
const screenIntro = document.querySelector("#screen-intro");
const introBackdrop = document.querySelector("#intro-backdrop");
const introBgImg = document.querySelector("#intro-bg-img");
const introBgVideo = document.querySelector("#intro-bg-video");
const introKicker = document.querySelector("#intro-kicker");
const introTicket = document.querySelector("#intro-ticket");
const introCallout = document.querySelector("#intro-callout");
const introTicketNum = document.querySelector("#intro-ticket-num");
const introTicketLabel = document.querySelector("#intro-ticket-label");
const introRingWrap = document.querySelector("#intro-ring-wrap");
const introRingFg = document.querySelector("#intro-ring-fg");
const introNum = document.querySelector("#intro-num");
const introTitle = document.querySelector("#intro-title");
const introSub = document.querySelector("#intro-sub");
const stageLoading = document.querySelector("#stage-loading");
const stageLoadingThumb = document.querySelector("#stage-loading-thumb");
const stageLoadingTitle = document.querySelector("#stage-loading-title");
const stageLoadingMeta = document.querySelector("#stage-loading-meta");
const displayGate = document.querySelector("#display-gate");
const displayLicenseView = document.querySelector("#display-license-view");
const displayLoginView = document.querySelector("#display-login-view");
const displayDeviceId = document.querySelector("#display-device-id");
const displayLoginForm = document.querySelector("#display-login-form");
const displayCodeInput = document.querySelector("#display-code-input");
const displayLoginError = document.querySelector("#display-login-error");
const displayLoginSubmit = document.querySelector("#display-login-submit");

const DOCK_INTRO_MS = 10000;
const DOCK_QUEUE_MS = 8000;
const DOCK_ENDING_SEC = 25;
const BELL_CARD_MS = 6000;
const IDLE_DELAY_MS = 900;
const PROGRESS_MS = 2000;
const PRELOAD_LOCAL_AHEAD_SEC = 20;
const PRELOAD_STREAM_AHEAD_SEC = 8;

const VIDEO_FADE_IN_MS = 900;
const VIDEO_RESUME_FADE_MS = 450;
const VIDEO_PAUSE_FADE_MS = 380;
const VIDEO_SKIP_FADE_MS = 750;
const VIDEO_END_FADE_SEC = 3.0;

const BGM_CROSSFADE_NATURAL_SEC = 3.2;
const BGM_CROSSFADE_NATURAL_MS = 3000;
const BGM_CROSSFADE_SWITCH_MS = 1400;
const BGM_FADE_IN_IDLE_MS = 1800;
const BGM_FADE_OUT_KARAOKE_MS = 1500;
const BGM_TOGGLE_FADE_MS = 650;
const NAV_LOW_MEM_DISPLAY =
  typeof navigator !== "undefined" &&
  Number(navigator.deviceMemory || 0) > 0 &&
  Number(navigator.deviceMemory) <= 4;
function isLowMemDisplay() {
  return Boolean(state?.settings?.lowMemHost || state?.displayPrefs?.lowMemHost || NAV_LOW_MEM_DISPLAY);
}
function getHlsBufferLimits(isStandby = false) {
  const low = isLowMemDisplay();
  if (isStandby) {
    return {
      backBufferLength: 2,
      maxBufferLength: low ? 4 : 6,
      maxMaxBufferLength: low ? 6 : 10,
      maxBufferSize: low ? 8 * 1024 * 1024 : 12 * 1024 * 1024,
    };
  }
  return {
    backBufferLength: low ? 2 : 4,
    maxBufferLength: low ? 8 : 14,
    maxMaxBufferLength: low ? 12 : 22,
    maxBufferSize: low ? 12 * 1024 * 1024 : 24 * 1024 * 1024,
  };
}
let autoUnlockedOnBoot = false;
let songsPlayedSinceLoad = 0;
let hygieneReloadScheduled = false;
const LOW_MEM_IDLE_RELOAD_SONGS = 8;
const LOW_MEM_BUSY_RELOAD_SONGS = 12;
const STD_IDLE_RELOAD_SONGS = 25;
if (typeof document !== "undefined" && document.documentElement) {
  document.documentElement.dataset.lowMem = NAV_LOW_MEM_DISPLAY ? "1" : "0";
}
const displayId = typeof crypto !== "undefined" && crypto.randomUUID
  ? crypto.randomUUID()
  : `disp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

let state = null;
let unlocked = true;
let lastReportedBlocked = null;
let currentKey = null;
let resumeAt = 0;
let playAfterSeek = false;
let appliedSeekId = 0;
let endedKey = null;
let errorKey = null;
let decodeRetryKey = null;
let currentLoadStartedAt = 0;
let currentStartupFallbackDone = false;
let events = null;
let wakeLock = null;
let idleTimer = null;
let bellHideTimer = null;
let dockTimer = null;
let dockRevealUntil = 0;
let lastProgressSentAt = 0;
let audioCtx = null;
let audioSuspendTimer = null;
let lastChimedTicketId = null;
let endingChimedKey = null;
let lastTickerKey = "";
let lastQueueSignature = "";

const mediaFades = new WeakMap();
let videoNeedsFadeIn = false;
let videoPauseFading = false;
let videoTransitioning = false;
let videoTailFading = false;
let seekBuffering = false;
let seekBufferingTarget = 0;
let seekRestoreTimer = null;
let firstFrameKey = "";
let stageLoadingHideRaf = 0;
let activeHls = null;
let activeHlsFallbackMediaUrl = "";
let mediaFallbackGuardUntil = 0;
let loadingMetaKey = "";
let lastPreloadCheckAt = 0;
let lastWatchdogTime = -1;
let lastWatchdogMovedAt = 0;
let stallRecoveryCount = 0;
let lastStallRecoveryAt = 0;
const deckRuntime = new WeakMap();

function resetPlaybackWatchdog() {
  lastWatchdogTime = -1;
  lastWatchdogMovedAt = 0;
  stallRecoveryCount = 0;
  lastStallRecoveryAt = 0;
}

function isCrossfadeEnabled() {
  return state?.displayPrefs?.crossfadeEnabled !== false;
}

function getLoudnessFactor(loudnessDb) {
  if (loudnessDb === null || loudnessDb === undefined || loudnessDb === "") return 1;
  const raw = Number(loudnessDb);
  if (!Number.isFinite(raw) || raw <= 0.25) return 1;
  return Math.max(0.2, Math.min(1, Math.pow(10, Math.max(-14, -raw) / 20)));
}

let lockedVideoLoudnessDb = null;
let lockedBgmLoudnessDb = null;

function getVideoSettingVolume(playback = state?.playback, current = state?.current) {
  const volume = Number(playback?.volume);
  const base = Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) / 100 : 1;
  const db = currentKey && current && getCurrentKeyFor(current) === currentKey
    ? lockedVideoLoudnessDb
    : current?.loudnessDb;
  return base * getLoudnessFactor(db);
}

function getBgmSettingVolume(bgm = state?.bgm) {
  const volume = Number(bgm?.volume);
  const base = Number.isFinite(volume) ? Math.max(0.1, Math.min(1, volume / 100)) : 0.35;
  const db = appliedBgmTrackId && bgm?.playingTrack?.id === appliedBgmTrackId
    ? lockedBgmLoudnessDb
    : bgm?.playingTrack?.loudnessDb;
  return base * getLoudnessFactor(db);
}

function cancelMediaFade(el) {
  if (!el) return;
  const active = mediaFades.get(el);
  if (active?.timer) clearInterval(active.timer);
  mediaFades.delete(el);
}

function fadeMediaVolume(el, targetVol, durationMs, { onDone } = {}) {
  if (!el) {
    onDone?.();
    return;
  }
  cancelMediaFade(el);
  const safeTarget = Math.max(0, Math.min(1, Number(targetVol) || 0));
  const startVol = Math.max(0, Math.min(1, Number(el.volume) || 0));
  if (!isCrossfadeEnabled() || durationMs <= 20 || Math.abs(startVol - safeTarget) < 0.01) {
    el.volume = safeTarget;
    onDone?.();
    return;
  }
  const startedAt = performance.now();
  const stateFade = {
    targetVol: safeTarget,
    timer: null,
  };
  stateFade.timer = setInterval(() => {
    const t = Math.min(1, (performance.now() - startedAt) / durationMs);
    // Kurva kosinus halus tanpa beban filter audio
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * t);
    el.volume = Math.max(0, Math.min(1, startVol + (safeTarget - startVol) * eased));
    if (t >= 1) {
      clearInterval(stateFade.timer);
      mediaFades.delete(el);
      el.volume = safeTarget;
      onDone?.();
    }
  }, 45);
  mediaFades.set(el, stateFade);
}

function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const rest = String(value % 60).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${rest}`;
  }
  return `${minutes}:${rest}`;
}

function padNumber(value) {
  return String(value).padStart(3, "0");
}

function post(url, body = {}) {
  return fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then(async (response) => {
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || "Permintaan gagal.");
    }
    return response.json().catch(() => ({}));
  });
}

function reportDisplayBlocked(blocked) {
  const next = Boolean(blocked);
  if (next === lastReportedBlocked) return;
  lastReportedBlocked = next;
  void post("/api/display/status", { blocked: next, displayId }).catch(() => {
    lastReportedBlocked = null;
  });
}

function showUnlock() {
  unlocked = false;
  unlock.hidden = false;
  reportDisplayBlocked(true);
}

function hideUnlock() {
  unlocked = true;
  unlock.hidden = true;
  reportDisplayBlocked(false);
}

function scheduleAudioSuspend(delayMs = 1500) {
  clearTimeout(audioSuspendTimer);
  audioSuspendTimer = setTimeout(() => {
    audioSuspendTimer = null;
    if (audioCtx && audioCtx.state === "running") {
      void audioCtx.suspend().catch(() => {});
    }
  }, delayMs);
}

async function ensureAudioReady() {
  clearTimeout(audioSuspendTimer);
  audioSuspendTimer = null;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      await audioCtx.resume();
    }
    return audioCtx.state === "running" ? audioCtx : null;
  } catch {
    return null;
  }
}

async function probeDisplayAudioUnlock() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return true;
  let timer = null;
  try {
    const ctx = await Promise.race([
      ensureAudioReady(),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), 220);
      }),
    ]);
    if (ctx) {
      scheduleAudioSuspend(1500);
      return true;
    }
    return false;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function playBellChime() {
  if (video.muted) return;
  void ensureAudioReady().then((ctx) => {
    if (!ctx || video.muted) return;
    try {
      const now = ctx.currentTime + 0.02;
      const gainLevel = Math.max(0.18, Math.min(0.42, (Number(video.volume) || 1) * 0.35));
      const notes = [
        { freq: 659.25, start: now, dur: 0.45 },
        { freq: 523.25, start: now + 0.22, dur: 0.65 },
      ];
      for (const note of notes) {
        const oscSine = ctx.createOscillator();
        const oscTri = ctx.createOscillator();
        const gain = ctx.createGain();
        oscSine.type = "sine";
        oscTri.type = "triangle";
        oscSine.frequency.setValueAtTime(note.freq, note.start);
        oscTri.frequency.setValueAtTime(note.freq * 2, note.start);

        const triGain = ctx.createGain();
        triGain.gain.setValueAtTime(0.16, note.start);

        gain.gain.setValueAtTime(0.0001, note.start);
        gain.gain.linearRampToValueAtTime(gainLevel, note.start + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.dur);

        oscSine.connect(gain);
        oscTri.connect(triGain);
        triGain.connect(gain);
        gain.connect(ctx.destination);

        oscSine.start(note.start);
        oscTri.start(note.start);
        oscSine.onended = () => {
          try { oscSine.disconnect(); } catch {}
        };
        oscTri.onended = () => {
          try {
            oscTri.disconnect();
            triGain.disconnect();
            gain.disconnect();
          } catch {}
        };
        oscSine.stop(note.start + note.dur + 0.02);
        oscTri.stop(note.start + note.dur + 0.02);
      }
      scheduleAudioSuspend(1500);
    } catch {
      // Abaikan bila playback chime terhambat kebijakan audio.
    }
  });
}

function playCountdownTick(digit) {
  if (!unlocked || video.muted || state?.displayPrefs?.chimeEnabled === false) return;
  void ensureAudioReady().then((ctx) => {
    if (!ctx || !unlocked || video.muted || state?.displayPrefs?.chimeEnabled === false) return;
    try {
      const now = ctx.currentTime + 0.01;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(digit === 1 ? 1046.5 : 783.99, now);
      const level = Math.max(0.08, Math.min(0.24, (Number(video.volume) || 1) * 0.22));
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(level, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.onended = () => {
        try {
          osc.disconnect();
          gain.disconnect();
        } catch {}
      };
      osc.stop(now + 0.11);
      scheduleAudioSuspend(1500);
    } catch {
      // Abaikan bila audio belum diizinkan.
    }
  });
}

function showBellBanner(bell) {
  if (!screenBell || !bell) return;
  clearTimeout(bellHideTimer);
  if (bell.number != null) {
    screenBellNumber.textContent = padNumber(bell.number);
    screenBellNumber.hidden = false;
  } else {
    screenBellNumber.hidden = true;
  }
  screenBellLabel.textContent = bell.label || "Panggilan Operator";
  screenBellMsg.textContent = bell.title
    ? `${bell.message || "Silakan Bersiap ke Mic"} (${bell.title})`
    : (bell.message || "Silakan Bersiap ke Mic");
  screenBell.hidden = false;
  void screenBell.offsetWidth;
  screenBell.classList.add("is-visible");
  playBellChime();
  bellHideTimer = setTimeout(() => {
    screenBell.classList.remove("is-visible");
    setTimeout(() => {
      if (!screenBell.classList.contains("is-visible")) {
        screenBell.hidden = true;
      }
    }, 280);
  }, BELL_CARD_MS);
}

async function keepAwake() {
  try {
    if ("wakeLock" in navigator) {
      wakeLock = await navigator.wakeLock.request("screen");
    }
  } catch {
    wakeLock = null;
  }
}

function clearSeekBuffering() {
  seekBuffering = false;
  seekBufferingTarget = 0;
  if (seekRestoreTimer) {
    clearTimeout(seekRestoreTimer);
    seekRestoreTimer = null;
  }
}

function isPositionBuffered(el, pos, minAhead = 2.0) {
  if (!el || !el.buffered) return false;
  const duration =
    Number.isFinite(el.duration) && el.duration > 0
      ? el.duration
      : Number(state?.current?.duration) || 0;
  const requiredAhead =
    duration > 0 ? Math.min(minAhead, Math.max(0.25, duration - pos - 0.15)) : minAhead;
  for (let i = 0; i < el.buffered.length; i += 1) {
    const start = el.buffered.start(i);
    const end = el.buffered.end(i);
    if (pos >= start - 0.1 && pos + requiredAhead <= end) {
      return true;
    }
  }
  return false;
}

function maybeResumeAfterSeekBuffer() {
  if (!seekBuffering) return;
  if (!state?.current || !currentKey || state?.playback?.paused || videoTransitioning) {
    clearSeekBuffering();
    return;
  }
  if (video.readyState < 2) return;
  if (isPositionBuffered(video, seekBufferingTarget, 2.0) || video.readyState >= 4) {
    clearSeekBuffering();
    if (unlocked && video.paused && !video.ended) {
      void playCurrent({ resumeFade: true });
    }
  }
}

function seekToPosition(position) {
  const target = Math.max(0, Number(position) || 0);
  if (video.error && target <= 0.5 && state?.current?.mediaUrl) {
    clearSeekBuffering();
    const baseUrl = state.current.mediaUrl;
    const sep = baseUrl.includes("?") ? "&" : "?";
    resumeAt = 0;
    mediaFallbackGuardUntil = Date.now() + 800;
    destroyActiveHls();
    mediaFallbackGuardUntil = 0;
    getDeckRuntime(video).mediaUrl = baseUrl;
    video.src = `${baseUrl}${sep}refresh=1&t=${Date.now()}`;
    video.load();
    syncStageLoading();
    if (!state.playback?.paused && unlocked) {
      playAfterSeek = true;
      void playCurrent({ resumeFade: true }).catch(() => {});
    }
    return;
  }
  if (video.readyState < 1) {
    clearSeekBuffering();
    resumeAt = target;
    return;
  }
  const duration =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Number(state?.current?.duration) || 0;
  const seekTo = duration ? Math.min(target, Math.max(0, duration - 1)) : target;
  const shouldBufferSeek =
    Boolean(activeHls) &&
    !state?.playback?.paused &&
    !videoTransitioning &&
    !isPositionBuffered(video, seekTo, 2.0);
  if (shouldBufferSeek) {
    clearSeekBuffering();
    seekBuffering = true;
    seekBufferingTarget = seekTo;
    cancelMediaFade(video);
    videoPauseFading = false;
    video.pause();
    seekRestoreTimer = setTimeout(() => {
      if (!seekBuffering) return;
      clearSeekBuffering();
      if (state?.current && !state?.playback?.paused && !videoTransitioning && unlocked && video.paused && !video.ended) {
        void playCurrent({ resumeFade: true });
      }
    }, 1800);
  } else {
    clearSeekBuffering();
  }
  try {
    videoTailFading = false;
    video.currentTime = seekTo;
    resumeAt = 0;
  } catch {
    clearSeekBuffering();
    resumeAt = target;
  }
}

function applyResume() {
  if (!resumeAt) return;
  seekToPosition(resumeAt);
}

function applyPlayback(playback) {
  if (!playback) return;

  const targetVol = getVideoSettingVolume(playback);
  const nextMuted = Boolean(playback.muted);
  if (video.muted !== nextMuted) video.muted = nextMuted;
  for (const deck of bgmDecks) {
    if (deck.muted !== nextMuted) deck.muted = nextMuted;
  }
  screenPause.hidden = !(
    playback.active &&
    playback.paused &&
    !playback.error &&
    !state?.current?.playbackError
  );

  if (videoTransitioning) return;

  if (
    videoTailFading &&
    (playback.paused || (Number.isFinite(video.duration) && video.duration - video.currentTime > VIDEO_END_FADE_SEC))
  ) {
    videoTailFading = false;
  }
  if (!videoPauseFading && !videoTailFading && !playback.paused) {
    const activeFade = mediaFades.get(video);
    if (!activeFade) {
      if (Math.abs(video.volume - targetVol) > 0.005) video.volume = targetVol;
    } else if (Math.abs(activeFade.targetVol - targetVol) > 0.015) {
      cancelMediaFade(video);
      video.volume = targetVol;
    }
  }

  if (playback.error || state?.current?.playbackError) return;
  if (!state?.current || !currentKey) return;

  const seekId = Number(playback.seekId) || 0;
  if (seekId !== appliedSeekId) {
    appliedSeekId = seekId;
    seekToPosition(playback.position);
  }

  if (playback.paused) {
    playAfterSeek = false;
    videoNeedsFadeIn = false;
    clearSeekBuffering();
    if (!video.paused) {
      if (isCrossfadeEnabled() && !video.muted && video.volume > 0.04) {
        if (!videoPauseFading) {
          videoPauseFading = true;
          fadeMediaVolume(video, 0, VIDEO_PAUSE_FADE_MS, {
            onDone: () => {
              videoPauseFading = false;
              if (state?.playback?.paused && !video.paused) {
                video.pause();
              }
            },
          });
        }
      } else {
        cancelMediaFade(video);
        videoPauseFading = false;
        video.pause();
      }
    }
    return;
  }

  if (videoPauseFading) {
    videoPauseFading = false;
    cancelMediaFade(video);
    fadeMediaVolume(video, targetVol, VIDEO_RESUME_FADE_MS);
  }

  if (!unlocked || video.ended || seekBuffering) return;
  if (video.paused) {
    if (video.readyState < 1) {
      playAfterSeek = true;
    } else {
      void playCurrent({ resumeFade: !videoNeedsFadeIn });
    }
  }
}

async function reportProgress(keepalive = false) {
  if (!state?.current || state.current.playbackError || !currentKey || videoTransitioning) return;
  if (getCurrentKeyFor(state.current) !== currentKey) return;
  // Seek operator yang belum sempat diterapkan jangan tertimpa posisi 0.
  const position = seekBuffering
    ? (seekBufferingTarget || video.currentTime)
    : (resumeAt > 0 ? resumeAt : video.currentTime);
  if (!Number.isFinite(position)) return;
  lastProgressSentAt = Date.now();
  try {
    await fetch("/api/play/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayId,
        ticketId: state.current.ticketId,
        slotNo: state.current.slotNo,
        position,
        seekId: Number(state.playback?.seekId) || 0,
        playing: (!video.paused && !video.ended && video.readyState >= 1) || (seekBuffering && !state?.playback?.paused),
        blocked: !unlocked,
      }),
      keepalive,
    });
  } catch {
    // Laporan berikutnya membawa posisi terbaru.
  }
}

setInterval(() => void reportProgress(), PROGRESS_MS);

function getBufferedEnd(el) {
  if (!el || !el.buffered || !el.buffered.length) return 0;
  let maxEnd = 0;
  for (let i = 0; i < el.buffered.length; i += 1) {
    const end = el.buffered.end(i);
    if (Number.isFinite(end) && end > maxEnd) maxEnd = end;
  }
  return maxEnd;
}

function reportTrackEnded() {
  if (
    !state?.current ||
    state.current.playbackError ||
    videoTransitioning ||
    endedKey === currentKey ||
    getCurrentKeyFor(state.current) !== currentKey
  ) {
    return;
  }
  endedKey = currentKey;
  void post("/api/play/ended", {
    ticketId: state.current.ticketId,
    slotNo: state.current.slotNo,
    startedAt: state.current.startedAt,
    position: Number(video.currentTime) || 0,
    duration: Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0,
  }).catch(() => {
    endedKey = null;
  });
}

function checkPlaybackStall() {
  if (
    !state?.current ||
    state.current.playbackError ||
    !currentKey ||
    !unlocked ||
    state.playback?.paused ||
    videoTransitioning ||
    videoPauseFading ||
    seekBuffering ||
    getCurrentKeyFor(state.current) !== currentKey
  ) {
    return;
  }
  if (video.ended) {
    reportTrackEnded();
    return;
  }
  if (video.paused && video.readyState >= 2) {
    void playCurrent();
    return;
  }
  if (
    document.visibilityState !== "hidden" &&
    video.readyState < 2 &&
    currentLoadStartedAt > 0
  ) {
    const stalledMs = Date.now() - currentLoadStartedAt;
    if (activeHls && !currentStartupFallbackDone && stalledMs >= 14000) {
      currentStartupFallbackDone = true;
      currentLoadStartedAt = Date.now();
      fallbackToProgressiveMedia(activeHls, state.current.mediaUrl);
      return;
    }
    if (!activeHls && stalledMs >= 24000) {
      if (errorKey !== currentKey) {
        errorKey = currentKey;
        currentLoadStartedAt = 0;
        void post("/api/play/error", {
          message: "Waktu muat video habis (stalled).",
          ticketId: state.current.ticketId,
          slotNo: state.current.slotNo,
          startedAt: state.current.startedAt,
        }).catch(() => {
          errorKey = null;
        });
      }
      return;
    }
  }
  if (video.paused) return;
  const pos = Number(video.currentTime) || 0;
  const now = Date.now();
  if (Math.abs(pos - lastWatchdogTime) > 0.08) {
    lastWatchdogTime = pos;
    lastWatchdogMovedAt = now;
    return;
  }
  if (!lastWatchdogMovedAt) {
    lastWatchdogMovedAt = now;
    return;
  }
  const stalledMs = now - lastWatchdogMovedAt;
  const mediaDur =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Number(state.current.duration) || 0;
  if (mediaDur > 5 && pos >= mediaDur - 2.0) {
    const bufferedEnd = getBufferedEnd(video);
    const bufferedToEnd = bufferedEnd >= mediaDur - 0.6;
    if ((bufferedToEnd && stalledMs >= 1800) || stalledMs >= 4500) {
      reportTrackEnded();
      return;
    }
  }
  if (stalledMs >= 4500 && now - lastStallRecoveryAt >= 5000) {
    lastStallRecoveryAt = now;
    if (activeHls && stallRecoveryCount < 3) {
      stallRecoveryCount += 1;
      try {
        activeHls.startLoad(Math.max(0, pos));
      } catch {
        // Abaikan bila aliran belum siap.
      }
    } else if (activeHls && stallRecoveryCount >= 3 && stalledMs >= 18000) {
      stallRecoveryCount = 0;
      fallbackToProgressiveMedia(activeHls, state.current.mediaUrl);
    } else if (!activeHls && video.readyState < 3 && stallRecoveryCount < 2) {
      stallRecoveryCount += 1;
      try {
        video.currentTime = pos;
      } catch {
        // Abaikan bila posisi belum bisa disetel ulang.
      }
    }
  }
}

setInterval(checkPlaybackStall, 1500);

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden" && state?.current && video.readyState < 2) {
    currentLoadStartedAt = Date.now();
  }
});

async function playCurrent({ resumeFade = false } = {}) {
  if (!state?.current || videoTransitioning) return;
  if (state.playback?.paused) {
    video.pause();
    return;
  }
  if (seekBuffering) return;
  if (video.readyState < 1) {
    playAfterSeek = true;
    return;
  }
  if (resumeAt) {
    applyResume();
    if (seekBuffering) return;
  }
  const targetVol = getVideoSettingVolume(state?.playback);
  const hadInitialFade = videoNeedsFadeIn;
  const useFadeIn = isCrossfadeEnabled() && !state?.playback?.muted && (hadInitialFade || resumeFade);
  const fadeMs = hadInitialFade && video.currentTime <= 1 ? VIDEO_FADE_IN_MS : VIDEO_RESUME_FADE_MS;
  videoNeedsFadeIn = false;
  if (useFadeIn) {
    cancelMediaFade(video);
    video.volume = 0;
  } else if (!videoTailFading) {
    video.volume = targetVol;
  }
  try {
    await video.play();
    hideUnlock();
    if (useFadeIn && !videoPauseFading && !videoTransitioning && !state?.playback?.paused) {
      fadeMediaVolume(video, targetVol, fadeMs);
    }
  } catch (error) {
    if (useFadeIn) video.volume = targetVol;
    if (hadInitialFade && !state?.playback?.paused) videoNeedsFadeIn = true;
    if (
      error?.name === "AbortError" ||
      error?.name === "NotSupportedError" ||
      (activeHls && error?.name !== "NotAllowedError")
    ) {
      return;
    }
    showUnlock();
  }
}

let lastMirrorListKey = "";
let lastMirrorScrollRatio = -1;
let lastMirrorHighlight = -1;

function renderSearchMirror(mirror) {
  if (!screenSearch) return;
  const active = Boolean(mirror?.active);
  screenSearch.hidden = !active;
  document.body.classList.toggle("has-search", active);
  if (!active) {
    lastMirrorListKey = "";
    lastMirrorScrollRatio = -1;
    lastMirrorHighlight = -1;
    screenSearchList.classList.remove("is-loading");
    screenSearchList.replaceChildren();
    return;
  }

  screenSearchQuery.textContent = mirror.query
    ? (mirror.loading ? `Mencari: ${mirror.query}...` : `Hasil: ${mirror.query}`)
    : "Pencarian Lagu";

  if (mirror.pitch === "male" || mirror.pitch === "female") {
    screenSearchPitch.textContent = mirror.pitch === "male" ? "Nada Pria" : "Nada Wanita";
    screenSearchPitch.hidden = false;
  } else {
    screenSearchPitch.hidden = true;
  }

  const results = Array.isArray(mirror.results) ? mirror.results : [];

  if (mirror.loading && !results.length) {
    lastMirrorListKey = "";
    lastMirrorScrollRatio = -1;
    lastMirrorHighlight = -1;
    screenSearchList.classList.remove("is-loading");
    const status = document.createElement("p");
    status.className = "screen-search-empty";
    status.textContent = "Mencari lagu...";
    screenSearchList.replaceChildren(status);
    return;
  }

  if (mirror.error) {
    lastMirrorListKey = "";
    lastMirrorScrollRatio = -1;
    lastMirrorHighlight = -1;
    screenSearchList.classList.remove("is-loading");
    const status = document.createElement("p");
    status.className = "screen-search-empty is-error";
    status.textContent = mirror.error;
    screenSearchList.replaceChildren(status);
    return;
  }

  if (!results.length) {
    lastMirrorListKey = "";
    lastMirrorScrollRatio = -1;
    lastMirrorHighlight = -1;
    screenSearchList.classList.remove("is-loading");
    const status = document.createElement("p");
    status.className = "screen-search-empty";
    status.textContent = mirror.query
      ? "Tidak ada hasil yang cocok"
      : "Tunggu operator mengetik judul lagu";
    screenSearchList.replaceChildren(status);
    return;
  }

  screenSearchList.classList.toggle("is-loading", Boolean(mirror.loading));

  const listKey = `${mirror.query || ""}|${mirror.pitch || ""}|${results.map((r) => r.videoId || r.title).join(",")}`;
  if (listKey !== lastMirrorListKey) {
    const fragment = document.createDocumentFragment();
    results.forEach((item, index) => {
      const card = document.createElement("article");
      card.className = "screen-search-item";

      const num = document.createElement("span");
      num.className = "screen-search-num";
      num.textContent = String(index + 1);

      const thumb = document.createElement("img");
      thumb.className = "screen-search-thumb";
      thumb.width = 160;
      thumb.height = 90;
      thumb.src = item.thumbnail;
      thumb.alt = "";
      thumb.referrerPolicy = "no-referrer";

      const copy = document.createElement("div");
      copy.className = "screen-search-copy";
      const title = document.createElement("h3");
      title.className = "screen-search-item-title";
      title.textContent = item.title;
      const meta = document.createElement("p");
      meta.className = "screen-search-item-meta";
      meta.textContent = [
        item.channel || null,
        item.duration ? formatDuration(item.duration) : null,
      ].filter(Boolean).join(" · ") || "Katalog Lagu";
      copy.append(title, meta);

      card.append(num, thumb, copy);
      fragment.append(card);
    });
    screenSearchList.replaceChildren(fragment);
    screenSearchList.scrollTop = 0;
    lastMirrorListKey = listKey;
    lastMirrorScrollRatio = -1;
    lastMirrorHighlight = -1;
  }

  const cards = [...screenSearchList.children];
  cards.forEach((card, index) => {
    card.classList.toggle("is-highlighted", index === mirror.highlightedIndex);
  });

  const ratio = Number.isFinite(Number(mirror.scrollRatio))
    ? Math.min(1, Math.max(0, Number(mirror.scrollRatio)))
    : 0;
  const maxScroll = Math.max(0, screenSearchList.scrollHeight - screenSearchList.clientHeight);
  if (ratio !== lastMirrorScrollRatio && maxScroll > 0) {
    screenSearchList.scrollTop = Math.round(ratio * maxScroll);
    lastMirrorScrollRatio = ratio;
  } else if (mirror.highlightedIndex !== lastMirrorHighlight && mirror.highlightedIndex >= 0) {
    cards[mirror.highlightedIndex]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  lastMirrorHighlight = mirror.highlightedIndex;
}

function getTickerMode(nextState) {
  const mode = nextState?.displayPrefs?.tickerMode;
  if (mode === "smart" || mode === "always" || mode === "off") return mode;
  if (nextState?.displayPrefs?.showTicker === false) return "off";
  return "smart";
}

function revealDockFor(ms) {
  dockRevealUntil = Math.max(dockRevealUntil, Date.now() + ms);
  clearTimeout(dockTimer);
  dockTimer = setTimeout(() => {
    updateDockVisibility();
  }, Math.max(100, dockRevealUntil - Date.now() + 40));
  updateDockVisibility();
}

function createTickerItem(prefix, number, label, song) {
  const item = document.createElement("span");
  item.className = "screen-ticker-item";
  if (prefix) {
    const tag = document.createElement("span");
    tag.className = "screen-ticker-tag";
    tag.textContent = prefix;
    item.append(tag);
  }
  if (number != null) {
    const num = document.createElement("span");
    num.className = "screen-ticker-num";
    num.textContent = padNumber(number);
    item.append(num);
  }
  const table = document.createElement("span");
  table.className = "screen-ticker-label";
  table.textContent = label;
  item.append(table);
  if (song) {
    const track = document.createElement("span");
    track.className = "screen-ticker-song";
    track.textContent = `· ${song}`;
    item.append(track);
  }
  return item;
}

function updateTickerMarquee() {
  if (!screenTickerViewport || !screenTickerTrack || !screenDock || screenDock.hidden) return;
  for (const oldClone of screenTickerTrack.querySelectorAll("[data-clone='1']")) {
    oldClone.remove();
  }
  screenTickerTrack.classList.remove("is-scrolling");
  screenTickerTrack.style.removeProperty("--ticker-duration");

  const baseWidth = screenTickerTrack.scrollWidth;
  if (baseWidth > screenTickerViewport.clientWidth + 12) {
    const originals = [...screenTickerTrack.children];
    for (const node of originals) {
      const clone = node.cloneNode(true);
      clone.dataset.clone = "1";
      clone.setAttribute("aria-hidden", "true");
      screenTickerTrack.append(clone);
    }
    const seconds = Math.max(18, Math.round(baseWidth / 55));
    screenTickerTrack.style.setProperty("--ticker-duration", `${seconds}s`);
    screenTickerTrack.classList.add("is-scrolling");
  }
}

function updateDockVisibility() {
  if (!screenDock) return;
  const current = state?.current;
  const mode = getTickerMode(state);
  document.body.dataset.tickerMode = mode;
  const searchActive = Boolean(state?.searchMirror?.active);

  if (!current || searchActive || mode === "off") {
    screenDock.hidden = true;
    document.body.classList.remove("has-dock");
    return;
  }

  const duration =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Number(current.duration) || 0;
  const remaining = duration > 0 ? duration - video.currentTime : Infinity;
  const isEnding = remaining <= DOCK_ENDING_SEC && remaining > 0 && !state?.playback?.paused;
  const nextItem = getNextItem(state);

  if (isEnding && currentKey && endingChimedKey !== currentKey) {
    endingChimedKey = currentKey;
    if (nextItem && !nextItem.sameTicket && state?.displayPrefs?.chimeEnabled !== false) {
      playBellChime();
    }
  }

  const shouldShow =
    mode === "always" ||
    isEnding ||
    Boolean(state?.playback?.paused) ||
    Date.now() < dockRevealUntil;

  const wasHidden = screenDock.hidden;
  screenDock.hidden = !shouldShow;
  document.body.classList.toggle("has-dock", shouldShow);

  if (dockNextZone) {
    dockNextZone.classList.toggle("is-ending", isEnding && Boolean(nextItem));
  }
  if (dockNextKicker) {
    dockNextKicker.textContent =
      isEnding && nextItem
        ? (nextItem.sameTicket ? "Lagu Berikutnya" : "Bersiap ke Mic")
        : "Berikutnya";
  }

  if (wasHidden && shouldShow) {
    updateTickerMarquee();
  }
}

function getSlotDisplayTitle(slot) {
  const pendingTitle = String(slot?.pending?.title || "").trim();
  if (pendingTitle && pendingTitle !== "Menyiapkan...") return pendingTitle;
  const title = String(slot?.title || "").trim();
  if (title && title !== "Menyiapkan...") return title;
  return "Menyiapkan Lagu";
}

function renderDock(nextState) {
  if (!screenDock || !screenTickerViewport || !screenTickerTrack) return;
  const current = nextState?.current;
  if (!current) {
    lastTickerKey = "";
    lastQueueSignature = "";
    updateDockVisibility();
    return;
  }

  if (dockNowNum) dockNowNum.textContent = padNumber(current.number);
  if (dockNowTable) dockNowTable.textContent = `${current.label} · Lagu ${current.songNumber || current.slotNo}`;
  if (dockNowTitle) {
    dockNowTitle.textContent = current.title;
    dockNowTitle.title = current.title;
  }

  const upcoming = [];
  const tickets = [...(nextState.queue || [])].sort(
    (a, b) =>
      (Number(a.queueOrder ?? a.number) || 0) - (Number(b.queueOrder ?? b.number) || 0) ||
      a.number - b.number,
  );
  const currentTicket = tickets.find((t) => t.id === current.ticketId);
  if (currentTicket) {
    const laterSlot = [...(currentTicket.slots || [])]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((s) => s.slotNo !== current.slotNo && isPlayable(s));
    if (laterSlot) {
      upcoming.push({ ticket: currentTicket, slot: laterSlot });
    }
  }
  for (const ticket of tickets) {
    if (ticket.id === current.ticketId) continue;
    if (upcoming.length >= 5) break;
    const slot = [...(ticket.slots || [])]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find(isPlayable);
    if (slot) {
      upcoming.push({ ticket, slot });
    }
  }

  const queueSig = upcoming.map((u) => `${u.ticket.id}:${u.slot.slotNo}`).join(",");
  if (lastQueueSignature && queueSig !== lastQueueSignature && upcoming.length > 0) {
    revealDockFor(DOCK_QUEUE_MS);
  }
  lastQueueSignature = queueSig;

  const key = [
    `${current.ticketId}:${current.slotNo}:${current.label}:${current.title}`,
    ...upcoming.map((u) => `${u.ticket.id}:${u.slot.slotNo}:${getSlotDisplayTitle(u.slot)}`),
  ].join("|");

  const tickerChanged = key !== lastTickerKey;
  if (tickerChanged) {
    lastTickerKey = key;
    const nodes = upcoming.length
      ? upcoming.map((entry) =>
          createTickerItem("", entry.ticket.number, entry.ticket.label, getSlotDisplayTitle(entry.slot)),
        )
      : [createTickerItem("", null, "Antrian Kosong", "Silakan Request ke Operator")];
    screenTickerTrack.replaceChildren(...nodes);
  }

  updateDockVisibility();
  if (tickerChanged && screenDock && !screenDock.hidden) {
    updateTickerMarquee();
  }
}

function connect() {
  if (events) events.close();
  events = new EventSource(`/api/events?role=display&id=${encodeURIComponent(displayId)}`);
  events.onopen = () => {
    lastReportedBlocked = null;
    if (!unlocked) {
      reportDisplayBlocked(true);
      return;
    }
    void probeDisplayAudioUnlock().then((ok) => {
      if (ok) {
        autoUnlockedOnBoot = true;
        hideUnlock();
      } else {
        showUnlock();
      }
    });
  };
  events.onerror = () => {
    void checkDisplayAuth();
  };
  events.onmessage = (event) => {
    let nextState;
    try {
      nextState = JSON.parse(event.data);
    } catch {
      // Abaikan frame rusak; EventSource akan mengirim state berikutnya.
      return;
    }
    state = nextState;
    render(state);
  };
  events.addEventListener("playback", (event) => {
    try {
      const playback = JSON.parse(event.data);
      if (state) state.playback = playback;
      applyPlayback(playback);
      updateDockVisibility();
    } catch {
      // Abaikan frame rusak; laporan berkala berikutnya akan menyusul.
    }
  });
  events.addEventListener("bgm", (event) => {
    try {
      const bgm = JSON.parse(event.data);
      if (state) {
        state.bgm = bgm;
        syncBgm({ ...state, bgm });
      }
    } catch {
      // Abaikan frame rusak.
    }
  });
  events.addEventListener("search_mirror", (event) => {
    try {
      const mirror = JSON.parse(event.data);
      if (state) {
        state.searchMirror = mirror;
        updateDockVisibility();
      }
      renderSearchMirror(mirror);
    } catch {
      // Abaikan frame rusak.
    }
  });
  events.addEventListener("bell", (event) => {
    try {
      const bell = JSON.parse(event.data);
      showBellBanner(bell);
    } catch {
      // Abaikan frame rusak.
    }
  });
  events.addEventListener("display_activate", () => {
    void keepAwake();
    if (state?.current) {
      void playCurrent();
    } else if (state?.bgm?.playingTrack) {
      const deck = getActiveBgmDeck();
      if (deck) void playBgmDeck(deck);
    } else {
      void probeDisplayAudioUnlock().then((ok) => {
        if (ok) hideUnlock();
        else showUnlock();
      });
    }
  });
}

function updateTvClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  const formatted = `${hh}:${mm}`;
  if (tvClock) tvClock.textContent = formatted;
  if (idleClock) idleClock.textContent = formatted;
  if (idleDate) {
    idleDate.textContent = now.toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  }
}

updateTvClock();
setInterval(updateTvClock, 15000);

let activeBgmIndex = 0;
const bgmDeckMeta = new Map(
  bgmDecks.map((deck) => [
    deck,
    {
      trackId: null,
      pendingSeek: 0,
      needsFadeIn: false,
      fadeInMs: BGM_FADE_IN_IDLE_MS,
      retryCount: 0,
      retryTimer: null,
      lastPosition: 0,
      baseMediaUrl: "",
    },
  ]),
);
let appliedBgmTrackId = null;
let appliedBgmSeekId = 0;
let appliedBgmTransitionSeq = -1;
let bgmEndedKey = null;
let bgmNaturalNextPending = false;
let bgmFadeOutPending = false;
let bgmConsecutiveErrors = 0;
let bgmErrorCooldownTimer = null;
let lastBgmProgressAt = 0;

function getActiveBgmDeck() {
  return bgmDecks[activeBgmIndex] || null;
}

function getDeckMeta(deck) {
  return bgmDeckMeta.get(deck);
}

function isDeckAudible(deck) {
  return Boolean(deck && !deck.paused && !deck.ended && deck.readyState >= 1 && deck.volume > 0.02);
}

function seekBgmDeckTo(deck, position) {
  const meta = getDeckMeta(deck);
  if (!deck || !meta) return;
  const target = Math.max(0, Number(position) || 0);
  if (deck.readyState < 1) {
    meta.pendingSeek = target;
    return;
  }
  const dur = Number.isFinite(deck.duration) && deck.duration > 0 ? deck.duration : 0;
  const safe = dur > 0 ? Math.min(target, Math.max(0, dur - 1)) : target;
  try {
    deck.currentTime = safe;
    meta.pendingSeek = 0;
  } catch {
    meta.pendingSeek = target;
  }
}

function resetBgmDeck(deck) {
  const meta = getDeckMeta(deck);
  if (!deck || !meta) return;
  cancelMediaFade(deck);
  if (meta.retryTimer) {
    clearTimeout(meta.retryTimer);
    meta.retryTimer = null;
  }
  const hadMedia = Boolean(meta.trackId || deck.hasAttribute("src") || deck.currentSrc);
  meta.trackId = null;
  meta.pendingSeek = 0;
  meta.needsFadeIn = false;
  meta.retryCount = 0;
  meta.lastPosition = 0;
  meta.baseMediaUrl = "";
  if (!hadMedia) return;
  deck.pause();
  deck.removeAttribute("src");
  deck.load();
}

function resetAllBgmDecks() {
  for (const deck of bgmDecks) resetBgmDeck(deck);
  appliedBgmTrackId = null;
  lockedBgmLoudnessDb = null;
  bgmEndedKey = null;
  bgmNaturalNextPending = false;
}

async function playBgmDeck(deck) {
  const meta = getDeckMeta(deck);
  if (!deck || !meta || !meta.trackId) return;
  if (meta.pendingSeek > 0.5 && deck.readyState < 1) return;
  const targetVol = getBgmSettingVolume(state?.bgm);
  const fadeIn = Boolean(meta.needsFadeIn && isCrossfadeEnabled() && !state?.playback?.muted);
  const fadeMs = meta.fadeInMs || BGM_FADE_IN_IDLE_MS;
  meta.needsFadeIn = false;
  if (fadeIn) {
    cancelMediaFade(deck);
    deck.volume = 0;
  } else if (!mediaFades.has(deck)) {
    deck.volume = targetVol;
  }
  try {
    await deck.play();
    hideUnlock();
    if (fadeIn && !bgmFadeOutPending && deck === getActiveBgmDeck() && state?.bgm?.playingTrack) {
      fadeMediaVolume(deck, targetVol, fadeMs);
    }
  } catch (error) {
    if (fadeIn) deck.volume = targetVol;
    if (error?.name === "AbortError") {
      meta.needsFadeIn = true;
      return;
    }
    showUnlock();
  }
}

let lastBgmArtKey = "";
let bgmArtLoadSeq = 0;
let bgmArtClearTimer = null;

function loadDecodedImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      if (typeof img.decode === "function") {
        img.decode().then(() => resolve(img), () => resolve(img));
      } else {
        resolve(img);
      }
    };
    img.onerror = () => reject(new Error("Image failed to load"));
    img.src = url;
  });
}

function setIdleBgmVisual(track) {
  if (!idle) return;
  if (!track) {
    lastBgmArtKey = "";
    const seq = ++bgmArtLoadSeq;
    idle.classList.remove("has-bgm", "has-bgm-art", "is-bgm-spinning");
    if (idleBgmShowcase) idleBgmShowcase.hidden = true;
    if (bgmArtClearTimer) clearTimeout(bgmArtClearTimer);
    bgmArtClearTimer = setTimeout(() => {
      bgmArtClearTimer = null;
      if (seq !== bgmArtLoadSeq) return;
      if (idleBgmCover) {
        idleBgmCover.classList.remove("is-loaded");
        idleBgmCover.removeAttribute("src");
      }
      if (idleBgmBackdrop) idleBgmBackdrop.removeAttribute("src");
    }, 750);
    return;
  }

  if (bgmArtClearTimer) {
    clearTimeout(bgmArtClearTimer);
    bgmArtClearTimer = null;
  }
  idle.classList.add("has-bgm", "is-bgm-spinning");
  if (idleBgmShowcase) idleBgmShowcase.hidden = false;

  const videoId = /^[A-Za-z0-9_-]{11}$/.test(String(track.videoId || "")) ? track.videoId : "";
  const key = `${track.id || ""}|${videoId}|${track.thumbnail || ""}`;
  if (key === lastBgmArtKey) return;
  lastBgmArtKey = key;

  const candidates = [
    videoId ? `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` : "",
    videoId ? `https://i.ytimg.com/vi/${videoId}/sddefault.jpg` : "",
    track.thumbnail || "",
    videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : "",
  ].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx);

  const seq = ++bgmArtLoadSeq;
  if (!candidates.length) {
    idle.classList.remove("has-bgm-art");
    if (idleBgmCover) idleBgmCover.classList.remove("is-loaded");
    return;
  }

  const tryCandidate = (index) => {
    if (seq !== bgmArtLoadSeq) return;
    if (index >= candidates.length) {
      idle.classList.remove("has-bgm-art");
      if (idleBgmCover) idleBgmCover.classList.remove("is-loaded");
      return;
    }
    const url = candidates[index];
    const probe = new Image();
    probe.onload = async () => {
      if (seq !== bgmArtLoadSeq) return;
      // YouTube returns a 120x90 grey stub for missing maxresdefault
      if (probe.naturalWidth < 200 || probe.naturalHeight < 120) {
        tryCandidate(index + 1);
        return;
      }
      if (typeof probe.decode === "function") {
        await probe.decode().catch(() => {});
      }
      if (seq !== bgmArtLoadSeq) return;
      if (idleBgmBackdrop) {
        idleBgmBackdrop.decoding = "sync";
        idleBgmBackdrop.src = url;
      }
      if (idleBgmCover) {
        idleBgmCover.decoding = "sync";
        idleBgmCover.src = url;
        idleBgmCover.classList.add("is-loaded");
      }
      idle.classList.add("has-bgm-art");
    };
    probe.onerror = () => {
      tryCandidate(index + 1);
    };
    probe.src = url;
  };

  tryCandidate(0);
}

function clearBgmErrorCooldown() {
  if (bgmErrorCooldownTimer) {
    clearTimeout(bgmErrorCooldownTimer);
    bgmErrorCooldownTimer = null;
  }
}

function stopBgm(nextBgm = state?.bgm) {
  clearBgmErrorCooldown();
  if (!nextBgm?.enabled || state?.current) bgmConsecutiveErrors = 0;
  if (idleBgm) idleBgm.hidden = true;
  setIdleBgmVisual(null);
  if (!bgmDecks.length) return;
  const audibleDecks = bgmDecks.filter((deck) => isDeckAudible(deck));
  if (!audibleDecks.length || !isCrossfadeEnabled() || state?.playback?.muted) {
    bgmFadeOutPending = false;
    resetAllBgmDecks();
    return;
  }
  if (bgmFadeOutPending) return;
  bgmFadeOutPending = true;
  const fadeMs = nextBgm?.pausedByQueue ? BGM_FADE_OUT_KARAOKE_MS : BGM_TOGGLE_FADE_MS;
  let remaining = audibleDecks.length;
  for (const deck of audibleDecks) {
    fadeMediaVolume(deck, 0, fadeMs, {
      onDone: () => {
        if (bgmFadeOutPending) resetBgmDeck(deck);
        remaining -= 1;
        if (remaining <= 0 && bgmFadeOutPending) {
          bgmFadeOutPending = false;
          resetAllBgmDecks();
        }
      },
    });
  }
}

function syncBgm(nextState) {
  if (!bgmDecks.length) return;
  const bgm = nextState?.bgm || {};
  const track = !nextState?.current ? bgm.playingTrack : null;
  const muted = Boolean(nextState?.playback?.muted);
  for (const deck of bgmDecks) deck.muted = muted;

  if (!track) {
    stopBgm(bgm);
    return;
  }

  const wasFadingOut = bgmFadeOutPending;
  bgmFadeOutPending = false;

  if (idleBgm) idleBgm.hidden = false;
  if (idleBgmTitle) idleBgmTitle.textContent = track.title || "Musik Latar";
  setIdleBgmVisual(track);

  let activeDeck = getActiveBgmDeck();
  let activeMeta = getDeckMeta(activeDeck);
  const nextSeekId = Number(bgm.seekId) || 0;
  const nextTransitionSeq = Number(bgm.transitionSeq) || 0;
  const hasLoaded = Boolean(activeMeta?.trackId);
  const isTrackSwitch =
    hasLoaded &&
    (activeMeta.trackId !== track.id ||
      (appliedBgmTransitionSeq >= 0 && nextTransitionSeq !== appliedBgmTransitionSeq));
  if (!hasLoaded || activeMeta.trackId !== track.id || (appliedBgmTransitionSeq >= 0 && nextTransitionSeq !== appliedBgmTransitionSeq)) {
    lockedBgmLoudnessDb = track?.loudnessDb ?? null;
    appliedBgmTrackId = track.id;
  }
  const targetVol = getBgmSettingVolume(bgm);

  if (isTrackSwitch && bgmDecks.length > 1 && isCrossfadeEnabled() && !muted && isDeckAudible(activeDeck)) {
    const oldDeck = activeDeck;
    activeBgmIndex = 1 - activeBgmIndex;
    activeDeck = getActiveBgmDeck();
    activeMeta = getDeckMeta(activeDeck);

    const crossfadeMs = bgmNaturalNextPending ? BGM_CROSSFADE_NATURAL_MS : BGM_CROSSFADE_SWITCH_MS;
    bgmNaturalNextPending = false;

    fadeMediaVolume(oldDeck, 0, crossfadeMs, {
      onDone: () => {
        if (oldDeck !== getActiveBgmDeck()) resetBgmDeck(oldDeck);
      },
    });

    cancelMediaFade(activeDeck);
    if (activeMeta.retryTimer) {
      clearTimeout(activeMeta.retryTimer);
      activeMeta.retryTimer = null;
    }
    const startPos = Math.max(0, Number(bgm.position) || 0);
    activeMeta.trackId = track.id;
    activeMeta.pendingSeek = startPos;
    activeMeta.lastPosition = startPos;
    activeMeta.retryCount = 0;
    activeMeta.baseMediaUrl = track.mediaUrl;
    activeMeta.needsFadeIn = true;
    activeMeta.fadeInMs = crossfadeMs;
    activeDeck.volume = 0;
    activeDeck.src = track.mediaUrl;
    activeDeck.load();
    bgmEndedKey = null;
  } else if (!hasLoaded || activeMeta.trackId !== track.id || (appliedBgmTransitionSeq >= 0 && nextTransitionSeq !== appliedBgmTransitionSeq)) {
    bgmNaturalNextPending = false;
    const otherDeck = bgmDecks[1 - activeBgmIndex];
    if (otherDeck) resetBgmDeck(otherDeck);
    cancelMediaFade(activeDeck);
    if (activeMeta.retryTimer) {
      clearTimeout(activeMeta.retryTimer);
      activeMeta.retryTimer = null;
    }
    const startPos = Math.max(0, Number(bgm.position) || 0);
    activeMeta.trackId = track.id;
    activeMeta.pendingSeek = startPos;
    activeMeta.lastPosition = startPos;
    activeMeta.retryCount = 0;
    activeMeta.baseMediaUrl = track.mediaUrl;
    activeMeta.needsFadeIn = isCrossfadeEnabled() && !muted;
    activeMeta.fadeInMs = BGM_FADE_IN_IDLE_MS;
    activeDeck.volume = activeMeta.needsFadeIn ? 0 : targetVol;
    activeDeck.src = track.mediaUrl;
    activeDeck.load();
    bgmEndedKey = null;
  } else if (nextSeekId !== appliedBgmSeekId) {
    bgmEndedKey = null;
    seekBgmDeckTo(activeDeck, bgm.position);
    if (wasFadingOut) {
      fadeMediaVolume(activeDeck, targetVol, BGM_TOGGLE_FADE_MS);
    }
  } else {
    if (wasFadingOut) {
      fadeMediaVolume(activeDeck, targetVol, BGM_TOGGLE_FADE_MS);
    } else if (!activeMeta.needsFadeIn) {
      const activeFade = mediaFades.get(activeDeck);
      if (!activeFade) {
        activeDeck.volume = targetVol;
      } else if (Math.abs(activeFade.targetVol - targetVol) > 0.015) {
        cancelMediaFade(activeDeck);
        activeDeck.volume = targetVol;
      }
    }
  }

  appliedBgmTrackId = track.id;
  appliedBgmSeekId = nextSeekId;
  appliedBgmTransitionSeq = nextTransitionSeq;

  if (activeDeck.paused) {
    void playBgmDeck(activeDeck);
  }
}

let activeIntroKey = null;
let introTickTimer = null;
let lastIntroDigit = null;
let introLocalEndsAt = 0;
let introMaxSec = 8;
let activeIntroBgKey = "";
let introBgLoadSeq = 0;
let activeIdleBgKey = "";
let idleBgLoadSeq = 0;
let lastIdleBgStyleKey = "";
let lastIntroBgStyleKey = "";
let inTransitionLoading = false;

function readBgCfg(prefs, prefix = "intro", defaultBlur = 0) {
  const fit = prefs?.[`${prefix}BgFit`] === "contain" ? "contain" : "cover";
  const rawZoom = Number(prefs?.[`${prefix}BgZoom`]);
  const zoom = Number.isFinite(rawZoom) ? Math.max(1, Math.min(2.5, rawZoom)) : 1;
  const rawPanX = Number(prefs?.[`${prefix}BgPanX`]);
  const panX = Number.isFinite(rawPanX) ? Math.max(-100, Math.min(100, rawPanX)) : 0;
  const rawPanY = Number(prefs?.[`${prefix}BgPanY`]);
  const panY = Number.isFinite(rawPanY) ? Math.max(-100, Math.min(100, rawPanY)) : 0;
  const rawBlur = prefs?.[`${prefix}BgBlur`];
  const blurVal = rawBlur !== undefined && rawBlur !== null && rawBlur !== "" && Number.isFinite(Number(rawBlur))
    ? Math.max(0, Math.min(20, Math.round(Number(rawBlur))))
    : defaultBlur;
  const effectiveBlur = isLowMemDisplay() ? Math.min(10, blurVal) : blurVal;
  const effectiveZoom = fit === "cover" && effectiveBlur > 0 ? zoom * (1 + effectiveBlur * 0.008) : zoom;
  const dim = prefs?.[`${prefix}BgDim`] || "medium";
  const dimOpacity = dim === "light" ? 58 : dim === "dark" ? 84 : 72;
  const rawOpacity = prefs?.[`${prefix}BgOpacity`];
  const opacity = rawOpacity !== undefined && rawOpacity !== null && rawOpacity !== "" && Number.isFinite(Number(rawOpacity))
    ? Math.max(50, Math.min(88, Math.round(Number(rawOpacity))))
    : dimOpacity;
  return { fit, zoom, panX, panY, effectiveBlur, effectiveZoom, dim, opacity };
}

function resolveIdleBackdropConfig(prefs) {
  const mode = prefs?.idleBgMode || "default";
  const idleCfg = readBgCfg(prefs, "idle", 0);
  if (mode === "plain") {
    return { mode: "plain", kind: "none", url: "", keepBg: false, cfg: idleCfg };
  }
  if (mode === "same") {
    const introMode = prefs?.introBgMode || "default";
    const introCfg = readBgCfg(prefs, "intro", introMode === "thumbnail" ? 12 : 0);
    if (introMode === "custom" && prefs?.introBgCustom?.url) {
      return {
        mode: "same",
        kind: prefs.introBgCustom.kind === "video" ? "video" : "image",
        url: prefs.introBgCustom.url,
        keepBg: true,
        cfg: introCfg,
      };
    }
    if (introMode === "stage") {
      return { mode: "same", kind: "image", url: "/stage-backdrop.jpg", keepBg: true, cfg: introCfg };
    }
    if (introMode === "thumbnail") {
      return { mode: "same", kind: "image", url: "/stage-backdrop.jpg", keepBg: false, cfg: introCfg };
    }
    return { mode: "plain", kind: "none", url: "", keepBg: false, cfg: introCfg };
  }
  if (mode === "custom") {
    if (prefs?.idleBgCustom?.url) {
      return {
        mode: "custom",
        kind: prefs.idleBgCustom.kind === "video" ? "video" : "image",
        url: prefs.idleBgCustom.url,
        keepBg: true,
        cfg: idleCfg,
      };
    }
    return { mode: "plain", kind: "none", url: "", keepBg: false, cfg: idleCfg };
  }
  return { mode: "default", kind: "image", url: "/stage-backdrop.jpg", keepBg: false, cfg: idleCfg };
}

function applyIdleBgStyle(resolved) {
  if (!idleBackdrop || !resolved) return;
  const { cfg } = resolved;
  const op = Math.max(50, Math.min(88, Number(cfg.opacity) || 72));
  const left = Math.min(0.96, op / 100 + 0.14);
  const mid = Math.max(0.32, op / 100);
  const right = Math.max(0.16, op / 100 - 0.38);
  const styleKey = `${resolved.mode}|${cfg.fit}|${cfg.dim}|${resolved.keepBg}|${cfg.effectiveZoom.toFixed(3)}|${cfg.panX}|${cfg.panY}|${cfg.effectiveBlur}|${op}`;
  if (styleKey === lastIdleBgStyleKey) return;
  lastIdleBgStyleKey = styleKey;
  idleBackdrop.dataset.mode = resolved.mode;
  idleBackdrop.dataset.fit = cfg.fit;
  idleBackdrop.dataset.dim = cfg.dim;
  idleBackdrop.dataset.keepBg = resolved.keepBg ? "true" : "false";
  idleBackdrop.style.setProperty("--bg-zoom", cfg.effectiveZoom.toFixed(3));
  idleBackdrop.style.setProperty("--bg-pan-x", `${cfg.panX}%`);
  idleBackdrop.style.setProperty("--bg-pan-y", `${cfg.panY}%`);
  idleBackdrop.style.setProperty("--bg-blur", `${cfg.effectiveBlur}px`);
  idleBackdrop.style.setProperty("--idle-scrim-left", left.toFixed(2));
  idleBackdrop.style.setProperty("--idle-scrim-mid", mid.toFixed(2));
  idleBackdrop.style.setProperty("--idle-scrim-right", right.toFixed(2));
}

function pauseIdleBgVideo() {
  if (idleBgVideo && !idleBgVideo.paused) idleBgVideo.pause();
}

function stopIdleBgVideo() {
  if (!idleBgVideo) return;
  const hadSrc = idleBgVideo.hasAttribute("src") || idleBgVideo.readyState > 0;
  idleBgVideo.hidden = true;
  idleBgVideo.classList.remove("is-wide", "is-tall");
  if (hadSrc) {
    idleBgVideo.pause();
    idleBgVideo.removeAttribute("src");
    idleBgVideo.load();
  }
}

function syncIdleBackdrop(prefs) {
  if (!idleBackdrop) return;
  const resolved = resolveIdleBackdropConfig(prefs);
  applyIdleBgStyle(resolved);
  const bgKey = `${resolved.mode}|${resolved.kind}|${resolved.url}`;
  if (bgKey !== activeIdleBgKey) {
    activeIdleBgKey = bgKey;
    const seq = ++idleBgLoadSeq;
    if (resolved.kind === "video" && resolved.url) {
      if (idleBgImg) {
        idleBgImg.hidden = true;
        idleBgImg.classList.remove("is-wide", "is-tall", "is-loaded");
        idleBgImg.removeAttribute("src");
      }
      if (idleBgVideo) {
        idleBgVideo.classList.remove("is-loaded");
        idleBgVideo.muted = true;
        idleBgVideo.loop = true;
        idleBgVideo.src = resolved.url;
        idleBgVideo.hidden = false;
        if (!idle?.hidden) void idleBgVideo.play().catch(() => {});
      }
    } else if (resolved.kind === "image" && resolved.url) {
      stopIdleBgVideo();
      if (idleBgImg) {
        if (idleBgImg.getAttribute("src") === resolved.url && idleBgImg.complete && idleBgImg.naturalWidth > 0) {
          idleBgImg.hidden = false;
          syncIntroMediaAspectClass(idleBgImg, idleBackdrop);
          idleBgImg.classList.add("is-loaded");
        } else {
          void loadDecodedImage(resolved.url).then(() => {
            if (seq !== idleBgLoadSeq || !idleBgImg) return;
            idleBgImg.decoding = "sync";
            idleBgImg.src = resolved.url;
            idleBgImg.hidden = false;
            syncIntroMediaAspectClass(idleBgImg, idleBackdrop);
            idleBgImg.classList.add("is-loaded");
          }).catch(() => {
            if (seq !== idleBgLoadSeq || !idleBgImg) return;
            if (!idleBgImg.classList.contains("is-loaded")) {
              idleBgImg.hidden = true;
            }
          });
        }
      }
    } else {
      stopIdleBgVideo();
      if (idleBgImg) {
        idleBgImg.hidden = true;
        idleBgImg.classList.remove("is-wide", "is-tall", "is-loaded");
        idleBgImg.removeAttribute("src");
      }
    }
  } else if (resolved.kind === "video" && idleBgVideo && !idleBgVideo.hidden && !idle?.hidden && idleBgVideo.paused) {
    void idleBgVideo.play().catch(() => {});
  }
}

function syncIntroMediaAspectClass(mediaEl, stageEl) {
  if (!mediaEl || !stageEl) return;
  const natW = mediaEl.tagName === "VIDEO" ? mediaEl.videoWidth : mediaEl.naturalWidth;
  const natH = mediaEl.tagName === "VIDEO" ? mediaEl.videoHeight : mediaEl.naturalHeight;
  if (!natW || !natH) {
    mediaEl.classList.remove("is-wide", "is-tall");
    return;
  }
  const rect = stageEl.getBoundingClientRect();
  const stageW = rect.width || window.innerWidth || 16;
  const stageH = rect.height || window.innerHeight || 9;
  const isWide = natW / natH > stageW / stageH;
  mediaEl.classList.toggle("is-wide", isWide);
  mediaEl.classList.toggle("is-tall", !isWide);
}

function applyIntroBgStyle(prefs) {
  if (!introBackdrop) return;
  const mode = prefs?.introBgMode || "default";
  const cfg = readBgCfg(prefs, "intro", mode === "thumbnail" ? 12 : 0);
  const styleKey = `${cfg.dim}|${cfg.fit}|${cfg.effectiveZoom.toFixed(3)}|${cfg.panX}|${cfg.panY}|${cfg.effectiveBlur}|${cfg.opacity}`;
  if (styleKey === lastIntroBgStyleKey) return;
  lastIntroBgStyleKey = styleKey;

  introBackdrop.dataset.dim = cfg.dim;
  introBackdrop.dataset.fit = cfg.fit;
  introBackdrop.style.setProperty("--bg-zoom", cfg.effectiveZoom.toFixed(3));
  introBackdrop.style.setProperty("--bg-pan-x", `${cfg.panX}%`);
  introBackdrop.style.setProperty("--bg-pan-y", `${cfg.panY}%`);
  introBackdrop.style.setProperty("--bg-blur", `${cfg.effectiveBlur}px`);
  introBackdrop.style.setProperty("--intro-scrim-alpha", (cfg.opacity / 100).toFixed(2));
}

function pauseIntroBackdrop() {
  if (introBgVideo && !introBgVideo.paused) {
    introBgVideo.pause();
  }
}

function prewarmIntroBackdrop(prefs) {
  if (!introBackdrop) return;
  const mode = prefs?.introBgMode || "default";
  if (mode === "default") {
    clearIntroBackdrop();
    return;
  }
  if (mode === "stage" || (mode === "custom" && prefs?.introBgCustom?.url && prefs.introBgCustom.kind !== "video")) {
    syncIntroBackdrop(null, prefs);
  }
}

function clearIntroBackdrop() {
  introBgLoadSeq += 1;
  activeIntroBgKey = "";
  if (introBackdrop) {
    introBackdrop.hidden = true;
    introBackdrop.classList.remove("is-thumb");
  }
  if (introBgImg) {
    introBgImg.hidden = true;
    introBgImg.classList.remove("is-wide", "is-tall", "is-loaded");
    introBgImg.removeAttribute("src");
  }
  if (introBgVideo) {
    const hadSrc = introBgVideo.hasAttribute("src") || introBgVideo.readyState > 0;
    introBgVideo.hidden = true;
    introBgVideo.classList.remove("is-wide", "is-tall", "is-loaded");
    if (hadSrc) {
      introBgVideo.pause();
      introBgVideo.removeAttribute("src");
      introBgVideo.load();
    }
  }
}

function stopIntroBgVideo() {
  if (!introBgVideo) return;
  const hadSrc = introBgVideo.hasAttribute("src") || introBgVideo.readyState > 0;
  introBgVideo.hidden = true;
  introBgVideo.classList.remove("is-wide", "is-tall", "is-loaded");
  if (hadSrc) {
    introBgVideo.pause();
    introBgVideo.removeAttribute("src");
    introBgVideo.load();
  }
}

function syncIntroBackdrop(intro, prefs) {
  if (!introBackdrop) return;
  const mode = prefs?.introBgMode || "default";
  const custom = prefs?.introBgCustom || null;
  applyIntroBgStyle(prefs);

  if (mode === "custom" && custom?.url) {
    const bgKey = `custom|${custom.kind}|${custom.url}`;
    if (bgKey === activeIntroBgKey) {
      introBackdrop.classList.remove("is-thumb");
      introBackdrop.hidden = false;
      if (custom.kind === "video" && introBgVideo && !screenIntro?.hidden && introBgVideo.paused) {
        void introBgVideo.play().catch(() => {});
      }
      return;
    }
    activeIntroBgKey = bgKey;
    const seq = ++introBgLoadSeq;
    introBackdrop.classList.remove("is-thumb");
    introBackdrop.hidden = false;
    if (custom.kind === "video") {
      if (introBgImg) {
        introBgImg.hidden = true;
        introBgImg.classList.remove("is-wide", "is-tall", "is-loaded");
        introBgImg.removeAttribute("src");
      }
      if (introBgVideo) {
        introBgVideo.classList.remove("is-loaded");
        introBgVideo.muted = true;
        introBgVideo.loop = true;
        introBgVideo.src = custom.url;
        introBgVideo.hidden = false;
        if (!screenIntro?.hidden) void introBgVideo.play().catch(() => {});
      }
    } else {
      stopIntroBgVideo();
      if (introBgImg) {
        if (introBgImg.getAttribute("src") === custom.url && introBgImg.complete && introBgImg.naturalWidth > 0) {
          introBgImg.hidden = false;
          syncIntroMediaAspectClass(introBgImg, introBackdrop);
          introBgImg.classList.add("is-loaded");
        } else {
          void loadDecodedImage(custom.url).then(() => {
            if (seq !== introBgLoadSeq || !introBgImg) return;
            introBgImg.decoding = "sync";
            introBgImg.src = custom.url;
            introBgImg.hidden = false;
            syncIntroMediaAspectClass(introBgImg, introBackdrop);
            introBgImg.classList.add("is-loaded");
          }).catch(() => {
            if (seq !== introBgLoadSeq || !introBgImg) return;
            if (!introBgImg.classList.contains("is-loaded")) clearIntroBackdrop();
          });
        }
      }
    }
    return;
  }

  if (mode === "stage") {
    const bgKey = "stage|/stage-backdrop.jpg";
    if (bgKey === activeIntroBgKey) {
      introBackdrop.classList.remove("is-thumb");
      introBackdrop.hidden = false;
      return;
    }
    activeIntroBgKey = bgKey;
    const seq = ++introBgLoadSeq;
    stopIntroBgVideo();
    introBackdrop.classList.remove("is-thumb");
    introBackdrop.hidden = false;
    if (introBgImg) {
      if (introBgImg.getAttribute("src") === "/stage-backdrop.jpg" && introBgImg.complete && introBgImg.naturalWidth > 0) {
        introBgImg.hidden = false;
        syncIntroMediaAspectClass(introBgImg, introBackdrop);
        introBgImg.classList.add("is-loaded");
      } else {
        void loadDecodedImage("/stage-backdrop.jpg").then(() => {
          if (seq !== introBgLoadSeq || !introBgImg) return;
          introBgImg.decoding = "sync";
          introBgImg.src = "/stage-backdrop.jpg";
          introBgImg.hidden = false;
          syncIntroMediaAspectClass(introBgImg, introBackdrop);
          introBgImg.classList.add("is-loaded");
        }).catch(() => {});
      }
    }
    return;
  }

  if (mode === "thumbnail") {
    const rawVid = String(intro?.videoId || "");
    const vidMatch = !rawVid && intro?.thumbnail
      ? String(intro.thumbnail).match(/\/vi\/([A-Za-z0-9_-]{11})\//)
      : null;
    const videoId = /^[A-Za-z0-9_-]{11}$/.test(rawVid)
      ? rawVid
      : (vidMatch ? vidMatch[1] : "");
    const bgKey = `thumb|${videoId}|${intro?.thumbnail || ""}`;
    if (bgKey === activeIntroBgKey) {
      if (introBgImg?.classList.contains("is-loaded")) {
        introBackdrop.classList.add("is-thumb");
        introBackdrop.hidden = false;
      }
      return;
    }
    stopIntroBgVideo();
    activeIntroBgKey = bgKey;
    const candidates = [
      videoId ? `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg` : "",
      videoId ? `https://i.ytimg.com/vi/${videoId}/sddefault.jpg` : "",
      intro?.thumbnail || "",
      videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : "",
    ].filter((u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx);
    if (!candidates.length) {
      clearIntroBackdrop();
      return;
    }
    const seq = ++introBgLoadSeq;
    const tryCandidate = (index) => {
      if (seq !== introBgLoadSeq) return;
      if (index >= candidates.length) {
        introBackdrop.hidden = true;
        introBackdrop.classList.remove("is-thumb");
        return;
      }
      const url = candidates[index];
      const probe = new Image();
      probe.onload = async () => {
        if (seq !== introBgLoadSeq) return;
        if (probe.naturalWidth < 200 || probe.naturalHeight < 120) {
          tryCandidate(index + 1);
          return;
        }
        if (typeof probe.decode === "function") {
          await probe.decode().catch(() => {});
        }
        if (seq !== introBgLoadSeq) return;
        if (introBgImg) {
          introBgImg.decoding = "sync";
          introBgImg.src = url;
          introBgImg.hidden = false;
          syncIntroMediaAspectClass(introBgImg, introBackdrop);
          introBgImg.classList.add("is-loaded");
        }
        introBackdrop.classList.add("is-thumb");
        introBackdrop.hidden = false;
      };
      probe.onerror = () => {
        tryCandidate(index + 1);
      };
      probe.src = url;
    };
    tryCandidate(0);
    return;
  }

  clearIntroBackdrop();
}

if (introBgImg) {
  introBgImg.addEventListener("load", () => {
    syncIntroMediaAspectClass(introBgImg, introBackdrop);
    introBgImg.classList.add("is-loaded");
  });
  introBgImg.addEventListener("error", () => {
    if (!introBgImg.hidden) clearIntroBackdrop();
  });
}
if (introBgVideo) {
  introBgVideo.addEventListener("loadedmetadata", () => {
    syncIntroMediaAspectClass(introBgVideo, introBackdrop);
  });
  introBgVideo.addEventListener("loadeddata", () => {
    syncIntroMediaAspectClass(introBgVideo, introBackdrop);
    introBgVideo.classList.add("is-loaded");
  });
  introBgVideo.addEventListener("error", () => {
    if (!introBgVideo.hidden) clearIntroBackdrop();
  });
}
if (idleBgImg) {
  idleBgImg.addEventListener("load", () => {
    syncIntroMediaAspectClass(idleBgImg, idleBackdrop);
    idleBgImg.classList.add("is-loaded");
  });
  if (idleBgImg.complete && idleBgImg.naturalWidth > 0) {
    syncIntroMediaAspectClass(idleBgImg, idleBackdrop);
    idleBgImg.classList.add("is-loaded");
  }
  idleBgImg.addEventListener("error", () => {
    if (!idleBgImg.hidden) {
      idleBgImg.hidden = true;
      idleBgImg.classList.remove("is-wide", "is-tall", "is-loaded");
    }
  });
}
if (idleBgVideo) {
  idleBgVideo.addEventListener("loadedmetadata", () => {
    syncIntroMediaAspectClass(idleBgVideo, idleBackdrop);
  });
  idleBgVideo.addEventListener("loadeddata", () => {
    syncIntroMediaAspectClass(idleBgVideo, idleBackdrop);
    idleBgVideo.classList.add("is-loaded");
  });
  idleBgVideo.addEventListener("error", () => {
    if (!idleBgVideo.hidden) stopIdleBgVideo();
  });
}
window.addEventListener("resize", () => {
  if (introBackdrop && !introBackdrop.hidden) {
    if (introBgImg && !introBgImg.hidden) syncIntroMediaAspectClass(introBgImg, introBackdrop);
    if (introBgVideo && !introBgVideo.hidden) syncIntroMediaAspectClass(introBgVideo, introBackdrop);
  }
  if (idleBackdrop && idle && !idle.hidden) {
    if (idleBgImg && !idleBgImg.hidden) syncIntroMediaAspectClass(idleBgImg, idleBackdrop);
    if (idleBgVideo && !idleBgVideo.hidden) syncIntroMediaAspectClass(idleBgVideo, idleBackdrop);
  }
}, { passive: true });

function stopIntroOverlay() {
  if (introTickTimer) {
    clearInterval(introTickTimer);
    introTickTimer = null;
  }
  activeIntroKey = null;
  lastIntroDigit = null;
  introLocalEndsAt = 0;
  pauseIntroBackdrop();
  if (screenIntro) {
    screenIntro.hidden = true;
    screenIntro.classList.remove("is-same-ticket");
  }
  if (introRingFg) introRingFg.classList.remove("is-animating");
  if (introRingWrap) introRingWrap.classList.remove("is-urgent");
}

function updateIntroCounter() {
  if (!introNum || !introRingWrap || !introLocalEndsAt) return;
  const digit = Math.max(1, Math.min(introMaxSec, Math.ceil((introLocalEndsAt - performance.now()) / 1000)));
  if (digit === lastIntroDigit) return;
  lastIntroDigit = digit;
  introNum.textContent = String(digit);
  introNum.classList.remove("is-tick");
  void introNum.offsetWidth;
  introNum.classList.add("is-tick");
  introRingWrap.classList.toggle("is-urgent", digit <= 3);
  if (digit <= 3) playCountdownTick(digit);
}

function renderIntro(nextState) {
  const intro = !nextState.current ? nextState.intro : null;
  if (!intro || !screenIntro) {
    stopIntroOverlay();
    return;
  }

  clearIdleTimer();
  idle.hidden = true;
  pauseIdleBgVideo();
  screenIntro.hidden = false;
  syncIntroBackdrop(intro, nextState?.displayPrefs || nextState?.settings);

  const isSameTicket = Boolean(intro.sameTicket);
  screenIntro.classList.toggle("is-same-ticket", isSameTicket);

  if (!videoTransitioning) preloadIntoStandby(intro.mediaUrl, intro.hlsUrl);

  if (isSameTicket) {
    if (introKicker) introKicker.textContent = "Lagu Berikutnya";
    if (introCallout) introCallout.hidden = true;
    if (introTicket) {
      introTicket.textContent = `${padNumber(intro.number)} · ${intro.label}`;
      introTicket.hidden = false;
    }
    if (introSub) introSub.textContent = "Tarik Napas Sebentar, Lagu ke-2 Segera Diputar";
  } else {
    if (introKicker) introKicker.textContent = "Antrian Berikutnya";
    if (introTicket) introTicket.hidden = true;
    if (introCallout) introCallout.hidden = false;
    if (introTicketNum) introTicketNum.textContent = padNumber(intro.number);
    if (introTicketLabel) introTicketLabel.textContent = intro.label;
    if (introSub) introSub.textContent = "Silakan Menuju ke Mic, Lagu Segera Dimulai";
  }

  if (introTitle) {
    introTitle.textContent = intro.title || "Judul Lagu";
  }

  const key = `${intro.ticketId}:${intro.slotNo}:${intro.startedAt}`;
  if (key !== activeIntroKey) {
    activeIntroKey = key;
    lastIntroDigit = null;
    introMaxSec = Math.max(1, Number(intro.totalSec) || 8);
    const remMs = Number.isFinite(Number(intro.remainingMs))
      ? Math.max(0, Number(intro.remainingMs))
      : introMaxSec * 1000;
    introLocalEndsAt = performance.now() + remMs;

    if (introRingFg) {
      const remSec = Math.max(1, remMs / 1000);
      introRingFg.style.setProperty("--intro-dur", `${remSec.toFixed(2)}s`);
      introRingFg.classList.remove("is-animating");
      void introRingFg.offsetWidth;
      introRingFg.classList.add("is-animating");
    }
    if (
      unlocked &&
      !intro.sameTicket &&
      state?.displayPrefs?.chimeEnabled !== false &&
      intro.ticketId !== lastChimedTicketId
    ) {
      lastChimedTicketId = intro.ticketId;
      playBellChime();
    }

    updateIntroCounter();
    if (introTickTimer) clearInterval(introTickTimer);
    introTickTimer = setInterval(() => {
      if (!state?.intro || state?.current) {
        stopIntroOverlay();
        return;
      }
      updateIntroCounter();
    }, 100);
  }
}

function getDeckRuntime(el) {
  if (!el) return { hls: null, mediaUrl: "" };
  let runtime = deckRuntime.get(el);
  if (!runtime) {
    runtime = { hls: null, mediaUrl: "" };
    deckRuntime.set(el, runtime);
  }
  return runtime;
}

function getStandbyDeck() {
  return videoDecks[1 - activeDeckIndex] || null;
}

function destroyDeckHls(el) {
  const runtime = getDeckRuntime(el);
  const hls = runtime.hls;
  runtime.hls = null;
  if (el === video) {
    activeHls = null;
    activeHlsFallbackMediaUrl = "";
  }
  if (!hls) return;
  try {
    hls.stopLoad();
  } catch {
    // Abaikan bila aliran sudah berhenti.
  }
  try {
    hls.detachMedia();
  } catch {
    // Abaikan pelepasan media lama.
  }
  try {
    hls.destroy();
  } catch {
    // Abaikan pembersihan instance lama.
  }
}

function destroyActiveHls() {
  destroyDeckHls(video);
}

function clearVideoMedia(el = video) {
  const runtime = getDeckRuntime(el);
  const hadMedia = Boolean(runtime.mediaUrl || runtime.hls || el.hasAttribute("src") || el.srcObject || el.readyState > 0);
  runtime.mediaUrl = "";
  destroyDeckHls(el);
  if (!hadMedia) return;
  el.pause();
  el.srcObject = null;
  el.removeAttribute("src");
  el.load();
}

function showTransitionLoading(nextState) {
  if (!stageLoading) return;
  if (stageLoadingHideRaf) {
    cancelAnimationFrame(stageLoadingHideRaf);
    stageLoadingHideRaf = 0;
  }
  const next = nextState?.queue?.[0] || null;
  const firstSlot = next?.slots?.find((s) => ["ready", "preparing"].includes(s.status));
  const title = getSlotDisplayTitle(firstSlot) || "Menyiapkan Lagu Berikutnya";
  stageLoading.classList.remove("is-error");
  loadingMetaKey = `transition:${next?.id || "none"}:${firstSlot?.slotNo || 0}`;
  const kicker = stageLoading.querySelector(".stage-loading-kicker");
  if (kicker) kicker.textContent = "Antrian Berikutnya";
  if (stageLoadingThumb) {
    stageLoadingThumb.removeAttribute("src");
    stageLoadingThumb.hidden = true;
  }
  if (stageLoadingTitle) stageLoadingTitle.textContent = title;
  if (stageLoadingMeta) {
    stageLoadingMeta.textContent = next ? `${padNumber(next.number)} · ${next.label || ""}` : "";
  }
  stageLoading.hidden = false;
}

function syncStageLoading(forceShow = false) {
  if (!stageLoading) return;
  const current = state?.current;
  if (!current || state?.intro) {
    if (stageLoadingHideRaf) {
      cancelAnimationFrame(stageLoadingHideRaf);
      stageLoadingHideRaf = 0;
    }
    if (!state?.intro && (inTransitionLoading || currentKey !== null) && state?.queue?.length) {
      return;
    }
    stageLoading.classList.remove("is-error");
    stageLoading.hidden = true;
    stageLoadingThumb?.removeAttribute("src");
    return;
  }
  const hasPlaybackError = Boolean(current.playbackError);
  stageLoading.classList.toggle("is-error", hasPlaybackError);
  if (!hasPlaybackError && video.readyState >= 2 && currentKey) {
    firstFrameKey = currentKey;
  }
  const hasRenderedFirstFrame = Boolean(currentKey && firstFrameKey === currentKey);
  const frameReady = !hasPlaybackError && (video.readyState >= 2 || hasRenderedFirstFrame) && !forceShow;
  if (frameReady) {
    if (!stageLoading.hidden && !stageLoadingHideRaf) {
      const targetKey = currentKey;
      stageLoadingHideRaf = requestAnimationFrame(() => {
        stageLoadingHideRaf = 0;
        if (currentKey === targetKey && state?.current && !state.current.playbackError) {
          stageLoading.hidden = true;
          stageLoadingThumb?.removeAttribute("src");
        }
      });
    }
    return;
  }
  if (stageLoadingHideRaf) {
    cancelAnimationFrame(stageLoadingHideRaf);
    stageLoadingHideRaf = 0;
  }
  stageLoading.hidden = false;
  const key = `${current.ticketId}:${current.slotNo}:${current.startedAt}:${hasPlaybackError ? "err" : "load"}`;
  if (key === loadingMetaKey) return;
  loadingMetaKey = key;
  const kicker = stageLoading.querySelector(".stage-loading-kicker");
  if (kicker) {
    kicker.textContent = hasPlaybackError ? "Pemutaran Terganggu" : "Menyiapkan Lagu";
  }
  if (stageLoadingThumb) {
    if (current.thumbnail) {
      stageLoadingThumb.src = current.thumbnail;
      stageLoadingThumb.hidden = false;
    } else {
      stageLoadingThumb.removeAttribute("src");
      stageLoadingThumb.hidden = true;
    }
  }
  if (stageLoadingTitle) stageLoadingTitle.textContent = current.title || "Judul Lagu";
  if (stageLoadingMeta) {
    stageLoadingMeta.textContent = hasPlaybackError
      ? `${padNumber(current.number)} · ${current.label || ""} · Menunggu operator memuat ulang`
      : `${padNumber(current.number)} · ${current.label || ""}`;
  }
}

function hasBufferedAhead(el, minSec = 1.0) {
  if (!el || !el.buffered || !el.buffered.length) return false;
  const now = Number(el.currentTime) || 0;
  const duration = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
  for (let i = 0; i < el.buffered.length; i += 1) {
    const start = el.buffered.start(i);
    const end = el.buffered.end(i);
    if (now >= start - 0.1 && now <= end + 0.1) {
      if (duration > 0 && end >= duration - 0.35) return true;
      return end - now >= minSec;
    }
  }
  return false;
}

function preloadIntoStandby(mediaUrl, hlsUrl) {
  if (!mediaUrl) return;
  if (isLowMemDisplay()) {
    if (videoTransitioning || state?.current) return;
    const primary = videoDecks[0];
    if (!primary) return;
    video = primary;
    activeDeckIndex = 0;
    const runtime = getDeckRuntime(primary);
    if (runtime.mediaUrl === mediaUrl) return;
    if (runtime.mediaUrl || primary.hasAttribute("src") || primary.readyState > 0) {
      clearVideoMedia(primary);
    }
    primary.pause();
    setVideoMedia(mediaUrl, hlsUrl, primary);
    return;
  }
  const standby = getStandbyDeck();
  if (!standby) return;
  const runtime = getDeckRuntime(standby);
  if (runtime.mediaUrl === mediaUrl) return;
  standby.pause();
  setVideoMedia(mediaUrl, hlsUrl, standby);
}

function swapToStandbyDeck() {
  const oldDeck = video;
  const nextDeck = getStandbyDeck();
  if (!nextDeck || nextDeck === oldDeck) return;
  cancelMediaFade(oldDeck);
  oldDeck.pause();
  oldDeck.classList.remove("is-active");
  oldDeck.setAttribute("aria-hidden", "true");
  nextDeck.classList.add("is-active");
  nextDeck.removeAttribute("aria-hidden");
  activeDeckIndex = 1 - activeDeckIndex;
  video = nextDeck;
  const runtime = getDeckRuntime(nextDeck);
  activeHls = runtime.hls || null;
  activeHlsFallbackMediaUrl = runtime.mediaUrl || "";
  if (activeHls) {
    const limits = getHlsBufferLimits(false);
    activeHls.config.backBufferLength = limits.backBufferLength;
    activeHls.config.maxBufferLength = limits.maxBufferLength;
    activeHls.config.maxMaxBufferLength = limits.maxMaxBufferLength;
    activeHls.config.maxBufferSize = limits.maxBufferSize;
    if (activeHls.started === false && state?.playback && !state.playback.paused) {
      try {
        activeHls.startLoad();
      } catch {
        // Abaikan bila aliran belum siap dimuat.
      }
    }
  }
  clearVideoMedia(oldDeck);
}

function fallbackToProgressiveMedia(hls, mediaUrl) {
  if (hls !== activeHls) return;
  const fallbackUrl = mediaUrl || activeHlsFallbackMediaUrl;
  const resumeTo =
    Number.isFinite(video.currentTime) && video.currentTime > 0.5 ? video.currentTime : 0;
  mediaFallbackGuardUntil = Date.now() + 800;
  destroyActiveHls();
  if (!fallbackUrl) return;
  if (resumeTo > 0.5) resumeAt = Math.max(resumeAt, resumeTo);
  mediaFallbackGuardUntil = 0;
  getDeckRuntime(video).mediaUrl = fallbackUrl;
  video.src = fallbackUrl;
  video.load();
  syncStageLoading();
  const isActiveCurrent =
    state?.current && currentKey && getCurrentKeyFor(state.current) === currentKey;
  if (isActiveCurrent && unlocked && !state.playback?.paused && !video.ended) {
    if (video.readyState < 1) playAfterSeek = true;
    void playCurrent({ resumeFade: true }).catch(() => {});
  }
}

function attachHlsMedia(mediaUrl, hlsUrl, el = video) {
  const runtime = getDeckRuntime(el);
  runtime.mediaUrl = mediaUrl;
  if (typeof Hls === "undefined" || !Hls.isSupported()) {
    el.src = mediaUrl;
    el.load();
    return;
  }
  el.removeAttribute("src");
  el.load();

  const isStandby = el !== video;
  const limits = getHlsBufferLimits(isStandby);
  const hls = new Hls({
    enableWorker: false,
    backBufferLength: limits.backBufferLength,
    maxBufferLength: limits.maxBufferLength,
    maxMaxBufferLength: limits.maxMaxBufferLength,
    maxBufferSize: limits.maxBufferSize,
    startFragPrefetch: !isLowMemDisplay(),
    maxFragLookUpTolerance: 0.05,
    nudgeMaxRetry: 8,
    fragLoadingTimeOut: 10000,
    manifestLoadingTimeOut: 8000,
    fragLoadingMaxRetry: 4,
    fragLoadingRetryDelay: 500,
  });
  runtime.hls = hls;
  if (el === video) {
    activeHls = hls;
    activeHlsFallbackMediaUrl = mediaUrl;
  }
  let mediaRecovered = false;
  let networkRecovered = 0;
  hls.on(Hls.Events.ERROR, (_event, data) => {
    if (runtime.hls !== hls || !data?.fatal) return;
    if (el !== video) {
      destroyDeckHls(el);
      runtime.mediaUrl = "";
      return;
    }
    if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRecovered < 2) {
      networkRecovered += 1;
      try {
        hls.startLoad();
        return;
      } catch {
        // Turun ke aliran progresif di bawah.
      }
    }
    if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
      mediaRecovered = true;
      try {
        hls.recoverMediaError();
        return;
      } catch {
        // Turun ke aliran progresif di bawah.
      }
    }
    fallbackToProgressiveMedia(hls, mediaUrl);
  });
  hls.on(Hls.Events.MEDIA_ATTACHED, () => {
    if (runtime.hls === hls) hls.loadSource(hlsUrl);
  });
  hls.on(Hls.Events.MANIFEST_PARSED, () => {
    if (runtime.hls !== hls || el !== video) return;
    if (!state?.current || !currentKey || getCurrentKeyFor(state.current) !== currentKey) return;
    if (unlocked && !state.playback?.paused && !videoTransitioning && !seekBuffering && el.paused && !el.ended) {
      playAfterSeek = false;
      void playCurrent();
    }
  });
  hls.attachMedia(el);
}

function setVideoMedia(mediaUrl, hlsUrl = null, el = video) {
  if (!mediaUrl) {
    clearVideoMedia(el);
    return;
  }
  destroyDeckHls(el);
  const runtime = getDeckRuntime(el);
  runtime.mediaUrl = mediaUrl;
  if (hlsUrl) {
    attachHlsMedia(mediaUrl, hlsUrl, el);
    return;
  }
  el.src = mediaUrl;
  el.load();
}

function getCurrentKeyFor(current) {
  if (!current) return null;
  return `${current.ticketId}:${current.slotNo}:${current.videoId}:${current.startedAt}`;
}

function applyVideoState(nextState, { hadIntro = false } = {}) {
  if (!nextState || videoTransitioning) return;
  const current = nextState.current;
  const intro = !current ? nextState.intro : null;

  if (current) {
    inTransitionLoading = false;
    if (current.playbackError) {
      clearIdleTimer();
      idle.hidden = true;
      pauseIdleBgVideo();
      screenPause.hidden = true;
      cancelMediaFade(video);
      clearSeekBuffering();
      resetPlaybackWatchdog();
      videoPauseFading = false;
      videoTailFading = false;
      videoNeedsFadeIn = false;
      currentLoadStartedAt = 0;
      currentKey = getCurrentKeyFor(current);
      firstFrameKey = "";
      mediaFallbackGuardUntil = Date.now() + 800;
      if (getDeckRuntime(video).mediaUrl || video.hasAttribute("src")) clearVideoMedia(video);
      const standby = getStandbyDeck();
      if (standby && (getDeckRuntime(standby).mediaUrl || standby.hasAttribute("src"))) {
        clearVideoMedia(standby);
      }
      applyPlayback(nextState.playback);
      syncStageLoading(true);
      return;
    }
    clearIdleTimer();
    idle.hidden = true;
    pauseIdleBgVideo();
    loadCurrent(current);
    applyPlayback(nextState.playback);
  } else if (intro) {
    inTransitionLoading = false;
    endingChimedKey = null;
    screenPause.hidden = true;
    cancelMediaFade(video);
    videoPauseFading = false;
    videoTailFading = false;
    videoNeedsFadeIn = false;
    if (getDeckRuntime(video).mediaUrl) clearVideoMedia();
    preloadIntoStandby(intro.mediaUrl, intro.hlsUrl);
    applyPlayback(nextState.playback);
  } else {
    endingChimedKey = null;
    screenPause.hidden = true;
    applyPlayback(nextState.playback);
    if ((currentKey !== null || hadIntro || inTransitionLoading) && nextState.queue.length) {
      if (currentKey !== null) video.pause();
      inTransitionLoading = true;
      renderIdle(nextState);
      showTransitionLoading(nextState);
      scheduleIdle(1800);
    } else {
      inTransitionLoading = false;
      showIdle();
      if (currentKey !== null) releaseVideo();
      renderIdle(nextState);
    }
  }
}

function maybeRunHygieneReload(nextState) {
  if (hygieneReloadScheduled || !autoUnlockedOnBoot || !nextState) return false;
  if (nextState.current || nextState.intro || nextState.searchMirror?.active || videoTransitioning) {
    return false;
  }
  const low = isLowMemDisplay();
  const hasQueue = Array.isArray(nextState.queue) && nextState.queue.length > 0;
  const heapMb = (performance?.memory?.usedJSHeapSize || 0) / (1024 * 1024);
  const shouldReload = low
    ? (!hasQueue && songsPlayedSinceLoad >= LOW_MEM_IDLE_RELOAD_SONGS) ||
      songsPlayedSinceLoad >= LOW_MEM_BUSY_RELOAD_SONGS ||
      heapMb >= 90
    : (!hasQueue && songsPlayedSinceLoad >= STD_IDLE_RELOAD_SONGS) || heapMb >= 160;
  if (!shouldReload) return false;

  hygieneReloadScheduled = true;
  releaseVideo();
  resetAllBgmDecks();
  if (events) {
    events.close();
    events = null;
  }
  setTimeout(() => window.location.reload(), 120);
  return true;
}

function render(nextState) {
  if (nextState?.settings?.playerMode === "mpv") {
    document.body.classList.remove("has-current");
    if (screenProgress) screenProgress.hidden = true;
    clearVideoMedia(video);
    clearVideoMedia(videoAlt);
    stopBgm();
    renderSearchMirror({ active: false, results: [] });
    if (stageLoading) stageLoading.hidden = true;
    if (idleKicker) idleKicker.textContent = "Layar utama sedang aktif di pemutar TV";
    syncIdleBackdrop(nextState?.displayPrefs || nextState?.settings);
    showIdle();
    return;
  }
  const current = nextState.current;
  const intro = !current ? nextState.intro : null;
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.dataset.lowMem = isLowMemDisplay() ? "1" : "0";
  }
  if (!current && !intro && maybeRunHygieneReload(nextState)) return;
  document.body.classList.toggle("has-current", Boolean(current));
  if (screenProgress) screenProgress.hidden = !current;

  if (!isCrossfadeEnabled() && videoTransitioning) {
    cancelMediaFade(video);
    videoTransitioning = false;
  }

  const desiredKey = getCurrentKeyFor(current);
  const isSwitchingOutPlayingVideo =
    !videoTransitioning &&
    !current?.playbackError &&
    currentKey !== null &&
    desiredKey !== currentKey &&
    isCrossfadeEnabled() &&
    !nextState.playback?.muted &&
    !video.paused &&
    !video.ended &&
    video.readyState >= 1 &&
    video.volume > 0.04;

  if (isSwitchingOutPlayingVideo) {
    videoTransitioning = true;
    videoPauseFading = false;
    videoTailFading = false;
    clearIdleTimer();
    let outgoingNetworkQuiet = !activeHls;
    if (activeHls && hasBufferedAhead(video, 1.0)) {
      try {
        activeHls.stopLoad();
        outgoingNetworkQuiet = true;
      } catch {
        // Abaikan bila aliran sudah berhenti.
      }
    }
    const incoming = current || intro;
    const incomingIsLocal = String(incoming?.mediaUrl || "").includes("src=file");
    if (!isLowMemDisplay() && incoming?.mediaUrl && (incomingIsLocal || outgoingNetworkQuiet)) {
      preloadIntoStandby(incoming.mediaUrl, incoming.hlsUrl);
    }
    fadeMediaVolume(video, 0, VIDEO_SKIP_FADE_MS, {
      onDone: () => {
        videoTransitioning = false;
        applyVideoState(state);
      },
    });
  }

  renderSearchMirror(nextState.searchMirror);
  renderDock(nextState);
  syncBgm(nextState);
  prewarmIntroBackdrop(nextState?.displayPrefs || nextState?.settings);

  const hadIntroBeforeRender = Boolean(activeIntroKey);
  if (current && !intro && !videoTransitioning) {
    applyVideoState(nextState, { hadIntro: hadIntroBeforeRender });
    syncStageLoading();
    renderIntro(nextState);
  } else {
    renderIntro(nextState);
    if (!videoTransitioning) {
      applyVideoState(nextState, { hadIntro: hadIntroBeforeRender });
    } else if (!current && !intro) {
      renderIdle(nextState);
      if (!nextState.queue.length) showIdle();
    }
    syncStageLoading();
  }
  maybePreloadNext(nextState);
}

function loadCurrent(current) {
  const key = getCurrentKeyFor(current);
  if (key === currentKey) return;

  songsPlayedSinceLoad += 1;
  mediaFallbackGuardUntil = 0;
  cancelMediaFade(video);
  clearSeekBuffering();
  resetPlaybackWatchdog();
  videoPauseFading = false;
  videoTailFading = false;
  videoNeedsFadeIn = isCrossfadeEnabled();
  firstFrameKey = "";
  currentKey = key;
  lockedVideoLoudnessDb = current?.loudnessDb ?? null;
  endingChimedKey = null;
  endedKey = null;
  errorKey = null;
  decodeRetryKey = null;
  currentLoadStartedAt = Date.now();
  currentStartupFallbackDone = false;
  const playback = state?.playback;
  resumeAt = playback?.active ? Math.max(0, Number(playback.position) || 0) : 0;
  appliedSeekId = Number(playback?.seekId) || 0;
  playAfterSeek = false;
  progressBar.style.width = "0%";

  const lowMem = isLowMemDisplay();
  if (lowMem) {
    const primary = videoDecks[0];
    const alt = videoDecks[1];
    if (alt && (getDeckRuntime(alt).mediaUrl || alt.hasAttribute("src") || alt.readyState > 0)) {
      clearVideoMedia(alt);
    }
    if (primary) {
      video = primary;
      activeDeckIndex = 0;
      const runtime = getDeckRuntime(primary);
      activeHls = runtime.hls || null;
      activeHlsFallbackMediaUrl = runtime.mediaUrl || "";
    }
  }
  const activeRuntime = getDeckRuntime(video);
  const standby = lowMem ? null : getStandbyDeck();
  const targetDeckReady =
    activeRuntime.mediaUrl === current.mediaUrl
      ? video.readyState >= 2
      : Boolean(!lowMem && standby && !standby.error && getDeckRuntime(standby).mediaUrl === current.mediaUrl && standby.readyState >= 2);
  if (!targetDeckReady) {
    syncStageLoading(true);
  }
  if (activeRuntime.mediaUrl === current.mediaUrl && video.readyState >= 1) {
    // Media yang sama masih terpasang di deck aktif: ulangi dari posisi awal tanpa memuat ulang.
    const targetPos = resumeAt > 0.5 ? resumeAt : 0;
    try {
      video.currentTime = targetPos;
    } catch {
      // Biarkan posisi lama bila belum bisa di-seek.
    }
    resumeAt = 0;
  } else if (lowMem) {
    clearVideoMedia(video);
    setVideoMedia(current.mediaUrl, current.hlsUrl, video);
  } else {
    const standbyReady =
      standby &&
      !standby.error &&
      getDeckRuntime(standby).mediaUrl === current.mediaUrl;
    if (!standbyReady) {
      setVideoMedia(current.mediaUrl, current.hlsUrl, standby || video);
    }
    swapToStandbyDeck();
  }

  video.muted = Boolean(playback?.muted);
  video.volume = getVideoSettingVolume(playback, current);
  syncStageLoading(video.readyState < 2);
  if (playback?.paused) {
    screenPause.hidden = false;
    revealDockFor(DOCK_INTRO_MS);
  } else if (video.readyState < 1) {
    playAfterSeek = true;
  } else {
    void playCurrent();
  }
}

function clearIdleTimer() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdle(delayMs = IDLE_DELAY_MS) {
  clearIdleTimer();
  idleTimer = setTimeout(() => {
    if (state?.current) return;
    showIdle();
    releaseVideo();
  }, delayMs);
}

function showIdle() {
  clearIdleTimer();
  inTransitionLoading = false;
  idle.hidden = false;
  if (idleBgVideo && !idleBgVideo.hidden && idleBgVideo.hasAttribute("src") && idleBgVideo.paused) {
    void idleBgVideo.play().catch(() => {});
  }
}

function releaseVideo() {
  cancelMediaFade(video);
  clearSeekBuffering();
  resetPlaybackWatchdog();
  inTransitionLoading = false;
  videoPauseFading = false;
  videoTailFading = false;
  videoNeedsFadeIn = false;
  firstFrameKey = "";
  currentKey = null;
  lockedVideoLoudnessDb = null;
  endedKey = null;
  errorKey = null;
  decodeRetryKey = null;
  currentLoadStartedAt = 0;
  currentStartupFallbackDone = false;
  progressBar.style.width = "0%";
  loadingMetaKey = "";
  if (stageLoading) stageLoading.hidden = true;
  clearVideoMedia();
  const standby = getStandbyDeck();
  if (standby) clearVideoMedia(standby);
}

function renderIdle(nextState) {
  syncIdleBackdrop(nextState?.displayPrefs || nextState?.settings);
  const queue = Array.isArray(nextState?.queue) ? nextState.queue : [];
  const hasQueue = queue.length > 0;
  idle.classList.toggle("has-queue", hasQueue);
  const title = idle.querySelector("h1");
  const copy = idle.querySelector(".idle-copy");
  if (idleKicker) {
    idleKicker.hidden = !hasQueue;
    if (hasQueue) idleKicker.textContent = "Antrian Berikutnya";
  }
  title.textContent = hasQueue ? "Lagu Segera Dimulai" : "Silakan Pilih Lagu";
  copy.textContent = hasQueue
    ? "Meja Berikut Bersiap ke Mic Saat Nomor Dipanggil"
    : "Sebutkan Judul Lagu dan Nomor Meja ke Operator";
  if (idleNotes) idleNotes.hidden = hasQueue;
  if (idleQueue) idleQueue.hidden = !hasQueue;

  idleQueue.replaceChildren();
  queue.slice(0, 4).forEach((ticket, idx) => {
    const row = document.createElement("div");
    row.className = idx === 0 ? "idle-queue-row is-next" : "idle-queue-row";
    const num = document.createElement("span");
    num.className = "idle-queue-num";
    num.textContent = padNumber(ticket.number);
    const table = document.createElement("span");
    table.className = "idle-queue-table";
    table.textContent = ticket.label || "";
    const song = document.createElement("span");
    song.className = "idle-queue-song";
    const firstSlot = [...(ticket.slots || [])]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find(isPlayable);
    song.textContent = firstSlot ? getSlotDisplayTitle(firstSlot) : "";
    row.append(num, table, song);
    idleQueue.append(row);
  });
}

function isPlayable(slot) {
  return ["ready", "preparing"].includes(slot.status) || Boolean(slot.pending);
}

function getNextItem(nextState) {
  const current = nextState.current;
  if (!current) return null;

  const tickets = [...nextState.queue].sort(
    (a, b) =>
      (Number(a.queueOrder ?? a.number) || 0) - (Number(b.queueOrder ?? b.number) || 0) ||
      a.number - b.number,
  );
  const currentTicket = tickets.find((ticket) => ticket.id === current.ticketId);

  if (currentTicket) {
    const laterSlot = [...currentTicket.slots]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((slot) => slot.slotNo !== current.slotNo && isPlayable(slot));
    if (laterSlot) {
      return { ticket: currentTicket, slot: laterSlot, sameTicket: true };
    }
  }

  for (const ticket of tickets) {
    if (ticket.id === current.ticketId) continue;
    const slot = [...ticket.slots]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find(isPlayable);
    if (slot) return { ticket, slot, sameTicket: false };
  }

  return null;
}

function maybePreloadNext(nextState) {
  if (!nextState) return;
  // Selama lagu lama masih fade-out, jangan mulai memuat stream berikutnya:
  // dua stream bersamaan berebut bandwidth dan membuat lagu yang sedang
  // berputar tersendat. Setelah fade selesai preload dilanjutkan otomatis.
  if (videoTransitioning) return;
  if (nextState.intro) {
    preloadIntoStandby(nextState.intro.mediaUrl, nextState.intro.hlsUrl);
    return;
  }
  const current = nextState.current;
  if (!current || current.playbackError) return;
  if (isLowMemDisplay()) return;
  const duration =
    Number(current.duration) || (Number.isFinite(video.duration) ? video.duration : 0);
  const position = Number.isFinite(video.currentTime) ? video.currentTime : 0;
  const remaining = duration > 0 ? duration - position : Infinity;
  const item = getNextItem(nextState);
  const slot = item?.slot;
  if (!item || !slot || slot.status !== "ready" || slot.pending || !slot.videoId) return;
  if (
    item.ticket.id === current.ticketId &&
    slot.slotNo === current.slotNo &&
    slot.videoId === current.videoId
  ) {
    return;
  }
  // Lagu lokal tidak memakai bandwidth jaringan, jadi stream berikutnya
  // disiapkan sejak awal (bukan menunggu 8 detik terakhir) supaya saat di-skip
  // deck standby sudah siap dan tidak ada jeda. Saat lagu aktif berupa stream,
  // preload stream berikutnya tetap ditahan sampai 8 detik terakhir agar dua
  // stream tidak berebut bandwidth dan lagu yang sedang diputar tidak tersendat.
  const currentIsLocal = String(current.mediaUrl || "").includes("src=file");
  const aheadLimit = slot.streaming
    ? currentIsLocal
      ? Infinity
      : PRELOAD_STREAM_AHEAD_SEC
    : PRELOAD_LOCAL_AHEAD_SEC;
  if (remaining > aheadLimit) return;
  const source = slot.streaming ? "stream" : "file";
  const mediaUrl = `/media/${item.ticket.id}/${slot.slotNo}?v=${encodeURIComponent(slot.videoId)}&src=${source}`;
  const hlsUrl =
    slot.streaming && slot.streamProtocol !== "progressive"
      ? `/hls/${item.ticket.id}/${slot.slotNo}/manifest.m3u8?v=${encodeURIComponent(slot.videoId)}`
      : null;
  preloadIntoStandby(mediaUrl, hlsUrl);
}

function updateProgress() {
  if (!state?.current) return;
  const duration =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Number(state.current.duration) || 0;
  const progress = duration ? (video.currentTime / duration) * 100 : 0;
  progressBar.style.width = `${Math.min(100, Math.max(0, progress))}%`;
}

for (const deck of videoDecks) {
  deck.addEventListener("playing", () => {
    if (deck !== video) return;
    currentLoadStartedAt = 0;
    hideUnlock();
    syncStageLoading();
    if (!state?.current || !currentKey) return;
    revealDockFor(DOCK_INTRO_MS);
    if (state?.displayPrefs?.chimeEnabled !== false && state.current.ticketId !== lastChimedTicketId) {
      lastChimedTicketId = state.current.ticketId;
      playBellChime();
    }
  });

  deck.addEventListener("loadeddata", () => {
    if (deck !== video) return;
    syncStageLoading();
    maybeResumeAfterSeekBuffer();
    if (
      state?.current &&
      currentKey &&
      unlocked &&
      !state.playback?.paused &&
      !videoTransitioning &&
      !playAfterSeek &&
      !seekBuffering &&
      deck.paused &&
      !deck.ended
    ) {
      void playCurrent();
    }
  });

  deck.addEventListener("canplay", () => {
    if (deck !== video) return;
    syncStageLoading();
    maybeResumeAfterSeekBuffer();
  });

  deck.addEventListener("canplaythrough", () => {
    if (deck !== video) return;
    maybeResumeAfterSeekBuffer();
  });

  deck.addEventListener("progress", () => {
    if (deck !== video) return;
    maybeResumeAfterSeekBuffer();
  });

  deck.addEventListener("emptied", () => {
    if (deck !== video) return;
    if (state?.current && firstFrameKey !== currentKey) syncStageLoading(true);
  });

  deck.addEventListener("timeupdate", () => {
    if (deck !== video) return;
    lastWatchdogTime = Number(video.currentTime) || 0;
    lastWatchdogMovedAt = Date.now();
    updateProgress();
    updateDockVisibility();
    if (
      state?.current &&
      isCrossfadeEnabled() &&
      !state?.playback?.muted &&
      !videoTransitioning &&
      !videoPauseFading &&
      !video.paused &&
      Number.isFinite(video.duration) &&
      video.duration > 12
    ) {
      const rem = video.duration - video.currentTime;
      const targetVol = getVideoSettingVolume(state?.playback);
      if (rem > 0 && rem <= VIDEO_END_FADE_SEC) {
        videoTailFading = true;
        cancelMediaFade(video);
        const ratio = Math.max(0.02, Math.min(1, rem / VIDEO_END_FADE_SEC));
        video.volume = targetVol * Math.pow(ratio, 1.35);
      } else if (videoTailFading) {
        videoTailFading = false;
        fadeMediaVolume(video, targetVol, 320);
      }
    } else if (videoTailFading) {
      videoTailFading = false;
    }
    if (Date.now() - lastPreloadCheckAt >= 1000) {
      lastPreloadCheckAt = Date.now();
      maybePreloadNext(state);
    }
    if (Date.now() - lastProgressSentAt >= 1000) {
      void reportProgress();
    }
  });

  deck.addEventListener("loadedmetadata", () => {
    if (deck !== video) return;
    applyResume();
    updateProgress();
    updateDockVisibility();
    if (playAfterSeek) {
      playAfterSeek = false;
      if (unlocked && !state?.playback?.paused && !videoTransitioning && !seekBuffering) {
        void playCurrent();
      }
    }
  });

  deck.addEventListener("seeked", () => {
    if (deck !== video) return;
    maybeResumeAfterSeekBuffer();
    updateProgress();
    updateDockVisibility();
    void reportProgress();
  });

  deck.addEventListener("pause", () => {
    if (deck !== video) return;
    updateDockVisibility();
    void reportProgress();
  });

  deck.addEventListener("play", () => {
    if (deck !== video) return;
    updateDockVisibility();
    void reportProgress();
  });

  deck.addEventListener("ended", () => {
    if (deck !== video) return;
    reportTrackEnded();
  });

  deck.addEventListener("error", () => {
    if (deck !== video) {
      if (getDeckRuntime(deck).mediaUrl) clearVideoMedia(deck);
      return;
    }
    if (Date.now() < mediaFallbackGuardUntil) return;
    if (!state?.current || state.current.playbackError || videoTransitioning || errorKey === currentKey || getCurrentKeyFor(state.current) !== currentKey) return;
    const errMsg = String(video.error?.message || "");
    const isDecodeErr = video.error?.code === 3 || /DECODE|PIPELINE_ERROR/i.test(errMsg);
    if (activeHls && !isDecodeErr) return;
    if (isDecodeErr && decodeRetryKey !== currentKey) {
      decodeRetryKey = currentKey;
      const retryKey = currentKey;
      const retryMediaUrl = state.current.mediaUrl;
      const rawPos =
        Number.isFinite(video.currentTime) && video.currentTime > 0.5
          ? video.currentTime
          : Math.max(0, Number(state?.playback?.position) || 0);
      const retryPos = rawPos > 2 ? rawPos - 1 : 0;
      mediaFallbackGuardUntil = Date.now() + 1200;
      clearVideoMedia(getStandbyDeck());
      clearVideoMedia(video);
      setTimeout(() => {
        if (
          currentKey !== retryKey ||
          !state?.current ||
          state.current.playbackError ||
          getCurrentKeyFor(state.current) !== retryKey
        ) {
          return;
        }
        currentLoadStartedAt = Date.now();
        resumeAt = retryPos;
        const sep = String(retryMediaUrl || "").includes("?") ? "&" : "?";
        const retryUrl = `${retryMediaUrl}${sep}decode_retry=1&refresh=1&t=${Date.now()}`;
        mediaFallbackGuardUntil = 0;
        getDeckRuntime(video).mediaUrl = retryMediaUrl;
        video.src = retryUrl;
        video.load();
        syncStageLoading();
        if (!state.playback?.paused) {
          if (video.readyState < 1) playAfterSeek = true;
          void playCurrent({ resumeFade: true }).catch(() => {});
        }
      }, 450);
      return;
    }
    errorKey = currentKey;
    const message = errMsg || "Video gagal diputar.";
    void post("/api/play/error", {
      message,
      ticketId: state.current.ticketId,
      slotNo: state.current.slotNo,
      startedAt: state.current.startedAt,
    }).catch(() => {
      errorKey = null;
    });
  });
}

for (const deck of bgmDecks) {
  deck.addEventListener("playing", () => {
    const meta = getDeckMeta(deck);
    if (meta) meta.retryCount = 0;
    bgmConsecutiveErrors = 0;
    clearBgmErrorCooldown();
  });

  deck.addEventListener("loadedmetadata", () => {
    const meta = getDeckMeta(deck);
    if (!meta || !meta.trackId || bgmFadeOutPending) return;
    if (meta.pendingSeek > 0.5) {
      seekBgmDeckTo(deck, meta.pendingSeek);
    }
    if (
      unlocked &&
      deck === getActiveBgmDeck() &&
      deck.paused &&
      state?.bgm?.playingTrack &&
      !state?.current
    ) {
      void playBgmDeck(deck);
    }
  });

  deck.addEventListener("timeupdate", () => {
    const track = state?.bgm?.playingTrack;
    const meta = getDeckMeta(deck);
    if (
      deck !== getActiveBgmDeck() ||
      !track ||
      state?.current ||
      deck.paused ||
      !meta?.trackId ||
      meta.trackId !== track.id ||
      bgmFadeOutPending
    ) {
      return;
    }

    if (
      isCrossfadeEnabled() &&
      bgmDecks.length > 1 &&
      !state?.playback?.muted &&
      Number.isFinite(deck.duration) &&
      deck.duration > 15
    ) {
      const rem = deck.duration - deck.currentTime;
      const trigKey = `${track.id}:${appliedBgmSeekId}`;
      if (rem > 0 && rem <= BGM_CROSSFADE_NATURAL_SEC && bgmEndedKey !== trigKey) {
        bgmEndedKey = trigKey;
        bgmNaturalNextPending = true;
        void post("/api/bgm/next", {
          fromTrackId: track.id,
          fromSeekId: appliedBgmSeekId,
        }).catch(() => {
          bgmEndedKey = null;
          bgmNaturalNextPending = false;
        });
      }
    }

    if (meta.pendingSeek > 0.5) return;

    if (deck.currentTime > 0) {
      meta.lastPosition = deck.currentTime;
    }

    if (Date.now() - lastBgmProgressAt < 1000) return;
    lastBgmProgressAt = Date.now();
    void post("/api/bgm/progress", {
      trackId: meta.trackId,
      position: Math.max(0, Number(deck.currentTime) || 0),
    }).catch(() => {});
  });

  deck.addEventListener("ended", () => {
    if (deck !== getActiveBgmDeck()) {
      resetBgmDeck(deck);
      return;
    }
    const track = state?.bgm?.playingTrack;
    if (!track || state?.current) return;
    const trigKey = `${track.id}:${appliedBgmSeekId}`;
    if (bgmEndedKey === trigKey) return;
    bgmEndedKey = trigKey;
    bgmNaturalNextPending = false;
    void post("/api/bgm/next", {
      fromTrackId: track.id,
      fromSeekId: appliedBgmSeekId,
    }).catch(() => {
      bgmEndedKey = null;
    });
  });

  deck.addEventListener("error", () => {
    if (deck !== getActiveBgmDeck()) {
      resetBgmDeck(deck);
      return;
    }
    const track = state?.bgm?.playingTrack;
    const meta = getDeckMeta(deck);
    if (
      track &&
      !state?.current &&
      meta &&
      meta.trackId === track.id &&
      !bgmFadeOutPending &&
      meta.retryCount < 2
    ) {
      meta.retryCount += 1;
      const resumePos = Math.max(
        Number(meta.lastPosition) || 0,
        Number(state?.bgm?.position) || 0,
      );
      if (meta.retryTimer) clearTimeout(meta.retryTimer);
      meta.retryTimer = setTimeout(() => {
        meta.retryTimer = null;
        if (
          deck !== getActiveBgmDeck() ||
          state?.current ||
          bgmFadeOutPending ||
          state?.bgm?.playingTrack?.id !== track.id
        ) {
          return;
        }
        const base = meta.baseMediaUrl || track.mediaUrl;
        const sep = base.includes("?") ? "&" : "?";
        meta.pendingSeek = resumePos;
        meta.needsFadeIn = false;
        deck.src = `${base}${sep}retry=${meta.retryCount}&t=${Date.now()}`;
        deck.load();
      }, 1200 * meta.retryCount);
      return;
    }
    const trigKey = track ? `${track.id}:${appliedBgmSeekId}` : "";
    if (!track || state?.current || bgmEndedKey === trigKey) return;
    bgmConsecutiveErrors += 1;
    const readyCount = (state?.bgm?.tracks || []).filter((t) => t.status === "ready").length;
    if (bgmConsecutiveErrors >= Math.max(3, readyCount * 2)) {
      if (!bgmErrorCooldownTimer) {
        bgmEndedKey = trigKey;
        bgmErrorCooldownTimer = setTimeout(() => {
          bgmErrorCooldownTimer = null;
          bgmConsecutiveErrors = 0;
          bgmEndedKey = null;
          if (!state?.current && state?.bgm?.enabled && state?.bgm?.playingTrack) {
            void post("/api/bgm/next", {
              fromTrackId: state.bgm.playingTrack.id,
              fromSeekId: appliedBgmSeekId,
            }).catch(() => {});
          }
        }, 30_000);
      }
      return;
    }
    bgmEndedKey = trigKey;
    bgmNaturalNextPending = false;
    void post("/api/bgm/next", {
      fromTrackId: track.id,
      fromSeekId: appliedBgmSeekId,
    }).catch(() => {
      bgmEndedKey = null;
    });
  });
}

function activateFromGesture() {
  hideUnlock();
  void keepAwake();
  if (state?.current) {
    void reportProgress();
    void playCurrent();
  } else if (state?.bgm?.playingTrack) {
    const deck = getActiveBgmDeck();
    if (deck) void playBgmDeck(deck);
  }
}

unlockButton.addEventListener("click", activateFromGesture);

document.addEventListener("pointerdown", () => {
  if (!unlocked) activateFromGesture();
}, { passive: true });

document.addEventListener("dblclick", () => {
  if (document.fullscreenElement) {
    void document.exitFullscreen();
  } else {
    void document.documentElement.requestFullscreen().catch(() => {});
  }
});

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    void reportProgress(true);
    return;
  }
  void keepAwake();
  void reportProgress();
});

window.addEventListener("pagehide", () => {
  void reportProgress(true);
});

let displayBooted = false;
let displayPollTimer = null;

function applyDisplayAuth(status) {
  if (!displayGate) return true;
  if (!status?.licensed) {
    if (events) {
      events.close();
      events = null;
    }
    displayBooted = false;
    displayGate.hidden = false;
    displayLicenseView.hidden = false;
    displayLoginView.hidden = true;
    if (displayDeviceId) displayDeviceId.textContent = status?.deviceId || "KRS-0000-0000-0000";
    if (!displayPollTimer) {
      displayPollTimer = setInterval(() => void checkDisplayAuth(), 5000);
    }
    return false;
  }

  if (displayPollTimer) {
    clearInterval(displayPollTimer);
    displayPollTimer = null;
  }

  if (!status.authenticated || (status.role !== "operator" && status.role !== "display")) {
    if (events) {
      events.close();
      events = null;
    }
    displayBooted = false;
    displayGate.hidden = false;
    displayLicenseView.hidden = true;
    displayLoginView.hidden = false;
    if (displayLoginError) {
      displayLoginError.hidden = true;
      displayLoginError.textContent = "";
    }
    displayCodeInput?.focus();
    return false;
  }

  displayGate.hidden = true;
  displayLicenseView.hidden = true;
  displayLoginView.hidden = true;
  return true;
}

async function checkDisplayAuth() {
  try {
    const response = await fetch("/api/auth/status", { cache: "no-store" });
    const status = await response.json().catch(() => null);
    if (!status) return;
    if (applyDisplayAuth(status) && !displayBooted) {
      displayBooted = true;
      connect();
    }
  } catch {
    // Abaikan kegagalan jaringan sementara.
  }
}

if (displayLoginForm) {
  displayLoginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = displayCodeInput.value.replace(/\D/g, "");
    if (code.length !== 6) {
      if (displayLoginError) {
        displayLoginError.textContent = "Masukkan 6 digit kode akses.";
        displayLoginError.hidden = false;
      }
      displayCodeInput.focus();
      return;
    }
    displayLoginSubmit.disabled = true;
    displayLoginSubmit.textContent = "Menghubungkan...";
    if (displayLoginError) displayLoginError.hidden = true;
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, role: "display" }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Kode akses salah.");
      displayCodeInput.value = "";
      hideUnlock();
      void keepAwake();
      if (applyDisplayAuth(data.status) && !displayBooted) {
        displayBooted = true;
        connect();
      }
    } catch (error) {
      if (displayLoginError) {
        displayLoginError.textContent = error.message;
        displayLoginError.hidden = false;
      }
      displayCodeInput.select();
    } finally {
      displayLoginSubmit.disabled = false;
      displayLoginSubmit.textContent = "Hubungkan Layar";
    }
  });
}

void checkDisplayAuth();
