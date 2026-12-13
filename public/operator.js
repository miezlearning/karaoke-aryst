const els = {
  live: document.querySelector("#live"),
  liveText: document.querySelector("#live-text"),
  clock: document.querySelector("#clock"),
  queueList: document.querySelector("#queue-list"),
  queueCount: document.querySelector("#queue-count"),
  nowCard: document.querySelector("#now-card"),
  playNext: document.querySelector("#play-next"),
  historyList: document.querySelector("#history-list"),
  eventList: document.querySelector("#event-list"),
  form: document.querySelector("#ticket-form"),
  label: document.querySelector("#label"),
  song1: document.querySelector("#song1"),
  song2: document.querySelector("#song2"),
  issueButton: document.querySelector("#issue-button"),
  reset: document.querySelector("#reset"),
  toast: document.querySelector("#toast"),
  replaceDialog: document.querySelector("#replace-dialog"),
  replaceForm: document.querySelector("#replace-form"),
  replaceContext: document.querySelector("#replace-context"),
  replaceUrl: document.querySelector("#replace-url"),
  replaceCancel: document.querySelector("#replace-cancel"),
  replaceSubmit: document.querySelector("#replace-submit"),
  searchDialog: document.querySelector("#search-dialog"),
  searchForm: document.querySelector("#search-form"),
  searchContext: document.querySelector("#search-context"),
  searchQuery: document.querySelector("#search-query"),
  searchKaraoke: document.querySelector("#search-karaoke"),
  searchResults: document.querySelector("#search-results"),
  searchSubmit: document.querySelector("#search-submit"),
  searchClose: document.querySelector("#search-close"),
  tablePicker: document.querySelector("#table-picker"),
  tableCustomToggle: document.querySelector("#table-custom-toggle"),
  pitchPicker: document.querySelector("#pitch-picker"),
};

const DEFAULT_TABLES = Array.from({ length: 12 }, (_, index) => `Meja ${index + 1}`);

const TICKET_STATUS = {
  waiting: "Menunggu",
  playing: "Diputar",
  done: "Selesai",
  no_show: "No-show",
  void: "Dibatalkan",
};

const SLOT_STATUS = {
  preparing: "Menyiapkan",
  ready: "Siap",
  playing: "Diputar",
  played: "Selesai",
  skipped: "Dilewati",
  failed: "Gagal",
};

const EVENT_LABEL = {
  "ticket.created": "Kertas diterbitkan",
  "ticket.done_auto": "Tiket selesai",
  "ticket.no_show": "Tiket no-show",
  "ticket.void": "Tiket dibatalkan",
  "slot.ready": "Lagu siap",
  "slot.failed": "Lagu gagal disiapkan",
  "slot.started": "Lagu mulai",
  "slot.played": "Lagu selesai",
  "slot.skipped": "Lagu dilewati",
  "slot.failed_playback": "Video gagal diputar",
  "slot.replace_requested": "Permintaan ganti lagu",
  "slot.replaced": "Lagu diganti",
  "slot.replace_failed": "Ganti lagu gagal",
  "queue.wait_timeout": "Menunggu lagu terlalu lama",
  "server.recovered": "Server dipulihkan",
};

let latest = null;
let events = null;
let replaceTarget = null;
let toastTimer = null;
let searchTarget = null;
let searchToken = 0;
let selectedTable = "";

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[character];
  });
}

function padNumber(value) {
  return String(value).padStart(3, "0");
}

function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  const minutes = Math.floor(value / 60);
  const rest = String(value % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

function setLive(on) {
  els.live.classList.toggle("on", on);
  els.liveText.textContent = on ? "Live" : "Menyambung ulang";
}

function toast(message, isError = false) {
  els.toast.textContent = message;
  els.toast.classList.toggle("error", isError);
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 4200);
}

async function post(url, body = {}) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Terjadi kesalahan.");
  }
  return data;
}

