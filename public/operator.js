const els = {
  workspace: document.querySelector("#app-workspace"),
  live: document.querySelector("#live"),
  liveText: document.querySelector("#live-text"),
  connBanner: document.querySelector("#conn-banner"),
  clock: document.querySelector("#clock"),
  themeToggle: document.querySelector("#theme-toggle"),
  queueList: document.querySelector("#queue-list"),
  queueUndoBar: document.querySelector("#queue-undo-bar"),
  queueCount: document.querySelector("#queue-count"),
  navQueueCount: document.querySelector("#nav-queue-count"),
  nowCard: document.querySelector("#now-card"),
  playNext: document.querySelector("#play-next"),
  ringBell: document.querySelector("#ring-bell"),
  historyList: document.querySelector("#history-list"),
  eventList: document.querySelector("#event-list"),
  recapSummary: document.querySelector("#recap-summary"),
  recapMetrics: document.querySelector("#recap-metrics"),
  recapHeadActions: document.querySelector("#recap-head-actions"),
  recapExportTrigger: document.querySelector("#recap-export-trigger"),
  recapExportMenu: document.querySelector("#recap-export-menu"),
  recapExportPng: document.querySelector("#recap-export-png"),
  recapExportCsv: document.querySelector("#recap-export-csv"),
  recapExportPrint: document.querySelector("#recap-export-print"),
  recapCopyAll: document.querySelector("#recap-copy-all"),
  recapFilterBar: document.querySelector("#recap-filter-bar"),
  tabQueue: document.querySelector("#tab-queue"),
  tabHistory: document.querySelector("#tab-history"),
  tabEvents: document.querySelector("#tab-events"),
  tabSettings: document.querySelector("#tab-settings"),
  viewQueue: document.querySelector("#view-queue"),
  viewHistory: document.querySelector("#view-history"),
  viewEvents: document.querySelector("#view-events"),
  viewSettings: document.querySelector("#view-settings"),
  settingsTableList: document.querySelector("#settings-table-list"),
  settingsTableCount: document.querySelector("#settings-table-count"),
  addTableForm: document.querySelector("#add-table-form"),
  newTableInput: document.querySelector("#new-table-input"),
  addNextTable: document.querySelector("#add-next-table"),
  resetTables: document.querySelector("#reset-tables"),
  settingsChimeToggle: document.querySelector("#settings-chime-toggle"),
  settingsCrossfadeToggle: document.querySelector("#settings-crossfade-toggle"),
  settingsBgCacheToggle: document.querySelector("#settings-bg-cache-toggle"),
  tickerModeDesc: document.querySelector("#ticker-mode-desc"),
  introModeDesc: document.querySelector("#intro-mode-desc"),
  introCustomBox: document.querySelector("#intro-custom-box"),
  introTableSec: document.querySelector("#intro-table-sec"),
  introSongSec: document.querySelector("#intro-song-sec"),
  introBgDesc: document.querySelector("#intro-bg-desc"),
  introBgBox: document.querySelector("#intro-bg-box"),
  introBgPreview: document.querySelector("#intro-bg-preview"),
  introBgPreviewImg: document.querySelector("#intro-bg-preview-img"),
  introBgPreviewVideo: document.querySelector("#intro-bg-preview-video"),
  introBgPreviewStage: document.querySelector("#intro-bg-preview-stage"),
  introBgPreviewEmpty: document.querySelector("#intro-bg-preview-empty"),
  introBgUploadRow: document.querySelector("#intro-bg-upload-row"),
  introBgFileInput: document.querySelector("#intro-bg-file-input"),
  introBgFileMeta: document.querySelector("#intro-bg-file-meta"),
  introBgError: document.querySelector("#intro-bg-error"),
  introBgUploadBtn: document.querySelector("#intro-bg-upload-btn"),
  introBgDeleteBtn: document.querySelector("#intro-bg-delete-btn"),
  introBgFramingMeta: document.querySelector("#intro-bg-framing-meta"),
  introBgEditBtn: document.querySelector("#intro-bg-edit-btn"),
  idleBgDesc: document.querySelector("#idle-bg-desc"),
  idleBgBox: document.querySelector("#idle-bg-box"),
  idleBgPreview: document.querySelector("#idle-bg-preview"),
  idleBgPreviewImg: document.querySelector("#idle-bg-preview-img"),
  idleBgPreviewVideo: document.querySelector("#idle-bg-preview-video"),
  idleBgPreviewStage: document.querySelector("#idle-bg-preview-stage"),
  idleBgPreviewEmpty: document.querySelector("#idle-bg-preview-empty"),
  idleBgEmptyTitle: document.querySelector("#idle-bg-empty-title"),
  idleBgEmptySub: document.querySelector("#idle-bg-empty-sub"),
  idleBgDimRow: document.querySelector("#idle-bg-dim-row"),
  idleBgUploadRow: document.querySelector("#idle-bg-upload-row"),
  idleBgFileInput: document.querySelector("#idle-bg-file-input"),
  idleBgFileMeta: document.querySelector("#idle-bg-file-meta"),
  idleBgError: document.querySelector("#idle-bg-error"),
  idleBgUploadBtn: document.querySelector("#idle-bg-upload-btn"),
  idleBgDeleteBtn: document.querySelector("#idle-bg-delete-btn"),
  idleBgFramingMeta: document.querySelector("#idle-bg-framing-meta"),
  idleBgEditBtn: document.querySelector("#idle-bg-edit-btn"),
  introBgEditorDialog: document.querySelector("#intro-bg-editor-dialog"),
  introBgEditorTitle: document.querySelector("#intro-bg-editor-title"),
  introBgOverlayToggle: document.querySelector("#intro-bg-overlay-toggle"),
  introBgEditorStage: document.querySelector("#intro-bg-editor-stage"),
  introBgEditorImg: document.querySelector("#intro-bg-editor-img"),
  introBgEditorVideo: document.querySelector("#intro-bg-editor-video"),
  introBgEditorOverlay: document.querySelector("#intro-bg-editor-overlay"),
  introBgEditorIdleOverlay: document.querySelector("#intro-bg-editor-idle-overlay"),
  idleEditorTitle: document.querySelector("#idle-editor-title"),
  idleEditorSub: document.querySelector("#idle-editor-sub"),
  idleEditorQueue: document.querySelector("#idle-editor-queue"),
  introBgEditorKicker: document.querySelector("#intro-bg-editor-kicker"),
  introBgEditorNum: document.querySelector("#intro-bg-editor-num"),
  introBgEditorLabel: document.querySelector("#intro-bg-editor-label"),
  introBgEditorTitleSample: document.querySelector("#intro-bg-editor-title-sample"),
  introBgEditorHud: document.querySelector("#intro-bg-editor-hud"),
  introBgZoomSlider: document.querySelector("#intro-bg-zoom-slider"),
  introBgZoomVal: document.querySelector("#intro-bg-zoom-val"),
  introBgZoomOut: document.querySelector("#intro-bg-zoom-out"),
  introBgZoomIn: document.querySelector("#intro-bg-zoom-in"),
  introBgOpacitySlider: document.querySelector("#intro-bg-opacity-slider"),
  introBgOpacityVal: document.querySelector("#intro-bg-opacity-val"),
  introBgBlurSlider: document.querySelector("#intro-bg-blur-slider"),
  introBgBlurVal: document.querySelector("#intro-bg-blur-val"),
  introBgEditorReset: document.querySelector("#intro-bg-editor-reset"),
  introBgEditorCancel: document.querySelector("#intro-bg-editor-cancel"),
  introBgEditorSave: document.querySelector("#intro-bg-editor-save"),
  cacheModeDesc: document.querySelector("#cache-mode-desc"),
  cacheUsageText: document.querySelector("#cache-usage-text"),
  clearCacheBtn: document.querySelector("#clear-cache-btn"),
  bgmNavBtn: document.querySelector("#bgm-nav-btn"),
  bgmNavLabel: document.querySelector("#bgm-nav-label"),
  tvActivateBtn: document.querySelector("#tv-activate-btn"),
  tvActivateLabel: document.querySelector("#tv-activate-label"),
  bgmTvAlert: document.querySelector("#bgm-tv-alert"),
  bgmTvAlertText: document.querySelector("#bgm-tv-alert-text"),
  bgmDialog: document.querySelector("#bgm-dialog"),
  bgmClose: document.querySelector("#bgm-close"),
  bgmPlayerThumb: document.querySelector("#bgm-player-thumb"),
  bgmPlayerDot: document.querySelector("#bgm-player-dot"),
  bgmPlayerStateText: document.querySelector("#bgm-player-state-text"),
  bgmPlayerTitle: document.querySelector("#bgm-player-title"),
  bgmSeekSlider: document.querySelector("#bgm-seek-slider"),
  bgmElapsed: document.querySelector("#bgm-elapsed"),
  bgmRemaining: document.querySelector("#bgm-remaining"),
  bgmPrevBtn: document.querySelector("#bgm-prev-btn"),
  bgmNextBtn: document.querySelector("#bgm-next-btn"),
  bgmTrackCount: document.querySelector("#bgm-track-count"),
  bgmToggle: document.querySelector("#bgm-toggle"),
  bgmVolDown: document.querySelector("#bgm-vol-down"),
  bgmVolUp: document.querySelector("#bgm-vol-up"),
  bgmVolumeSlider: document.querySelector("#bgm-volume-slider"),
  bgmVolumeValue: document.querySelector("#bgm-volume-value"),
  bgmTrackList: document.querySelector("#bgm-track-list"),
  bgmAddForm: document.querySelector("#bgm-add-form"),
  bgmUrlInput: document.querySelector("#bgm-url-input"),
  bgmAddBtn: document.querySelector("#bgm-add-btn"),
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
  searchSuggestions: document.querySelector("#search-suggestions"),
  searchPreview: document.querySelector("#search-preview"),
  searchPreviewVideo: document.querySelector("#search-preview-video"),
  searchPreviewStatus: document.querySelector("#search-preview-status"),
  searchPreviewTitle: document.querySelector("#search-preview-title"),
  searchPreviewMeta: document.querySelector("#search-preview-meta"),
  searchPreviewPick: document.querySelector("#search-preview-pick"),
  searchPreviewClose: document.querySelector("#search-preview-close"),
  searchResults: document.querySelector("#search-results"),
  searchSubmit: document.querySelector("#search-submit"),
  searchClose: document.querySelector("#search-close"),
  searchMirrorToggle: document.querySelector("#search-mirror-toggle"),
  searchMirrorStatus: document.querySelector("#search-mirror-status"),
  thumbDialog: document.querySelector("#thumb-dialog"),
  thumbDialogImg: document.querySelector("#thumb-dialog-img"),
  thumbDialogTitle: document.querySelector("#thumb-dialog-title"),
  thumbDialogMeta: document.querySelector("#thumb-dialog-meta"),
  thumbDialogClose: document.querySelector("#thumb-dialog-close"),
  tablePicker: document.querySelector("#table-picker"),
  tablePickerLegend: document.querySelector("#table-picker-legend"),
  tableCustomToggle: document.querySelector("#table-custom-toggle"),
  tableRecapNotice: document.querySelector("#table-recap-notice"),
  tableRecapDialog: document.querySelector("#table-recap-dialog"),
  tableRecapDialogTitle: document.querySelector("#table-recap-dialog-title"),
  tableRecapDialogDesc: document.querySelector("#table-recap-dialog-desc"),
  tableRecapDialogSummary: document.querySelector("#table-recap-dialog-summary"),
  tableRecapNewBtn: document.querySelector("#table-recap-new-btn"),
  tableRecapSameBtn: document.querySelector("#table-recap-same-btn"),
  tableRecapDialogHint: document.querySelector("#table-recap-dialog-hint"),
  tableRecapCancelBtn: document.querySelector("#table-recap-cancel-btn"),
  pitchPicker: document.querySelector("#pitch-picker"),
  authGate: document.querySelector("#auth-gate"),
  gateLicenseView: document.querySelector("#gate-license-view"),
  gateLoginView: document.querySelector("#gate-login-view"),
  gateDeviceId: document.querySelector("#gate-device-id"),
  gateCopyDevice: document.querySelector("#gate-copy-device"),
  licenseForm: document.querySelector("#license-form"),
  licenseCodeInput: document.querySelector("#license-code-input"),
  licenseError: document.querySelector("#license-error"),
  licenseSubmit: document.querySelector("#license-submit"),
  gateOutletBadge: document.querySelector("#gate-outlet-badge"),
  loginForm: document.querySelector("#login-form"),
  accessCodeInput: document.querySelector("#access-code-input"),
  loginError: document.querySelector("#login-error"),
  loginSubmit: document.querySelector("#login-submit"),
  secOutlet: document.querySelector("#sec-outlet"),
  secDeviceId: document.querySelector("#sec-device-id"),
  secExpiry: document.querySelector("#sec-expiry"),
  secNextCode: document.querySelector("#sec-next-code"),
  secCopyCode: document.querySelector("#sec-copy-code"),
  secRotateCode: document.querySelector("#sec-rotate-code"),
  secSessionCount: document.querySelector("#sec-session-count"),
  secRevokeOthers: document.querySelector("#sec-revoke-others"),
  secLogout: document.querySelector("#sec-logout"),
  confirmDialog: document.querySelector("#confirm-dialog"),
  confirmTitle: document.querySelector("#confirm-title"),
  confirmMessage: document.querySelector("#confirm-message"),
  confirmCancel: document.querySelector("#confirm-cancel"),
  confirmOk: document.querySelector("#confirm-ok"),
};

const ICONS = {
  play: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M4 3.2v9.6L12.5 8 4 3.2Z"/></svg>',
  pause: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><rect x="3.5" y="3" width="3.2" height="10" rx="0.8"/><rect x="9.3" y="3" width="3.2" height="10" rx="0.8"/></svg>',
  restart: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.2 7.5A4.8 4.8 0 1 1 4.6 11"/><path d="M3.2 4.2v3.3h3.3"/></svg>',
  volumeOn: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.8v9.2L5.1 9.8H2.5z"/><path d="M11.2 5.7a3.2 3.2 0 0 1 0 4.6"/><path d="M13.2 4a5.6 5.6 0 0 1 0 8"/></svg>',
  volumeOff: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 6.2h2.6l3.4-2.8v9.2L5.1 9.8H2.5z"/><path d="M11.2 6l3 4m0-4l-3 4"/></svg>',
  sun: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="2.8"/><path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1"/></svg>',
  moon: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 9.8A5.2 5.2 0 0 1 6.2 3a5.2 5.2 0 1 0 6.8 6.8Z"/></svg>',
  tv: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="1.8" y="3" width="12.4" height="8.2" rx="1.4"/><path d="M5.5 13.5h5M8 11.2v2.3"/></svg>',
  bell: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.2 6.5a3.8 3.8 0 0 1 7.6 0c0 2.7.9 3.9 1.6 4.6H2.6c.7-.7 1.6-1.9 1.6-4.6Z"/><path d="M6.6 13.1a1.6 1.6 0 0 0 2.8 0"/></svg>',
  skip: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M3.2 3.5v9L10.2 8 3.2 3.5Z"/><rect x="11.2" y="3.5" width="1.8" height="9" rx="0.6"/></svg>',
  defer: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4.5h6.5a3 3 0 0 1 0 6H5.5"/><path d="m7.5 8.2-2.5 2.3 2.5 2.3"/></svg>',
  swap: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5.5h9.5l-2.3-2.3M13 10.5H3.5l2.3 2.3"/></svg>',
  x: '<svg class="ico" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4.5 4.5l7 7M11.5 4.5l-7 7"/></svg>',
  search: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="7" cy="7" r="4.5"/><path d="m10.5 10.5 3.2 3.2"/></svg>',
  music: '<svg class="ico" viewBox="0 0 16 16" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 11.8V4.2l6-1.4v7.6"/><circle cx="4.8" cy="11.8" r="1.7"/><circle cx="10.8" cy="10.4" r="1.7"/></svg>',
  expand: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.2 2.5H2.5v3.7M9.8 2.5h3.7v3.7M6.2 13.5H2.5V9.8M9.8 13.5h3.7V9.8"/></svg>',
  chevronUp: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 10 4.5-4.5L12.5 10"/></svg>',
  chevronDown: '<svg class="ico" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3.5 6 4.5 4.5L12.5 6"/></svg>',
};

const DEFAULT_TABLES = Array.from({ length: 12 }, (_, index) => `Meja ${index + 1}`);

const TICKET_STATUS = {
  waiting: "Menunggu",
  playing: "Diputar",
  done: "Selesai",
  no_show: "Lewat",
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
  "ticket.created": "Tiket diterbitkan",
  "ticket.done_auto": "Tiket selesai",
  "ticket.no_show": "Tiket dilewati",
  "ticket.void": "Tiket dibatalkan",
  "ticket.moved": "Urutan antrian diubah",
  "ticket.deferred": "Giliran ditunda 1 antrian",
  "ticket.recalled": "Giliran dikembalikan ke panggung",
  "ticket.restored": "Tiket yang dilewati dipulihkan",
  "slot.ready": "Lagu siap",
  "slot.retry": "Mencoba ulang lagu",
  "slot.failed": "Lagu gagal disiapkan",
  "slot.started": "Lagu mulai",
  "slot.played": "Lagu selesai",
  "slot.skipped": "Lagu dilewati",
  "slot.failed_playback": "Video gagal diputar",
  "slot.playback_retry": "Memutar ulang lagu",
  "slot.replace_requested": "Permintaan ganti lagu",
  "slot.replaced": "Lagu diganti",
  "slot.replace_retry": "Mencoba ulang ganti lagu",
  "slot.replace_failed": "Ganti lagu gagal",
  "slot.removed": "Lagu dihapus dari antrian",
  "queue.wait_timeout": "Menunggu lagu terlalu lama",
  "recap.table_closed": "Sesi meja ditutup",
  "server.recovered": "Server dipulihkan",
};

let latest = null;
let events = null;
let operatorBooted = false;
let replaceTarget = null;
let toastTimer = null;
let searchTarget = null;
let searchToken = 0;
let suggestTimer = null;
let suggestToken = 0;
let liveSearchTimer = null;
let typingMirrorTimer = null;
let searchAbort = null;
let lastSearchKey = "";
let mirrorSyncToken = 0;
let previewResult = null;
let selectedTable = "";
let tableRecapDecision = null;
let tableRecapDialogResolve = null;
let hasConnectedOnce = false;
let mirrorPreferred = true;
try {
  mirrorPreferred = localStorage.getItem("karaoke_search_mirror") !== "0";
} catch {
  mirrorPreferred = true;
}
let mirrorActive = false;
let mirrorOwner = null;
const mirrorClientId =
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const inlineSearchControllers = new Set();
let highlightTimer = null;
let scrollMirrorTimer = null;
let lastSearchState = {
  query: "",
  pitch: "",
  loading: false,
  error: null,
  highlightedIndex: -1,
  scrollRatio: 0,
  results: [],
};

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
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const rest = String(value % 60).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${rest}`;
  }
  return `${minutes}:${rest}`;
}

function setLive(on) {
  if (on) hasConnectedOnce = true;
  els.live.classList.toggle("on", on);
  els.liveText.textContent = on ? "Live" : "Menyambung ulang";
  if (els.connBanner) {
    els.connBanner.hidden = on || !hasConnectedOnce;
  }
}

function toast(message, isError = false) {
  const err = typeof isError === "object" && isError !== null ? Boolean(isError.error) : Boolean(isError);
  els.toast.textContent = message;
  els.toast.classList.toggle("error", err);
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
    if (response.status === 401 || response.status === 402) {
      void bootOperator();
    }
    throw new Error(data.error || "Terjadi kesalahan.");
  }
  return data;
}

let lastTablesKey = "";
const TICKER_MODE_DESC = {
  smart: "Bar antrian tampil otomatis di awal lagu, saat tiket masuk, saat dijeda, dan 25 detik menjelang selesai",
  always: "Bar antrian selalu tampil di bagian bawah layar TV tanpa menutupi lirik",
  off: "Bar antrian disembunyikan dari TV. Bel panggil tetap bisa dibunyikan manual",
};
const INTRO_MODE_DESC = {
  smart: "8 detik saat ganti meja, 4 detik sebelum lagu kedua dimulai",
  short: "5 detik untuk setiap pergantian lagu maupun meja",
  off: "Langsung putar tanpa hitungan mundur",
};
const INTRO_BG_MAX_BYTES = 15 * 1024 * 1024;
const INTRO_BG_MODE_DESC = {
  default: "Latar gelap polos saat hitung mundur pergantian lagu dan antrian",
  stage: "Menampilkan foto panggung studio bawaan di belakang nomor antrian",
  thumbnail: "Menampilkan sampul lagu berikutnya dengan efek blur lembut",
  custom: "Gunakan gambar atau video pendek milik sendiri (maks. 15 MB)",
};
const IDLE_BG_MODE_DESC = {
  default: "Foto panggung studio bawaan saat layar TV sedang tidak memutar lagu",
  plain: "Latar gelap polos saat layar TV sedang tidak memutar lagu",
  same: "Menyesuaikan otomatis dengan pengaturan Latar Transisi Antrian",
  custom: "Gunakan gambar atau video pendek milik sendiri saat layar siaga (maks. 15 MB)",
};
let introBgUploading = false;
let idleBgUploading = false;
let lastIntroBgPreviewMediaKey = "";
let lastIdleBgPreviewMediaKey = "";
let bgEditorTarget = "intro";
let introBgEditorDraft = null;
let introBgEditorOverlayMode = "new";
let introBgEditorDrag = null;
let introBgEditorSaving = false;

function normalizeBgCfg(settings, target = "intro", modeOverride = null) {
  const prefix = target === "idle" ? "idle" : "intro";
  const mode = modeOverride || settings?.[`${prefix}BgMode`] || "default";
  const fit = settings?.[`${prefix}BgFit`] === "contain" ? "contain" : "cover";
  const rawZoom = Number(settings?.[`${prefix}BgZoom`]);
  const zoom = Number.isFinite(rawZoom) ? Math.round(Math.max(1, Math.min(2.5, rawZoom)) * 100) / 100 : 1;
  const rawPanX = Number(settings?.[`${prefix}BgPanX`]);
  const panX = Number.isFinite(rawPanX) ? Math.round(Math.max(-100, Math.min(100, rawPanX)) * 10) / 10 : 0;
  const rawPanY = Number(settings?.[`${prefix}BgPanY`]);
  const panY = Number.isFinite(rawPanY) ? Math.round(Math.max(-100, Math.min(100, rawPanY)) * 10) / 10 : 0;
  const rawBlur = settings?.[`${prefix}BgBlur`];
  const defaultBlur = prefix === "intro" && mode === "thumbnail" ? 12 : 0;
  const blur = rawBlur !== undefined && rawBlur !== null && rawBlur !== "" && Number.isFinite(Number(rawBlur))
    ? Math.max(0, Math.min(20, Math.round(Number(rawBlur))))
    : defaultBlur;
  const dim = settings?.[`${prefix}BgDim`] || "medium";
  const dimOp = dim === "light" ? 58 : dim === "dark" ? 84 : 72;
  const rawOp = settings?.[`${prefix}BgOpacity`];
  const opacity = rawOp !== undefined && rawOp !== null && rawOp !== "" && Number.isFinite(Number(rawOp))
    ? Math.max(50, Math.min(88, Math.round(Number(rawOp))))
    : dimOp;
  return { mode, fit, zoom, panX, panY, blur, opacity };
}

function getIntroBgPreviewSource(state) {
  const settings = state?.settings || state?.displayPrefs || {};
  const mode = settings.introBgMode || "default";
  const custom = settings.introBgCustom || null;
  if (mode === "stage") return { kind: "image", url: "/stage-backdrop.jpg" };
  if (mode === "thumbnail") {
    const nextSlot = state?.queue?.[0]?.slots?.[0];
    return { kind: "image", url: state?.current?.thumbnail || nextSlot?.thumbnail || "/stage-backdrop.jpg" };
  }
  if (mode === "custom" && custom?.url) {
    return { kind: custom.kind === "video" ? "video" : "image", url: custom.url };
  }
  return { kind: "none", url: "" };
}

function getIdleBgPreviewSource(state) {
  const settings = state?.settings || state?.displayPrefs || {};
  const mode = settings.idleBgMode || "default";
  const custom = settings.idleBgCustom || null;
  if (mode === "plain") {
    return { kind: "none", url: "", effectiveTarget: "idle", inheritedPlain: false };
  }
  if (mode === "same") {
    const introSrc = getIntroBgPreviewSource(state);
    return {
      kind: introSrc.kind,
      url: introSrc.url,
      effectiveTarget: "intro",
      inheritedPlain: !introSrc.url,
    };
  }
  if (mode === "custom") {
    if (custom?.url) {
      return {
        kind: custom.kind === "video" ? "video" : "image",
        url: custom.url,
        effectiveTarget: "idle",
        inheritedPlain: false,
      };
    }
    return { kind: "none", url: "", effectiveTarget: "idle", inheritedPlain: false };
  }
  return { kind: "image", url: "/stage-backdrop.jpg", effectiveTarget: "idle", inheritedPlain: false };
}

function syncMediaAspectClass(mediaEl, stageEl) {
  if (!mediaEl || !stageEl) return;
  const natW = mediaEl.tagName === "VIDEO" ? mediaEl.videoWidth : mediaEl.naturalWidth;
  const natH = mediaEl.tagName === "VIDEO" ? mediaEl.videoHeight : mediaEl.naturalHeight;
  if (!natW || !natH) {
    mediaEl.classList.remove("is-wide", "is-tall");
    return;
  }
  const rect = stageEl.getBoundingClientRect();
  const stageW = rect.width || 16;
  const stageH = rect.height || 9;
  const isWide = natW / natH > stageW / stageH;
  mediaEl.classList.toggle("is-wide", isWide);
  mediaEl.classList.toggle("is-tall", !isWide);
}

function applyBgTransformVars(stageEl, cfg, { directional = false } = {}) {
  if (!stageEl || !cfg) return;
  const blurVal = Math.max(0, Math.min(20, Number(cfg.blur) || 0));
  const zoomVal = Math.max(1, Math.min(2.5, Number(cfg.zoom) || 1));
  const effectiveZoom = cfg.fit === "cover" && blurVal > 0 ? zoomVal * (1 + blurVal * 0.008) : zoomVal;
  const op = Math.max(50, Math.min(88, Number(cfg.opacity) || 72));
  stageEl.dataset.fit = cfg.fit === "contain" ? "contain" : "cover";
  stageEl.style.setProperty("--bg-zoom", effectiveZoom.toFixed(3));
  stageEl.style.setProperty("--bg-pan-x", `${Number(cfg.panX) || 0}%`);
  stageEl.style.setProperty("--bg-pan-y", `${Number(cfg.panY) || 0}%`);
  stageEl.style.setProperty("--bg-blur", `${blurVal}px`);
  stageEl.style.setProperty("--intro-preview-scrim", (op / 100).toFixed(2));
  if (directional) {
    const left = Math.min(0.96, op / 100 + 0.14);
    const mid = Math.max(0.32, op / 100);
    const right = Math.max(0.16, op / 100 - 0.38);
    stageEl.style.setProperty("--idle-scrim-left", left.toFixed(2));
    stageEl.style.setProperty("--idle-scrim-mid", mid.toFixed(2));
    stageEl.style.setProperty("--idle-scrim-right", right.toFixed(2));
  }
}

function getEditorPanBounds(draft) {
  const stage = els.introBgEditorStage;
  const mediaEl = els.introBgEditorVideo && !els.introBgEditorVideo.hidden
    ? els.introBgEditorVideo
    : els.introBgEditorImg;
  const fallbackX = draft.fit === "contain" ? 35 : Math.max(0, (draft.zoom - 1) * 50);
  const fallbackY = draft.fit === "contain" ? 35 : Math.max(0, (draft.zoom - 1) * 50);
  if (!stage || !mediaEl) return { maxX: fallbackX, maxY: fallbackY };
  const natW = mediaEl.tagName === "VIDEO" ? mediaEl.videoWidth : mediaEl.naturalWidth;
  const natH = mediaEl.tagName === "VIDEO" ? mediaEl.videoHeight : mediaEl.naturalHeight;
  const rect = stage.getBoundingClientRect();
  if (!natW || !natH || !rect.width || !rect.height) {
    return { maxX: fallbackX, maxY: fallbackY };
  }
  const mediaRatio = natW / natH;
  const stageRatio = rect.width / rect.height;
  let baseW = rect.width;
  let baseH = rect.height;
  if (draft.fit === "cover") {
    if (mediaRatio > stageRatio) {
      baseH = rect.height;
      baseW = rect.height * mediaRatio;
    } else {
      baseW = rect.width;
      baseH = rect.width / mediaRatio;
    }
    const scaledW = baseW * draft.zoom;
    const scaledH = baseH * draft.zoom;
    return {
      maxX: Math.min(100, Math.max(0, (scaledW / rect.width - 1) * 50)),
      maxY: Math.min(100, Math.max(0, (scaledH / rect.height - 1) * 50)),
    };
  }
  if (mediaRatio > stageRatio) {
    baseW = rect.width;
    baseH = rect.width / mediaRatio;
  } else {
    baseH = rect.height;
    baseW = rect.height * mediaRatio;
  }
  const scaledW = baseW * draft.zoom;
  const scaledH = baseH * draft.zoom;
  return {
    maxX: Math.min(80, Math.max(35, (scaledW / rect.width - 1) * 50)),
    maxY: Math.min(80, Math.max(35, (scaledH / rect.height - 1) * 50)),
  };
}

function clampEditorPan(panX, panY, draft, { magnetic = false } = {}) {
  const { maxX, maxY } = getEditorPanBounds(draft);
  let x = Math.max(-maxX, Math.min(maxX, Number(panX) || 0));
  let y = Math.max(-maxY, Math.min(maxY, Number(panY) || 0));
  if (magnetic) {
    if (Math.abs(x) <= 1.8) x = 0;
    if (Math.abs(y) <= 1.8) y = 0;
  }
  return {
    panX: Math.round(x * 10) / 10,
    panY: Math.round(y * 10) / 10,
  };
}

function formatPanLabel(panX, panY) {
  if (Math.abs(panX) < 1 && Math.abs(panY) < 1) return "Tengah";
  const parts = [];
  if (panY > 1) parts.push("Atas");
  else if (panY < -1) parts.push("Bawah");
  if (panX > 1) parts.push("Kiri");
  else if (panX < -1) parts.push("Kanan");
  return parts.join(" ") || "Kustom";
}

function syncIntroBgPreviewPlayback() {
  for (const [vid, box] of [
    [els.introBgPreviewVideo, els.introBgBox],
    [els.idleBgPreviewVideo, els.idleBgBox],
  ]) {
    if (!vid) continue;
    if (els.viewSettings?.hidden || box?.hidden || vid.hidden || !vid.hasAttribute("src")) {
      if (!vid.paused) vid.pause();
      continue;
    }
    void vid.play().catch(() => {});
  }
}

function clampIntroTableSec(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 8;
  return Math.max(3, Math.min(60, Math.round(num)));
}

function clampIntroSongSec(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 4;
  return Math.max(0, Math.min(30, Math.round(num)));
}

function formatIntroDesc(mode, tableSec, songSec) {
  if (mode === "custom") {
    return songSec === 0
      ? `Kustom: ${tableSec} detik saat ganti meja, lagu kedua langsung diputar`
      : `Kustom: ${tableSec} detik saat ganti meja, ${songSec} detik sebelum lagu kedua dimulai`;
  }
  return INTRO_MODE_DESC[mode] || INTRO_MODE_DESC.smart;
}

function saveCustomIntro(nextTable, nextSong) {
  const introTableSec = clampIntroTableSec(nextTable);
  const introSongSec = clampIntroSongSec(nextSong);
  if (els.introTableSec) els.introTableSec.value = String(introTableSec);
  if (els.introSongSec) els.introSongSec.value = String(introSongSec);
  const tail = introSongSec === 0 ? "lagu ke-2 langsung putar" : `${introSongSec} dtk lagu ke-2`;
  void updateSettings(
    { introMode: "custom", introTableSec, introSongSec },
    `Jeda kustom: ${introTableSec} dtk ganti meja, ${tail}`,
  );
}

for (const input of [els.introTableSec, els.introSongSec]) {
  if (!input) continue;
  input.addEventListener("change", () => {
    saveCustomIntro(els.introTableSec?.value, els.introSongSec?.value);
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      input.blur();
    }
  });
}
const CACHE_MODE_DESC = {
  0: "Video otomatis dihapus setelah selesai diputar dan tidak sedang antri",
  1024: "Menyimpan hingga 1 GB video populer; file terlama dihapus otomatis jika penuh",
  2048: "Menyimpan hingga 2 GB video populer agar cepat diputar ulang tanpa memenuhi disk",
  5120: "Menyimpan hingga 5 GB video populer untuk koleksi lagu lebih banyak",
};

function formatBytes(bytes) {
  const val = Math.max(0, Number(bytes) || 0);
  if (val >= 1024 * 1024 * 1024) {
    return `${(val / (1024 * 1024 * 1024)).toFixed(2).replace(".", ",")} GB`;
  }
  return `${(val / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function applyTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("karaoke_ui_theme", next);
  } catch {
    // Abaikan jika penyimpanan lokal diblokir.
  }
  for (const btn of document.querySelectorAll("[data-theme-pick]")) {
    const active = btn.dataset.themePick === next;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

function applyTextScale(scale) {
  const next = scale === "large" ? "large" : "normal";
  document.documentElement.dataset.textScale = next;
  try {
    localStorage.setItem("karaoke_ui_scale", next);
  } catch {
    // Abaikan jika penyimpanan lokal diblokir.
  }
  for (const btn of document.querySelectorAll("[data-text-scale]")) {
    const active = btn.dataset.textScale === next;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

function syncClearButtons() {
  for (const name of ["song1", "song2"]) {
    const input = els[name];
    const clearBtn = document.querySelector(`[data-clear-input="${name}"]`);
    if (clearBtn && input) {
      clearBtn.hidden = !input.value.trim();
    }
  }
}

function activateTab(tabName) {
  const views = [
    { name: "queue", tab: els.tabQueue, panel: els.viewQueue },
    { name: "history", tab: els.tabHistory, panel: els.viewHistory },
    { name: "events", tab: els.tabEvents, panel: els.viewEvents },
    { name: "settings", tab: els.tabSettings, panel: els.viewSettings },
  ];
  const activeName = views.some((v) => v.name === tabName) ? tabName : "queue";
  if (els.workspace) els.workspace.dataset.tab = activeName;
  for (const item of views) {
    const selected = item.name === activeName;
    if (item.tab) {
      item.tab.setAttribute("aria-selected", String(selected));
      item.tab.tabIndex = selected ? 0 : -1;
    }
    if (item.panel) {
      item.panel.hidden = !selected;
    }
  }
  if (activeName === "history" && historyDirty && latest) {
    renderHistory(latest);
  }
  if (activeName === "events" && eventsDirty && latest) {
    renderEvents(latest);
  }
  syncIntroBgPreviewPlayback();
}

function paintTableSelection(table) {
  for (const button of els.tablePicker.querySelectorAll(".table-choice")) {
    const active = Boolean(table) && button.dataset.table === table;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", String(active));
  }
}

function normalizeTableKeyClient(label) {
  return String(label || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function findOpenTableRecap(label, state = latest) {
  const key = normalizeTableKeyClient(label);
  if (!key) return null;
  const groups = Array.isArray(state?.tableRecap) ? state.tableRecap : [];
  return groups.find((group) => !group.closed && normalizeTableKeyClient(group.label) === key) || null;
}

function getLastRecapSong(group) {
  const songs = Array.isArray(group?.songs) ? group.songs : [];
  return songs.length ? songs[songs.length - 1] : null;
}

function formatRelativeMinutes(iso) {
  if (!iso) return "";
  const timeMs = new Date(iso).getTime();
  if (!Number.isFinite(timeMs)) return "";
  const diffMin = Math.max(0, Math.round((Date.now() - timeMs) / 60_000));
  if (diffMin < 1) return "baru saja";
  if (diffMin < 60) return `${diffMin} menit lalu`;
  const hours = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  return mins > 0 ? `${hours} jam ${mins} menit lalu` : `${hours} jam lalu`;
}

function updateTablePickerBadges(state = latest) {
  if (!els.tablePicker) return;
  let anyRecap = false;
  for (const button of els.tablePicker.querySelectorAll(".table-choice")) {
    const table = button.dataset.table || "";
    const group = findOpenTableRecap(table, state);
    const hasRecap = Boolean(group);
    const hasActive = Boolean(group && group.activeCount > 0);
    if (hasRecap) anyRecap = true;
    button.classList.toggle("has-recap", hasRecap);
    button.classList.toggle("has-recap-active", hasActive);
    let dot = button.querySelector(".table-recap-dot");
    if (hasRecap) {
      if (!dot) {
        dot = document.createElement("span");
        dot.className = "table-recap-dot";
        dot.setAttribute("aria-hidden", "true");
        button.append(dot);
      }
      const desc = hasActive
        ? `${table} (ada di Rekap Meja, ${group.activeCount} lagu aktif)`
        : `${table} (ada di Rekap Meja, ${group.playedCount || group.totalSongs} lagu tercatat)`;
      button.title = desc;
      button.setAttribute("aria-label", desc);
    } else {
      if (dot) dot.remove();
      button.title = table;
      button.removeAttribute("aria-label");
    }
  }
  if (els.tablePickerLegend) {
    els.tablePickerLegend.hidden = !anyRecap;
  }
}

function updateTableRecapNotice(state = latest) {
  if (!els.tableRecapNotice) return;
  const label = els.label.value.trim();
  const group = findOpenTableRecap(label, state);
  if (!label || !group) {
    els.tableRecapNotice.hidden = true;
    els.tableRecapNotice.innerHTML = "";
    return;
  }
  if (group.activeCount > 0 && tableRecapDecision === "new") {
    tableRecapDecision = null;
  }
  const guestTag = formatRecapGuestTag(group);
  const headText = `${group.label} sudah ada di Rekap Meja${guestTag ? ` · ${guestTag}` : ""}`;
  const hasActive = group.activeCount > 0;
  const lastSong = getLastRecapSong(group);
  const timeAt = lastSong?.at || group.lastAt;
  const clock = formatClockTime(timeAt);
  const rel = formatRelativeMinutes(timeAt);
  const timeLabel = clock ? (rel ? `${clock} · ${rel}` : clock) : "";
  const countParts = [];
  if (group.playedCount > 0) countParts.push(`${group.playedCount} selesai`);
  if (group.activeCount > 0) countParts.push(`${group.activeCount} aktif`);
  if (!countParts.length && group.totalSongs > 0) countParts.push(`${group.totalSongs} tercatat`);
  const countsText = countParts.join(" · ");

  const metaHtml = lastSong?.title
    ? `
      <div class="table-recap-notice-meta">
        ${lastSong.ticketNumber != null ? `<span class="table-recap-ticket-num">#${padNumber(lastSong.ticketNumber)}</span>` : ""}
        <span class="table-recap-notice-song">${escapeHtml(lastSong.title)}</span>
        ${timeLabel ? `<span class="table-recap-time">${escapeHtml(timeLabel)}</span>` : ""}
      </div>
      ${countsText ? `<p class="table-recap-notice-counts">${escapeHtml(countsText)}</p>` : ""}
    `
    : `<p class="table-recap-notice-counts">${escapeHtml(countsText || "Sudah pernah tercatat")}</p>`;

  let bodyHtml = "";
  if (hasActive) {
    bodyHtml = `
      <p class="table-recap-notice-note">${escapeHtml(group.label)} masih punya ${group.activeCount} lagu di antrian aktif. Selesaikan atau batalkan tiket lama dulu jika sudah beda orang.</p>
    `;
  } else {
    const feedback =
      tableRecapDecision === "new"
        ? "Catatan lama ditutup otomatis, tiket ini mulai catatan tamu baru"
        : tableRecapDecision === "same"
          ? `Masuk ke catatan ${group.label} yang sekarang`
          : "";
    bodyHtml = `
      <p class="table-recap-notice-prompt">Masih tamu yang sama, atau sudah tamu baru?</p>
      <div class="table-recap-notice-actions" role="group" aria-label="Pilih status tamu ${escapeHtml(group.label)}">
        <button class="table-recap-choice${tableRecapDecision === "same" ? " is-selected" : ""}" type="button" data-table-decision="same" aria-pressed="${tableRecapDecision === "same"}">Tamu sama</button>
        <button class="table-recap-choice${tableRecapDecision === "new" ? " is-selected" : ""}" type="button" data-table-decision="new" aria-pressed="${tableRecapDecision === "new"}">Tamu baru, pisahkan</button>
      </div>
      ${feedback ? `<p class="table-recap-notice-feedback">${escapeHtml(feedback)}</p>` : ""}
    `;
  }

  const stateBadge = hasActive
    ? '<span class="table-recap-state is-active">Antrian aktif</span>'
    : '<span class="table-recap-state">Belum ditutup</span>';

  els.tableRecapNotice.hidden = false;
  els.tableRecapNotice.classList.toggle("is-active-queue", hasActive);
  els.tableRecapNotice.innerHTML = `
    <div class="table-recap-notice-head">
      <strong>${escapeHtml(headText)}</strong>
      ${stateBadge}
    </div>
    ${metaHtml}
    ${bodyHtml}
  `;
}

function resolveTableRecapDialog(choice) {
  const resolve = tableRecapDialogResolve;
  tableRecapDialogResolve = null;
  if (els.tableRecapDialog?.open) els.tableRecapDialog.close();
  if (resolve) resolve(choice || "cancel");
}

function openTableRecapDialog(group) {
  if (!els.tableRecapDialog || !group) return Promise.resolve("same");
  if (tableRecapDialogResolve) resolveTableRecapDialog("cancel");

  const hasActive = group.activeCount > 0;
  const guestTag = formatRecapGuestTag(group);
  const lastSong = getLastRecapSong(group);
  const timeAt = lastSong?.at || group.lastAt;
  const clock = formatClockTime(timeAt);
  const rel = formatRelativeMinutes(timeAt);
  const timeLabel = clock ? (rel ? `${clock} · ${rel}` : clock) : "";
  const statsParts = [
    `${group.playedCount} selesai`,
    `${group.ticketCount} tiket`,
  ];
  if (hasActive) statsParts.push(`${group.activeCount} aktif`);

  if (els.tableRecapDialogTitle) {
    els.tableRecapDialogTitle.textContent = `${group.label} sudah ada di Rekap Meja`;
  }
  if (els.tableRecapDialogDesc) {
    els.tableRecapDialogDesc.textContent = hasActive
      ? `${group.label} masih punya ${group.activeCount} lagu di antrian aktif. Pastikan tiket ini memang untuk tamu yang sama.`
      : "Apakah pemesan ini masih tamu yang sama, atau sudah ganti tamu baru?";
  }
  if (els.tableRecapDialogSummary) {
    els.tableRecapDialogSummary.innerHTML = `
      <div class="table-recap-summary-head">
        <strong>${escapeHtml(group.label)}</strong>
        ${guestTag ? `<span class="recap-guest-tag">${escapeHtml(guestTag)}</span>` : ""}
        <span class="table-recap-summary-stats">${escapeHtml(statsParts.join(" · "))}</span>
      </div>
      ${lastSong?.title ? `
        <div class="table-recap-summary-song-row">
          ${lastSong.ticketNumber != null ? `<span class="table-recap-ticket-num">#${padNumber(lastSong.ticketNumber)}</span>` : ""}
          <span class="table-recap-summary-song">${escapeHtml(lastSong.title)}</span>
          ${timeLabel ? `<span class="table-recap-time">${escapeHtml(timeLabel)}</span>` : ""}
        </div>
      ` : ""}
    `;
  }
  if (els.tableRecapNewBtn) {
    els.tableRecapNewBtn.hidden = hasActive;
    const sub = els.tableRecapNewBtn.querySelector("span");
    if (sub) sub.textContent = `Tutup catatan lama, lalu buka catatan baru untuk ${group.label}`;
  }
  if (els.tableRecapSameBtn) {
    const title = els.tableRecapSameBtn.querySelector("strong");
    const sub = els.tableRecapSameBtn.querySelector("span");
    if (hasActive) {
      if (title) title.textContent = "Benar, masih tamu sama";
      if (sub) sub.textContent = `Tambahkan ke catatan ${group.label} yang sedang aktif`;
    } else {
      if (title) title.textContent = "Masih tamu sama, gabung catatan";
      if (sub) sub.textContent = `Tambahkan lagu ini ke catatan ${group.label} yang sekarang`;
    }
  }
  if (els.tableRecapDialogHint) {
    els.tableRecapDialogHint.hidden = !hasActive;
    els.tableRecapDialogHint.textContent =
      "Jika sudah beda orang, pilih Batal, ganti meja lalu selesaikan atau batalkan tiket lama di Antrian Aktif.";
  }

  return new Promise((resolve) => {
    tableRecapDialogResolve = resolve;
    els.tableRecapDialog.showModal();
    if (!hasActive && els.tableRecapNewBtn) {
      els.tableRecapNewBtn.focus();
    } else {
      els.tableRecapCancelBtn?.focus();
    }
  });
}

if (els.tableRecapNotice) {
  els.tableRecapNotice.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-table-decision]");
    if (!btn) return;
    const choice = btn.dataset.tableDecision;
    if (choice !== "same" && choice !== "new") return;
    tableRecapDecision = choice;
    updateTableRecapNotice(latest);
  });
}

if (els.tableRecapDialog) {
  els.tableRecapNewBtn?.addEventListener("click", () => resolveTableRecapDialog("new"));
  els.tableRecapSameBtn?.addEventListener("click", () => resolveTableRecapDialog("same"));
  els.tableRecapCancelBtn?.addEventListener("click", () => resolveTableRecapDialog("cancel"));
  els.tableRecapDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    resolveTableRecapDialog("cancel");
  });
  els.tableRecapDialog.addEventListener("click", (event) => {
    if (event.target === els.tableRecapDialog) resolveTableRecapDialog("cancel");
  });
}

function renderTablePicker(tables) {
  els.tablePicker.replaceChildren();
  for (const table of tables) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "table-choice";
    button.dataset.table = table;
    const labelSpan = document.createElement("span");
    labelSpan.className = "table-choice-label";
    labelSpan.textContent = table;
    button.append(labelSpan);
    button.title = table;
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => selectTable(table));
    els.tablePicker.append(button);
  }
  paintTableSelection(selectedTable);
  updateTablePickerBadges(latest);
}

