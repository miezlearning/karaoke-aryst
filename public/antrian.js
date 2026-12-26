const THEME_KEY = "karaoke_ui_theme";
const PIN_KEY = "karist_pinned_table";

const SLOT_STATUS_LABEL = {
  preparing: "Menyiapkan",
  ready: "Siap",
  playing: "Diputar",
  played: "Selesai",
  skipped: "Dilewati",
  failed: "Perlu Dicek",
};

const els = {
  live: document.querySelector("#q-live"),
  liveText: document.querySelector("#q-live-text"),
  clock: document.querySelector("#q-clock"),
  themeToggle: document.querySelector("#theme-toggle"),
  themeIconSun: document.querySelector("#theme-icon-sun"),
  themeIconMoon: document.querySelector("#theme-icon-moon"),
  themeLabel: document.querySelector("#theme-label"),
  errorBanner: document.querySelector("#q-error-banner"),
  errorText: document.querySelector("#q-error-text"),
  retryBtn: document.querySelector("#q-retry-btn"),
  stageCard: document.querySelector("#stage-card"),
  stageArt: document.querySelector("#stage-art"),
  stageKicker: document.querySelector("#stage-kicker"),
  stageCountdown: document.querySelector("#stage-countdown"),
  stageTicketRow: document.querySelector("#stage-ticket-row"),
  stageNum: document.querySelector("#stage-num"),
  stageTable: document.querySelector("#stage-table"),
  stageTitle: document.querySelector("#stage-title"),
  stageSub: document.querySelector("#stage-sub"),
  stageProgressWrap: document.querySelector("#stage-progress-wrap"),
  stageProgressBar: document.querySelector("#stage-progress-bar"),
  stageElapsed: document.querySelector("#stage-elapsed"),
  stageDuration: document.querySelector("#stage-duration"),
  nextKicker: document.querySelector("#next-kicker"),
  nextNum: document.querySelector("#next-num"),
  nextTable: document.querySelector("#next-table"),
  nextTitle: document.querySelector("#next-title"),
  pinTitle: document.querySelector("#pin-title"),
  pinDesc: document.querySelector("#pin-desc"),
  pinToggleBtn: document.querySelector("#pin-toggle-btn"),
  pinStatusBox: document.querySelector("#pin-status-box"),
  pinStatusTitle: document.querySelector("#pin-status-title"),
  pinStatusDetail: document.querySelector("#pin-status-detail"),
  pinChangeBtn: document.querySelector("#pin-change-btn"),
  pinClearBtn: document.querySelector("#pin-clear-btn"),
  pinPickerWrap: document.querySelector("#pin-picker-wrap"),
  pinCloseBtn: document.querySelector("#pin-close-btn"),
  pinTableGrid: document.querySelector("#pin-table-grid"),
  queueCount: document.querySelector("#queue-count"),
  queueFilter: document.querySelector("#queue-filter"),
  filterAll: document.querySelector("#filter-all"),
  filterMine: document.querySelector("#filter-mine"),
  queueLoading: document.querySelector("#queue-loading"),
  queueEmpty: document.querySelector("#queue-empty"),
  queueEmptyTitle: document.querySelector("#queue-empty-title"),
  queueEmptyCopy: document.querySelector("#queue-empty-copy"),
  emptyShowAll: document.querySelector("#empty-show-all"),
  queueList: document.querySelector("#queue-list"),
};

let data = null;
let events = null;
let lastLoadedArt = "";
let serverTimeOffsetMs = 0;
let lastPlaybackAt = 0;
let basePosition = 0;
let filterMode = "all";
let pickerOpen = false;
let pickerReturnFocus = null;
let hasReceivedData = false;

let pinnedTable = "";
try {
  pinnedTable = localStorage.getItem(PIN_KEY) || "";
} catch {
  pinnedTable = "";
}

function normalizeKey(value) {
  return String(value || "").trim().toLowerCase();
}

