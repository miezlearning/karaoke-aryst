const video = document.querySelector("#video");
const idle = document.querySelector("#idle");
const idleQueue = document.querySelector("#idle-queue");
const screenNow = document.querySelector("#screen-now");
const screenNowNumber = document.querySelector("#screen-now-number");
const screenNowTitle = document.querySelector("#screen-now-title");
const screenNowLabel = document.querySelector("#screen-now-label");
const screenNext = document.querySelector("#screen-next");
const screenNextEyebrow = document.querySelector("#screen-next-eyebrow");
const screenNextNumber = document.querySelector("#screen-next-number");
const screenNextLabel = document.querySelector("#screen-next-label");
const screenNextSong = document.querySelector("#screen-next-song");
const screenNextDetail = document.querySelector("#screen-next-detail");
const progressBar = document.querySelector("#screen-progress-bar");
const unlock = document.querySelector("#unlock");
const unlockButton = document.querySelector("#unlock-button");
const screenPause = document.querySelector("#screen-pause");

const NOW_CARD_MS = 6000;
const NEXT_CARD_MS = 10000;
const IDLE_DELAY_MS = 900;
const PROGRESS_MS = 1000;

let state = null;
let unlocked = false;
let currentKey = null;
let resumeAt = 0;
let playAfterSeek = false;
let appliedSeekId = 0;
let nowShownKey = null;
let nextAnnouncedKey = null;
let endedKey = null;
let errorKey = null;
let events = null;
let wakeLock = null;
let idleTimer = null;
let nowHideTimer = null;
let nextHideTimer = null;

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

function showUnlock() {
  unlocked = false;
  unlock.hidden = false;
}

function hideUnlock() {
  unlocked = true;
  unlock.hidden = true;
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

function seekToPosition(position) {
  const target = Math.max(0, Number(position) || 0);
  if (video.readyState < 1) {
    resumeAt = target;
    return;
  }
  const duration =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Number(state?.current?.duration) || 0;
  const seekTo = duration ? Math.min(target, Math.max(0, duration - 1)) : target;
  try {
    video.currentTime = seekTo;
    resumeAt = 0;
  } catch {
    resumeAt = target;
  }
}

function applyResume() {
  if (!resumeAt) return;
  seekToPosition(resumeAt);
}

function applyPlayback(playback) {
  if (!playback) return;

  const volume = Number(playback.volume);
  video.volume = Number.isFinite(volume)
    ? Math.max(0, Math.min(100, volume)) / 100
    : 1;
  video.muted = Boolean(playback.muted);
  screenPause.hidden = !(playback.active && playback.paused);

  if (!state?.current || !currentKey) return;

  const seekId = Number(playback.seekId) || 0;
  if (seekId !== appliedSeekId) {
    appliedSeekId = seekId;
    seekToPosition(playback.position);
  }

  if (playback.paused) {
    playAfterSeek = false;
    if (!video.paused) video.pause();
    return;
  }
  if (!unlocked || video.ended) return;
  if (video.paused) {
    if (video.readyState < 1) {
      playAfterSeek = true;
    } else {
      void playCurrent();
    }
  }
}

async function reportProgress(keepalive = false) {
  if (!state?.current || !currentKey) return;
  // Seek operator yang belum sempat diterapkan jangan tertimpa posisi 0.
  const position = resumeAt > 0 ? resumeAt : video.currentTime;
  if (!Number.isFinite(position)) return;
  try {
    await fetch("/api/play/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: state.current.ticketId,
        slotNo: state.current.slotNo,
        position,
        seekId: Number(state.playback?.seekId) || 0,
        playing: !video.paused && !video.ended && video.readyState >= 2,
        blocked: !unlocked,
      }),
      keepalive,
    });
  } catch {
    // Laporan berikutnya membawa posisi terbaru.
  }
}

setInterval(() => void reportProgress(), PROGRESS_MS);

async function playCurrent() {
  if (!state?.current) return;
  if (!unlocked) {
    showUnlock();
    return;
  }
  if (state.playback?.paused) {
    video.pause();
    return;
  }
  if (resumeAt) {
    if (video.readyState < 1) {
      playAfterSeek = true;
      return;
    }
    applyResume();
  }
  try {
    await video.play();
    hideUnlock();
  } catch {
    showUnlock();
  }
}