function selectTable(table) {
  selectedTable = table;
  tableRecapDecision = null;
  els.label.value = table;
  els.label.hidden = true;
  els.tableCustomToggle.textContent = "Nama Meja Lain";
  paintTableSelection(table);
  updateTableRecapNotice(latest);
}

function resetTablePicker() {
  selectedTable = "";
  tableRecapDecision = null;
  els.label.value = "";
  els.label.hidden = true;
  els.tableCustomToggle.textContent = "Nama Meja Lain";
  paintTableSelection("");
  updateTableRecapNotice(latest);
}

function toggleCustomTable() {
  if (els.label.hidden) {
    selectedTable = "";
    tableRecapDecision = null;
    paintTableSelection("");
    els.label.hidden = false;
    els.label.value = "";
    els.tableCustomToggle.textContent = "Kembali ke Daftar Meja";
    updateTableRecapNotice(latest);
    els.label.focus();
    return;
  }
  resetTablePicker();
}

if (els.label) {
  els.label.addEventListener("input", () => {
    tableRecapDecision = null;
    updateTableRecapNotice(latest);
  });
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

function formatAccessCode(code) {
  const digits = String(code || "").replace(/\D/g, "");
  if (digits.length !== 6) return digits || "000 000";
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

function updateSecurityPanel(data) {
  if (!data) return;
  if (els.secOutlet && data.outlet) els.secOutlet.textContent = data.outlet;
  if (els.secDeviceId && data.deviceId) els.secDeviceId.textContent = data.deviceId;
  if (els.secExpiry && data.expiresAt !== undefined) {
    els.secExpiry.textContent = data.expiresAt ? `Aktif s.d. ${data.expiresAt}` : "Selamanya";
  }
  if (els.secNextCode && data.nextCode) {
    els.secNextCode.textContent = formatAccessCode(data.nextCode);
    els.secNextCode.dataset.raw = String(data.nextCode);
  }
  if (els.secSessionCount && data.activeSessions !== undefined) {
    const count = Math.max(1, Number(data.activeSessions) || 1);
    els.secSessionCount.textContent = `${count} Perangkat Terhubung`;
  }
}

function closeEventStream() {
  if (events) {
    events.close();
    events = null;
  }
  operatorBooted = false;
  setLive(false);
}

function applyAuthStatus(status) {
  if (!els.authGate) return true;
  if (!status?.licensed) {
    closeEventStream();
    els.authGate.hidden = false;
    els.gateLicenseView.hidden = false;
    els.gateLoginView.hidden = true;
    if (els.gateDeviceId) els.gateDeviceId.textContent = status?.deviceId || "KRS-0000-0000-0000";
    if (els.licenseError) {
      const msg = status?.licenseError && status.licenseError !== "Perangkat belum diaktivasi."
        ? status.licenseError
        : "";
      els.licenseError.textContent = msg;
      els.licenseError.hidden = !msg;
    }
    return false;
  }

  if (status.role !== "operator") {
    closeEventStream();
    els.authGate.hidden = false;
    els.gateLicenseView.hidden = true;
    els.gateLoginView.hidden = false;
    if (els.gateOutletBadge) els.gateOutletBadge.textContent = status.outlet || "Karist Outlet";
    if (els.loginError) {
      els.loginError.hidden = true;
      els.loginError.textContent = "";
    }
    els.accessCodeInput?.focus();
    return false;
  }

  els.authGate.hidden = true;
  els.gateLicenseView.hidden = true;
  els.gateLoginView.hidden = true;
  updateSecurityPanel(status);
  return true;
}

async function bootOperator() {
  try {
    const response = await fetch("/api/auth/status", { cache: "no-store" });
    const status = await response.json().catch(() => null);
    if (!status) return;
    const allowed = applyAuthStatus(status);
    if (allowed && !operatorBooted) {
      operatorBooted = true;
      void loadTables();
      connect();
    }
  } catch {
    setLive(false);
  }
}

function connect() {
  if (events) events.close();
  events = new EventSource("/api/events");
  events.onopen = () => setLive(true);
  events.onerror = () => {
    setLive(false);
    void bootOperator();
  };
  events.addEventListener("auth_updated", (event) => {
    try {
      const data = JSON.parse(event.data);
      updateSecurityPanel(data);
    } catch {
      // Abaikan frame rusak.
    }
  });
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
        if (volumeInteracting || volumePendingCount > 0) {
          latest.playback = {
            ...playback,
            volume: latest.playback?.volume ?? playback.volume,
            muted: latest.playback?.muted ?? playback.muted,
          };
        } else {
          latest.playback = playback;
        }
        updatePlayerUI(latest.playback);
        updateDisplayActivateUI(latest);
        if (!latest.current) renderNow(latest);
      }
    } catch {
      // Frame rusak; laporan playback berikutnya akan menyusul.
    }
  });
  events.addEventListener("bgm", (event) => {
    try {
      const bgm = JSON.parse(event.data);
      if (latest) {
        latest.bgm = bgm;
        renderBgmSettings(latest);
        updateDisplayActivateUI(latest);
        if (!latest.current) renderNow(latest);
      }
    } catch {
      // Abaikan frame rusak.
    }
  });
}

let nowCardKey = null;
let lastQueueHtml = "";
let lastHistoryHtml = "";
let lastRecapMetricsHtml = "";
let lastRecapFilterHtml = "";
let selectedRecapTable = "";
let selectedRecapScope = "all";
let recapViewMode = "cards";
let lastEventsHtml = "";
let lastBgmTrackListHtml = "";
let lastSettingsTablesHtml = "";
let historyDirty = false;
let eventsDirty = false;
let scrubbing = false;
let volumeInteracting = false;
let volumeReqSeq = 0;
let volumePendingCount = 0;

function getUpcomingSlot(state) {
  const tickets = [...(state?.queue || [])].sort(
    (a, b) =>
      (Number(a.queueOrder ?? a.number) || 0) - (Number(b.queueOrder ?? b.number) || 0) ||
      a.number - b.number,
  );
  const current = state?.current || null;
  if (current) {
    const own = tickets.find((ticket) => ticket.id === current.ticketId);
    if (own) {
      const ownSlot = [...own.slots]
        .sort((a, b) => a.slotNo - b.slotNo)
        .find((slot) => slot.slotNo !== current.slotNo && (slot.status === "ready" || slot.status === "preparing" || slot.pending));
      if (ownSlot) {
        return {
          sameTicket: true,
          ticket: own,
          slot: ownSlot,
          ready: ownSlot.status === "ready" && !ownSlot.pending,
        };
      }
    }
  }
  for (const ticket of tickets) {
    if (current && ticket.id === current.ticketId) continue;
    const slot = [...ticket.slots]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((item) => item.status === "ready" || item.status === "preparing" || item.pending);
    if (slot) {
      return {
        sameTicket: false,
        ticket,
        slot,
        ready: slot.status === "ready" && !slot.pending,
      };
    }
  }
  return null;
}

function nextUpText(state) {
  const up = getUpcomingSlot(state);
  if (!up) return "Berikutnya: belum ada lagu lain di antrian";
  if (up.sameTicket) {
    return `Lanjut lagu ${up.slot.songNumber || up.slot.slotNo} tiket ini: <strong>${escapeHtml(up.slot.title || "...")}</strong>`;
  }
  return `Berikutnya: <strong>${padNumber(up.ticket.number)} · ${escapeHtml(up.ticket.label)}</strong>: ${escapeHtml(up.slot.title || "...")}`;
}

function friendlyPlaybackError(raw) {
  const text = String(raw || "").trim();
  if (/PIPELINE_ERROR|DECODE/i.test(text)) {
    return "Format video ini gagal diputar di layar TV. Tekan Coba Putar Lagi lewat jalur cadangan, atau pilih Cari Versi Lain.";
  }
  if (/stalled|waktu muat/i.test(text)) {
    return "Video terlalu lama dimuat atau koneksi sempat tersendat. Tekan Coba Putar Lagi untuk memuat ulang.";
  }
  if (/403|forbidden|network|502|503|504/i.test(text)) {
    return "Sumber video menolak atau terputus sementara. Tekan Coba Putar Lagi atau pilih Cari Versi Lain.";
  }
  return "Video terganggu saat diputar sehingga antrian ditahan. Tekan Coba Putar Lagi atau pilih Cari Versi Lain.";
}