function padNumber(value) {
  return String(Math.max(0, Math.floor(Number(value) || 0))).padStart(3, "0");
}

function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const rest = String(value % 60).padStart(2, "0");
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${rest}`;
  return `${minutes}:${rest}`;
}

function formatEstimate(seconds) {
  const sec = Math.max(0, Math.round(Number(seconds) || 0));
  if (sec <= 0) return "";
  if (sec < 60) return "kurang dari 1 menit";
  const mins = Math.ceil(sec / 60);
  return `sekitar ${mins} menit`;
}

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  const isDark = next === "dark";
  els.themeToggle.setAttribute("aria-pressed", String(isDark));
  els.themeToggle.setAttribute(
    "aria-label",
    isDark ? "Ganti ke tema terang" : "Ganti ke tema gelap",
  );
  els.themeLabel.textContent = isDark ? "Terang" : "Gelap";
  els.themeIconSun.hidden = !isDark;
  els.themeIconMoon.hidden = isDark;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // Abaikan jika penyimpanan lokal tidak tersedia.
  }
}

applyTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light");

els.themeToggle.addEventListener("click", () => {
  applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});

function setConnectionStatus(status, label) {
  els.live.dataset.status = status;
  els.liveText.textContent = label;
}

function showErrorBanner(message) {
  els.errorText.textContent =
    message || "Pastikan HP terhubung ke Wi-Fi lokasi lalu coba muat ulang.";
  els.errorBanner.hidden = false;
}

function hideErrorBanner() {
  els.errorBanner.hidden = true;
}

function updateClock() {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  els.clock.textContent = `${hh}:${mm}`;
}

function getLivePosition() {
  const cur = data?.current;
  if (!cur) return 0;
  const dur = Math.max(0, Number(cur.duration) || 0);
  let pos = Math.max(0, Number(basePosition) || 0);
  if (cur.playing && !cur.paused && !cur.playbackError && lastPlaybackAt > 0) {
    pos += Math.max(0, (Date.now() - lastPlaybackAt) / 1000);
  }
  return dur > 0 ? Math.min(pos, dur) : pos;
}

function isPlayableSlot(slot) {
  return slot && (slot.status === "ready" || slot.status === "preparing" || slot.hasPending);
}

function computeTicketMetrics(queue, current) {
  const metrics = new Map();
  const livePos = getLivePosition();
  let cumSeconds = 0;
  let allDurationsKnown = true;
  let waitingIndex = 0;

  if (current) {
    const curDur = Math.max(0, Number(current.duration) || 0);
    if (curDur > 0) {
      cumSeconds += Math.max(0, curDur - livePos);
    } else {
      allDurationsKnown = false;
    }
  }

  for (const ticket of queue) {
    const isCurrent = Boolean(current && ticket.id === current.ticketId);
    const remainingSlots = (ticket.slots || []).filter((s) => {
      if (isCurrent && current && s.slotNo === current.slotNo) return false;
      return isPlayableSlot(s);
    });

    if (isCurrent) {
      metrics.set(ticket.id, {
        isCurrent: true,
        turnsAhead: 0,
        estSeconds: 0,
        hasEstimate: false,
      });
    } else {
      waitingIndex += 1;
      metrics.set(ticket.id, {
        isCurrent: false,
        turnsAhead: waitingIndex,
        estSeconds: cumSeconds,
        hasEstimate: allDurationsKnown && cumSeconds > 0,
      });
    }

    for (const slot of remainingSlots) {
      const dur = Math.max(0, Number(slot.duration) || 0);
      if (dur > 0) {
        cumSeconds += dur;
      } else {
        allDurationsKnown = false;
      }
    }
  }

  return metrics;
}

function updateLiveTimers() {
  updateClock();
  if (!data) return;

  if (data.intro) {
    const nowServer = Date.now() + serverTimeOffsetMs;
    const remSec = Math.max(0, Math.ceil((Number(data.intro.endsAt) - nowServer) / 1000));
    els.stageCountdown.textContent = `${remSec} dtk`;
    els.stageCountdown.hidden = false;
  }

  if (data.current) {
    const dur = Math.max(0, Number(data.current.duration) || 0);
    const pos = getLivePosition();
    if (dur > 0) {
      const pct = Math.max(0, Math.min(100, (pos / dur) * 100));
      els.stageProgressWrap.hidden = false;
      els.stageProgressBar.style.width = `${pct.toFixed(1)}%`;
      els.stageElapsed.textContent = formatDuration(pos);
      els.stageDuration.textContent = formatDuration(dur);
    } else {
      els.stageProgressWrap.hidden = true;
    }
  }
}

function renderStage() {
  const cur = data?.current || null;
  const intro = !cur ? data?.intro || null : null;
  const nextUp = data?.nextUp || null;
  const bgm = data?.bgm || null;

  let artUrl = "";
  if (cur) {
    artUrl = cur.thumbnail || "";
    els.stageCard.dataset.state = cur.playbackError
      ? "error"
      : cur.paused
        ? "paused"
        : "playing";
    els.stageKicker.textContent = cur.playbackError
      ? "Sedang Dipulihkan Operator"
      : cur.paused
        ? "Dijeda Operator"
        : "Sedang Bernyanyi";
    els.stageCountdown.hidden = true;
    els.stageTicketRow.hidden = false;
    els.stageNum.textContent = padNumber(cur.number);
    els.stageTable.textContent = cur.label || "Meja";
    els.stageTitle.textContent = cur.title || "Lagu Karaoke";
    els.stageSub.textContent = `Lagu ke-${cur.songNumber || cur.slotNo}`;
    els.stageSub.hidden = false;
    updateLiveTimers();
  } else if (intro) {
    artUrl = intro.thumbnail || "";
    els.stageCard.dataset.state = "intro";
    els.stageKicker.textContent = intro.sameTicket
      ? "Lagu Berikutnya"
      : "Panggilan ke Panggung";
    els.stageTicketRow.hidden = false;
    els.stageNum.textContent = padNumber(intro.number);
    els.stageTable.textContent = intro.label || "Meja";
    els.stageTitle.textContent = intro.title || "Menyiapkan Lagu";
    els.stageSub.textContent = intro.sameTicket
      ? "Tarik napas sebentar, lagu kedua segera dimulai"
      : "Silakan menuju ke mic, giliran Anda segera dimulai";
    els.stageSub.hidden = false;
    els.stageProgressWrap.hidden = true;
    updateLiveTimers();
  } else if (bgm?.title) {
    els.stageCard.dataset.state = "bgm";
    els.stageKicker.textContent = "Musik Latar";
    els.stageCountdown.hidden = true;
    els.stageTicketRow.hidden = true;
    els.stageTitle.textContent = bgm.title;
    els.stageSub.textContent = "Sebutkan judul lagu dan nomor meja ke operator";
    els.stageSub.hidden = false;
    els.stageProgressWrap.hidden = true;
  } else {
    els.stageCard.dataset.state = "idle";
    els.stageKicker.textContent = "Panggung Siap";
    els.stageCountdown.hidden = true;
    els.stageTicketRow.hidden = true;
    els.stageTitle.textContent = "Menunggu lagu berikutnya";
    els.stageSub.textContent = "Sebutkan judul lagu dan nomor meja ke operator";
    els.stageSub.hidden = false;
    els.stageProgressWrap.hidden = true;
  }

  if (artUrl !== lastLoadedArt) {
    lastLoadedArt = artUrl;
    if (artUrl) {
      els.stageArt.src = artUrl;
      els.stageArt.hidden = false;
    } else {
      els.stageArt.hidden = true;
      els.stageArt.removeAttribute("src");
    }
  }

  if (nextUp) {
    els.nextKicker.textContent = nextUp.sameTicket ? "Lagu Berikutnya" : "Berikutnya";
    els.nextNum.textContent = padNumber(nextUp.number);
    els.nextNum.hidden = false;
    els.nextTable.textContent = nextUp.label || "Meja";
    els.nextTitle.textContent = nextUp.title || "";
  } else {
    els.nextKicker.textContent = "Berikutnya";
    els.nextNum.hidden = true;
    els.nextTable.textContent = "Belum ada antrian";
    els.nextTitle.textContent = "";
  }
}

function getAllTableOptions() {
  const seen = new Set();
  const list = [];
  const add = (label) => {
    const clean = String(label || "").trim();
    const key = normalizeKey(clean);
    if (!key || seen.has(key)) return;
    seen.add(key);
    list.push(clean);
  };
  for (const label of data?.tables || []) add(label);
  for (const ticket of data?.queue || []) add(ticket.label);
  if (pinnedTable) add(pinnedTable);
  return list;
}

function renderPinPicker() {
  const tables = getAllTableOptions();
  const pinKey = normalizeKey(pinnedTable);
  els.pinTableGrid.replaceChildren();
  for (const label of tables) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "q-table-btn";
    btn.textContent = label;
    btn.setAttribute("aria-pressed", String(Boolean(pinKey && normalizeKey(label) === pinKey)));
    btn.addEventListener("click", () => {
      setPinnedTable(label);
      closePicker(true);
    });
    els.pinTableGrid.append(btn);
  }
}

function openPicker(trigger) {
  pickerReturnFocus = trigger || document.activeElement;
  pickerOpen = true;
  els.pinPickerWrap.hidden = false;
  els.pinToggleBtn.setAttribute("aria-expanded", "true");
  renderPinPicker();
  const firstBtn = els.pinTableGrid.querySelector("button");
  if (firstBtn) firstBtn.focus({ preventScroll: true });
}

function closePicker(restoreFocus = false) {
  if (!pickerOpen && els.pinPickerWrap.hidden) return;
  pickerOpen = false;
  els.pinPickerWrap.hidden = true;
  els.pinToggleBtn.setAttribute("aria-expanded", "false");
  if (restoreFocus && pickerReturnFocus?.isConnected) {
    pickerReturnFocus.focus({ preventScroll: true });
  }
  pickerReturnFocus = null;
}

function setPinnedTable(label) {
  pinnedTable = String(label || "").trim();
  try {
    if (pinnedTable) localStorage.setItem(PIN_KEY, pinnedTable);
    else localStorage.removeItem(PIN_KEY);
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi.
  }
  if (!pinnedTable) filterMode = "all";
  render();
}

function renderPinCard(metrics) {
  const hasPin = Boolean(pinnedTable);
  els.pinToggleBtn.hidden = hasPin;
  els.pinStatusBox.hidden = !hasPin;

  if (!hasPin) {
    els.pinTitle.textContent = "Pantau Meja Anda";
    els.pinDesc.textContent = "Pilih meja agar giliran Anda langsung disorot";
    els.pinDesc.hidden = false;
    return;
  }

  const pinKey = normalizeKey(pinnedTable);
  const queue = data?.queue || [];
  const cur = data?.current || null;
  const intro = !cur ? data?.intro || null : null;
  const matching = queue.filter((ticket) => normalizeKey(ticket.label) === pinKey);

  els.pinTitle.textContent = `Meja Anda: ${pinnedTable}`;
  els.pinDesc.hidden = true;

  if (cur && normalizeKey(cur.label) === pinKey) {
    els.pinStatusBox.dataset.pinState = "playing";
    els.pinStatusTitle.textContent = `Giliran ${pinnedTable} sekarang`;
    els.pinStatusDetail.textContent = cur.title
      ? `Sedang diputar: ${cur.title}`
      : "Silakan menuju ke mic sekarang.";
  } else if (intro && normalizeKey(intro.label) === pinKey) {
    els.pinStatusBox.dataset.pinState = "intro";
    els.pinStatusTitle.textContent = `Panggilan untuk ${pinnedTable}`;
    els.pinStatusDetail.textContent = "Silakan menuju ke mic, lagu segera dimulai.";
  } else if (matching.length > 0) {
    const first = matching[0];
    const m = metrics.get(first.id);
    const nextSong = (first.slots || []).find(isPlayableSlot);
    const estText = m?.hasEstimate ? ` · ${formatEstimate(m.estSeconds)}` : "";
    if (m?.turnsAhead === 1) {
      els.pinStatusBox.dataset.pinState = "next";
      els.pinStatusTitle.textContent = `${pinnedTable} berikutnya, bersiap ke mic`;
      els.pinStatusDetail.textContent = [
        nextSong?.title || "Lagu siap diputar",
        m.hasEstimate ? formatEstimate(m.estSeconds) : "",
      ].filter(Boolean).join(" · ");
    } else {
      els.pinStatusBox.dataset.pinState = "waiting";
      els.pinStatusTitle.textContent = `${m?.turnsAhead || 1} giliran lagi${estText}`;
      els.pinStatusDetail.textContent = nextSong
        ? `Tiket ${padNumber(first.number)}: ${nextSong.title}`
        : `Tiket ${padNumber(first.number)} sedang disiapkan.`;
    }
  } else {
    els.pinStatusBox.dataset.pinState = "idle";
    els.pinStatusTitle.textContent = `${pinnedTable} belum di antrian aktif`;
    els.pinStatusDetail.textContent =
      "Sebutkan judul lagu dan nomor meja ke operator untuk masuk antrian.";
  }

  if (pickerOpen) renderPinPicker();
}

function updateFilterTabs() {
  const hasPin = Boolean(pinnedTable);
  els.queueFilter.hidden = !hasPin;
  if (!hasPin) filterMode = "all";
  els.filterMine.textContent = hasPin ? pinnedTable : "Meja Saya";
  els.filterAll.setAttribute("aria-selected", String(filterMode === "all"));
  els.filterMine.setAttribute("aria-selected", String(filterMode === "mine"));
  els.filterAll.tabIndex = filterMode === "all" ? 0 : -1;
  els.filterMine.tabIndex = filterMode === "mine" ? 0 : -1;
}

function createTicketElement(ticket, metrics, nextTicketId, pinKey) {
  const m = metrics.get(ticket.id) || { isCurrent: false, turnsAhead: 0, estSeconds: 0, hasEstimate: false };
  const isPinned = Boolean(pinKey && normalizeKey(ticket.label) === pinKey);
  const isNext = !m.isCurrent && ticket.id === nextTicketId;

  const card = document.createElement("article");
  card.className = "q-ticket-card";
  card.setAttribute("role", "listitem");
  if (m.isCurrent) card.classList.add("is-playing");
  if (isPinned) card.classList.add("is-pinned");

  const head = document.createElement("div");
  head.className = "q-ticket-head";

  const identity = document.createElement("div");
  identity.className = "q-ticket-identity";
  const badge = document.createElement("span");
  badge.className = "q-ticket-badge q-ticket-badge-md";
  badge.textContent = padNumber(ticket.number);
  const label = document.createElement("strong");
  label.className = "q-ticket-label";
  label.textContent = ticket.label || "Meja";
  identity.append(badge, label);

  const meta = document.createElement("div");
  meta.className = "q-ticket-meta";
  if (isPinned) {
    const mineChip = document.createElement("span");
    mineChip.className = "q-state-chip is-mine";
    mineChip.textContent = "Meja Anda";
    meta.append(mineChip);
  }
  const statusChip = document.createElement("span");
  statusChip.className = "q-state-chip";
  if (m.isCurrent) {
    statusChip.classList.add("is-live");
    statusChip.textContent = "Sedang Bernyanyi";
  } else if (isNext) {
    statusChip.classList.add("is-next");
    statusChip.textContent = "Berikutnya";
  } else {
    statusChip.textContent = m.turnsAhead > 0 ? `${m.turnsAhead} giliran lagi` : "Menunggu";
  }
  meta.append(statusChip);

  if (!m.isCurrent && m.hasEstimate) {
    const est = document.createElement("span");
    est.textContent = formatEstimate(m.estSeconds);
    meta.append(est);
  }

  head.append(identity, meta);
  card.append(head);

  if (ticket.deferredBehindLabel) {
    const note = document.createElement("p");
    note.className = "q-ticket-note";
    note.textContent = `Digeser sementara di belakang ${ticket.deferredBehindLabel}`;
    card.append(note);
  }

  const slots = Array.isArray(ticket.slots) ? ticket.slots : [];
  if (slots.length) {
    const slotWrap = document.createElement("div");
    slotWrap.className = slots.length > 1 ? "q-slots has-two" : "q-slots";
    for (const slot of slots) {
      const row = document.createElement("div");
      row.className = `q-slot is-${slot.status || "preparing"}`;

      const main = document.createElement("div");
      main.className = "q-slot-main";
      const num = document.createElement("span");
      num.className = "q-slot-num";
      num.textContent = `${slot.slotNo}.`;
      const title = document.createElement("span");
      title.className = "q-slot-title";
      title.textContent = slot.title || "Menyiapkan Lagu";
      main.append(num, title);

      const side = document.createElement("div");
      side.className = "q-slot-side";
      if (Number(slot.duration) > 0) {
        const dur = document.createElement("span");
        dur.className = "q-slot-dur";
        dur.textContent = formatDuration(slot.duration);
        side.append(dur);
      }
      const st = document.createElement("span");
      st.className = "q-slot-status";
      st.textContent = slot.hasPending
        ? "Mengganti"
        : (SLOT_STATUS_LABEL[slot.status] || "Menunggu");
      side.append(st);

      row.append(main, side);
      slotWrap.append(row);
    }
    card.append(slotWrap);
  }

  return card;
}

function renderList(metrics) {
  els.queueLoading.hidden = true;
  const fullQueue = data?.queue || [];
  const pinKey = normalizeKey(pinnedTable);
  const visible =
    filterMode === "mine" && pinKey
      ? fullQueue.filter((ticket) => normalizeKey(ticket.label) === pinKey)
      : fullQueue;

  els.queueCount.textContent = String(visible.length);

  if (!visible.length) {
    els.queueList.hidden = true;
    els.queueList.replaceChildren();
    els.queueEmpty.hidden = false;
    if (filterMode === "mine" && fullQueue.length > 0) {
      els.queueEmptyTitle.textContent = `${pinnedTable} belum ada di antrian`;
      els.queueEmptyCopy.textContent =
        "Meja Anda tidak memiliki tiket aktif saat ini. Lihat semua antrian atau pesan lagu ke operator.";
      els.emptyShowAll.hidden = false;
    } else {
      els.queueEmptyTitle.textContent = "Belum ada antrian lagu";
      els.queueEmptyCopy.textContent =
        "Sebutkan judul lagu dan nomor meja ke operator untuk masuk antrian.";
      els.emptyShowAll.hidden = true;
    }
    return;
  }

  els.queueEmpty.hidden = true;
  els.queueList.hidden = false;

  const nextTicketId = data?.nextUp && !data.nextUp.sameTicket ? data.nextUp.ticketId : null;
  const fragment = document.createDocumentFragment();
  for (const ticket of visible) {
    fragment.append(createTicketElement(ticket, metrics, nextTicketId, pinKey));
  }
  els.queueList.replaceChildren(fragment);
}

function render() {
  if (!data) return;
  const metrics = computeTicketMetrics(data.queue || [], data.current || null);
  renderStage();
  renderPinCard(metrics);
  updateFilterTabs();
  renderList(metrics);
}

function applyQueuePayload(payload) {
  data = payload;
  hasReceivedData = true;
  if (Number.isFinite(Number(payload?.serverNow))) {
    serverTimeOffsetMs = Number(payload.serverNow) - Date.now();
  }
  basePosition = Math.max(0, Number(payload?.current?.position) || 0);
  lastPlaybackAt = Date.now();
  hideErrorBanner();
  render();
}

async function fetchQueueOnce() {
  try {
    const res = await fetch("/api/public/queue", { cache: "no-store" });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body.error || "Gagal memuat data antrian.");
    }
    applyQueuePayload(body);
    return true;
  } catch (error) {
    if (!hasReceivedData) {
      els.queueLoading.hidden = true;
      els.queueEmpty.hidden = false;
      els.queueEmptyTitle.textContent = "Antrian belum dapat dimuat";
      els.queueEmptyCopy.textContent = "Periksa koneksi Wi-Fi Anda lalu tekan Coba Muat Ulang.";
      els.emptyShowAll.hidden = true;
    }
    setConnectionStatus("error", "Terputus");
    showErrorBanner(error.message || "Koneksi ke server gagal.");
    return false;
  }
}

function connectEvents() {
  if (events) {
    events.close();
    events = null;
  }
  setConnectionStatus("connecting", "Menghubungkan");
  events = new EventSource("/api/public/events");
  events.onopen = () => {
    setConnectionStatus("live", "Live");
    hideErrorBanner();
  };
  events.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      setConnectionStatus("live", "Live");
      applyQueuePayload(payload);
    } catch {
      // Abaikan frame tidak utuh; pembaruan berikutnya menyusul.
    }
  };
  events.addEventListener("playback", (event) => {
    if (!data?.current) return;
    try {
      const pb = JSON.parse(event.data);
      const prevPaused = Boolean(data.current.paused);
      data.current.paused = Boolean(pb.paused);
      data.current.playing = Boolean(pb.playing);
      if (Number(pb.duration) > 0) data.current.duration = Number(pb.duration);
      basePosition = Math.max(0, Number(pb.position) || 0);
      lastPlaybackAt = Date.now();
      if (prevPaused !== data.current.paused) {
        renderStage();
      } else {
        updateLiveTimers();
      }
    } catch {
      // Abaikan frame playback rusak.
    }
  });
  events.onerror = () => {
    setConnectionStatus("error", "Terputus");
    showErrorBanner("Koneksi langsung terputus. Mencoba menghubungkan ulang secara otomatis.");
  };
}

// Event listeners
els.pinToggleBtn.addEventListener("click", () => {
  if (pickerOpen) closePicker(true);
  else openPicker(els.pinToggleBtn);
});
els.pinChangeBtn.addEventListener("click", () => openPicker(els.pinChangeBtn));
els.pinClearBtn.addEventListener("click", () => {
  closePicker(false);
  setPinnedTable("");
  els.pinToggleBtn.focus({ preventScroll: true });
});
els.pinCloseBtn.addEventListener("click", () => closePicker(true));

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && pickerOpen) {
    event.preventDefault();
    closePicker(true);
  }
});

function setFilterMode(mode) {
  filterMode = mode === "mine" ? "mine" : "all";
  updateFilterTabs();
  if (data) renderList(computeTicketMetrics(data.queue || [], data.current || null));
}

els.filterAll.addEventListener("click", () => setFilterMode("all"));
els.filterMine.addEventListener("click", () => setFilterMode("mine"));
els.emptyShowAll.addEventListener("click", () => setFilterMode("all"));

els.queueFilter.addEventListener("keydown", (event) => {
  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
  event.preventDefault();
  if (filterMode === "all") {
    setFilterMode("mine");
    els.filterMine.focus();
  } else {
    setFilterMode("all");
    els.filterAll.focus();
  }
});

els.retryBtn.addEventListener("click", async () => {
  els.retryBtn.disabled = true;
  await fetchQueueOnce();
  connectEvents();
  els.retryBtn.disabled = false;
});

updateClock();
setInterval(updateLiveTimers, 1000);
void fetchQueueOnce();
connectEvents();