function connect() {
  if (events) events.close();
  events = new EventSource("/api/events");
  events.onmessage = (event) => {
    try {
      state = JSON.parse(event.data);
      render(state);
    } catch {
      // Abaikan frame rusak; EventSource akan mengirim state berikutnya.
    }
  };
  events.addEventListener("playback", (event) => {
    try {
      const playback = JSON.parse(event.data);
      if (state) state.playback = playback;
      applyPlayback(playback);
    } catch {
      // Abaikan frame rusak; laporan berkala berikutnya akan menyusul.
    }
  });
}

function render(nextState) {
  const current = nextState.current;
  document.body.classList.toggle("has-current", Boolean(current));

  if (current) {
    clearIdleTimer();
    idle.hidden = true;
    updateNowText(current);
    loadCurrent(current);
    applyPlayback(nextState.playback);
  } else {
    hideNowCard();
    hideNextCard();
    nowShownKey = null;
    nextAnnouncedKey = null;
    screenPause.hidden = true;
    applyPlayback(nextState.playback);
    if (currentKey !== null) {
      video.pause();
      renderIdle(nextState);
      if (nextState.queue.length) {
        scheduleIdle();
      } else {
        showIdle();
        releaseVideo();
      }
    } else {
      showIdle();
      renderIdle(nextState);
    }
  }
}

function updateNowText(current) {
  screenNowNumber.textContent = padNumber(current.number);
  screenNowTitle.textContent = current.title;
  screenNowTitle.title = current.title;
  screenNowLabel.textContent = `${current.label} · lagu ${current.slotNo}`;
}

function loadCurrent(current) {
  const key = `${current.ticketId}:${current.slotNo}:${current.videoId}:${current.startedAt}`;
  if (key === currentKey) return;

  currentKey = key;
  nowShownKey = null;
  nextAnnouncedKey = null;
  endedKey = null;
  errorKey = null;
  const playback = state?.playback;
  resumeAt = playback?.active ? Math.max(0, Number(playback.position) || 0) : 0;
  appliedSeekId = Number(playback?.seekId) || 0;
  playAfterSeek = false;
  hideNowCard();
  hideNextCard();
  progressBar.style.width = "0%";
  video.src = current.mediaUrl;
  video.load();
  if (unlocked) {
    if (playback?.paused) {
      screenPause.hidden = false;
    } else if (resumeAt > 0.5) {
      playAfterSeek = true;
    } else {
      void playCurrent();
    }
  } else {
    showUnlock();
  }
}

function clearIdleTimer() {
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
}

function scheduleIdle() {
  clearIdleTimer();
  idleTimer = setTimeout(() => {
    if (state?.current) return;
    showIdle();
    releaseVideo();
  }, IDLE_DELAY_MS);
}

function showIdle() {
  clearIdleTimer();
  idle.hidden = false;
}

function releaseVideo() {
  currentKey = null;
  endedKey = null;
  errorKey = null;
  progressBar.style.width = "0%";
  video.pause();
  video.removeAttribute("src");
  video.load();
}

function renderIdle(nextState) {
  const hasQueue = nextState.queue.length > 0;
  const title = idle.querySelector("h1");
  const copy = idle.querySelector(".idle-copy");
  title.textContent = hasQueue ? "Menyiapkan lagu berikutnya..." : "Ambil kertas, tulis 2 lagu.";
  copy.textContent = hasQueue
    ? "Tunggu sebentar, operator sedang menyiapkan lagu."
    : "Nomor antrian tercetak di kertasmu. Tunggu nomor itu dipanggil.";

  idleQueue.replaceChildren();
  for (const ticket of nextState.queue.slice(0, 6)) {
    const chip = document.createElement("div");
    chip.className = "idle-chip";
    const number = document.createElement("strong");
    number.textContent = padNumber(ticket.number);
    const label = document.createElement("span");
    label.textContent = ticket.label;
    chip.append(number, label);
    idleQueue.append(chip);
  }
}