function cleanSearchSeedFromTitle(title) {
  return String(title || "")
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/\([^)]*(karaoke|official|lyrics?|lirik|hd|4k|audio|video|version|versi)[^)]*\)/gi, " ")
    .replace(/\|.*$/, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function playerStatusText(playback) {
  const isNative = playback?.playerMode === "mpv";
  if (!playback?.displayConnected) {
    return {
      warning: true,
      text: isNative
        ? "Native Player (mpv) belum aktif. Tekan Aktifkan Layar"
        : "Layar TV belum aktif. Tekan Aktifkan Layar",
    };
  }
  const playbackErr = playback.error || latest?.current?.playbackError;
  if (playbackErr) {
    return {
      warning: true,
      error: true,
      text: "Video gagal diputar. Antrian ditahan sampai Anda memilih Coba Putar Lagi atau Lewati Lagu",
    };
  }
  if (playback.paused) {
    return { warning: false, paused: true, text: "Lagu dijeda. Tekan Lanjutkan untuk memutar lagi" };
  }
  if (playback.displayBlocked) {
    return { warning: true, text: "Suara layar TV belum aktif. Tekan Aktifkan Layar" };
  }
  if (!playback.displayPlaying) {
    return {
      warning: false,
      text: isNative ? "Menyiapkan video di Native Player (mpv)" : "Menyiapkan video di layar TV",
    };
  }
  return {
    warning: false,
    text: isNative ? "Video sedang diputar di Native Player (mpv)" : "Video sedang diputar di layar TV",
  };
}

function getDisplayHealth(state) {
  const connected = Boolean(state?.playback?.displayConnected ?? state?.bgm?.displayConnected);
  const blocked = Boolean(state?.playback?.displayBlocked ?? state?.bgm?.displayBlocked);
  return {
    connected,
    blocked,
    needsAttention: !connected || blocked,
  };
}

function updateDisplayActivateUI(state) {
  const { connected, blocked, needsAttention } = getDisplayHealth(state);
  if (els.tvActivateBtn) {
    els.tvActivateBtn.classList.toggle("is-active", connected && !blocked);
    els.tvActivateBtn.classList.toggle("is-alert", needsAttention);
    els.tvActivateBtn.classList.toggle("primary", needsAttention);
    els.tvActivateBtn.classList.toggle("surface", !needsAttention);
    els.tvActivateBtn.setAttribute(
      "title",
      !connected
        ? "Buka dan aktifkan Layar TV di PC"
        : blocked
          ? "Kirim sinyal aktifkan suara ke Layar TV"
          : "Layar TV sudah terhubung dan aktif",
    );
  }
  if (els.tvActivateLabel) {
    els.tvActivateLabel.textContent = needsAttention ? "Aktifkan Layar" : "Layar Aktif";
  }
  if (els.bgmTvAlert) {
    els.bgmTvAlert.hidden = !needsAttention;
  }
  if (els.bgmTvAlertText) {
    els.bgmTvAlertText.textContent = !connected
      ? "Layar TV belum terhubung"
      : "Suara layar TV perlu diaktifkan";
  }
  const deckBtn = els.nowCard?.querySelector(".deck-activate-btn");
  if (deckBtn) {
    deckBtn.hidden = !needsAttention;
  }
}

function setSliderFill(input) {
  if (!input) return;
  const min = Number(input.min) || 0;
  const max = Number(input.max) || 100;
  const val = Number(input.value) || 0;
  const pct = max > min ? Math.min(100, Math.max(0, ((val - min) / (max - min)) * 100)) : 0;
  input.style.setProperty("--pct", `${pct.toFixed(2)}%`);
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
  const artState = card.querySelector("[data-art-state]");
  const duration = Number(latest?.current?.duration) || 0;
  const position = Math.max(0, Number(playback.position) || 0);
  const playbackError = playback.error || latest?.current?.playbackError || "";
  const hasError = Boolean(playbackError);
  const isPlaying = Boolean(
    !hasError && playback.displayConnected && !playback.paused && !playback.displayBlocked && playback.displayPlaying
  );

  card.classList.toggle("is-playing", isPlaying);
  card.classList.toggle("is-paused", Boolean(playback.paused) && !hasError);
  card.classList.toggle("is-error", hasError);

  if (artState) {
    artState.textContent = hasError
      ? "Gagal Diputar"
      : playback.paused
        ? "Dijeda"
        : isPlaying
          ? "Diputar"
          : "Menyiapkan";
  }

  if (seek && duration > 0) {
    seek.max = String(Math.floor(duration));
    if (!scrubbing) seek.value = String(Math.floor(Math.min(position, duration)));
    setSliderFill(seek);
    if (elapsed) elapsed.textContent = formatDuration(scrubbing ? Number(seek.value) : position);
    if (remaining) remaining.textContent = `-${formatDuration(Math.max(0, duration - (scrubbing ? Number(seek.value) : position)))}`;
  } else if (seek) {
    setSliderFill(seek);
  }
  if (pauseBtn) {
    pauseBtn.innerHTML = playback.paused
      ? `${ICONS.play}<span>Lanjutkan</span>`
      : `${ICONS.pause}<span>Jeda</span>`;
    pauseBtn.setAttribute("aria-pressed", String(Boolean(playback.paused)));
  }
  for (const btn of card.querySelectorAll("[data-player-control]")) {
    const isScrubControl =
      btn.hasAttribute("data-player-seek") ||
      btn.hasAttribute("data-player-back") ||
      btn.hasAttribute("data-player-forward");
    if (!playback.displayConnected) {
      btn.disabled = true;
      btn.title = "Layar TV tidak terhubung";
    } else if (hasError && isScrubControl) {
      btn.disabled = true;
      btn.title = "Tekan Coba Putar Lagi terlebih dahulu";
    } else {
      btn.disabled = false;
      btn.title = "";
    }
  }
  const lockVolumeUi = volumeInteracting || volumePendingCount > 0;
  if (!lockVolumeUi) {
    if (volume) {
      volume.value = String(playback.volume ?? 100);
      setSliderFill(volume);
    }
    if (volumeValue) volumeValue.textContent = `${playback.volume ?? 100}%`;
    if (muteBtn) {
      muteBtn.innerHTML = playback.muted
        ? `${ICONS.volumeOff}<span>Bisu</span>`
        : `${ICONS.volumeOn}<span>Suara</span>`;
      muteBtn.setAttribute("aria-pressed", String(Boolean(playback.muted)));
      muteBtn.setAttribute("aria-label", playback.muted ? "Suara mati, tekan untuk menyalakan" : "Suara aktif, tekan untuk membisukan");
      muteBtn.title = playback.muted ? "Nyalakan suara" : "Matikan suara";
    }
  }
  if (status) {
    const info = playerStatusText(playback);
    if (status.textContent !== info.text) status.textContent = info.text;
    status.classList.toggle("is-warning", info.warning);
    status.classList.toggle("is-paused", Boolean(info.paused));
    status.hidden = false;
  }
}

async function postPlayback(action, body = {}, successMessage = "") {
  try {
    const data = await post(`/api/play/${action}`, body);
    if (data?.playback && latest) latest.playback = data.playback;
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
  if (!playback || !latest?.current || latest.current.playbackError || playback.error) return;
  const target = Math.max(0, Math.min(duration || Number.MAX_SAFE_INTEGER, (Number(playback.position) || 0) + delta));
  void postPlayback("seek", { position: target });
}

function renderDisplayPrefs(state) {
  if (els.ringBell) {
    const hasTarget = Boolean(state?.current || state?.queue?.length);
    els.ringBell.innerHTML = `${ICONS.bell}<span>Bel Panggil</span>`;
    els.ringBell.disabled = !hasTarget;
    els.ringBell.title = hasTarget ? "Bunyikan bel panggilan di layar TV" : "Belum ada antrian";
  }
}

function syncDynamicTables(state) {
  const tables = Array.isArray(state?.settings?.tables)
    ? state.settings.tables.filter((t) => typeof t === "string" && t.trim())
    : [];
  if (!tables.length) return;
  const key = tables.join("|");
  if (key === lastTablesKey) return;
  lastTablesKey = key;
  if (selectedTable && !tables.includes(selectedTable)) {
    selectedTable = "";
    if (els.label.hidden) els.label.value = "";
  }
  renderTablePicker(tables);
}

function renderSettings(state) {
  const settings = state?.settings || state?.displayPrefs || {};
  const tables = Array.isArray(settings.tables) ? settings.tables : DEFAULT_TABLES;

  if (els.settingsTableCount) {
    els.settingsTableCount.textContent = `${tables.length} Meja`;
  }
  if (els.settingsTableList) {
    const canDelete = tables.length > 1;
    const tablesHtml = tables
      .map(
        (table) => `
          <span class="table-chip">
            <span class="table-chip-label" title="${escapeHtml(table)}">${escapeHtml(table)}</span>
            ${canDelete ? `<button class="table-chip-remove" type="button" data-remove-table="${escapeHtml(table)}" aria-label="Hapus ${escapeHtml(table)}" title="Hapus ${escapeHtml(table)}">${ICONS.x}</button>` : ""}
          </span>
        `,
      )
      .join("");
    if (tablesHtml !== lastSettingsTablesHtml) {
      lastSettingsTablesHtml = tablesHtml;
      els.settingsTableList.innerHTML = tablesHtml;
    }
  }

  const mode = settings.tickerMode || (settings.showTicker === false ? "off" : "smart");
  for (const btn of document.querySelectorAll("[data-ticker-mode]")) {
    const active = btn.dataset.tickerMode === mode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  if (els.tickerModeDesc) {
    els.tickerModeDesc.textContent = TICKER_MODE_DESC[mode] || TICKER_MODE_DESC.smart;
  }

  const introMode = settings.introMode || "smart";
  const introTableSec = clampIntroTableSec(settings.introTableSec);
  const introSongSec = clampIntroSongSec(settings.introSongSec);
  for (const btn of document.querySelectorAll("[data-intro-mode]")) {
    const active = btn.dataset.introMode === introMode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  if (els.introModeDesc) {
    els.introModeDesc.textContent = formatIntroDesc(introMode, introTableSec, introSongSec);
  }
  if (els.introCustomBox) {
    els.introCustomBox.hidden = introMode !== "custom";
  }
  if (els.introTableSec && document.activeElement !== els.introTableSec) {
    els.introTableSec.value = String(introTableSec);
  }
  if (els.introSongSec && document.activeElement !== els.introSongSec) {
    els.introSongSec.value = String(introSongSec);
  }
  for (const stepBtn of document.querySelectorAll("[data-intro-step]")) {
    const [kind, rawDelta] = String(stepBtn.dataset.introStep || "").split(":");
    const delta = Number(rawDelta) || 0;
    if (kind === "table") {
      stepBtn.disabled = (delta < 0 && introTableSec <= 3) || (delta > 0 && introTableSec >= 60);
    } else if (kind === "song") {
      stepBtn.disabled = (delta < 0 && introSongSec <= 0) || (delta > 0 && introSongSec >= 30);
    }
  }

  const introBgMode = settings.introBgMode || "default";
  const introBgDim = settings.introBgDim || "medium";
  const introBgCustom = settings.introBgCustom || null;
  const introBgCfg = normalizeBgCfg(settings, "intro", introBgMode);
  for (const btn of document.querySelectorAll("[data-intro-bg-mode]")) {
    const active = btn.dataset.introBgMode === introBgMode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  for (const btn of document.querySelectorAll("[data-intro-bg-dim]")) {
    const active = btn.dataset.introBgDim === introBgDim;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  if (els.introBgDesc) {
    els.introBgDesc.textContent = INTRO_BG_MODE_DESC[introBgMode] || INTRO_BG_MODE_DESC.default;
  }
  if (els.introBgBox) {
    els.introBgBox.hidden = introBgMode === "default";
  }
  if (els.introBgUploadRow) {
    els.introBgUploadRow.hidden = introBgMode !== "custom";
  }
  if (els.introBgFileMeta) {
    if (introBgUploading) {
      els.introBgFileMeta.textContent = "Mengunggah latar...";
    } else if (introBgCustom) {
      const kindLabel = introBgCustom.kind === "video" ? "Video" : "Gambar";
      els.introBgFileMeta.textContent = `${introBgCustom.name} (${kindLabel}, ${formatBytes(introBgCustom.size)})`;
    } else {
      els.introBgFileMeta.textContent = "Format: JPG, PNG, WebP, MP4, WebM (maks. 15 MB)";
    }
  }
  if (els.introBgUploadBtn) {
    els.introBgUploadBtn.disabled = introBgUploading;
    els.introBgUploadBtn.textContent = introBgUploading
      ? "Mengunggah..."
      : introBgCustom
        ? "Ganti File"
        : "Unggah Gambar / Video";
  }
  if (els.introBgDeleteBtn) {
    els.introBgDeleteBtn.hidden = !introBgCustom;
    els.introBgDeleteBtn.disabled = introBgUploading;
  }
  const previewSrc = getIntroBgPreviewSource(state);
  const canEditBg = introBgMode !== "default" && Boolean(previewSrc.url);
  if (els.introBgFramingMeta) {
    const fitText = introBgCfg.fit === "contain" ? "Utuh" : "Penuh";
    const blurPart = introBgCfg.blur > 0 ? ` · Blur ${introBgCfg.blur}px` : "";
    els.introBgFramingMeta.textContent = canEditBg
      ? `${fitText} · Zoom ${Math.round(introBgCfg.zoom * 100)}% · Gelap ${introBgCfg.opacity}%${blurPart}`
      : "Unggah gambar atau video untuk mengatur bingkai";
  }
  if (els.introBgEditBtn) {
    els.introBgEditBtn.hidden = !canEditBg;
    els.introBgEditBtn.disabled = introBgUploading;
  }
  if (els.introBgPreview) {
    els.introBgPreview.dataset.dim = introBgDim;
    els.introBgPreview.classList.remove("is-thumb");
    applyBgTransformVars(els.introBgPreview, introBgCfg);
    const mediaKind = previewSrc.kind;
    const mediaUrl = previewSrc.url;
    const mediaKey = `${introBgMode}|${mediaKind}|${mediaUrl}`;
    if (mediaKey !== lastIntroBgPreviewMediaKey) {
      lastIntroBgPreviewMediaKey = mediaKey;
      const showEmpty = introBgMode === "custom" && !introBgCustom?.url;
      if (els.introBgPreviewEmpty) els.introBgPreviewEmpty.hidden = !showEmpty;
      if (els.introBgPreviewStage) els.introBgPreviewStage.hidden = showEmpty;
      if (mediaKind === "video" && mediaUrl) {
        if (els.introBgPreviewImg) {
          els.introBgPreviewImg.hidden = true;
          els.introBgPreviewImg.classList.remove("is-wide", "is-tall");
          els.introBgPreviewImg.removeAttribute("src");
        }
        if (els.introBgPreviewVideo) {
          els.introBgPreviewVideo.src = mediaUrl;
          els.introBgPreviewVideo.hidden = false;
        }
      } else if (mediaKind === "image" && mediaUrl) {
        if (els.introBgPreviewVideo) {
          const hadSrc = els.introBgPreviewVideo.hasAttribute("src");
          els.introBgPreviewVideo.hidden = true;
          els.introBgPreviewVideo.classList.remove("is-wide", "is-tall");
          if (hadSrc) {
            els.introBgPreviewVideo.pause();
            els.introBgPreviewVideo.removeAttribute("src");
            els.introBgPreviewVideo.load();
          }
        }
        if (els.introBgPreviewImg) {
          els.introBgPreviewImg.src = mediaUrl;
          els.introBgPreviewImg.hidden = false;
          if (els.introBgPreviewImg.complete) {
            syncMediaAspectClass(els.introBgPreviewImg, els.introBgPreview);
          }
        }
      } else {
        if (els.introBgPreviewImg) {
          els.introBgPreviewImg.hidden = true;
          els.introBgPreviewImg.classList.remove("is-wide", "is-tall");
          els.introBgPreviewImg.removeAttribute("src");
        }
        if (els.introBgPreviewVideo) {
          const hadSrc = els.introBgPreviewVideo.hasAttribute("src");
          els.introBgPreviewVideo.hidden = true;
          els.introBgPreviewVideo.classList.remove("is-wide", "is-tall");
          if (hadSrc) {
            els.introBgPreviewVideo.pause();
            els.introBgPreviewVideo.removeAttribute("src");
            els.introBgPreviewVideo.load();
          }
        }
      }
    }
    syncIntroBgPreviewPlayback();
  }

  const idleBgMode = settings.idleBgMode || "default";
  const idleBgDim = settings.idleBgDim || "medium";
  const idleBgCustom = settings.idleBgCustom || null;
  const idlePreviewSrc = getIdleBgPreviewSource(state);
  const idleEffectiveCfg = idleBgMode === "same"
    ? normalizeBgCfg(settings, "intro", settings.introBgMode || "default")
    : normalizeBgCfg(settings, "idle", idleBgMode);
  for (const btn of document.querySelectorAll("[data-idle-bg-mode]")) {
    const active = btn.dataset.idleBgMode === idleBgMode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  for (const btn of document.querySelectorAll("[data-idle-bg-dim]")) {
    const active = btn.dataset.idleBgDim === idleBgDim;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  if (els.idleBgDesc) {
    els.idleBgDesc.textContent = IDLE_BG_MODE_DESC[idleBgMode] || IDLE_BG_MODE_DESC.default;
  }
  if (els.idleBgBox) {
    els.idleBgBox.hidden = idleBgMode === "plain";
  }
  if (els.idleBgUploadRow) {
    els.idleBgUploadRow.hidden = idleBgMode !== "custom";
  }
  if (els.idleBgDimRow) {
    els.idleBgDimRow.hidden = idleBgMode === "same";
  }
  if (els.idleBgFileMeta) {
    if (idleBgUploading) {
      els.idleBgFileMeta.textContent = "Mengunggah latar...";
    } else if (idleBgCustom) {
      const kindLabel = idleBgCustom.kind === "video" ? "Video" : "Gambar";
      els.idleBgFileMeta.textContent = `${idleBgCustom.name} (${kindLabel}, ${formatBytes(idleBgCustom.size)})`;
    } else {
      els.idleBgFileMeta.textContent = "Format: JPG, PNG, WebP, MP4, WebM (maks. 15 MB)";
    }
  }
  if (els.idleBgUploadBtn) {
    els.idleBgUploadBtn.disabled = idleBgUploading;
    els.idleBgUploadBtn.textContent = idleBgUploading
      ? "Mengunggah..."
      : idleBgCustom
        ? "Ganti File"
        : "Unggah Gambar / Video";
  }
  if (els.idleBgDeleteBtn) {
    els.idleBgDeleteBtn.hidden = !idleBgCustom;
    els.idleBgDeleteBtn.disabled = idleBgUploading;
  }
  const canEditIdleBg = idleBgMode !== "plain" && Boolean(idlePreviewSrc.url);
  if (els.idleBgFramingMeta) {
    if (idleBgMode === "same") {
      if (idlePreviewSrc.inheritedPlain) {
        els.idleBgFramingMeta.textContent = "Mengikuti Latar Transisi (saat ini Polos)";
      } else {
        const fitText = idleEffectiveCfg.fit === "contain" ? "Utuh" : "Penuh";
        const blurPart = idleEffectiveCfg.blur > 0 ? ` · Blur ${idleEffectiveCfg.blur}px` : "";
        els.idleBgFramingMeta.textContent = `Mengikuti Latar Transisi (${fitText} · Zoom ${Math.round(idleEffectiveCfg.zoom * 100)}% · Gelap ${idleEffectiveCfg.opacity}%${blurPart})`;
      }
    } else if (canEditIdleBg) {
      const fitText = idleEffectiveCfg.fit === "contain" ? "Utuh" : "Penuh";
      const blurPart = idleEffectiveCfg.blur > 0 ? ` · Blur ${idleEffectiveCfg.blur}px` : "";
      els.idleBgFramingMeta.textContent = `${fitText} · Zoom ${Math.round(idleEffectiveCfg.zoom * 100)}% · Gelap ${idleEffectiveCfg.opacity}%${blurPart}`;
    } else {
      els.idleBgFramingMeta.textContent = "Unggah gambar atau video untuk mengatur bingkai";
    }
  }
  if (els.idleBgEditBtn) {
    els.idleBgEditBtn.hidden = !canEditIdleBg;
    els.idleBgEditBtn.disabled = idleBgUploading;
    els.idleBgEditBtn.textContent = idleBgMode === "same" ? "Ubah Bingkai Transisi" : "Atur Bingkai & Efek";
  }
  if (els.idleBgPreview) {
    els.idleBgPreview.dataset.dim = idleBgMode === "same" ? introBgDim : idleBgDim;
    applyBgTransformVars(els.idleBgPreview, idleEffectiveCfg, { directional: true });
    const idleMediaKind = idlePreviewSrc.kind;
    const idleMediaUrl = idlePreviewSrc.url;
    const idleMediaKey = `${idleBgMode}|${idleMediaKind}|${idleMediaUrl}|${idlePreviewSrc.inheritedPlain}`;
    if (idleMediaKey !== lastIdleBgPreviewMediaKey) {
      lastIdleBgPreviewMediaKey = idleMediaKey;
      const showEmpty = (idleBgMode === "custom" && !idleBgCustom?.url) || idlePreviewSrc.inheritedPlain;
      if (els.idleBgPreviewEmpty) els.idleBgPreviewEmpty.hidden = !showEmpty;
      if (els.idleBgPreviewStage) els.idleBgPreviewStage.hidden = showEmpty;
      if (idlePreviewSrc.inheritedPlain) {
        if (els.idleBgEmptyTitle) els.idleBgEmptyTitle.textContent = "Latar Transisi sedang Polos";
        if (els.idleBgEmptySub) els.idleBgEmptySub.textContent = "Ubah Latar Transisi atau pilih mode lain di atas";
      } else {
        if (els.idleBgEmptyTitle) els.idleBgEmptyTitle.textContent = "Belum ada file latar";
        if (els.idleBgEmptySub) els.idleBgEmptySub.textContent = "Pilih gambar atau video dari perangkat ini";
      }
      if (idleMediaKind === "video" && idleMediaUrl) {
        if (els.idleBgPreviewImg) {
          els.idleBgPreviewImg.hidden = true;
          els.idleBgPreviewImg.classList.remove("is-wide", "is-tall");
          els.idleBgPreviewImg.removeAttribute("src");
        }
        if (els.idleBgPreviewVideo) {
          els.idleBgPreviewVideo.src = idleMediaUrl;
          els.idleBgPreviewVideo.hidden = false;
        }
      } else if (idleMediaKind === "image" && idleMediaUrl) {
        if (els.idleBgPreviewVideo) {
          const hadSrc = els.idleBgPreviewVideo.hasAttribute("src");
          els.idleBgPreviewVideo.hidden = true;
          els.idleBgPreviewVideo.classList.remove("is-wide", "is-tall");
          if (hadSrc) {
            els.idleBgPreviewVideo.pause();
            els.idleBgPreviewVideo.removeAttribute("src");
            els.idleBgPreviewVideo.load();
          }
        }
        if (els.idleBgPreviewImg) {
          els.idleBgPreviewImg.src = idleMediaUrl;
          els.idleBgPreviewImg.hidden = false;
          if (els.idleBgPreviewImg.complete) {
            syncMediaAspectClass(els.idleBgPreviewImg, els.idleBgPreview);
          }
        }
      } else {
        if (els.idleBgPreviewImg) {
          els.idleBgPreviewImg.hidden = true;
          els.idleBgPreviewImg.classList.remove("is-wide", "is-tall");
          els.idleBgPreviewImg.removeAttribute("src");
        }
        if (els.idleBgPreviewVideo) {
          const hadSrc = els.idleBgPreviewVideo.hasAttribute("src");
          els.idleBgPreviewVideo.hidden = true;
          els.idleBgPreviewVideo.classList.remove("is-wide", "is-tall");
          if (hadSrc) {
            els.idleBgPreviewVideo.pause();
            els.idleBgPreviewVideo.removeAttribute("src");
            els.idleBgPreviewVideo.load();
          }
        }
      }
    }
    syncIntroBgPreviewPlayback();
  }

  const chimeEnabled = settings.chimeEnabled !== false;
  if (els.settingsChimeToggle) {
    els.settingsChimeToggle.setAttribute("aria-pressed", String(chimeEnabled));
    els.settingsChimeToggle.classList.toggle("primary", chimeEnabled);
    els.settingsChimeToggle.classList.toggle("surface", !chimeEnabled);
    els.settingsChimeToggle.textContent = chimeEnabled ? "Aktif" : "Nonaktif";
  }

  const crossfadeEnabled = settings.crossfadeEnabled !== false;
  if (els.settingsCrossfadeToggle) {
    els.settingsCrossfadeToggle.setAttribute("aria-pressed", String(crossfadeEnabled));
    els.settingsCrossfadeToggle.classList.toggle("primary", crossfadeEnabled);
    els.settingsCrossfadeToggle.classList.toggle("surface", !crossfadeEnabled);
    els.settingsCrossfadeToggle.textContent = crossfadeEnabled ? "Aktif" : "Nonaktif";
  }

  const bgCacheEnabled = settings.backgroundCacheEnabled !== false;
  if (els.settingsBgCacheToggle) {
    els.settingsBgCacheToggle.setAttribute("aria-pressed", String(bgCacheEnabled));
    els.settingsBgCacheToggle.classList.toggle("primary", bgCacheEnabled);
    els.settingsBgCacheToggle.classList.toggle("surface", !bgCacheEnabled);
    els.settingsBgCacheToggle.textContent = bgCacheEnabled ? "Aktif" : "Nonaktif";
  }

  const maxHeight = Number(settings.maxHeight) || 1080;
  for (const btn of document.querySelectorAll("[data-max-height]")) {
    const active = Number(btn.dataset.maxHeight) === maxHeight;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }

  const maxSeconds = Number(settings.maxSongSeconds) || 600;
  for (const btn of document.querySelectorAll("[data-max-seconds]")) {
    const active = Number(btn.dataset.maxSeconds) === maxSeconds;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }

  const cacheLimitMb = settings.cacheLimitMb !== undefined ? Number(settings.cacheLimitMb) : 2048;
  for (const btn of document.querySelectorAll("[data-cache-limit]")) {
    const active = Number(btn.dataset.cacheLimit) === cacheLimitMb;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  if (els.cacheModeDesc) {
    els.cacheModeDesc.textContent = CACHE_MODE_DESC[cacheLimitMb] || CACHE_MODE_DESC[2048];
  }
  if (els.cacheUsageText) {
    const stats = settings.cacheStats || {};
    const fileCount = Math.max(0, Number(stats.fileCount) || 0);
    const totalBytes = Math.max(0, Number(stats.totalBytes) || 0);
    els.cacheUsageText.textContent = fileCount
      ? `${formatBytes(totalBytes)} (${fileCount} Video tersimpan)`
      : "Kosong (0,0 MB)";
    if (els.clearCacheBtn) {
      els.clearCacheBtn.disabled = fileCount === 0;
    }
  }

  const theme = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  for (const btn of document.querySelectorAll("[data-theme-pick]")) {
    const active = btn.dataset.themePick === theme;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }

  renderBgmSettings(state);
}

let bgmVolumeInteracting = false;
let bgmVolumeReqSeq = 0;
let bgmVolumePendingCount = 0;
let bgmScrubbing = false;

function paintBgmTime(position, duration) {
  const dur = Math.max(0, Math.floor(Number(duration) || 0));
  const pos = dur > 0 ? Math.max(0, Math.min(dur, Math.floor(Number(position) || 0))) : 0;
  if (els.bgmElapsed) els.bgmElapsed.textContent = formatDuration(pos);
  if (els.bgmRemaining) els.bgmRemaining.textContent = dur ? `-${formatDuration(dur - pos)}` : "-0:00";
}

function renderBgmSettings(state, { forceList = false } = {}) {
  const bgm = state?.bgm || {};
  const tracks = Array.isArray(bgm.tracks) ? bgm.tracks : [];
  const readyTracks = tracks.filter((item) => item.status === "ready");
  const playingTrack = bgm.playingTrack || null;
  const activeTrack = bgm.currentTrack || playingTrack || readyTracks[0] || null;
  const activeId = activeTrack?.id || null;
  const enabled = Boolean(bgm.enabled);

  if (els.bgmNavBtn) {
    els.bgmNavBtn.classList.toggle("is-playing", Boolean(playingTrack));
  }
  if (els.bgmNavLabel) {
    els.bgmNavLabel.textContent = playingTrack ? "Musik Aktif" : "Musik Latar";
  }
  if (els.bgmTrackCount) {
    els.bgmTrackCount.textContent = `${tracks.length} Lagu`;
  }
  if (els.bgmPlayerDot) {
    els.bgmPlayerDot.classList.toggle("is-playing", Boolean(playingTrack));
  }
  if (els.bgmPlayerThumb) {
    const thumb = activeTrack?.thumbnail || "/karist-logo.svg";
    if (els.bgmPlayerThumb.getAttribute("src") !== thumb) {
      els.bgmPlayerThumb.src = thumb;
    }
  }
  const isPausedMidTrack = !enabled && Number(bgm.position) > 1;
  if (els.bgmPlayerStateText) {
    els.bgmPlayerStateText.textContent = playingTrack
      ? "Sedang Diputar di TV"
      : bgm.pausedByQueue
        ? "Dijeda Otomatis (Tamu Bernyanyi)"
        : enabled
          ? "Menunggu Lagu Siap"
          : readyTracks.length
            ? (isPausedMidTrack ? "Musik Latar Dijeda" : "Siap Diputar")
            : "Belum Ada Lagu";
  }
  if (els.bgmPlayerTitle) {
    if (activeTrack) {
      els.bgmPlayerTitle.textContent = activeTrack.title || "Musik Latar";
    } else if (tracks.length) {
      els.bgmPlayerTitle.textContent = "Menyiapkan lagu latar";
    } else {
      els.bgmPlayerTitle.textContent = "Tambahkan lagu latar di bawah";
    }
  }
  if (els.bgmSeekSlider && !bgmScrubbing) {
    const dur = Math.max(0, Math.floor(Number(activeTrack?.duration) || 0));
    const pos = dur > 0 ? Math.max(0, Math.min(dur, Math.floor(Number(bgm.position) || 0))) : 0;
    els.bgmSeekSlider.max = String(dur);
    els.bgmSeekSlider.value = String(pos);
    els.bgmSeekSlider.disabled = !activeTrack || dur <= 0;
    setSliderFill(els.bgmSeekSlider);
    paintBgmTime(pos, dur);
  }
  if (els.bgmToggle) {
    els.bgmToggle.setAttribute("aria-pressed", String(enabled));
    els.bgmToggle.classList.toggle("primary", !enabled);
    els.bgmToggle.classList.toggle("deck-btn", enabled);
    els.bgmToggle.classList.remove("deck-danger");
    els.bgmToggle.innerHTML = enabled
      ? `${ICONS.pause}<span>Jeda</span>`
      : `${ICONS.play}<span>${isPausedMidTrack ? "Lanjutkan" : "Putar"}</span>`;
    els.bgmToggle.disabled = !enabled && readyTracks.length === 0;
  }
  if (els.bgmPrevBtn) {
    els.bgmPrevBtn.disabled = readyTracks.length === 0;
  }
  if (els.bgmNextBtn) {
    els.bgmNextBtn.disabled = readyTracks.length === 0;
  }
  if (els.bgmVolumeSlider && !bgmVolumeInteracting && bgmVolumePendingCount === 0) {
    const vol = Math.max(10, Math.min(100, Number(bgm.volume) || 35));
    els.bgmVolumeSlider.value = String(vol);
    setSliderFill(els.bgmVolumeSlider);
    if (els.bgmVolumeValue) els.bgmVolumeValue.textContent = `${vol}%`;
  }
  if (els.bgmTrackList && (forceList || els.bgmDialog?.open)) {
    const listHtml = !tracks.length
      ? '<div class="bgm-track-empty">Belum ada musik latar. Klik Cari atau tempel tautan lagu di bawah</div>'
      : tracks
          .map((track) => {
            const isCurrent = activeId === track.id;
            const isPlayingNow = playingTrack?.id === track.id;
            const isFailed = track.status === "failed";
            const isReady = track.status === "ready";
            const streamTag = track.streaming ? "Stream · " : "";
            const durPart = track.duration ? `${formatDuration(track.duration)} · ` : "";
            const metaText = isPlayingNow
              ? "Sedang diputar di TV"
              : isCurrent && bgm.pausedByQueue
                ? "Dijeda saat antrian aktif"
                : isCurrent && !enabled
                  ? `${durPart}${streamTag}Siap diputar`
                  : track.status === "preparing"
                    ? "Menyiapkan aliran"
                    : isFailed
                      ? (track.error || "Gagal menyiapkan")
                      : `${durPart}${streamTag}Klik untuk putar`;
            const thumb = track.thumbnail || (track.videoId ? `https://i.ytimg.com/vi/${encodeURIComponent(track.videoId)}/hqdefault.jpg` : "/karist-logo.svg");
            return `
              <div class="bgm-track ${isCurrent ? "is-active" : ""} ${isFailed ? "is-failed" : ""}">
                <button
                  class="bgm-track-select"
                  type="button"
                  data-select-bgm="${escapeHtml(track.id)}"
                  ${isReady ? "" : "disabled"}
                  title="${isReady ? `Putar ${escapeHtml(track.title)}` : escapeHtml(metaText)}"
                >
                  <img class="bgm-track-thumb" src="${escapeHtml(thumb)}" alt="" width="58" height="34" loading="lazy" referrerpolicy="no-referrer" />
                  <span class="bgm-track-main">
                    <span class="bgm-track-title" style="display:block">${escapeHtml(track.title)}</span>
                    <span class="bgm-track-meta" style="display:block">${escapeHtml(metaText)}</span>
                  </span>
                </button>
                <button
                  class="bgm-track-remove"
                  type="button"
                  data-remove-bgm="${escapeHtml(track.id)}"
                  aria-label="Hapus ${escapeHtml(track.title)}"
                  title="Hapus dari daftar musik latar"
                >${ICONS.x}</button>
              </div>
            `;
          })
          .join("");
    if (listHtml !== lastBgmTrackListHtml) {
      lastBgmTrackListHtml = listHtml;
      els.bgmTrackList.innerHTML = listHtml;
    }
  }
}

function render(state) {
  syncDynamicTables(state);
  updateTablePickerBadges(state);
  updateTableRecapNotice(state);
  renderDisplayPrefs(state);
  renderSettings(state);
  updateDisplayActivateUI(state);
  renderNow(state);
  renderQueue(state);
  renderHistory(state);
  renderEvents(state);
  els.queueCount.textContent = state.queue.length
    ? `${state.queue.length} Tiket`
    : "Kosong";
  if (els.navQueueCount) {
    els.navQueueCount.textContent = String(state.queue.length);
  }
}

let opIntroTimer = null;
let opIntroKey = null;
let opIntroBaseKey = null;
let opIntroEndsAt = 0;
let opIntroMaxSec = 8;
let recentSkipped = null;
let recentSkippedTimer = null;
const dismissedUndoIds = new Set();

function ticketHasPlayableSlot(ticket) {
  return Boolean(
    ticket?.slots?.some(
      (slot) => ["ready", "preparing", "playing"].includes(slot.status) || Boolean(slot.pending),
    ),
  );
}

function findDeferReplacement(state, ticketId) {
  return (
    (state?.queue || []).find(
      (ticket) =>
        ticket.id !== ticketId &&
        ticket.status === "waiting" &&
        state.current?.ticketId !== ticket.id &&
        state.intro?.ticketId !== ticket.id &&
        ticketHasPlayableSlot(ticket),
    ) || null
  );
}

function stopOpIntroTimer() {
  if (opIntroTimer) {
    clearInterval(opIntroTimer);
    opIntroTimer = null;
  }
  opIntroKey = null;
  opIntroBaseKey = null;
  opIntroEndsAt = 0;
}

function renderNow(state) {
  const current = state.current;
  const intro = !current ? state.intro : null;
  const upcoming = getUpcomingSlot(state);
  const { connected: tvConnected, blocked: tvBlocked } = getDisplayHealth(state);
  const tvReady = tvConnected && !tvBlocked;
  if (els.playNext) {
    const showStart = !current && !intro && Boolean(upcoming) && tvReady;
    els.playNext.hidden = !showStart;
    els.playNext.disabled = !showStart || !upcoming?.ready;
    if (showStart && upcoming) {
      els.playNext.textContent = upcoming.ready ? "Putar Sekarang" : "Menyiapkan Lagu";
      els.playNext.title = upcoming.ready
        ? `Putar #${padNumber(upcoming.ticket.number)} ${upcoming.slot.title || ""}`
        : "Tunggu lagu selesai disiapkan";
    }
  }

  if (intro) {
    nowCardKey = null;
    scrubbing = false;
    volumeInteracting = false;
    const replacement = findDeferReplacement(state, intro.ticketId);
    const deferredForIntro =
      (state.queue || []).find(
        (ticket) =>
          ticket.status === "waiting" &&
          ticket.id !== intro.ticketId &&
          ticket.deferredBehindTicketId === intro.ticketId &&
          ticketHasPlayableSlot(ticket),
      ) || null;
    const baseKey = `${intro.ticketId}:${intro.slotNo}:${intro.startedAt}`;
    const fullKey = `${baseKey}:${replacement?.id || ""}:${deferredForIntro?.id || ""}`;
    if (baseKey !== opIntroBaseKey) {
      opIntroBaseKey = baseKey;
      opIntroMaxSec = Math.max(1, Number(intro.totalSec) || 8);
      const remMs = Number.isFinite(Number(intro.remainingMs))
        ? Math.max(0, Number(intro.remainingMs))
        : opIntroMaxSec * 1000;
      opIntroEndsAt = performance.now() + remMs;
    }
    if (fullKey !== opIntroKey) {
      opIntroKey = fullKey;
      const remSec = Math.max(
        1,
        Math.min(opIntroMaxSec, Math.ceil((opIntroEndsAt - performance.now()) / 1000)),
      );
      const recallBtn = deferredForIntro
        ? `<button class="btn small deck-warn" type="button" data-action="recall" data-ticket="${deferredForIntro.id}" title="Kembalikan #${padNumber(deferredForIntro.number)} (${escapeHtml(deferredForIntro.label)}) langsung ke panggung">${ICONS.restart}<span>Kembalikan #${padNumber(deferredForIntro.number)}</span></button>`
        : "";
      const deferTitle = replacement
        ? `Tunda 1 giliran ke bawah #${padNumber(replacement.number)}`
        : "Belum ada antrian lain di bawahnya";
      els.nowCard.innerHTML = `
        <div class="intro-deck-card">
          <div class="intro-deck-main">
            <div class="intro-deck-count" id="op-intro-count">${remSec}</div>
            <div class="now-empty-copy">
              <strong>#${padNumber(intro.number)} · ${escapeHtml(intro.label)} · Lagu ${intro.songNumber || intro.slotNo}</strong>
              <span>${escapeHtml(intro.title)} · ${intro.sameTicket ? "Lagu ke-2 bersiap mulai" : "Tamu bersiap ke mic"}</span>
            </div>
          </div>
          <div class="intro-deck-actions">
            <button class="btn primary small" type="button" id="op-start-now">${ICONS.play}<span>Mulai Sekarang</span></button>
            ${recallBtn}
            <button class="btn small deck-btn" type="button" data-action="defer" data-ticket="${intro.ticketId}"${replacement ? "" : " disabled"} title="${escapeHtml(deferTitle)}">${ICONS.defer}<span>Tunda Giliran</span></button>
            <button class="btn small deck-btn" type="button" data-action="replace" data-ticket="${intro.ticketId}" data-slot="${intro.slotNo}">${ICONS.swap}<span>Ganti Lagu</span></button>
            <button class="btn small deck-danger" type="button" data-action="skip" data-ticket="${intro.ticketId}">${ICONS.skip}<span>Lewati</span></button>
          </div>
        </div>
      `;
      if (opIntroTimer) clearInterval(opIntroTimer);
      opIntroTimer = setInterval(() => {
        const el = document.querySelector("#op-intro-count");
        if (!el || !latest?.intro || latest?.current) {
          stopOpIntroTimer();
          return;
        }
        el.textContent = String(
          Math.max(1, Math.min(opIntroMaxSec, Math.ceil((opIntroEndsAt - performance.now()) / 1000))),
        );
      }, 100);
    }
    return;
  }

  stopOpIntroTimer();

  if (!current) {
    scrubbing = false;
    volumeInteracting = false;
    const bgm = state?.bgm || {};
    const tracks = Array.isArray(bgm.tracks) ? bgm.tracks : [];
    const readyTracks = tracks.filter((item) => item.status === "ready");
    const playingBgm = bgm.playingTrack;
    let bgmHtml = "";

    if (!tracks.length) {
      bgmHtml = `
        <div class="now-bgm-bar">
          <div class="now-bgm-info">
            <span class="now-bgm-dot" aria-hidden="true"></span>
            <span>Musik latar saat panggung kosong belum diisi</span>
          </div>
          <div class="now-bgm-actions">
            <button class="btn small deck-btn" type="button" data-bgm-action="settings">${ICONS.music}<span>Atur Musik Latar</span></button>
          </div>
        </div>
      `;
    } else if (!readyTracks.length) {
      bgmHtml = `
        <div class="now-bgm-bar">
          <div class="now-bgm-info">
            <span class="now-bgm-dot" aria-hidden="true"></span>
            <span>Menyiapkan musik latar (${tracks.length} lagu)</span>
          </div>
          <div class="now-bgm-actions">
            <button class="btn small deck-btn" type="button" data-bgm-action="settings">${ICONS.music}<span>Daftar Lagu</span></button>
          </div>
        </div>
      `;
    } else if (playingBgm) {
      bgmHtml = `
        <div class="now-bgm-bar">
          <div class="now-bgm-info">
            <span class="now-bgm-dot is-playing" aria-hidden="true"></span>
            <span>Musik Latar:</span>
            <strong title="${escapeHtml(playingBgm.title)}">${escapeHtml(playingBgm.title)}</strong>
          </div>
          <div class="now-bgm-actions">
            ${readyTracks.length > 1 ? `<button class="btn small deck-btn" type="button" data-bgm-action="next" title="Putar lagu berikutnya dari daftar musik latar">${ICONS.skip}<span>Lagu Berikutnya</span></button>` : ""}
            <button class="btn small deck-btn" type="button" data-bgm-action="toggle" title="Jeda sementara musik latar">${ICONS.pause}<span>Jeda Musik</span></button>
          </div>
        </div>
      `;
    } else if (bgm.pausedByQueue) {
      bgmHtml = `
        <div class="now-bgm-bar">
          <div class="now-bgm-info">
            <span class="now-bgm-dot" aria-hidden="true"></span>
            <span>Musik latar dijeda otomatis menunggu antrian</span>
          </div>
          <div class="now-bgm-actions">
            <button class="btn small deck-btn" type="button" data-bgm-action="toggle" title="Jangan lanjutkan otomatis setelah antrian selesai">${ICONS.x}<span>Nonaktifkan</span></button>
          </div>
        </div>
      `;
    } else {
      const resumeBgm = Number(bgm.position) > 1;
      bgmHtml = `
        <div class="now-bgm-bar">
          <div class="now-bgm-info">
            <span class="now-bgm-dot" aria-hidden="true"></span>
            <span>${resumeBgm ? "Musik latar dijeda" : `Musik latar siap (${readyTracks.length} lagu)`}</span>
          </div>
          <div class="now-bgm-actions">
            <button class="btn small primary" type="button" data-bgm-action="toggle">${ICONS.play}<span>${resumeBgm ? "Lanjutkan Musik" : "Putar Musik"}</span></button>
          </div>
        </div>
      `;
    }

    const upcomingState = upcoming ? (upcoming.ready ? "ready" : "prep") : "none";
    const idleKey = `idle:${playingBgm?.id || ""}|${playingBgm?.title || ""}|${tracks.length}|${readyTracks.length}|${bgm.pausedByQueue ? 1 : 0}|${Number(bgm.position) > 1 ? 1 : 0}|${bgm.enabled ? 1 : 0}|${tvConnected ? 1 : 0}|${tvBlocked ? 1 : 0}|${upcomingState}`;
    if (nowCardKey === idleKey && els.nowCard.querySelector(".now-empty-stack")) {
      return;
    }
    nowCardKey = idleKey;
    const tvAlertHtml = !tvConnected || tvBlocked
      ? `
        <div class="now-tv-alert">
          <span>${!tvConnected ? "Layar TV belum terhubung" : "Suara layar TV perlu diaktifkan"}</span>
          <button class="btn small primary" type="button" data-activate-display>Aktifkan Layar</button>
        </div>
      `
      : "";
    const idleTitle = upcoming && !tvReady
      ? (upcoming.ready ? "Lagu siap · Menunggu Layar TV" : "Menyiapkan lagu · Menunggu Layar TV")
      : "Belum ada lagu diputar";
    const idleSub = upcoming && !tvReady
      ? (!tvConnected
          ? "Hitungan mundur dan lagu baru dimulai setelah Layar TV terhubung"
          : "Aktifkan suara Layar TV agar hitungan mundur dapat dimulai")
      : "Buat tiket di panel kiri. Lagu diputar otomatis setelah siap";

    els.nowCard.innerHTML = `
      <div class="now-empty-stack">
        <div class="now-empty">
          <div class="now-empty-art" aria-hidden="true">${ICONS.play}</div>
          <div class="now-empty-copy">
            <strong>${idleTitle}</strong>
            <span>${idleSub}</span>
          </div>
        </div>
        ${tvAlertHtml}
        ${bgmHtml}
      </div>
    `;
    return;
  }

  const currentSlot = (state.queue || [])
    .find((ticket) => ticket.id === current.ticketId)
    ?.slots?.find((slot) => slot.slotNo === current.slotNo);
  const replacement = findDeferReplacement(state, current.ticketId);
  const deferTitle = replacement
    ? `Tunda 1 giliran ke bawah #${padNumber(replacement.number)} tanpa menghapus lagu`
    : "Belum ada antrian lain di bawahnya";
  const replacing = currentSlot?.pending || null;
  const playbackError = current.playbackError || "";
  const key = `${current.ticketId}:${current.slotNo}:${current.videoId}:${current.startedAt || ""}:${playbackError}${
    replacing ? `:pending:${replacing.videoId || replacing.title || ""}` : ""
  }`;
  if (key === nowCardKey && els.nowCard.querySelector(".now-active")) {
    const nextLine = els.nowCard.querySelector("[data-player-next]");
    if (nextLine) nextLine.innerHTML = nextUpText(state);
    const deferBtn = els.nowCard.querySelector('button[data-action="defer"]');
    if (deferBtn) {
      deferBtn.disabled = !replacement;
      deferBtn.title = deferTitle;
    }
    updatePlayerUI(state.playback);
    return;
  }
  nowCardKey = key;
  scrubbing = false;
  volumeInteracting = false;

  const thumbUrl = current.thumbnail || (current.videoId ? `https://i.ytimg.com/vi/${encodeURIComponent(current.videoId)}/hqdefault.jpg` : "");

  els.nowCard.innerHTML = `
    <div class="now-active">
      <div class="player-backdrop" aria-hidden="true">
        ${thumbUrl ? `<img class="player-bg-glow" src="${escapeHtml(thumbUrl)}" alt="" loading="eager" decoding="async" />` : ""}
        ${thumbUrl ? `<img class="player-bg-img" src="${escapeHtml(thumbUrl)}" alt="" loading="eager" decoding="async" />` : ""}
        <div class="player-bg-scrim"></div>
      </div>
      <div class="player-shell">
        <div class="player-visual">
          <span class="player-art-ticket">#${padNumber(current.number)}</span>
          <span class="player-art-live">
            <span class="eq-bars" aria-hidden="true"><span></span><span></span><span></span></span>
            <span data-art-state>Menyiapkan</span>
          </span>
        </div>
        <div class="player-stage">
          <div class="player-head">
            <div class="now-meta-block">
              <div class="player-eyebrow">
                <span class="stage-chip">${escapeHtml(current.label)}</span>
                <span class="player-meta-sep" aria-hidden="true">·</span>
                <span class="player-slot-meta">Lagu ${current.songNumber || current.slotNo} · ${formatDuration(current.duration)}</span>
              </div>
              <h3 class="now-title" title="${escapeHtml(current.title)}">${escapeHtml(current.title)}</h3>
            </div>
            <div class="player-head-actions">
              <button class="btn small deck-btn" type="button" data-action="defer" data-ticket="${current.ticketId}"${replacement ? "" : " disabled"} title="${escapeHtml(deferTitle)}">${ICONS.defer}<span>Tunda Giliran</span></button>
              <button class="btn small deck-btn" type="button" data-action="replace" data-ticket="${current.ticketId}" data-slot="${current.slotNo}"${replacing ? " disabled" : ""}>${ICONS.swap}<span>${replacing ? "Mengganti..." : "Ganti Lagu"}</span></button>
              <button class="btn small deck-danger" type="button" data-action="skip" data-ticket="${current.ticketId}">${ICONS.skip}<span>Lewati Lagu</span></button>
            </div>
          </div>
          ${playbackError ? `
          <div class="now-error-box" role="alert">
            <div class="now-error-copy">
              <strong>Video gagal diputar · Antrian ditahan</strong>
              <p>${escapeHtml(friendlyPlaybackError(playbackError))}</p>
            </div>
            <div class="now-error-actions">
              <button class="btn primary small" type="button" data-player-retry>${ICONS.restart}<span>Coba Putar Lagi</span></button>
              <button class="btn small deck-btn" type="button" data-action="replace-search" data-ticket="${current.ticketId}" data-slot="${current.slotNo}"${replacing ? " disabled" : ""}>${ICONS.search}<span>Cari Versi Lain</span></button>
              <button class="btn small deck-danger" type="button" data-action="skip" data-ticket="${current.ticketId}">${ICONS.skip}<span>Lewati Lagu</span></button>
            </div>
          </div>
          ` : ""}
          ${replacing ? '<p class="replace-note">Lagu pengganti sedang disiapkan. Lagu ini tetap diputar sampai pengganti siap, lalu langsung diganti.</p>' : ""}
          <div class="player-scrubber">
            <input class="custom-slider" type="range" min="0" max="${Math.max(0, Math.floor(current.duration || 0))}" step="1" value="0"
              data-player-seek data-player-control aria-label="Posisi lagu" style="--pct: 0%" />
            <div class="player-times">
              <span data-player-elapsed>0:00</span>
              <span data-player-remaining>-${formatDuration(current.duration)}</span>
            </div>
          </div>
          <div class="player-bar">
            <div class="player-controls">
              <button class="btn primary player-play-btn" type="button" data-player-pause data-player-control aria-pressed="false">${ICONS.pause}<span>Jeda</span></button>
              <button class="btn small deck-btn" type="button" data-player-back data-player-control title="Mundur 5 detik">Mundur 5 dtk</button>
              <button class="btn small deck-btn" type="button" data-player-forward data-player-control title="Maju 5 detik">Maju 5 dtk</button>
              <button class="btn small deck-btn" type="button" data-player-restart data-player-control>${ICONS.restart}<span>Ulang Lagu</span></button>
            </div>
            <div class="player-volume">
              <button class="btn small deck-btn player-mute-btn" type="button" data-player-mute aria-pressed="false" aria-label="Suara aktif, tekan untuk membisukan" title="Matikan suara">${ICONS.volumeOn}<span>Suara</span></button>
              <button class="btn small deck-btn vol-step-btn" type="button" data-player-vol-down aria-label="Kecilkan suara TV" title="Turunkan volume 10%">− 10%</button>
              <input id="volume-slider" class="custom-slider custom-slider-vol" type="range" min="0" max="100" step="1" value="100"
                data-player-volume aria-label="Volume TV" style="--pct: 100%" />
              <button class="btn small deck-btn vol-step-btn" type="button" data-player-vol-up aria-label="Besarkan suara TV" title="Naikkan volume 10%">+ 10%</button>
              <span class="player-volume-value" data-player-volume-value>100%</span>
            </div>
          </div>
          <div class="deck-foot">
            <div class="deck-status-row">
              <p class="player-status" data-player-status role="status">Menghubungi layar TV</p>
              <button class="btn small primary deck-activate-btn" type="button" data-activate-display hidden>Aktifkan Layar</button>
            </div>
            <p class="player-next" data-player-next>${nextUpText(state)}</p>
          </div>
        </div>
      </div>
    </div>
  `;

  const bgImg = els.nowCard.querySelector(".player-bg-img");
  const bgGlow = els.nowCard.querySelector(".player-bg-glow");
  if (bgImg) {
    bgImg.addEventListener("error", () => {
      bgImg.hidden = true;
      if (bgGlow) bgGlow.hidden = true;
    }, { once: true });
  }
  if (bgGlow) {
    bgGlow.addEventListener("error", () => {
      bgGlow.hidden = true;
    }, { once: true });
  }

  updatePlayerUI(state.playback);
  updateDisplayActivateUI(state);
}

function slotStatusText(ticket, slot) {
  if (slot.pending) {
    const title = slot.pending.title && slot.pending.title !== "Menyiapkan..."
      ? ` ke ${slot.pending.title}`
      : "";
    const tail = slot.status === "playing" ? ", lagu sekarang tetap diputar" : "";
    return `Mengganti${title}${tail}`;
  }
  if (slot.status === "preparing" && slot.deferred) return "Menunggu giliran";
  if (slot.status === "preparing") return "Menyiapkan lagu";
  if (slot.status === "ready" && slot.streaming) return "Siap (stream)";
  return SLOT_STATUS[slot.status] || slot.status;
}

function canRetrySlot(ticket, slot) {
  if (!["waiting", "playing"].includes(ticket.status)) return false;
  if (slot.status !== "failed") return false;
  if (slot.pending) return false;
  return Boolean(slot.videoId);
}

function canReplace(ticket, slot) {
  if (["done", "no_show", "void"].includes(ticket.status)) return false;
  if (["played", "skipped", "removed"].includes(slot.status)) return false;
  if (slot.pending) return false;
  return true;
}

function canRemoveSlot(ticket, slot) {
  if (["done", "no_show", "void"].includes(ticket.status)) return false;
  if (["played", "skipped", "removed"].includes(slot.status)) return false;
  return true;
}

function renderSlot(ticket, slot) {
  const isBusy = (slot.status === "preparing" && !slot.deferred) || Boolean(slot.pending);
  const dotClass = slot.pending
    ? "replacing"
    : slot.status === "preparing" && slot.deferred
      ? "deferred"
      : slot.status;
  const title = slot.title || slot.videoId || "Tanpa judul";
  const songNumber = slot.songNumber || slot.slotNo;
  const status = slotStatusText(ticket, slot);
  const meta = [
    slot.duration ? formatDuration(slot.duration) : null,
    status,
  ].filter(Boolean).join(" · ");
  const error = slot.pending?.error || slot.error || slot.lastError;
  const retryButton = canRetrySlot(ticket, slot)
    ? `<button class="btn small primary" type="button" data-action="retry-slot" data-ticket="${ticket.id}" data-slot="${slot.slotNo}">Coba Lagi</button>`
    : "";
  const replaceButton = canReplace(ticket, slot)
    ? `<button class="btn small ghost" type="button" data-action="replace" data-ticket="${ticket.id}" data-slot="${slot.slotNo}">Ganti</button>`
    : "";
  const restoreButton =
    slot.status === "skipped" && ["waiting", "playing"].includes(ticket.status)
      ? `<button class="btn small ghost" type="button" data-action="restore-slot" data-ticket="${ticket.id}" data-slot="${slot.slotNo}">Pulihkan</button>`
      : "";
  const removeButton = canRemoveSlot(ticket, slot)
    ? `<button class="btn small ghost danger" type="button" data-action="remove-slot" data-ticket="${ticket.id}" data-slot="${slot.slotNo}" aria-label="Hapus ${escapeHtml(title)} dari antrian">Hapus</button>`
    : "";

  return `
    <div class="slot ${slot.status === "playing" ? "is-playing" : ""} ${slot.status === "failed" ? "is-failed" : ""}">
      <span class="slot-index">${songNumber}</span>
      <div class="slot-main">
        <div class="slot-title" title="${escapeHtml(title)}">${escapeHtml(title)}</div>
        <div class="slot-meta status-line">
          ${isBusy ? '<span class="spinner" aria-hidden="true"></span>' : `<span class="dot ${dotClass}" aria-hidden="true"></span>`}
          <span>${escapeHtml(meta)}</span>
        </div>
        ${error ? `<div class="slot-meta slot-error">${escapeHtml(error)}</div>` : ""}
      </div>
      <div class="slot-actions">${retryButton}${replaceButton}${restoreButton}${removeButton}</div>
    </div>
  `;
}

function findUndoSkipCandidate(state) {
  const now = Date.now();
  const allTickets = [...(state?.queue || []), ...(state?.history || [])];
  if (recentSkipped && now - recentSkipped.at < 90_000) {
    if (!dismissedUndoIds.has(recentSkipped.ticketId)) {
      const match = allTickets.find((item) => item.id === recentSkipped.ticketId);
      const hasSkipped = match?.slots?.some((slot) =>
        recentSkipped.slotNo
          ? slot.slotNo === recentSkipped.slotNo && slot.status === "skipped"
          : slot.status === "skipped",
      );
      if (match && hasSkipped) {
        return {
          ticketId: match.id,
          number: match.number,
          label: match.label,
          slotNo: recentSkipped.slotNo || null,
          songNumber: recentSkipped.slotNo
            ? match.slots.find((slot) => slot.slotNo === recentSkipped.slotNo)?.songNumber || recentSkipped.slotNo
            : null,
        };
      }
      if (match && !hasSkipped) {
        recentSkipped = null;
      }
    }
  } else if (recentSkipped) {
    recentSkipped = null;
  }

  const recentHistory = (state?.history || []).find((ticket) => {
    if (dismissedUndoIds.has(ticket.id)) return false;
    if (!ticket.finishedAt) return false;
    const finishedMs = Date.parse(ticket.finishedAt);
    if (!Number.isFinite(finishedMs) || now - finishedMs >= 90_000) return false;
    return ticket.slots?.some((slot) => slot.status === "skipped") && (ticket.status === "no_show" || ticket.status === "done");
  });
  if (!recentHistory) return null;
  const skippedSlots = (recentHistory.slots || []).filter((slot) => slot.status === "skipped");
  const singleSlot =
    recentHistory.status === "done" && skippedSlots.length === 1 ? skippedSlots[0] : null;
  return {
    ticketId: recentHistory.id,
    number: recentHistory.number,
    label: recentHistory.label,
    slotNo: singleSlot?.slotNo || null,
    songNumber: singleSlot ? singleSlot.songNumber || singleSlot.slotNo : null,
  };
}

function renderQueueUndoBar(state) {
  if (!els.queueUndoBar) return;
  const cand = findUndoSkipCandidate(state);
  if (!cand) {
    els.queueUndoBar.hidden = true;
    els.queueUndoBar.innerHTML = "";
    return;
  }
  const reasonText = cand.slotNo
    ? `Lagu ${cand.songNumber || cand.slotNo} baru dilewati.`
    : "Tiket baru dilewati.";
  const slotAttr = cand.slotNo ? ` data-slot="${cand.slotNo}"` : "";
  const buttons = state?.current
    ? `
      <button class="btn small primary" type="button" data-action="restore" data-ticket="${cand.ticketId}"${slotAttr} data-force="0">Masuk Urutan Berikutnya</button>
      <button class="btn small ghost" type="button" data-action="restore" data-ticket="${cand.ticketId}"${slotAttr} data-force="1">Naik Sekarang</button>
    `
    : `
      <button class="btn small primary" type="button" data-action="restore" data-ticket="${cand.ticketId}"${slotAttr} data-force="0">Kembalikan ke Panggung</button>
    `;
  els.queueUndoBar.hidden = false;
  els.queueUndoBar.innerHTML = `
    <div class="queue-undo-copy">
      <strong>#${padNumber(cand.number)} · ${escapeHtml(cand.label)}</strong>
      <span>${escapeHtml(reasonText)} Tamu sudah datang?</span>
    </div>
    <div class="queue-undo-actions">
      ${buttons}
      <button class="btn small ghost" type="button" data-action="dismiss-undo" data-ticket="${cand.ticketId}" aria-label="Tutup pemberitahuan">Tutup</button>
    </div>
  `;
}

function renderQueue(state) {
  let html;
  if (!state.queue.length) {
    html = `
      <div class="empty-card">
        <strong>Antrian Masih Kosong</strong>
        Pilih meja dan lagu di panel Buat Tiket untuk memulai
      </div>
    `;
  } else {
    const waitingTickets = state.queue.filter(
      (ticket) =>
        ticket.status === "waiting" &&
        state.current?.ticketId !== ticket.id &&
        state.intro?.ticketId !== ticket.id,
    );
    const waitingIndexById = new Map(waitingTickets.map((ticket, index) => [ticket.id, index]));
    const queueIndexById = new Map(state.queue.map((ticket, index) => [ticket.id, index]));

    html = state.queue
      .map((ticket) => {
        const current = state.current?.ticketId === ticket.id;
        const isIntro = state.intro?.ticketId === ticket.id;
        const stateLabel = current ? "Diputar" : isIntro ? "Bersiap" : TICKET_STATUS[ticket.status] || ticket.status;
        const isDeferred = !current && !isIntro && ticket.status === "waiting" && Number(ticket.deferredCount) > 0;
        const behindIdx = ticket.deferredBehindTicketId ? queueIndexById.get(ticket.deferredBehindTicketId) : undefined;
        const ownIdx = queueIndexById.get(ticket.id) ?? 0;
        const deferredText =
          isDeferred && behindIdx !== undefined && behindIdx < ownIdx && ticket.deferredBehindNumber != null
            ? `Ditunda · Di bawah #${padNumber(ticket.deferredBehindNumber)}`
            : "Ditunda";
        const deferredBadge = isDeferred
          ? `<span class="ticket-state is-deferred">${escapeHtml(deferredText)}</span>`
          : "";
        const slots = [...ticket.slots]
          .sort((a, b) => a.slotNo - b.slotNo)
          .map((slot) => renderSlot(ticket, slot))
          .join("");

        const waitingIndex = waitingIndexById.get(ticket.id);
        const canMove = waitingIndex !== undefined;
        const ticketName = `tiket ${padNumber(ticket.number)} ${escapeHtml(ticket.label)}`;
        const moveActions = canMove
          ? `
          <div class="ticket-move-actions" role="group" aria-label="Pindah urutan ${ticketName}">
            <button class="btn small ghost queue-move-btn" type="button" data-action="move-up" data-ticket="${ticket.id}" aria-label="Pindah ${ticketName} ke atas" title="Pindah ke atas" ${waitingIndex === 0 ? "disabled" : ""}>${ICONS.chevronUp}<span>Naik</span></button>
            <button class="btn small ghost queue-move-btn" type="button" data-action="move-down" data-ticket="${ticket.id}" aria-label="Pindah ${ticketName} ke bawah" title="Pindah ke bawah" ${waitingIndex === waitingTickets.length - 1 ? "disabled" : ""}>${ICONS.chevronDown}<span>Turun</span></button>
          </div>
        `
          : "";

        let actions;
        if (current || isIntro) {
          const replacement = findDeferReplacement(state, ticket.id);
          const deferTitle = replacement
            ? `Tunda 1 giliran ke bawah #${padNumber(replacement.number)}`
            : "Belum ada antrian lain di bawahnya";
          actions = `
          <button class="btn small ghost" type="button" data-action="defer" data-ticket="${ticket.id}"${replacement ? "" : " disabled"} title="${escapeHtml(deferTitle)}">${ICONS.defer}<span>Tunda Giliran</span></button>
          <button class="btn small ghost danger" type="button" data-action="void" data-ticket="${ticket.id}">Batalkan Tiket</button>
        `;
        } else {
          const recallAction = isDeferred && ticketHasPlayableSlot(ticket)
            ? `<button class="btn small primary" type="button" data-action="recall" data-ticket="${ticket.id}">Kembalikan ke Panggung</button>`
            : "";
          actions = `
          ${recallAction}
          ${moveActions}
          <button class="btn small ghost" type="button" data-action="noshow" data-ticket="${ticket.id}">Lewati Giliran</button>
          <button class="btn small ghost danger" type="button" data-action="void" data-ticket="${ticket.id}">Batalkan Tiket</button>
        `;
        }

        return `
        <article class="ticket-card ${current || isIntro ? "is-current" : ""} ${isDeferred ? "is-deferred" : ""}" data-ticket="${ticket.id}">
          <div class="ticket-top">
            <div class="ticket-ident">
              <span class="ticket-number">${padNumber(ticket.number)}</span>
              <span class="ticket-label">${escapeHtml(ticket.label)}</span>
              <span class="ticket-state">${escapeHtml(stateLabel)}</span>
              ${deferredBadge}
            </div>
            <div class="ticket-actions">${actions}</div>
          </div>
          <div class="slots">${slots}</div>
        </article>
      `;
      })
      .join("");
  }
  if (html !== lastQueueHtml) {
    lastQueueHtml = html;
    els.queueList.innerHTML = html;
  }
  renderQueueUndoBar(state);
}

function formatClockTime(iso) {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString("id-ID", {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

const RECAP_SONG_STATUS = {
  done: { text: "Selesai", cls: "is-done" },
  playing: { text: "Diputar", cls: "is-playing" },
  waiting: { text: "Menunggu", cls: "is-waiting" },
  skipped: { text: "Dilewati", cls: "is-muted" },
  no_show: { text: "Tidak Hadir", cls: "is-muted" },
  void: { text: "Dibatalkan", cls: "is-danger" },
  failed: { text: "Gagal", cls: "is-danger" },
};

function getRecapGroups(state) {
  return Array.isArray(state?.tableRecap) ? state.tableRecap : [];
}

function formatRecapGuestTag(group) {
  const cycle = Math.max(1, Number(group?.cycle) || 1);
  if (group?.closed) {
    const closedTime = formatClockTime(group.closedAt);
    return closedTime ? `Tamu #${cycle} · Ditutup ${closedTime}` : `Tamu #${cycle} · Ditutup`;
  }
  return cycle > 1 ? `Tamu #${cycle}` : "";
}

function getFilteredRecapGroups(state) {
  const groups = getRecapGroups(state);
  return groups.filter((g) => {
    if (selectedRecapScope === "open" && g.closed) return false;
    if (selectedRecapScope === "closed" && !g.closed) return false;
    if (selectedRecapTable && g.label !== selectedRecapTable) return false;
    return true;
  });
}

function recapFileSlug(dateLabel, tableLabel = "") {
  const datePart = String(dateLabel || new Date().toISOString().slice(0, 10))
    .replace(/[^0-9A-Za-z_-]+/g, "-");
  const tablePart = String(tableLabel || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return tablePart ? `rekap-karist-${datePart}-${tablePart}` : `rekap-karist-${datePart}`;
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function buildRecapCsv(groups, dateLabel) {
  const rows = [
    ["Tanggal", "Meja", "Sesi Tamu", "Status Meja", "No Tiket", "Urutan", "Judul Lagu", "Durasi", "Status Lagu", "Waktu"],
  ];
  for (const group of groups) {
    const cycleLabel = `Tamu #${Math.max(1, Number(group.cycle) || 1)}`;
    const closedTime = formatClockTime(group.closedAt);
    const tableStatus = group.closed
      ? closedTime ? `Ditutup ${closedTime}` : "Ditutup"
      : "Aktif";
    if (!group.songs.length) {
      rows.push([dateLabel || "", group.label, cycleLabel, tableStatus, "", "", "", "", "", ""]);
      continue;
    }
    group.songs.forEach((song, idx) => {
      const st = RECAP_SONG_STATUS[song.status]?.text || song.status;
      rows.push([
        dateLabel || "",
        group.label,
        cycleLabel,
        tableStatus,
        padNumber(song.ticketNumber),
        String(idx + 1),
        song.title,
        song.duration ? formatDuration(song.duration) : "",
        st,
        formatClockTime(song.at) || "",
      ]);
    });
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

function buildRecapPrintHtml(groups, dateLabel) {
  const totalPlayed = groups.reduce((acc, g) => acc + (Number(g.playedCount) || 0), 0);
  const totalSkipped = groups.reduce((acc, g) => acc + (Number(g.skippedCount) || 0), 0);
  const totalTickets = groups.reduce((acc, g) => acc + (Number(g.ticketCount) || 0), 0);
  const sections = groups
    .map((group) => {
      const guestTag = formatRecapGuestTag(group);
      const rows = group.songs.length
        ? group.songs
            .map((song, idx) => {
              const st = RECAP_SONG_STATUS[song.status]?.text || song.status;
              const time = formatClockTime(song.at) || "-";
              const dur = song.duration ? formatDuration(song.duration) : "-";
              return `
                <tr>
                  <td class="num">${idx + 1}</td>
                  <td class="mono">${escapeHtml(padNumber(song.ticketNumber))}</td>
                  <td>${escapeHtml(song.title)}</td>
                  <td class="mono">${escapeHtml(dur)}</td>
                  <td class="mono">${escapeHtml(time)}</td>
                  <td><span class="st">${escapeHtml(st)}</span></td>
                </tr>
              `;
            })
            .join("")
        : '<tr><td colspan="6" class="empty">Belum ada lagu pada sesi ini</td></tr>';
      return `
        <section class="table-block">
          <div class="table-head">
            <div>
              <h2>${escapeHtml(group.label)}${guestTag ? ` <span class="badge">${escapeHtml(guestTag)}</span>` : ""}</h2>
              <p>${group.ticketCount} tiket · ${group.playedCount} lagu selesai${group.skippedCount ? ` · ${group.skippedCount} batal/lewat` : ""}</p>
            </div>
          </div>
          <table>
            <thead>
              <tr>
                <th class="num">#</th>
                <th>Tiket</th>
                <th>Judul Lagu</th>
                <th>Durasi</th>
                <th>Waktu</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
        </section>
      `;
    })
    .join("");

  return `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Rekap Karaoke Karist${dateLabel ? ` (${escapeHtml(dateLabel)})` : ""}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 28px;
      font-family: "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #111827;
      background: #ffffff;
      line-height: 1.4;
    }
    .doc-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      padding-bottom: 14px;
      border-bottom: 2px solid #111827;
      margin-bottom: 18px;
    }
    .doc-head h1 { margin: 0; font-size: 22px; }
    .doc-head p { margin: 4px 0 0; color: #4b5563; font-size: 13px; }
    .kpis {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 10px;
      margin-bottom: 20px;
    }
    .kpi {
      border: 1px solid #d1d5db;
      border-radius: 8px;
      padding: 10px 12px;
      background: #f9fafb;
    }
    .kpi span { display: block; font-size: 11px; color: #4b5563; text-transform: uppercase; letter-spacing: 0.04em; }
    .kpi strong { display: block; margin-top: 2px; font-size: 18px; font-variant-numeric: tabular-nums; }
    .table-block {
      margin-bottom: 20px;
      border: 1px solid #d1d5db;
      border-radius: 8px;
      overflow: hidden;
      break-inside: avoid;
    }
    .table-head {
      padding: 10px 14px;
      background: #f3f4f6;
      border-bottom: 1px solid #d1d5db;
    }
    .table-head h2 { margin: 0; font-size: 15px; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .table-head p { margin: 2px 0 0; font-size: 12px; color: #4b5563; }
    .badge {
      display: inline-block;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      background: #e5e7eb;
      color: #1f2937;
    }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { padding: 7px 10px; border-top: 1px solid #e5e7eb; text-align: left; vertical-align: top; }
    thead th { border-top: 0; background: #ffffff; color: #374151; font-weight: 700; border-bottom: 1px solid #d1d5db; }
    .num { width: 32px; text-align: center; font-variant-numeric: tabular-nums; }
    .mono { font-variant-numeric: tabular-nums; white-space: nowrap; }
    .st { font-weight: 600; white-space: nowrap; }
    .empty { color: #6b7280; text-align: center; padding: 12px; }
    .doc-foot { margin-top: 16px; font-size: 11px; color: #6b7280; text-align: right; }
    @media print {
      body { padding: 12px; }
      @page { margin: 12mm; }
    }
  </style>
</head>
<body>
  <header class="doc-head">
    <div>
      <h1>Karist - Rekap Karaoke Per Meja</h1>
      <p>${dateLabel ? `Tanggal sesi: ${escapeHtml(dateLabel)}` : "Sesi saat ini"}</p>
    </div>
    <p>Dicetak: ${escapeHtml(new Date().toLocaleString("id-ID"))}</p>
  </header>
  <div class="kpis">
    <div class="kpi"><span>Sesi Meja</span><strong>${groups.length}</strong></div>
    <div class="kpi"><span>Total Tiket</span><strong>${totalTickets}</strong></div>
    <div class="kpi"><span>Lagu Selesai</span><strong>${totalPlayed}</strong></div>
    <div class="kpi"><span>Batal / Lewat</span><strong>${totalSkipped}</strong></div>
  </div>
  ${sections}
  <footer class="doc-foot">Laporan otomatis dari Karist Operator</footer>
</body>
</html>`;
}

function printRecapGroups(groups, dateLabel) {
  let frame = document.querySelector("#recap-print-frame");
  if (!frame) {
    frame = document.createElement("iframe");
    frame.id = "recap-print-frame";
    frame.setAttribute("aria-hidden", "true");
    frame.style.position = "fixed";
    frame.style.right = "0";
    frame.style.bottom = "0";
    frame.style.width = "0";
    frame.style.height = "0";
    frame.style.border = "0";
    document.body.appendChild(frame);
  }
  const doc = frame.contentDocument || frame.contentWindow?.document;
  if (!doc) return false;
  doc.open();
  doc.write(buildRecapPrintHtml(groups, dateLabel));
  doc.close();
  setTimeout(() => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      // Browser mungkin membatasi cetak iframe di beberapa webview.
    }
  }, 150);
  return true;
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapCanvasText(ctx, text, maxWidth, maxLines = 2) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines = [];
  let current = "";
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
      continue;
    }
    if (current) lines.push(current);
    if (lines.length === maxLines - 1) {
      let tail = current ? words.slice(i).join(" ") : word;
      while (tail.length > 1 && ctx.measureText(`${tail}...`).width > maxWidth) {
        tail = tail.slice(0, -1);
      }
      lines.push(tail.length < (current ? words.slice(i).join(" ").length : word.length) ? `${tail}...` : tail);
      return lines;
    }
    current = word;
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function getRecapCanvasStatusColor(status) {
  if (status === "done") return "#166534";
  if (status === "playing") return "#3d5c00";
  if (status === "waiting") return "#525c6a";
  if (status === "void" || status === "failed") return "#c62828";
  return "#64748b";
}

function renderRecapPngBlob(groups, dateLabel) {
  const MAX_SONGS = 60;
  const W = 880;
  const PAD = 32;
  const CARD_W = W - PAD * 2;
  const SCALE = 2;
  const FONT = '"Plus Jakarta Sans", "Segoe UI", system-ui, -apple-system, sans-serif';
  const MONO = '"JetBrains Mono", ui-monospace, Consolas, monospace';

  const measureCanvas = document.createElement("canvas");
  const mctx = measureCanvas.getContext("2d");
  if (!mctx) return Promise.reject(new Error("Canvas tidak tersedia."));

  let renderedSongs = 0;
  let omittedSongs = 0;
  const layout = [];
  let cursorY = 128 + 24;

  for (const group of groups) {
    const guestTag = formatRecapGuestTag(group);
    const cardHeadH = 68;
    const rows = [];
    if (group.songs.length === 0) {
      rows.push({ empty: true, h: 48 });
    } else {
      for (let idx = 0; idx < group.songs.length; idx += 1) {
        if (renderedSongs >= MAX_SONGS) {
          omittedSongs += group.songs.length - idx;
          break;
        }
        const song = group.songs[idx];
        mctx.font = `500 15px ${FONT}`;
        const lines = wrapCanvasText(mctx, song.title, CARD_W - 196, 2);
        const h = lines.length > 1 ? 68 : 52;
        rows.push({ empty: false, idx: idx + 1, song, lines, h });
        renderedSongs += 1;
      }
    }
    const cardH = cardHeadH + rows.reduce((acc, r) => acc + r.h, 0);
    layout.push({ group, guestTag, y: cursorY, h: cardH, headH: cardHeadH, rows });
    cursorY += cardH + 16;
    if (renderedSongs >= MAX_SONGS && omittedSongs > 0) {
      for (let gi = groups.indexOf(group) + 1; gi < groups.length; gi += 1) {
        omittedSongs += groups[gi].songs.length;
      }
      break;
    }
  }

  const noticeH = omittedSongs > 0 ? 44 : 0;
  const footerH = 52;
  const H = Math.min(8192, cursorY + noticeH + footerH);

  const canvas = document.createElement("canvas");
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.scale(SCALE, SCALE);

  // Latar netral platinum agar bersih saat dibagikan ke WhatsApp
  ctx.fillStyle = "#f3f5f8";
  ctx.fillRect(0, 0, W, H);

  // Header obsidian tenang dengan garis aksen lime Karist
  ctx.fillStyle = "#0b0e12";
  ctx.fillRect(0, 0, W, 128);
  ctx.fillStyle = "#c8f526";
  drawRoundedRect(ctx, PAD, 28, 4, 72, 2);
  ctx.fill();

  const totalPlayed = groups.reduce((acc, g) => acc + (Number(g.playedCount) || 0), 0);
  const totalSkipped = groups.reduce((acc, g) => acc + (Number(g.skippedCount) || 0), 0);
  ctx.textBaseline = "top";
  ctx.fillStyle = "#c8f526";
  ctx.font = `600 13px ${FONT}`;
  ctx.fillText("Karist · Rekap meja", PAD + 20, 28);

  ctx.fillStyle = "#f3f6fa";
  ctx.font = `600 28px ${FONT}`;
  ctx.fillText(
    groups.length === 1 ? groups[0].label : `Ringkasan ${groups.length} sesi meja`,
    PAD + 20,
    48,
  );

  ctx.fillStyle = "#9fa9b8";
  ctx.font = `400 14px ${MONO}`;
  const subParts = [
    dateLabel || null,
    `${totalPlayed} selesai`,
    totalSkipped ? `${totalSkipped} batal/lewat` : null,
  ].filter(Boolean);
  ctx.fillText(subParts.join(" · "), PAD + 20, 86);

  // Blok buku catatan per meja
  for (const item of layout) {
    const { group, guestTag, y, h, headH, rows } = item;
    ctx.save();
    drawRoundedRect(ctx, PAD, y, CARD_W, h, 14);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = group.closed ? "#cbd5e1" : "#dde3ec";
    ctx.stroke();
    ctx.clip();

    ctx.fillStyle = group.closed ? "#f8fafc" : "#f4f6f9";
    ctx.fillRect(PAD, y, CARD_W, headH);
    ctx.fillStyle = "#e2e7ef";
    ctx.fillRect(PAD, y + headH - 1, CARD_W, 1);

    ctx.fillStyle = "#0f1216";
    ctx.font = `600 18px ${FONT}`;
    ctx.fillText(group.label, PAD + 20, y + 14);
    const nameW = ctx.measureText(group.label).width;

    if (guestTag) {
      ctx.font = `500 13px ${FONT}`;
      ctx.fillStyle = "#525c6a";
      ctx.fillText(`· ${guestTag}`, PAD + 20 + nameW + 10, y + 18);
    }

    const lastTime = formatClockTime(group.lastAt);
    const statParts = [
      `${group.playedCount} selesai`,
      group.activeCount > 0 ? `${group.activeCount} aktif` : null,
      group.skippedCount > 0 ? `${group.skippedCount} batal/lewat` : null,
      `${group.ticketCount} tiket`,
      lastTime ? `terakhir ${lastTime}` : null,
    ].filter(Boolean);
    ctx.fillStyle = "#525c6a";
    ctx.font = `400 13px ${MONO}`;
    ctx.fillText(statParts.join(" · "), PAD + 20, y + 40);

    let ry = y + headH;
    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (i > 0) {
        ctx.fillStyle = "#e2e7ef";
        ctx.fillRect(PAD + 20, ry, CARD_W - 40, 1);
      }
      if (row.empty) {
        ctx.fillStyle = "#525c6a";
        ctx.font = `400 14px ${FONT}`;
        ctx.fillText("Belum ada lagu pada sesi meja ini", PAD + 20, ry + 16);
        ry += row.h;
        continue;
      }

      // Nomor urut monospace tanpa kotak
      ctx.fillStyle = "#7a8596";
      ctx.font = `500 13px ${MONO}`;
      const numStr = String(row.idx).padStart(2, "0");
      ctx.fillText(numStr, PAD + 20, ry + 13);

      // Judul lagu & metadata monospace
      ctx.fillStyle = "#0f1216";
      ctx.font = `500 15px ${FONT}`;
      row.lines.forEach((ln, li) => {
        ctx.fillText(ln, PAD + 52, ry + 11 + li * 18);
      });

      const metaLineY = ry + 11 + row.lines.length * 18 + 2;
      const meta = [
        `#${padNumber(row.song.ticketNumber)}`,
        formatClockTime(row.song.at) || null,
        row.song.duration ? formatDuration(row.song.duration) : null,
      ]
        .filter(Boolean)
        .join(" · ");
      ctx.fillStyle = "#525c6a";
      ctx.font = `400 12px ${MONO}`;
      ctx.fillText(meta, PAD + 52, metaLineY);

      // Status teks + titik 6px tanpa kapsul
      const stInfo = RECAP_SONG_STATUS[row.song.status] || { text: row.song.status };
      const stColor = getRecapCanvasStatusColor(row.song.status);
      ctx.font = `500 13px ${FONT}`;
      const stW = ctx.measureText(stInfo.text).width;
      const stX = PAD + CARD_W - 20 - stW;
      const dotY = ry + Math.round(row.h / 2);
      ctx.fillStyle = stColor;
      ctx.beginPath();
      ctx.arc(stX - 10, dotY, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.textBaseline = "middle";
      ctx.fillText(stInfo.text, stX, dotY);
      ctx.textBaseline = "top";

      ry += row.h;
    }

    ctx.restore();
  }

  if (omittedSongs > 0) {
    ctx.fillStyle = "#525c6a";
    ctx.font = `500 13px ${FONT}`;
    ctx.fillText(
      `+ ${omittedSongs} lagu lainnya tidak ditampilkan di gambar. Gunakan Excel (CSV) atau Cetak / PDF untuk daftar penuh.`,
      PAD,
      cursorY + 8,
    );
  }

  ctx.fillStyle = "#525c6a";
  ctx.font = `400 12px ${MONO}`;
  ctx.fillText(`Karist Operator · ${new Date().toLocaleString("id-ID")}`, PAD, H - 32);

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error("Gagal membuat gambar rekap."));
      },
      "image/png",
    );
  });
}

function formatRecapText(groups, dateLabel) {
  const lines = [`Rekap Karaoke${dateLabel ? ` (${dateLabel})` : ""}`];
  for (const group of groups) {
    const guestTag = formatRecapGuestTag(group);
    lines.push("");
    lines.push(
      `${group.label}${guestTag ? ` [${guestTag}]` : ""} - ${group.playedCount} lagu selesai (${group.ticketCount} tiket)`,
    );
    group.songs.forEach((song, idx) => {
      const st = RECAP_SONG_STATUS[song.status]?.text || song.status;
      const time = formatClockTime(song.at);
      const detail = time ? `${st}, ${time}` : st;
      lines.push(`${idx + 1}. ${song.title} (${detail})`);
    });
  }
  return lines.join("\n");
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback untuk akses HTTP LAN di tablet.
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.left = "-9999px";
  ta.style.top = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function setRecapExportMenuOpen(open, { restoreFocus = false } = {}) {
  if (!els.recapExportMenu || !els.recapExportTrigger) return;
  const next = Boolean(open);
  els.recapExportMenu.hidden = !next;
  els.recapExportTrigger.setAttribute("aria-expanded", String(next));
  if (!next && restoreFocus) {
    els.recapExportTrigger.focus();
  }
}

function formatRecapInlineStats(group) {
  const parts = [];
  parts.push(`<span class="recap-stat-done">${group.playedCount} selesai</span>`);
  if (group.activeCount > 0) parts.push(`<span>${group.activeCount} aktif</span>`);
  if (group.skippedCount > 0) parts.push(`<span>${group.skippedCount} batal/lewat</span>`);
  parts.push(`<span>${group.ticketCount} tiket</span>`);
  const lastTime = formatClockTime(group.lastAt);
  if (lastTime) parts.push(`<span>terakhir ${escapeHtml(lastTime)}</span>`);
  return parts.join('<span class="recap-stat-sep" aria-hidden="true">·</span>');
}

function renderRecapCardHtml(group) {
  const guestTag = formatRecapGuestTag(group);
  const hasActive = group.activeCount > 0;
  const songsHtml = group.songs.length
    ? group.songs
        .map((song, idx) => {
          const st = RECAP_SONG_STATUS[song.status] || { text: song.status, cls: "is-muted" };
          const time = formatClockTime(song.at);
          const dur = song.duration ? formatDuration(song.duration) : "";
          const meta = [`#${padNumber(song.ticketNumber)}`, time || null, dur || null]
            .filter(Boolean)
            .join(" · ");
          const replayBtn =
            !group.closed && song.videoId
              ? `<button class="recap-link-btn recap-replay-btn" type="button" data-replay-video="${escapeHtml(song.videoId)}" data-replay-label="${escapeHtml(group.label)}" data-replay-title="${escapeHtml(song.title)}" data-replay-status="${escapeHtml(song.status)}" title="Putar ulang ${escapeHtml(song.title)} untuk ${escapeHtml(group.label)}">Putar Lagi</button>`
              : "";
          return `
            <li class="recap-song-row">
              <span class="recap-song-num">${String(idx + 1).padStart(2, "0")}</span>
              <div class="recap-song-main">
                <span class="recap-song-title">${escapeHtml(song.title)}</span>
                <span class="recap-song-meta">${escapeHtml(meta)}</span>
              </div>
              <div class="recap-song-end">
                <span class="recap-status ${st.cls}">
                  <span class="recap-status-dot" aria-hidden="true"></span>
                  <span>${escapeHtml(st.text)}</span>
                </span>
                ${replayBtn}
              </div>
            </li>
          `;
        })
        .join("")
    : '<li class="recap-song-empty">Belum ada lagu pada sesi meja ini</li>';

  const closeBtnHtml = group.closed
    ? ""
    : `<button
        class="btn small surface recap-close-btn"
        type="button"
        data-close-recap-table="${escapeHtml(group.label)}"
        ${hasActive ? 'disabled title="Selesaikan atau batalkan antrian aktif di meja ini terlebih dahulu"' : `title="Tutup sesi tamu ${escapeHtml(group.label)} dan mulai pencatatan baru"`}
      >Tutup Meja</button>`;

  return `
    <article class="recap-card${group.closed ? " is-closed" : ""}">
      <header class="recap-card-head">
        <div class="recap-card-ident">
          <div class="recap-table-row-head">
            <h3 class="recap-table-name">${escapeHtml(group.label)}</h3>
            ${guestTag ? `<span class="recap-guest-tag${group.closed ? " is-closed" : ""}">${escapeHtml(guestTag)}</span>` : ""}
          </div>
          <div class="recap-table-stats">${formatRecapInlineStats(group)}</div>
        </div>
        <div class="recap-card-actions">
          <button
            class="recap-link-btn"
            type="button"
            data-copy-recap-id="${escapeHtml(group.id)}"
            title="Salin rekap teks ${escapeHtml(group.label)}"
          >Salin</button>
          <button
            class="recap-link-btn"
            type="button"
            data-png-recap-id="${escapeHtml(group.id)}"
            title="Unduh kartu PNG ${escapeHtml(group.label)}"
          >PNG</button>
          ${closeBtnHtml}
        </div>
      </header>
      <ol class="recap-song-list">${songsHtml}</ol>
    </article>
  `;
}

function renderRecapTableHtml(visible) {
  const rowsHtml = visible
    .map((group) => {
      const guestTag = formatRecapGuestTag(group);
      const lastTime = formatClockTime(group.lastAt) || "-";
      const hasActive = group.activeCount > 0;
      const otherCounts = [
        group.activeCount > 0 ? `${group.activeCount} aktif` : null,
        group.skippedCount > 0 ? `${group.skippedCount} batal/lewat` : null,
      ]
        .filter(Boolean)
        .join(" · ") || "-";
      const closeBtn = group.closed
        ? ""
        : `<button
            class="btn small surface recap-close-btn"
            type="button"
            data-close-recap-table="${escapeHtml(group.label)}"
            ${hasActive ? 'disabled title="Selesaikan antrian aktif dulu"' : ""}
          >Tutup Meja</button>`;
      return `
        <tr class="${group.closed ? "is-closed" : ""}">
          <td class="recap-td-table">
            <div class="recap-table-cell-name">
              <strong>${escapeHtml(group.label)}</strong>
              ${guestTag ? `<span class="recap-guest-tag${group.closed ? " is-closed" : ""}">${escapeHtml(guestTag)}</span>` : ""}
            </div>
            <div class="recap-mobile-stats">${formatRecapInlineStats(group)}</div>
          </td>
          <td class="recap-num recap-td-detail">${group.ticketCount}</td>
          <td class="recap-num recap-td-detail recap-stat-done">${group.playedCount}</td>
          <td class="recap-num recap-td-detail recap-muted-cell">${escapeHtml(otherCounts)}</td>
          <td class="recap-num recap-td-detail recap-muted-cell">${escapeHtml(lastTime)}</td>
          <td class="recap-td-actions">
            <div class="recap-table-actions">
              <button class="recap-link-btn" type="button" data-inspect-recap-table="${escapeHtml(group.label)}" data-inspect-recap-scope="${group.closed ? "closed" : "open"}">Detail</button>
              <button class="recap-link-btn" type="button" data-png-recap-id="${escapeHtml(group.id)}">PNG</button>
              ${closeBtn}
            </div>
          </td>
        </tr>
      `;
    })
    .join("");

  return `
    <div class="recap-table-wrap">
      <table class="recap-table">
        <thead>
          <tr>
            <th>Meja</th>
            <th class="recap-num">Tiket</th>
            <th class="recap-num">Selesai</th>
            <th class="recap-num">Status lain</th>
            <th class="recap-num">Terakhir</th>
            <th class="recap-col-actions">Aksi</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
    </div>
  `;
}

function renderHistory(state) {
  if (els.workspace?.dataset.tab && els.workspace.dataset.tab !== "history") {
    historyDirty = true;
    return;
  }
  historyDirty = false;
  const groups = getRecapGroups(state);
  const openCount = groups.filter((g) => !g.closed).length;
  const closedCount = groups.length - openCount;
  const totalPlayed = groups.reduce((acc, g) => acc + (Number(g.playedCount) || 0), 0);
  const totalActive = groups.reduce((acc, g) => acc + (Number(g.activeCount) || 0), 0);

  if (els.recapSummary) {
    if (!groups.length) {
      els.recapSummary.textContent = "Belum ada lagu tercatat pada sesi ini";
    } else {
      const dateText = state.session?.date ? `Sesi ${state.session.date}` : "Sesi saat ini";
      els.recapSummary.textContent = `${dateText} · ${groups.length} catatan meja`;
    }
  }

  if (els.recapMetrics) {
    if (!groups.length) {
      els.recapMetrics.hidden = true;
      if (lastRecapMetricsHtml !== "") {
        lastRecapMetricsHtml = "";
        els.recapMetrics.innerHTML = "";
      }
    } else {
      els.recapMetrics.hidden = false;
      const cells = [
        `<div class="recap-metric"><strong class="recap-metric-val is-accent">${totalPlayed}</strong><span class="recap-metric-label">Lagu selesai</span></div>`,
        `<div class="recap-metric"><strong class="recap-metric-val">${openCount}</strong><span class="recap-metric-label">Meja aktif</span></div>`,
      ];
      if (totalActive > 0) {
        cells.push(`<div class="recap-metric"><strong class="recap-metric-val">${totalActive}</strong><span class="recap-metric-label">Sedang antre</span></div>`);
      }
      if (closedCount > 0) {
        cells.push(`<div class="recap-metric"><strong class="recap-metric-val">${closedCount}</strong><span class="recap-metric-label">Sesi ditutup</span></div>`);
      }
      const metricsHtml = cells.join("");
      if (metricsHtml !== lastRecapMetricsHtml) {
        lastRecapMetricsHtml = metricsHtml;
        els.recapMetrics.innerHTML = metricsHtml;
      }
    }
  }

  if (els.recapHeadActions) {
    els.recapHeadActions.hidden = groups.length === 0;
  }
  if (!groups.length) {
    setRecapExportMenuOpen(false);
  }
  for (const btn of document.querySelectorAll("[data-recap-view]")) {
    const isActive = btn.dataset.recapView === recapViewMode;
    btn.classList.toggle("is-active", isActive);
    btn.setAttribute("aria-pressed", String(isActive));
  }

  if (closedCount === 0 && selectedRecapScope !== "all") {
    selectedRecapScope = "all";
  }
  if (selectedRecapTable && !groups.some((g) => g.label === selectedRecapTable)) {
    selectedRecapTable = "";
  }

  const uniqueTables = [];
  const tableCounts = new Map();
  for (const g of groups) {
    if (selectedRecapScope === "open" && g.closed) continue;
    if (selectedRecapScope === "closed" && !g.closed) continue;
    if (!tableCounts.has(g.label)) {
      uniqueTables.push(g.label);
      tableCounts.set(g.label, 0);
    }
    tableCounts.set(g.label, tableCounts.get(g.label) + (g.playedCount || g.totalSongs || 0));
  }
  uniqueTables.sort((a, b) => a.localeCompare(b, "id", { numeric: true, sensitivity: "base" }));

  if (els.recapFilterBar) {
    const showScope = closedCount > 0;
    const showTables = uniqueTables.length >= 2;
    if (!showScope && !showTables) {
      els.recapFilterBar.hidden = true;
      if (lastRecapFilterHtml !== "") {
        lastRecapFilterHtml = "";
        els.recapFilterBar.innerHTML = "";
      }
    } else {
      els.recapFilterBar.hidden = false;
      const scopeHtml = showScope
        ? `<div class="recap-scope-tabs" role="group" aria-label="Status sesi meja">${[
            ["all", "Semua", groups.length],
            ["open", "Aktif", openCount],
            ["closed", "Ditutup", closedCount],
          ]
            .map(([scope, label, num]) => {
              const active = selectedRecapScope === scope;
              return `<button class="recap-scope-tab ${active ? "is-active" : ""}" type="button" data-recap-scope="${scope}" aria-pressed="${active}"><span>${escapeHtml(label)}</span><span class="recap-tab-num">${num}</span></button>`;
            })
            .join("")}</div>`
        : "";
      const tableHtml = showTables
        ? `<div class="recap-table-chips" role="group" aria-label="Pilih meja">${[
            `<button class="recap-table-chip ${selectedRecapTable === "" ? "is-active" : ""}" type="button" data-recap-table="" aria-pressed="${selectedRecapTable === ""}">Semua meja</button>`,
            ...uniqueTables.map((label) => {
              const active = selectedRecapTable === label;
              return `<button class="recap-table-chip ${active ? "is-active" : ""}" type="button" data-recap-table="${escapeHtml(label)}" aria-pressed="${active}"><span>${escapeHtml(label)}</span><span class="recap-chip-num">${tableCounts.get(label)}</span></button>`;
            }),
          ].join("")}</div>`
        : "";
      const filterHtml = `${scopeHtml}${tableHtml}`;
      if (filterHtml !== lastRecapFilterHtml) {
        lastRecapFilterHtml = filterHtml;
        els.recapFilterBar.innerHTML = filterHtml;
      }
    }
  }

  const visible = getFilteredRecapGroups(state);

  let html = "";
  if (!groups.length) {
    html = `
      <div class="empty-card">
        <strong>Belum ada lagu tercatat</strong>
        Lagu yang masuk antrian akan otomatis muncul per meja di sini
      </div>
    `;
  } else if (!visible.length) {
    html = `
      <div class="empty-card">
        <strong>Tidak ada catatan pada filter ini</strong>
        Pilih Semua meja untuk melihat seluruh sesi
      </div>
    `;
  } else if (recapViewMode === "table") {
    html = renderRecapTableHtml(visible);
  } else {
    const openGroups = visible.filter((g) => !g.closed);
    const closedGroups = visible.filter((g) => g.closed);
    const openHtml = openGroups.map(renderRecapCardHtml).join("");
    const closedHtml = closedGroups.map(renderRecapCardHtml).join("");
    const dividerHtml =
      openGroups.length > 0 && closedGroups.length > 0
        ? '<div class="recap-section-divider"><span>Sesi tamu sudah ditutup</span></div>'
        : "";
    html = `${openHtml}${dividerHtml}${closedHtml}`;
  }

  if (html === lastHistoryHtml) return;
  lastHistoryHtml = html;
  els.historyList.innerHTML = html;
}

if (els.recapExportTrigger && els.recapExportMenu) {
  els.recapExportTrigger.addEventListener("click", (event) => {
    event.stopPropagation();
    const isOpen = !els.recapExportMenu.hidden;
    setRecapExportMenuOpen(!isOpen);
  });
  document.addEventListener("click", (event) => {
    if (els.recapExportMenu.hidden) return;
    if (!event.target.closest(".recap-export-wrap")) {
      setRecapExportMenuOpen(false);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !els.recapExportMenu.hidden) {
      setRecapExportMenuOpen(false, { restoreFocus: true });
    }
  });
}

for (const btn of document.querySelectorAll("[data-recap-view]")) {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.recapView;
    if (mode !== "cards" && mode !== "table") return;
    if (recapViewMode === mode) return;
    recapViewMode = mode;
    lastHistoryHtml = "";
    if (latest) renderHistory(latest);
  });
}

if (els.recapFilterBar) {
  els.recapFilterBar.addEventListener("click", (event) => {
    const scopeBtn = event.target.closest("[data-recap-scope]");
    if (scopeBtn && latest) {
      selectedRecapScope = scopeBtn.dataset.recapScope || "all";
      lastHistoryHtml = "";
      renderHistory(latest);
      return;
    }
    const btn = event.target.closest("[data-recap-table]");
    if (!btn || !latest) return;
    selectedRecapTable = btn.dataset.recapTable || "";
    lastHistoryHtml = "";
    renderHistory(latest);
  });
}

if (els.recapExportCsv) {
  els.recapExportCsv.addEventListener("click", () => {
    setRecapExportMenuOpen(false);
    if (!latest) return;
    const target = getFilteredRecapGroups(latest);
    if (!target.length) return;
    const dateLabel = latest.session?.date || "";
    const csv = buildRecapCsv(target, dateLabel);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    triggerBlobDownload(blob, `${recapFileSlug(dateLabel, selectedRecapTable)}.csv`);
    toast("File Excel (CSV) diunduh.");
  });
}

if (els.recapExportPrint) {
  els.recapExportPrint.addEventListener("click", () => {
    setRecapExportMenuOpen(false);
    if (!latest) return;
    const target = getFilteredRecapGroups(latest);
    if (!target.length) return;
    const ok = printRecapGroups(target, latest.session?.date || "");
    if (!ok) toast("Gagal membuka dialog cetak.", { error: true });
  });
}

if (els.recapExportPng) {
  els.recapExportPng.addEventListener("click", async () => {
    setRecapExportMenuOpen(false);
    if (!latest) return;
    const target = getFilteredRecapGroups(latest);
    if (!target.length) return;
    const dateLabel = latest.session?.date || "";
    els.recapExportTrigger && (els.recapExportTrigger.disabled = true);
    try {
      const blob = await renderRecapPngBlob(target, dateLabel);
      triggerBlobDownload(blob, `${recapFileSlug(dateLabel, selectedRecapTable)}.png`);
      toast("Kartu PNG rekap diunduh.");
    } catch (error) {
      toast(error?.message || "Gagal membuat kartu PNG.", { error: true });
    } finally {
      els.recapExportTrigger && (els.recapExportTrigger.disabled = false);
    }
  });
}

if (els.recapCopyAll) {
  els.recapCopyAll.addEventListener("click", async () => {
    setRecapExportMenuOpen(false);
    if (!latest) return;
    const target = getFilteredRecapGroups(latest);
    if (!target.length) return;
    const text = formatRecapText(target, latest.session?.date || "");
    const ok = await copyTextToClipboard(text);
    toast(
      ok
        ? selectedRecapTable
          ? `Rekap ${selectedRecapTable} disalin.`
          : "Rekap semua meja disalin."
        : "Gagal menyalin rekap.",
      { error: !ok },
    );
  });
}

if (els.historyList) {
  els.historyList.addEventListener("click", async (event) => {
    const inspectBtn = event.target.closest("[data-inspect-recap-table]");
    if (inspectBtn && latest) {
      selectedRecapTable = inspectBtn.dataset.inspectRecapTable || "";
      const scope = inspectBtn.dataset.inspectRecapScope;
      if (scope === "open" || scope === "closed") selectedRecapScope = scope;
      recapViewMode = "cards";
      lastHistoryHtml = "";
      renderHistory(latest);
      return;
    }

    const replayBtn = event.target.closest("[data-replay-video]");
    if (replayBtn && latest) {
      const videoId = replayBtn.dataset.replayVideo || "";
      const label = replayBtn.dataset.replayLabel || "";
      const title = replayBtn.dataset.replayTitle || "lagu ini";
      const status = replayBtn.dataset.replayStatus || "";
      if (!videoId || !label) return;
      const isPriority = status === "failed" || status === "skipped";
      const ok = await openConfirm({
        title: "Putar ulang lagu ini?",
        message: isPriority
          ? `"${title}" untuk ${label} akan masuk ke antrian paling depan.`
          : `"${title}" akan masuk lagi ke antrian untuk ${label}.`,
        confirmLabel: "Ya, Putar Lagi",
        cancelLabel: "Batal",
      });
      if (!ok) return;
      replayBtn.disabled = true;
      try {
        await post("/api/tickets", { label, songs: [videoId], priority: isPriority });
        toast(
          isPriority
            ? `${label}: lagu masuk ke antrian paling depan`
            : `${label}: lagu masuk kembali ke antrian`,
        );
        activateTab("queue");
      } catch (error) {
        toast(error?.message || "Gagal memasukkan ulang lagu.", true);
      } finally {
        if (replayBtn.isConnected) replayBtn.disabled = false;
      }
      return;
    }

    const closeBtn = event.target.closest("[data-close-recap-table]");
    if (closeBtn && latest) {
      const label = closeBtn.dataset.closeRecapTable || "";
      if (!label || closeBtn.disabled) return;
      const ok = await openConfirm({
        title: `Tutup Sesi ${label}?`,
        message: `Catatan lagu tamu saat ini di ${label} akan dipisahkan ke arsip ditutup. Tiket baru untuk ${label} nanti otomatis masuk sebagai sesi tamu berikutnya.`,
        confirmLabel: "Ya, Tutup Meja",
        cancelLabel: "Batal",
      });
      if (!ok) return;
      closeBtn.disabled = true;
      try {
        await post("/api/recap/close-table", { label });
        toast(`Sesi tamu ${label} ditutup.`);
      } catch (error) {
        toast(error?.message || `Gagal menutup sesi ${label}.`, { error: true });
        closeBtn.disabled = false;
      }
      return;
    }

    const pngBtn = event.target.closest("[data-png-recap-id]");
    if (pngBtn && latest) {
      const id = pngBtn.dataset.pngRecapId || "";
      const group = getRecapGroups(latest).find((g) => g.id === id);
      if (!group) return;
      const dateLabel = latest.session?.date || "";
      pngBtn.disabled = true;
      try {
        const blob = await renderRecapPngBlob([group], dateLabel);
        const suffix = group.closed ? `${group.label}-tamu-${group.cycle}` : group.label;
        triggerBlobDownload(blob, `${recapFileSlug(dateLabel, suffix)}.png`);
        toast(`Kartu PNG ${group.label} diunduh.`);
      } catch (error) {
        toast(error?.message || "Gagal membuat kartu PNG.", { error: true });
      } finally {
        pngBtn.disabled = false;
      }
      return;
    }

    const btn = event.target.closest("[data-copy-recap-id]");
    if (!btn || !latest) return;
    const id = btn.dataset.copyRecapId || "";
    const group = getRecapGroups(latest).find((g) => g.id === id);
    if (!group) return;
    const text = formatRecapText([group], latest.session?.date || "");
    const ok = await copyTextToClipboard(text);
    toast(ok ? `Rekap ${group.label} disalin.` : "Gagal menyalin rekap.", { error: !ok });
  });
}

function renderEvents(state) {
  if (els.workspace?.dataset.tab && els.workspace.dataset.tab !== "events") {
    eventsDirty = true;
    return;
  }
  eventsDirty = false;
  const html = !state.events.length
    ? '<p class="muted">Belum ada aktivitas tercatat</p>'
    : state.events
        .slice(-16)
        .reverse()
        .map((event) => {
          const label = EVENT_LABEL[event.type] || event.type;
          const num = event.number ? padNumber(event.number) : "Sistem";
          const detail = event.title || event.error || event.message || event.label || "";
          const time = formatClockTime(event.at);
          return `
        <div class="log-row">
          <span class="log-num">${escapeHtml(num)}</span>
          <div class="log-main">
            <strong>${escapeHtml(label)}</strong>
            ${detail ? `<span class="log-sub" title="${escapeHtml(detail)}">${escapeHtml(detail)}</span>` : ""}
          </div>
          <span class="log-time">${escapeHtml(time)}</span>
        </div>
      `;
        })
        .join("");
  if (html === lastEventsHtml) return;
  lastEventsHtml = html;
  els.eventList.innerHTML = html;
}

function openReplace(ticketId, slotNo, { prefillQuery = "", autoSearch = false } = {}) {
  const ticket = latest?.queue.find((item) => item.id === ticketId)
    || latest?.history.find((item) => item.id === ticketId);
  if (!ticket) return;
  replaceTarget = { ticketId, slotNo };
  const isPlaying =
    latest?.current?.ticketId === ticketId && latest.current.slotNo === slotNo;
  const orderedSlots = [...(ticket.slots || [])].sort((a, b) => a.slotNo - b.slotNo);
  const displayNo = orderedSlots.findIndex((item) => item.slotNo === slotNo) + 1 || slotNo;
  els.replaceContext.textContent =
    `Tiket ${padNumber(ticket.number)} · ${ticket.label} · lagu ${displayNo}` +
    (isPlaying
      ? " · Sedang diputar. Lagu lama tetap jalan sampai pengganti siap, lalu langsung diganti tanpa pindah nomor antrian."
      : "");
  els.replaceUrl.value = prefillQuery || "";
  delete els.replaceUrl.dataset.videoId;
  els.replaceDialog.showModal();
  if (autoSearch) {
    openSearch("replace");
    return;
  }
  els.replaceUrl.focus();
}

function closeReplace() {
  replaceTarget = null;
  els.replaceDialog.close();
}

let confirmResolve = null;

function resolveConfirm(accepted) {
  const resolve = confirmResolve;
  confirmResolve = null;
  if (els.confirmDialog?.open) els.confirmDialog.close();
  if (resolve) resolve(Boolean(accepted));
}

function openConfirm({
  title = "Konfirmasi Tindakan",
  message = "",
  confirmLabel = "Ya, Lanjutkan",
  cancelLabel = "Batal",
  danger = false,
} = {}) {
  if (!els.confirmDialog) return Promise.resolve(false);
  if (confirmResolve) resolveConfirm(false);

  els.confirmDialog.classList.toggle("is-danger", Boolean(danger));
  if (els.confirmTitle) els.confirmTitle.textContent = title;
  if (els.confirmMessage) els.confirmMessage.textContent = message;
  if (els.confirmOk) els.confirmOk.textContent = confirmLabel;
  if (els.confirmCancel) els.confirmCancel.textContent = cancelLabel;

  return new Promise((resolve) => {
    confirmResolve = resolve;
    els.confirmDialog.showModal();
    if (danger) {
      els.confirmCancel?.focus();
    } else {
      els.confirmOk?.focus();
    }
  });
}

if (els.confirmDialog) {
  els.confirmOk?.addEventListener("click", () => resolveConfirm(true));
  els.confirmCancel?.addEventListener("click", () => resolveConfirm(false));
  els.confirmDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    resolveConfirm(false);
  });
  els.confirmDialog.addEventListener("click", (event) => {
    if (event.target === els.confirmDialog) resolveConfirm(false);
  });
}

function searchStatus(message, isError = false) {
  const status = document.createElement("p");
  status.className = `search-status${isError ? " is-error" : ""}`;
  status.textContent = message;
  return status;
}

function searchTargetLabel(target) {
  if (target === "replace") return "lagu pengganti";
  if (target === "bgm") return "musik latar";
  return target === "song2" ? "lagu 2" : "lagu 1";
}

function updateMirrorButton() {
  if (!els.searchMirrorToggle) return;
  els.searchMirrorToggle.setAttribute("aria-pressed", String(mirrorActive));
  els.searchMirrorToggle.classList.toggle("primary", mirrorActive);
  els.searchMirrorToggle.classList.toggle("ghost", !mirrorActive);
  els.searchMirrorToggle.innerHTML = mirrorActive
    ? `${ICONS.tv}<span>Tampil di TV</span>`
    : `${ICONS.tv}<span>Tampilkan di TV</span>`;
  if (els.searchMirrorStatus) {
    els.searchMirrorStatus.hidden = !mirrorActive;
    if (mirrorActive) {
      els.searchMirrorStatus.textContent = latest?.current
        ? "Hasil tampil di sisi layar TV tanpa menutup video"
        : "Hasil tampil di layar TV. Minta tamu sebutkan nomor video";
    }
  }
}

function getSearchScrollRatio() {
  const el = els.searchResults;
  if (!el) return 0;
  const maxScroll = el.scrollHeight - el.clientHeight;
  if (maxScroll <= 0) return 0;
  return Math.min(1, Math.max(0, el.scrollTop / maxScroll));
}

async function syncSearchMirror(overrides = {}, options = {}) {
  Object.assign(lastSearchState, overrides);
  if (!mirrorActive) return;
  const seq = ++mirrorSyncToken;
  const payload = options.light
    ? {
        active: true,
        clientId: mirrorClientId,
        seq,
        highlightedIndex: lastSearchState.highlightedIndex,
        scrollRatio: lastSearchState.scrollRatio,
      }
    : options.typing
      ? {
          active: true,
          clientId: mirrorClientId,
          seq,
          query: lastSearchState.query,
          pitch: lastSearchState.pitch,
          loading: lastSearchState.loading,
          error: lastSearchState.error,
        }
      : {
          active: true,
          clientId: mirrorClientId,
          seq,
          query: lastSearchState.query,
          pitch: lastSearchState.pitch,
          loading: lastSearchState.loading,
          error: lastSearchState.error,
          highlightedIndex: lastSearchState.highlightedIndex,
          scrollRatio: lastSearchState.scrollRatio,
          results: lastSearchState.results,
        };
  try {
    await post("/api/display/search", payload);
  } catch {
    if (seq !== mirrorSyncToken || !mirrorActive) return;
    mirrorActive = false;
    mirrorOwner = null;
    updateMirrorButton();
    toast("Gagal sinkron pencarian ke TV. Restart server lalu refresh halaman.", true);
  }
}

function hideSearchMirrorOnTv(owner = null) {
  if (owner && mirrorOwner !== owner) return;
  clearTimeout(highlightTimer);
  clearTimeout(scrollMirrorTimer);
  clearTimeout(typingMirrorTimer);
  mirrorOwner = null;
  if (!mirrorActive) return;
  mirrorActive = false;
  const seq = ++mirrorSyncToken;
  updateMirrorButton();
  void post("/api/display/search", { active: false, clientId: mirrorClientId, seq }).catch(() => {});
}

function clearSuggestions() {
  clearTimeout(suggestTimer);
  suggestToken += 1;
  if (!els.searchSuggestions) return;
  els.searchSuggestions.replaceChildren();
  els.searchSuggestions.hidden = true;
}

function renderSuggestions(items) {
  if (!els.searchSuggestions) return;
  if (!Array.isArray(items) || items.length === 0) {
    els.searchSuggestions.replaceChildren();
    els.searchSuggestions.hidden = true;
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of items.slice(0, 6)) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggest-chip";
    button.setAttribute("role", "option");
    button.textContent = item;
    button.addEventListener("click", () => {
      els.searchQuery.value = item;
      clearSuggestions();
      els.searchForm.requestSubmit();
    });
    fragment.append(button);
  }
  els.searchSuggestions.replaceChildren(fragment);
  els.searchSuggestions.hidden = false;
}

async function requestSuggestions(raw) {
  const query = String(raw || "").trim();
  if (query.length < 2 || /^https?:\/\//i.test(query)) {
    clearSuggestions();
    return;
  }
  const token = ++suggestToken;
  try {
    const response = await fetch(`/api/suggest?q=${encodeURIComponent(query)}`);
    if (!response.ok) return;
    const data = await response.json().catch(() => ({}));
    if (token !== suggestToken || !els.searchDialog.open) return;
    renderSuggestions(data.suggestions || []);
  } catch {
    // Abaikan kegagalan jaringan saran pencarian.
  }
}

function updatePreviewButtons() {
  const activeId = previewResult?.videoId || "";
  for (const row of els.searchResults.querySelectorAll(".search-result")) {
    const btn = row.querySelector(".search-preview-btn");
    const active = Boolean(activeId && btn?.dataset.previewId === activeId);
    row.classList.toggle("is-previewing", active);
    if (btn) {
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    }
  }
}

function closeSearchPreview() {
  previewResult = null;
  if (els.searchPreviewVideo) {
    els.searchPreviewVideo.pause();
    els.searchPreviewVideo.removeAttribute("src");
    els.searchPreviewVideo.removeAttribute("poster");
    els.searchPreviewVideo.load();
  }
  if (els.searchPreview) els.searchPreview.hidden = true;
  updatePreviewButtons();
}

function thumbLargeSrc(result) {
  const videoId = result?.videoId;
  if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return `https://i.ytimg.com/vi/${videoId}/maxresdefault.jpg`;
  }
  return "";
}

function thumbFallbackSrc(result) {
  const videoId = result?.videoId;
  if (videoId && /^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  }
  return result?.thumbnail || "";
}

let thumbDialogReturnFocus = null;

function openThumbDialog(result) {
  if (!els.thumbDialog || !result) return;
  const largeSrc = thumbLargeSrc(result);
  const fallbackCandidates = [result.thumbnail, thumbFallbackSrc(result)].filter(Boolean);
  const fallbackSrc = fallbackCandidates.find((src) => src !== largeSrc) || largeSrc;
  const primarySrc = largeSrc || fallbackSrc;
  if (!primarySrc) return;

  thumbDialogReturnFocus =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  if (els.thumbDialogTitle) els.thumbDialogTitle.textContent = result.title || "Tanpa judul";
  if (els.thumbDialogMeta) {
    els.thumbDialogMeta.textContent =
      [
        result.channel || null,
        result.duration ? formatDuration(result.duration) : null,
      ]
        .filter(Boolean)
        .join(" · ") || "Katalog Lagu";
  }
  if (els.thumbDialogImg) {
    els.thumbDialogImg.alt = `Cuplikan video ${result.title || "lagu"}`;
    els.thumbDialogImg.onerror = () => {
      els.thumbDialogImg.onerror = null;
      if (fallbackSrc && fallbackSrc !== primarySrc) {
        els.thumbDialogImg.src = fallbackSrc;
      }
    };
    els.thumbDialogImg.src = primarySrc;
  }
  if (!els.thumbDialog.open) els.thumbDialog.showModal();
  els.thumbDialogClose?.focus();
}

function createThumbZoomButton(result, { width = 184, height = 104, showDuration = false } = {}) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "thumb-zoom-btn";
  button.title = "Perbesar cuplikan";
  button.setAttribute("aria-label", `Perbesar cuplikan ${result.title || "lagu"}`);

  const img = document.createElement("img");
  const isLarge = width >= 140;
  const primarySrc = isLarge
    ? (thumbFallbackSrc(result) || result.thumbnail || thumbLargeSrc(result))
    : (result.thumbnail || thumbLargeSrc(result) || thumbFallbackSrc(result));
  const fallbackSrc = isLarge
    ? (result.thumbnail || thumbLargeSrc(result))
    : "";
  if (fallbackSrc && fallbackSrc !== primarySrc) {
    img.onerror = () => {
      img.onerror = null;
      img.src = fallbackSrc;
    };
  }
  img.src = primarySrc;
  img.alt = "";
  img.width = width;
  img.height = height;
  img.loading = "lazy";
  img.referrerPolicy = "no-referrer";

  const badge = document.createElement("span");
  badge.className = "thumb-zoom-badge";
  badge.setAttribute("aria-hidden", "true");
  badge.innerHTML = ICONS.expand;

  button.append(img, badge);
  if (showDuration && result.duration) {
    const dur = document.createElement("span");
    dur.className = "thumb-duration";
    dur.setAttribute("aria-hidden", "true");
    dur.textContent = formatDuration(result.duration);
    button.append(dur);
  }
  button.addEventListener("click", (event) => {
    event.stopPropagation();
    openThumbDialog(result);
  });
  return button;
}

if (els.thumbDialog) {
  els.thumbDialogClose?.addEventListener("click", () => els.thumbDialog.close());
  els.thumbDialog.addEventListener("click", (event) => {
    if (event.target === els.thumbDialog) els.thumbDialog.close();
  });
  els.thumbDialog.addEventListener("close", () => {
    if (els.thumbDialogImg) els.thumbDialogImg.onerror = null;
    const target = thumbDialogReturnFocus;
    thumbDialogReturnFocus = null;
    if (target?.isConnected) target.focus({ preventScroll: true });
  });
}

function openSearchPreview(result) {
  if (!els.searchPreview || !els.searchPreviewVideo || !result?.videoId) return;
  if (previewResult?.videoId === result.videoId && !els.searchPreview.hidden) {
    closeSearchPreview();
    return;
  }
  previewResult = result;
  els.searchPreview.hidden = false;
  if (els.searchPreviewStatus) els.searchPreviewStatus.textContent = "Menyiapkan pratinjau...";
  if (els.searchPreviewTitle) els.searchPreviewTitle.textContent = result.title;
  if (els.searchPreviewMeta) {
    els.searchPreviewMeta.textContent = [
      result.channel || null,
      result.duration ? formatDuration(result.duration) : null,
    ].filter(Boolean).join(" · ") || "Katalog Lagu";
  }
  els.searchPreviewVideo.poster = `https://i.ytimg.com/vi/${result.videoId}/hqdefault.jpg`;
  els.searchPreviewVideo.src = `/api/preview/${encodeURIComponent(result.videoId)}`;
  els.searchPreviewVideo.load();
  void els.searchPreviewVideo.play().catch(() => {});
  updatePreviewButtons();

  const index = lastSearchState.results.findIndex((item) => item.videoId === result.videoId);
  if (index >= 0 && mirrorActive) {
    void syncSearchMirror(
      { highlightedIndex: index, scrollRatio: getSearchScrollRatio() },
      { light: true },
    );
  }
}

function openSearch(target) {
  for (const ctrl of inlineSearchControllers) ctrl.hide({ keepMirror: true });
  clearSuggestions();
  closeSearchPreview();
  clearTimeout(liveSearchTimer);
  clearTimeout(typingMirrorTimer);
  if (searchAbort) searchAbort.abort();
  lastSearchKey = "";
  searchTarget = target;
  const sourceInput = target === "replace"
    ? els.replaceUrl
    : target === "bgm"
      ? els.bgmUrlInput
      : els[target];
  const prefillRaw = sourceInput && !sourceInput.dataset.videoId ? sourceInput.value.trim() : "";
  const prefill = prefillRaw.length >= 2 && !looksLikeSongLink(prefillRaw) ? prefillRaw : "";
  const label = els.label.value.trim();
  const context = target === "replace"
    ? els.replaceContext.textContent
    : target === "bgm"
      ? "Pilih lagu santai untuk musik latar saat panggung kosong"
      : `Untuk ${searchTargetLabel(target)}${label ? ` (${label})` : ""}`;
  if (els.searchKaraoke) {
    els.searchKaraoke.checked = target !== "bgm";
  }
  els.searchContext.textContent = `${context}. Ketik untuk mencari atau klik Pilih`;
  els.searchQuery.value = prefill;
  els.searchResults.classList.remove("is-loading");
  els.searchResults.replaceChildren();
  lastSearchState = {
    query: prefill,
    pitch: getPitch(),
    loading: false,
    error: null,
    highlightedIndex: -1,
    scrollRatio: 0,
    results: [],
  };
  mirrorOwner = mirrorPreferred ? "dialog" : null;
  mirrorActive = mirrorPreferred;
  updateMirrorButton();
  els.searchDialog.showModal();
  els.searchQuery.focus();
  if (prefill) {
    void runSearch(prefill, { live: true });
  } else if (mirrorActive) {
    void syncSearchMirror();
  }
}

function renderSearchResults(results) {
  if (!results.length) {
    els.searchResults.replaceChildren(
      searchStatus("Tidak ada hasil. Coba kata kunci lain."),
    );
    return;
  }

  const fragment = document.createDocumentFragment();
  results.forEach((result, index) => {
    const row = document.createElement("div");
    row.className = "search-result";

    const num = document.createElement("span");
    num.className = "search-num";
    num.textContent = String(index + 1).padStart(2, "0");

    const thumbBtn = createThumbZoomButton(result, { width: 184, height: 104, showDuration: true });

    const main = document.createElement("button");
    main.type = "button";
    main.className = "search-result-main";
    main.setAttribute("aria-label", `Pilih nomor ${index + 1}: ${result.title}`);

    const copy = document.createElement("span");
    copy.className = "search-copy";
    const title = document.createElement("span");
    title.className = "search-title";
    title.textContent = result.title;
    const meta = document.createElement("span");
    meta.className = "search-meta";
    meta.textContent = result.channel || (result.duration ? formatDuration(result.duration) : "Katalog Lagu");
    copy.append(title, meta);

    main.append(copy);
    main.addEventListener("click", () => chooseSearchResult(result));
    const syncHighlight = () => {
      if (!mirrorActive) return;
      clearTimeout(highlightTimer);
      highlightTimer = setTimeout(() => {
        void syncSearchMirror(
          { highlightedIndex: index, scrollRatio: getSearchScrollRatio() },
          { light: true },
        );
      }, 80);
    };
    main.addEventListener("mouseenter", syncHighlight);
    main.addEventListener("focus", syncHighlight);
    thumbBtn.addEventListener("mouseenter", syncHighlight);

    const actions = document.createElement("div");
    actions.className = "search-result-actions";

    const previewBtn = document.createElement("button");
    previewBtn.type = "button";
    previewBtn.className = "search-preview-btn";
    previewBtn.dataset.previewId = result.videoId;
    previewBtn.setAttribute("aria-label", `Pratinjau ${result.title}`);
    previewBtn.setAttribute("aria-pressed", String(previewResult?.videoId === result.videoId));
    previewBtn.innerHTML = `${ICONS.play}<span>Cek</span>`;
    previewBtn.addEventListener("click", () => openSearchPreview(result));

    const pickBtn = document.createElement("button");
    pickBtn.type = "button";
    pickBtn.className = "search-pick";
    pickBtn.textContent = "Pilih";
    pickBtn.setAttribute("aria-label", `Pilih ${result.title}`);
    pickBtn.addEventListener("click", () => chooseSearchResult(result));

    actions.append(previewBtn, pickBtn);
    row.append(num, thumbBtn, main, actions);
    if (previewResult?.videoId === result.videoId) {
      row.classList.add("is-previewing");
      previewBtn.classList.add("is-active");
    }
    fragment.append(row);
  });
  els.searchResults.replaceChildren(fragment);
}

async function runSearch(query, { live = false } = {}) {
  const clean = String(query || "").trim();
  const isBgm = searchTarget === "bgm";
  const karaoke = isBgm ? false : Boolean(els.searchKaraoke?.checked);
  const pitch = isBgm ? "" : getPitch();
  const params = new URLSearchParams({ q: clean });
  if (pitch) params.set("pitch", pitch);
  if (isBgm) params.set("bgm", "1");
  else if (karaoke) params.set("karaoke", "1");

  const key = `${isBgm ? "bgm" : karaoke ? 1 : 0}:${pitch}:${clean.toLowerCase()}`;
  if (live && key === lastSearchKey && lastSearchState.results.length > 0) {
    void syncSearchMirror({
      query: lastSearchState.query || query,
      pitch,
      loading: false,
      error: null,
    });
    return;
  }
  lastSearchKey = key;

  if (searchAbort) searchAbort.abort();
  const controller = new AbortController();
  searchAbort = controller;

  const token = ++searchToken;
  if (!live) {
    els.searchSubmit.disabled = true;
    els.searchSubmit.textContent = "Mencari...";
  }
  els.searchResults.setAttribute("aria-busy", "true");
  if (!live || !lastSearchState.results.length) {
    els.searchResults.replaceChildren(searchStatus("Mencari lagu..."));
    els.searchResults.scrollTop = 0;
    void syncSearchMirror({
      query,
      pitch,
      loading: true,
      error: null,
      highlightedIndex: -1,
      scrollRatio: 0,
      results: [],
    });
  } else {
    els.searchResults.classList.add("is-loading");
    void syncSearchMirror(
      { query, pitch, loading: true, error: null },
      { typing: true },
    );
  }

  try {
    const response = await fetch(`/api/search?${params.toString()}`, { signal: controller.signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Pencarian gagal.");
    if (token !== searchToken) return;
    const results = Array.isArray(data.results) ? data.results : [];
    renderSearchResults(results);
    els.searchResults.scrollTop = 0;
    if (els.searchDialog.open) {
      void syncSearchMirror({
        query: data.query || query,
        pitch: data.pitch || pitch,
        loading: false,
        error: null,
        highlightedIndex: -1,
        scrollRatio: 0,
        results,
      });
    }
  } catch (error) {
    if (error?.name === "AbortError") return;
    if (token !== searchToken) return;
    lastSearchKey = "";
    els.searchResults.replaceChildren(searchStatus(error.message, true));
    void syncSearchMirror({
      loading: false,
      error: error.message,
      highlightedIndex: -1,
      scrollRatio: 0,
      results: [],
    });
  } finally {
    if (token === searchToken) {
      els.searchSubmit.disabled = false;
      els.searchSubmit.textContent = "Cari";
      els.searchResults.setAttribute("aria-busy", "false");
      els.searchResults.classList.remove("is-loading");
    }
  }
}

function prewarmSongVideo(videoId) {
  if (!videoId) return;
  fetch("/api/prewarm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ videoId }),
  }).catch(() => {});
}

function chooseSearchResult(result) {
  const target = searchTarget;
  if (!target) return;
  closeSearchPreview();

  if (target === "replace") {
    els.replaceUrl.value = result.title;
    els.replaceUrl.dataset.videoId = result.videoId;
    prewarmSongVideo(result.videoId);
    els.searchDialog.close();
    toast("Lagu pengganti dipilih. Tekan Ganti Lagu untuk memproses");
    els.replaceSubmit.focus();
    return;
  }

  if (target === "bgm") {
    els.searchDialog.close();
    void addBgmTrack(result.videoId, result.title);
    return;
  }

  els[target].value = result.title;
  els[target].dataset.videoId = result.videoId;
  if (target === "song1") prewarmSongVideo(result.videoId);
  syncClearButtons();
  els.searchDialog.close();
  toast(`Lagu dipilih untuk ${searchTargetLabel(target)}.`);
  els[target].focus();
}

els.tabQueue.addEventListener("click", () => activateTab("queue"));
els.tabHistory.addEventListener("click", () => activateTab("history"));
els.tabEvents.addEventListener("click", () => activateTab("events"));
if (els.tabSettings) els.tabSettings.addEventListener("click", () => activateTab("settings"));

const navTabs = [els.tabQueue, els.tabHistory, els.tabEvents, els.tabSettings].filter(Boolean);
const navNames = ["queue", "history", "events", "settings"];
navTabs.forEach((tab, index) => {
  tab.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextIndex = event.key === "ArrowRight"
      ? (index + 1) % navTabs.length
      : (index - 1 + navTabs.length) % navTabs.length;
    activateTab(navNames[nextIndex]);
    navTabs[nextIndex].focus();
  });
});

// --- Pengaturan & Manajemen Meja ---
async function updateSettings(payload, successMessage = "") {
  try {
    const res = await post("/api/settings", payload);
    if (latest && res?.settings) {
      latest.settings = res.settings;
      latest.displayPrefs = res.settings;
      render(latest);
    }
    if (successMessage) toast(successMessage);
  } catch (error) {
    toast(error.message, true);
  }
}

if (els.addTableForm) {
  els.addTableForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const name = (els.newTableInput?.value || "").trim().replace(/\s+/g, " ");
    if (!name) {
      toast("Isi nama meja baru.", true);
      els.newTableInput?.focus();
      return;
    }
    const current = Array.isArray(latest?.settings?.tables) ? latest.settings.tables : DEFAULT_TABLES;
    if (current.some((t) => t.toLowerCase() === name.toLowerCase())) {
      toast("Nama meja sudah ada.", true);
      els.newTableInput?.select();
      return;
    }
    await updateSettings({ tables: [...current, name] }, `Meja "${name}" ditambahkan.`);
    if (els.newTableInput) {
      els.newTableInput.value = "";
      els.newTableInput.focus();
    }
  });
}

