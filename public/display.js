const video = document.querySelector("#video");
const bgmAudio = document.querySelector("#bgm-audio");
const idle = document.querySelector("#idle");
const idleClock = document.querySelector("#idle-clock");
const idleKicker = document.querySelector("#idle-kicker");
const idleSteps = document.querySelector("#idle-steps");
const idleQueue = document.querySelector("#idle-queue");
const idleBgm = document.querySelector("#idle-bgm");
const idleBgmTitle = document.querySelector("#idle-bgm-title");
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
const displayId = typeof crypto !== "undefined" && crypto.randomUUID
  ? crypto.randomUUID()
  : `disp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

let state = null;
let unlocked = false;
let currentKey = null;
let resumeAt = 0;
let playAfterSeek = false;
let appliedSeekId = 0;
let endedKey = null;
let errorKey = null;
let events = null;
let wakeLock = null;
let idleTimer = null;
let bellHideTimer = null;
let dockTimer = null;
let dockRevealUntil = 0;
let lastProgressSentAt = 0;
let audioCtx = null;
let lastChimedTicketId = null;
let endingChimedKey = null;
let lastTickerKey = "";
let lastQueueSignature = "";

function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(value / 60);
  const rest = String(value % 60).padStart(2, "0");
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

function showUnlock() {
  unlocked = false;
  unlock.hidden = false;
}

function hideUnlock() {
  unlocked = true;
  unlock.hidden = true;
  unlockAudio();
}

function unlockAudio() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtx) audioCtx = new AudioCtx();
    if (audioCtx.state === "suspended") {
      void audioCtx.resume();
    }
  } catch {
    // Abaikan jika Web Audio diblokir browser.
  }
}

function playBellChime() {
  if (video.muted) return;
  try {
    unlockAudio();
    if (!audioCtx || audioCtx.state !== "running") return;
    const now = audioCtx.currentTime + 0.02;
    const gainLevel = Math.max(0.18, Math.min(0.42, (Number(video.volume) || 1) * 0.35));
    const notes = [
      { freq: 659.25, start: now, dur: 0.45 },
      { freq: 523.25, start: now + 0.22, dur: 0.65 },
    ];
    for (const note of notes) {
      const oscSine = audioCtx.createOscillator();
      const oscTri = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      oscSine.type = "sine";
      oscTri.type = "triangle";
      oscSine.frequency.setValueAtTime(note.freq, note.start);
      oscTri.frequency.setValueAtTime(note.freq * 2, note.start);

      const triGain = audioCtx.createGain();
      triGain.gain.setValueAtTime(0.16, note.start);

      gain.gain.setValueAtTime(0.0001, note.start);
      gain.gain.linearRampToValueAtTime(gainLevel, note.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, note.start + note.dur);

      oscSine.connect(gain);
      oscTri.connect(triGain);
      triGain.connect(gain);
      gain.connect(audioCtx.destination);

      oscSine.start(note.start);
      oscTri.start(note.start);
      oscSine.stop(note.start + note.dur + 0.02);
      oscTri.stop(note.start + note.dur + 0.02);
    }
  } catch {
    // Abaikan bila playback chime terhambat kebijakan audio.
  }
}

function showBellBanner(bell) {
  if (!screenBell || !bell) return;
  clearTimeout(bellHideTimer);
  if (bell.number != null) {
    screenBellNumber.textContent = `#${padNumber(bell.number)}`;
    screenBellNumber.hidden = false;
  } else {
    screenBellNumber.hidden = true;
  }
  screenBellLabel.textContent = bell.label || "Panggilan operator";
  screenBellMsg.textContent = bell.title
    ? `${bell.message || "Silakan bersiap ke mic."} (${bell.title})`
    : (bell.message || "Silakan bersiap ke mic.");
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
        playing: !video.paused && !video.ended && video.readyState >= 1,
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
      ? "Tidak ada hasil yang cocok."
      : "Tunggu operator mengetik judul lagu.";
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
    num.textContent = `#${padNumber(number)}`;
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