function paintTableSelection(table) {
  for (const button of els.tablePicker.querySelectorAll(".table-choice")) {
    const active = Boolean(table) && button.dataset.table === table;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function renderTablePicker(tables) {
  els.tablePicker.replaceChildren();
  for (const table of tables) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "table-choice";
    button.dataset.table = table;
    button.textContent = table;
    button.title = table;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => selectTable(table));
    els.tablePicker.append(button);
  }
  paintTableSelection(selectedTable);
}

function selectTable(table) {
  selectedTable = table;
  els.label.value = table;
  els.label.hidden = true;
  els.tableCustomToggle.textContent = "Nama meja lain...";
  paintTableSelection(table);
}

function resetTablePicker() {
  selectedTable = "";
  els.label.value = "";
  els.label.hidden = true;
  els.tableCustomToggle.textContent = "Nama meja lain...";
  paintTableSelection("");
}

function toggleCustomTable() {
  if (els.label.hidden) {
    selectedTable = "";
    paintTableSelection("");
    els.label.hidden = false;
    els.label.value = "";
    els.tableCustomToggle.textContent = "Kembali ke daftar meja";
    els.label.focus();
    return;
  }
  resetTablePicker();
}

async function loadTables() {
  try {
    const response = await fetch("/api/config");
    const data = await response.json().catch(() => ({}));
    const tables = Array.isArray(data.tables)
      ? data.tables.filter((table) => typeof table === "string" && table.trim())
      : [];
    if (tables.length) renderTablePicker(tables);
  } catch {
    // Tetap pakai daftar meja bawaan.
  }
}

function getPitch() {
  return document.querySelector('input[name="pitch"]:checked')?.value || "";
}

function paintPitch() {
  for (const choice of els.pitchPicker.querySelectorAll(".pitch-choice")) {
    choice.classList.toggle("is-selected", choice.querySelector("input").checked);
  }
}

function connect() {
  if (events) events.close();
  events = new EventSource("/api/events");
  events.onopen = () => setLive(true);
  events.onerror = () => setLive(false);
  events.onmessage = (event) => {
    try {
      latest = JSON.parse(event.data);
      render(latest);
      setLive(true);
    } catch {
      setLive(false);
    }
  };
  events.addEventListener("playback", (event) => {
    try {
      const playback = JSON.parse(event.data);
      if (latest) {
        latest.playback = playback;
        updatePlayerUI(playback);
      }
    } catch {
      // Frame rusak; laporan playback berikutnya akan menyusul.
    }
  });
}

let nowCardKey = null;
let scrubbing = false;
let volumeInteracting = false;

function nextUpText(state, current) {
  const tickets = [...state.queue].sort((a, b) => a.number - b.number);
  const own = tickets.find((ticket) => ticket.id === current.ticketId);
  if (own) {
    const later = [...own.slots]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((slot) => slot.slotNo > current.slotNo && (slot.status === "ready" || slot.status === "preparing" || slot.pending));
    if (later) {
      return `Lanjut lagu ${later.slotNo} tiket ini: <strong>${escapeHtml(later.title || "...")}</strong>`;
    }
  }
  for (const ticket of tickets) {
    if (ticket.id === current.ticketId) continue;
    const slot = [...ticket.slots]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((item) => item.status === "ready" || item.status === "preparing" || item.pending);
    if (slot) {
      return `Berikutnya: <strong>${padNumber(ticket.number)} · ${escapeHtml(ticket.label)}</strong> — ${escapeHtml(slot.title || "...")}`;
    }
  }
  return "Berikutnya: belum ada lagu lain di antrian.";
}

function playerStatusText(playback) {
  if (!playback?.displayConnected) {
    return {
      warning: true,
      text: "Layar TV tidak melapor (tertutup, mati, atau jaringan putus). Kontrol pause/seek tidak akan sampai ke TV — buka kembali /display di TV. Volume/mute tetap tersimpan dan diterapkan saat layar kembali.",
    };
  }
  if (playback.paused) {
    return { warning: false, paused: true, text: "Lagu dijeda dari operator. Tekan Lanjutkan untuk memutar lagi." };
  }
  if (playback.displayBlocked) {
    return { warning: true, text: "Layar TV belum diaktifkan. Klik “Aktifkan layar” di TV sekali, lalu pause/seek bisa bekerja." };
  }
  if (!playback.displayPlaying) {
    return { warning: false, text: "Layar terhubung, lagu belum benar-benar berbunyi (buffering atau menunggu metadata)." };
  }
  return { warning: false, text: "Layar TV terhubung dan lagu sedang diputar." };
}