if (els.addNextTable) {
  els.addNextTable.addEventListener("click", async () => {
    const current = Array.isArray(latest?.settings?.tables) ? latest.settings.tables : DEFAULT_TABLES;
    let maxNo = 0;
    for (const label of current) {
      const m = label.match(/^Meja\s+(\d+)$/i);
      if (m) maxNo = Math.max(maxNo, Number(m[1]));
    }
    let nextLabel = `Meja ${maxNo + 1}`;
    while (current.includes(nextLabel)) {
      maxNo += 1;
      nextLabel = `Meja ${maxNo + 1}`;
    }
    await updateSettings({ tables: [...current, nextLabel] }, `${nextLabel} ditambahkan.`);
  });
}

if (els.resetTables) {
  els.resetTables.addEventListener("click", async () => {
    const ok = await openConfirm({
      title: "Reset Daftar Meja",
      message: "Daftar meja akan dikembalikan ke Meja 1 sampai Meja 12",
      confirmLabel: "Reset Meja",
      danger: true,
    });
    if (!ok) return;
    await updateSettings({ resetTables: true }, "Daftar meja dikembalikan ke Meja 1-12");
  });
}

if (els.settingsTableList) {
  els.settingsTableList.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-remove-table]");
    if (!btn) return;
    const target = btn.dataset.removeTable;
    const current = Array.isArray(latest?.settings?.tables) ? latest.settings.tables : DEFAULT_TABLES;
    if (current.length <= 1) {
      toast("Minimal harus tersisa satu meja.", true);
      return;
    }
    const nextTables = current.filter((item) => item !== target);
    await updateSettings({ tables: nextTables }, `${target} dihapus.`);
  });
}

