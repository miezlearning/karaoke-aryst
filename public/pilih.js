const els = {
  gate: document.querySelector("#gate"),
  gateError: document.querySelector("#gate-error"),
  loginForm: document.querySelector("#login-form"),
  codeInput: document.querySelector("#code-input"),
  loginSubmit: document.querySelector("#login-submit"),
  app: document.querySelector("#app"),
  logoutBtn: document.querySelector("#logout-btn"),
  statusBanner: document.querySelector("#status-banner"),
  tabCreate: document.querySelector("#tab-create"),
  tabFix: document.querySelector("#tab-fix"),
  viewCreate: document.querySelector("#view-create"),
  viewFix: document.querySelector("#view-fix"),
  previewBox: document.querySelector("#preview-box"),
  previewVideo: document.querySelector("#preview-video"),
  previewStatus: document.querySelector("#preview-status"),
  previewTitle: document.querySelector("#preview-title"),
  previewClose: document.querySelector("#preview-close"),
  tablePicker: document.querySelector("#table-picker"),
  tableCustomToggle: document.querySelector("#table-custom-toggle"),
  customTable: document.querySelector("#custom-table"),
  song1Input: document.querySelector("#song1-input"),
  song1Search: document.querySelector("#song1-search"),
  song1Selected: document.querySelector("#song1-selected"),
  song1Results: document.querySelector("#song1-results"),
  song2Input: document.querySelector("#song2-input"),
  song2Search: document.querySelector("#song2-search"),
  song2Selected: document.querySelector("#song2-selected"),
  song2Results: document.querySelector("#song2-results"),
  createSubmit: document.querySelector("#create-submit"),
  fixList: document.querySelector("#fix-list"),
  fixPicker: document.querySelector("#fix-picker"),
  fixTargetTitle: document.querySelector("#fix-target-title"),
  fixTargetInfo: document.querySelector("#fix-target-info"),
  fixSearchInput: document.querySelector("#fix-search-input"),
  fixSearchBtn: document.querySelector("#fix-search-btn"),
  fixResults: document.querySelector("#fix-results"),
  fixConfirm: document.querySelector("#fix-confirm"),
  fixConfirmThumb: document.querySelector("#fix-confirm-thumb"),
  fixConfirmTitle: document.querySelector("#fix-confirm-title"),
  fixConfirmMeta: document.querySelector("#fix-confirm-meta"),
  fixConfirmBtn: document.querySelector("#fix-confirm-btn"),
  fixCancelConfirm: document.querySelector("#fix-cancel-confirm"),
  fixCloseBtn: document.querySelector("#fix-close-btn"),
  doneView: document.querySelector("#done-view"),
  doneTitle: document.querySelector("#done-title"),
  doneText: document.querySelector("#done-text"),
  doneAgain: document.querySelector("#done-again"),
  doneBack: document.querySelector("#done-back"),
  thumbDialog: document.querySelector("#thumb-dialog"),
  thumbDialogImg: document.querySelector("#thumb-dialog-img"),
  thumbDialogTitle: document.querySelector("#thumb-dialog-title"),
  thumbDialogMeta: document.querySelector("#thumb-dialog-meta"),
  thumbDialogClose: document.querySelector("#thumb-dialog-close"),
  toast: document.querySelector("#toast"),
};

const EXPAND_ICON = '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 2.5H2.5v3.7M9.8 2.5h3.7v3.7M6.2 13.5H2.5V9.8M9.8 13.5h3.7V9.8"/></svg>';
const SLOT_STATUS = {
  preparing: "Menyiapkan",
  ready: "Siap",
  playing: "Diputar",
  played: "Selesai",
  skipped: "Dilewati",
  failed: "Gagal",
};
const TICKET_STATUS = {
  waiting: "Menunggu",
  playing: "Diputar",
  done: "Selesai",
  no_show: "Lewat",
  void: "Dibatalkan",
};