function updatePlayerUI(playback) {
  const card = els.nowCard.querySelector(".now-active");
  if (!card || !playback) return;
  const seek = card.querySelector("[data-player-seek]");
  const elapsed = card.querySelector("[data-player-elapsed]");
  const remaining = card.querySelector("[data-player-remaining]");
  const pauseBtn = card.querySelector("[data-player-pause]");
  const status = card.querySelector("[data-player-status]");
  const volume = card.querySelector("[data-player-volume]");
  const volumeValue = card.querySelector("[data-player-volume-value]");
  const muteBtn = card.querySelector("[data-player-mute]");
  const duration = Number(latest?.current?.duration) || 0;
  const position = Math.max(0, Number(playback.position) || 0);

  if (seek && duration > 0) {
    seek.max = String(Math.floor(duration));
    if (!scrubbing) seek.value = String(Math.floor(Math.min(position, duration)));
    if (elapsed) elapsed.textContent = formatDuration(scrubbing ? Number(seek.value) : position);
    if (remaining) remaining.textContent = `-${formatDuration(Math.max(0, duration - (scrubbing ? Number(seek.value) : position)))}`;
  }
  if (pauseBtn) {
    pauseBtn.textContent = playback.paused ? "▶ Lanjutkan" : "⏸ Jeda";
    pauseBtn.setAttribute("aria-pressed", String(Boolean(playback.paused)));
  }
  for (const btn of card.querySelectorAll("[data-player-control]")) {
    btn.disabled = !playback.displayConnected;
    btn.title = playback.displayConnected ? "" : "Layar TV tidak terhubung";
  }
  if (volume && !volumeInteracting) volume.value = String(playback.volume ?? 100);
  if (volumeValue) volumeValue.textContent = `${playback.volume ?? 100}%`;
  if (muteBtn) muteBtn.textContent = playback.muted ? "🔇 Suara mati" : "🔊 Suara";
  if (status) {
    const info = playerStatusText(playback);
    status.textContent = info.text;
    status.classList.toggle("is-warning", info.warning);
    status.classList.toggle("is-paused", Boolean(info.paused));
    status.hidden = false;
  }
}

async function postPlayback(action, body = {}, successMessage = "") {
  try {
    await post(`/api/play/${action}`, body);
    if (successMessage) toast(successMessage);
  } catch (error) {
    toast(error.message, true);
  } finally {
    if (latest) renderNow(latest);
  }
}

function seekRelative(delta) {
  const playback = latest?.playback;
  const duration = Number(latest?.current?.duration) || 0;
  if (!playback || !latest?.current) return;
  const target = Math.max(0, Math.min(duration || Number.MAX_SAFE_INTEGER, (Number(playback.position) || 0) + delta));
  void postPlayback("seek", { position: target });
}

function render(state) {
  renderNow(state);
  renderQueue(state);
  renderHistory(state);
  renderEvents(state);
  els.queueCount.textContent = state.queue.length
    ? `${state.queue.length} tiket`
    : "";
}