document.addEventListener("click", (event) => {
  const modeBtn = event.target.closest("[data-ticker-mode]");
  if (modeBtn) {
    const mode = modeBtn.dataset.tickerMode;
    const labelMap = {
      smart: "Info antrian TV diatur ke Otomatis.",
      always: "Info antrian TV diatur ke Selalu Tampil.",
      off: "Info antrian di TV disembunyikan.",
    };
    void updateSettings({ tickerMode: mode }, labelMap[mode] || "Pengaturan TV diperbarui.");
    return;
  }

  const introBtn = event.target.closest("[data-intro-mode]");
  if (introBtn) {
    const mode = introBtn.dataset.introMode;
    if (mode === "custom") {
      const tableSec = clampIntroTableSec(els.introTableSec?.value ?? latest?.settings?.introTableSec);
      const songSec = clampIntroSongSec(els.introSongSec?.value ?? latest?.settings?.introSongSec);
      saveCustomIntro(tableSec, songSec);
      return;
    }
    const labelMap = {
      smart: "Jeda diatur ke Normal (8 dtk ganti meja, 4 dtk lagu ke-2)",
      short: "Jeda diatur ke 5 detik setiap pergantian lagu",
      off: "Jeda hitungan mundur dimatikan",
    };
    void updateSettings({ introMode: mode }, labelMap[mode] || "Pengaturan jeda diperbarui");
    return;
  }

  const introStepBtn = event.target.closest("[data-intro-step]");
  if (introStepBtn) {
    const [kind, rawDelta] = String(introStepBtn.dataset.introStep || "").split(":");
    const delta = Number(rawDelta) || 0;
    const curTable = clampIntroTableSec(els.introTableSec?.value ?? latest?.settings?.introTableSec);
    const curSong = clampIntroSongSec(els.introSongSec?.value ?? latest?.settings?.introSongSec);
    if (kind === "table") saveCustomIntro(curTable + delta, curSong);
    else if (kind === "song") saveCustomIntro(curTable, curSong + delta);
    return;
  }

  const introBgModeBtn = event.target.closest("[data-intro-bg-mode]");
  if (introBgModeBtn) {
    const mode = introBgModeBtn.dataset.introBgMode;
    const labelMap = {
      default: "Latar transisi diatur ke Polos.",
      stage: "Latar transisi diatur ke foto Panggung.",
      thumbnail: "Latar transisi diatur ke Sampul Lagu berikutnya.",
      custom: "Mode latar transisi Kustom dipilih.",
    };
    const payload = { introBgMode: mode };
    if (mode === "thumbnail" && (Number(latest?.settings?.introBgBlur) || 0) === 0) {
      payload.introBgBlur = 12;
    }
    void updateSettings(payload, labelMap[mode] || "Latar transisi diperbarui.");
    return;
  }

  const introBgDimBtn = event.target.closest("[data-intro-bg-dim]");
  if (introBgDimBtn) {
    const dim = introBgDimBtn.dataset.introBgDim;
    const opacityMap = { light: 58, medium: 72, dark: 84 };
    const labelMap = {
      light: "Kegelapan latar diatur ke Cerah.",
      medium: "Kegelapan latar diatur ke Normal.",
      dark: "Kegelapan latar diatur ke Redup.",
    };
    void updateSettings(
      { introBgDim: dim, introBgOpacity: opacityMap[dim] || 72 },
      labelMap[dim] || "Kegelapan latar diperbarui.",
    );
    return;
  }

  const idleBgModeBtn = event.target.closest("[data-idle-bg-mode]");
  if (idleBgModeBtn) {
    const mode = idleBgModeBtn.dataset.idleBgMode;
    const labelMap = {
      default: "Latar layar siaga diatur ke foto Panggung.",
      plain: "Latar layar siaga diatur ke Polos.",
      same: "Latar layar siaga mengikuti Latar Transisi.",
      custom: "Mode latar layar siaga Kustom dipilih.",
    };
    void updateSettings({ idleBgMode: mode }, labelMap[mode] || "Latar layar siaga diperbarui.");
    return;
  }

  const idleBgDimBtn = event.target.closest("[data-idle-bg-dim]");
  if (idleBgDimBtn) {
    const dim = idleBgDimBtn.dataset.idleBgDim;
    const opacityMap = { light: 58, medium: 72, dark: 84 };
    const labelMap = {
      light: "Kegelapan latar layar siaga diatur ke Cerah.",
      medium: "Kegelapan latar layar siaga diatur ke Normal.",
      dark: "Kegelapan latar layar siaga diatur ke Redup.",
    };
    void updateSettings(
      { idleBgDim: dim, idleBgOpacity: opacityMap[dim] || 72 },
      labelMap[dim] || "Kegelapan latar layar siaga diperbarui.",
    );
    return;
  }

  const startNowBtn = event.target.closest("#op-start-now");
  if (startNowBtn) {
    startNowBtn.disabled = true;
    void post("/api/play/start-now", {}).catch((error) => {
      toast(error.message, true);
      startNowBtn.disabled = false;
    });
    return;
  }

  const heightBtn = event.target.closest("[data-max-height]");
  if (heightBtn) {
    const maxHeight = Number(heightBtn.dataset.maxHeight);
    void updateSettings({ maxHeight }, `Resolusi unduhan baru diatur ke ${maxHeight}p.`);
    return;
  }

  const secBtn = event.target.closest("[data-max-seconds]");
  if (secBtn) {
    const maxSongSeconds = Number(secBtn.dataset.maxSeconds);
    void updateSettings({ maxSongSeconds }, `Batas durasi lagu diatur ke ${Math.round(maxSongSeconds / 60)} Menit.`);
    return;
  }

  const cacheBtn = event.target.closest("[data-cache-limit]");
  if (cacheBtn) {
    const cacheLimitMb = Number(cacheBtn.dataset.cacheLimit);
    const label = cacheLimitMb === 0
      ? "Cache diatur ke Hapus Otomatis setelah diputar."
      : `Batas cache video diatur ke ${Math.round(cacheLimitMb / 1024)} GB.`;
    void updateSettings({ cacheLimitMb }, label);
    return;
  }

  const themeBtn = event.target.closest("[data-theme-pick]");
  if (themeBtn) {
    applyTheme(themeBtn.dataset.themePick);
    return;
  }

  const scaleBtn = event.target.closest("[data-text-scale]");
  if (scaleBtn) {
    const nextScale = scaleBtn.dataset.textScale === "large" ? "large" : "normal";
    applyTextScale(nextScale);
    toast(
      nextScale === "large"
        ? "Ukuran teks diperbesar untuk perangkat ini."
        : "Ukuran teks dikembalikan ke normal.",
    );
  }
});