let latestState = null;
let events = null;
let currentMode = "create";
let lastDoneMode = "create";
let selectedTable = "";
let customMode = false;
let fixTarget = null;
let fixCandidate = null;
let previewResult = null;
let thumbReturnFocus = null;
let toastTimer = null;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => {
    const map = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return map[character];
  });
}

function padNumber(value) {
  return String(value).padStart(3, "0");
}

function formatDuration(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

function toast(message, isError = false) {
  els.toast.textContent = message;
  els.toast.classList.toggle("error", isError);
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove("show"), 4200);
}

function showStatus(message, isError = false) {
  els.statusBanner.textContent = message;
  els.statusBanner.classList.toggle("is-error", isError);
  els.statusBanner.hidden = false;
}

function hideStatus() {
  els.statusBanner.hidden = true;
}

function parseLinkId(text) {
  const value = String(text || "").trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return value;
  const match = value.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/i);
  return match ? match[1] : null;
}

function setGateError(message) {
  els.gateError.textContent = message || "";
  els.gateError.hidden = !message;
}

function showGate(message) {
  if (events) {
    events.close();
    events = null;
  }
  els.app.hidden = true;
  els.gate.hidden = false;
  setGateError(message || "");
  els.codeInput.focus();
  els.codeInput.select();
}

async function fetchJson(url, opts = {}) {
  const res = await fetch(url, {
    method: opts.method || "GET",
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) },
    body: opts.body,
    signal: opts.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 || res.status === 402) {
    showGate(data.error || "Sesi berakhir. Petugas perlu masuk lagi.");
    throw new Error(data.error || "Sesi berakhir.");
  }
  if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
  return data;
}

async function checkStatus() {
  const res = await fetch("/api/auth/status");
  const data = await res.json().catch(() => ({}));
  if (data.licensed === false) {
    showGate(data.licenseError || "Perangkat belum diaktivasi.");
    return false;
  }
  if (data.authenticated && data.role === "customer") return true;
  showGate();
  return false;
}

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = els.codeInput.value.replace(/\D/g, "");
  if (code.length !== 6) {
    setGateError("Kode harus 6 digit.");
    return;
  }
  els.loginSubmit.disabled = true;
  els.loginSubmit.textContent = "Memasuki...";
  try {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, role: "customer", label: "Pelanggan" }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || "Gagal masuk.");
    els.codeInput.value = "";
    setGateError("");
    await bootApp();
  } catch (error) {
    setGateError(error.message);
  } finally {
    els.loginSubmit.disabled = false;
    els.loginSubmit.textContent = "Masuk Pilih Lagu";
  }
});

els.logoutBtn.addEventListener("click", async () => {
  const ok = window.confirm(
    "Keluar dari Pilih Lagu? Anda perlu memasukkan kode akses 6 digit lagi untuk masuk.",
  );
  if (!ok) return;
  try {
    await fetch("/api/auth/logout", { method: "POST" });
  } catch {
    // Abaikan kegagalan jaringan saat keluar.
  }
  location.reload();
});

async function refreshState() {
  const data = await fetchJson("/api/state");
  applyState(data);
  return data;
}

function applyState(data) {
  latestState = data;
  renderTables();
  if (!fixTarget && currentMode !== "done") renderFixList();
}

function connectEvents() {
  if (events) events.close();
  events = new EventSource("/api/events?role=customer");
  events.onmessage = (event) => {
    try {
      applyState(JSON.parse(event.data));
    } catch {
      // Abaikan frame rusak, state berikutnya akan tiba.
    }
  };
  events.onerror = () => {};
}

async function bootApp() {
  els.gate.hidden = true;
  els.app.hidden = false;
  await refreshState();
  connectEvents();
  els.song1Input.focus({ preventScroll: true });
}

function switchMode(mode) {
  currentMode = mode;
  els.tabCreate.setAttribute("aria-selected", String(mode === "create"));
  els.tabFix.setAttribute("aria-selected", String(mode === "fix"));
  els.tabCreate.tabIndex = mode === "create" ? 0 : -1;
  els.tabFix.tabIndex = mode === "fix" ? 0 : -1;
  els.viewCreate.hidden = mode !== "create";
  els.viewFix.hidden = mode !== "fix";
  els.doneView.hidden = true;
  closePreview();
  hideStatus();
  window.scrollTo({ top: 0 });
  if (mode === "create") {
    els.song1Input.focus({ preventScroll: true });
  } else {
    renderFixList();
  }
}