function renderNow(state) {
  const current = state.current;
  const hasWaiting = state.queue.some((ticket) => ticket.status === "waiting");
  els.playNext.disabled = Boolean(current) || !hasWaiting;

  if (!current) {
    nowCardKey = null;
    scrubbing = false;
    volumeInteracting = false;
    els.nowCard.innerHTML = `
      <div class="now-empty">
        <strong>Belum ada lagu.</strong>
        Terbitkan kertas, lalu tekan Putar berikutnya. Kalau lagu masih disiapkan, tombol akan menunggu.
      </div>
    `;
    return;
  }

  const key = `${current.ticketId}:${current.slotNo}:${current.videoId}`;
  if (key === nowCardKey && els.nowCard.querySelector(".now-active")) {
    const nextLine = els.nowCard.querySelector("[data-player-next]");
    if (nextLine) nextLine.innerHTML = nextUpText(state, current);
    updatePlayerUI(state.playback);
    return;
  }
  nowCardKey = key;
  scrubbing = false;
  volumeInteracting = false;

  els.nowCard.innerHTML = `
    <div class="now-active">
      <span class="now-number">${padNumber(current.number)}</span>
      <div>
        <h3 class="now-title" title="${escapeHtml(current.title)}">${escapeHtml(current.title)}</h3>
        <p class="now-meta">${escapeHtml(current.label)} · lagu ${current.slotNo} · ${formatDuration(current.duration)}</p>
        <div class="player-progress">
          <input type="range" min="0" max="${Math.max(0, Math.floor(current.duration || 0))}" step="1" value="0"
            data-player-seek data-player-control aria-label="Posisi lagu" />
          <div class="player-times">
            <span data-player-elapsed>0:00</span>
            <span data-player-remaining>-${formatDuration(current.duration)}</span>
          </div>
        </div>
        <div class="player-controls">
          <button class="btn small" type="button" data-player-pause data-player-control aria-pressed="false">⏸ Jeda</button>
          <button class="btn small ghost" type="button" data-player-back data-player-control title="Mundur 5 detik">−5 dtk</button>
          <button class="btn small ghost" type="button" data-player-forward data-player-control title="Maju 5 detik">+5 dtk</button>
          <button class="btn small ghost" type="button" data-player-restart data-player-control>↺ Ulang dari awal</button>
          <button class="btn small ghost" type="button" data-player-mute>🔊 Suara</button>
        </div>
        <div class="player-volume">
          <span>Volume TV</span>
          <input type="range" min="0" max="100" step="1" value="100" data-player-volume aria-label="Volume TV" />
          <span class="player-volume-value" data-player-volume-value>100%</span>
        </div>
        <p class="player-status" data-player-status role="status">Menghubungi layar TV…</p>
        <p class="player-next" data-player-next>${nextUpText(state, current)}</p>
        <p class="player-hint">Geser untuk seek (lepas untuk lompat), atau saat tidak mengetik: <kbd>Space</kbd> jeda/lanjut, <kbd>←</kbd>/<kbd>→</kbd> −/+5 dtk, <kbd>R</kbd> ulang.</p>
        <div class="now-actions">
          <button class="btn small danger" type="button" data-action="skip" data-ticket="${current.ticketId}">Skip lagu</button>
        </div>
      </div>
    </div>
  `;
  updatePlayerUI(state.playback);
}

function slotStatusText(ticket, slot) {
  if (slot.pending) {
    const title = slot.pending.title && slot.pending.title !== "Menyiapkan..."
      ? ` ke ${slot.pending.title}`
      : "";
    return `Mengganti${title}`;
  }
  if (slot.status === "preparing") return "Menyiapkan lagu";
  return SLOT_STATUS[slot.status] || slot.status;
}

function canReplace(ticket, slot) {
  if (["done", "no_show", "void"].includes(ticket.status)) return false;
  if (["playing", "played", "skipped"].includes(slot.status)) return false;
  if (slot.pending) return false;
  return true;
}