if (els.settingsChimeToggle) {
  els.settingsChimeToggle.addEventListener("click", () => {
    const next = !(latest?.settings?.chimeEnabled !== false);
    void updateSettings({ chimeEnabled: next }, next ? "Bel otomatis di TV dinyalakan." : "Bel otomatis di TV dimatikan.");
  });
}

if (els.settingsCrossfadeToggle) {
  els.settingsCrossfadeToggle.addEventListener("click", () => {
    const next = !(latest?.settings?.crossfadeEnabled !== false);
    void updateSettings(
      { crossfadeEnabled: next },
      next ? "Efek transisi audio dinyalakan." : "Efek transisi audio dimatikan.",
    );
  });
}

if (els.settingsBgCacheToggle) {
  els.settingsBgCacheToggle.addEventListener("click", () => {
    const next = !(latest?.settings?.backgroundCacheEnabled !== false);
    void updateSettings(
      { backgroundCacheEnabled: next },
      next ? "Unduh cache di latar dinyalakan." : "Unduh cache di latar dimatikan.",
    );
  });
}

if (els.introBgUploadBtn && els.introBgFileInput) {
  els.introBgUploadBtn.addEventListener("click", () => {
    if (!introBgUploading) els.introBgFileInput.click();
  });

  els.introBgFileInput.addEventListener("change", async () => {
    const file = els.introBgFileInput.files?.[0];
    if (!file) return;
    if (els.introBgError) {
      els.introBgError.hidden = true;
      els.introBgError.textContent = "";
    }
    if (file.size > INTRO_BG_MAX_BYTES) {
      const msg = "Ukuran file maksimal 15 MB.";
      if (els.introBgError) {
        els.introBgError.textContent = msg;
        els.introBgError.hidden = false;
      }
      toast(msg, true);
      els.introBgFileInput.value = "";
      return;
    }
    introBgUploading = true;
    if (latest) renderSettings(latest);
    try {
      const response = await fetch("/api/settings/intro-bg", {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name || ""),
        },
        body: file,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401 || response.status === 402) {
          void bootOperator();
        }
        throw new Error(data.error || "Gagal mengunggah latar.");
      }
      if (latest && data?.settings) {
        latest.settings = data.settings;
        latest.displayPrefs = data.settings;
        lastIntroBgPreviewMediaKey = "";
        render(latest);
      }
      toast("Latar transisi kustom tersimpan.");
      openIntroBgEditor();
    } catch (error) {
      const msg = error?.message || "Gagal mengunggah latar.";
      if (els.introBgError) {
        els.introBgError.textContent = msg;
        els.introBgError.hidden = false;
      }
      toast(msg, true);
    } finally {
      introBgUploading = false;
      els.introBgFileInput.value = "";
      if (latest) renderSettings(latest);
    }
  });
}

if (els.introBgDeleteBtn) {
  els.introBgDeleteBtn.addEventListener("click", async () => {
    const ok = await openConfirm({
      title: "Hapus Latar Kustom",
      message: "File latar kustom akan dihapus dan tampilan kembali ke Polos",
      confirmLabel: "Hapus Latar",
      danger: true,
    });
    if (!ok) return;
    els.introBgDeleteBtn.disabled = true;
    if (els.introBgError) {
      els.introBgError.hidden = true;
      els.introBgError.textContent = "";
    }
    try {
      const response = await fetch("/api/settings/intro-bg", { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401 || response.status === 402) {
          void bootOperator();
        }
        throw new Error(data.error || "Gagal menghapus latar kustom.");
      }
      if (latest && data?.settings) {
        latest.settings = data.settings;
        latest.displayPrefs = data.settings;
        lastIntroBgPreviewMediaKey = "";
        render(latest);
      }
      toast("Latar kustom dihapus.");
    } catch (error) {
      toast(error?.message || "Gagal menghapus latar kustom.", true);
    } finally {
      if (latest) renderSettings(latest);
      else els.introBgDeleteBtn.disabled = false;
    }
  });
}

if (els.idleBgUploadBtn && els.idleBgFileInput) {
  els.idleBgUploadBtn.addEventListener("click", () => {
    if (!idleBgUploading) els.idleBgFileInput.click();
  });

  els.idleBgFileInput.addEventListener("change", async () => {
    const file = els.idleBgFileInput.files?.[0];
    if (!file) return;
    if (els.idleBgError) {
      els.idleBgError.hidden = true;
      els.idleBgError.textContent = "";
    }
    if (file.size > INTRO_BG_MAX_BYTES) {
      const msg = "Ukuran file maksimal 15 MB.";
      if (els.idleBgError) {
        els.idleBgError.textContent = msg;
        els.idleBgError.hidden = false;
      }
      toast(msg, true);
      els.idleBgFileInput.value = "";
      return;
    }
    idleBgUploading = true;
    if (latest) renderSettings(latest);
    try {
      const response = await fetch("/api/settings/idle-bg", {
        method: "POST",
        headers: {
          "Content-Type": file.type || "application/octet-stream",
          "X-File-Name": encodeURIComponent(file.name || ""),
        },
        body: file,
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401 || response.status === 402) {
          void bootOperator();
        }
        throw new Error(data.error || "Gagal mengunggah latar layar siaga.");
      }
      if (latest && data?.settings) {
        latest.settings = data.settings;
        latest.displayPrefs = data.settings;
        lastIdleBgPreviewMediaKey = "";
        render(latest);
      }
      toast("Latar layar siaga kustom tersimpan.");
      openIntroBgEditor("idle");
    } catch (error) {
      const msg = error?.message || "Gagal mengunggah latar layar siaga.";
      if (els.idleBgError) {
        els.idleBgError.textContent = msg;
        els.idleBgError.hidden = false;
      }
      toast(msg, true);
    } finally {
      idleBgUploading = false;
      els.idleBgFileInput.value = "";
      if (latest) renderSettings(latest);
    }
  });
}