els.tabCreate.addEventListener("click", () => switchMode("create"));
els.tabFix.addEventListener("click", () => switchMode("fix"));

function renderTables() {
  const tables =
    Array.isArray(latestState?.settings?.tables) && latestState.settings.tables.length
      ? latestState.settings.tables
      : Array.from({ length: 12 }, (_, index) => `Meja ${index + 1}`);
  els.tablePicker.replaceChildren();
  for (const label of tables) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "table-choice" + (!customMode && selectedTable === label ? " is-selected" : "");
    btn.textContent = label;
    btn.setAttribute("aria-pressed", String(!customMode && selectedTable === label));
    btn.addEventListener("click", () => {
      customMode = false;
      els.customTable.hidden = true;
      selectedTable = label;
      renderTables();
    });
    els.tablePicker.append(btn);
  }
}

els.tableCustomToggle.addEventListener("click", () => {
  customMode = !customMode;
  els.customTable.hidden = !customMode;
  if (customMode) {
    selectedTable = "";
    renderTables();
    els.customTable.focus();
  } else {
    renderTables();
  }
});

function thumbLargeSrc(result) {
  const videoId = result?.videoId;
  return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)
    ? `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`
    : "";
}

function thumbFallbackSrc(result) {
  const videoId = result?.videoId;
  return videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)
    ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
    : result?.thumbnail || "";
}

function createThumbButton(result) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "thumb-zoom-btn";
  button.title = "Perbesar cuplikan";
  button.setAttribute("aria-label", `Perbesar cuplikan ${result.title || "lagu"}`);
  const img = document.createElement("img");
  img.src = result.thumbnail || thumbLargeSrc(result) || thumbFallbackSrc(result);
  img.alt = "";
  img.width = 112;
  img.height = 63;
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";
  const badge = document.createElement("span");
  badge.className = "thumb-zoom-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.innerHTML = EXPAND_ICON;
  button.append(img, badge);
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    openThumbDialog(result, button);
  });
  return button;
}

function openThumbDialog(result, trigger) {
  if (!els.thumbDialog || !result) return;
  const largeSrc = thumbLargeSrc(result);
  const fallbackSrc =
    [result.thumbnail, thumbFallbackSrc(result)].find((src) => src && src !== largeSrc) || largeSrc;
  const primarySrc = largeSrc || fallbackSrc;
  if (!primarySrc) return;
  thumbReturnFocus = trigger || document.activeElement;
  els.thumbDialogTitle.textContent = result.title || "Tanpa judul";
  els.thumbDialogMeta.textContent =
    [result.channel || null, result.duration ? formatDuration(result.duration) : null]
      .filter(Boolean)
      .join(" · ") || "Katalog Lagu";
  els.thumbDialogImg.alt = `Cuplikan video ${result.title || "lagu"}`;
  els.thumbDialogImg.onerror = () => {
    els.thumbDialogImg.onerror = null;
    if (fallbackSrc && fallbackSrc !== primarySrc) els.thumbDialogImg.src = fallbackSrc;
  };
  els.thumbDialogImg.src = primarySrc;
  if (!els.thumbDialog.open) els.thumbDialog.showModal();
  els.thumbDialogClose?.focus();
}

els.thumbDialogClose?.addEventListener("click", () => els.thumbDialog.close());
els.thumbDialog.addEventListener("click", (event) => {
  if (event.target === els.thumbDialog) els.thumbDialog.close();
});
els.thumbDialog.addEventListener("close", () => {
  els.thumbDialogImg.onerror = null;
  const target = thumbReturnFocus;
  thumbReturnFocus = null;
  if (target?.isConnected) target.focus({ preventScroll: true });
});