function renderDock(nextState) {
  if (!screenDock || !screenTickerViewport || !screenTickerTrack) return;
  const current = nextState?.current;
  if (!current) {
    lastTickerKey = "";
    lastQueueSignature = "";
    updateDockVisibility();
    return;
  }

  if (dockNowNum) dockNowNum.textContent = `#${padNumber(current.number)}`;
  if (dockNowTable) dockNowTable.textContent = `${current.label} · Lagu ${current.slotNo}`;
  if (dockNowTitle) {
    dockNowTitle.textContent = current.title;
    dockNowTitle.title = current.title;
  }

  const upcoming = [];
  const tickets = [...(nextState.queue || [])].sort((a, b) => a.number - b.number);
  const currentTicket = tickets.find((t) => t.id === current.ticketId);
  if (currentTicket) {
    const laterSlot = [...(currentTicket.slots || [])]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((s) => s.slotNo > current.slotNo && isPlayable(s));
    if (laterSlot) {
      upcoming.push({ ticket: currentTicket, slot: laterSlot });
    }
  }
  for (const ticket of tickets) {
    if (ticket.id === current.ticketId) continue;
    if (upcoming.length >= 5) break;
    const slot = [...(ticket.slots || [])]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find(isPlayable) || ticket.slots?.[0];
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
    ...upcoming.map((u) => `${u.ticket.id}:${u.slot.slotNo}:${u.slot.title}`),
  ].join("|");

  if (key !== lastTickerKey) {
    lastTickerKey = key;
    const nodes = upcoming.length
      ? upcoming.map((entry) => createTickerItem("", entry.ticket.number, entry.ticket.label, entry.slot.title))
      : [createTickerItem("", null, "Antrian Kosong", "Silakan Request ke Operator")];
    screenTickerTrack.replaceChildren(...nodes);
  }

  updateDockVisibility();
  updateTickerMarquee();
}

function connect() {
  if (events) events.close();
  events = new EventSource(`/api/events?role=display&id=${encodeURIComponent(displayId)}`);
  events.onerror = () => {
    void checkDisplayAuth();
  };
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
}

function updateTvClock() {
  const formatted = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (tvClock) tvClock.textContent = formatted;
  if (idleClock) idleClock.textContent = formatted;
}

updateTvClock();
setInterval(updateTvClock, 15000);

let currentBgmTrackId = null;
let bgmEndedId = null;
let bgmPendingSeek = 0;
let appliedBgmSeekId = 0;
let lastBgmProgressAt = 0;

function seekBgmTo(position) {
  if (!bgmAudio) return;
  const target = Math.max(0, Number(position) || 0);
  if (bgmAudio.readyState < 1) {
    bgmPendingSeek = target;
    return;
  }
  const dur = Number.isFinite(bgmAudio.duration) && bgmAudio.duration > 0 ? bgmAudio.duration : 0;
  const safe = dur > 0 ? Math.min(target, Math.max(0, dur - 1)) : target;
  try {
    bgmAudio.currentTime = safe;
    bgmPendingSeek = 0;
  } catch {
    bgmPendingSeek = target;
  }
}

function stopBgm() {
  if (idleBgm) idleBgm.hidden = true;
  if (!bgmAudio || !currentBgmTrackId) return;
  bgmAudio.pause();
  bgmAudio.removeAttribute("src");
  bgmAudio.load();
  currentBgmTrackId = null;
  bgmEndedId = null;
  bgmPendingSeek = 0;
}

function syncBgm(nextState) {
  if (!bgmAudio) return;
  const bgm = nextState?.bgm || {};
  const track = !nextState?.current ? bgm.playingTrack : null;
  const vol = Number(bgm.volume);
  bgmAudio.volume = Number.isFinite(vol) ? Math.max(0.1, Math.min(1, vol / 100)) : 0.35;
  bgmAudio.muted = Boolean(nextState?.playback?.muted);

  if (!track) {
    stopBgm();
    return;
  }

  if (idleBgm) idleBgm.hidden = false;
  if (idleBgmTitle) idleBgmTitle.textContent = track.title || "Musik Latar";

  const nextSeekId = Number(bgm.seekId) || 0;
  if (currentBgmTrackId !== track.id) {
    currentBgmTrackId = track.id;
    bgmEndedId = null;
    appliedBgmSeekId = nextSeekId;
    bgmPendingSeek = Math.max(0, Number(bgm.position) || 0);
    bgmAudio.src = track.mediaUrl;
    bgmAudio.load();
  } else if (nextSeekId !== appliedBgmSeekId) {
    appliedBgmSeekId = nextSeekId;
    bgmEndedId = null;
    seekBgmTo(bgm.position);
  }

  if (unlocked) {
    if (bgmAudio.paused) {
      if (bgmPendingSeek > 0.5 && bgmAudio.readyState < 1) {
        return;
      }
      void bgmAudio.play().catch(() => showUnlock());
    }
  } else {
    showUnlock();
  }
}