if (els.idleBgDeleteBtn) {
  els.idleBgDeleteBtn.addEventListener("click", async () => {
    const ok = await openConfirm({
      title: "Hapus Latar Layar Siaga",
      message: "File latar kustom layar siaga akan dihapus dan kembali ke foto Panggung",
      confirmLabel: "Hapus Latar",
      danger: true,
    });
    if (!ok) return;
    els.idleBgDeleteBtn.disabled = true;
    if (els.idleBgError) {
      els.idleBgError.hidden = true;
      els.idleBgError.textContent = "";
    }
    try {
      const response = await fetch("/api/settings/idle-bg", { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        if (response.status === 401 || response.status === 402) {
          void bootOperator();
        }
        throw new Error(data.error || "Gagal menghapus latar layar siaga.");
      }
      if (latest && data?.settings) {
        latest.settings = data.settings;
        latest.displayPrefs = data.settings;
        lastIdleBgPreviewMediaKey = "";
        render(latest);
      }
      toast("Latar layar siaga kustom dihapus.");
    } catch (error) {
      toast(error?.message || "Gagal menghapus latar layar siaga.", true);
    } finally {
      if (latest) renderSettings(latest);
      else els.idleBgDeleteBtn.disabled = false;
    }
  });
}

if (els.introBgPreviewImg) {
  els.introBgPreviewImg.addEventListener("load", () => {
    syncMediaAspectClass(els.introBgPreviewImg, els.introBgPreview);
  });
}
if (els.introBgPreviewVideo) {
  els.introBgPreviewVideo.addEventListener("loadedmetadata", () => {
    syncMediaAspectClass(els.introBgPreviewVideo, els.introBgPreview);
  });
}
if (els.idleBgPreviewImg) {
  els.idleBgPreviewImg.addEventListener("load", () => {
    syncMediaAspectClass(els.idleBgPreviewImg, els.idleBgPreview);
  });
}
if (els.idleBgPreviewVideo) {
  els.idleBgPreviewVideo.addEventListener("loadedmetadata", () => {
    syncMediaAspectClass(els.idleBgPreviewVideo, els.idleBgPreview);
  });
}

function renderIntroBgEditorOverlay() {
  const isIdle = bgEditorTarget === "idle";
  if (els.introBgEditorOverlay) {
    els.introBgEditorOverlay.hidden = isIdle || introBgEditorOverlayMode === "none";
    if (!isIdle) {
      els.introBgEditorOverlay.dataset.mode = introBgEditorOverlayMode;
      if (introBgEditorOverlayMode === "same") {
        if (els.introBgEditorKicker) els.introBgEditorKicker.textContent = "Lagu Berikutnya";
        if (els.introBgEditorNum) els.introBgEditorNum.textContent = "4";
        if (els.introBgEditorLabel) els.introBgEditorLabel.textContent = "Detik";
        if (els.introBgEditorTitleSample) els.introBgEditorTitleSample.textContent = "Judul Lagu ke-2 · 004 Meja 3";
      } else {
        if (els.introBgEditorKicker) els.introBgEditorKicker.textContent = "Antrian Berikutnya";
        if (els.introBgEditorNum) els.introBgEditorNum.textContent = "004";
        if (els.introBgEditorLabel) els.introBgEditorLabel.textContent = "Meja 3";
        if (els.introBgEditorTitleSample) els.introBgEditorTitleSample.textContent = "Judul Lagu Berikutnya";
      }
    }
  }
  if (els.introBgEditorIdleOverlay) {
    els.introBgEditorIdleOverlay.hidden = !isIdle || introBgEditorOverlayMode === "none";
    if (isIdle) {
      const showQueue = introBgEditorOverlayMode === "idle-queue";
      if (els.idleEditorTitle) els.idleEditorTitle.textContent = showQueue ? "Lagu Segera Dimulai" : "Silakan Pilih Lagu";
      if (els.idleEditorSub) {
        els.idleEditorSub.textContent = showQueue
          ? "Meja Berikut Bersiap ke Mic Saat Nomor Dipanggil"
          : "Sebutkan Judul Lagu dan Nomor Meja ke Operator";
      }
      if (els.idleEditorQueue) els.idleEditorQueue.hidden = !showQueue;
    }
  }
  for (const btn of document.querySelectorAll("[data-editor-overlay]")) {
    const active = btn.dataset.editorOverlay === introBgEditorOverlayMode;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
}

function renderIntroBgEditor() {
  if (!introBgEditorDraft || !els.introBgEditorStage) return;
  const d = introBgEditorDraft;
  const isIdle = bgEditorTarget === "idle";
  els.introBgEditorStage.dataset.target = isIdle ? "idle" : "intro";
  applyBgTransformVars(els.introBgEditorStage, d, { directional: isIdle });

  const zoomPct = Math.round(d.zoom * 100);
  if (els.introBgZoomSlider) {
    els.introBgZoomSlider.value = String(zoomPct);
    setSliderFill(els.introBgZoomSlider);
  }
  if (els.introBgZoomVal) els.introBgZoomVal.textContent = `${zoomPct}%`;
  if (els.introBgZoomOut) els.introBgZoomOut.disabled = zoomPct <= 100;
  if (els.introBgZoomIn) els.introBgZoomIn.disabled = zoomPct >= 250;

  if (els.introBgOpacitySlider) {
    els.introBgOpacitySlider.value = String(d.opacity);
    setSliderFill(els.introBgOpacitySlider);
  }
  if (els.introBgOpacityVal) els.introBgOpacityVal.textContent = `${d.opacity}%`;

  if (els.introBgBlurSlider) {
    els.introBgBlurSlider.value = String(d.blur);
    setSliderFill(els.introBgBlurSlider);
  }
  if (els.introBgBlurVal) els.introBgBlurVal.textContent = d.blur === 0 ? "Tajam" : `${d.blur}px`;

  for (const btn of document.querySelectorAll("[data-editor-fit]")) {
    const active = btn.dataset.editorFit === d.fit;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-pressed", String(active));
  }
  if (els.introBgEditorHud) {
    els.introBgEditorHud.textContent = `${zoomPct}% · ${formatPanLabel(d.panX, d.panY)}`;
  }
  renderIntroBgEditorOverlay();
}

function setIntroBgEditorZoom(nextPct) {
  if (!introBgEditorDraft) return;
  const clampedPct = Math.max(100, Math.min(250, Math.round(Number(nextPct) || 100)));
  introBgEditorDraft.zoom = clampedPct / 100;
  const clamped = clampEditorPan(introBgEditorDraft.panX, introBgEditorDraft.panY, introBgEditorDraft);
  introBgEditorDraft.panX = clamped.panX;
  introBgEditorDraft.panY = clamped.panY;
  renderIntroBgEditor();
}

function closeIntroBgEditor() {
  introBgEditorDrag = null;
  els.introBgEditorStage?.classList.remove("is-dragging");
  if (els.introBgEditorVideo) {
    const hadSrc = els.introBgEditorVideo.hasAttribute("src");
    els.introBgEditorVideo.hidden = true;
    els.introBgEditorVideo.classList.remove("is-wide", "is-tall");
    if (hadSrc) {
      els.introBgEditorVideo.pause();
      els.introBgEditorVideo.removeAttribute("src");
      els.introBgEditorVideo.load();
    }
  }
  if (els.introBgEditorImg) {
    els.introBgEditorImg.hidden = true;
    els.introBgEditorImg.classList.remove("is-wide", "is-tall");
    els.introBgEditorImg.removeAttribute("src");
  }
  introBgEditorDraft = null;
  if (els.introBgEditorDialog?.open) {
    els.introBgEditorDialog.close();
  }
}

function openIntroBgEditor(target = "intro") {
  if (!els.introBgEditorDialog || !latest) return;
  const resolvedTarget = target === "idle" ? "idle" : "intro";
  const src = resolvedTarget === "idle" ? getIdleBgPreviewSource(latest) : getIntroBgPreviewSource(latest);
  if (!src.url) {
    toast("Pilih atau unggah gambar latar terlebih dahulu.", true);
    return;
  }
  bgEditorTarget = resolvedTarget === "idle" && src.effectiveTarget === "intro" ? "intro" : resolvedTarget;
  const isIdle = bgEditorTarget === "idle";
  const settings = latest.settings || latest.displayPrefs || {};
  introBgEditorDraft = normalizeBgCfg(settings, bgEditorTarget);
  introBgEditorOverlayMode = isIdle ? "idle" : "new";
  introBgEditorDrag = null;
  els.introBgEditorStage?.classList.remove("is-dragging");
  if (els.introBgEditorTitle) {
    els.introBgEditorTitle.textContent = isIdle ? "Atur Latar Layar Siaga" : "Atur Latar Transisi";
  }
  if (els.introBgOverlayToggle) {
    const btns = els.introBgOverlayToggle.querySelectorAll("[data-editor-overlay]");
    if (btns.length >= 3) {
      if (isIdle) {
        btns[0].dataset.editorOverlay = "idle";
        btns[0].textContent = "Layar Siaga";
        btns[1].dataset.editorOverlay = "idle-queue";
        btns[1].textContent = "Dengan Antrian";
        btns[2].dataset.editorOverlay = "none";
        btns[2].textContent = "Tanpa Teks";
      } else {
        btns[0].dataset.editorOverlay = "new";
        btns[0].textContent = "Antrian Baru";
        btns[1].dataset.editorOverlay = "same";
        btns[1].textContent = "Lagu ke-2";
        btns[2].dataset.editorOverlay = "none";
        btns[2].textContent = "Tanpa Teks";
      }
    }
  }

  if (src.kind === "video") {
    if (els.introBgEditorImg) {
      els.introBgEditorImg.hidden = true;
      els.introBgEditorImg.removeAttribute("src");
    }
    if (els.introBgEditorVideo) {
      els.introBgEditorVideo.src = src.url;
      els.introBgEditorVideo.hidden = false;
      els.introBgEditorVideo.muted = true;
      els.introBgEditorVideo.loop = true;
      void els.introBgEditorVideo.play().catch(() => {});
    }
  } else {
    if (els.introBgEditorVideo) {
      const hadSrc = els.introBgEditorVideo.hasAttribute("src");
      els.introBgEditorVideo.hidden = true;
      if (hadSrc) {
        els.introBgEditorVideo.pause();
        els.introBgEditorVideo.removeAttribute("src");
        els.introBgEditorVideo.load();
      }
    }
    if (els.introBgEditorImg) {
      els.introBgEditorImg.src = src.url;
      els.introBgEditorImg.hidden = false;
    }
  }

  renderIntroBgEditor();
  if (!els.introBgEditorDialog.open) {
    els.introBgEditorDialog.showModal();
  }
  if (els.introBgEditorImg && !els.introBgEditorImg.hidden && els.introBgEditorImg.complete) {
    syncMediaAspectClass(els.introBgEditorImg, els.introBgEditorStage);
  }
  if (els.introBgEditorVideo && !els.introBgEditorVideo.hidden && els.introBgEditorVideo.readyState >= 1) {
    syncMediaAspectClass(els.introBgEditorVideo, els.introBgEditorStage);
  }
  els.introBgEditorStage?.focus();
}

if (els.introBgEditBtn) {
  els.introBgEditBtn.addEventListener("click", () => openIntroBgEditor("intro"));
}
if (els.idleBgEditBtn) {
  els.idleBgEditBtn.addEventListener("click", () => {
    const src = getIdleBgPreviewSource(latest);
    openIntroBgEditor(src.effectiveTarget === "intro" ? "intro" : "idle");
  });
}

if (els.introBgEditorImg) {
  els.introBgEditorImg.addEventListener("load", () => {
    syncMediaAspectClass(els.introBgEditorImg, els.introBgEditorStage);
    if (introBgEditorDraft) {
      const clamped = clampEditorPan(introBgEditorDraft.panX, introBgEditorDraft.panY, introBgEditorDraft);
      introBgEditorDraft.panX = clamped.panX;
      introBgEditorDraft.panY = clamped.panY;
      renderIntroBgEditor();
    }
  });
}

if (els.introBgEditorVideo) {
  els.introBgEditorVideo.addEventListener("loadedmetadata", () => {
    syncMediaAspectClass(els.introBgEditorVideo, els.introBgEditorStage);
    if (introBgEditorDraft) {
      const clamped = clampEditorPan(introBgEditorDraft.panX, introBgEditorDraft.panY, introBgEditorDraft);
      introBgEditorDraft.panX = clamped.panX;
      introBgEditorDraft.panY = clamped.panY;
      renderIntroBgEditor();
    }
  });
}

if (els.introBgEditorStage) {
  els.introBgEditorStage.addEventListener("pointerdown", (event) => {
    if (!introBgEditorDraft || event.button > 0) return;
    event.preventDefault();
    els.introBgEditorStage.setPointerCapture(event.pointerId);
    els.introBgEditorStage.classList.add("is-dragging");
    introBgEditorDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origPanX: introBgEditorDraft.panX,
      origPanY: introBgEditorDraft.panY,
    };
  });

  els.introBgEditorStage.addEventListener("pointermove", (event) => {
    if (!introBgEditorDrag || !introBgEditorDraft || event.pointerId !== introBgEditorDrag.pointerId) return;
    const rect = els.introBgEditorStage.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dxPct = ((event.clientX - introBgEditorDrag.startX) / rect.width) * 100;
    const dyPct = ((event.clientY - introBgEditorDrag.startY) / rect.height) * 100;
    const next = clampEditorPan(
      introBgEditorDrag.origPanX + dxPct,
      introBgEditorDrag.origPanY + dyPct,
      introBgEditorDraft,
      { magnetic: true },
    );
    introBgEditorDraft.panX = next.panX;
    introBgEditorDraft.panY = next.panY;
    renderIntroBgEditor();
  });

  const endDrag = (event) => {
    if (!introBgEditorDrag || (event && event.pointerId !== introBgEditorDrag.pointerId)) return;
    introBgEditorDrag = null;
    els.introBgEditorStage.classList.remove("is-dragging");
  };
  els.introBgEditorStage.addEventListener("pointerup", endDrag);
  els.introBgEditorStage.addEventListener("pointercancel", endDrag);

  els.introBgEditorStage.addEventListener("wheel", (event) => {
    if (!introBgEditorDraft) return;
    event.preventDefault();
    const delta = event.deltaY < 0 ? 5 : -5;
    setIntroBgEditorZoom(Math.round(introBgEditorDraft.zoom * 100) + delta);
  }, { passive: false });

  els.introBgEditorStage.addEventListener("keydown", (event) => {
    if (!introBgEditorDraft) return;
    const step = event.shiftKey ? 6 : 2;
    let handled = true;
    if (event.key === "ArrowLeft") introBgEditorDraft.panX -= step;
    else if (event.key === "ArrowRight") introBgEditorDraft.panX += step;
    else if (event.key === "ArrowUp") introBgEditorDraft.panY -= step;
    else if (event.key === "ArrowDown") introBgEditorDraft.panY += step;
    else if (event.key === "+" || event.key === "=") {
      setIntroBgEditorZoom(Math.round(introBgEditorDraft.zoom * 100) + 5);
      event.preventDefault();
      return;
    } else if (event.key === "-") {
      setIntroBgEditorZoom(Math.round(introBgEditorDraft.zoom * 100) - 5);
      event.preventDefault();
      return;
    } else if (event.key === "0") {
      introBgEditorDraft.panX = 0;
      introBgEditorDraft.panY = 0;
    } else {
      handled = false;
    }
    if (!handled) return;
    event.preventDefault();
    const next = clampEditorPan(introBgEditorDraft.panX, introBgEditorDraft.panY, introBgEditorDraft);
    introBgEditorDraft.panX = next.panX;
    introBgEditorDraft.panY = next.panY;
    renderIntroBgEditor();
  });
}

if (els.introBgZoomSlider) {
  els.introBgZoomSlider.addEventListener("input", () => {
    setIntroBgEditorZoom(els.introBgZoomSlider.value);
  });
}
if (els.introBgZoomOut) {
  els.introBgZoomOut.addEventListener("click", () => {
    if (!introBgEditorDraft) return;
    setIntroBgEditorZoom(Math.round(introBgEditorDraft.zoom * 100) - 10);
  });
}
if (els.introBgZoomIn) {
  els.introBgZoomIn.addEventListener("click", () => {
    if (!introBgEditorDraft) return;
    setIntroBgEditorZoom(Math.round(introBgEditorDraft.zoom * 100) + 10);
  });
}
if (els.introBgOpacitySlider) {
  els.introBgOpacitySlider.addEventListener("input", () => {
    if (!introBgEditorDraft) return;
    introBgEditorDraft.opacity = Math.max(50, Math.min(88, Math.round(Number(els.introBgOpacitySlider.value) || 72)));
    renderIntroBgEditor();
  });
}
if (els.introBgBlurSlider) {
  els.introBgBlurSlider.addEventListener("input", () => {
    if (!introBgEditorDraft) return;
    introBgEditorDraft.blur = Math.max(0, Math.min(20, Math.round(Number(els.introBgBlurSlider.value) || 0)));
    renderIntroBgEditor();
  });
}

if (els.introBgEditorDialog) {
  els.introBgEditorDialog.addEventListener("click", (event) => {
    if (event.target === els.introBgEditorDialog) {
      closeIntroBgEditor();
      return;
    }
    const overlayBtn = event.target.closest("[data-editor-overlay]");
    if (overlayBtn) {
      introBgEditorOverlayMode = overlayBtn.dataset.editorOverlay || "new";
      renderIntroBgEditorOverlay();
      return;
    }
    const fitBtn = event.target.closest("[data-editor-fit]");
    if (fitBtn && introBgEditorDraft) {
      introBgEditorDraft.fit = fitBtn.dataset.editorFit === "contain" ? "contain" : "cover";
      const next = clampEditorPan(introBgEditorDraft.panX, introBgEditorDraft.panY, introBgEditorDraft);
      introBgEditorDraft.panX = next.panX;
      introBgEditorDraft.panY = next.panY;
      renderIntroBgEditor();
      return;
    }
    const posBtn = event.target.closest("[data-editor-pos]");
    if (posBtn && introBgEditorDraft) {
      const pos = posBtn.dataset.editorPos;
      const { maxY } = getEditorPanBounds(introBgEditorDraft);
      if (pos === "top") {
        introBgEditorDraft.panX = 0;
        introBgEditorDraft.panY = Math.round(maxY * 10) / 10;
      } else if (pos === "bottom") {
        introBgEditorDraft.panX = 0;
        introBgEditorDraft.panY = Math.round(-maxY * 10) / 10;
      } else {
        introBgEditorDraft.panX = 0;
        introBgEditorDraft.panY = 0;
      }
      renderIntroBgEditor();
    }
  });

  els.introBgEditorDialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    closeIntroBgEditor();
  });
}

if (els.introBgEditorReset) {
  els.introBgEditorReset.addEventListener("click", () => {
    if (!introBgEditorDraft) return;
    introBgEditorDraft.fit = "cover";
    introBgEditorDraft.zoom = 1;
    introBgEditorDraft.panX = 0;
    introBgEditorDraft.panY = 0;
    introBgEditorDraft.blur = bgEditorTarget === "intro" && introBgEditorDraft.mode === "thumbnail" ? 12 : 0;
    introBgEditorDraft.opacity = 72;
    renderIntroBgEditor();
  });
}

if (els.introBgEditorCancel) {
  els.introBgEditorCancel.addEventListener("click", () => closeIntroBgEditor());
}

if (els.introBgEditorSave) {
  els.introBgEditorSave.addEventListener("click", async () => {
    if (!introBgEditorDraft || introBgEditorSaving) return;
    introBgEditorSaving = true;
    els.introBgEditorSave.disabled = true;
    const d = introBgEditorDraft;
    const prefix = bgEditorTarget === "idle" ? "idle" : "intro";
    const msg = bgEditorTarget === "idle"
      ? "Tampilan latar layar siaga disimpan."
      : "Tampilan latar transisi disimpan.";
    try {
      await updateSettings(
        {
          [`${prefix}BgFit`]: d.fit,
          [`${prefix}BgZoom`]: d.zoom,
          [`${prefix}BgPanX`]: d.panX,
          [`${prefix}BgPanY`]: d.panY,
          [`${prefix}BgBlur`]: d.blur,
          [`${prefix}BgOpacity`]: d.opacity,
        },
        msg,
      );
      closeIntroBgEditor();
    } finally {
      introBgEditorSaving = false;
      if (els.introBgEditorSave) els.introBgEditorSave.disabled = false;
    }
  });
}

if (els.clearCacheBtn) {
  els.clearCacheBtn.addEventListener("click", async () => {
    const ok = await openConfirm({
      title: "Bersihkan Cache Video",
      message: "Video yang sedang tidak diputar atau antri akan dihapus dari penyimpanan lokal",
      confirmLabel: "Bersihkan Cache",
      danger: true,
    });
    if (!ok) return;
    els.clearCacheBtn.disabled = true;
    try {
      const res = await post("/api/cache/clear", {});
      if (latest && res?.settings) {
        latest.settings = res.settings;
        latest.displayPrefs = res.settings;
        renderSettings(latest);
      }
      if (res.deletedCount > 0) {
        toast(`Cache dibersihkan (${res.deletedCount} video, ${formatBytes(res.freedBytes)} dibebaskan).`);
      } else {
        toast("Video masih diputar atau antri, belum bisa dihapus.");
      }
    } catch (error) {
      toast(error.message, true);
    } finally {
      if (latest) renderSettings(latest);
      else els.clearCacheBtn.disabled = false;
    }
  });
}

// --- Musik Latar Otomatis ---
async function addBgmTrack(url, title = "") {
  if (!url) return;
  if (els.bgmAddBtn) els.bgmAddBtn.disabled = true;
  try {
    const res = await post("/api/bgm/tracks", { url, title });
    if (latest && res?.bgm) {
      latest.bgm = res.bgm;
      renderNow(latest);
      renderSettings(latest);
    }
    if (els.bgmUrlInput) {
      els.bgmUrlInput.value = "";
      delete els.bgmUrlInput.dataset.videoId;
    }
    toast("Lagu ditambahkan ke daftar musik latar");
  } catch (error) {
    toast(error.message, true);
  } finally {
    if (els.bgmAddBtn) els.bgmAddBtn.disabled = false;
  }
}

async function toggleBgm(forceValue) {
  try {
    const payload = typeof forceValue === "boolean" ? { enabled: forceValue } : {};
    const res = await post("/api/bgm/toggle", payload);
    if (latest && res?.bgm) {
      latest.bgm = res.bgm;
      renderNow(latest);
      renderSettings(latest);
    }
    toast(res?.bgm?.enabled ? "Musik latar aktif saat panggung kosong" : "Musik latar dijeda");
  } catch (error) {
    toast(error.message, true);
  }
}

function openBgmModal() {
  if (!els.bgmDialog) return;
  if (latest) renderBgmSettings(latest, { forceList: true });
  els.bgmDialog.showModal();
  if (els.bgmToggle && !els.bgmToggle.disabled) {
    els.bgmToggle.focus();
  } else {
    els.bgmUrlInput?.focus();
  }
}

let displayActivateBusy = false;

async function activateDisplayFromOperator(btn, { launch = false } = {}) {
  if (displayActivateBusy) return;
  displayActivateBusy = true;
  const labelEl = btn === els.tvActivateBtn ? els.tvActivateLabel : btn;
  const prevText = labelEl ? labelEl.textContent : "";
  if (btn) btn.disabled = true;
  if (labelEl) labelEl.textContent = "Mengaktifkan...";
  try {
    const res = await post("/api/display/activate", { launch });
    toast(res?.message || "Layar TV diaktifkan.", {
      error: res?.mode === "manual",
    });
  } catch (error) {
    toast(error.message || "Gagal mengaktifkan layar TV.", { error: true });
  } finally {
    displayActivateBusy = false;
    if (btn) btn.disabled = false;
    if (labelEl) labelEl.textContent = prevText;
    if (latest) updateDisplayActivateUI(latest);
  }
}

if (els.tvActivateBtn) {
  els.tvActivateBtn.addEventListener("click", () => {
    void activateDisplayFromOperator(els.tvActivateBtn, { launch: false });
  });
}

document.addEventListener("click", (event) => {
  const actBtn = event.target.closest("[data-activate-display]");
  if (!actBtn) return;
  const launch = actBtn.dataset.activateDisplay === "launch";
  void activateDisplayFromOperator(actBtn, { launch });
});

if (els.bgmNavBtn) {
  els.bgmNavBtn.addEventListener("click", openBgmModal);
}

if (els.bgmClose) {
  els.bgmClose.addEventListener("click", () => els.bgmDialog?.close());
}

if (els.bgmDialog) {
  els.bgmDialog.addEventListener("click", (event) => {
    if (event.target === els.bgmDialog) els.bgmDialog.close();
  });
  els.bgmDialog.addEventListener("close", () => {
    for (const ctrl of inlineSearchControllers) ctrl.hide();
  });
}

if (els.bgmToggle) {
  els.bgmToggle.addEventListener("click", () => {
    void toggleBgm();
  });
}

if (els.bgmPrevBtn) {
  els.bgmPrevBtn.addEventListener("click", async () => {
    els.bgmPrevBtn.disabled = true;
    try {
      const res = await post("/api/bgm/prev", { enable: true });
      if (latest && res?.bgm) {
        latest.bgm = res.bgm;
        renderNow(latest);
        renderSettings(latest);
      }
    } catch (error) {
      toast(error.message, true);
    } finally {
      if (latest) renderBgmSettings(latest);
    }
  });
}

if (els.bgmNextBtn) {
  els.bgmNextBtn.addEventListener("click", async () => {
    els.bgmNextBtn.disabled = true;
    try {
      const res = await post("/api/bgm/next", { enable: true });
      if (latest && res?.bgm) {
        latest.bgm = res.bgm;
        renderNow(latest);
        renderSettings(latest);
      }
    } catch (error) {
      toast(error.message, true);
    } finally {
      if (latest) renderBgmSettings(latest);
    }
  });
}

if (els.bgmSeekSlider) {
  els.bgmSeekSlider.addEventListener("pointerdown", () => {
    bgmScrubbing = true;
  });
  els.bgmSeekSlider.addEventListener("input", () => {
    setSliderFill(els.bgmSeekSlider);
    const dur = Number(els.bgmSeekSlider.max) || 0;
    paintBgmTime(els.bgmSeekSlider.value, dur);
  });
  els.bgmSeekSlider.addEventListener("change", async () => {
    bgmScrubbing = false;
    const position = Number(els.bgmSeekSlider.value) || 0;
    try {
      const res = await post("/api/bgm/seek", { position });
      if (latest && res?.bgm) {
        latest.bgm = res.bgm;
        renderBgmSettings(latest);
      }
    } catch (error) {
      toast(error.message, true);
    }
  });
  els.bgmSeekSlider.addEventListener("pointerup", () => {
    bgmScrubbing = false;
  });
  els.bgmSeekSlider.addEventListener("pointercancel", () => {
    bgmScrubbing = false;
  });
}

if (els.bgmAddForm) {
  els.bgmAddForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const val = els.bgmUrlInput?.dataset.videoId || els.bgmUrlInput?.value.trim() || "";
    if (!val) {
      toast("Tempel tautan lagu atau klik Cari", true);
      els.bgmUrlInput?.focus();
      return;
    }
    void addBgmTrack(val);
  });
}

if (els.bgmUrlInput) {
  els.bgmUrlInput.addEventListener("input", () => {
    delete els.bgmUrlInput.dataset.videoId;
  });
}

if (els.bgmTrackList) {
  els.bgmTrackList.addEventListener("click", async (event) => {
    const removeBtn = event.target.closest("[data-remove-bgm]");
    if (removeBtn) {
      const trackId = removeBtn.dataset.removeBgm;
      if (!trackId) return;
      removeBtn.disabled = true;
      try {
        const response = await fetch(`/api/bgm/tracks/${encodeURIComponent(trackId)}`, { method: "DELETE" });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
        if (latest && data?.bgm) {
          latest.bgm = data.bgm;
          renderNow(latest);
          renderSettings(latest);
        }
        toast("Lagu dihapus dari musik latar");
      } catch (error) {
        toast(error.message, true);
        removeBtn.disabled = false;
      }
      return;
    }

    const selectBtn = event.target.closest("[data-select-bgm]");
    if (!selectBtn || selectBtn.disabled) return;
    const trackId = selectBtn.dataset.selectBgm;
    if (!trackId) return;
    selectBtn.disabled = true;
    try {
      const res = await post("/api/bgm/select", { trackId });
      if (latest && res?.bgm) {
        latest.bgm = res.bgm;
        renderNow(latest);
        renderSettings(latest);
      }
    } catch (error) {
      toast(error.message, true);
    } finally {
      if (latest) renderBgmSettings(latest);
    }
  });
}

if (els.bgmVolumeSlider) {
  els.bgmVolumeSlider.addEventListener("pointerdown", () => {
    bgmVolumeInteracting = true;
  });
  els.bgmVolumeSlider.addEventListener("input", () => {
    setSliderFill(els.bgmVolumeSlider);
    if (els.bgmVolumeValue) els.bgmVolumeValue.textContent = `${els.bgmVolumeSlider.value}%`;
  });
  const sendBgmVolume = async (next, successMessage = "") => {
    const seq = ++bgmVolumeReqSeq;
    bgmVolumePendingCount += 1;
    if (latest?.bgm) latest.bgm.volume = next;
    els.bgmVolumeSlider.value = String(next);
    setSliderFill(els.bgmVolumeSlider);
    if (els.bgmVolumeValue) els.bgmVolumeValue.textContent = `${next}%`;
    try {
      const res = await post("/api/bgm/volume", { volume: next });
      if (latest && res?.bgm && seq === bgmVolumeReqSeq) {
        latest.bgm = res.bgm;
        renderSettings(latest);
      }
      if (successMessage) toast(successMessage);
    } catch (error) {
      toast(error.message, true);
    } finally {
      bgmVolumePendingCount = Math.max(0, bgmVolumePendingCount - 1);
      if (latest && bgmVolumePendingCount === 0 && !bgmVolumeInteracting) {
        renderBgmSettings(latest);
      }
    }
  };
  const commitBgmVol = () => {
    bgmVolumeInteracting = false;
    return sendBgmVolume(Number(els.bgmVolumeSlider.value));
  };
  const stepBgmVolume = (delta) => {
    const current = Number(latest?.bgm?.volume ?? els.bgmVolumeSlider.value) || 35;
    const next = Math.max(10, Math.min(100, Math.round((current + delta) / 5) * 5));
    return sendBgmVolume(next, `Volume musik latar ${next}%.`);
  };
  els.bgmVolDown?.addEventListener("click", () => void stepBgmVolume(-10));
  els.bgmVolUp?.addEventListener("click", () => void stepBgmVolume(10));
  els.bgmVolumeSlider.addEventListener("change", () => void commitBgmVol());
  els.bgmVolumeSlider.addEventListener("pointerup", () => {
    bgmVolumeInteracting = false;
  });
  els.bgmVolumeSlider.addEventListener("pointercancel", () => {
    bgmVolumeInteracting = false;
  });
}

if (els.nowCard) {
  els.nowCard.addEventListener("click", async (event) => {
    const btn = event.target.closest("[data-bgm-action]");
    if (!btn) return;
    const act = btn.dataset.bgmAction;
    if (act === "settings") {
      openBgmModal();
      return;
    }
    if (act === "toggle") {
      await toggleBgm();
      return;
    }
    if (act === "next") {
      btn.disabled = true;
      try {
        const res = await post("/api/bgm/next", {});
        if (latest && res?.bgm) {
          latest.bgm = res.bgm;
          renderNow(latest);
          renderSettings(latest);
        }
        toast("Memutar lagu latar berikutnya");
      } catch (error) {
        toast(error.message, true);
      } finally {
        btn.disabled = false;
      }
    }
  });
}

els.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(liveSearchTimer);
  clearTimeout(typingMirrorTimer);
  clearSuggestions();
  lastSearchKey = "";
  const raw = els.searchQuery.value.trim();
  if (raw.length < 2) {
    toast("Kata kunci minimal 2 karakter.", true);
    els.searchQuery.focus();
    return;
  }
  void runSearch(raw, { live: false });
});

els.searchQuery.addEventListener("input", () => {
  clearTimeout(suggestTimer);
  clearTimeout(liveSearchTimer);
  clearTimeout(typingMirrorTimer);
  const raw = els.searchQuery.value.trim();
  if (raw.length < 2 || /^https?:\/\//i.test(raw)) {
    clearSuggestions();
    if (searchAbort) searchAbort.abort();
    lastSearchKey = "";
    if (!raw.length) {
      els.searchResults.classList.remove("is-loading");
      els.searchResults.replaceChildren();
      void syncSearchMirror({
        query: "",
        pitch: getPitch(),
        loading: false,
        error: null,
        highlightedIndex: -1,
        scrollRatio: 0,
        results: [],
      });
    } else if (raw.length === 1) {
      void syncSearchMirror(
        { query: raw, pitch: getPitch(), loading: false, error: null },
        { typing: true },
      );
    }
    return;
  }
  typingMirrorTimer = setTimeout(() => {
    void syncSearchMirror(
      { query: raw, pitch: getPitch(), loading: true, error: null },
      { typing: true },
    );
  }, 90);
  suggestTimer = setTimeout(() => {
    void requestSuggestions(els.searchQuery.value);
  }, 160);
  liveSearchTimer = setTimeout(() => {
    void runSearch(raw, { live: true });
  }, 360);
});

els.searchKaraoke.addEventListener("change", () => {
  const raw = els.searchQuery.value.trim();
  if (raw.length >= 2 && !/^https?:\/\//i.test(raw)) {
    lastSearchKey = "";
    void runSearch(raw, { live: true });
  }
});

if (els.searchPreviewVideo) {
  els.searchPreviewVideo.addEventListener("playing", () => {
    if (els.searchPreviewStatus) els.searchPreviewStatus.textContent = "Sedang diputar";
  });
  els.searchPreviewVideo.addEventListener("pause", () => {
    if (els.searchPreviewStatus && !els.searchPreviewVideo.ended) {
      els.searchPreviewStatus.textContent = "Dijeda";
    }
  });
  els.searchPreviewVideo.addEventListener("waiting", () => {
    if (els.searchPreviewStatus) els.searchPreviewStatus.textContent = "Memuat audio...";
  });
  els.searchPreviewVideo.addEventListener("error", () => {
    if (els.searchPreviewStatus && els.searchPreviewVideo.getAttribute("src")) {
      els.searchPreviewStatus.textContent = "Pratinjau tidak tersedia.";
    }
  });
}

if (els.searchPreviewPick) {
  els.searchPreviewPick.addEventListener("click", () => {
    if (previewResult) chooseSearchResult(previewResult);
  });
}

if (els.searchPreviewClose) {
  els.searchPreviewClose.addEventListener("click", closeSearchPreview);
}

for (const input of [els.song1, els.song2, els.replaceUrl]) {
  input?.addEventListener("input", () => {
    delete input.dataset.videoId;
  });
}

function looksLikeSongLink(text) {
  const value = String(text || "").trim();
  if (!value) return false;
  if (/^[A-Za-z0-9_-]{11}$/.test(value)) return true;
  return /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be|youtube-nocookie\.com)\//i.test(value);
}