function updatePreviewButtons() {
  for (const btn of document.querySelectorAll(".pick-preview-btn")) {
    const active = Boolean(
      previewResult && btn.dataset.videoId === previewResult.videoId && !els.previewBox.hidden,
    );
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
    btn.textContent = active ? "Tutup Cek" : "Cek";
  }
}

function closePreview() {
  previewResult = null;
  els.previewVideo.pause();
  els.previewVideo.removeAttribute("src");
  els.previewVideo.removeAttribute("poster");
  els.previewVideo.load();
  els.previewBox.hidden = true;
  updatePreviewButtons();
}

function playPreview(result) {
  previewResult = result;
  els.previewBox.hidden = false;
  els.previewStatus.textContent = "Memuat pratinjau...";
  els.previewTitle.textContent = result.title || "Tanpa judul";
  els.previewVideo.poster = `https://i.ytimg.com/vi/${result.videoId}/hqdefault.jpg`;
  els.previewVideo.src = `/api/preview/${encodeURIComponent(result.videoId)}`;
  els.previewVideo.load();
  void els.previewVideo.play().catch(() => {});
  updatePreviewButtons();
  els.previewBox.scrollIntoView({ behavior: "smooth", block: "start" });
}

function togglePreview(result) {
  if (previewResult?.videoId === result.videoId && !els.previewBox.hidden) {
    closePreview();
    return;
  }
  playPreview(result);
}

els.previewVideo.addEventListener("playing", () => {
  els.previewStatus.textContent = "Sedang diputar";
});
els.previewVideo.addEventListener("canplay", () => {
  if (els.previewVideo.getAttribute("src")) els.previewStatus.textContent = "Sedang diputar";
});
els.previewVideo.addEventListener("error", () => {
  if (els.previewVideo.getAttribute("src")) els.previewStatus.textContent = "Pratinjau tidak tersedia.";
});
els.previewClose.addEventListener("click", closePreview);

function attachSearch({ input, button, resultsEl, onPick, onTyped }) {
  let timer = null;
  let token = 0;
  let controller = null;

  function showStatusText(text, isError = false) {
    const el = document.createElement("p");
    el.className = "pick-status-text" + (isError ? " is-error" : "");
    el.textContent = text;
    resultsEl.replaceChildren(el);
    resultsEl.hidden = false;
  }

  function clearResults() {
    token += 1;
    clearTimeout(timer);
    if (controller) controller.abort();
    controller = null;
    resultsEl.replaceChildren();
    resultsEl.hidden = true;
  }

  function renderResults(results) {
    resultsEl.replaceChildren();
    results.forEach((result) => {
      const card = document.createElement("div");
      card.className = "pick-result";

      const main = document.createElement("div");
      main.className = "pick-result-main";
      const title = document.createElement("p");
      title.className = "pick-result-title";
      title.textContent = result.title || "Tanpa judul";
      const meta = document.createElement("p");
      meta.className = "pick-result-meta";
      meta.textContent =
        [result.channel || null, result.duration ? formatDuration(result.duration) : null]
          .filter(Boolean)
          .join(" · ") || "Katalog Lagu";

      const actions = document.createElement("div");
      actions.className = "pick-result-actions";
      const cekBtn = document.createElement("button");
      cekBtn.type = "button";
      cekBtn.className = "btn ghost small pick-preview-btn";
      cekBtn.dataset.videoId = result.videoId;
      cekBtn.setAttribute("aria-pressed", "false");
      cekBtn.setAttribute("aria-label", `Pratinjau ${result.title || "lagu"}`);
      cekBtn.textContent = "Cek";
      cekBtn.addEventListener("click", () => togglePreview(result));
      const pickBtn = document.createElement("button");
      pickBtn.type = "button";
      pickBtn.className = "btn primary small";
      pickBtn.textContent = "Pilih";
      pickBtn.setAttribute("aria-label", `Pilih ${result.title || "lagu"}`);
      pickBtn.addEventListener("click", () => {
        clearResults();
        onPick(result);
      });
      actions.append(cekBtn, pickBtn);
      main.append(title, meta, actions);
      card.append(createThumbButton(result), main);
      resultsEl.append(card);
    });
    resultsEl.hidden = false;
    updatePreviewButtons();
  }

  async function runSearch() {
    const query = input.value.trim();
    if (query.length < 2) {
      showStatusText("Ketik minimal 2 karakter dulu ya.", true);
      return;
    }
    const linkId = parseLinkId(query);
    if (linkId) {
      clearResults();
      onPick({
        videoId: linkId,
        title: query,
        channel: "",
        duration: 0,
        thumbnail: `https://i.ytimg.com/vi/${linkId}/hqdefault.jpg`,
      });
      return;
    }
    const myToken = ++token;
    if (controller) controller.abort();
    controller = new AbortController();
    showStatusText("Mencari lagu...");
    try {
      const params = new URLSearchParams({ q: query, karaoke: "1" });
      const data = await fetchJson(`/api/search?${params.toString()}`, { signal: controller.signal });
      if (myToken !== token) return;
      const results = Array.isArray(data.results) ? data.results : [];
      if (!results.length) {
        showStatusText("Tidak ada hasil. Coba kata kunci lain.", true);
        return;
      }
      renderResults(results);
    } catch (error) {
      if (myToken === token && error?.name !== "AbortError") {
        showStatusText(error.message || "Pencarian gagal. Coba lagi.", true);
      }
    }
  }

  input.addEventListener("input", () => {
    onTyped?.();
    clearTimeout(timer);
    const query = input.value.trim();
    if (query.length >= 2) {
      timer = setTimeout(() => void runSearch(), 450);
    } else if (!query) {
      clearResults();
    }
  });
  button.addEventListener("click", () => void runSearch());
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      clearTimeout(timer);
      void runSearch();
    }
  });

  return { clearResults, runSearch };
}