function showNowCard() {
  clearTimeout(nowHideTimer);
  screenNow.classList.add("is-visible");
  nowHideTimer = setTimeout(() => {
    screenNow.classList.remove("is-visible");
  }, NOW_CARD_MS);
}

function hideNowCard() {
  clearTimeout(nowHideTimer);
  screenNow.classList.remove("is-visible");
}

function showNextCard(next) {
  hideNowCard();
  clearTimeout(nextHideTimer);
  screenNextEyebrow.textContent = "Lagu berikutnya";
  screenNextNumber.textContent = padNumber(next.ticket.number);
  screenNextLabel.textContent = next.sameTicket
    ? `${next.ticket.label} · lagu ${next.slot.slotNo}`
    : next.ticket.label;
  screenNextSong.textContent = next.slot.title;
  screenNextSong.title = next.slot.title;
  screenNextDetail.textContent = next.sameTicket ? "Masih tiket ini" : "Bersiap ke mic";
  screenNext.classList.add("is-visible");
  nextHideTimer = setTimeout(() => {
    screenNext.classList.remove("is-visible");
  }, NEXT_CARD_MS);
}

function hideNextCard() {
  clearTimeout(nextHideTimer);
  screenNext.classList.remove("is-visible");
}

function isPlayable(slot) {
  return ["ready", "preparing"].includes(slot.status) || Boolean(slot.pending);
}

function getNextItem(nextState) {
  const current = nextState.current;
  if (!current) return null;

  const tickets = [...nextState.queue].sort((a, b) => a.number - b.number);
  const currentTicket = tickets.find((ticket) => ticket.id === current.ticketId);

  if (currentTicket) {
    const laterSlot = [...currentTicket.slots]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((slot) => slot.slotNo > current.slotNo && isPlayable(slot));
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

function updateProgress() {
  if (!state?.current) return;
  const duration =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Number(state.current.duration) || 0;
  const progress = duration ? (video.currentTime / duration) * 100 : 0;
  progressBar.style.width = `${Math.min(100, Math.max(0, progress))}%`;
}

function maybeAnnounceNext() {
  if (state?.playback?.paused) return;
  if (!state?.current || !currentKey || nextAnnouncedKey === currentKey) return;
  const duration =
    Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : Number(state.current.duration) || 0;
  if (!duration) return;

  const lead = Math.min(20, Math.max(6, duration / 4));
  if (duration - video.currentTime > lead) return;

  const next = getNextItem(state);
  if (!next) return;
  nextAnnouncedKey = currentKey;
  showNextCard(next);
}

video.addEventListener("playing", () => {
  hideUnlock();
  if (!state?.current || !currentKey) return;
  if (nowShownKey === currentKey) return;
  nowShownKey = currentKey;
  showNowCard();
});

video.addEventListener("timeupdate", () => {
  updateProgress();
  maybeAnnounceNext();
});

video.addEventListener("loadedmetadata", () => {
  applyResume();
  updateProgress();
  maybeAnnounceNext();
  if (playAfterSeek) {
    playAfterSeek = false;
    if (unlocked) void playCurrent();
  }
});

video.addEventListener("seeked", () => {
  updateProgress();
  void reportProgress();
});

video.addEventListener("pause", () => {
  void reportProgress();
});

video.addEventListener("play", () => {
  void reportProgress();
});

video.addEventListener("ended", () => {
  hideNowCard();
  hideNextCard();
  if (!state?.current || endedKey === currentKey) return;
  endedKey = currentKey;
  void post("/api/play/ended").catch(() => {
    endedKey = null;
  });
});

video.addEventListener("error", () => {
  hideNowCard();
  hideNextCard();
  if (!state?.current || errorKey === currentKey) return;
  errorKey = currentKey;
  const message = video.error?.message || "Video gagal diputar.";
  void post("/api/play/error", { message }).catch(() => {
    errorKey = null;
  });
});

unlockButton.addEventListener("click", () => {
  hideUnlock();
  void keepAwake();
  void reportProgress();
  void playCurrent();
});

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

connect();