function attachInlineSearch(input, kind) {
  if (!input) return;
  const owner = `inline:${kind}`;
  const panel = document.createElement("div");
  panel.className = "inline-search-results";
  panel.hidden = true;
  panel.setAttribute("role", "listbox");
  panel.setAttribute("aria-label", "Hasil pencarian lagu");
  const host = input.closest(".input-row") || input.parentElement;
  host?.append(panel);
  input.setAttribute("aria-haspopup", "listbox");
  input.setAttribute("aria-expanded", "false");

  const state = {
    timer: null,
    blurTimer: null,
    token: 0,
    controller: null,
    lastQuery: "",
    results: [],
    activeIndex: -1,
  };

  function getInlineScrollRatio() {
    const maxScroll = panel.scrollHeight - panel.clientHeight;
    if (maxScroll <= 0) return 0;
    return Math.min(1, Math.max(0, panel.scrollTop / maxScroll));
  }

  function mirrorInline(overrides = {}, options = {}) {
    if (!mirrorPreferred || els.searchDialog?.open) return;
    mirrorOwner = owner;
    mirrorActive = true;
    void syncSearchMirror(overrides, options);
  }

  function hide({ keepMirror = false } = {}) {
    clearTimeout(state.timer);
    clearTimeout(state.blurTimer);
    if (state.controller) {
      state.controller.abort();
      state.controller = null;
    }
    panel.hidden = true;
    state.activeIndex = -1;
    input.setAttribute("aria-expanded", "false");
    if (!keepMirror) hideSearchMirrorOnTv(owner);
  }

  const controllerHandle = { hide, isOpen: () => !panel.hidden };
  inlineSearchControllers.add(controllerHandle);

  function showStatus(message, isError = false) {
    const status = document.createElement("p");
    status.className = `inline-search-status${isError ? " is-error" : ""}`;
    status.textContent = message;
    panel.replaceChildren(status);
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  function paintActive(items) {
    items.forEach((item, index) => {
      const active = index === state.activeIndex;
      item.classList.toggle("is-active", active);
      const option = item.querySelector(".inline-result-pick");
      if (option) option.setAttribute("aria-selected", String(active));
      if (active) item.scrollIntoView({ block: "nearest" });
    });
    if (mirrorActive && mirrorOwner === owner) {
      void syncSearchMirror(
        { highlightedIndex: state.activeIndex, scrollRatio: getInlineScrollRatio() },
        { light: true },
      );
    }
  }

  function pick(result) {
    hide();
    if (kind === "bgm") {
      input.value = "";
      delete input.dataset.videoId;
      void addBgmTrack(result.videoId, result.title);
      return;
    }
    input.value = result.title || "";
    input.dataset.videoId = result.videoId;
    syncClearButtons();
    if (kind === "song1") {
      prewarmSongVideo(result.videoId);
      els.song2?.focus();
    } else if (kind === "replace") {
      prewarmSongVideo(result.videoId);
      els.replaceSubmit?.focus();
    } else {
      input.focus();
    }
  }

  function renderResults() {
    if (!state.results.length) {
      showStatus("Tidak ada hasil. Coba kata kunci lain.");
      return;
    }
    panel.replaceChildren();
    state.results.forEach((result, index) => {
      const row = document.createElement("div");
      row.className = "inline-result";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "inline-result-pick";
      btn.setAttribute("role", "option");
      btn.setAttribute("aria-selected", "false");

      const num = document.createElement("span");
      num.className = "inline-result-num";
      num.textContent = String(index + 1);

      const text = document.createElement("span");
      text.className = "inline-result-text";
      const title = document.createElement("span");
      title.className = "inline-result-title";
      title.textContent = result.title || "Tanpa judul";
      const meta = document.createElement("span");
      meta.className = "inline-result-meta";
      meta.textContent = [result.channel, result.duration ? formatDuration(result.duration) : ""]
        .filter(Boolean)
        .join(" \u00b7 ");
      text.append(title, meta);
      btn.append(num, text);

      const thumbBtn = createThumbZoomButton(result, { width: 104, height: 58 });

      const syncHighlight = () => {
        if (!mirrorActive || mirrorOwner !== owner) return;
        clearTimeout(highlightTimer);
        highlightTimer = setTimeout(() => {
          if (!mirrorActive || mirrorOwner !== owner) return;
          void syncSearchMirror(
            { highlightedIndex: index, scrollRatio: getInlineScrollRatio() },
            { light: true },
          );
        }, 80);
      };
      btn.addEventListener("mouseenter", syncHighlight);
      btn.addEventListener("focus", syncHighlight);
      thumbBtn.addEventListener("mouseenter", syncHighlight);
      btn.addEventListener("click", () => pick(result));
      row.append(thumbBtn, btn);
      panel.append(row);
    });
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }

  async function runInlineSearch() {
    const query = input.value.trim();
    if (query.length < 2 || looksLikeSongLink(query) || /^https?:\/\//i.test(query)) {
      hide();
      return;
    }
    const token = ++state.token;
    if (state.controller) state.controller.abort();
    const controller = new AbortController();
    state.controller = controller;
    const pitch = kind === "bgm" ? "" : getPitch();
    showStatus("Mencari lagu...");
    if (!state.results.length) {
      mirrorInline({
        query,
        pitch,
        loading: true,
        error: null,
        highlightedIndex: -1,
        scrollRatio: 0,
        results: [],
      });
    } else {
      mirrorInline({ query, pitch, loading: true, error: null }, { typing: true });
    }
    const params = new URLSearchParams({ q: query });
    if (pitch) params.set("pitch", pitch);
    if (kind === "bgm") params.set("bgm", "1");
    else params.set("karaoke", "1");
    try {
      const response = await fetch(`/api/search?${params.toString()}`, { signal: controller.signal });
      const data = await response.json().catch(() => ({}));
      if (token !== state.token) return;
      if (!response.ok) throw new Error(data.error || "Pencarian gagal. Coba lagi.");
      state.results = Array.isArray(data.results) ? data.results : [];
      state.lastQuery = query;
      state.activeIndex = -1;
      renderResults();
      panel.scrollTop = 0;
      mirrorInline({
        query: data.query || query,
        pitch: data.pitch || pitch,
        loading: false,
        error: null,
        highlightedIndex: -1,
        scrollRatio: 0,
        results: state.results,
      });
    } catch (error) {
      if (error?.name === "AbortError" || token !== state.token) return;
      state.results = [];
      showStatus(error.message, true);
      mirrorInline({
        query,
        pitch,
        loading: false,
        error: error.message,
        highlightedIndex: -1,
        scrollRatio: 0,
        results: [],
      });
    }
  }

  input.addEventListener("input", () => {
    clearTimeout(state.timer);
    clearTimeout(typingMirrorTimer);
    const query = input.value.trim();
    if (looksLikeSongLink(query) || /^https?:\/\//i.test(query) || query.length < 2) {
      state.token += 1;
      hide();
      return;
    }
    const pitch = kind === "bgm" ? "" : getPitch();
    typingMirrorTimer = setTimeout(() => {
      mirrorInline({ query, pitch, loading: true, error: null }, { typing: true });
    }, 90);
    state.timer = setTimeout(() => {
      void runInlineSearch();
    }, 350);
  });

  input.addEventListener("focus", () => {
    clearTimeout(state.blurTimer);
    const query = input.value.trim();
    if (input.dataset.videoId || query.length < 2 || looksLikeSongLink(query) || /^https?:\/\//i.test(query)) return;
    if (state.lastQuery === query && state.results.length > 0) {
      renderResults();
      mirrorInline({
        query,
        pitch: kind === "bgm" ? "" : getPitch(),
        loading: false,
        error: null,
        highlightedIndex: state.activeIndex,
        scrollRatio: getInlineScrollRatio(),
        results: state.results,
      });
      return;
    }
    clearTimeout(state.timer);
    state.timer = setTimeout(() => {
      void runInlineSearch();
    }, 150);
  });

  function scheduleHideOnFocusLeave() {
    clearTimeout(state.blurTimer);
    state.blurTimer = setTimeout(() => {
      if (panel.hidden || els.thumbDialog?.open) return;
      const active = document.activeElement;
      if (active === input || panel.contains(active) || host?.contains(active)) return;
      hide();
    }, 180);
  }

  host?.addEventListener("focusout", () => {
    if (!panel.hidden) scheduleHideOnFocusLeave();
  });

  input.addEventListener("blur", () => {
    clearTimeout(state.timer);
    scheduleHideOnFocusLeave();
  });

  input.addEventListener("keydown", (event) => {
    if (panel.hidden) return;
    const items = [...panel.querySelectorAll(".inline-result")];
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!items.length) return;
      event.preventDefault();
      const dir = event.key === "ArrowDown" ? 1 : -1;
      state.activeIndex = (state.activeIndex + dir + items.length) % items.length;
      paintActive(items);
    } else if (event.key === "Enter" && state.activeIndex >= 0 && state.results[state.activeIndex]) {
      event.preventDefault();
      pick(state.results[state.activeIndex]);
    } else if (event.key === "Escape") {
      hide();
    }
  });

  panel.addEventListener(
    "scroll",
    () => {
      if (!mirrorActive || mirrorOwner !== owner || !state.results.length) return;
      clearTimeout(scrollMirrorTimer);
      scrollMirrorTimer = setTimeout(() => {
        if (!mirrorActive || mirrorOwner !== owner) return;
        void syncSearchMirror({ scrollRatio: getInlineScrollRatio() }, { light: true });
      }, 60);
    },
    { passive: true },
  );

  panel.addEventListener("pointerdown", (event) => {
    event.preventDefault();
  });

  document.addEventListener("click", (event) => {
    if (els.thumbDialog && event.target instanceof Node && els.thumbDialog.contains(event.target)) {
      return;
    }
    if (!panel.contains(event.target) && event.target !== input) hide();
  });
}

attachInlineSearch(els.song1, "song1");
attachInlineSearch(els.song2, "song2");
attachInlineSearch(els.replaceUrl, "replace");
attachInlineSearch(els.bgmUrlInput, "bgm");

els.searchClose.addEventListener("click", () => els.searchDialog.close());

if (els.searchMirrorToggle) {
  els.searchMirrorToggle.addEventListener("click", () => {
    mirrorPreferred = !mirrorActive;
    try {
      localStorage.setItem("karaoke_search_mirror", mirrorPreferred ? "1" : "0");
    } catch {
      // Abaikan jika penyimpanan lokal diblokir.
    }
    if (!mirrorPreferred) {
      hideSearchMirrorOnTv();
      return;
    }
    mirrorOwner = "dialog";
    mirrorActive = true;
    updateMirrorButton();
    void syncSearchMirror();
  });
}

els.pitchPicker.addEventListener("change", () => {
  paintPitch();
  lastSearchKey = "";
  if (els.searchQuery.value.trim().length >= 2) {
    els.searchForm.requestSubmit();
  } else if (mirrorActive) {
    void syncSearchMirror({ pitch: getPitch() }, { typing: true });
  }
});

els.tableCustomToggle.addEventListener("click", toggleCustomTable);

els.searchDialog.addEventListener("close", () => {
  clearSuggestions();
  closeSearchPreview();
  clearTimeout(liveSearchTimer);
  clearTimeout(typingMirrorTimer);
  if (searchAbort) searchAbort.abort();
  searchTarget = null;
  els.searchResults.removeAttribute("aria-busy");
  els.searchResults.classList.remove("is-loading");
  hideSearchMirrorOnTv("dialog");
});

els.searchResults.addEventListener("scroll", () => {
  if (!mirrorActive || !lastSearchState.results.length) return;
  clearTimeout(scrollMirrorTimer);
  scrollMirrorTimer = setTimeout(() => {
    void syncSearchMirror({ scrollRatio: getSearchScrollRatio() }, { light: true });
  }, 60);
}, { passive: true });

document.addEventListener("click", (event) => {
  const clearBtn = event.target.closest("button[data-clear-input]");
  if (clearBtn) {
    const targetName = clearBtn.dataset.clearInput;
    const input = els[targetName];
    if (!input) return;
    input.value = "";
    delete input.dataset.videoId;
    for (const ctrl of inlineSearchControllers) ctrl.hide();
    syncClearButtons();
    input.focus();
    return;
  }
  const button = event.target.closest("button[data-search]");
  if (!button) return;
  openSearch(button.dataset.search);
});

for (const name of ["song1", "song2"]) {
  els[name]?.addEventListener("input", syncClearButtons);
}

for (const formEl of [els.form, els.replaceForm, els.bgmAddForm].filter(Boolean)) {
  formEl.addEventListener("focusin", (event) => {
    if (window.innerWidth > 1120) return;
    const field = event.target?.closest?.("input, textarea");
    if (!field) return;
    setTimeout(() => {
      if (document.activeElement === field) {
        field.scrollIntoView({ block: "center", behavior: "smooth" });
      }
    }, 280);
  });
}

els.form.addEventListener("reset", () => {
  for (const ctrl of inlineSearchControllers) ctrl.hide();
  delete els.song1.dataset.videoId;
  delete els.song2.dataset.videoId;
  resetTablePicker();
  requestAnimationFrame(syncClearButtons);
});

els.form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (els.issueButton?.disabled) return;
  for (const ctrl of inlineSearchControllers) ctrl.hide();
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

  const songs = [els.song1, els.song2]
    .map((input) => input.dataset.videoId || input.value.trim())
    .filter(Boolean);
  if (!songs.length) {
    toast("Isi minimal satu lagu terlebih dahulu.", true);
    return;
  }

  let startNewTableSession = false;
  const openRecap = findOpenTableRecap(label);
  if (openRecap) {
    if (openRecap.activeCount === 0 && tableRecapDecision === "new") {
      startNewTableSession = true;
    } else if (tableRecapDecision === "same") {
      startNewTableSession = false;
    } else {
      const choice = await openTableRecapDialog(openRecap);
      if (choice === "cancel") {
        if (els.label.hidden) {
          els.tablePicker.querySelector(".table-choice.is-selected, .table-choice")?.focus();
        } else {
          els.label.focus();
        }
        return;
      }
      startNewTableSession = choice === "new";
    }
  }

  els.issueButton.disabled = true;
  els.issueButton.textContent = "Mengirim...";
  try {
    const res = await post("/api/tickets", { label, songs, startNewTableSession });
    tableRecapDecision = null;
    els.form.reset();
    els.song1.focus();
    toast(
      res?.separatedPreviousSession
        ? `Catatan lama ${label} dipisahkan. Tiket tamu baru diterbitkan.`
        : `Tiket ${label} diterbitkan`,
    );
  } catch (error) {
    toast(error.message, true);
  } finally {
    els.issueButton.disabled = false;
    els.issueButton.textContent = "Terbitkan Tiket";
  }
});

els.playNext.addEventListener("click", async () => {
  els.playNext.disabled = true;
  try {
    const data = await post("/api/play/next");
    if (data.waiting) {
      toast(data.message || "Belum ada lagu siap. Tunggu proses penyiapan selesai");
    } else if (data.advanced) {
      toast("Berpindah ke lagu berikutnya");
    } else {
      toast("Lagu dari antrian mulai diputar");
    }
  } catch (error) {
    toast(error.message, true);
  } finally {
    if (latest) render(latest);
  }
});

if (els.ringBell) {
  els.ringBell.addEventListener("click", async () => {
    els.ringBell.disabled = true;
    try {
      await post("/api/display/bell", {});
      toast("Bel panggilan dibunyikan di layar TV.");
    } catch (error) {
      toast(error.message, true);
    } finally {
      setTimeout(() => {
        if (latest) renderDisplayPrefs(latest);
        else els.ringBell.disabled = false;
      }, 1000);
    }
  });
}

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

function confirmRestart() {
  if (!latest?.current) return;
  void openConfirm({
    title: "Ulang Lagu dari Awal",
    message: "Lagu yang sedang diputar akan dimulai ulang dari detik 0:00",
    confirmLabel: "Ya, Ulang Lagu",
    danger: false,
  }).then((ok) => {
    if (ok) void postPlayback("restart", {}, "Lagu diulang dari awal.");
  });
}

async function commitTvVolume(payload, successMessage = "") {
  const seq = ++volumeReqSeq;
  volumePendingCount += 1;
  if (latest?.playback) {
    if (typeof payload.volume === "number" && Number.isFinite(payload.volume)) {
      latest.playback.volume = payload.volume;
    }
    if (typeof payload.muted === "boolean") {
      latest.playback.muted = payload.muted;
    }
  }
  try {
    const data = await post("/api/play/volume", payload);
    if (data?.playback && latest && seq === volumeReqSeq) {
      latest.playback = data.playback;
    }
    if (successMessage) toast(successMessage);
  } catch (error) {
    toast(error.message, true);
  } finally {
    volumePendingCount = Math.max(0, volumePendingCount - 1);
    if (latest) updatePlayerUI(latest.playback);
  }
}

function stepTvVolume(delta) {
  const rawCurrent = latest?.playback?.volume;
  const current = rawCurrent !== undefined && rawCurrent !== null ? Number(rawCurrent) : 100;
  const next = Math.max(0, Math.min(100, Math.round((current + delta) / 5) * 5));
  const slider = els.nowCard.querySelector("[data-player-volume]");
  const label = els.nowCard.querySelector("[data-player-volume-value]");
  if (slider) {
    slider.value = String(next);
    setSliderFill(slider);
  }
  if (label) label.textContent = `${next}%`;
  void commitTvVolume({ volume: next, muted: next === 0 }, `Volume TV ${next}%.`);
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
    confirmRestart();
    return;
  }
  const retryBtn = event.target.closest("[data-player-retry]");
  if (retryBtn) {
    retryBtn.disabled = true;
    void post("/api/play/retry", {})
      .then(() => toast("Memuat ulang lagu di layar TV"))
      .catch((error) => toast(error.message, true))
      .finally(() => {
        if (retryBtn.isConnected) retryBtn.disabled = false;
      });
    return;
  }
  if (event.target.closest("[data-player-vol-down]")) {
    stepTvVolume(-10);
    return;
  }
  if (event.target.closest("[data-player-vol-up]")) {
    stepTvVolume(10);
    return;
  }
  if (event.target.closest("[data-player-mute]")) {
    const muted = !latest?.playback?.muted;
    void commitTvVolume({ muted }, muted ? "Suara TV dimatikan." : "Suara TV dinyalakan.");
  }
});

els.nowCard.addEventListener("pointerdown", (event) => {
  if (event.target.closest("[data-player-volume]")) {
    volumeInteracting = true;
  }
});
els.nowCard.addEventListener("pointerup", (event) => {
  if (event.target.closest("[data-player-volume]")) {
    volumeInteracting = false;
  }
});
els.nowCard.addEventListener("pointercancel", (event) => {
  if (event.target.closest("[data-player-volume]")) {
    volumeInteracting = false;
  }
});

els.nowCard.addEventListener("input", (event) => {
  const seek = event.target.closest("[data-player-seek]");
  if (seek) {
    scrubbing = true;
    setSliderFill(seek);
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
    setSliderFill(volume);
    const value = Number(volume.value);
    const label = els.nowCard.querySelector("[data-player-volume-value]");
    if (label) label.textContent = `${value}%`;
    clearTimeout(volumeTimer);
    volumeTimer = setTimeout(() => {
      void commitTvVolume({ volume: value, muted: value === 0 });
    }, 250);
  }
});

els.nowCard.addEventListener("change", (event) => {
  const seek = event.target.closest("[data-player-seek]");
  if (seek) {
    const pos = Number(seek.value);
    if (latest?.playback) {
      latest.playback.position = pos;
      latest.playback.positionAt = new Date().toISOString();
    }
    scrubbing = true;
    void postPlayback("seek", { position: pos }).finally(() => {
      scrubbing = false;
      if (latest?.playback) updatePlayerUI(latest.playback);
    });
    return;
  }
  const volume = event.target.closest("[data-player-volume]");
  if (volume) {
    volumeInteracting = false;
    clearTimeout(volumeTimer);
    const value = Number(volume.value);
    void commitTvVolume({ volume: value, muted: value === 0 });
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
    confirmRestart();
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

    if (action === "replace-search") {
      const slotNo = Number(button.dataset.slot);
      const currentTitle =
        latest?.current?.ticketId === ticketId && latest.current.slotNo === slotNo
          ? latest.current.title
          : latest?.queue
              ?.find((item) => item.id === ticketId)
              ?.slots?.find((item) => item.slotNo === slotNo)?.title;
      openReplace(ticketId, slotNo, {
        prefillQuery: cleanSearchSeedFromTitle(currentTitle),
        autoSearch: true,
      });
      return;
    }

    if (action === "retry-slot") {
      const slotNo = Number(button.dataset.slot);
      button.disabled = true;
      try {
        await post(`/api/tickets/${encodeURIComponent(ticketId)}/slots/${encodeURIComponent(slotNo)}/retry`, {});
        toast("Menyiapkan ulang lagu");
      } finally {
        if (button.isConnected) button.disabled = false;
      }
      return;
    }

    if (action === "remove-slot") {
      const slotNo = Number(button.dataset.slot);
      const ticket = latest?.queue.find((item) => item.id === ticketId);
      const slot = ticket?.slots.find((item) => item.slotNo === slotNo);
      const title = slot?.title || "lagu ini";
      const isPlayingNow =
        (latest?.current?.ticketId === ticketId && latest.current.slotNo === slotNo) ||
        (latest?.intro?.ticketId === ticketId && latest.intro.slotNo === slotNo);
      const otherActive = (ticket?.slots || []).some(
        (item) =>
          item.slotNo !== slotNo &&
          (["ready", "preparing", "playing"].includes(item.status) || Boolean(item.pending)),
      );
      const consequence = isPlayingNow
        ? (otherActive ? " Lagu lain di tiket ini tetap lanjut." : " Tiket ini selesai.")
        : (otherActive ? " Lagu lain di tiket ini tetap jalan." : " Tiket ini keluar dari antrian.");
      const ok = await openConfirm({
        title: "Hapus Lagu dari Antrian",
        message: (isPlayingNow
          ? `Lagu "${title}" akan dihentikan dan dihapus dari antrian.`
          : `Lagu "${title}" akan dihapus dari antrian.`) + consequence,
        confirmLabel: "Hapus Lagu",
        danger: true,
      });
      if (!ok) return;
      button.disabled = true;
      try {
        const response = await fetch(
          `/api/tickets/${encodeURIComponent(ticketId)}/slots/${encodeURIComponent(slotNo)}`,
          { method: "DELETE" },
        );
        const data = await response.json().catch(() => ({}));
        if (!response.ok) {
          if (response.status === 401 || response.status === 402) void bootOperator();
          throw new Error(data.error || "Gagal menghapus lagu.");
        }
        toast("Lagu dihapus dari antrian");
      } finally {
        if (button.isConnected) button.disabled = false;
      }
      return;
    }

    if (action === "move-up" || action === "move-down") {
      const direction = action === "move-up" ? "up" : "down";
      button.disabled = true;
      try {
        await post(`/api/tickets/${encodeURIComponent(ticketId)}/move`, { direction });
        toast(direction === "up" ? "Tiket dipindah ke atas" : "Tiket dipindah ke bawah");
        const restoreFocus = () => {
          if (document.activeElement && document.activeElement !== document.body) return;
          const escapedId = CSS.escape(ticketId);
          const sameDirection = document.querySelector(
            `button[data-action="${action}"][data-ticket="${escapedId}"]`,
          );
          const otherDirection = document.querySelector(
            `button[data-action="${direction === "up" ? "move-down" : "move-up"}"][data-ticket="${escapedId}"]`,
          );
          const target =
            sameDirection && !sameDirection.disabled ? sameDirection : otherDirection;
          target?.focus({ preventScroll: true });
        };
        requestAnimationFrame(restoreFocus);
        setTimeout(restoreFocus, 80);
      } finally {
        if (button.isConnected) button.disabled = false;
      }
      return;
    }

    if (action === "defer") {
      const ticket = latest?.queue.find((item) => item.id === ticketId);
      const rep = findDeferReplacement(latest, ticketId);
      if (!ticket || !rep) {
        toast("Belum ada antrian lain di bawahnya untuk menggantikan giliran ini.", true);
        return;
      }
      if (latest?.current?.ticketId === ticketId) {
        const ok = await openConfirm({
          title: `Tunda Giliran #${padNumber(ticket.number)}`,
          message: `Lagu ${ticket.label} dihentikan sementara tanpa dihapus. Antrian #${padNumber(rep.number)} (${rep.label}) langsung naik, dan #${padNumber(ticket.number)} otomatis ditempatkan tepat di bawahnya.`,
          confirmLabel: "Tunda 1 Giliran",
        });
        if (!ok) return;
      }
      button.disabled = true;
      try {
        const res = await post(`/api/tickets/${encodeURIComponent(ticketId)}/defer`, {});
        toast(`#${padNumber(ticket.number)} ditunda ke bawah #${padNumber(res.replacementNumber)}`);
      } finally {
        if (button.isConnected) button.disabled = false;
      }
      return;
    }

    if (action === "recall") {
      const ticket = latest?.queue.find((item) => item.id === ticketId);
      if (!ticket) return;
      let forceInterrupt = false;
      if (latest?.current) {
        const ok = await openConfirm({
          title: `Kembalikan #${padNumber(ticket.number)} ke Panggung`,
          message: `Lagu #${padNumber(latest.current.number)} (${latest.current.label}) akan dijeda sementara dan disimpan utuh di urutan berikutnya, lalu #${padNumber(ticket.number)} langsung naik ke panggung.`,
          confirmLabel: "Kembalikan Sekarang",
        });
        if (!ok) return;
        forceInterrupt = true;
      }
      button.disabled = true;
      try {
        const res = await post(`/api/tickets/${encodeURIComponent(ticketId)}/recall`, {
          forceInterrupt,
        });
        toast(
          res.mode === "stage"
            ? `#${padNumber(ticket.number)} dikembalikan ke panggung`
            : `#${padNumber(ticket.number)} ditempatkan di urutan berikutnya`,
        );
      } finally {
        if (button.isConnected) button.disabled = false;
      }
      return;
    }

    if (action === "restore" || action === "restore-slot") {
      const slotNo = button.dataset.slot ? Number(button.dataset.slot) : null;
      const wantsForce = button.dataset.force === "1";
      const allTickets = [...(latest?.queue || []), ...(latest?.history || [])];
      const ticket = allTickets.find((item) => item.id === ticketId);
      if (wantsForce && latest?.current && ticket) {
        const ok = await openConfirm({
          title: `Naikkan #${padNumber(ticket.number)} Sekarang`,
          message: `Lagu #${padNumber(latest.current.number)} (${latest.current.label}) akan dijeda sementara dan disimpan utuh tepat di bawah #${padNumber(ticket.number)}.`,
          confirmLabel: "Naik Sekarang",
        });
        if (!ok) return;
      }
      button.disabled = true;
      try {
        const res = await post(`/api/tickets/${encodeURIComponent(ticketId)}/restore`, {
          slotNo,
          forceInterrupt: wantsForce,
        });
        if (recentSkipped?.ticketId === ticketId) recentSkipped = null;
        dismissedUndoIds.delete(ticketId);
        if (latest) renderQueueUndoBar(latest);
        toast(
          res.mode === "stage"
            ? "Tiket dipulihkan ke panggung"
            : "Tiket dipulihkan ke urutan berikutnya",
        );
      } finally {
        if (button.isConnected) button.disabled = false;
      }
      return;
    }

    if (action === "dismiss-undo") {
      dismissedUndoIds.add(ticketId);
      if (recentSkipped?.ticketId === ticketId) recentSkipped = null;
      if (latest) renderQueueUndoBar(latest);
      return;
    }

    if (action === "skip") {
      const ok = await openConfirm({
        title: "Lewati Lagu Sekarang",
        message: "Lagu yang sedang berjalan akan dihentikan dan antrian langsung lanjut",
        confirmLabel: "Lewati Lagu",
        danger: true,
      });
      if (!ok) return;
      const skipTicket = latest?.queue.find((item) => item.id === ticketId);
      const skipSlotNo =
        latest?.intro?.ticketId === ticketId
          ? latest.intro.slotNo
          : latest?.current?.ticketId === ticketId
            ? latest.current.slotNo
            : null;
      await post(`/api/tickets/${ticketId}/skip`);
      if (skipTicket) {
        recentSkipped = {
          ticketId,
          number: skipTicket.number,
          label: skipTicket.label,
          slotNo: skipSlotNo,
          kind: "skip",
          at: Date.now(),
        };
        dismissedUndoIds.delete(ticketId);
        if (recentSkippedTimer) clearTimeout(recentSkippedTimer);
        recentSkippedTimer = setTimeout(() => {
          recentSkipped = null;
          if (latest) renderQueueUndoBar(latest);
        }, 91_000);
        if (latest) renderQueueUndoBar(latest);
      }
      toast("Lagu dilewati");
      return;
    }

    if (action === "noshow") {
      const ok = await openConfirm({
        title: "Lewati Giliran Tiket",
        message: "Tiket ini akan dikeluarkan dari antrian aktif karena tamu belum siap",
        confirmLabel: "Lewati Tiket",
        danger: true,
      });
      if (!ok) return;
      const skipTicket = latest?.queue.find((item) => item.id === ticketId);
      await post(`/api/tickets/${ticketId}/no-show`);
      if (skipTicket) {
        recentSkipped = {
          ticketId,
          number: skipTicket.number,
          label: skipTicket.label,
          slotNo: null,
          kind: "noshow",
          at: Date.now(),
        };
        dismissedUndoIds.delete(ticketId);
        if (recentSkippedTimer) clearTimeout(recentSkippedTimer);
        recentSkippedTimer = setTimeout(() => {
          recentSkipped = null;
          if (latest) renderQueueUndoBar(latest);
        }, 91_000);
        if (latest) renderQueueUndoBar(latest);
      }
      toast("Tiket dilewati");
      return;
    }

    if (action === "void") {
      const ok = await openConfirm({
        title: "Batalkan Tiket",
        message: "Tiket dibatalkan dan lagu yang belum diputar tidak akan dijalankan",
        confirmLabel: "Batalkan Tiket",
        danger: true,
      });
      if (!ok) return;
      await post(`/api/tickets/${ticketId}/void`);
      toast("Tiket dibatalkan");
    }
  } catch (error) {
    toast(error.message, true);
  }
});

els.replaceForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!replaceTarget) return;
  const url = els.replaceUrl.dataset.videoId || els.replaceUrl.value.trim();
  if (!url) return;

  const isPlaying =
    latest?.current?.ticketId === replaceTarget.ticketId &&
    latest.current.slotNo === replaceTarget.slotNo;
  els.replaceSubmit.disabled = true;
  els.replaceSubmit.textContent = "Mengganti...";
  try {
    await post(
      `/api/tickets/${replaceTarget.ticketId}/slots/${replaceTarget.slotNo}/replace`,
      { url },
    );
    closeReplace();
    toast(
      isPlaying
        ? "Lagu pengganti sedang disiapkan. Lagu yang diputar tetap jalan sampai pengganti siap, lalu langsung diganti."
        : "Lagu pengganti sedang disiapkan. Nomor antrian tidak berubah.",
    );
  } catch (error) {
    toast(error.message, true);
  } finally {
    els.replaceSubmit.disabled = false;
    els.replaceSubmit.textContent = "Ganti Lagu";
  }
});

els.replaceCancel.addEventListener("click", closeReplace);

els.replaceDialog.addEventListener("close", () => {
  for (const ctrl of inlineSearchControllers) ctrl.hide();
  replaceTarget = null;
});

els.reset.addEventListener("click", async () => {
  const ok = await openConfirm({
    title: "Reset Sesi Karaoke",
    message: "Seluruh antrian dan riwayat sesi hari ini akan dihapus untuk memulai hari baru",
    confirmLabel: "Reset Sesi",
    danger: true,
  });
  if (!ok) return;
  try {
    await post("/api/session/reset");
    toast("Sesi baru dimulai");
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

if (els.gateCopyDevice) {
  els.gateCopyDevice.addEventListener("click", async () => {
    const text = els.gateDeviceId?.textContent?.trim() || "";
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast("ID Perangkat disalin.");
    } catch {
      toast("Salin manual ID Perangkat di layar.", true);
    }
  });
}

if (els.licenseForm) {
  els.licenseForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = els.licenseCodeInput.value.trim();
    if (!code) return;
    els.licenseSubmit.disabled = true;
    els.licenseSubmit.textContent = "Memeriksa...";
    if (els.licenseError) els.licenseError.hidden = true;
    try {
      const res = await fetch("/api/license/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Kode aktivasi tidak valid.");
      els.licenseCodeInput.value = "";
      toast("Perangkat berhasil diaktivasi.");
      applyAuthStatus(data.status);
    } catch (error) {
      if (els.licenseError) {
        els.licenseError.textContent = error.message;
        els.licenseError.hidden = false;
      }
    } finally {
      els.licenseSubmit.disabled = false;
      els.licenseSubmit.textContent = "Aktifkan Perangkat";
    }
  });
}

if (els.loginForm) {
  els.loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const code = els.accessCodeInput.value.replace(/\D/g, "");
    if (code.length !== 6) {
      if (els.loginError) {
        els.loginError.textContent = "Masukkan 6 digit kode akses.";
        els.loginError.hidden = false;
      }
      els.accessCodeInput.focus();
      return;
    }
    els.loginSubmit.disabled = true;
    els.loginSubmit.textContent = "Memverifikasi...";
    if (els.loginError) els.loginError.hidden = true;
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, role: "operator" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Kode akses salah.");
      els.accessCodeInput.value = "";
      if (applyAuthStatus(data.status)) {
        operatorBooted = true;
        void loadTables();
        connect();
      }
    } catch (error) {
      if (els.loginError) {
        els.loginError.textContent = error.message;
        els.loginError.hidden = false;
      }
      els.accessCodeInput.select();
    } finally {
      els.loginSubmit.disabled = false;
      els.loginSubmit.textContent = "Masuk Operator";
    }
  });
}

if (els.secCopyCode) {
  els.secCopyCode.addEventListener("click", async () => {
    const raw = els.secNextCode?.dataset.raw || els.secNextCode?.textContent?.replace(/\s+/g, "") || "";
    if (!raw) return;
    try {
      await navigator.clipboard.writeText(raw);
      toast("Kode akses sekali pakai disalin.");
    } catch {
      toast(`Kode akses: ${els.secNextCode?.textContent}`, true);
    }
  });
}

if (els.secRotateCode) {
  els.secRotateCode.addEventListener("click", async () => {
    els.secRotateCode.disabled = true;
    try {
      const data = await post("/api/auth/rotate", {});
      updateSecurityPanel(data);
      toast("Kode akses baru dibuat.");
    } catch (error) {
      toast(error.message, true);
    } finally {
      els.secRotateCode.disabled = false;
    }
  });
}

if (els.secRevokeOthers) {
  els.secRevokeOthers.addEventListener("click", async () => {
    const ok = await openConfirm({
      title: "Keluarkan Perangkat Lain",
      message: "Semua perangkat Operator dan Layar TV lain harus memasukkan kode akses baru untuk terhubung kembali",
      confirmLabel: "Keluarkan Lainnya",
      danger: true,
    });
    if (!ok) return;
    els.secRevokeOthers.disabled = true;
    try {
      const data = await post("/api/auth/revoke-all", { keepCurrent: true });
      updateSecurityPanel(data);
      toast("Semua perangkat lain telah dikeluarkan.");
    } catch (error) {
      toast(error.message, true);
    } finally {
      els.secRevokeOthers.disabled = false;
    }
  });
}

if (els.secLogout) {
  els.secLogout.addEventListener("click", async () => {
    const ok = await openConfirm({
      title: "Keluar dari Operator",
      message: "Anda perlu memasukkan 6 digit kode akses lagi untuk membuka halaman Operator",
      confirmLabel: "Keluar",
      danger: true,
    });
    if (!ok) return;
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      // Abaikan error jaringan saat keluar.
    }
    void bootOperator();
  });
}

function setupOperatorBackGuard() {
  const pushGuard = () => {
    try {
      if (!history.state?.karistGuard) {
        history.pushState({ karistGuard: 1 }, "", window.location.href);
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
    const openDialogs = [...document.querySelectorAll("dialog[open]")];
    if (openDialogs.length) {
      openDialogs[openDialogs.length - 1].close();
      pushGuard();
      return;
    }
    const openInline = [...inlineSearchControllers].find((ctrl) => ctrl.isOpen?.());
    if (openInline) {
      for (const ctrl of inlineSearchControllers) ctrl.hide();
      pushGuard();
      return;
    }
    if (els.workspace?.dataset.tab && els.workspace.dataset.tab !== "queue") {
      activateTab("queue");
      pushGuard();
      return;
    }
    toast("Sudah di halaman utama.");
    pushGuard();
  });
}

setupOperatorBackGuard();
applyTheme(document.documentElement.dataset.theme);
applyTextScale(document.documentElement.dataset.textScale || "normal");
syncClearButtons();
tickClock();
setInterval(tickClock, 30_000);
renderTablePicker(DEFAULT_TABLES);
paintPitch();
void bootOperator();