function renderSelected(field) {
  const box = field.selectedBox;
  box.replaceChildren();
  if (!field.selected) {
    box.hidden = true;
    return;
  }
  const result = field.selected;
  const img = document.createElement("img");
  img.className = "pick-selected-thumb";
  img.src = result.thumbnail || thumbLargeSrc(result) || thumbFallbackSrc(result);
  img.alt = "";
  img.width = 112;
  img.height = 63;
  img.referrerPolicy = "no-referrer";
  const main = document.createElement("div");
  main.className = "pick-selected-main";
  const kicker = document.createElement("span");
  kicker.className = "pick-selected-kicker";
  kicker.textContent = field.kicker;
  const title = document.createElement("strong");
  title.textContent = result.title || "Tanpa judul";
  const meta = document.createElement("span");
  meta.className = "muted";
  meta.textContent =
    [result.channel || null, result.duration ? formatDuration(result.duration) : null]
      .filter(Boolean)
      .join(" · ") || "Katalog Lagu";
  main.append(kicker, title, meta);
  const actions = document.createElement("div");
  actions.className = "pick-selected-actions";
  const changeBtn = document.createElement("button");
  changeBtn.type = "button";
  changeBtn.className = "btn ghost small";
  changeBtn.textContent = "Ganti";
  changeBtn.addEventListener("click", () => clearSelected(field, true));
  actions.append(changeBtn);
  box.append(img, main, actions);
  box.hidden = false;
}

function clearSelected(field, focusInput) {
  field.selected = null;
  field.panel.clearResults();
  renderSelected(field);
  if (focusInput) {
    field.input.value = "";
    field.input.focus();
  }
}

function selectForField(field, result) {
  field.selected = result;
  field.input.value = result.title || "";
  renderSelected(field);
  if (field === field2) return;
  if (field === field1 && result?.videoId) {
    fetch("/api/prewarm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ videoId: result.videoId }),
    }).catch(() => {});
  }
  field.input.blur();
}