function renderSlot(ticket, slot) {
  const isBusy = slot.status === "preparing" || slot.pending;
  const dotClass = slot.pending ? "replacing" : slot.status;
  const title = slot.title || slot.videoId || "Tanpa judul";
  const status = slotStatusText(ticket, slot);
  const meta = [
    slot.duration ? formatDuration(slot.duration) : null,
    status,
  ].filter(Boolean).join(" · ");
  const error = slot.pending?.error || slot.error || slot.lastError;
  const replaceButton = canReplace(ticket, slot)
    ? `<button class="btn small ghost" type="button" data-action="replace" data-ticket="${ticket.id}" data-slot="${slot.slotNo}">Ganti</button>`
    : "";

  return `
    <div class="slot ${slot.status === "playing" ? "is-playing" : ""} ${slot.status === "failed" ? "is-failed" : ""}">
      <span class="slot-index">${slot.slotNo}</span>
      <div class="slot-main">
        <div class="slot-title" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
        <div class="slot-meta status-line">
          ${isBusy ? '<span class="spinner" aria-hidden="true"></span>' : `<span class="dot ${dotClass}" aria-hidden="true"></span>`}
          <span>${escapeHtml(meta)}</span>
        </div>
        ${error ? `<div class="slot-meta" style="color: var(--danger)">${escapeHtml(error)}</div>` : ""}
      </div>
      <div class="slot-actions">${replaceButton}</div>
    </div>
  `;
}