function render(nextState) {
  const current = nextState.current;
  document.body.classList.toggle("has-current", Boolean(current));
  if (screenProgress) screenProgress.hidden = !current;

  renderSearchMirror(nextState.searchMirror);
  renderDock(nextState);
  syncBgm(nextState);

  if (current) {
    clearIdleTimer();
    idle.hidden = true;
    loadCurrent(current);
    applyPlayback(nextState.playback);
  } else {
    endingChimedKey = null;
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

function loadCurrent(current) {
  const key = `${current.ticketId}:${current.slotNo}:${current.videoId}:${current.startedAt}`;
  if (key === currentKey) return;

  currentKey = key;
  endingChimedKey = null;
  endedKey = null;
  errorKey = null;
  const playback = state?.playback;
  resumeAt = playback?.active ? Math.max(0, Number(playback.position) || 0) : 0;
  appliedSeekId = Number(playback?.seekId) || 0;
  playAfterSeek = false;
  progressBar.style.width = "0%";
  video.src = current.mediaUrl;
  video.load();
  if (unlocked) {
    if (playback?.paused) {
      screenPause.hidden = false;
      revealDockFor(DOCK_INTRO_MS);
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
  if (idleKicker) {
    idleKicker.hidden = !hasQueue;
    if (hasQueue) idleKicker.textContent = "Antrian Aktif";
  }
  title.textContent = hasQueue ? "Menyiapkan Lagu Berikutnya" : "Ambil Tiket, Pilih 2 Lagu";
  copy.textContent = hasQueue
    ? "Tunggu sebentar, operator sedang menyiapkan video karaoke"
    : "Nomor tercetak di tiket. Silakan tunggu nomor Anda dipanggil ke mic";
  if (idleSteps) idleSteps.hidden = hasQueue;
  if (idleQueue) idleQueue.hidden = !hasQueue;

  idleQueue.replaceChildren();
  for (const ticket of nextState.queue.slice(0, 6)) {
    const chip = document.createElement("div");
    chip.className = "idle-chip";
    const number = document.createElement("strong");
    number.textContent = `#${padNumber(ticket.number)}`;
    const label = document.createElement("span");
    label.textContent = ticket.label;
    chip.append(number, label);
    idleQueue.append(chip);
  }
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

video.addEventListener("playing", () => {
  hideUnlock();
  if (!state?.current || !currentKey) return;
  revealDockFor(DOCK_INTRO_MS);
  if (state?.displayPrefs?.chimeEnabled !== false && state.current.ticketId !== lastChimedTicketId) {
    lastChimedTicketId = state.current.ticketId;
    playBellChime();
  }
});

video.addEventListener("timeupdate", () => {
  updateProgress();
  updateDockVisibility();
  if (Date.now() - lastProgressSentAt >= 1000) {
    void reportProgress();
  }
});

video.addEventListener("loadedmetadata", () => {
  applyResume();
  updateProgress();
  updateDockVisibility();
  if (playAfterSeek) {
    playAfterSeek = false;
    if (unlocked) void playCurrent();
  }
});

video.addEventListener("seeked", () => {
  updateProgress();
  updateDockVisibility();
  void reportProgress();
});

video.addEventListener("pause", () => {
  updateDockVisibility();
  void reportProgress();
});

video.addEventListener("play", () => {
  updateDockVisibility();
  void reportProgress();
});

video.addEventListener("ended", () => {
  if (!state?.current || endedKey === currentKey) return;
  endedKey = currentKey;
  void post("/api/play/ended").catch(() => {
    endedKey = null;
  });
});

video.addEventListener("error", () => {
  if (!state?.current || errorKey === currentKey) return;
  errorKey = currentKey;
  const message = video.error?.message || "Video gagal diputar.";
  void post("/api/play/error", { message }).catch(() => {
    errorKey = null;
  });
});

if (bgmAudio) {
  bgmAudio.addEventListener("loadedmetadata", () => {
    if (bgmPendingSeek > 0.5) {
      seekBgmTo(bgmPendingSeek);
    }
    if (unlocked && bgmAudio.paused && state?.bgm?.playingTrack && !state?.current) {
      void bgmAudio.play().catch(() => showUnlock());
    }
  });

  bgmAudio.addEventListener("timeupdate", () => {
    const track = state?.bgm?.playingTrack;
    if (!track || state?.current || bgmAudio.paused || !currentBgmTrackId) return;
    if (Date.now() - lastBgmProgressAt < 1000) return;
    lastBgmProgressAt = Date.now();
    void post("/api/bgm/progress", {
      trackId: currentBgmTrackId,
      position: Math.max(0, Number(bgmAudio.currentTime) || 0),
    }).catch(() => {});
  });

  bgmAudio.addEventListener("ended", () => {
    const track = state?.bgm?.playingTrack;
    if (!track || state?.current) return;
    if (bgmEndedId === track.id) return;
    bgmEndedId = track.id;
    void post("/api/bgm/next", { fromTrackId: track.id }).catch(() => {
      bgmEndedId = null;
    });
  });

  bgmAudio.addEventListener("error", () => {
    const track = state?.bgm?.playingTrack;
    if (!track || state?.current || bgmEndedId === track.id) return;
    bgmEndedId = track.id;
    void post("/api/bgm/next", { fromTrackId: track.id }).catch(() => {
      bgmEndedId = null;
    });
  });
}

unlockButton.addEventListener("click", () => {
  hideUnlock();
  void keepAwake();
  if (state?.current) {
    void reportProgress();
    void playCurrent();
  } else if (bgmAudio && state?.bgm?.playingTrack) {
    void bgmAudio.play().catch(() => {});
  }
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