const field1 = {
  selected: null,
  input: els.song1Input,
  selectedBox: els.song1Selected,
  kicker: "Lagu 1 dipilih",
  panel: null,
};
const field2 = {
  selected: null,
  input: els.song2Input,
  selectedBox: els.song2Selected,
  kicker: "Lagu 2 dipilih",
  panel: null,
};
field1.panel = attachSearch({
  input: els.song1Input,
  button: els.song1Search,
  resultsEl: els.song1Results,
  onPick: (result) => selectForField(field1, result),
  onTyped: () => {
    if (field1.selected && els.song1Input.value !== field1.selected.title) clearSelected(field1, false);
  },
});
field2.panel = attachSearch({
  input: els.song2Input,
  button: els.song2Search,
  resultsEl: els.song2Results,
  onPick: (result) => selectForField(field2, result),
  onTyped: () => {
    if (field2.selected && els.song2Input.value !== field2.selected.title) clearSelected(field2, false);
  },
});

function fieldCandidate(field) {
  if (field.selected) return field.selected;
  const linkId = parseLinkId(field.input.value);
  if (!linkId) return null;
  return {
    videoId: linkId,
    title: field.input.value.trim(),
    thumbnail: `https://i.ytimg.com/vi/${linkId}/hqdefault.jpg`,
  };
}

function resetCreateForm() {
  clearSelected(field1, false);
  clearSelected(field2, false);
  field1.input.value = "";
  field2.input.value = "";
  selectedTable = "";
  customMode = false;
  els.customTable.value = "";
  els.customTable.hidden = true;
  renderTables();
}

els.createSubmit.addEventListener("click", async () => {
  const table = (customMode ? els.customTable.value : selectedTable).trim();
  if (!table) {
    showStatus("Pilih meja dulu ya.", true);
    if (customMode) els.customTable.focus();
    return;
  }
  const song1 = fieldCandidate(field1);
  if (!song1) {
    showStatus("Pilih Lagu 1 dulu dari hasil pencarian.", true);
    els.song1Input.focus();
    return;
  }
  let song2 = null;
  if (field2.selected || field2.input.value.trim()) {
    song2 = fieldCandidate(field2);
    if (!song2) {
      showStatus("Lagu 2 belum dipilih. Pilih dari hasil pencarian atau kosongkan Lagu 2.", true);
      els.song2Input.focus();
      return;
    }
  }
  closePreview();
  els.createSubmit.disabled = true;
  els.createSubmit.textContent = "Menerbitkan...";
  try {
    const data = await fetchJson("/api/tickets", {
      method: "POST",
      body: JSON.stringify({ label: table, songs: song2 ? [song1.videoId, song2.videoId] : [song1.videoId] }),
    });
    const ticket = data.ticket || {};
    const titles = [song1.title, song2?.title].filter(Boolean).join(", ");
    await refreshState().catch(() => {});
    showDone(
      "create",
      `Tiket #${padNumber(ticket.number || 0)} terbit`,
      `${table}: ${titles}. Nomor antrian akan dipanggil di layar TV.`,
    );
  } catch (error) {
    showStatus(error.message, true);
    toast(error.message, true);
  } finally {
    els.createSubmit.disabled = false;
    els.createSubmit.textContent = "Terbitkan Tiket";
  }
});

function slotStatusText(slot) {
  if (slot.pending) return "Sedang diganti";
  if (slot.status === "preparing" && slot.deferred) return "Dalam antrian";
  return SLOT_STATUS[slot.status] || slot.status || "";
}

function canFixSlot(slot) {
  return !slot.pending && !["played", "skipped", "removed"].includes(slot.status);
}

function ticketStateLabel(ticket) {
  if (latestState?.current?.ticketId === ticket.id) return "Diputar";
  if (latestState?.intro?.ticketId === ticket.id) return "Bersiap";
  return TICKET_STATUS[ticket.status] || ticket.status || "";
}