function renderQueue(state) {
  if (!state.queue.length) {
    els.queueList.innerHTML = `
      <div class="empty">
        <strong>Antrian kosong.</strong>
        Terbitkan kertas pertama untuk memulai.
      </div>
    `;
    return;
  }

  els.queueList.innerHTML = state.queue
    .map((ticket) => {
      const current = state.current?.ticketId === ticket.id;
      const stateLabel = current ? "Diputar" : TICKET_STATUS[ticket.status] || ticket.status;
      const slots = [...ticket.slots]
        .sort((a, b) => a.slotNo - b.slotNo)
        .map((slot) => renderSlot(ticket, slot))
        .join("");

      const actions = current
        ? `
          <button class="btn small danger" type="button" data-action="skip" data-ticket="${ticket.id}">Skip lagu</button>
          <button class="btn small ghost" type="button" data-action="void" data-ticket="${ticket.id}">Batalkan tiket</button>
        `
        : `
          <button class="btn small ghost" type="button" data-action="noshow" data-ticket="${ticket.id}">No-show</button>
          <button class="btn small ghost danger" type="button" data-action="void" data-ticket="${ticket.id}">Batalkan</button>
        `;

      return `
        <article class="ticket ${current ? "is-current" : ""}" data-ticket="${ticket.id}">
          <div class="ticket-number">${padNumber(ticket.number)}</div>
          <div class="ticket-main">
            <div class="ticket-head">
              <span class="ticket-label">${escapeHtml(ticket.label)}</span>
              <span class="ticket-state">${escapeHtml(stateLabel)}</span>
            </div>
            <div class="slots">${slots}</div>
            <div class="ticket-actions">${actions}</div>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderHistory(state) {
  if (!state.history.length) {
    els.historyList.innerHTML = '<p class="muted">Belum ada tiket selesai.</p>';
    return;
  }

  els.historyList.innerHTML = state.history
    .slice(0, 6)
    .map(
      (ticket) => `
        <div class="mini-row">
          <strong>${padNumber(ticket.number)} · ${escapeHtml(ticket.label)}</strong>
          <span>${escapeHtml(TICKET_STATUS[ticket.status] || ticket.status)}</span>
        </div>
      `,
    )
    .join("");
}

function renderEvents(state) {
  if (!state.events.length) {
    els.eventList.innerHTML = '<p class="muted">Belum ada aktivitas.</p>';
    return;
  }

  els.eventList.innerHTML = state.events
    .slice(-6)
    .reverse()
    .map((event) => {
      const label = EVENT_LABEL[event.type] || event.type;
      const number = event.number ? `${padNumber(event.number)} · ` : "";
      const detail = event.title || event.error || event.message || "";
      return `
        <div class="mini-row">
          <strong>${escapeHtml(label)}</strong>
          <span title="${escapeHtml(detail)}">${escapeHtml(number)}${escapeHtml(detail).slice(0, 42)}</span>
        </div>
      `;
    })
    .join("");
}

function openReplace(ticketId, slotNo) {
  const ticket = latest?.queue.find((item) => item.id === ticketId)
    || latest?.history.find((item) => item.id === ticketId);
  if (!ticket) return;
  replaceTarget = { ticketId, slotNo };
  els.replaceContext.textContent = `Tiket ${padNumber(ticket.number)} · ${ticket.label} · lagu ${slotNo}`;
  els.replaceUrl.value = "";
  els.replaceDialog.showModal();
  els.replaceUrl.focus();
}

function closeReplace() {
  replaceTarget = null;
  els.replaceDialog.close();
}

function searchStatus(message, isError = false) {
  const status = document.createElement("p");
  status.className = `search-status${isError ? " is-error" : ""}`;
  status.textContent = message;
  return status;
}

function searchTargetLabel(target) {
  if (target === "replace") return "lagu pengganti";
  return target === "song2" ? "lagu 2" : "lagu 1";
}

function openSearch(target) {
  searchTarget = target;
  const label = els.label.value.trim();
  const context = target === "replace"
    ? els.replaceContext.textContent
    : `Untuk ${searchTargetLabel(target)}${label ? ` · ${label}` : ""}`;
  els.searchContext.textContent = `${context}. Pilih hasil untuk mengisi URL.`;
  els.searchDialog.showModal();
  els.searchQuery.focus();
  if (els.searchQuery.value) els.searchQuery.select();
}

function renderSearchResults(results) {
  if (!results.length) {
    els.searchResults.replaceChildren(
      searchStatus("Tidak ada hasil. Coba kata kunci lain."),
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const result of results) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "search-result";
    button.setAttribute("aria-label", `Pilih ${result.title}`);

    const thumb = document.createElement("img");
    thumb.className = "search-thumb";
    thumb.src = result.thumbnail;
    thumb.alt = "";
    thumb.loading = "lazy";
    thumb.referrerPolicy = "no-referrer";

    const copy = document.createElement("span");
    copy.className = "search-copy";
    const title = document.createElement("span");
    title.className = "search-title";
    title.textContent = result.title;
    const meta = document.createElement("span");
    meta.className = "search-meta";
    meta.textContent = [
      result.duration ? formatDuration(result.duration) : null,
      "YouTube",
    ].filter(Boolean).join(" · ");
    copy.append(title, meta);

    const pick = document.createElement("span");
    pick.className = "search-pick";
    pick.textContent = "Pilih";

    button.append(thumb, copy, pick);
    button.addEventListener("click", () => chooseSearchResult(result));
    fragment.append(button);
  }
  els.searchResults.replaceChildren(fragment);
}

async function runSearch(query) {
  const token = ++searchToken;
  els.searchSubmit.disabled = true;
  els.searchSubmit.textContent = "Mencari...";
  els.searchResults.setAttribute("aria-busy", "true");
  els.searchResults.replaceChildren(searchStatus("Mencari di YouTube..."));

  const params = new URLSearchParams({ q: query });
  const pitch = getPitch();
  if (pitch) params.set("pitch", pitch);

  try {
    const response = await fetch(`/api/search?${params.toString()}`);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Pencarian gagal.");
    if (token !== searchToken) return;
    renderSearchResults(Array.isArray(data.results) ? data.results : []);
  } catch (error) {
    if (token !== searchToken) return;
    els.searchResults.replaceChildren(searchStatus(error.message, true));
  } finally {
    if (token === searchToken) {
      els.searchSubmit.disabled = false;
      els.searchSubmit.textContent = "Cari";
      els.searchResults.setAttribute("aria-busy", "false");
    }
  }
}

function chooseSearchResult(result) {
  const target = searchTarget;
  if (!target) return;

  if (target === "replace") {
    els.replaceUrl.value = result.url;
    els.searchDialog.close();
    toast("Lagu pengganti dipilih. Tekan Ganti lagu untuk memproses.");
    els.replaceSubmit.focus();
    return;
  }

  els[target].value = result.url;
  els.searchDialog.close();
  toast(`Lagu dipilih untuk ${searchTargetLabel(target)}.`);
  els[target].focus();
}

els.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const raw = els.searchQuery.value.trim();
  if (raw.length < 2) {
    toast("Kata kunci minimal 2 karakter.", true);
    els.searchQuery.focus();
    return;
  }
  const query = els.searchKaraoke.checked && !/\bkaraoke\b/i.test(raw)
    ? `${raw} karaoke`
    : raw;
  void runSearch(query);
});

els.searchClose.addEventListener("click", () => els.searchDialog.close());

els.pitchPicker.addEventListener("change", () => {
  paintPitch();
  if (els.searchQuery.value.trim().length >= 2) {
    els.searchForm.requestSubmit();
  }
});

els.tableCustomToggle.addEventListener("click", toggleCustomTable);

els.searchDialog.addEventListener("close", () => {
  searchTarget = null;
  els.searchResults.removeAttribute("aria-busy");
});

document.addEventListener("click", (event) => {
  const button = event.target.closest("button[data-search]");
  if (!button) return;
  openSearch(button.dataset.search);
});

els.form.addEventListener("reset", resetTablePicker);

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const label = els.label.value.trim();
  if (!label) {
    toast("Pilih meja dulu.", true);
    if (els.label.hidden) {
      els.tablePicker.querySelector(".table-choice")?.focus();
    } else {
      els.label.focus();
    }
    return;
  }

  const songs = [els.song1.value.trim(), els.song2.value.trim()].filter(Boolean);
  if (!songs.length) {
    toast("Isi minimal satu URL lagu.", true);
    return;
  }

  els.issueButton.disabled = true;
  els.issueButton.textContent = "Mengirim...";
  try {
    await post("/api/tickets", { label, songs });
    els.form.reset();
    els.song1.focus();
    toast("Kertas diterbitkan. Lagu sedang disiapkan.");
  } catch (error) {
    toast(error.message, true);
  } finally {
    els.issueButton.disabled = false;
    els.issueButton.textContent = "Terbitkan dan antrikan";
  }
});

els.playNext.addEventListener("click", async () => {
  els.playNext.disabled = true;
  try {
    const data = await post("/api/play/next");
    if (data.waiting) {
      toast("Belum ada lagu siap. Tunggu proses unduh selesai.");
    } else {
      toast("Lagu berikutnya diputar.");
    }
  } catch (error) {
    toast(error.message, true);
  } finally {
    if (latest) render(latest);
  }
});

// --- Kontrol player (pause/seek/volume) ---
let volumeTimer = null;

function togglePause() {
  if (!latest?.playback) return;
  if (latest.playback.paused) {
    void postPlayback("resume", {}, "Lagu dilanjutkan.");
  } else {
    void postPlayback("pause", {}, "Lagu dijeda.");
  }
}

els.nowCard.addEventListener("click", (event) => {
  if (event.target.closest("[data-player-pause]")) {
    togglePause();
    return;
  }
  if (event.target.closest("[data-player-back]")) {
    seekRelative(-5);
    return;
  }
  if (event.target.closest("[data-player-forward]")) {
    seekRelative(5);
    return;
  }
  if (event.target.closest("[data-player-restart]")) {
    void postPlayback("restart", {}, "Lagu diulang dari awal.");
    return;
  }
  if (event.target.closest("[data-player-mute]")) {
    const muted = !latest?.playback?.muted;
    void postPlayback("volume", { muted }, muted ? "Suara TV dimatikan." : "Suara TV dinyalakan.");
  }
});

els.nowCard.addEventListener("input", (event) => {
  const seek = event.target.closest("[data-player-seek]");
  if (seek) {
    scrubbing = true;
    const duration = Number(latest?.current?.duration) || 0;
    const value = Number(seek.value);
    const elapsed = els.nowCard.querySelector("[data-player-elapsed]");
    const remaining = els.nowCard.querySelector("[data-player-remaining]");
    if (elapsed) elapsed.textContent = formatDuration(value);
    if (remaining) remaining.textContent = `-${formatDuration(Math.max(0, duration - value))}`;
    return;
  }

  const volume = event.target.closest("[data-player-volume]");
  if (volume) {
    volumeInteracting = true;
    const value = Number(volume.value);
    const label = els.nowCard.querySelector("[data-player-volume-value]");
    if (label) label.textContent = `${value}%`;
    clearTimeout(volumeTimer);
    volumeTimer = setTimeout(() => {
      void postPlayback("volume", { volume: value, muted: value === 0 });
    }, 250);
  }
});

els.nowCard.addEventListener("change", (event) => {
  const seek = event.target.closest("[data-player-seek]");
  if (seek) {
    scrubbing = false;
    void postPlayback("seek", { position: Number(seek.value) });
    return;
  }
  const volume = event.target.closest("[data-player-volume]");
  if (volume) {
    volumeInteracting = false;
    clearTimeout(volumeTimer);
    const value = Number(volume.value);
    void postPlayback("volume", { volume: value, muted: value === 0 });
  }
});

document.addEventListener("keydown", (event) => {
  if (!latest?.current || event.metaKey || event.ctrlKey || event.altKey) return;
  if (!(event.target instanceof Element)) return;
  if (event.target.closest("input, textarea, select, [contenteditable]")) return;
  if (document.querySelector("dialog[open]")) return;

  if (event.code === "Space") {
    event.preventDefault();
    togglePause();
  } else if (event.code === "ArrowLeft") {
    event.preventDefault();
    seekRelative(-5);
  } else if (event.code === "ArrowRight") {
    event.preventDefault();
    seekRelative(5);
  } else if (event.code === "KeyR") {
    void postPlayback("restart", {}, "Lagu diulang dari awal.");
  }
});

document.addEventListener("click", async (event) => {
  const button = event.target.closest("button[data-action]");
  if (!button) return;
  const action = button.dataset.action;
  const ticketId = button.dataset.ticket;
  if (!ticketId) return;

  try {
    if (action === "replace") {
      openReplace(ticketId, Number(button.dataset.slot));
      return;
    }

    if (action === "skip") {
      if (!window.confirm("Lewati lagu yang sedang diputar?")) return;
      await post(`/api/tickets/${ticketId}/skip`);
      toast("Lagu dilewati.");
      return;
    }

    if (action === "noshow") {
      if (!window.confirm("Tandai tiket ini no-show? Tiket akan keluar dari antrian.")) return;
      await post(`/api/tickets/${ticketId}/no-show`);
      toast("Tiket ditandai no-show.");
      return;
    }

    if (action === "void") {
      if (!window.confirm("Batalkan tiket ini? Lagu yang belum diputar akan dilewati.")) return;
      await post(`/api/tickets/${ticketId}/void`);
      toast("Tiket dibatalkan.");
    }
  } catch (error) {
    toast(error.message, true);
  }
});

els.replaceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!replaceTarget) return;
  const url = els.replaceUrl.value.trim();
  if (!url) return;

  els.replaceSubmit.disabled = true;
  els.replaceSubmit.textContent = "Mengganti...";
  try {
    await post(
      `/api/tickets/${replaceTarget.ticketId}/slots/${replaceTarget.slotNo}/replace`,
      { url },
    );
    closeReplace();
    toast("Lagu pengganti sedang disiapkan. Nomor antrian tidak berubah.");
  } catch (error) {
    toast(error.message, true);
  } finally {
    els.replaceSubmit.disabled = false;
    els.replaceSubmit.textContent = "Ganti lagu";
  }
});

els.replaceCancel.addEventListener("click", closeReplace);

els.replaceDialog.addEventListener("close", () => {
  replaceTarget = null;
});

els.reset.addEventListener("click", async () => {
  if (!window.confirm("Hapus semua tiket dan mulai sesi baru?")) return;
  try {
    await post("/api/session/reset");
    toast("Sesi baru dimulai.");
  } catch (error) {
    toast(error.message, true);
  }
});

function tickClock() {
  els.clock.textContent = new Date().toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

tickClock();
setInterval(tickClock, 30_000);
renderTablePicker(DEFAULT_TABLES);
paintPitch();
void loadTables();
connect();