function renderFixList() {
  if (!latestState) return;
  const queue = Array.isArray(latestState.queue) ? latestState.queue : [];
  els.fixList.replaceChildren();
  if (!queue.length) {
    const empty = document.createElement("p");
    empty.className = "pick-status-text";
    empty.textContent = "Antrian kosong. Buat tiket baru di tab Buat Tiket Baru.";
    els.fixList.append(empty);
    return;
  }
  for (const ticket of queue) {
    const card = document.createElement("article");
    card.className = "fix-ticket";
    const head = document.createElement("div");
    head.className = "fix-ticket-head";
    const num = document.createElement("span");
    num.className = "fix-ticket-num";
    num.textContent = `#${padNumber(ticket.number)}`;
    const label = document.createElement("span");
    label.className = "fix-ticket-label";
    label.textContent = ticket.label || "";
    const stateBadge = document.createElement("span");
    stateBadge.className = "ticket-state";
    stateBadge.textContent = ticketStateLabel(ticket);
    head.append(num, label, stateBadge);
    card.append(head);

    for (const slot of ticket.slots || []) {
      const row = document.createElement("div");
      row.className = "fix-slot";
      if (slot.videoId) {
        row.append(
          createThumbButton({
            videoId: slot.videoId,
            title: slot.title || "Tanpa judul",
            thumbnail: slot.thumbnail || `https://i.ytimg.com/vi/${slot.videoId}/hqdefault.jpg`,
            duration: slot.duration || 0,
            channel: "",
          }),
        );
      }
      const main = document.createElement("div");
      main.className = "fix-slot-main";
      const title = document.createElement("p");
      title.className = "fix-slot-title";
      title.textContent = `${slot.songNumber || slot.slotNo}. ${slot.title || slot.videoId || "Tanpa judul"}`;
      const meta = document.createElement("p");
      meta.className = "fix-slot-meta";
      meta.textContent = [slot.duration ? formatDuration(slot.duration) : null, slotStatusText(slot)]
        .filter(Boolean)
        .join(" · ");
      main.append(title, meta);
      row.append(main);
      if (canFixSlot(slot)) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn ghost small";
        btn.textContent = "Ganti Lagu";
        btn.setAttribute(
          "aria-label",
          `Ganti lagu ${slot.songNumber || slot.slotNo} tiket ${padNumber(ticket.number)}`,
        );
        btn.addEventListener("click", () => openFixPicker(ticket, slot));
        row.append(btn);
      } else {
        const note = document.createElement("span");
        note.className = "muted";
        note.textContent = slotStatusText(slot);
        row.append(note);
      }
      card.append(row);
    }
    els.fixList.append(card);
  }
}

function openFixPicker(ticket, slot) {
  fixTarget = { ticketId: ticket.id, slotNo: slot.slotNo };
  fixCandidate = null;
  els.fixConfirm.hidden = true;
  els.fixTargetTitle.textContent = `Ganti Lagu ${slot.songNumber || slot.slotNo}`;
  els.fixTargetInfo.textContent = `Tiket #${padNumber(ticket.number)} ${ticket.label || ""}: ${slot.title || slot.videoId || "Tanpa judul"}`;
  els.fixSearchInput.value = "";
  fixPanel.clearResults();
  els.fixPicker.hidden = false;
  els.fixPicker.scrollIntoView({ behavior: "smooth", block: "start" });
  els.fixSearchInput.focus({ preventScroll: true });
}

function closeFixPicker() {
  fixTarget = null;
  fixCandidate = null;
  els.fixConfirm.hidden = true;
  els.fixPicker.hidden = true;
  els.fixSearchInput.value = "";
  fixPanel.clearResults();
  closePreview();
}

const fixPanel = attachSearch({
  input: els.fixSearchInput,
  button: els.fixSearchBtn,
  resultsEl: els.fixResults,
  onPick: (result) => {
    fixCandidate = result;
    els.fixConfirmThumb.src = result.thumbnail || thumbLargeSrc(result) || thumbFallbackSrc(result);
    els.fixConfirmThumb.alt = "";
    els.fixConfirmTitle.textContent = result.title || "Tanpa judul";
    els.fixConfirmMeta.textContent =
      [result.channel || null, result.duration ? formatDuration(result.duration) : null]
        .filter(Boolean)
        .join(" · ") || "Katalog Lagu";
    els.fixConfirm.hidden = false;
    els.fixConfirm.scrollIntoView({ behavior: "smooth", block: "nearest" });
  },
  onTyped: () => {
    if (fixCandidate && els.fixSearchInput.value !== fixCandidate.title) {
      fixCandidate = null;
      els.fixConfirm.hidden = true;
    }
  },
});

els.fixCancelConfirm.addEventListener("click", () => {
  fixCandidate = null;
  els.fixConfirm.hidden = true;
});
els.fixCloseBtn.addEventListener("click", () => {
  closeFixPicker();
  renderFixList();
});

els.fixConfirmBtn.addEventListener("click", async () => {
  if (!fixTarget || !fixCandidate) return;
  const target = { ...fixTarget };
  const candidate = fixCandidate;
  els.fixConfirmBtn.disabled = true;
  const originalText = els.fixConfirmBtn.textContent;
  els.fixConfirmBtn.textContent = "Mengganti...";
  try {
    await fetchJson(
      `/api/tickets/${encodeURIComponent(target.ticketId)}/slots/${encodeURIComponent(target.slotNo)}/replace`,
      { method: "POST", body: JSON.stringify({ url: candidate.videoId }) },
    );
    closeFixPicker();
    await refreshState().catch(() => {});
    showDone(
      "fix",
      "Lagu berhasil diganti",
      `Lagu baru "${candidate.title}" sedang disiapkan operator. Lagu lama tetap diputar sampai pengganti siap.`,
    );
  } catch (error) {
    showStatus(error.message, true);
    toast(error.message, true);
  } finally {
    els.fixConfirmBtn.disabled = false;
    els.fixConfirmBtn.textContent = originalText;
  }
});

function showDone(mode, title, text) {
  lastDoneMode = mode;
  currentMode = "done";
  els.tabCreate.setAttribute("aria-selected", "false");
  els.tabFix.setAttribute("aria-selected", "false");
  els.viewCreate.hidden = true;
  els.viewFix.hidden = true;
  els.doneTitle.textContent = title;
  els.doneText.textContent = text;
  els.doneAgain.textContent = mode === "create" ? "Buat Tiket Lain" : "Kembali ke Daftar Lagu";
  els.doneView.hidden = false;
  closePreview();
  hideStatus();
  window.scrollTo({ top: 0 });
}

els.doneAgain.addEventListener("click", async () => {
  if (lastDoneMode === "create") {
    resetCreateForm();
    switchMode("create");
  } else {
    closeFixPicker();
    await refreshState().catch(() => {});
    switchMode("fix");
  }
});

els.doneBack.addEventListener("click", async () => {
  closeFixPicker();
  await refreshState().catch(() => {});
  switchMode("fix");
});

function setupPilihBackGuard() {
  const pushGuard = () => {
    try {
      if (!history.state?.karistPilihGuard) {
        history.pushState({ karistPilihGuard: 1 }, "", window.location.href);
      }
    } catch {
      // Abaikan bila history API dibatasi oleh browser.
    }
  };
  const armOnce = () => {
    pushGuard();
  };
  window.addEventListener("pointerdown", armOnce, { once: true, passive: true });
  window.addEventListener("keydown", armOnce, { once: true });
  window.addEventListener("popstate", () => {
    if (els.thumbDialog?.open) {
      els.thumbDialog.close();
      pushGuard();
      return;
    }
    if (els.previewBox && !els.previewBox.hidden) {
      closePreview();
      pushGuard();
      return;
    }
    if (els.fixPicker && !els.fixPicker.hidden) {
      closeFixPicker();
      renderFixList();
      pushGuard();
      return;
    }
    if (currentMode !== "create") {
      switchMode("create");
      pushGuard();
      return;
    }
    toast("Sudah di halaman utama.");
    pushGuard();
  });
}

setupPilihBackGuard();

(async () => {
  const ok = await checkStatus().catch(() => false);
  if (!ok) return;
  await bootApp().catch((error) => showGate(error.message));
})();