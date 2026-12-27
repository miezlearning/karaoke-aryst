import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import dns from "node:dns";
import { execFile, execFileSync, spawn } from "node:child_process";
import { promisify } from "node:util";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { findMpvBinary, verifyMpvBinary, createNativePlayer } from "./native-player.js";
import { createTelegramReporter } from "./telegram-reporter.js";

try {
  dns.setDefaultResultOrder("ipv4first");
} catch {
  // Biarkan urutan DNS bawaan jika runtime tidak mendukung.
}

const execFileP = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const DATA_DIR = process.env.KARIST_DATA_DIR
  ? path.resolve(process.env.KARIST_DATA_DIR)
  : path.join(ROOT, "data");
const CACHE_DIR = process.env.KARIST_CACHE_DIR
  ? path.resolve(process.env.KARIST_CACHE_DIR)
  : path.join(ROOT, "cache");
const TOOLS_DIR = path.join(ROOT, "tools");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const LICENSE_FILE = path.join(DATA_DIR, "license.json");
const AUTH_FILE = path.join(DATA_DIR, "auth.json");
const ACCESS_CODE_FILE = path.join(DATA_DIR, "kode-akses.txt");
const CACHE_LIMIT_PRESETS = new Set([0, 1024, 2048, 5120]);
const DEFAULT_CACHE_LIMIT_MB = 2048;
const SESSION_COOKIE = "karist_sid";
const OPERATOR_SESSION_MS = 30 * 24 * 60 * 60_000;
const DISPLAY_SESSION_MS = 30 * 24 * 60 * 60_000;
const LOGIN_WINDOW_MS = 60_000;
const LOGIN_MAX_FAILS = 5;
const LICENSE_PUBLIC_KEY_PEM = [
  "-----BEGIN PUBLIC KEY-----",
  "MCowBQYDK2VwAyEAIRyfxckkFVMmHJz0g2TXF4qSA9MbeI/Aj6fNwmB4oPM=",
  "-----END PUBLIC KEY-----",
].join("\n");
const PORT = Number(process.env.PORT || 3000);
const MAX_SONG_SECONDS = Number(process.env.MAX_SONG_SECONDS || 600);
const MAX_HEIGHT = Number(process.env.MAX_HEIGHT || 1080);
const TOTAL_MEM_BYTES = os.totalmem();
const LOW_MEM_HOST =
  process.env.KARIST_LOW_MEM === "1" ||
  TOTAL_MEM_BYTES <= 6 * 1024 * 1024 * 1024;
const LOW_FREE_MEM_BYTES = 450 * 1024 * 1024;
const MAX_FINISHED_TICKETS = LOW_MEM_HOST ? 120 : 250;
const YTDLP =
  process.env.YTDLP_PATH ||
  path.join(TOOLS_DIR, process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");

function ytDlpEnv() {
  const env = { ...process.env };
  const parts = String(env.PATH || "").split(path.delimiter).filter(Boolean);
  const seen = new Set(parts.map((part) => part.toLowerCase()));
  const extraDirs = [
    path.dirname(process.execPath),
    path.join(TOOLS_DIR, "ffmpeg", "bin"),
    path.join(TOOLS_DIR, "ffmpeg"),
    "C:\\ffmpeg\\bin",
    path.join(process.env.ProgramFiles || "", "ffmpeg", "bin"),
  ];
  for (const dir of extraDirs) {
    if (!dir || seen.has(dir.toLowerCase()) || !fs.existsSync(dir)) continue;
    parts.unshift(dir);
    seen.add(dir.toLowerCase());
  }
  env.PATH = parts.join(path.delimiter);
  return env;
}

function setBelowNormalPriority(child) {
  if (!child?.pid) return;
  try {
    os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // Abaikan bila sistem tidak mengizinkan perubahan prioritas proses.
  }
}

const REQUESTED_PLAYER_MODE =
  String(process.env.KARIST_PLAYER || "browser").trim().toLowerCase() === "mpv" ? "mpv" : "browser";
const INTERNAL_NATIVE_TOKEN = crypto.randomBytes(24).toString("base64url");
const errorReporter = createTelegramReporter({
  dataDir: DATA_DIR,
  secretScrubs: () => [INTERNAL_NATIVE_TOKEN],
  getIdentity: () => {
    const lic = getLicenseStatus();
    return {
      deviceId: getDeviceId(),
      outlet: lic?.outlet || "",
    };
  },
  getSnapshot: () => collectRuntimeDiagnostics(),
  onMemoryPressure: () => sweepExpiredMemoryCaches(),
});
let activePlayerMode = "browser";
let nativePlayer = null;
let nativePlayerNotice = null;
const MAX_PARALLEL_YTDLP = LOW_MEM_HOST ? 1 : 4;
let activeYtDlpProcs = 0;
const ytDlpWaiters = [];

function spawnYtDlpFile(args, options, cb) {
  if (/\.(?:mjs|js)$/i.test(YTDLP)) {
    return execFile(process.execPath, [YTDLP, ...args], options, cb);
  }
  return execFile(YTDLP, args, options, cb);
}

function acquireYtDlpSlot({ priority = false } = {}) {
  const limit = priority ? MAX_PARALLEL_YTDLP + 1 : MAX_PARALLEL_YTDLP;
  if (activeYtDlpProcs < limit) {
    activeYtDlpProcs += 1;
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const entry = { resolve, priority: Boolean(priority) };
    if (entry.priority) {
      ytDlpWaiters.unshift(entry);
    } else {
      ytDlpWaiters.push(entry);
    }
  });
}

function releaseYtDlpSlot() {
  activeYtDlpProcs = Math.max(0, activeYtDlpProcs - 1);
  while (ytDlpWaiters.length) {
    const nextIdx = activeYtDlpProcs < MAX_PARALLEL_YTDLP
      ? 0
      : activeYtDlpProcs < MAX_PARALLEL_YTDLP + 1
        ? ytDlpWaiters.findIndex((w) => w.priority)
        : -1;
    if (nextIdx < 0) break;
    const [next] = ytDlpWaiters.splice(nextIdx, 1);
    activeYtDlpProcs += 1;
    next.resolve();
  }
}

async function execYtDlpP(args, options = {}) {
  const { priority = false, ...execOptions } = options || {};
  await acquireYtDlpSlot({ priority });
  try {
    return await new Promise((resolve, reject) => {
      const child = spawnYtDlpFile(args, execOptions, (error, stdout, stderr) => {
        if (error) {
          error.stdout = stdout;
          error.stderr = stderr;
          reject(error);
          return;
        }
        resolve({ stdout, stderr });
      });
      setBelowNormalPriority(child);
    });
  } finally {
    releaseYtDlpSlot();
  }
}

// Flag bersama semua panggilan yt-dlp: runtime JS dari node (selalu ada
// karena server berjalan di node) untuk challenge YouTube, dan IPv4 agar
// URL googlevideo tidak ditolak 403 karena beda jalur IPv6.
const YTDLP_BASE_ARGS = [
  "--no-warnings",
  "--no-progress",
  "--js-runtimes",
  "node",
  "--force-ipv4",
];

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const EMBED_DISABLED_ERROR_RE =
  /playback on other websites has been disabled|embedding disabled|disabled by the video owner/i;
const CLIENT_RECOVERABLE_ERROR_RE =
  /playback on other websites has been disabled|embedding disabled|disabled by the video owner|\b403\b|forbidden|sign in|confirm you.?re not a bot|age[- ]?restrict|confirm your age|requested format is not available|sabr|po token/i;

function isEmbedDisabledError(error) {
  const text = typeof error === "string" ? error : cleanError(error);
  return Boolean(text && EMBED_DISABLED_ERROR_RE.test(text));
}

function isClientRecoverableError(error) {
  const text = typeof error === "string" ? error : cleanError(error);
  return Boolean(text && CLIENT_RECOVERABLE_ERROR_RE.test(text));
}

function friendlyYtError(error) {
  const detail = cleanError(error);
  if (!detail) return "";
  if (isEmbedDisabledError(detail)) {
    return "Pemilik video menonaktifkan pemutaran embed di YouTube. Coba ulangi atau pilih versi lagu lain.";
  }
  if (/age[- ]?restrict|confirm your age/i.test(detail)) {
    return "Video ini dibatasi usia oleh YouTube dan tidak bisa diputar tanpa login. Pilih versi karaoke lain.";
  }
  if (/confirm you.?re not a bot|sign in to confirm/i.test(detail)) {
    return "YouTube meminta verifikasi anti-bot sementara pada jaringan ini. Tunggu sebentar lalu coba ulangi lagu.";
  }
  if (/private video|video pribadi|this video is private/i.test(detail)) {
    return "Video ini disetel pribadi oleh pemiliknya. Pilih versi karaoke lain.";
  }
  if (/premiere|live event will begin|upcoming|belum tayang/i.test(detail)) {
    return "Video ini masih berupa premiere atau siaran langsung yang belum tayang. Pilih video lain.";
  }
  if (/not (?:made this video )?available in your country|tidak tersedia di negara|geo[- ]?restrict|blocked it in your country/i.test(detail)) {
    return "Video ini diblokir di wilayah Indonesia oleh pemilik hak cipta. Pilih versi karaoke lain.";
  }
  if (/members[- ]only|join this channel/i.test(detail)) {
    return "Video ini khusus anggota channel YouTube. Pilih versi karaoke lain.";
  }
  if (/removed|copyright|terminated|video telah dihapus|account associated with this video has been terminated/i.test(detail)) {
    return "Video ini sudah dihapus atau terkena klaim hak cipta di YouTube. Pilih versi karaoke lain.";
  }
  if (/requested format is not available|sabr|po token/i.test(detail)) {
    return "Format video dari YouTube sedang berubah atau tidak tersedia untuk diputar langsung. Coba ulangi atau pilih versi lain.";
  }
  if (/\b403\b|forbidden/i.test(detail)) {
    return (
      "YouTube menolak akses video ini (403) setelah dicoba beberapa cara. " +
      "Coba lagi sebentar, atau ganti lagu ini dengan versi lain."
    );
  }
  if (/\b(ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|ENETUNREACH|EHOSTUNREACH|502|503|504|429)\b|timed?\s*out|fetch failed|network|socket hang up/i.test(detail)) {
    return "Koneksi ke YouTube sedang terganggu atau lambat. Periksa internet lalu coba ulangi lagu.";
  }
  return detail;
}

function defaultTables() {
  return Array.from({ length: 12 }, (_, index) => `Meja ${index + 1}`);
}

function parseTableList(raw) {
  const value = String(raw || "").trim();
  if (!value) return defaultTables();

  const tables = [];
  for (const token of value.split(",")) {
    const item = token.trim();
    if (!item) continue;

    const range = item.match(/^(\d+)\s*-\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (start > 0 && end >= start && end - start <= 99) {
        for (let number = start; number <= end; number += 1) {
          tables.push(`Meja ${number}`);
        }
        continue;
      }
    }

    tables.push(/^\d+$/.test(item) ? `Meja ${item}` : item.slice(0, 60));
  }

  const unique = [...new Set(tables)];
  return unique.length ? unique.slice(0, 60) : defaultTables();
}

const TABLES = parseTableList(process.env.TABLES);

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(CACHE_DIR, { recursive: true });

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

function nowIso() {
  return new Date().toISOString();
}

function cleanError(error) {
  const raw = error?.stderr || error?.message || String(error);
  const text = String(raw).replace(/\x1b\[[0-9;]*m/g, "").trim();
  const lines = text.split(/\r?\n/).filter(Boolean);
  return lines.slice(-3).join(" ").slice(0, 320);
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

function freshState() {
  return {
    session: {
      id: crypto.randomUUID(),
      date: new Date().toISOString().slice(0, 10),
      nextNumber: 1,
      archivedDone: 0,
    },
    tickets: [],
    tableCycles: {},
    current: null,
    intro: null,
    events: [],
    bgm: {
      enabled: false,
      activeIndex: 0,
      volume: 35,
      position: 0,
      seekId: 0,
      transitionSeq: 0,
      tracks: [],
    },
    settings: {
      settingsVersion: 2,
      tables: [...TABLES],
      maxSongSeconds: MAX_SONG_SECONDS,
      maxHeight: LOW_MEM_HOST ? 720 : MAX_HEIGHT,
      volume: 100,
      muted: false,
      tickerMode: "smart",
      showTicker: true,
      chimeEnabled: true,
      crossfadeEnabled: true,
      introMode: "smart",
      introTableSec: 8,
      introSongSec: 4,
      introBgMode: "default",
      introBgDim: "medium",
      introBgFit: "cover",
      introBgZoom: 1,
      introBgPanX: 0,
      introBgPanY: 0,
      introBgBlur: 0,
      introBgOpacity: 72,
      introBgFile: null,
      introBgKind: null,
      introBgName: "",
      introBgUpdatedAt: 0,
      idleBgMode: "default",
      idleBgDim: "medium",
      idleBgFit: "cover",
      idleBgZoom: 1,
      idleBgPanX: 0,
      idleBgPanY: 0,
      idleBgBlur: 0,
      idleBgOpacity: 72,
      idleBgFile: null,
      idleBgKind: null,
      idleBgName: "",
      idleBgUpdatedAt: 0,
      cacheLimitMb: DEFAULT_CACHE_LIMIT_MB,
      backgroundCacheEnabled: !LOW_MEM_HOST,
    },
  };
}

function sanitizeTables(rawTables) {
  if (!Array.isArray(rawTables)) return null;
  const cleaned = [];
  for (const item of rawTables) {
    const label = String(item || "").trim().replace(/\s+/g, " ").slice(0, 60);
    if (!label || cleaned.includes(label)) continue;
    cleaned.push(label);
    if (cleaned.length >= 40) break;
  }
  return cleaned.length ? cleaned : null;
}

function getTables() {
  const saved = sanitizeTables(state?.settings?.tables);
  return saved || [...TABLES];
}

function getMaxHeight() {
  const mh = Number(state?.settings?.maxHeight);
  if (mh === 480 || mh === 720 || mh === 1080) return mh;
  return LOW_MEM_HOST ? 720 : MAX_HEIGHT;
}

function getMaxSongSeconds() {
  const val = Number(state?.settings?.maxSongSeconds);
  if (Number.isFinite(val) && val >= 180 && val <= 1800) return Math.round(val);
  return MAX_SONG_SECONDS;
}

function getTickerMode() {
  const mode = state?.settings?.tickerMode;
  if (mode === "smart" || mode === "always" || mode === "off") return mode;
  if (state?.settings?.showTicker === false) return "off";
  return "smart";
}

const INTRO_TABLE_MIN = 3;
const INTRO_TABLE_MAX = 60;
const INTRO_SONG_MIN = 0;
const INTRO_SONG_MAX = 30;

function getIntroMode() {
  const mode = state?.settings?.introMode;
  if (mode === "smart" || mode === "short" || mode === "custom" || mode === "off") return mode;
  return "smart";
}

function getIntroTableSec() {
  const val = Number(state?.settings?.introTableSec);
  if (Number.isFinite(val)) {
    return Math.max(INTRO_TABLE_MIN, Math.min(INTRO_TABLE_MAX, Math.round(val)));
  }
  return 8;
}

function getIntroSongSec() {
  const val = Number(state?.settings?.introSongSec);
  if (Number.isFinite(val)) {
    return Math.max(INTRO_SONG_MIN, Math.min(INTRO_SONG_MAX, Math.round(val)));
  }
  return 4;
}

function getCacheLimitMb() {
  const val = Number(state?.settings?.cacheLimitMb);
  return CACHE_LIMIT_PRESETS.has(val) ? val : DEFAULT_CACHE_LIMIT_MB;
}

function getBackgroundCacheEnabled() {
  return state?.settings?.backgroundCacheEnabled !== false;
}

const INTRO_BG_MODES = new Set(["default", "stage", "thumbnail", "custom"]);
const IDLE_BG_MODES = new Set(["default", "plain", "same", "custom"]);
const INTRO_BG_DIMS = new Set(["light", "medium", "dark"]);
const INTRO_BG_FITS = new Set(["cover", "contain"]);
const INTRO_BG_DIM_TO_OPACITY = { light: 58, medium: 72, dark: 84 };
const INTRO_BG_MAX_BYTES = 15 * 1024 * 1024;
const INTRO_BG_FILE_RE = /^intro-bg(?:-[a-z0-9]+)?\.(jpg|png|webp|mp4|webm)$/;
const IDLE_BG_FILE_RE = /^idle-bg(?:-[a-z0-9]+)?\.(jpg|png|webp|mp4|webm)$/;

function detectIntroBgFormat(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: ".jpg", kind: "image", mime: "image/jpeg" };
  }
  if (
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
    buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a
  ) {
    return { ext: ".png", kind: "image", mime: "image/png" };
  }
  if (
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: ".webp", kind: "image", mime: "image/webp" };
  }
  if (buf.subarray(4, 8).toString("ascii") === "ftyp") {
    return { ext: ".mp4", kind: "video", mime: "video/mp4" };
  }
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: ".webm", kind: "video", mime: "video/webm" };
  }
  return null;
}

function opacityToIntroBgDim(opacity) {
  if (opacity <= 64) return "light";
  if (opacity >= 80) return "dark";
  return "medium";
}

function getBgSettings(target = "intro") {
  const isIdle = target === "idle";
  const prefix = isIdle ? "idle" : "intro";
  const modes = isIdle ? IDLE_BG_MODES : INTRO_BG_MODES;
  const s = state?.settings || {};
  const rawMode = s[`${prefix}BgMode`];
  const mode = modes.has(rawMode) ? rawMode : "default";
  const rawDim = s[`${prefix}BgDim`];
  const dim = INTRO_BG_DIMS.has(rawDim) ? rawDim : "medium";
  const rawFit = s[`${prefix}BgFit`];
  const fit = INTRO_BG_FITS.has(rawFit) ? rawFit : "cover";
  const rawZoom = Number(s[`${prefix}BgZoom`]);
  const zoom = Number.isFinite(rawZoom) ? Math.round(Math.max(1, Math.min(2.5, rawZoom)) * 100) / 100 : 1;
  const rawPanX = Number(s[`${prefix}BgPanX`]);
  const panX = Number.isFinite(rawPanX) ? Math.round(Math.max(-100, Math.min(100, rawPanX)) * 10) / 10 : 0;
  const rawPanY = Number(s[`${prefix}BgPanY`]);
  const panY = Number.isFinite(rawPanY) ? Math.round(Math.max(-100, Math.min(100, rawPanY)) * 10) / 10 : 0;
  const rawBlur = Number(s[`${prefix}BgBlur`]);
  const blur = Number.isFinite(rawBlur) ? Math.max(0, Math.min(20, Math.round(rawBlur))) : 0;
  const rawOp = s[`${prefix}BgOpacity`];
  const opNum = rawOp === undefined || rawOp === null || rawOp === "" ? NaN : Number(rawOp);
  const opacity = Number.isFinite(opNum)
    ? Math.max(50, Math.min(88, Math.round(opNum)))
    : (INTRO_BG_DIM_TO_OPACITY[dim] || 72);
  return { mode, dim, fit, zoom, panX, panY, blur, opacity };
}

const bgCustomStatCache = { intro: null, idle: null };

function getBgCustomInfo(target = "intro", { fresh = false } = {}) {
  const isIdle = target === "idle";
  const keySlot = isIdle ? "idle" : "intro";
  const prefix = keySlot;
  const fileRe = isIdle ? IDLE_BG_FILE_RE : INTRO_BG_FILE_RE;
  const fallbackBase = isIdle ? "latar-siaga" : "latar-transisi";
  const rawFile = String(state?.settings?.[`${prefix}BgFile`] || "").trim();
  const updatedAt = Math.max(0, Number(state?.settings?.[`${prefix}BgUpdatedAt`]) || 0);
  const name = String(state?.settings?.[`${prefix}BgName`] || "").trim();
  const cacheKey = `${rawFile}|${updatedAt}|${name}`;
  if (!fresh && bgCustomStatCache[keySlot]?.cacheKey === cacheKey) {
    return bgCustomStatCache[keySlot].value;
  }
  let value;
  if (!fileRe.test(rawFile)) {
    value = { exists: false, fileName: null, filePath: null, kind: null, size: 0, name, updatedAt };
  } else {
    const filePath = path.join(DATA_DIR, rawFile);
    try {
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size <= 0) {
        value = { exists: false, fileName: null, filePath: null, kind: null, size: 0, name, updatedAt };
      } else {
        const ext = path.extname(rawFile).toLowerCase();
        const kind = ext === ".mp4" || ext === ".webm" ? "video" : "image";
        value = {
          exists: true,
          fileName: rawFile,
          filePath,
          ext,
          kind,
          size: stat.size,
          name: name || `${fallbackBase}${ext}`,
          updatedAt,
        };
      }
    } catch {
      value = { exists: false, fileName: null, filePath: null, kind: null, size: 0, name, updatedAt };
    }
  }
  bgCustomStatCache[keySlot] = { cacheKey, value };
  return value;
}

function cleanupOldBgFiles(target = "intro", keepFileName = null) {
  const fileRe = target === "idle" ? IDLE_BG_FILE_RE : INTRO_BG_FILE_RE;
  let entries;
  try {
    entries = fs.readdirSync(DATA_DIR);
  } catch {
    return;
  }
  for (const name of entries) {
    if (name === keepFileName || !fileRe.test(name)) continue;
    try {
      fs.unlinkSync(path.join(DATA_DIR, name));
    } catch {
      // Abaikan file yang masih terkunci oleh pemutar atau browser.
    }
  }
}

function applyBgSettingsPatch(body, target = "intro") {
  const isIdle = target === "idle";
  const prefix = isIdle ? "idle" : "intro";
  const modes = isIdle ? IDLE_BG_MODES : INTRO_BG_MODES;
  if (modes.has(body?.[`${prefix}BgMode`])) {
    state.settings[`${prefix}BgMode`] = body[`${prefix}BgMode`];
  }
  if (INTRO_BG_FITS.has(body?.[`${prefix}BgFit`])) {
    state.settings[`${prefix}BgFit`] = body[`${prefix}BgFit`];
  }
  if (body?.[`${prefix}BgZoom`] !== undefined) {
    const z = Number(body[`${prefix}BgZoom`]);
    if (Number.isFinite(z)) {
      state.settings[`${prefix}BgZoom`] = Math.round(Math.max(1, Math.min(2.5, z)) * 100) / 100;
    }
  }
  if (body?.[`${prefix}BgPanX`] !== undefined) {
    const px = Number(body[`${prefix}BgPanX`]);
    if (Number.isFinite(px)) {
      state.settings[`${prefix}BgPanX`] = Math.round(Math.max(-100, Math.min(100, px)) * 10) / 10;
    }
  }
  if (body?.[`${prefix}BgPanY`] !== undefined) {
    const py = Number(body[`${prefix}BgPanY`]);
    if (Number.isFinite(py)) {
      state.settings[`${prefix}BgPanY`] = Math.round(Math.max(-100, Math.min(100, py)) * 10) / 10;
    }
  }
  if (body?.[`${prefix}BgBlur`] !== undefined) {
    const bl = Number(body[`${prefix}BgBlur`]);
    if (Number.isFinite(bl)) {
      state.settings[`${prefix}BgBlur`] = Math.max(0, Math.min(20, Math.round(bl)));
    }
  }
  if (body?.[`${prefix}BgOpacity`] !== undefined) {
    const op = Number(body[`${prefix}BgOpacity`]);
    if (Number.isFinite(op)) {
      const clampedOp = Math.max(50, Math.min(88, Math.round(op)));
      state.settings[`${prefix}BgOpacity`] = clampedOp;
      state.settings[`${prefix}BgDim`] = opacityToIntroBgDim(clampedOp);
    }
  } else if (INTRO_BG_DIMS.has(body?.[`${prefix}BgDim`])) {
    const dim = body[`${prefix}BgDim`];
    state.settings[`${prefix}BgDim`] = dim;
    state.settings[`${prefix}BgOpacity`] = INTRO_BG_DIM_TO_OPACITY[dim];
  }
}

async function handleCustomBgUpload(request, response, target = "intro") {
  const isIdle = target === "idle";
  const prefix = isIdle ? "idle" : "intro";
  const fallbackBase = isIdle ? "latar-siaga" : "latar-transisi";
  const buffer = await readRawBody(request, INTRO_BG_MAX_BYTES);
  if (!buffer.length) {
    return sendJson(response, 400, { error: "File latar belum dipilih." });
  }
  const fmt = detectIntroBgFormat(buffer);
  if (!fmt) {
    return sendJson(response, 400, {
      error: "Format tidak didukung. Pilih gambar (JPG, PNG, WebP) atau video pendek (MP4, WebM).",
    });
  }
  const rawHeaderName = String(request.headers["x-file-name"] || "");
  let decodedName = rawHeaderName;
  try {
    decodedName = decodeURIComponent(rawHeaderName);
  } catch {
    decodedName = rawHeaderName;
  }
  const cleanName = path
    .basename(decodedName)
    .replace(/[\x00-\x1f\x7f]+/g, "")
    .trim()
    .slice(0, 80) || `${fallbackBase}${fmt.ext}`;
  const stamp = Date.now();
  const newFileName = `${prefix}-bg-${stamp}${fmt.ext}`;
  const targetPath = path.join(DATA_DIR, newFileName);
  const tmpPath = `${targetPath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmpPath, buffer);
    fs.renameSync(tmpPath, targetPath);
  } catch (error) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Abaikan kegagalan hapus file temp.
    }
    throw error;
  }
  state.settings[`${prefix}BgFile`] = newFileName;
  state.settings[`${prefix}BgKind`] = fmt.kind;
  state.settings[`${prefix}BgName`] = cleanName;
  state.settings[`${prefix}BgUpdatedAt`] = stamp;
  state.settings[`${prefix}BgMode`] = "custom";
  state.settings[`${prefix}BgFit`] = "cover";
  state.settings[`${prefix}BgZoom`] = 1;
  state.settings[`${prefix}BgPanX`] = 0;
  state.settings[`${prefix}BgPanY`] = 0;
  state.settings[`${prefix}BgBlur`] = 0;
  bgCustomStatCache[isIdle ? "idle" : "intro"] = null;
  cleanupOldBgFiles(target, newFileName);
  saveState();
  broadcast();
  const view = settingsView();
  return sendJson(response, 200, { ok: true, settings: view, displayPrefs: view });
}

function handleCustomBgDelete(response, target = "intro") {
  const prefix = target === "idle" ? "idle" : "intro";
  state.settings[`${prefix}BgFile`] = null;
  state.settings[`${prefix}BgKind`] = null;
  state.settings[`${prefix}BgName`] = "";
  state.settings[`${prefix}BgUpdatedAt`] = 0;
  if (state.settings[`${prefix}BgMode`] === "custom") {
    state.settings[`${prefix}BgMode`] = "default";
  }
  bgCustomStatCache[prefix] = null;
  cleanupOldBgFiles(target, null);
  saveState();
  broadcast();
  const view = settingsView();
  return sendJson(response, 200, { ok: true, settings: view, displayPrefs: view });
}

function serveCustomBgMedia(request, response, method, target = "intro") {
  const info = getBgCustomInfo(target, { fresh: true });
  if (!info.exists) {
    return sendJson(response, 404, { error: "Latar kustom belum tersedia." });
  }
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (info.kind === "video") {
    return streamLocalFileRange(request, response, info.filePath);
  }
  response.writeHead(200, {
    "Content-Type": STATIC_TYPES[info.ext] || "application/octet-stream",
    "Content-Length": info.size,
    "Cache-Control": "private, max-age=300",
    "X-Content-Type-Options": "nosniff",
  });
  if (method === "HEAD") return response.end();
  pipeFileStream(fs.createReadStream(info.filePath), request, response);
}

function loadState() {
  if (!fs.existsSync(STATE_FILE)) return freshState();
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    const mergedSettings = { ...freshState().settings, ...(parsed.settings || {}) };
    if (!parsed.settings?.settingsVersion) {
      mergedSettings.settingsVersion = 2;
      mergedSettings.maxHeight = MAX_HEIGHT;
      mergedSettings.tickerMode = parsed.settings?.showTicker === false ? "off" : "smart";
    }
    const rawBgm = parsed.bgm && typeof parsed.bgm === "object" ? parsed.bgm : {};
    const bgmTracks = Array.isArray(rawBgm.tracks)
      ? rawBgm.tracks.filter((item) => item && typeof item.id === "string").slice(0, 15)
      : [];
    const bgmVol = Number(rawBgm.volume);
    return {
      ...freshState(),
      ...parsed,
      session: { ...freshState().session, ...(parsed.session || {}) },
      bgm: {
        enabled: Boolean(rawBgm.enabled),
        activeIndex: Math.max(0, Math.floor(Number(rawBgm.activeIndex) || 0)),
        volume: Number.isFinite(bgmVol) ? Math.max(10, Math.min(100, Math.round(bgmVol))) : 35,
        position: Math.max(0, Number(rawBgm.position) || 0),
        seekId: Math.max(0, Math.floor(Number(rawBgm.seekId) || 0)),
        transitionSeq: Math.max(0, Math.floor(Number(rawBgm.transitionSeq) || 0)),
        tracks: bgmTracks,
      },
      settings: mergedSettings,
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
      tableCycles:
        parsed.tableCycles && typeof parsed.tableCycles === "object" && !Array.isArray(parsed.tableCycles)
          ? parsed.tableCycles
          : {},
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch (error) {
    console.error("[state] gagal membaca state, mulai baru:", cleanError(error));
    return freshState();
  }
}

let state = loadState();

// --- Lisensi Offline Per Perangkat & Kode Akses Sekali Pakai ---

let cachedDeviceId = "";

function getDeviceId() {
  if (cachedDeviceId) return cachedDeviceId;
  let machineRaw = "";
  if (process.platform === "win32") {
    try {
      const regOut = execFileSync(
        "reg",
        ["query", "HKLM\\SOFTWARE\\Microsoft\\Cryptography", "/v", "MachineGuid"],
        { encoding: "utf8", timeout: 3000, windowsHide: true },
      );
      const match = regOut.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
      if (match?.[1]) machineRaw = match[1].trim();
    } catch {
      // Lanjut ke fallback antarmuka jaringan bila registry tidak terbaca.
    }
  }
  if (!machineRaw) {
    const macs = [];
    for (const addresses of Object.values(os.networkInterfaces())) {
      for (const addr of addresses || []) {
        if (!addr.internal && addr.mac && addr.mac !== "00:00:00:00:00:00") {
          macs.push(addr.mac.toLowerCase());
        }
      }
    }
    machineRaw = [os.hostname(), os.platform(), os.arch(), ...[...new Set(macs)].sort()].join("|");
  }
  const digest = crypto
    .createHash("sha256")
    .update(`karist-device-v1:${machineRaw}`)
    .digest("hex")
    .slice(0, 12)
    .toUpperCase();
  cachedDeviceId = `KRS-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}`;
  return cachedDeviceId;
}

function verifyLicenseCode(rawCode, deviceId = getDeviceId()) {
  const clean = String(rawCode || "").trim().replace(/\s+/g, "");
  const parts = clean.split(".");
  if (parts.length !== 3 || parts[0] !== "KARIST-1") {
    return { valid: false, error: "Format kode aktivasi tidak valid." };
  }
  const [, payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) {
    return { valid: false, error: "Kode aktivasi tidak lengkap." };
  }

  let verified = false;
  try {
    verified = crypto.verify(
      null,
      Buffer.from(payloadB64, "utf8"),
      LICENSE_PUBLIC_KEY_PEM,
      Buffer.from(sigB64, "base64url"),
    );
  } catch {
    verified = false;
  }
  if (!verified) {
    return { valid: false, error: "Tanda tangan kode aktivasi tidak sah." };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8"));
  } catch {
    return { valid: false, error: "Data kode aktivasi rusak." };
  }

  if (String(payload?.d || "").toUpperCase() !== deviceId.toUpperCase()) {
    return { valid: false, error: "Kode aktivasi ini dibuat untuk perangkat lain." };
  }

  const expiresAt = payload?.e ? String(payload.e).trim() : null;
  if (expiresAt) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) {
      return { valid: false, error: "Format tanggal masa aktif lisensi tidak valid." };
    }
    const today = new Date().toISOString().slice(0, 10);
    if (today > expiresAt) {
      return { valid: false, error: `Masa aktif lisensi sudah berakhir (${expiresAt}).` };
    }
  }

  return {
    valid: true,
    deviceId,
    outlet: String(payload?.n || "Outlet Karist").slice(0, 80),
    expiresAt,
    issuedAt: String(payload?.i || "").slice(0, 20),
    code: clean,
  };
}

let cachedLicenseCode = "";
let cachedLicenseStatus = null;

function loadLicenseState() {
  try {
    const raw = fs.readFileSync(LICENSE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    cachedLicenseCode = String(parsed?.code || "").trim();
  } catch {
    cachedLicenseCode = "";
  }
  if (!cachedLicenseCode) {
    cachedLicenseStatus = { valid: false, error: "Perangkat belum diaktivasi.", deviceId: getDeviceId() };
  } else {
    cachedLicenseStatus = verifyLicenseCode(cachedLicenseCode);
  }
}

function getLicenseStatus() {
  if (!cachedLicenseCode) {
    return { valid: false, error: "Perangkat belum diaktivasi.", deviceId: getDeviceId() };
  }
  const checked = verifyLicenseCode(cachedLicenseCode);
  cachedLicenseStatus = checked;
  return checked;
}

function saveLicenseCode(rawCode) {
  const checked = verifyLicenseCode(rawCode);
  if (!checked.valid) {
    throw new Error(checked.error || "Kode aktivasi tidak valid.");
  }
  const tmp = `${LICENSE_FILE}.tmp`;
  fs.writeFileSync(
    tmp,
    JSON.stringify({ code: checked.code, activatedAt: nowIso() }, null, 2),
  );
  fs.renameSync(tmp, LICENSE_FILE);
  cachedLicenseCode = checked.code;
  cachedLicenseStatus = checked;
  return checked;
}

function generateOneTimeCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function formatAccessCode(code) {
  const digits = String(code || "").replace(/\D/g, "");
  if (digits.length !== 6) return digits;
  return `${digits.slice(0, 3)} ${digits.slice(3)}`;
}

let currentAccessCode = generateOneTimeCode();

function writeLocalAccessCodeFile() {
  try {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
    const content = [
      "KARIST - KODE AKSES SEKALI PAKAI",
      "========================================",
      `Kode Akses   : ${formatAccessCode(currentAccessCode)}`,
      `ID Perangkat : ${getDeviceId()}`,
      `Diperbarui   : ${stamp}`,
      "Catatan      : Kode otomatis berubah setiap kali dipakai.",
      "",
    ].join("\r\n");
    const tmp = `${ACCESS_CODE_FILE}.tmp`;
    fs.writeFileSync(tmp, content, "utf8");
    fs.renameSync(tmp, ACCESS_CODE_FILE);
  } catch {
    // Abaikan kegagalan tulis file kode lokal agar server tetap menyala.
  }
}
const authSessions = new Map();
const loginFailures = new Map();

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token || "")).digest("hex");
}

function pruneExpiredSessions() {
  const now = Date.now();
  let removed = false;
  for (const [hash, entry] of authSessions) {
    if (!entry || entry.expiresAt <= now) {
      authSessions.delete(hash);
      removed = true;
    }
  }
  return removed;
}

function writeJsonFileSafe(targetPath, data) {
  const json = JSON.stringify(data, null, 2);
  const tmp = `${targetPath}.${process.pid}.tmp`;
  try {
    fs.writeFileSync(tmp, json, "utf8");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        fs.renameSync(tmp, targetPath);
        return;
      } catch (err) {
        if (err?.code !== "EPERM" && err?.code !== "EBUSY" && err?.code !== "EACCES") {
          throw err;
        }
      }
    }
    fs.writeFileSync(targetPath, json, "utf8");
    try {
      fs.unlinkSync(tmp);
    } catch {
      // Abaikan jika file temp sudah terhapus.
    }
  } catch (error) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // Abaikan kegagalan hapus file temp.
    }
    console.warn(`[storage] Gagal menyimpan ${path.basename(targetPath)}: ${cleanError(error)}`);
  }
}

async function writeJsonFileSafeAsync(targetPath, data) {
  const json = JSON.stringify(data, null, 2);
  const tmp = `${targetPath}.${process.pid}.tmp`;
  try {
    await fs.promises.writeFile(tmp, json, "utf8");
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        await fs.promises.rename(tmp, targetPath);
        return;
      } catch (err) {
        if (err?.code !== "EPERM" && err?.code !== "EBUSY" && err?.code !== "EACCES") {
          throw err;
        }
      }
    }
    await fs.promises.writeFile(targetPath, json, "utf8");
    try {
      await fs.promises.unlink(tmp);
    } catch {
      // Abaikan jika file temp sudah terhapus.
    }
  } catch (error) {
    try {
      await fs.promises.unlink(tmp);
    } catch {
      // Abaikan kegagalan hapus file temp.
    }
    console.warn(`[storage] Gagal menyimpan ${path.basename(targetPath)}: ${cleanError(error)}`);
  }
}

function saveAuthSessions() {
  pruneExpiredSessions();
  writeJsonFileSafe(AUTH_FILE, { sessions: [...authSessions.values()] });
}

function loadAuthSessions() {
  try {
    const parsed = JSON.parse(fs.readFileSync(AUTH_FILE, "utf8"));
    const now = Date.now();
    for (const entry of Array.isArray(parsed?.sessions) ? parsed.sessions : []) {
      if (entry?.hash && Number(entry.expiresAt) > now) {
        authSessions.set(String(entry.hash), {
          hash: String(entry.hash),
          role: entry.role === "display" ? "display" : entry.role === "customer" ? "customer" : "operator",
          label: String(entry.label || "").slice(0, 60),
          createdAt: entry.createdAt || nowIso(),
          expiresAt: Number(entry.expiresAt),
        });
      }
    }
  } catch {
    // Abaikan jika belum ada file sesi tersimpan.
  }
}

function parseCookies(request) {
  const out = {};
  const header = request.headers.cookie;
  if (!header) return out;
  for (const pair of String(header).split(";")) {
    const idx = pair.indexOf("=");
    if (idx <= 0) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function setSessionCookie(response, token, maxAgeSec) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSec}`,
  );
}

function clearSessionCookie(response) {
  response.setHeader(
    "Set-Cookie",
    `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`,
  );
}

function getSessionFromRequest(request) {
  pruneExpiredSessions();
  const cookies = parseCookies(request);
  const rawToken = cookies[SESSION_COOKIE];
  if (!rawToken) return null;
  if (rawToken === INTERNAL_NATIVE_TOKEN && isLoopbackIp(getClientIp(request))) {
    return {
      hash: "internal-native",
      role: "display",
      label: "NativePlayer",
      expiresAt: Number.MAX_SAFE_INTEGER,
    };
  }
  const entry = authSessions.get(hashToken(rawToken));
  if (!entry || entry.expiresAt <= Date.now()) {
    authSessions.delete(hashToken(rawToken));
    return null;
  }
  return entry;
}

function getClientIp(request) {
  return String(request.socket?.remoteAddress || "unknown");
}

function checkLoginRateLimit(ip) {
  const rec = loginFailures.get(ip);
  if (!rec) return { limited: false };
  if (Date.now() - rec.windowStart > LOGIN_WINDOW_MS) {
    loginFailures.delete(ip);
    return { limited: false };
  }
  if (rec.count >= LOGIN_MAX_FAILS) {
    const waitSec = Math.max(1, Math.ceil((LOGIN_WINDOW_MS - (Date.now() - rec.windowStart)) / 1000));
    return { limited: true, waitSec };
  }
  return { limited: false };
}

function recordLoginFailure(ip) {
  const now = Date.now();
  const rec = loginFailures.get(ip);
  if (!rec || now - rec.windowStart > LOGIN_WINDOW_MS) {
    loginFailures.set(ip, { count: 1, windowStart: now });
  } else {
    rec.count += 1;
  }
}

function clearLoginFailures(ip) {
  loginFailures.delete(ip);
}

function verifyAccessCode(input) {
  const clean = String(input || "").replace(/\D/g, "");
  if (clean.length !== 6 || currentAccessCode.length !== 6) return false;
  return crypto.timingSafeEqual(Buffer.from(clean, "utf8"), Buffer.from(currentAccessCode, "utf8"));
}

function authStatusView(session) {
  const lic = getLicenseStatus();
  const view = {
    licensed: Boolean(lic.valid),
    licenseError: lic.valid ? null : (lic.error || "Perangkat belum diaktivasi."),
    deviceId: getDeviceId(),
    outlet: lic.valid ? lic.outlet : null,
    expiresAt: lic.valid ? lic.expiresAt : null,
    authenticated: Boolean(lic.valid && session),
    role: lic.valid && session ? session.role : null,
  };
  if (lic.valid && session?.role === "operator") {
    pruneExpiredSessions();
    view.nextCode = currentAccessCode;
    view.activeSessions = authSessions.size;
  }
  return view;
}

loadLicenseState();
loadAuthSessions();

const DISPLAY_STALE_MS = 12000;
let lastDisplaySeen = 0;
let activeDisplayId = null;
let lastDisplayPlayingAt = 0;
let lastAudibleVolume = (() => {
  const cur = Number(state.settings?.volume);
  return Number.isFinite(cur) && cur > 0 ? Math.max(10, Math.min(100, Math.round(cur))) : 100;
})();
let searchMirror = null;
let searchMirrorClientId = null;
let searchMirrorSeq = 0;

function recoverAfterRestart() {
  let changed = false;
  for (const ticket of state.tickets) {
    for (const slot of ticket.slots || []) {
      if (slot.status === "playing") {
        slot.status = "ready";
        changed = true;
      }
      if (slot.status === "preparing") {
        slot.introCompleted = false;
        if (isUsableFile(slot.file)) {
          slot.status = "ready";
          slot.streamDeferred = false;
        } else if (slot.videoId && VIDEO_ID_RE.test(slot.videoId)) {
          slot.prepareToken = null;
          slot.streamDeferred = true;
          if (!slot.title || slot.title === "Menyiapkan..." || !(Number(slot.duration) > 0)) {
            const recoverTicketId = ticket.id;
            const recoverSlotNo = slot.slotNo;
            const recoverVideoId = slot.videoId;
            setImmediate(() => {
              void resolveMetadata(recoverVideoId)
                .then((meta) => {
                  const t = findTicket(recoverTicketId);
                  const s = t?.slots.find((item) => item.slotNo === recoverSlotNo);
                  if (!t || !s || !["waiting", "playing"].includes(t.status)) return;
                  if (s.videoId !== recoverVideoId || s.status === "removed" || s.status === "skipped") return;
                  s.title = meta.title;
                  s.duration = meta.duration;
                  s.thumbnail = meta.thumbnail;
                  s.loudnessDb = parseLoudnessDb(meta.loudnessDb) ?? parseLoudnessDb(s.loudnessDb);
                  saveState();
                  broadcast();
                })
                .catch(() => {});
            });
          }
        } else {
          slot.status = "failed";
          slot.streamDeferred = false;
          slot.error = "Server restart saat menyiapkan lagu. Ganti lagu untuk mencoba lagi.";
        }
        changed = true;
      }
      if (slot.pending) {
        slot.pending = null;
        slot.lastError = "Server restart saat mengganti lagu.";
        changed = true;
      }
    }
    if (ticket.status === "playing") {
      ticket.status = "waiting";
      changed = true;
    }
  }
  if (state.current) {
    state.current = null;
    changed = true;
  }
  if (state.intro) {
    state.intro = null;
    changed = true;
  }
  cleanupOldBgFiles("intro", state?.settings?.introBgFile || null);
  cleanupOldBgFiles("idle", state?.settings?.idleBgFile || null);
  if (!state.bgm || typeof state.bgm !== "object") {
    state.bgm = freshState().bgm;
    changed = true;
  }
  for (const track of state.bgm.tracks || []) {
    if (track.status === "ready" && !isUsableBgmFile(track.file) && track.videoId && VIDEO_ID_RE.test(track.videoId)) {
      track.file = null;
      track.streaming = true;
      changed = true;
    } else if (track.status === "preparing") {
      if (isUsableBgmFile(track.file)) {
        track.status = "ready";
        track.streaming = false;
      } else if (track.videoId && VIDEO_ID_RE.test(track.videoId)) {
        if (track.title && track.title !== "Menyiapkan..." && Number(track.duration) > 0) {
          track.file = null;
          track.streaming = true;
          track.status = "ready";
          track.error = null;
        } else {
          setImmediate(() => void prepareBgmTrack(track.id, track.videoId));
        }
      } else {
        track.status = "failed";
        track.error = "Server restart saat menyiapkan musik latar.";
      }
      changed = true;
    }
  }
  if (pruneFinishedTickets()) changed = true;
  const readyBgm = getReadyBgmTracks();
  if (readyBgm.length > 0) {
    const normalizedIdx = ((Number(state.bgm.activeIndex) || 0) % readyBgm.length + readyBgm.length) % readyBgm.length;
    if (state.bgm.activeIndex !== normalizedIdx) {
      state.bgm.activeIndex = normalizedIdx;
      changed = true;
    }
    const activeTrack = readyBgm[normalizedIdx];
    const dur = Math.max(0, Number(activeTrack?.duration) || 0);
    const pos = Math.max(0, Number(state.bgm.position) || 0);
    const nearEnd = (dur > 15 && pos >= dur - 10) || (dur > 0 && dur <= 15 && pos >= dur - 2);
    if (nearEnd) {
      if (readyBgm.length > 1) {
        state.bgm.activeIndex = (normalizedIdx + 1) % readyBgm.length;
      }
      state.bgm.position = 0;
      state.bgm.seekId = (Number(state.bgm.seekId) || 0) + 1;
      state.bgm.transitionSeq = (Number(state.bgm.transitionSeq) || 0) + 1;
      changed = true;
    } else if (dur > 0 && pos > dur) {
      state.bgm.position = 0;
      changed = true;
    }
  } else if (Number(state.bgm.position) > 0) {
    state.bgm.position = 0;
    changed = true;
  }
  lastSavedBgmPos = Math.max(0, Number(state.bgm.position) || 0);
  if (changed) {
    logEvent("server.recovered", { message: "State dipulihkan setelah restart." });
    saveState();
  }
  setImmediate(() => scheduleBgmCache());
}

function pruneFinishedTickets() {
  const activeStatuses = new Set(["waiting", "playing"]);
  const finished = [];
  for (const ticket of state.tickets) {
    if (!activeStatuses.has(ticket.status)) finished.push(ticket);
  }
  if (finished.length <= MAX_FINISHED_TICKETS) return false;
  const keepIds = new Set(
    [...finished]
      .sort((a, b) => (Number(b.number) || 0) - (Number(a.number) || 0))
      .slice(0, MAX_FINISHED_TICKETS)
      .map((t) => t.id),
  );
  let droppedDone = 0;
  state.tickets = state.tickets.filter((ticket) => {
    if (activeStatuses.has(ticket.status) || keepIds.has(ticket.id)) return true;
    if (ticket.status === "done") droppedDone += 1;
    return false;
  });
  if (droppedDone > 0) {
    state.session.archivedDone = (Number(state.session.archivedDone) || 0) + droppedDone;
  }
  return true;
}

function sweepExpiredMemoryCaches() {
  const now = Date.now();
  for (const [k, v] of metadataCache) {
    if (!v || now - v.at >= METADATA_TTL_MS) metadataCache.delete(k);
  }
  for (const [k, v] of suggestCache) {
    if (!v || now - v.at >= SUGGEST_TTL_MS) suggestCache.delete(k);
  }
  for (const [k, v] of searchCache) {
    if (!v || now - v.at >= SEARCH_TTL_MS) searchCache.delete(k);
  }
  for (const [k, v] of streamUrlCache) {
    const expiresAt = v ? (v.expiresAt || v.at + STREAM_URL_TTL_MS) : 0;
    if (!v || now >= expiresAt) streamUrlCache.delete(k);
  }
  for (const [k, v] of hlsStreamUrlCache) {
    const expiresAt = v ? (v.expiresAt || v.at + STREAM_URL_TTL_MS) : 0;
    if (!v || now >= expiresAt) hlsStreamUrlCache.delete(k);
  }
  for (const [k, v] of hlsPlaylistCache) {
    if (!v || now - v.at >= HLS_PLAYLIST_TTL_MS) hlsPlaylistCache.delete(k);
  }
  for (const [k, at] of failedCacheDownloads) {
    if (!at || now - at >= CACHE_DOWNLOAD_RETRY_MS) failedCacheDownloads.delete(k);
  }
  for (const [ip, rec] of loginFailures) {
    if (!rec || now - rec.windowStart >= LOGIN_WINDOW_MS) loginFailures.delete(ip);
  }
  pruneExpiredSessions();
  pruneHlsSessions();
  const segCutoff = now - HLS_SEG_TTL_MS;
  for (const [videoId, videoCache] of hlsSegmentCaches) {
    for (const [idx, entry] of videoCache) {
      if (!entry.promise && entry.at < segCutoff && entry.waiters <= 0) {
        videoCache.delete(idx);
      }
    }
    if (videoCache.size === 0) hlsSegmentCaches.delete(videoId);
  }
  enforceHlsSegmentByteBudget();
}

function collectRuntimeDiagnostics() {
  let hlsBytes = 0;
  for (const videoCache of hlsSegmentCaches.values()) {
    for (const entry of videoCache.values()) {
      if (entry?.buffer) hlsBytes += entry.buffer.length;
    }
  }
  const slot = state.current ? currentSlot() : null;
  return {
    hlsCacheMB: Math.round((hlsBytes / (1024 * 1024)) * 10) / 10,
    hlsSessions: hlsSessions.size,
    metadataCache: metadataCache.size,
    searchCache: searchCache.size,
    streamUrlCache: streamUrlCache.size,
    sseClients: clients.size,
    displayClients: displayClients.size,
    activeDownloads: activeDownloadStates.size,
    activeBgmDownloads: activeBgmDownloadStates.size,
    activeYtDlpProcs,
    tickets: state.tickets.length,
    playerMode: activePlayerMode,
    currentSong: slot ? String(slot.title || state.current?.ticketId || "").slice(0, 60) : "",
    bgmPlaying: Boolean(state.bgm?.playing),
  };
}

let saveStateTimer = null;
let saveStateDirty = false;
let stateWriteInFlight = false;

function flushStateNow() {
  if (saveStateTimer) {
    clearTimeout(saveStateTimer);
    saveStateTimer = null;
  }
  if (!saveStateDirty) return;
  saveStateDirty = false;
  writeJsonFileSafe(STATE_FILE, state);
}

async function flushStateAsync() {
  if (stateWriteInFlight || !saveStateDirty) return;
  stateWriteInFlight = true;
  saveStateDirty = false;
  try {
    await writeJsonFileSafeAsync(STATE_FILE, state);
  } finally {
    stateWriteInFlight = false;
    if (saveStateDirty) void flushStateAsync();
  }
}

function saveState({ immediate = false } = {}) {
  saveStateDirty = true;
  if (immediate) {
    flushStateNow();
    return;
  }
  if (saveStateTimer) return;
  saveStateTimer = setTimeout(() => {
    saveStateTimer = null;
    void flushStateAsync();
  }, 250);
  saveStateTimer.unref?.();
}

function logEvent(type, data = {}) {
  state.events.push({ at: nowIso(), type, ...data });
  if (state.events.length > 200) {
    state.events.splice(0, state.events.length - 200);
  }
  const detail = data?.error || data?.message || "";
  errorReporter.appendLog("event", `${type}${detail ? `: ${detail}` : ""}`);
}

function findTicket(id) {
  return state.tickets.find((ticket) => ticket.id === id);
}

function findSlot(ticketId, slotNo) {
  return findTicket(ticketId)?.slots.find((slot) => slot.slotNo === slotNo) || null;
}

function prepareStillActive(ticketId, slotNo, token) {
  const ticket = findTicket(ticketId);
  if (!ticket || !["waiting", "playing"].includes(ticket.status)) return false;
  const slot = ticket.slots.find((item) => item.slotNo === slotNo);
  return Boolean(slot && slot.status === "preparing" && slot.prepareToken === token);
}

function replacementStillActive(ticketId, slotNo, token) {
  return findSlot(ticketId, slotNo)?.pending?.token === token;
}

function parseYouTubeId(input) {
  if (typeof input !== "string") return null;
  const raw = input.trim();
  if (VIDEO_ID_RE.test(raw)) return raw;
  const urlMatch = raw.match(/https?:\/\/[^\s<>"]+/i);
  let value = urlMatch ? urlMatch[0].replace(/[.,);\]!]+$/, "") : raw;
  if (!/^https?:\/\//i.test(value)) {
    const bareMatch = value.match(
      /(?:^|\s)((?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be|youtube-nocookie\.com)\/[^\s<>"]+)/i,
    );
    if (bareMatch) {
      value = `https://${bareMatch[1].replace(/[.,);\]!]+$/, "")}`;
    }
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "");
  if (host === "youtu.be") {
    const id = url.pathname.split("/").filter(Boolean)[0];
    return id && VIDEO_ID_RE.test(id) ? id : null;
  }
  if (
    host === "youtube.com" ||
    host === "m.youtube.com" ||
    host === "music.youtube.com" ||
    host === "youtube-nocookie.com"
  ) {
    if (url.pathname === "/watch") {
      const id = url.searchParams.get("v");
      return id && VIDEO_ID_RE.test(id) ? id : null;
    }
    const parts = url.pathname.split("/").filter(Boolean);
    if (["shorts", "embed", "live"].includes(parts[0])) {
      const id = parts[1];
      return id && VIDEO_ID_RE.test(id) ? id : null;
    }
  }
  return null;
}

function isUsableFile(file) {
  if (!file) return false;
  try {
    return fs.statSync(file).size > 100_000;
  } catch {
    return false;
  }
}

function isUsableBgmFile(file) {
  if (!file) return false;
  try {
    return fs.statSync(file).size > 32_000;
  } catch {
    return false;
  }
}

const MEDIA_TYPES = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg",
  ".opus": "audio/ogg",
  ".ogg": "audio/ogg",
};

function mediaType(file) {
  return MEDIA_TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
}

const INNERTUBE_SEARCH_URL = "https://www.youtube.com/youtubei/v1/search?prettyPrint=false";
const INNERTUBE_BROWSE_URL = "https://www.youtube.com/youtubei/v1/browse?prettyPrint=false";
const INNERTUBE_CLIENT = {
  clientName: "WEB",
  clientVersion: "2.20241201.00.00",
  hl: "id",
  gl: "ID",
};
const INNERTUBE_HEADERS = {
  "Content-Type": "application/json",
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  "Accept-Language": "id-ID,id;q=0.9,en-US;q=0.8,en;q=0.7",
  Origin: "https://www.youtube.com",
  Referer: "https://www.youtube.com/",
};
const SUGGEST_URL = "https://suggestqueries.google.com/complete/search";
const METADATA_TTL_MS = 60 * 60_000;
const METADATA_CACHE_MAX = LOW_MEM_HOST ? 100 : 200;
const SUGGEST_TTL_MS = 10 * 60_000;
const SUGGEST_CACHE_MAX = LOW_MEM_HOST ? 40 : 80;
const SUGGEST_LIMIT = 6;

const metadataCache = new Map();
const suggestCache = new Map();

function parseLoudnessDb(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < -30 || n > 20) return null;
  return Math.round(n * 100) / 100;
}

const loudnessJobs = new Map();

function ensureVideoLoudness(videoId, onResolved) {
  if (!videoId || !VIDEO_ID_RE.test(videoId)) return;
  const cached = metadataCache.get(videoId);
  const cachedDb = parseLoudnessDb(cached?.loudnessDb);
  if (cachedDb !== null) {
    onResolved?.(cachedDb);
    return;
  }
  let job = loudnessJobs.get(videoId);
  if (!job) {
    job = fetchFastYoutubeMetadata(videoId)
      .then((meta) => {
        if (!meta) return null;
        cacheMetadata(meta);
        return parseLoudnessDb(meta.loudnessDb);
      })
      .catch(() => null)
      .finally(() => {
        if (loudnessJobs.get(videoId) === job) loudnessJobs.delete(videoId);
      });
    loudnessJobs.set(videoId, job);
  }
  void job.then((db) => {
    if (db !== null) onResolved?.(db);
  });
}

function cacheMetadata(meta) {
  if (!meta || typeof meta.videoId !== "string" || !VIDEO_ID_RE.test(meta.videoId)) return;
  const duration = Number(meta.duration) || 0;
  if (duration <= 0) return;
  const prev = metadataCache.get(meta.videoId);
  const loudnessDb = parseLoudnessDb(meta.loudnessDb) ?? parseLoudnessDb(prev?.loudnessDb);
  metadataCache.delete(meta.videoId);
  metadataCache.set(meta.videoId, {
    at: Date.now(),
    videoId: meta.videoId,
    title: String(meta.title || meta.videoId).slice(0, 220),
    duration,
    thumbnail: String(meta.thumbnail || `https://i.ytimg.com/vi/${meta.videoId}/hqdefault.jpg`),
    loudnessDb,
  });
  while (metadataCache.size > METADATA_CACHE_MAX) {
    const oldest = metadataCache.keys().next().value;
    metadataCache.delete(oldest);
  }
}

function parseDurationText(text) {
  const parts = String(text || "").trim().split(/[:.]/);
  if (parts.length < 2 || parts.length > 3) return 0;
  let total = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return 0;
    total = total * 60 + Number(part);
  }
  return Number.isFinite(total) && total > 0 ? total : 0;
}

function extractText(node) {
  if (!node || typeof node !== "object") return "";
  if (typeof node.simpleText === "string") return node.simpleText;
  if (Array.isArray(node.runs)) {
    return node.runs.map((run) => (run && typeof run.text === "string" ? run.text : "")).join("");
  }
  return "";
}

function isLiveRenderer(vr) {
  if (!vr || !vr.lengthText) return true;
  if (Array.isArray(vr.badges)) {
    for (const badge of vr.badges) {
      if (badge?.metadataBadgeRenderer?.style === "BADGE_STYLE_TYPE_LIVE_NOW") return true;
    }
  }
  if (Array.isArray(vr.thumbnailOverlays)) {
    for (const overlay of vr.thumbnailOverlays) {
      if (overlay?.thumbnailOverlayTimeStatusRenderer?.style === "LIVE") return true;
    }
  }
  return false;
}

function extractLockupDuration(lm) {
  const overlays = lm?.contentImage?.thumbnailViewModel?.overlays;
  if (!Array.isArray(overlays)) return 0;
  for (const overlay of overlays) {
    const badges = overlay?.thumbnailBottomOverlayViewModel?.badges;
    if (!Array.isArray(badges)) continue;
    for (const badge of badges) {
      const text = badge?.thumbnailBadgeViewModel?.text;
      const secs = parseDurationText(text);
      if (secs > 0) return secs;
    }
  }
  return 0;
}

function extractInnerTubeMedia(root, { fallbackChannel = "", maxResults = SEARCH_LIMIT, maxSeconds = getMaxSongSeconds() } = {}) {
  const videos = [];
  const channels = [];
  const seenVideos = new Set();
  const seenChannels = new Set();
  const stack = [root?.contents || root];

  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i -= 1) {
        stack.push(node[i]);
      }
      continue;
    }

    if (node.channelRenderer && typeof node.channelRenderer === "object") {
      const cr = node.channelRenderer;
      const channelId = typeof cr.channelId === "string" ? cr.channelId : "";
      const title = extractText(cr.title).trim().slice(0, 80);
      if (channelId && title && !seenChannels.has(channelId)) {
        seenChannels.add(channelId);
        channels.push({ channelId, title });
      }
      continue;
    }

    if (node.videoRenderer && typeof node.videoRenderer === "object") {
      const vr = node.videoRenderer;
      const id = vr?.videoId;
      if (
        typeof id === "string" &&
        VIDEO_ID_RE.test(id) &&
        !seenVideos.has(id) &&
        !isLiveRenderer(vr)
      ) {
        const duration = parseDurationText(extractText(vr.lengthText));
        if (duration > 0 && duration <= maxSeconds) {
          seenVideos.add(id);
          const title = extractText(vr.title).trim().slice(0, 220) || "Tanpa Judul";
          const channel = (
            extractText(vr.ownerText) ||
            extractText(vr.longBylineText) ||
            fallbackChannel
          )
            .trim()
            .slice(0, 80);
          cacheMetadata({
            videoId: id,
            title,
            duration,
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          });
          videos.push({
            videoId: id,
            title,
            channel,
            duration,
            thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${id}`,
          });
        }
      }
      continue;
    }

    if (
      node.lockupViewModel &&
      node.lockupViewModel.contentType === "LOCKUP_CONTENT_TYPE_VIDEO"
    ) {
      const lm = node.lockupViewModel;
      const id = lm?.contentId;
      if (typeof id === "string" && VIDEO_ID_RE.test(id) && !seenVideos.has(id)) {
        const duration = extractLockupDuration(lm);
        if (duration > 0 && duration <= maxSeconds) {
          seenVideos.add(id);
          const title = String(lm?.metadata?.lockupMetadataViewModel?.title?.content || "")
            .trim()
            .slice(0, 220) || "Tanpa Judul";
          const partText =
            lm?.metadata?.lockupMetadataViewModel?.metadata?.contentMetadataViewModel
              ?.metadataRows?.[0]?.metadataParts?.[0]?.text?.content || "";
          const channel = String(partText || fallbackChannel).trim().slice(0, 80);
          cacheMetadata({
            videoId: id,
            title,
            duration,
            thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          });
          videos.push({
            videoId: id,
            title,
            channel,
            duration,
            thumbnail: `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
            url: `https://www.youtube.com/watch?v=${id}`,
          });
        }
      }
      continue;
    }

    const keys = Object.keys(node);
    for (let i = keys.length - 1; i >= 0; i -= 1) {
      const value = node[keys[i]];
      if (value && typeof value === "object") stack.push(value);
    }
  }

  return { videos: videos.slice(0, maxResults), channels };
}

function extractBalancedJsonObject(text, startIdx) {
  if (!text || startIdx < 0 || text[startIdx] !== "{") return null;
  let depth = 0;
  let inStr = false;
  let escaped = false;
  for (let i = startIdx; i < text.length; i += 1) {
    const ch = text[i];
    if (inStr) {
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inStr = false;
      }
      continue;
    }
    if (ch === '"') {
      inStr = true;
    } else if (ch === "{") {
      depth += 1;
    } else if (ch === "}") {
      depth -= 1;
      if (depth === 0) return text.slice(startIdx, i + 1);
    }
  }
  return null;
}

async function fetchFastYoutubeMetadata(videoId) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(
      `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=id`,
      {
        headers: {
          "User-Agent": INNERTUBE_HEADERS["User-Agent"],
          "Accept-Language": INNERTUBE_HEADERS["Accept-Language"],
        },
        signal: controller.signal,
      },
    );
    if (!response.ok) return null;
    const html = await response.text();
    const marker = "ytInitialPlayerResponse = ";
    const markerIdx = html.indexOf(marker);
    if (markerIdx < 0) return null;
    const rawJson = extractBalancedJsonObject(html, markerIdx + marker.length);
    if (!rawJson) return null;
    const parsed = JSON.parse(rawJson);
    const ps = parsed?.playabilityStatus;
    if (ps?.status === "LIVE_STREAM_OFFLINE") {
      const err = new Error("Video ini masih berupa premiere atau siaran langsung yang belum tayang.");
      err.permanentFastFail = true;
      throw err;
    }
    if (
      ps?.status === "ERROR" ||
      (ps?.status === "UNPLAYABLE" &&
        isPermanentPrepareError(ps?.reason || "") &&
        !isClientRecoverableError(ps?.reason || ""))
    ) {
      const err = new Error(friendlyYtError(ps?.reason || "Video tidak tersedia di YouTube."));
      err.permanentFastFail = true;
      throw err;
    }
    if (ps?.status !== "OK") return null;
    const vd = parsed?.videoDetails;
    if (!vd || typeof vd !== "object") return null;
    const isLiveNow = Boolean(
      vd.isLive || parsed?.microformat?.playerMicroformatRenderer?.liveBroadcastDetails?.isLiveNow,
    );
    if (isLiveNow) {
      throw new Error("Live stream tidak didukung.");
    }
    const duration = Number(vd.lengthSeconds) || 0;
    if (duration <= 0) return null;
    const thumbs = Array.isArray(vd?.thumbnail?.thumbnails) ? vd.thumbnail.thumbnails : [];
    const lastThumb = thumbs.length ? thumbs[thumbs.length - 1]?.url : "";
    return {
      videoId: VIDEO_ID_RE.test(vd.videoId || "") ? vd.videoId : videoId,
      title: String(vd.title || videoId).slice(0, 220),
      duration,
      thumbnail: String(lastThumb || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`),
      loudnessDb: parseLoudnessDb(parsed?.playerConfig?.audioConfig?.loudnessDb),
    };
  } catch (error) {
    if (error?.message === "Live stream tidak didukung." || error?.permanentFastFail) throw error;
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

const MAX_PARALLEL_METADATA = LOW_MEM_HOST ? 2 : 4;
let activeMetadataProcs = 0;
const metadataWaiters = [];
const metadataJobs = new Map();

async function withMetadataSlot(fn) {
  if (activeMetadataProcs >= MAX_PARALLEL_METADATA) {
    await new Promise((resolve) => metadataWaiters.push(resolve));
  }
  activeMetadataProcs += 1;
  try {
    return await fn();
  } finally {
    activeMetadataProcs = Math.max(0, activeMetadataProcs - 1);
    if (metadataWaiters.length && activeMetadataProcs < MAX_PARALLEL_METADATA) {
      const next = metadataWaiters.shift();
      next();
    }
  }
}

function assertMetadataDuration(meta, maxSeconds) {
  if (meta.duration > maxSeconds) {
    throw new Error(
      `Durasi ${formatDuration(meta.duration)} melebihi batas ${formatDuration(maxSeconds)}.`,
    );
  }
  return meta;
}

async function resolveMetadata(videoId, { maxSeconds = getMaxSongSeconds(), urgent = false } = {}) {
  const cached = metadataCache.get(videoId);
  if (cached && Date.now() - cached.at < METADATA_TTL_MS) {
    return assertMetadataDuration(
      {
        videoId: cached.videoId,
        title: cached.title,
        duration: cached.duration,
        thumbnail: cached.thumbnail,
        loudnessDb: parseLoudnessDb(cached.loudnessDb),
      },
      maxSeconds,
    );
  }

  let job = metadataJobs.get(videoId);
  if (!job) {
    job = withMetadataSlot(async () => {
      const fastMeta = await fetchFastYoutubeMetadata(videoId);
      if (fastMeta) {
        cacheMetadata(fastMeta);
        return fastMeta;
      }

      const url = `https://www.youtube.com/watch?v=${videoId}`;
      let stdout;
      let lastError = null;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const result = await execYtDlpP(
            [...YTDLP_BASE_ARGS, "--no-playlist", "--skip-download", "--dump-single-json", url],
            {
              maxBuffer: 8 * 1024 * 1024,
              timeout: 25_000,
              windowsHide: true,
              env: ytDlpEnv(),
              priority: urgent,
            },
          );
          stdout = result.stdout;
          lastError = null;
          break;
        } catch (error) {
          lastError = error;
          if (attempt === 0) await sleepMs(1500);
        }
      }
      if (!stdout) {
        throw new Error(friendlyYtError(lastError));
      }

      let info;
      try {
        info = JSON.parse(stdout);
      } catch {
        throw new Error("Gagal membaca informasi lagu.");
      }

      if (info._type === "playlist") throw new Error("URL harus video tunggal.");
      if (info.is_live || info.live_status === "is_live") {
        throw new Error("Live stream tidak didukung.");
      }

      const duration = Number(info.duration) || 0;
      if (!duration) throw new Error("Durasi video tidak diketahui.");

      const meta = {
        videoId: info.id || videoId,
        title: String(info.title || videoId).slice(0, 220),
        duration,
        thumbnail: String(info.thumbnail || ""),
        loudnessDb: parseLoudnessDb(info.loudness),
      };
      cacheMetadata(meta);
      return meta;
    }).finally(() => {
      if (metadataJobs.get(videoId) === job) metadataJobs.delete(videoId);
    });
    metadataJobs.set(videoId, job);
  }

  const meta = await job;
  return assertMetadataDuration(meta, maxSeconds);
}

const SEARCH_LIMIT = 15;
const SEARCH_TTL_MS = 10 * 60_000;
const SEARCH_CACHE_MAX = LOW_MEM_HOST ? 20 : 40;
const PITCH_TERMS = {
  male: "nada pria",
  female: "nada wanita",
};
const searchCache = new Map();
const searchJobs = new Map();

function normalizePitch(value) {
  return value === "male" || value === "female" ? value : "";
}

function applyPitch(query, pitch) {
  const term = PITCH_TERMS[pitch];
  if (!term) return query;

  const existing = query.match(/\bnada\s+(pria|wanita)\b/i);
  if (existing) {
    const wanted = pitch === "male" ? "pria" : "wanita";
    if (existing[1].toLowerCase() === wanted) return query;
    return query.replace(existing[0], term);
  }
  return `${query} ${term}`;
}

const KARAOKE_STRONG_RE =
  /\b(karaoke|minus\s*one|minusone|instrumental|no\s*vocal|tanpa\s*vokal|off\s*vocal|offvocal|sing\s*along|backing\s*track|karafun|sing\s*king)\b/i;
const NON_KARAOKE_VIDEO_RE =
  /\b(official\s*(music\s*)?video|official\s*mv|official\s*audio|official\s*lyric|music\s*video|\bmv\b|live\s*performance|reaction|podcast|full\s*album|lirik\s*lagu|lyric\s*video)\b/i;

function applyKaraoke(query) {
  if (KARAOKE_STRONG_RE.test(query)) return query;
  return `${query} karaoke`;
}

function tokenizeSearch(text) {
  return String(text || "")
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length >= 2);
}

async function runSearchInnerTube(query, { maxResults = SEARCH_LIMIT + 5, maxSeconds = getMaxSongSeconds() } = {}) {
  const response = await fetch(INNERTUBE_SEARCH_URL, {
    method: "POST",
    headers: INNERTUBE_HEADERS,
    body: JSON.stringify({
      context: { client: INNERTUBE_CLIENT },
      query,
    }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status} dari server katalog lagu.`);
  }

  const data = await response.json();
  return extractInnerTubeMedia(data, { maxResults, maxSeconds });
}

async function fetchChannelVideosInnerTube(channelId, channelTitle, { maxSeconds = getMaxSongSeconds() } = {}) {
  if (!channelId) return [];
  try {
    const response = await fetch(INNERTUBE_BROWSE_URL, {
      method: "POST",
      headers: INNERTUBE_HEADERS,
      body: JSON.stringify({
        context: { client: INNERTUBE_CLIENT },
        browseId: channelId,
        params: "EgZ2aWRlb3PyBgQKAjoA",
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return [];
    const data = await response.json();
    const { videos } = extractInnerTubeMedia(data, {
      fallbackChannel: channelTitle,
      maxResults: 12,
      maxSeconds,
    });
    return videos;
  } catch {
    return [];
  }
}

async function runSearchYtDlp(query, { maxSeconds = getMaxSongSeconds() } = {}) {
  let stdout;
  try {
    const result = await execYtDlpP(
      [...YTDLP_BASE_ARGS, "--flat-playlist", "--dump-single-json", `ytsearch${SEARCH_LIMIT}:${query}`],
      { maxBuffer: 64 * 1024 * 1024, timeout: 45_000, windowsHide: true, env: ytDlpEnv() },
    );
    stdout = result.stdout;
  } catch (error) {
    throw new Error(cleanError(error));
  }

  let info;
  try {
    info = JSON.parse(stdout);
  } catch {
    throw new Error("Gagal membaca hasil pencarian lagu.");
  }

  const seen = new Set();
  const results = [];
  for (const entry of Array.isArray(info.entries) ? info.entries : []) {
    if (typeof entry.id !== "string" || !VIDEO_ID_RE.test(entry.id)) continue;
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const duration = Number(entry.duration) || 0;
    if (duration > maxSeconds) continue;
    const title = String(entry.title || "Tanpa judul").slice(0, 220);
    if (duration > 0) {
      cacheMetadata({
        videoId: entry.id,
        title,
        duration,
        thumbnail: `https://i.ytimg.com/vi/${entry.id}/hqdefault.jpg`,
      });
    }
    results.push({
      videoId: entry.id,
      title,
      channel: String(entry.channel || entry.uploader || "").slice(0, 80),
      duration,
      thumbnail: `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${entry.id}`,
    });
  }
  return results;
}

async function runSearch(query, { maxSeconds = getMaxSongSeconds() } = {}) {
  try {
    const found = await runSearchInnerTube(query, { maxSeconds });
    if (found.videos.length > 0 || found.channels.length > 0) return found;
    console.warn("[search] InnerTube returned 0 valid items, fallback ke yt-dlp.");
  } catch (error) {
    console.warn(`[search] InnerTube gagal, fallback ke yt-dlp: ${cleanError(error)}`);
  }
  const videos = await runSearchYtDlp(query, { maxSeconds });
  return { videos, channels: [] };
}

async function fetchSuggestions(rawQuery) {
  const query = String(rawQuery || "").trim().replace(/\s+/g, " ").slice(0, 80);
  if (query.length < 2 || /^https?:\/\//i.test(query)) return [];

  const key = query.toLowerCase();
  const cached = suggestCache.get(key);
  if (cached && Date.now() - cached.at < SUGGEST_TTL_MS) {
    return cached.items;
  }

  try {
    const url = `${SUGGEST_URL}?client=firefox&ds=yt&hl=id&gl=ID&q=${encodeURIComponent(query)}`;
    const response = await fetch(url, {
      headers: {
        "User-Agent": INNERTUBE_HEADERS["User-Agent"],
        "Accept-Language": INNERTUBE_HEADERS["Accept-Language"],
      },
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) return [];

    const text = await response.text();
    const start = text.indexOf("[");
    const end = text.lastIndexOf("]");
    if (start < 0 || end <= start) return [];

    const parsed = JSON.parse(text.slice(start, end + 1));
    const rawItems = Array.isArray(parsed?.[1]) ? parsed[1] : [];
    const seen = new Set();
    const items = [];

    for (const entry of rawItems) {
      const value = Array.isArray(entry) ? entry[0] : entry;
      if (typeof value !== "string") continue;
      const clean = value.trim().replace(/\s+/g, " ").slice(0, 80);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      if (seen.has(lower)) continue;
      seen.add(lower);
      items.push(clean);
      if (items.length >= SUGGEST_LIMIT) break;
    }

    suggestCache.delete(key);
    suggestCache.set(key, { at: Date.now(), items });
    while (suggestCache.size > SUGGEST_CACHE_MAX) {
      const oldest = suggestCache.keys().next().value;
      suggestCache.delete(oldest);
    }
    return items;
  } catch {
    return [];
  }
}

const STREAM_URL_TTL_MS = 45 * 60_000;
const STREAM_URL_CACHE_MAX = LOW_MEM_HOST ? 64 : 120;
const streamUrlCache = new Map();
const streamJobs = new Map();
const PREVIEW_STREAM_FORMAT = "18/b[height<=360][ext=mp4]/ba[ext=m4a]/ba";
const BGM_STREAM_FORMAT =
  "140/ba[ext=m4a][protocol^=http][protocol!=m3u8][protocol!=m3u8_native]/ba[ext=webm][protocol^=http][protocol!=m3u8][protocol!=m3u8_native]/ba[protocol^=http][protocol!=m3u8][protocol!=m3u8_native]";
const MAIN_STREAM_FORMAT =
  "18/b[height<=360][ext=mp4][vcodec!=none][acodec!=none]/b[height<=360][vcodec!=none][acodec!=none]";

function computeStreamUrlExpiresAt(streamUrl, mode) {
  const raw = String(streamUrl || "");
  const match = raw.match(/[?&]expire=(\d{9,12})(?:&|$)/) || raw.match(/\/expire\/(\d{9,12})(?:\/|$)/);
  if (match) {
    const safeMs = Number(match[1]) * 1000 - 10 * 60_000;
    if (safeMs > Date.now() + 60_000) {
      return Math.min(safeMs, Date.now() + 5 * 3600_000);
    }
  }
  return Date.now() + (mode === "bgm" ? 4 * 3600_000 : STREAM_URL_TTL_MS);
}

function streamCacheKey(videoId, mode) {
  return `${mode}:${videoId}`;
}

async function resolveRemoteStreamUrl(
  videoId,
  { forceRefresh = false, allowAudioOnly = false, profile = "", priority = false, excludeClients = [] } = {},
) {
  const mode = profile || (allowAudioOnly ? "preview" : "main");
  const key = streamCacheKey(videoId, mode);
  if (forceRefresh) streamUrlCache.delete(key);
  if (!forceRefresh) {
    const cached = streamUrlCache.get(key);
    const expiresAt = cached ? (cached.expiresAt || cached.at + STREAM_URL_TTL_MS) : 0;
    if (cached && Date.now() < expiresAt) {
      return cached.url;
    }
    if (streamJobs.has(key)) return streamJobs.get(key);
  }

  const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
  const targetFormat = mode === "preview" ? PREVIEW_STREAM_FORMAT : MAIN_STREAM_FORMAT;
  const allAttempts =
    mode === "bgm"
      ? [
          {
            client: "visionos",
            args: [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--extractor-args",
              "youtube:player_client=visionos",
              "-f",
              BGM_STREAM_FORMAT,
              "-g",
              videoUrl,
            ],
          },
          {
            client: "tv_simply",
            args: [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--extractor-args",
              "youtube:player_client=tv_simply",
              "-f",
              PREVIEW_STREAM_FORMAT,
              "-g",
              videoUrl,
            ],
          },
          {
            client: "default",
            args: [...YTDLP_BASE_ARGS, "--no-playlist", "-f", PREVIEW_STREAM_FORMAT, "-g", videoUrl],
          },
        ]
      : [
          {
            client: "tv_simply",
            args: [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--extractor-args",
              "youtube:player_client=tv_simply",
              "-f",
              targetFormat,
              "-g",
              videoUrl,
            ],
          },
          {
            client: "default",
            args: [...YTDLP_BASE_ARGS, "--no-playlist", "-f", targetFormat, "-g", videoUrl],
          },
          {
            client: "android_vr",
            args: [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--extractor-args",
              "youtube:player_client=android_vr",
              "-f",
              targetFormat,
              "-g",
              videoUrl,
            ],
          },
          {
            client: "mweb",
            args: [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--extractor-args",
              "youtube:player_client=mweb",
              "-f",
              targetFormat,
              "-g",
              videoUrl,
            ],
          },
        ];

  const excluded = new Set(Array.isArray(excludeClients) ? excludeClients.filter(Boolean) : []);
  const filteredAttempts = allAttempts.filter((item) => !excluded.has(item.client));
  const attempts = filteredAttempts.length ? filteredAttempts : allAttempts;

  const job = (async () => {
    let streamUrl = "";
    let winningClient = "";
    let lastError = null;
    for (const attempt of attempts) {
      try {
        const { stdout } = await execYtDlpP(attempt.args, {
          maxBuffer: 4 * 1024 * 1024,
          timeout: 25_000,
          windowsHide: true,
          env: ytDlpEnv(),
          priority,
        });
        const candidate = String(stdout || "")
          .split(/\r?\n/)
          .map((line) => line.trim())
          .find((line) => /^https?:\/\//i.test(line));
        if (candidate) {
          streamUrl = candidate;
          winningClient = attempt.client;
          lastError = null;
          break;
        }
      } catch (err) {
        lastError = err;
        if (isPermanentPrepareError(err)) break;
      }
    }
    if (!streamUrl) {
      if (lastError && mode !== "bgm") throw lastError;
      throw new Error(
        mode === "bgm"
          ? "Aliran musik latar tidak tersedia."
          : mode === "preview"
            ? "Aliran pratinjau lagu tidak tersedia."
            : "Aliran lagu tidak tersedia.",
      );
    }

    streamUrlCache.delete(key);
    streamUrlCache.set(key, {
      at: Date.now(),
      expiresAt: computeStreamUrlExpiresAt(streamUrl, mode),
      url: streamUrl,
      client: winningClient,
    });
    while (streamUrlCache.size > STREAM_URL_CACHE_MAX) {
      const oldest = streamUrlCache.keys().next().value;
      streamUrlCache.delete(oldest);
    }
    return streamUrl;
  })();

  if (!forceRefresh) {
    const tracked = job.finally(() => streamJobs.delete(key));
    streamJobs.set(key, tracked);
    return tracked;
  }
  return job;
}

const HLS_STREAM_MAX_HEIGHT = 1080;
const HLS_SESSION_TTL_MS = 30 * 60_000;
const HLS_SESSION_MAX = LOW_MEM_HOST ? 24 : 96;
const HLS_PLAYLIST_TTL_MS = 10 * 60_000;
const HLS_PLAYLIST_CACHE_MAX = LOW_MEM_HOST ? 16 : 32;
const HLS_SEG_PREFETCH_AHEAD = LOW_MEM_HOST ? 1 : 2;
const HLS_SEG_CACHE_PER_VIDEO = LOW_MEM_HOST ? 3 : 6;
const HLS_SEG_CACHE_MAX_VIDEOS = LOW_MEM_HOST ? 2 : 3;
const HLS_SEG_CACHE_MAX_BYTES = (LOW_MEM_HOST ? 24 : 64) * 1024 * 1024;
const HLS_SEG_TTL_MS = 10 * 60_000;
const HLS_SEG_ATTEMPT_TIMEOUT_MS = 4500;
const HLS_SEG_TOTAL_TIMEOUT_MS = 14_000;
const hlsStreamUrlCache = new Map();
const hlsStreamJobs = new Map();
const playableStreamJobs = new Map();
const hlsPlaylistCache = new Map();
const hlsPlaylistJobs = new Map();
const hlsPlaylistRefreshJobs = new Map();
const hlsSegmentCaches = new Map();
const hlsSessions = new Map();
let prewarmedNextSlotKey = "";
let prewarmedNextManifestKey = "";
let activeSpeculativePrewarmId = "";
let lastSpeculativePrewarmAt = 0;

function hlsStreamSelector(maxHeight) {
  const limit = Math.max(360, Math.min(HLS_STREAM_MAX_HEIGHT, Number(maxHeight) || HLS_STREAM_MAX_HEIGHT));
  return (
    `b[height<=${limit}][protocol^=m3u8][vcodec^=avc1][acodec!=none]/` +
    `b[height<=${limit}][protocol^=m3u8][vcodec!=none][acodec!=none]/` +
    `b[height<=${limit}][protocol^=m3u8]`
  );
}

function hlsStreamCacheKey(videoId) {
  return `${Math.min(HLS_STREAM_MAX_HEIGHT, getMaxHeight())}:${videoId}`;
}

async function resolveRemoteHlsStreamUrl(videoId, { forceRefresh = false, priority = false } = {}) {
  const key = hlsStreamCacheKey(videoId);
  if (forceRefresh) hlsStreamUrlCache.delete(key);
  if (!forceRefresh) {
    const cached = hlsStreamUrlCache.get(key);
    const expiresAt = cached ? (cached.expiresAt || cached.at + STREAM_URL_TTL_MS) : 0;
    if (cached && Date.now() < expiresAt) {
      return cached.url;
    }
    if (hlsStreamJobs.has(key)) return hlsStreamJobs.get(key);
  }

  const job = (async () => {
    const { stdout } = await execYtDlpP(
      [
        ...YTDLP_BASE_ARGS,
        "--no-playlist",
        "--extractor-args",
        "youtube:player_client=web_embedded,web",
        "-f",
        hlsStreamSelector(getMaxHeight()),
        "-g",
        `https://www.youtube.com/watch?v=${videoId}`,
      ],
      { maxBuffer: 4 * 1024 * 1024, timeout: 25_000, windowsHide: true, env: ytDlpEnv(), priority },
    );
    const streamUrl = String(stdout || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => /^https?:\/\//i.test(line));
    if (!streamUrl) throw new Error("Aliran HLS lagu tidak tersedia.");

    cacheHlsStreamUrl(key, streamUrl);
    return streamUrl;
  })();

  if (!forceRefresh) {
    const tracked = job.finally(() => hlsStreamJobs.delete(key));
    hlsStreamJobs.set(key, tracked);
    return tracked;
  }
  return job;
}

// HLS dari web_embedded memberi resolusi 720p/1080p dengan audio menyatu,
// sedangkan progressive di klien itu terkunci di 360p. Bila HLS tidak
// tersedia, pemanggil turun ke aliran progresif 360p.
const STREAM_START_RESOLVE_GRACE_MS = 6000;
let streamResolveQuietUntil = 0;
let activeStreamResolveCount = 0;
const streamResolveWaiters = [];

async function withStreamResolveSlot(fn, { urgent = false } = {}) {
  const getLimit = () => 1;
  if (activeStreamResolveCount >= getLimit()) {
    await new Promise((resolve) => {
      if (urgent) {
        streamResolveWaiters.unshift(resolve);
      } else {
        streamResolveWaiters.push(resolve);
      }
    });
  }
  activeStreamResolveCount += 1;
  try {
    if (!urgent && playbackMediaSource() === "stream") {
      const waitMs = Math.min(STREAM_START_RESOLVE_GRACE_MS, streamResolveQuietUntil - Date.now());
      if (waitMs > 0) await sleepMs(waitMs);
    }
    if (!urgent && playbackMediaSource()) await sleepMs(120);
    return await fn();
  } finally {
    activeStreamResolveCount = Math.max(0, activeStreamResolveCount - 1);
    while (streamResolveWaiters.length && activeStreamResolveCount < getLimit()) {
      const next = streamResolveWaiters.shift();
      next();
    }
  }
}

function getFreshPlayableStreamProtocol(videoId) {
  const hlsCached = hlsStreamUrlCache.get(hlsStreamCacheKey(videoId));
  const hlsExpiresAt = hlsCached ? (hlsCached.expiresAt || hlsCached.at + STREAM_URL_TTL_MS) : 0;
  if (hlsCached && Date.now() < hlsExpiresAt) {
    return "hls";
  }
  const progCached = streamUrlCache.get(streamCacheKey(videoId, "main"));
  const progExpiresAt = progCached ? (progCached.expiresAt || progCached.at + STREAM_URL_TTL_MS) : 0;
  if (progCached && Date.now() < progExpiresAt) {
    return "progressive";
  }
  return null;
}

function cacheHlsStreamUrl(key, url) {
  hlsStreamUrlCache.delete(key);
  hlsStreamUrlCache.set(key, {
    at: Date.now(),
    expiresAt: Math.min(computeStreamUrlExpiresAt(url, "main"), Date.now() + STREAM_URL_TTL_MS),
    url,
  });
  while (hlsStreamUrlCache.size > STREAM_URL_CACHE_MAX) {
    const oldest = hlsStreamUrlCache.keys().next().value;
    hlsStreamUrlCache.delete(oldest);
  }
}

function cacheMainStreamUrl(key, url, client = "tv_simply") {
  streamUrlCache.delete(key);
  streamUrlCache.set(key, {
    at: Date.now(),
    expiresAt: computeStreamUrlExpiresAt(url, "main"),
    url,
    client,
  });
  while (streamUrlCache.size > STREAM_URL_CACHE_MAX) {
    const oldest = streamUrlCache.keys().next().value;
    streamUrlCache.delete(oldest);
  }
}

async function resolvePlayableStream(videoId, { urgent = false, forceRefresh = false } = {}) {
  const hlsKey = hlsStreamCacheKey(videoId);
  const progKey = streamCacheKey(videoId, "main");
  if (forceRefresh) {
    hlsStreamUrlCache.delete(hlsKey);
    streamUrlCache.delete(progKey);
  } else {
    const cachedProtocol = getFreshPlayableStreamProtocol(videoId);
    if (cachedProtocol) return cachedProtocol;
    if (playableStreamJobs.has(hlsKey)) return playableStreamJobs.get(hlsKey);
  }

  const job = withStreamResolveSlot(async () => {
    if (!forceRefresh) {
      const cachedProtocol = getFreshPlayableStreamProtocol(videoId);
      if (cachedProtocol) return cachedProtocol;
    }

    const videoUrl = `https://www.youtube.com/watch?v=${videoId}`;
    const combinedSelector = `${hlsStreamSelector(getMaxHeight())}/${MAIN_STREAM_FORMAT}`;
    let lastError = null;

    try {
      const { stdout } = await execYtDlpP(
        [
          ...YTDLP_BASE_ARGS,
          "--no-playlist",
          "--extractor-args",
          "youtube:player_client=web_embedded,web",
          "-f",
          combinedSelector,
          "--print",
          "%(protocol)s\t%(url)s",
          videoUrl,
        ],
        {
          maxBuffer: 4 * 1024 * 1024,
          timeout: 22_000,
          windowsHide: true,
          env: ytDlpEnv(),
          priority: urgent,
        },
      );
      const lines = String(stdout || "")
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      const tabLine = lines.find((line) => /\thttps?:\/\//i.test(line));
      const bareLine = lines.find((line) => /^https?:\/\//i.test(line));
      if (tabLine || bareLine) {
        let protocol = "";
        let streamUrl = "";
        if (tabLine) {
          const tabIdx = tabLine.indexOf("\t");
          protocol = tabLine.slice(0, tabIdx).trim();
          streamUrl = tabLine.slice(tabIdx + 1).trim();
        } else {
          streamUrl = bareLine;
        }
        const isHls = /^m3u8/i.test(protocol) || /hls_playlist|\.m3u8/i.test(streamUrl);
        if (isHls) {
          cacheHlsStreamUrl(hlsKey, streamUrl);
          return "hls";
        }
        cacheMainStreamUrl(progKey, streamUrl, "web_embedded");
        return "progressive";
      }
      lastError = new Error("Aliran lagu tidak tersedia.");
    } catch (err) {
      lastError = err;
    }

    if (!lastError || !isPermanentPrepareError(lastError)) {
      for (const fallbackClient of ["tv_simply", "android_vr"]) {
        try {
          const { stdout } = await execYtDlpP(
            [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--extractor-args",
              `youtube:player_client=${fallbackClient}`,
              "-f",
              MAIN_STREAM_FORMAT,
              "-g",
              videoUrl,
            ],
            {
              maxBuffer: 4 * 1024 * 1024,
              timeout: 18_000,
              windowsHide: true,
              env: ytDlpEnv(),
              priority: urgent,
            },
          );
          const streamUrl = String(stdout || "")
            .split(/\r?\n/)
            .map((line) => line.trim())
            .find((line) => /^https?:\/\//i.test(line));
          if (streamUrl) {
            cacheMainStreamUrl(progKey, streamUrl, fallbackClient);
            return "progressive";
          }
        } catch (err) {
          if (!lastError || isClientRecoverableError(lastError)) {
            lastError = err;
          }
          if (isPermanentPrepareError(err)) {
            break;
          }
        }
      }
    }

    throw lastError || new Error("Aliran lagu tidak tersedia.");
  }, { urgent });

  if (!forceRefresh) {
    const tracked = job.finally(() => {
      if (playableStreamJobs.get(hlsKey) === tracked) playableStreamJobs.delete(hlsKey);
    });
    playableStreamJobs.set(hlsKey, tracked);
    return tracked;
  }
  return job;
}

function waitWithAbort(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason || Object.assign(new Error("Aborted"), { name: "AbortError" }));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal.reason || Object.assign(new Error("Aborted"), { name: "AbortError" }));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function fetchUpstreamWithWarmup(targetUrl, { method = "GET", headers = {}, signal = null, maxRetries = 4 } = {}) {
  const run = () => fetch(targetUrl, { method, headers, signal });
  let upstream = await run();
  const warmupDelays = [150, 300, 500, 800].slice(0, Math.max(0, maxRetries));
  for (const delay of warmupDelays) {
    if (![403, 502, 503, 504].includes(upstream.status)) return upstream;
    try {
      await upstream.body?.cancel();
    } catch {
      // Abaikan body yang sudah tertutup.
    }
    await waitWithAbort(delay, signal);
    upstream = await run();
  }
  return upstream;
}

function clearHlsSegmentVideoCache(videoId) {
  if (!videoId) {
    for (const videoCache of hlsSegmentCaches.values()) {
      for (const entry of videoCache.values()) entry.abort?.();
      videoCache.clear();
    }
    hlsSegmentCaches.clear();
    return;
  }
  const videoCache = hlsSegmentCaches.get(videoId);
  if (!videoCache) return;
  for (const entry of videoCache.values()) entry.abort?.();
  videoCache.clear();
  hlsSegmentCaches.delete(videoId);
}

function invalidateVideoStreamCaches(videoId) {
  if (!videoId) return;
  clearHlsSegmentVideoCache(videoId);
  hlsPlaylistCache.delete(hlsStreamCacheKey(videoId));
  hlsStreamUrlCache.delete(hlsStreamCacheKey(videoId));
  streamUrlCache.delete(streamCacheKey(videoId, "main"));
}

function cleanupFinishedHlsCache(videoId) {
  if (!videoId) return;
  if (state.current && currentSlot()?.videoId === videoId) return;
  if (state.intro) {
    const introTicket = findTicket(state.intro.ticketId);
    const introSlot = introTicket?.slots.find((item) => item.slotNo === state.intro.slotNo);
    if (introSlot?.videoId === videoId) return;
  }
  const next = peekNextSlot();
  if (next?.slot?.videoId === videoId) return;
  clearHlsSegmentVideoCache(videoId);
}

function getVideoSegmentCache(videoId) {
  let videoCache = hlsSegmentCaches.get(videoId);
  if (videoCache) {
    hlsSegmentCaches.delete(videoId);
    hlsSegmentCaches.set(videoId, videoCache);
    return videoCache;
  }
  videoCache = new Map();
  hlsSegmentCaches.set(videoId, videoCache);
  const currentVideoId = state.current ? currentSlot()?.videoId : "";
  const introSlot = state.intro ? findSlot(state.intro.ticketId, state.intro.slotNo) : null;
  const introVideoId = introSlot?.videoId || "";
  while (hlsSegmentCaches.size > HLS_SEG_CACHE_MAX_VIDEOS) {
    let victimId = null;
    for (const candidateId of hlsSegmentCaches.keys()) {
      if (candidateId === videoId) continue;
      if (currentVideoId && candidateId === currentVideoId) continue;
      if (introVideoId && candidateId === introVideoId) continue;
      victimId = candidateId;
      break;
    }
    if (!victimId) {
      for (const candidateId of hlsSegmentCaches.keys()) {
        if (candidateId === videoId) continue;
        if (currentVideoId && candidateId === currentVideoId) continue;
        victimId = candidateId;
        break;
      }
    }
    if (!victimId) break;
    clearHlsSegmentVideoCache(victimId);
  }
  return videoCache;
}

function pruneVideoSegmentCache(videoCache, anchorIndex = null) {
  const cutoff = Date.now() - HLS_SEG_TTL_MS;
  for (const [idx, entry] of videoCache) {
    if (!entry.promise && entry.at < cutoff && entry.waiters <= 0) {
      videoCache.delete(idx);
    }
  }
  while (videoCache.size > HLS_SEG_CACHE_PER_VIDEO) {
    let victimKey = null;
    if (Number.isInteger(anchorIndex)) {
      let maxDist = -1;
      for (const [idx, entry] of videoCache) {
        if (entry.waiters > 0 || entry.promise) continue;
        const dist = idx < anchorIndex ? anchorIndex - idx + 1000 : idx - anchorIndex;
        if (dist > maxDist) {
          maxDist = dist;
          victimKey = idx;
        }
      }
    }
    if (victimKey === null) {
      for (const [idx, entry] of videoCache) {
        if (entry.waiters <= 0 && !entry.promise) {
          victimKey = idx;
          break;
        }
      }
    }
    if (victimKey === null) break;
    const victim = videoCache.get(victimKey);
    victim?.abort?.();
    videoCache.delete(victimKey);
  }
}

function enforceHlsSegmentByteBudget(keepVideoId = "") {
  let totalBytes = 0;
  for (const videoCache of hlsSegmentCaches.values()) {
    for (const entry of videoCache.values()) {
      if (entry?.buffer) totalBytes += entry.buffer.length;
    }
  }
  while (totalBytes > HLS_SEG_CACHE_MAX_BYTES) {
    let victimVideoId = null;
    let victimIdx = null;
    let victimAt = Infinity;
    for (const pass of [0, 1]) {
      for (const [videoId, videoCache] of hlsSegmentCaches) {
        if (pass === 0 && keepVideoId && videoId === keepVideoId) continue;
        for (const [idx, entry] of videoCache) {
          if (!entry?.buffer || entry.waiters > 0 || entry.promise) continue;
          if (entry.at < victimAt) {
            victimAt = entry.at;
            victimVideoId = videoId;
            victimIdx = idx;
          }
        }
      }
      if (victimVideoId !== null) break;
    }
    if (victimVideoId === null) break;
    const videoCache = hlsSegmentCaches.get(victimVideoId);
    const victim = videoCache?.get(victimIdx);
    if (!victim) break;
    totalBytes -= victim.buffer?.length || 0;
    victim.abort?.();
    videoCache.delete(victimIdx);
    if (videoCache.size === 0) hlsSegmentCaches.delete(victimVideoId);
  }
}

function pruneHlsSessions() {
  const cutoff = Date.now() - HLS_SESSION_TTL_MS;
  for (const [id, session] of hlsSessions) {
    if (session.at < cutoff) hlsSessions.delete(id);
  }
  while (hlsSessions.size > HLS_SESSION_MAX) {
    const oldest = hlsSessions.keys().next().value;
    hlsSessions.delete(oldest);
  }
}

async function loadHlsPlaylistData(videoId, { forceRefresh = false, signal = null, priority = false } = {}) {
  const cacheKey = hlsStreamCacheKey(videoId);
  if (forceRefresh) {
    hlsPlaylistCache.delete(cacheKey);
    if (hlsPlaylistRefreshJobs.has(cacheKey)) {
      return hlsPlaylistRefreshJobs.get(cacheKey);
    }
  } else {
    const cached = hlsPlaylistCache.get(cacheKey);
    if (cached && Date.now() - cached.at < HLS_PLAYLIST_TTL_MS) {
      return cached.data;
    }
    if (hlsPlaylistJobs.has(cacheKey)) {
      return hlsPlaylistJobs.get(cacheKey);
    }
  }

  const job = (async () => {
    const headers = { "User-Agent": INNERTUBE_HEADERS["User-Agent"] };
    let activeUrl = await resolveRemoteHlsStreamUrl(videoId, { forceRefresh, priority });
    let upstream = await fetchUpstreamWithWarmup(activeUrl, { headers, signal });
    if (upstream.status === 403 || upstream.status === 410) {
      try {
        await upstream.body?.cancel();
      } catch {
        // Abaikan body yang sudah tertutup.
      }
      activeUrl = await resolveRemoteHlsStreamUrl(videoId, { forceRefresh: true, priority });
      upstream = await fetchUpstreamWithWarmup(activeUrl, { headers, signal });
    }
    if (!upstream.ok && upstream.status !== 206) {
      try {
        await upstream.body?.cancel();
      } catch {
        // Abaikan body yang sudah tertutup.
      }
      throw new Error("Playlist streaming tidak tersedia.");
    }
    const text = await upstream.text();
    const rawLines = text.split(/\r?\n/);
    if (!rawLines.some((line) => line.trim() === "#EXTM3U")) {
      throw new Error("Playlist streaming tidak dikenali.");
    }
    const lines = [];
    const segments = [];
    const segmentMeta = [];
    let pendingExtinfSec = null;
    let pendingExtinfLineIdx = -1;
    for (const rawLine of rawLines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith("#")) {
        if (line.startsWith("#EXTINF:")) {
          const parsed = Number.parseFloat(line.slice(8));
          pendingExtinfSec = Number.isFinite(parsed) ? parsed : null;
          pendingExtinfLineIdx = lines.length;
        }
        lines.push(line);
        continue;
      }
      const absolute = new URL(line, activeUrl).href;
      if (!/^https:\/\//i.test(absolute)) {
        throw new Error("Alamat segmen streaming tidak valid.");
      }
      const segLineIdx = lines.length;
      lines.push(absolute);
      segments.push(absolute);
      segmentMeta.push({
        url: absolute,
        extinfSec: pendingExtinfSec,
        extinfLineIdx: pendingExtinfLineIdx,
        segLineIdx,
      });
      pendingExtinfSec = null;
      pendingExtinfLineIdx = -1;
      if (segments.length > 4000) {
        throw new Error("Playlist streaming terlalu panjang.");
      }
    }
    const dropLineIndices = new Set();
    while (segments.length >= 2) {
      const last = segmentMeta[segmentMeta.length - 1];
      const headerOnlyVideo = /\/govp\/slices=0-\d+\//.test(last.url);
      const isDegenerateStub =
        (last.extinfSec !== null && last.extinfSec < 0.25) ||
        (headerOnlyVideo && (last.extinfSec === null || last.extinfSec < 1.0));
      if (!isDegenerateStub) break;
      segments.pop();
      segmentMeta.pop();
      dropLineIndices.add(last.segLineIdx);
      if (last.extinfLineIdx >= 0) dropLineIndices.add(last.extinfLineIdx);
    }
    const finalLines = dropLineIndices.size
      ? lines.filter((_, idx) => !dropLineIndices.has(idx))
      : lines;
    if (!segments.length) throw new Error("Playlist streaming kosong.");
    const data = { lines: finalLines, segments, manifestUrl: activeUrl };
    hlsPlaylistCache.delete(cacheKey);
    hlsPlaylistCache.set(cacheKey, { at: Date.now(), data });
    while (hlsPlaylistCache.size > HLS_PLAYLIST_CACHE_MAX) {
      const oldest = hlsPlaylistCache.keys().next().value;
      hlsPlaylistCache.delete(oldest);
    }
    return data;
  })();

  const jobMap = forceRefresh ? hlsPlaylistRefreshJobs : hlsPlaylistJobs;
  const tracked = job.finally(() => {
    if (jobMap.get(cacheKey) === tracked) jobMap.delete(cacheKey);
  });
  jobMap.set(cacheKey, tracked);
  return tracked;
}

function fetchHlsSegmentEntry(session, index, { prefetch = false } = {}) {
  const videoCache = getVideoSegmentCache(session.videoId);
  const existing = videoCache.get(index);
  if (
    existing &&
    ((existing.buffer && Date.now() - existing.at < HLS_SEG_TTL_MS) || existing.promise)
  ) {
    videoCache.delete(index);
    videoCache.set(index, existing);
    if (!prefetch) existing.prefetch = false;
    return existing;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => {
    if (!controller.signal.aborted) controller.abort();
  }, HLS_SEG_TOTAL_TIMEOUT_MS);
  const entry = {
    buffer: null,
    contentType: "video/mp2t",
    at: Date.now(),
    waiters: 0,
    prefetch,
    abort: () => {
      clearTimeout(timeout);
      if (!controller.signal.aborted) controller.abort();
    },
    promise: null,
  };

  const headers = { "User-Agent": INNERTUBE_HEADERS["User-Agent"] };

  async function fetchSegBuffer(targetUrl) {
    const attemptController = new AbortController();
    const onOuterAbort = () => {
      if (!attemptController.signal.aborted) attemptController.abort();
    };
    if (controller.signal.aborted) {
      attemptController.abort();
    } else {
      controller.signal.addEventListener("abort", onOuterAbort, { once: true });
    }
    const attemptTimer = setTimeout(() => {
      if (!attemptController.signal.aborted) attemptController.abort();
    }, HLS_SEG_ATTEMPT_TIMEOUT_MS);
    let upstream = null;
    try {
      upstream = await fetchUpstreamWithWarmup(targetUrl, {
        headers,
        signal: attemptController.signal,
        maxRetries: index <= 1 ? 4 : 1,
      });
      if (upstream.status === 403 || upstream.status === 410 || (!upstream.ok && upstream.status !== 206)) {
        const status = upstream.status;
        try {
          await upstream.body?.cancel();
        } catch {
          // Abaikan body yang sudah tertutup.
        }
        return { status, buffer: null, contentType: null };
      }
      const contentType = upstream.headers.get("content-type") || "video/mp2t";
      const arrBuf = await upstream.arrayBuffer();
      return { status: upstream.status, buffer: Buffer.from(arrBuf), contentType };
    } catch (error) {
      try {
        await upstream?.body?.cancel();
      } catch {
        // Abaikan body yang sudah tertutup.
      }
      throw error;
    } finally {
      clearTimeout(attemptTimer);
      controller.signal.removeEventListener("abort", onOuterAbort);
    }
  }

  entry.promise = (async () => {
    let lastError = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        let result = await fetchSegBuffer(session.segments[index]);
        if (result.status === 403 || result.status === 410) {
          const introSlot = state.intro
            ? findSlot(state.intro.ticketId, state.intro.slotNo)
            : null;
          const isActivePlayback = Boolean(
            (state.current && currentSlot()?.videoId === session.videoId) ||
            (introSlot?.videoId === session.videoId),
          );
          const data = await loadHlsPlaylistData(session.videoId, {
            forceRefresh: true,
            signal: controller.signal,
            priority: isActivePlayback,
          });
          session.segments = data.segments;
          session.at = Date.now();
          const refreshedUrl = session.segments[index];
          if (refreshedUrl) result = await fetchSegBuffer(refreshedUrl);
        }
        if (!result.buffer) {
          throw new Error("Segmen streaming tidak tersedia.");
        }
        entry.buffer = result.buffer;
        entry.contentType = result.contentType || "video/mp2t";
        entry.at = Date.now();
        enforceHlsSegmentByteBudget(session.videoId);
        return entry;
      } catch (error) {
        lastError = error;
        if (attempt === 0 && !controller.signal.aborted) {
          await waitWithAbort(200, controller.signal);
          continue;
        }
        throw error;
      }
    }
    throw lastError || new Error("Segmen streaming tidak tersedia.");
  })()
    .catch((error) => {
      if (videoCache.get(index) === entry) videoCache.delete(index);
      throw error;
    })
    .finally(() => {
      clearTimeout(timeout);
      entry.promise = null;
    });

  videoCache.set(index, entry);
  pruneVideoSegmentCache(videoCache, index);
  return entry;
}

function prefetchHlsRange(session, startIndex, count = HLS_SEG_PREFETCH_AHEAD) {
  if (!session?.segments?.length) return;
  for (let offset = 0; offset < count; offset += 1) {
    const idx = startIndex + offset;
    if (idx < 0 || idx >= session.segments.length) continue;
    const entry = fetchHlsSegmentEntry(session, idx, { prefetch: true });
    entry.promise?.catch(() => {});
  }
}

async function prewarmHlsVideo(videoId, { priority = false, segments = HLS_SEG_PREFETCH_AHEAD } = {}) {
  if (!videoId || !VIDEO_ID_RE.test(videoId)) return;
  try {
    const data = await loadHlsPlaylistData(videoId, { priority });
    const count = Math.max(
      1,
      Math.min(HLS_SEG_CACHE_PER_VIDEO, Number(segments) || HLS_SEG_PREFETCH_AHEAD),
    );
    prefetchHlsRange(
      { videoId, segments: data.segments, at: Date.now() },
      0,
      count,
    );
  } catch {
    // Abaikan kegagalan prewarm agar pemutaran aktif tidak terganggu.
  }
}

function maybePrewarmUpcomingManifest() {
  const next = peekNextSlot();
  if (!next?.ready || !next.slot || isUsableFile(next.slot.file)) return;
  if (next.slot.streamProtocol === "progressive") return;
  if (!next.slot.videoId || !VIDEO_ID_RE.test(next.slot.videoId)) return;
  const key = `${next.ticket.id}:${next.slot.slotNo}:${next.slot.videoId}`;
  if (prewarmedNextManifestKey === key) return;
  prewarmedNextManifestKey = key;
  void loadHlsPlaylistData(next.slot.videoId).catch(() => {
    if (prewarmedNextManifestKey === key) prewarmedNextManifestKey = "";
  });
}

function maybePrewarmUpcomingHls(positionSec, durationSec) {
  if (!state.current || state.current.paused) return;
  if (positionSec >= 1.5) maybePrewarmUpcomingManifest();
  if (!(durationSec > 0) || durationSec - positionSec > 15) return;
  const next = peekNextSlot();
  if (!next?.ready || !next.slot || isUsableFile(next.slot.file)) return;
  if (next.slot.streamProtocol === "progressive") return;
  if (!next.slot.videoId) return;
  const key = `${next.ticket.id}:${next.slot.slotNo}:${next.slot.videoId}`;
  if (prewarmedNextSlotKey === key) return;
  prewarmedNextSlotKey = key;
  void prewarmHlsVideo(next.slot.videoId, { priority: true, segments: 2 });
}

function hlsManifestUrlFor(ticketId, slotNo, videoId) {
  return `/hls/${encodeURIComponent(ticketId)}/${slotNo}/manifest.m3u8?v=${encodeURIComponent(videoId)}`;
}

async function resolvePreviewStream(videoId, { forceRefresh = false } = {}) {
  const cachedFile = path.join(CACHE_DIR, `${videoId}.mp4`);
  if (isUsableFile(cachedFile)) {
    return { type: "file", filePath: cachedFile };
  }
  const url = await resolveRemoteStreamUrl(videoId, { forceRefresh, allowAudioOnly: true });
  return { type: "remote", url };
}

function scoreSearchEntry(entry, { cleanLower, tokens, karaoke, pitch }) {
  const titleLower = String(entry.item.title || "").toLowerCase();
  const channelLower = String(entry.item.channel || "").toLowerCase();
  const combined = `${titleLower} ${channelLower}`;
  const isKaraoke = KARAOKE_STRONG_RE.test(combined);
  const isNonKaraoke = !isKaraoke && NON_KARAOKE_VIDEO_RE.test(combined);

  let score = entry.primaryBoost - entry.rank * 0.6;

  if (tokens.length > 0) {
    let matchedCombined = 0;
    let matchedChannel = 0;
    let matchedTitle = 0;
    for (const tok of tokens) {
      const inTitle = titleLower.includes(tok);
      const inChannel = channelLower.includes(tok);
      if (inTitle || inChannel) matchedCombined += 1;
      if (inChannel) matchedChannel += 1;
      if (inTitle) matchedTitle += 1;
    }
    score += (matchedCombined / tokens.length) * 32;
    score += (matchedTitle / tokens.length) * 10;

    if (matchedChannel > 0 && (!karaoke || isKaraoke)) {
      const chTokens = tokenizeSearch(channelLower);
      const chCoverage = chTokens.length ? matchedChannel / chTokens.length : 0;
      score += chCoverage * 20 + Math.min(matchedChannel, 4) * 7;
      if (chTokens.length >= 1 && channelLower.length >= 3 && cleanLower.includes(channelLower)) {
        score += 18;
      }
    }
  }

  if (cleanLower.length >= 3 && titleLower.includes(cleanLower)) {
    score += 12;
  }

  if (karaoke) {
    if (isKaraoke) {
      score += 55;
    } else if (isNonKaraoke) {
      score -= 45;
    } else {
      score -= 25;
    }
  }

  if (pitch === "male" && /\b(pria|cowok|cowo|male)\b/i.test(combined)) {
    score += 18;
  } else if (pitch === "female" && /\b(wanita|cewek|cewe|female)\b/i.test(combined)) {
    score += 18;
  }

  return score;
}

function findBestMatchingChannel(channels, tokens) {
  if (!channels.length || !tokens.length) return null;
  let best = null;
  let bestScore = 0;
  for (const ch of channels) {
    const chLower = ch.title.toLowerCase();
    const chTokens = tokenizeSearch(chLower);
    if (!chTokens.length) continue;
    let hits = 0;
    for (const tok of tokens) {
      if (chLower.includes(tok)) hits += 1;
    }
    const coverage = hits / chTokens.length;
    if ((hits >= 2 || (chTokens.length === 1 && hits === 1)) && coverage >= 0.6 && coverage > bestScore) {
      bestScore = coverage;
      best = ch;
    }
  }
  return best;
}

async function searchYouTube(rawQuery, rawPitch, { karaoke = false, maxSeconds = getMaxSongSeconds() } = {}) {
  const baseQuery = String(rawQuery || "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (baseQuery.length < 2) throw new Error("Kata kunci minimal 2 karakter.");

  const pitch = normalizePitch(rawPitch);
  const karaokeQuery = karaoke ? applyKaraoke(baseQuery) : baseQuery;
  const primaryQuery = applyPitch(karaokeQuery, pitch);
  const key = `${karaoke ? "k1" : "k0"}:${pitch}:${maxSeconds}:${baseQuery.toLowerCase()}`;
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < SEARCH_TTL_MS) {
    return { query: baseQuery, pitch, karaoke, results: cached.results };
  }
  if (searchJobs.has(key)) return searchJobs.get(key);

  const job = (async () => {
    const tokens = tokenizeSearch(baseQuery);
    const cleanLower = baseQuery.toLowerCase();
    const sameQuery = primaryQuery.toLowerCase() === cleanLower;

    let primaryData = null;
    let exactData = null;
    let primaryErr = null;
    let exactErr = null;

    if (karaoke) {
      try {
        primaryData = await runSearch(primaryQuery, { maxSeconds });
      } catch (err) {
        primaryErr = err;
      }
      if (!sameQuery && (!primaryData || (primaryData.videos || []).length < 5)) {
        try {
          exactData = await runSearch(baseQuery, { maxSeconds });
        } catch (err) {
          exactErr = err;
        }
      }
    } else {
      const tasks = [runSearch(primaryQuery, { maxSeconds })];
      if (!sameQuery) tasks.push(runSearch(baseQuery, { maxSeconds }));
      const settled = await Promise.allSettled(tasks);
      primaryData = settled[0].status === "fulfilled" ? settled[0].value : null;
      if (settled[0].status === "rejected") primaryErr = settled[0].reason;
      if (!sameQuery && settled[1]) {
        if (settled[1].status === "fulfilled") exactData = settled[1].value;
        else exactErr = settled[1].reason;
      }
    }

    if (!primaryData && !exactData) {
      throw primaryErr || exactErr || new Error("Pencarian lagu gagal.");
    }

    const candidates = new Map();
    const addBatch = (videos, primaryBoost) => {
      (videos || []).forEach((item, rank) => {
        if (!item?.videoId) return;
        const existing = candidates.get(item.videoId);
        if (!existing || primaryBoost > existing.primaryBoost) {
          candidates.set(item.videoId, { item, rank, primaryBoost });
        }
      });
    };

    if (primaryData?.videos) addBatch(primaryData.videos, 30);
    if (exactData?.videos) addBatch(exactData.videos, 0);

    const allChannels = karaoke
      ? [...(primaryData?.channels || [])]
      : [...(exactData?.channels || []), ...(primaryData?.channels || [])];
    const matchedChannel = findBestMatchingChannel(allChannels, tokens);
    if (matchedChannel && (!karaoke || KARAOKE_STRONG_RE.test(matchedChannel.title))) {
      const chLower = matchedChannel.title.toLowerCase();
      let existingFromChannel = 0;
      for (const entry of candidates.values()) {
        const entryCh = String(entry.item.channel || "").toLowerCase();
        if (entryCh && (entryCh.includes(chLower) || chLower.includes(entryCh))) {
          existingFromChannel += 1;
        }
      }
      if (existingFromChannel < 4) {
        const channelVideos = await fetchChannelVideosInnerTube(
          matchedChannel.channelId,
          matchedChannel.title,
          { maxSeconds },
        );
        const filteredChannelVideos = karaoke
          ? channelVideos.filter((v) => KARAOKE_STRONG_RE.test(`${v.title || ""} ${v.channel || ""}`))
          : channelVideos;
        addBatch(filteredChannelVideos, karaoke ? 20 : 1);
      }
    }

    const scored = [...candidates.values()]
      .map((entry) => ({
        item: entry.item,
        score: scoreSearchEntry(entry, { cleanLower, tokens, karaoke, pitch }),
      }))
      .sort((a, b) => b.score - a.score);

    let ranked;
    if (karaoke) {
      const karaokeOnly = scored.filter((e) =>
        KARAOKE_STRONG_RE.test(`${e.item.title || ""} ${e.item.channel || ""}`),
      );
      ranked = (karaokeOnly.length >= 5 ? karaokeOnly : scored)
        .slice(0, SEARCH_LIMIT)
        .map((entry) => entry.item);
    } else {
      ranked = scored.slice(0, SEARCH_LIMIT).map((entry) => entry.item);
    }

    searchCache.set(key, { at: Date.now(), results: ranked });
    while (searchCache.size > SEARCH_CACHE_MAX) {
      const oldest = searchCache.keys().next().value;
      searchCache.delete(oldest);
    }
    return { query: baseQuery, pitch, karaoke, results: ranked };
  })().finally(() => searchJobs.delete(key));

  searchJobs.set(key, job);
  return job;
}

let cachedCacheStats = { fileCount: 0, totalBytes: 0 };

function touchCacheFile(filePath) {
  if (!filePath) return;
  try {
    const now = new Date();
    fs.utimesSync(filePath, now, now);
  } catch {
    // Abaikan jika file sedang dikunci proses pemutaran.
  }
}

function getProtectedCache() {
  const paths = new Set();
  const ids = new Set(downloads.keys());
  for (const videoId of bgmDownloads.keys()) ids.add(videoId);
  for (const ticket of state.tickets) {
    if (!["waiting", "playing"].includes(ticket.status)) continue;
    for (const slot of ticket.slots || []) {
      if (slot.status === "removed") continue;
      if (slot.videoId) ids.add(slot.videoId);
      if (slot.file) paths.add(path.resolve(slot.file).toLowerCase());
      if (slot.pending?.videoId) ids.add(slot.pending.videoId);
      if (slot.pending?.file) paths.add(path.resolve(slot.pending.file).toLowerCase());
    }
  }
  for (const track of state.bgm?.tracks || []) {
    if (track.videoId) ids.add(track.videoId);
    if (track.file) paths.add(path.resolve(track.file).toLowerCase());
  }
  return { paths, ids };
}

const CACHE_VIDEO_EXTS = [".mp4", ".webm", ".mkv", ".m4v", ".m4a", ".opus", ".ogg", ".mp3"];
const BGM_AUDIO_EXTS = [".m4a", ".webm", ".opus", ".ogg", ".mp3", ".mp4"];

function listCacheVideoFiles() {
  const files = [];
  let names = [];
  try {
    names = fs.readdirSync(CACHE_DIR);
  } catch {
    return files;
  }
  for (const name of names) {
    const ext = path.extname(name).toLowerCase();
    if (!CACHE_VIDEO_EXTS.includes(ext)) continue;
    const file = path.join(CACHE_DIR, name);
    try {
      const stat = fs.statSync(file);
      if (!stat.isFile()) continue;
      files.push({
        file,
        name,
        videoId: path.basename(name, ext).replace(/\.bgm$/, ""),
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      });
    } catch {
      // Abaikan file yang sudah terhapus paralel.
    }
  }
  return files;
}

function refreshCacheStats() {
  const files = listCacheVideoFiles();
  let totalBytes = 0;
  for (const item of files) totalBytes += item.size;
  cachedCacheStats = { fileCount: files.length, totalBytes };
  return cachedCacheStats;
}

function pruneCache({ forceClear = false } = {}) {
  const files = listCacheVideoFiles();
  const protectedSet = getProtectedCache();
  let totalBytes = 0;
  const removable = [];

  for (const item of files) {
    totalBytes += item.size;
    const resolved = path.resolve(item.file).toLowerCase();
    if (!protectedSet.paths.has(resolved) && !protectedSet.ids.has(item.videoId)) {
      removable.push(item);
    }
  }

  removable.sort((a, b) => a.mtimeMs - b.mtimeMs);

  const limitMb = getCacheLimitMb();
  const limitBytes = limitMb * 1024 * 1024;
  let deletedCount = 0;
  let freedBytes = 0;

  for (const item of removable) {
    if (!forceClear && limitMb > 0 && totalBytes <= limitBytes) break;
    try {
      fs.unlinkSync(item.file);
      totalBytes = Math.max(0, totalBytes - item.size);
      deletedCount += 1;
      freedBytes += item.size;
    } catch {
      // Lewati file yang sedang dibuka sistem.
    }
  }

  const stats = refreshCacheStats();
  return { deletedCount, freedBytes, stats };
}

const downloads = new Map();
const bgmDownloads = new Map();

// Satu kegagalan unduhan (mis. URL format terpilih ditolak 403 oleh
// YouTube) tidak boleh menggagalkan lagu: yt-dlp tidak pindah format
// kalau unduhan format yang terpilih gagal, jadi kita coba rantai
// format lain yang URL-nya berbeda satu per satu.
function downloadAttempts(maxHeight) {
  return [
    {
      format: [
        `bv*[height<=${maxHeight}][vcodec^=avc1][ext=mp4]+ba[ext=m4a]`,
        `bv*[height<=${maxHeight}][ext=mp4]+ba[ext=m4a]`,
        `b[height<=${maxHeight}][ext=mp4]`,
        `b`,
      ].join("/"),
      extra: [],
    },
    {
      format:
        `bv*[height<=${maxHeight}][vcodec^=avc1][ext=mp4]+ba[ext=m4a]/` +
        `bv*[height<=${maxHeight}][ext=mp4]+ba[ext=m4a]/` +
        `bv*[height<=${maxHeight}]+ba/b`,
      extra: ["--extractor-args", "youtube:player_client=visionos"],
    },
    {
      format: `bv*[height<=720][ext=mp4]+ba[ext=m4a]/bv*[height<=720]+ba/b`,
      extra: ["--extractor-args", "youtube:player_client=visionos"],
    },
    {
      // Satu file progressif via tv_simply: tahan embed-disabled & tidak perlu ffmpeg.
      format: `18/b[height<=${maxHeight}][ext=mp4]/b[height<=${maxHeight}]/b`,
      extra: ["--extractor-args", "youtube:player_client=tv_simply"],
    },
    {
      format: `bv*[height<=360]+ba/b[height<=360]/b`,
      extra: [],
    },
  ];
}

function cleanStalePartials(videoId) {
  let names = [];
  try {
    names = fs.readdirSync(CACHE_DIR);
  } catch {
    return;
  }
  for (const name of names) {
    if (!name.startsWith(`${videoId}.`)) continue;
    let stale = /\.(part|ytdl)$/i.test(name) || /\.f\d+\./.test(name);
    if (name === `${videoId}.mp4`) {
      stale = !isUsableFile(path.join(CACHE_DIR, name));
    }
    if (!stale) continue;
    try {
      fs.unlinkSync(path.join(CACHE_DIR, name));
    } catch {
      // Abaikan file yang sedang dikunci proses lain.
    }
  }
}

function findUsableCacheFile(videoId) {
  if (!videoId || !VIDEO_ID_RE.test(videoId)) return "";
  for (const ext of CACHE_VIDEO_EXTS) {
    const target = path.join(CACHE_DIR, `${videoId}${ext}`);
    if (isUsableFile(target)) return target;
  }
  return "";
}

function hasUsableDownload(videoId) {
  return Boolean(findUsableCacheFile(videoId));
}

function cleanStaleBgmPartials(videoId) {
  let names = [];
  try {
    names = fs.readdirSync(CACHE_DIR);
  } catch {
    return;
  }
  const prefix = `${videoId}.bgm.`;
  for (const name of names) {
    if (!name.startsWith(prefix)) continue;
    const ext = path.extname(name).toLowerCase();
    let stale = /\.(part|ytdl)$/i.test(name) || /\.f\d+\./.test(name);
    if (!stale && BGM_AUDIO_EXTS.includes(ext)) {
      stale = !isUsableBgmFile(path.join(CACHE_DIR, name));
    }
    if (!stale) continue;
    try {
      fs.unlinkSync(path.join(CACHE_DIR, name));
    } catch {
      // Abaikan file yang sedang dikunci proses lain.
    }
  }
}

function findUsableBgmCacheFile(videoId) {
  if (!videoId || !VIDEO_ID_RE.test(videoId)) return "";
  for (const ext of BGM_AUDIO_EXTS) {
    const target = path.join(CACHE_DIR, `${videoId}.bgm${ext}`);
    if (isUsableBgmFile(target)) return target;
  }
  return findUsableCacheFile(videoId);
}

const activeDownloadStates = new Map();
const activeBgmDownloadStates = new Map();

function bgmDownloadAttempts() {
  return [
    { format: "ba[ext=m4a]/ba[ext=webm]/ba", extra: ["--extractor-args", "youtube:player_client=visionos"] },
    { format: "ba[ext=m4a]/ba[ext=webm]/ba", extra: [] },
    { format: "18/ba/b[height<=360]/b", extra: ["--extractor-args", "youtube:player_client=tv_simply"] },
  ];
}

function cancelBgmDownload(videoId) {
  if (!videoId) return;
  const active = activeBgmDownloadStates.get(videoId);
  if (!active) return;
  active.cancelled = true;
  rejectCancelledDownloadWaiters();
  for (const child of active.children) {
    try {
      child.kill();
    } catch {
      // Abaikan proses yang sudah selesai.
    }
  }
}

function cancelThrottledBgmDownloads() {
  for (const [bgmVideoId, active] of activeBgmDownloadStates) {
    if (active.background) cancelBgmDownload(bgmVideoId);
  }
}

function createCancelledDownloadError() {
  const error = new Error("Unduhan dihentikan.");
  error.cancelled = true;
  return error;
}

function cancelDownload(videoId) {
  if (!videoId) return;
  const active = activeDownloadStates.get(videoId);
  if (!active) return;
  active.cancelled = true;
  for (const child of active.children) {
    try {
      child.kill();
    } catch {
      // Abaikan proses yang sudah selesai.
    }
  }
}

function hasOtherActiveSlotVideo(videoId, excludeTicketId, excludeSlotNo) {
  if (!videoId) return false;
  return state.tickets.some(
    (ticket) =>
      ["waiting", "playing"].includes(ticket.status) &&
      (ticket.slots || []).some(
        (slot) =>
          slot.status !== "removed" &&
          !(ticket.id === excludeTicketId && slot.slotNo === excludeSlotNo) &&
          slot.videoId === videoId &&
          ["ready", "playing", "preparing"].includes(slot.status),
      ),
  );
}

function runTrackedYtDlp(state, args, options) {
  return new Promise((resolve, reject) => {
    if (state.cancelled) {
      reject(createCancelledDownloadError());
      return;
    }
    const child = spawnYtDlpFile(args, options, (error, stdout, stderr) => {
      state.children.delete(child);
      if (error) {
        if (stderr) error.stderr = stderr;
        if (stdout) error.stdout = stdout;
        reject(error);
        return;
      }
      resolve({ stdout, stderr });
    });
    setBelowNormalPriority(child);
    state.children.add(child);
    if (state.cancelled) {
      try {
        child.kill();
      } catch {
        // Abaikan proses yang sudah selesai.
      }
    }
  });
}

// Batas unduhan penuh (yt-dlp) yang boleh berjalan bersamaan. Lebih dari dua
// unduhan penuh sekaligus membuat jaringan penuh dan aliran HLS lagu yang
// sedang diputar tersendat.
const MAX_PARALLEL_DOWNLOADS = 1;
let activeDownloadSlots = 0;
const downloadWaiters = [];

function rejectCancelledDownloadWaiters() {
  for (let index = downloadWaiters.length - 1; index >= 0; index -= 1) {
    const waiter = downloadWaiters[index];
    if (!waiter.state.cancelled) continue;
    downloadWaiters.splice(index, 1);
    waiter.reject(createCancelledDownloadError());
  }
}

function acquireDownloadSlot(state) {
  if (state.cancelled) return Promise.reject(createCancelledDownloadError());
  if (activeDownloadSlots < MAX_PARALLEL_DOWNLOADS) {
    activeDownloadSlots += 1;
    return Promise.resolve();
  }
  return new Promise((resolve, reject) => {
    downloadWaiters.push({ state, resolve, reject });
  });
}

function releaseDownloadSlot() {
  activeDownloadSlots = Math.max(0, activeDownloadSlots - 1);
  while (downloadWaiters.length && activeDownloadSlots < MAX_PARALLEL_DOWNLOADS) {
    const waiter = downloadWaiters.shift();
    if (waiter.state.cancelled) {
      waiter.reject(createCancelledDownloadError());
      continue;
    }
    activeDownloadSlots += 1;
    waiter.resolve();
  }
}

const BG_CACHE_LIMIT_RATE = String(process.env.BG_CACHE_LIMIT_RATE || "2M").trim();

function ensureDownload(videoId, { background = false } = {}) {
  if (downloads.has(videoId)) {
    const existing = activeDownloadStates.get(videoId);
    if (existing && !background) existing.background = false;
    return downloads.get(videoId);
  }
  const state = { cancelled: false, children: new Set(), background };
  activeDownloadStates.set(videoId, state);
  // Unduhan yang dibutuhkan untuk memutar lagu selalu menang atas pengisian
  // cache latar; cache latar akan diantrekan ulang setelah unduhan ini selesai.
  if (!background) {
    cancelBackgroundDownloads(videoId);
    cancelThrottledBgmDownloads();
  }
  const promise = (async () => {
    const existing = findUsableCacheFile(videoId);
    if (existing) {
      touchCacheFile(existing);
      return existing;
    }

    await acquireDownloadSlot(state);
    try {
      const template = path.join(CACHE_DIR, `${videoId}.%(ext)s`);
      const maxHeight = getMaxHeight();
      const attempts = downloadAttempts(maxHeight);
      let lastError = null;

      for (let attempt = 0; attempt < attempts.length; attempt += 1) {
        if (state.cancelled) break;
        if (attempt > 0) cleanStalePartials(videoId);
        const throttleForStream = Boolean(
          background ||
          (currentSlot()?.videoId !== videoId &&
            playbackMediaSource() === "stream" &&
            !state.current?.paused),
        );
        try {
          await runTrackedYtDlp(
            state,
            [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--retries",
              "4",
              "--fragment-retries",
              "4",
              "-f",
              attempts[attempt].format,
              "--merge-output-format",
              "mp4",
              ...(throttleForStream && BG_CACHE_LIMIT_RATE ? ["--limit-rate", BG_CACHE_LIMIT_RATE] : []),
              ...attempts[attempt].extra,
              "-o",
              template,
              `https://www.youtube.com/watch?v=${videoId}`,
            ],
            { maxBuffer: 8 * 1024 * 1024, timeout: 600_000, windowsHide: true, env: ytDlpEnv() },
          );
          if (state.cancelled) break;
          if (!hasUsableDownload(videoId)) {
            throw new Error("Hasil unduhan tidak tergabung (ffmpeg tidak ditemukan di PATH).");
          }
          lastError = null;
          break;
        } catch (error) {
          if (state.cancelled || error?.cancelled) break;
          lastError = error;
          if (attempt < attempts.length - 1) await sleepMs(1500);
        }
      }
      if (state.cancelled) {
        throw createCancelledDownloadError();
      }
      if (lastError) {
        cleanStalePartials(videoId);
        throw new Error(friendlyYtError(lastError));
      }

      const finalPath = findUsableCacheFile(videoId);
      if (!finalPath) throw new Error("Hasil unduhan tidak ditemukan atau tidak utuh.");
      touchCacheFile(finalPath);
      pruneCache();
      return finalPath;
    } finally {
      releaseDownloadSlot();
    }
  })().finally(() => {
    downloads.delete(videoId);
    if (activeDownloadStates.get(videoId) === state) activeDownloadStates.delete(videoId);
  });
  downloads.set(videoId, promise);
  return promise;
}

function ensureBgmDownload(videoId, { throttled = false } = {}) {
  if (bgmDownloads.has(videoId)) {
    return bgmDownloads.get(videoId);
  }
  const dlState = { cancelled: false, children: new Set(), background: Boolean(throttled) };
  activeBgmDownloadStates.set(videoId, dlState);
  const promise = (async () => {
    const existing = findUsableBgmCacheFile(videoId);
    if (existing) {
      touchCacheFile(existing);
      return existing;
    }

    await acquireDownloadSlot(dlState);
    try {
      const template = path.join(CACHE_DIR, `${videoId}.bgm.%(ext)s`);
      const attempts = bgmDownloadAttempts();
      let lastError = null;

      for (let attempt = 0; attempt < attempts.length; attempt += 1) {
        if (dlState.cancelled) break;
        if (attempt > 0) cleanStaleBgmPartials(videoId);
        try {
          await runTrackedYtDlp(
            dlState,
            [
              ...YTDLP_BASE_ARGS,
              "--no-playlist",
              "--retries",
              "4",
              "--fragment-retries",
              "4",
              "--concurrent-fragments",
              "4",
              "-f",
              attempts[attempt].format,
              ...(throttled && BG_CACHE_LIMIT_RATE ? ["--limit-rate", BG_CACHE_LIMIT_RATE] : []),
              ...attempts[attempt].extra,
              "-o",
              template,
              `https://www.youtube.com/watch?v=${videoId}`,
            ],
            { maxBuffer: 8 * 1024 * 1024, timeout: 600_000, windowsHide: true, env: ytDlpEnv() },
          );
          if (dlState.cancelled) break;
          if (!findUsableBgmCacheFile(videoId)) {
            throw new Error("Hasil unduhan audio tidak ditemukan atau tidak utuh.");
          }
          lastError = null;
          break;
        } catch (error) {
          if (dlState.cancelled || error?.cancelled) break;
          lastError = error;
          if (attempt < attempts.length - 1) await sleepMs(1500);
        }
      }
      if (dlState.cancelled) {
        throw createCancelledDownloadError();
      }
      if (lastError) {
        cleanStaleBgmPartials(videoId);
        throw new Error(friendlyYtError(lastError));
      }

      const finalPath = findUsableBgmCacheFile(videoId);
      if (!finalPath) throw new Error("Hasil unduhan audio tidak ditemukan atau tidak utuh.");
      touchCacheFile(finalPath);
      pruneCache();
      return finalPath;
    } finally {
      releaseDownloadSlot();
    }
  })().finally(() => {
    bgmDownloads.delete(videoId);
    if (activeBgmDownloadStates.get(videoId) === dlState) activeBgmDownloadStates.delete(videoId);
  });
  bgmDownloads.set(videoId, promise);
  return promise;
}

const slotCacheTimers = new Map();
const cacheDownloadQueue = new Map();
const failedCacheDownloads = new Map();
const CACHE_DOWNLOAD_IDLE_GRACE_MS = 5000;
const PAUSE_CACHE_DELAY_MS = 5000;
const CACHE_DOWNLOAD_RETRY_MS = 10 * 60_000;
let activeBackgroundCacheJob = null;
let cacheDownloadPumpTimer = null;
let cacheDownloadReadyAt = 0;
let pauseCacheAllowedAt = 0;
let standbyHlsQuietUntil = 0;

function noteStandbyHlsActivity(ticketId, slotNo, ttlMs = 8000) {
  if (
    state.current &&
    state.current.ticketId === ticketId &&
    Number(state.current.slotNo) === Number(slotNo)
  ) {
    return;
  }
  const nextUntil = Date.now() + ttlMs;
  if (nextUntil > standbyHlsQuietUntil) standbyHlsQuietUntil = nextUntil;
  if (activeBackgroundCacheJob) applyBackgroundCachePolicy();
}

function playbackMediaSource() {
  if (state.intro) return state.intro.source === "file" ? "file" : "stream";
  if (state.current) return state.current.source === "file" ? "file" : "stream";
  return "";
}

function playbackApproachingStreamTransition() {
  if (!state.current || state.intro) return false;
  const curSlot = currentSlot();
  const duration = Number(curSlot?.duration) || 0;
  const position = Number(state.current.position) || 0;
  if (!(duration > 0) || duration - position > 20) return false;
  const next = peekNextSlot();
  return Boolean(next?.ready && next.slot && !isUsableFile(next.slot.file));
}

function hasPreparingQueueWork() {
  if (advanceTimer) return true;
  return state.tickets.some(
    (ticket) =>
      ["waiting", "playing"].includes(ticket.status) &&
      ticket.slots?.some(
        (slot) => (slot.status === "preparing" && !slot.streamDeferred) || Boolean(slot.pending),
      ),
  );
}

function backgroundCacheAllowed() {
  if (!getBackgroundCacheEnabled()) return false;
  if (activeYtDlpProcs > 0) return false;
  if (os.freemem() < LOW_FREE_MEM_BYTES) return false;
  const source = playbackMediaSource();
  // Lagu stream yang dijeda tidak memakai bandwidth, namun tunggu sebentar
  // agar jeda singkat/seek tidak langsung memicu dan membunuh unduhan.
  if (source === "stream") {
    return Boolean(state.current?.paused) && !state.intro && Date.now() >= pauseCacheAllowedAt;
  }
  if (source === "file") {
    return (
      !playbackApproachingStreamTransition() &&
      !hasPreparingQueueWork() &&
      Date.now() >= standbyHlsQuietUntil
    );
  }
  if (hasPreparingQueueWork()) return false;
  return Date.now() >= cacheDownloadReadyAt;
}

function clearCacheDownloadPumpTimer() {
  if (!cacheDownloadPumpTimer) return;
  clearTimeout(cacheDownloadPumpTimer);
  cacheDownloadPumpTimer = null;
}

function cancelBackgroundDownloads(excludeVideoId = "") {
  for (const [videoId, active] of activeDownloadStates) {
    if (!active.background || videoId === excludeVideoId) continue;
    active.cancelled = true;
    for (const child of active.children) {
      try {
        child.kill();
      } catch {
        // Abaikan proses yang sudah selesai.
      }
    }
  }
  rejectCancelledDownloadWaiters();
}

function removeQueuedSlotCacheDownload(ticketId, slotNo) {
  const key = `${ticketId}:${slotNo}`;
  const timer = slotCacheTimers.get(key);
  if (timer) {
    clearTimeout(timer);
    slotCacheTimers.delete(key);
  }
  cacheDownloadQueue.delete(key);
}

function requeueBackgroundCacheJob(job, { force = false } = {}) {
  const slot = findSlot(job.ticketId, job.slotNo);
  if (!slot || slot.videoId !== job.videoId) return;
  if (slot.status !== "ready" || slot.pending || isUsableFile(slot.file)) return;
  if (state.current?.ticketId === job.ticketId && state.current.slotNo === job.slotNo) return;
  if (state.intro?.ticketId === job.ticketId && state.intro.slotNo === job.slotNo) return;
  if (!force && ticketSlotOutOfPlay(job.ticketId, job.slotNo)) return;
  failedCacheDownloads.delete(job.videoId);
  if (!cacheDownloadQueue.has(job.key)) cacheDownloadQueue.set(job.key, job);
}

// Slot pada tiket yang sudah selesai/dibatalkan tidak akan pernah diputar lagi,
// jadi tidak perlu diunduh penuh hanya untuk mengisi cache.
function ticketSlotOutOfPlay(ticketId, slotNo) {
  const ticket = findTicket(ticketId);
  if (!ticket) return true;
  if (!["waiting", "playing"].includes(ticket.status)) return true;
  const slot = ticket.slots.find((item) => item.slotNo === slotNo);
  if (!slot || slot.status === "removed") return true;
  return !["ready", "playing", "preparing"].includes(slot.status);
}

// Slot yang sedang diputar tetap boleh diunduh saat lagu stream dijeda: begitu
// tiba giliran berikutnya, sumbernya bisa langsung memakai file lokal.
function slotCacheDownloadEligible(slot) {
  if (!slot) return false;
  return ["ready", "playing"].includes(slot.status);
}

function enqueueStreamingSlotCacheDownloads() {
  for (const ticket of state.tickets) {
    if (!["waiting", "playing"].includes(ticket.status)) continue;
    for (const slot of ticket.slots || []) {
      if (!slotCacheDownloadEligible(slot)) continue;
      if (slot.pending || isUsableFile(slot.file)) continue;
      if (!slot.videoId) continue;
      if (state.intro?.ticketId === ticket.id && state.intro.slotNo === slot.slotNo) continue;
      const failedAt = failedCacheDownloads.get(slot.videoId) || 0;
      if (failedAt && Date.now() - failedAt < CACHE_DOWNLOAD_RETRY_MS) continue;
      const key = `${ticket.id}:${slot.slotNo}`;
      if (!cacheDownloadQueue.has(key)) {
        cacheDownloadQueue.set(key, { key, ticketId: ticket.id, slotNo: slot.slotNo, videoId: slot.videoId });
      }
    }
  }
}

function pumpBackgroundCacheDownloads() {
  if (activeBackgroundCacheJob) return;
  clearCacheDownloadPumpTimer();
  if (!backgroundCacheAllowed()) {
    if (!getBackgroundCacheEnabled()) return;
    const source = playbackMediaSource();
    if (!source && hasPreparingQueueWork()) return;
    enqueueStreamingSlotCacheDownloads();
    if (cacheDownloadQueue.size > 0) {
      let wait = 0;
      if (!source) {
        wait = Math.max(0, cacheDownloadReadyAt - Date.now());
      } else if (source === "stream" && state.current?.paused && !state.intro) {
        wait = Math.max(0, pauseCacheAllowedAt - Date.now());
      } else if (source === "file" && Date.now() < standbyHlsQuietUntil) {
        wait = Math.max(0, standbyHlsQuietUntil - Date.now());
      }
      if (wait > 0 || !source) {
        cacheDownloadPumpTimer = setTimeout(() => {
          cacheDownloadPumpTimer = null;
          pumpBackgroundCacheDownloads();
        }, wait);
      }
    }
    return;
  }

  enqueueStreamingSlotCacheDownloads();
  while (cacheDownloadQueue.size > 0) {
    const [key, job] = cacheDownloadQueue.entries().next().value;
    cacheDownloadQueue.delete(key);
    const liveSlot = findSlot(job.ticketId, job.slotNo);
    if (!liveSlot || liveSlot.videoId !== job.videoId) continue;
    if (!slotCacheDownloadEligible(liveSlot) || liveSlot.pending || isUsableFile(liveSlot.file)) continue;
    if (state.intro?.ticketId === job.ticketId && state.intro.slotNo === job.slotNo) continue;
    // Tidak perlu mengunduh lagu yang sudah tidak mungkin diputar.
    if (ticketSlotOutOfPlay(job.ticketId, job.slotNo)) continue;

    const existingFile = findUsableCacheFile(job.videoId);
    if (existingFile) {
      liveSlot.file = existingFile;
      touchCacheFile(existingFile);
      saveState();
      broadcast();
      continue;
    }
    if (!backgroundCacheAllowed()) {
      cacheDownloadQueue.set(key, job);
      return;
    }

    activeBackgroundCacheJob = job;
    void ensureDownload(job.videoId, { background: true })
      .then((file) => {
        failedCacheDownloads.delete(job.videoId);
        const stillSlot = findSlot(job.ticketId, job.slotNo);
        if (!stillSlot || stillSlot.videoId !== job.videoId) return;
        if (!slotCacheDownloadEligible(stillSlot)) return;
        if (stillSlot.file === file) return;
        stillSlot.file = file;
        saveState();
        broadcast();
      })
      .catch((error) => {
        if (error?.cancelled) {
          requeueBackgroundCacheJob(job, { force: true });
          return;
        }
        // Jangan mengulang terus-menerus lagu yang memang gagal diunduh.
        failedCacheDownloads.set(job.videoId, Date.now());
        console.warn(`[cache] ${job.videoId} gagal disimpan: ${cleanError(error)}`);
      })
      .finally(() => {
        if (activeBackgroundCacheJob === job) activeBackgroundCacheJob = null;
        pumpBackgroundCacheDownloads();
      });
    return;
  }
  scheduleBgmCache();
}

function applyBackgroundCachePolicy() {
  if (backgroundCacheAllowed()) {
    pumpBackgroundCacheDownloads();
    return;
  }
  clearCacheDownloadPumpTimer();
  cancelBackgroundDownloads();
}

function notePlaybackStopped() {
  cacheDownloadReadyAt = Date.now() + CACHE_DOWNLOAD_IDLE_GRACE_MS;
  pumpBackgroundCacheDownloads();
}

function scheduleSlotCacheDownload(ticketId, slotNo, videoId) {
  if (!getBackgroundCacheEnabled()) return;
  const key = `${ticketId}:${slotNo}`;
  const previous = slotCacheTimers.get(key);
  if (previous) clearTimeout(previous);
  const timer = setTimeout(() => {
    slotCacheTimers.delete(key);
    const slot = findSlot(ticketId, slotNo);
    if (!slot || slot.videoId !== videoId) return;
    if (slot.status !== "ready" || slot.pending || isUsableFile(slot.file)) return;
    if (state.intro?.ticketId === ticketId && state.intro.slotNo === slotNo) return;
    const existingFile = findUsableCacheFile(videoId);
    if (existingFile) {
      slot.file = existingFile;
      touchCacheFile(existingFile);
      saveState();
      broadcast();
      return;
    }
    cacheDownloadQueue.set(key, { key, ticketId, slotNo, videoId });
    pumpBackgroundCacheDownloads();
  }, 400);
  slotCacheTimers.set(key, timer);
}

function triggerPostPrepScheduling() {
  pumpDeferredSlotPreparations();
  if (state.current && !state.current.paused) {
    maybePrewarmUpcomingManifest();
  }
  if (!state.current) {
    scheduleAdvance(0);
  } else if (!hasPreparingQueueWork() && backgroundCacheAllowed()) {
    pumpBackgroundCacheDownloads();
  }
}

const STREAM_RESOLVE_LOOKAHEAD_ACTIVE_STREAM = 1;
const STREAM_RESOLVE_LOOKAHEAD_DEFAULT = 2;

function getStreamResolveLookahead() {
  const source = playbackMediaSource();
  if (source === "stream" && state.current && !state.current.paused) {
    return STREAM_RESOLVE_LOOKAHEAD_ACTIVE_STREAM;
  }
  return STREAM_RESOLVE_LOOKAHEAD_DEFAULT;
}

function getUpcomingQueueSlots(limit = Infinity) {
  const result = [];
  const active = activeTicketsInQueueOrder();
  const pushTicketSlots = (ticket, skipCurrentSlot) => {
    const slots = [...(ticket.slots || [])].sort((a, b) => a.slotNo - b.slotNo);
    for (const slot of slots) {
      if (skipCurrentSlot && state.current && slot.slotNo === state.current.slotNo) continue;
      if (["ready", "preparing"].includes(slot.status) || Boolean(slot.pending)) {
        result.push({ ticket, slot });
        if (result.length >= limit) return true;
      }
    }
    return false;
  };

  if (state.current) {
    const currentTicket = active.find((ticket) => ticket.id === state.current.ticketId);
    if (currentTicket && pushTicketSlots(currentTicket, true)) return result;
  }

  for (const ticket of active) {
    if (state.current && ticket.id === state.current.ticketId) continue;
    if (pushTicketSlots(ticket, false)) return result;
  }
  return result;
}

function isSlotWithinPrepareWindow(ticketId, slotNo) {
  if (state.intro?.ticketId === ticketId && Number(state.intro.slotNo) === Number(slotNo)) {
    return true;
  }
  return getUpcomingQueueSlots(getStreamResolveLookahead()).some(
    ({ ticket, slot }) => ticket.id === ticketId && Number(slot.slotNo) === Number(slotNo),
  );
}

function pumpDeferredSlotPreparations() {
  const upcoming = getUpcomingQueueSlots(getStreamResolveLookahead());
  if (
    upcoming[0]?.slot &&
    upcoming[0].slot.status === "preparing" &&
    !upcoming[0].slot.streamDeferred &&
    upcoming[0].slot.prepareToken
  ) {
    return;
  }
  for (const { ticket, slot } of upcoming) {
    if (
      slot.status === "preparing" &&
      slot.streamDeferred &&
      !slot.pending &&
      !slot.prepareToken &&
      slot.videoId
    ) {
      slot.streamDeferred = false;
      void prepareNewSlot(ticket.id, slot.slotNo, slot.videoId, { forceStream: true });
    }
  }
}

const TRANSIENT_PREPARE_ERROR_RE =
  /\b(ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|ENOTFOUND|ENETUNREACH|EHOSTUNREACH|502|503|504|429)\b|timed?\s*out|fetch failed|network|socket hang up|connection (reset|aborted|closed)|ssl|eof|temporary|temporarily/i;
const PERMANENT_PREPARE_ERROR_RE =
  /melebihi batas|live stream|video tunggal|durasi video tidak diketahui|private|unavailable|removed|copyright|terminated|premiere|live event will begin|upcoming|belum tayang|members[- ]only|tidak tersedia di negara|not (?:made this video )?available in your country|blocked it in your country|geo[- ]?restrict|video telah dihapus|video pribadi|unduhan dihentikan/i;

function isPermanentPrepareError(error) {
  const text = typeof error === "string" ? error : cleanError(error);
  if (!text || isClientRecoverableError(text)) return false;
  return PERMANENT_PREPARE_ERROR_RE.test(text);
}

function isTransientPrepareError(error) {
  if (!error || error.cancelled) return false;
  const text = [error.code, error.cause?.code, cleanError(error)].filter(Boolean).join(" ");
  if (!text || isPermanentPrepareError(text)) return false;
  return TRANSIENT_PREPARE_ERROR_RE.test(text);
}

async function prepareNewSlot(
  ticketId,
  slotNo,
  videoId,
  { token = null, retryCount = 0, forceStream = false, deferStream = false } = {},
) {
  const ticket = findTicket(ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === slotNo);
  if (!slot) return;

  const activeToken = token || crypto.randomUUID();
  if (token && !prepareStillActive(ticketId, slotNo, activeToken)) return;
  slot.prepareToken = activeToken;
  slot.streamDeferred = Boolean(deferStream);

  const isUrgentNow = () =>
    (!state.current && !state.intro) ||
    (state.intro?.ticketId === ticketId && Number(state.intro.slotNo) === Number(slotNo));

  try {
    let file = findUsableCacheFile(videoId);
    let streamMode = false;
    let streamProtocol = null;
    let streamError = null;
    const hasExistingMeta =
      slot.videoId === videoId &&
      Boolean(slot.title) &&
      slot.title !== "Menyiapkan..." &&
      Number(slot.duration) > 0;
    const shouldResolveNow = !deferStream && (forceStream || isSlotWithinPrepareWindow(ticketId, slotNo));
    const isUrgent = isUrgentNow();
    const metaPromise = hasExistingMeta
      ? Promise.resolve({
          videoId: slot.videoId,
          title: slot.title,
          duration: Number(slot.duration),
          thumbnail: slot.thumbnail || "",
          loudnessDb: parseLoudnessDb(slot.loudnessDb),
        })
      : resolveMetadata(videoId, { maxSeconds: getMaxSongSeconds(), urgent: isUrgent });
    const streamPromise =
      !file && shouldResolveNow
        ? resolvePlayableStream(videoId, { urgent: isUrgent }).catch((err) => {
            streamError = err;
            return null;
          })
        : null;

    const meta = await metaPromise;
    if (!prepareStillActive(ticketId, slotNo, activeToken)) return;
    slot.videoId = meta.videoId;
    slot.title = meta.title;
    slot.duration = meta.duration;
    slot.thumbnail = meta.thumbnail;
    slot.loudnessDb = parseLoudnessDb(meta.loudnessDb) ?? parseLoudnessDb(slot.loudnessDb);
    saveState();
    broadcast();
    if (!state.current && !state.intro && !slot.streamDeferred && !deferStream) {
      scheduleAdvance(0);
    }

    file = findUsableCacheFile(meta.videoId) || file;
    if (!file) {
      const inWindowNow =
        !deferStream && (forceStream || shouldResolveNow || isSlotWithinPrepareWindow(ticketId, slotNo));
      if (!inWindowNow) {
        slot.streamDeferred = true;
        slot.prepareToken = null;
        slot.error = null;
        saveState();
        broadcast();
        triggerPostPrepScheduling();
        return;
      }
    }
    if (!file && streamPromise) {
      streamProtocol = await streamPromise;
      streamMode = Boolean(streamProtocol);
      if (!prepareStillActive(ticketId, slotNo, activeToken)) return;
    }
    if (!file && !streamMode && meta.videoId && (!streamPromise || meta.videoId !== videoId)) {
      try {
        streamProtocol = await resolvePlayableStream(meta.videoId, { urgent: isUrgentNow() });
        streamMode = true;
        streamError = null;
      } catch (err) {
        streamError = err;
        streamMode = false;
      }
      if (!prepareStillActive(ticketId, slotNo, activeToken)) return;
    }
    if (!file && !streamMode) {
      if (streamError && isPermanentPrepareError(streamError)) {
        throw streamError;
      }
      if (streamError && isTransientPrepareError(streamError)) {
        logEvent("slot.stream_retry", {
          ticketId,
          number: ticket.number,
          slotNo,
          error: cleanError(streamError),
        });
        await sleepMs(600);
        if (!prepareStillActive(ticketId, slotNo, activeToken)) return;
        try {
          streamProtocol = await resolvePlayableStream(meta.videoId, {
            urgent: isUrgentNow(),
            forceRefresh: true,
          });
          streamMode = Boolean(streamProtocol);
          streamError = null;
        } catch (retryErr) {
          if (retryErr && typeof retryErr === "object") {
            retryErr.streamRetryExhausted = true;
          }
          throw retryErr;
        }
      }
    }
    if (!file && !streamMode) {
      file = await ensureDownload(meta.videoId);
      if (!prepareStillActive(ticketId, slotNo, activeToken)) return;
    }
    if (file) touchCacheFile(file);

    Object.assign(slot, {
      videoId: meta.videoId,
      title: meta.title,
      duration: meta.duration,
      thumbnail: meta.thumbnail,
      loudnessDb: parseLoudnessDb(meta.loudnessDb) ?? parseLoudnessDb(slot.loudnessDb),
      file: file || null,
      streamProtocol: file ? null : streamProtocol,
      streamDeferred: false,
      status: "ready",
      error: null,
      prepareToken: null,
    });
    if (slot.loudnessDb === null) {
      ensureVideoLoudness(meta.videoId, (db) => {
        const curTicket = findTicket(ticketId);
        const curSlot = curTicket?.slots.find((item) => item.slotNo === slotNo);
        if (!curSlot || curSlot.videoId !== meta.videoId || curSlot.status === "removed") return;
        if (["done", "no_show", "void"].includes(curTicket.status)) return;
        if (parseLoudnessDb(curSlot.loudnessDb) === db) return;
        curSlot.loudnessDb = db;
        saveState();
        broadcast();
      });
    }
    if (state.intro && state.intro.ticketId === ticketId && Number(state.intro.slotNo) === Number(slotNo)) {
      state.intro.source = file ? "file" : "stream";
      if (!file && streamProtocol !== "progressive") {
        void prewarmHlsVideo(meta.videoId, { priority: true, segments: 2 });
      }
    }
    logEvent("slot.ready", {
      ticketId,
      number: ticket.number,
      slotNo,
      title: meta.title,
      mode: streamMode ? "stream" : "file",
    });
    saveState();
    broadcast();
    if (!state.current && !state.intro && slot.introCompleted) {
      scheduleAdvance(0);
    }
    triggerPostPrepScheduling();
    if (streamMode) scheduleSlotCacheDownload(ticketId, slotNo, meta.videoId);
  } catch (error) {
    if (!prepareStillActive(ticketId, slotNo, activeToken)) return;
    if (retryCount < 1 && !error?.streamRetryExhausted && isTransientPrepareError(error)) {
      logEvent("slot.retry", {
        ticketId,
        number: ticket.number,
        slotNo,
        error: cleanError(error),
      });
      await sleepMs(2000);
      if (!prepareStillActive(ticketId, slotNo, activeToken)) return;
      return prepareNewSlot(ticketId, slotNo, videoId, {
        token: activeToken,
        retryCount: retryCount + 1,
        forceStream,
        deferStream,
      });
    }
    slot.status = "failed";
    slot.streamDeferred = false;
    slot.introCompleted = false;
    slot.error = friendlyYtError(error);
    slot.prepareToken = null;
    if (state.intro && state.intro.ticketId === ticketId && Number(state.intro.slotNo) === Number(slotNo)) {
      clearIntro();
      if (ticket.status === "playing") ticket.status = "waiting";
    }
    logEvent("slot.failed", {
      ticketId,
      number: ticket.number,
      slotNo,
      error: slot.error,
    });
    errorReporter.reportError("slot.failed", error, {
      ticket: ticket?.number,
      table: ticket?.label,
      slotNo,
      videoId: slot.videoId,
      title: slot.title,
    });
    saveState();
    broadcast();
    triggerPostPrepScheduling();
  }
}

async function prepareReplacement(ticketId, slotNo, videoId, token, retryCount = 0) {
  const ticket = findTicket(ticketId);
  const slot = findSlot(ticketId, slotNo);
  if (!ticket || !slot || !replacementStillActive(ticketId, slotNo, token)) return;

  const isUrgentNow = () =>
    (!state.current && !state.intro) ||
    (state.intro?.ticketId === ticketId && Number(state.intro.slotNo) === Number(slotNo));

  try {
    let file = findUsableCacheFile(videoId);
    let streamMode = false;
    let streamProtocol = null;
    let streamError = null;
    const isUrgent = isUrgentNow();
    const metaPromise = resolveMetadata(videoId, { maxSeconds: getMaxSongSeconds(), urgent: isUrgent });
    const streamPromise = !file
      ? resolvePlayableStream(videoId, { urgent: isUrgent }).catch((err) => {
          streamError = err;
          return null;
        })
      : null;

    const meta = await metaPromise;
    if (!replacementStillActive(ticketId, slotNo, token)) return;
    slot.pending.title = meta.title;
    slot.pending.duration = meta.duration;
    slot.pending.thumbnail = meta.thumbnail;
    slot.pending.loudnessDb = parseLoudnessDb(meta.loudnessDb);
    saveState();
    broadcast();

    file = findUsableCacheFile(meta.videoId) || file;
    if (!file && streamPromise) {
      streamProtocol = await streamPromise;
      streamMode = Boolean(streamProtocol);
      if (!replacementStillActive(ticketId, slotNo, token)) return;
    }
    if (!file && !streamMode && meta.videoId && meta.videoId !== videoId) {
      try {
        streamProtocol = await resolvePlayableStream(meta.videoId, { urgent: isUrgentNow() });
        streamMode = true;
        streamError = null;
      } catch (err) {
        streamError = err;
        streamMode = false;
      }
      if (!replacementStillActive(ticketId, slotNo, token)) return;
    }
    if (!file && !streamMode) {
      if (streamError && isPermanentPrepareError(streamError)) {
        throw streamError;
      }
      if (streamError && isTransientPrepareError(streamError)) {
        logEvent("slot.replace_stream_retry", {
          ticketId,
          number: ticket.number,
          slotNo,
          error: cleanError(streamError),
        });
        await sleepMs(600);
        if (!replacementStillActive(ticketId, slotNo, token)) return;
        try {
          streamProtocol = await resolvePlayableStream(meta.videoId, {
            urgent: isUrgentNow(),
            forceRefresh: true,
          });
          streamMode = Boolean(streamProtocol);
          streamError = null;
        } catch (retryErr) {
          if (retryErr && typeof retryErr === "object") {
            retryErr.streamRetryExhausted = true;
          }
          throw retryErr;
        }
      }
    }
    if (!file && !streamMode) {
      file = await ensureDownload(meta.videoId);
      if (!replacementStillActive(ticketId, slotNo, token)) return;
    }
    if (file) touchCacheFile(file);

    const isCurrent =
      slot.status === "playing" &&
      state.current?.ticketId === ticketId &&
      state.current.slotNo === slotNo;
    Object.assign(slot, {
      videoId: meta.videoId,
      title: meta.title,
      duration: meta.duration,
      thumbnail: meta.thumbnail,
      loudnessDb: parseLoudnessDb(meta.loudnessDb) ?? parseLoudnessDb(slot.pending?.loudnessDb),
      file: file || null,
      streamProtocol: file ? null : streamProtocol,
      streamDeferred: false,
      status: isCurrent ? "playing" : "ready",
      error: null,
      lastError: null,
      pending: null,
      prepareToken: null,
    });
    if (slot.loudnessDb === null) {
      ensureVideoLoudness(meta.videoId, (db) => {
        const curTicket = findTicket(ticketId);
        const curSlot = curTicket?.slots.find((item) => item.slotNo === slotNo);
        if (!curSlot || curSlot.videoId !== meta.videoId || curSlot.status === "removed") return;
        if (["done", "no_show", "void"].includes(curTicket.status)) return;
        if (parseLoudnessDb(curSlot.loudnessDb) === db) return;
        curSlot.loudnessDb = db;
        saveState();
        broadcast();
      });
    }
    if (isCurrent) {
      const startedAt = nowIso();
      slot.startedAt = startedAt;
      state.current.startedAt = startedAt;
      state.current.position = 0;
      state.current.positionAt = null;
      state.current.paused = false;
      state.current.seekId = (Number(state.current.seekId) || 0) + 1;
      state.current.displayPlaying = false;
      state.current.displayBlocked = false;
      state.current.playbackError = null;
      state.current.retryCount = 0;
      state.current.forceProgressive = false;
      state.current.triedFile = Boolean(file);
      state.current.source = file ? "file" : "stream";
      touchCacheFile(file);
    }
    applyBackgroundCachePolicy();
    logEvent("slot.replaced", {
      ticketId,
      number: ticket.number,
      slotNo,
      title: meta.title,
      playing: isCurrent,
      mode: streamMode ? "stream" : "file",
    });
    saveState();
    broadcast();
    triggerPostPrepScheduling();
    if (streamMode && !isCurrent) scheduleSlotCacheDownload(ticketId, slotNo, meta.videoId);
  } catch (error) {
    if (!replacementStillActive(ticketId, slotNo, token)) return;
    if (retryCount < 1 && !error?.streamRetryExhausted && isTransientPrepareError(error)) {
      logEvent("slot.replace_retry", {
        ticketId,
        number: ticket.number,
        slotNo,
        error: cleanError(error),
      });
      await sleepMs(2000);
      if (!replacementStillActive(ticketId, slotNo, token)) return;
      return prepareReplacement(ticketId, slotNo, videoId, token, retryCount + 1);
    }
    slot.pending = null;
    slot.lastError = friendlyYtError(error);
    const isCurrent =
      slot.status === "playing" &&
      state.current?.ticketId === ticketId &&
      state.current.slotNo === slotNo;
    if (!isCurrent && !["ready", "playing"].includes(slot.status) && !isUsableFile(slot.file)) {
      slot.status = "failed";
      slot.streamDeferred = false;
      slot.error = slot.lastError;
      slot.prepareToken = null;
    }
    logEvent("slot.replace_failed", {
      ticketId,
      number: ticket.number,
      slotNo,
      error: slot.lastError,
    });
    errorReporter.reportError("slot.replace_failed", error, {
      ticket: ticket?.number,
      table: ticket?.label,
      slotNo,
      videoId,
    });
    saveState();
    broadcast();
    triggerPostPrepScheduling();
  }
}

function slotView(slot, songNumber = slot.slotNo) {
  return {
    slotNo: slot.slotNo,
    songNumber,
    videoId: slot.videoId,
    title: slot.title,
    duration: slot.duration,
    thumbnail: slot.thumbnail,
    status: slot.status,
    streaming: slot.status === "ready" && !slot.file,
    deferred: Boolean(slot.status === "preparing" && slot.streamDeferred),
    streamProtocol: slot.streamProtocol || null,
    error: slot.error,
    lastError: slot.lastError || null,
    pending: slot.pending
      ? {
          videoId: slot.pending.videoId,
          title: slot.pending.title,
          duration: slot.pending.duration,
          status: slot.pending.status,
          error: slot.pending.error || null,
        }
      : null,
  };
}

function visibleTicketSlots(ticket) {
  return ticket.slots
    .filter((slot) => slot.status !== "removed")
    .sort((a, b) => a.slotNo - b.slotNo);
}

function queueOrderValue(ticket) {
  const order = Number(ticket?.queueOrder);
  return Number.isFinite(order) ? order : Number(ticket?.number) || 0;
}

function compareQueueTickets(a, b) {
  return queueOrderValue(a) - queueOrderValue(b) || (Number(a.number) || 0) - (Number(b.number) || 0);
}

function activeTicketsInQueueOrder() {
  return state.tickets
    .filter((ticket) => ["waiting", "playing"].includes(ticket.status))
    .sort(compareQueueTickets);
}

function ticketHasPlayableSlot(ticket) {
  return Boolean(
    ticket?.slots?.some(
      (slot) => ["ready", "preparing", "playing"].includes(slot.status) || Boolean(slot.pending),
    ),
  );
}

function reindexActiveQueueOrders(ordered) {
  ordered.forEach((ticket, index) => {
    ticket.queueOrder = index + 1;
  });
}

function clearDeferredMarker(ticket) {
  if (!ticket) return;
  ticket.deferredBehindTicketId = null;
  ticket.deferredBehindNumber = null;
  ticket.deferredBehindLabel = null;
}

function hasFreshStreamCacheForVideo(videoId) {
  if (!videoId || !VIDEO_ID_RE.test(videoId)) return false;
  const now = Date.now();
  const hls = hlsStreamUrlCache.get(hlsStreamCacheKey(videoId));
  if (hls && now < (hls.expiresAt || hls.at + STREAM_URL_TTL_MS)) return true;
  const prog = streamUrlCache.get(streamCacheKey(videoId, "main"));
  if (prog && now < (prog.expiresAt || prog.at + STREAM_URL_TTL_MS)) return true;
  return false;
}

function nextQueueOrder() {
  return state.tickets.reduce((max, ticket) => Math.max(max, queueOrderValue(ticket)), 0) + 1;
}

function ticketView(ticket) {
  return {
    id: ticket.id,
    number: ticket.number,
    queueOrder: queueOrderValue(ticket),
    label: ticket.label,
    status: ticket.status,
    createdAt: ticket.createdAt,
    startedAt: ticket.startedAt || null,
    finishedAt: ticket.finishedAt || null,
    deferredCount: Number(ticket.deferredCount) || 0,
    deferredAt: ticket.deferredAt || null,
    deferredBehindTicketId: ticket.deferredBehindTicketId || null,
    deferredBehindNumber: Number.isFinite(Number(ticket.deferredBehindNumber))
      ? Number(ticket.deferredBehindNumber)
      : null,
    deferredBehindLabel: ticket.deferredBehindLabel || null,
    slots: visibleTicketSlots(ticket).map((slot, index) => slotView(slot, index + 1)),
  };
}

function resolvePlaybackSource(entry, slot) {
  if (entry?.source === "stream" || entry?.source === "file") return entry.source;
  return isUsableFile(slot?.file) ? "file" : "stream";
}

function currentView() {
  if (!state.current) return null;
  const ticket = findTicket(state.current.ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === state.current.slotNo);
  if (!ticket || !slot) return null;
  const songNumber =
    visibleTicketSlots(ticket).findIndex((item) => item.slotNo === slot.slotNo) + 1 || slot.slotNo;
  const source = resolvePlaybackSource(state.current, slot);
  const forceProgressive = Boolean(state.current.forceProgressive);
  const retryCount = Number(state.current.retryCount) || 0;
  return {
    ticketId: ticket.id,
    number: ticket.number,
    label: ticket.label,
    slotNo: slot.slotNo,
    songNumber,
    title: slot.title,
    duration: slot.duration,
    videoId: slot.videoId,
    thumbnail: slot.thumbnail || (slot.videoId ? `https://i.ytimg.com/vi/${slot.videoId}/hqdefault.jpg` : ""),
    loudnessDb: parseLoudnessDb(slot.loudnessDb) ?? parseLoudnessDb(metadataCache.get(slot.videoId)?.loudnessDb),
    mediaUrl: `/media/${ticket.id}/${slot.slotNo}?v=${encodeURIComponent(slot.videoId)}&src=${source}${retryCount > 0 ? `&refresh=1&r=${retryCount}` : ""}`,
    hlsUrl:
      source === "stream" && !forceProgressive && slot.streamProtocol !== "progressive"
        ? hlsManifestUrlFor(ticket.id, slot.slotNo, slot.videoId)
        : null,
    startedAt: state.current.startedAt,
    playbackError: state.current.playbackError || null,
    retryCount,
  };
}

function playbackView() {
  const current = state.current;
  const seen = lastDisplaySeen;
  const volume = Number(state.settings.volume);
  return {
    active: Boolean(current),
    ticketId: current?.ticketId || null,
    slotNo: current?.slotNo || null,
    position: Math.max(0, Number(current?.position) || 0),
    paused: Boolean(current?.paused),
    seekId: Number(current?.seekId) || 0,
    volume: Number.isFinite(volume) ? Math.max(0, Math.min(100, volume)) : 100,
    muted: Boolean(state.settings.muted),
    displayConnected: isDisplayConnectedNow(),
    displayLastSeenAt: seen ? new Date(seen).toISOString() : null,
    displayPlaying: Boolean(current?.displayPlaying),
    displayBlocked: Boolean(displayAudioBlocked || current?.displayBlocked),
    error: current?.playbackError || null,
    playerMode: activePlayerMode,
  };
}

function settingsView() {
  const tickerMode = getTickerMode();
  const introBg = getBgSettings("intro");
  const introBgCustom = getBgCustomInfo("intro");
  const idleBg = getBgSettings("idle");
  const idleBgCustom = getBgCustomInfo("idle");
  return {
    tables: getTables(),
    tickerMode,
    showTicker: tickerMode !== "off",
    chimeEnabled: state.settings.chimeEnabled !== false,
    crossfadeEnabled: state.settings.crossfadeEnabled !== false,
    introMode: getIntroMode(),
    introTableSec: getIntroTableSec(),
    introSongSec: getIntroSongSec(),
    introBgMode: introBg.mode,
    introBgDim: introBg.dim,
    introBgFit: introBg.fit,
    introBgZoom: introBg.zoom,
    introBgPanX: introBg.panX,
    introBgPanY: introBg.panY,
    introBgBlur: introBg.blur,
    introBgOpacity: introBg.opacity,
    introBgCustom: introBgCustom.exists
      ? {
          url: `/media/intro-bg?v=${introBgCustom.updatedAt}`,
          kind: introBgCustom.kind,
          name: introBgCustom.name,
          size: introBgCustom.size,
          updatedAt: introBgCustom.updatedAt,
        }
      : null,
    idleBgMode: idleBg.mode,
    idleBgDim: idleBg.dim,
    idleBgFit: idleBg.fit,
    idleBgZoom: idleBg.zoom,
    idleBgPanX: idleBg.panX,
    idleBgPanY: idleBg.panY,
    idleBgBlur: idleBg.blur,
    idleBgOpacity: idleBg.opacity,
    idleBgCustom: idleBgCustom.exists
      ? {
          url: `/media/idle-bg?v=${idleBgCustom.updatedAt}`,
          kind: idleBgCustom.kind,
          name: idleBgCustom.name,
          size: idleBgCustom.size,
          updatedAt: idleBgCustom.updatedAt,
        }
      : null,
    maxHeight: getMaxHeight(),
    maxSongSeconds: getMaxSongSeconds(),
    cacheLimitMb: getCacheLimitMb(),
    backgroundCacheEnabled: getBackgroundCacheEnabled(),
    cacheStats: cachedCacheStats,
    lowMemHost: LOW_MEM_HOST,
    totalMemMb: Math.round(TOTAL_MEM_BYTES / 1048576),
    playerMode: activePlayerMode,
    nativePlayerNotice,
  };
}

function displayPrefsView() {
  return settingsView();
}

const BGM_MAX_SECONDS = 6 * 3600;
let lastSavedBgmPos = 0;

function recordBgmProgress(trackId, rawPos, { syncNative = false } = {}) {
  const bgm = ensureBgm();
  const hasKaraoke =
    Boolean(state.current) ||
    Boolean(state.intro) ||
    state.tickets.some((ticket) => ["waiting", "playing"].includes(ticket.status));
  const active = getActiveBgmTrack();
  if (!bgm.enabled || hasKaraoke || !active || trackId !== active.id) {
    return false;
  }
  const pos = Math.max(0, Number(rawPos) || 0);
  bgm.position = active.duration ? Math.min(pos, active.duration) : pos;
  if (Math.abs(bgm.position - lastSavedBgmPos) >= 3) {
    lastSavedBgmPos = bgm.position;
    saveState();
  }
  if (pos > 3) {
    const ready = getReadyBgmTracks();
    if (ready.length > 1) {
      const nextIdx = ((Number(bgm.activeIndex) || 0) + 1) % ready.length;
      const nextTrack = ready[nextIdx];
      if (nextTrack && !isUsableBgmFile(nextTrack.file) && needsBgmStreamWarm(nextTrack.videoId)) {
        void prewarmBgmStreams({ includeNext: true });
      }
    }
  }
  broadcastBgm({ syncNative });
  return true;
}

function ensureBgm() {
  if (!state.bgm || typeof state.bgm !== "object") {
    state.bgm = freshState().bgm;
  }
  if (!Array.isArray(state.bgm.tracks)) state.bgm.tracks = [];
  return state.bgm;
}

function findBgmTrack(trackId) {
  return ensureBgm().tracks.find((item) => item.id === trackId) || null;
}

function isReadyBgmTrack(track) {
  if (!track || track.status !== "ready") return false;
  if (isUsableBgmFile(track.file)) return true;
  return Boolean(track.streaming && track.videoId && VIDEO_ID_RE.test(track.videoId));
}

function getReadyBgmTracks() {
  return ensureBgm().tracks.filter(isReadyBgmTrack);
}

function getActiveBgmTrack() {
  const bgm = ensureBgm();
  const ready = getReadyBgmTracks();
  if (!ready.length) return null;
  const idx = ((Number(bgm.activeIndex) || 0) % ready.length + ready.length) % ready.length;
  return ready[idx];
}

function bgmView() {
  const bgm = ensureBgm();
  const ready = getReadyBgmTracks();
  const hasKaraoke =
    Boolean(state.current) ||
    Boolean(state.intro) ||
    state.tickets.some((ticket) => ["waiting", "playing"].includes(ticket.status));
  const selectedTrack = getActiveBgmTrack();
  const activeTrack = bgm.enabled && !hasKaraoke ? selectedTrack : null;
  const volume = Number(bgm.volume);
  const duration = Math.max(0, Number(selectedTrack?.duration) || 0);
  const rawPos = Math.max(0, Number(bgm.position) || 0);
  const position = duration > 0 ? Math.min(rawPos, duration) : rawPos;

  const trackSummary = (track) =>
    track
      ? {
          id: track.id,
          videoId: track.videoId,
          title: track.title,
          duration: track.duration,
          thumbnail: track.thumbnail || (track.videoId ? `https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg` : ""),
          loudnessDb: parseLoudnessDb(track.loudnessDb) ?? parseLoudnessDb(metadataCache.get(track.videoId)?.loudnessDb),
          mediaUrl: `/bgm/media/${encodeURIComponent(track.id)}?v=${encodeURIComponent(track.videoId)}`,
          streaming: Boolean(track.streaming && !isUsableBgmFile(track.file)),
        }
      : null;

  return {
    enabled: Boolean(bgm.enabled),
    volume: Number.isFinite(volume) ? Math.max(10, Math.min(100, Math.round(volume))) : 35,
    position,
    seekId: Number(bgm.seekId) || 0,
    transitionSeq: Number(bgm.transitionSeq) || 0,
    pausedByQueue: Boolean(bgm.enabled && hasKaraoke && ready.length > 0),
    displayConnected: isDisplayConnectedNow(),
    displayBlocked: Boolean(displayAudioBlocked || state.current?.displayBlocked),
    currentTrack: trackSummary(selectedTrack),
    playingTrack: trackSummary(activeTrack),
    tracks: bgm.tracks.map((track) => ({
      id: track.id,
      videoId: track.videoId,
      title: track.title,
      duration: track.duration,
      thumbnail: track.thumbnail || (track.videoId ? `https://i.ytimg.com/vi/${track.videoId}/hqdefault.jpg` : ""),
      status: track.status,
      streaming: Boolean(track.streaming && !isUsableBgmFile(track.file)),
      error: track.error || null,
    })),
  };
}

async function prepareBgmTrack(trackId, videoId) {
  const track = findBgmTrack(trackId);
  if (!track) return;
  try {
    const meta = await resolveMetadata(videoId, { maxSeconds: BGM_MAX_SECONDS });
    if (!findBgmTrack(trackId)) return;
    track.title = meta.title;
    track.duration = meta.duration;
    track.thumbnail = meta.thumbnail;
    track.loudnessDb = parseLoudnessDb(meta.loudnessDb) ?? parseLoudnessDb(track.loudnessDb);
    saveState();
    broadcast();
    if (track.loudnessDb === null) {
      ensureVideoLoudness(meta.videoId, (db) => {
        const still = findBgmTrack(trackId);
        if (!still || still.videoId !== meta.videoId) return;
        if (parseLoudnessDb(still.loudnessDb) === db) return;
        still.loudnessDb = db;
        saveState();
        broadcast();
      });
    }

    const localFile = findUsableBgmCacheFile(meta.videoId);
    if (localFile) {
      Object.assign(track, {
        videoId: meta.videoId,
        title: meta.title,
        duration: meta.duration,
        thumbnail: meta.thumbnail,
        file: localFile,
        streaming: false,
        status: "ready",
        error: null,
      });
      saveState();
      broadcast();
      return;
    }

    await resolveRemoteStreamUrl(meta.videoId, { profile: "bgm" });
    if (!findBgmTrack(trackId)) return;
    Object.assign(track, {
      videoId: meta.videoId,
      title: meta.title,
      duration: meta.duration,
      thumbnail: meta.thumbnail,
      file: null,
      streaming: true,
      status: "ready",
      error: null,
    });
    saveState();
    broadcast();
    scheduleBgmCache();
  } catch (error) {
    const still = findBgmTrack(trackId);
    if (!still || error?.cancelled) return;
    still.status = "failed";
    still.error = cleanError(error);
    errorReporter.reportError("bgm.failed", error, { videoId });
    saveState();
    broadcast();
  }
}

let bgmPrewarmRunning = false;

function needsBgmStreamWarm(videoId) {
  if (!videoId || !VIDEO_ID_RE.test(videoId)) return false;
  const cached = streamUrlCache.get(streamCacheKey(videoId, "bgm"));
  if (!cached) return true;
  const expiresAt = cached.expiresAt || cached.at + STREAM_URL_TTL_MS;
  return expiresAt - Date.now() < 15 * 60_000;
}

async function prewarmBgmStreams({ includeNext = true } = {}) {
  if (bgmPrewarmRunning) return;
  if (hasPreparingQueueWork() || Boolean(state.intro) || (state.current && state.current.source === "stream")) {
    return;
  }
  const bgm = ensureBgm();
  const ready = getReadyBgmTracks();
  if (!ready.length) return;
  const activeIdx = ((Number(bgm.activeIndex) || 0) % ready.length + ready.length) % ready.length;
  const targets = [ready[activeIdx]];
  if (includeNext && ready.length > 1) {
    targets.push(ready[(activeIdx + 1) % ready.length]);
  }
  const toWarm = targets.filter(
    (track) =>
      track &&
      !isUsableBgmFile(track.file) &&
      track.videoId &&
      VIDEO_ID_RE.test(track.videoId) &&
      needsBgmStreamWarm(track.videoId),
  );
  if (!toWarm.length) return;
  bgmPrewarmRunning = true;
  try {
    for (const track of toWarm) {
      if (hasPreparingQueueWork() || Boolean(state.intro) || (state.current && state.current.source === "stream")) {
        break;
      }
      await resolveRemoteStreamUrl(track.videoId, { profile: "bgm" }).catch(() => {});
    }
  } finally {
    bgmPrewarmRunning = false;
  }
}

let bgmCacheRunning = false;
const failedBgmCacheDownloads = new Map();

function scheduleBgmCache() {
  if (bgmCacheRunning || activeBgmDownloadStates.size > 0) return;
  if (
    hasPreparingQueueWork() ||
    Boolean(state.intro) ||
    (state.current && state.current.source === "stream") ||
    activeDownloadStates.size > 0
  ) {
    return;
  }
  const bgm = ensureBgm();
  const ready = getReadyBgmTracks();
  if (!ready.length) return;
  const activeIdx = ((Number(bgm.activeIndex) || 0) % ready.length + ready.length) % ready.length;
  const ordered = [];
  for (let i = 0; i < ready.length; i += 1) {
    ordered.push(ready[(activeIdx + i) % ready.length]);
  }
  const now = Date.now();
  const target = ordered.find((track) => {
    if (!track || isUsableBgmFile(track.file)) return false;
    if (!track.videoId || !VIDEO_ID_RE.test(track.videoId)) return false;
    const failedAt = failedBgmCacheDownloads.get(track.videoId) || 0;
    return !failedAt || now - failedAt >= CACHE_DOWNLOAD_RETRY_MS;
  });
  if (!target) return;

  const videoId = target.videoId;
  bgmCacheRunning = true;
  let cancelled = false;
  void ensureBgmDownload(videoId, { throttled: true })
    .then((filePath) => {
      failedBgmCacheDownloads.delete(videoId);
      let updated = false;
      for (const track of ensureBgm().tracks || []) {
        if (track.videoId !== videoId) continue;
        if (track.file !== filePath || track.streaming) {
          track.file = filePath;
          track.streaming = false;
          updated = true;
        }
      }
      if (updated) {
        saveState();
        broadcast();
      }
    })
    .catch((error) => {
      if (error?.cancelled) {
        cancelled = true;
        return;
      }
      failedBgmCacheDownloads.set(videoId, Date.now());
      errorReporter.appendLog("bgm.cache", `Gagal cache BGM ${videoId}: ${cleanError(error)}`);
    })
    .finally(() => {
      bgmCacheRunning = false;
      if (!cancelled) {
        setImmediate(() => scheduleBgmCache());
      }
    });
}

function normalizeTableKey(label) {
  return (String(label || "Tanpa Meja").trim() || "Tanpa Meja").toLowerCase();
}

function getTableCycle(label) {
  const key = normalizeTableKey(label);
  const val = Math.floor(Number(state.tableCycles?.[key]) || 1);
  return val >= 1 ? val : 1;
}

const tableLabelCollator = new Intl.Collator("id", { numeric: true, sensitivity: "base" });

function buildTableRecap() {
  const groups = new Map();
  const sortedTickets = [...state.tickets].sort(
    (a, b) => (Number(a.number) || 0) - (Number(b.number) || 0),
  );
  for (const ticket of sortedTickets) {
    const label = String(ticket.label || "Tanpa Meja").trim() || "Tanpa Meja";
    const key = normalizeTableKey(label);
    const cycle = Math.max(1, Math.floor(Number(ticket.recapCycle) || 1));
    const groupId = `${key}::${cycle}`;
    let group = groups.get(groupId);
    if (!group) {
      group = {
        id: groupId,
        label,
        cycle,
        closed: false,
        closedAt: null,
        ticketCount: 0,
        playedCount: 0,
        activeCount: 0,
        skippedCount: 0,
        totalDurationSec: 0,
        lastAt: null,
        songs: [],
      };
      groups.set(groupId, group);
    }
    if (ticket.recapClosedAt) {
      group.closed = true;
      if (!group.closedAt || ticket.recapClosedAt > group.closedAt) {
        group.closedAt = ticket.recapClosedAt;
      }
    }
    if (cycle < getTableCycle(label)) {
      group.closed = true;
    }
    group.ticketCount += 1;
    const ticketAt = ticket.finishedAt || ticket.createdAt || null;
    if (ticketAt && (!group.lastAt || ticketAt > group.lastAt)) {
      group.lastAt = ticketAt;
    }

    const sortedSlots = [...(ticket.slots || [])].sort(
      (a, b) => (Number(a.slotNo) || 0) - (Number(b.slotNo) || 0),
    );
    for (const slot of sortedSlots) {
      if (slot.status === "removed") continue;
      let effectiveStatus = "waiting";
      if (slot.status === "played" || slot.status === "done") {
        effectiveStatus = "done";
        group.playedCount += 1;
        group.totalDurationSec += Number(slot.duration) || 0;
      } else if (
        slot.status === "playing" ||
        (state.current?.ticketId === ticket.id && state.current?.slotNo === slot.slotNo)
      ) {
        effectiveStatus = "playing";
        group.activeCount += 1;
      } else if (ticket.status === "void") {
        effectiveStatus = "void";
        group.skippedCount += 1;
      } else if (ticket.status === "no_show") {
        effectiveStatus = "no_show";
        group.skippedCount += 1;
      } else if (slot.status === "skipped") {
        effectiveStatus = "skipped";
        group.skippedCount += 1;
      } else if (slot.status === "failed") {
        effectiveStatus = "failed";
        group.skippedCount += 1;
      } else {
        effectiveStatus = "waiting";
        group.activeCount += 1;
      }

      const songAt = slot.endedAt || slot.startedAt || ticket.finishedAt || ticket.createdAt || null;
      if (songAt && (!group.lastAt || songAt > group.lastAt)) {
        group.lastAt = songAt;
      }
      group.songs.push({
        ticketNumber: ticket.number,
        slotNo: slot.slotNo,
        videoId: slot.videoId || "",
        title: slot.title || slot.videoId || "Tanpa Judul",
        duration: Number(slot.duration) || 0,
        status: effectiveStatus,
        at: songAt,
      });
    }
  }

  return [...groups.values()]
    .map((group) => ({
      ...group,
      totalSongs: group.songs.length,
    }))
    .sort((a, b) => {
      if (a.closed !== b.closed) return a.closed ? 1 : -1;
      if (!a.closed) {
        const byLabel = tableLabelCollator.compare(a.label, b.label);
        if (byLabel !== 0) return byLabel;
        return b.cycle - a.cycle;
      }
      const aTime = a.closedAt || a.lastAt || "";
      const bTime = b.closedAt || b.lastAt || "";
      if (aTime !== bTime) return bTime.localeCompare(aTime);
      const byLabel = tableLabelCollator.compare(a.label, b.label);
      if (byLabel !== 0) return byLabel;
      return b.cycle - a.cycle;
    });
}

function publicState() {
  const activeStatuses = new Set(["waiting", "playing"]);
  const active = activeTicketsInQueueOrder();
  const history = state.tickets
    .filter((ticket) => !activeStatuses.has(ticket.status))
    .sort((a, b) => b.number - a.number)
    .slice(0, 60);
  const prefs = settingsView();

  return {
    session: {
      date: state.session.date,
      nextNumber: state.session.nextNumber,
    },
    current: currentView(),
    intro: introView(),
    playback: playbackView(),
    bgm: bgmView(),
    settings: prefs,
    displayPrefs: prefs,
    searchMirror,
    queue: active.map(ticketView),
    history: history.map(ticketView),
    tableRecap: buildTableRecap(),
    events: state.events.slice(-12),
    stats: {
      waiting: active.filter((ticket) => ticket.status === "waiting").length,
      done:
        (Number(state.session?.archivedDone) || 0) +
        state.tickets.filter((ticket) => ticket.status === "done").length,
    },
  };
}

function publicPlaybackView() {
  const pb = playbackView();
  const slot = currentSlot();
  return {
    active: Boolean(pb.active),
    paused: Boolean(pb.paused),
    position: Math.max(0, Number(pb.position) || 0),
    duration: Math.max(0, Number(slot?.duration) || 0),
    playing: Boolean(pb.active && !pb.paused && pb.displayPlaying && !pb.error),
  };
}

function publicQueueView() {
  const active = activeTicketsInQueueOrder();
  const cur = currentView();
  const intro = introView();
  const pb = playbackView();
  const bgm = bgmView();
  const nextSlotInfo = peekNextSlot();
  const nextUp = nextSlotInfo?.ticket
    ? {
        ticketId: nextSlotInfo.ticket.id,
        slotNo: nextSlotInfo.slot?.slotNo || null,
        number: nextSlotInfo.ticket.number,
        label: nextSlotInfo.ticket.label,
        title: resolveDisplaySlotTitle(nextSlotInfo.slot) || "Menyiapkan Lagu",
        sameTicket: Boolean(state.current && nextSlotInfo.ticket.id === state.current.ticketId),
        ready: Boolean(nextSlotInfo.ready),
      }
    : null;

  return {
    sessionDate: state.session.date,
    serverNow: Date.now(),
    tables: Array.isArray(state.settings?.tables) ? [...state.settings.tables] : [...TABLES],
    current: cur
      ? {
          ticketId: cur.ticketId,
          slotNo: cur.slotNo,
          number: cur.number,
          label: cur.label,
          title: cur.title,
          duration: Math.max(0, Number(cur.duration) || 0),
          thumbnail: cur.thumbnail || "",
          songNumber: cur.songNumber || cur.slotNo,
          paused: Boolean(pb.paused),
          position: Math.max(0, Number(pb.position) || 0),
          playing: Boolean(pb.active && !pb.paused && pb.displayPlaying && !cur.playbackError),
          playbackError: Boolean(cur.playbackError),
        }
      : null,
    intro: intro
      ? {
          ticketId: intro.ticketId,
          slotNo: intro.slotNo,
          number: intro.number,
          label: intro.label,
          title: intro.title,
          thumbnail: intro.thumbnail || "",
          sameTicket: Boolean(intro.sameTicket),
          totalSec: Number(intro.totalSec) || 8,
          remainingMs: Math.max(0, Number(intro.remainingMs) || 0),
          endsAt: Number(intro.endsAt) || Date.now(),
        }
      : null,
    nextUp,
    bgm: bgm?.playingTrack ? { title: bgm.playingTrack.title || "Musik Latar" } : null,
    queue: active.map((ticket) => {
      const slots = [...(ticket.slots || [])]
        .filter((s) => s.status !== "removed")
        .sort((a, b) => a.slotNo - b.slotNo)
        .map((s) => ({
          slotNo: s.slotNo,
          title: resolveDisplaySlotTitle(s) || "Menyiapkan Lagu",
          duration: Math.max(0, Number(s.duration) || 0),
          status: s.status,
          hasPending: Boolean(s.pending),
        }));
      return {
        id: ticket.id,
        number: ticket.number,
        label: ticket.label,
        status: ticket.status,
        deferredBehindLabel: ticket.deferredBehindLabel || null,
        slots,
      };
    }),
    stats: {
      waitingTickets: active.filter((ticket) => ticket.status === "waiting").length,
      totalActiveTickets: active.length,
    },
  };
}

const clients = new Set();
const clientSessions = new Map();
const displayClients = new Map();
const publicQueueClients = new Set();
const MAX_PUBLIC_QUEUE_CLIENTS = LOW_MEM_HOST ? 60 : 120;
let lastPublicPlaybackBroadcastAt = 0;
let lastPublicPausedState = null;
let displayAudioBlocked = false;
const DISPLAY_BROWSER_PROFILE = path.join(DATA_DIR, "display-profile");
const DISPLAY_BOOT_TOKEN_TTL_MS = 60_000;
const displayBootTokens = new Map();

function isLoopbackIp(ip) {
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

function isDisplayConnectedNow() {
  if (activePlayerMode === "mpv") return Boolean(nativePlayer?.isConnected());
  return displayClients.size > 0 || (lastDisplaySeen > 0 && Date.now() - lastDisplaySeen < DISPLAY_STALE_MS);
}

function isDisplayReadyForPlayback() {
  if (activePlayerMode === "mpv") return Boolean(nativePlayer?.isConnected());
  return isDisplayConnectedNow() && !displayAudioBlocked;
}

function displayNotReadyError() {
  if (!isDisplayConnectedNow()) {
    return "Layar TV belum aktif. Aktifkan layar terlebih dahulu.";
  }
  return "Suara layar TV masih terkunci. Aktifkan layar terlebih dahulu.";
}

function createDisplayBootToken() {
  const now = Date.now();
  for (const [k, v] of displayBootTokens) {
    if (!v || v.expiresAt <= now) displayBootTokens.delete(k);
  }
  while (displayBootTokens.size >= 10) {
    const oldest = displayBootTokens.keys().next().value;
    displayBootTokens.delete(oldest);
  }
  const token = crypto.randomBytes(32).toString("base64url");
  displayBootTokens.set(token, { expiresAt: now + DISPLAY_BOOT_TOKEN_TTL_MS });
  return token;
}

function consumeDisplayBootToken(token) {
  if (!token) return false;
  const entry = displayBootTokens.get(token);
  displayBootTokens.delete(token);
  return Boolean(entry && entry.expiresAt > Date.now());
}

function findLocalChromiumBinary() {
  const custom = String(process.env.DISPLAY_BROWSER_PATH || "").trim();
  if (custom) {
    try {
      if (fs.existsSync(custom)) return { exe: custom, name: path.basename(custom, path.extname(custom)) };
    } catch {
      // Abaikan path kustom yang tidak bisa dibaca.
    }
  }
  const portableBrowser = path.join(TOOLS_DIR, "browser", "chrome.exe");
  try {
    if (fs.existsSync(portableBrowser)) return { exe: portableBrowser, name: "Chromium Portabel" };
  } catch {
    // Abaikan jika browser portabel tidak bisa dibaca.
  }
  if (process.platform !== "win32") return null;
  const pf = process.env.PROGRAMFILES || "C:\\Program Files";
  const pf86 = process.env["PROGRAMFILES(X86)"] || "C:\\Program Files (x86)";
  const local = process.env.LOCALAPPDATA || "";
  const candidates = [
    local ? { exe: path.join(local, "Thorium", "Application", "thorium.exe"), name: "Thorium" } : null,
    { exe: path.join(pf, "Thorium", "Application", "thorium.exe"), name: "Thorium" },
    local ? { exe: path.join(local, "Chromium", "Application", "chrome.exe"), name: "Chromium" } : null,
    { exe: path.join(pf, "Chromium", "Application", "chrome.exe"), name: "Chromium" },
    { exe: path.join(pf86, "Microsoft", "Edge", "Application", "msedge.exe"), name: "Edge" },
    { exe: path.join(pf, "Microsoft", "Edge", "Application", "msedge.exe"), name: "Edge" },
    local ? { exe: path.join(local, "Microsoft", "Edge", "Application", "msedge.exe"), name: "Edge" } : null,
    { exe: path.join(pf, "Google", "Chrome", "Application", "chrome.exe"), name: "Chrome" },
    { exe: path.join(pf86, "Google", "Chrome", "Application", "chrome.exe"), name: "Chrome" },
    local ? { exe: path.join(local, "Google", "Chrome", "Application", "chrome.exe"), name: "Chrome" } : null,
  ].filter(Boolean);
  for (const item of candidates) {
    try {
      if (fs.existsSync(item.exe)) return item;
    } catch {
      // Abaikan path yang tidak bisa dibaca.
    }
  }
  return null;
}

function launchLocalDisplayWindow(targetUrl) {
  const bin = findLocalChromiumBinary();
  if (!bin) return { launched: false, browser: null };
  try {
    fs.mkdirSync(DISPLAY_BROWSER_PROFILE, { recursive: true });
    const child = spawn(
      bin.exe,
      [
        `--user-data-dir=${DISPLAY_BROWSER_PROFILE}`,
        "--autoplay-policy=no-user-gesture-required",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-session-crashed-bubble",
        "--disable-extensions",
        "--disable-sync",
        "--disable-background-networking",
        "--disable-default-apps",
        "--disable-component-update",
        "--disable-features=msEdgeSidebarV2,msHubApps,Translate,BackForwardCache,MediaRouter,OptimizationHints",
        "--disk-cache-size=16777216",
        "--media-cache-size=16777216",
        "--disable-gpu-shader-disk-cache",
        "--metrics-recording-only",
        ...(LOW_MEM_HOST ? ["--renderer-process-limit=2", "--js-flags=--max-old-space-size=192"] : []),
        "--start-maximized",
        `--app=${targetUrl}`,
      ],
      { detached: true, stdio: "ignore", windowsHide: false },
    );
    child.unref();
    return { launched: true, browser: bin.name };
  } catch (error) {
    console.warn(`[display] Gagal membuka ${bin.name}: ${cleanError(error)}`);
    return { launched: false, browser: null };
  }
}

function broadcastDisplayActivate(payload = {}) {
  const frame = `event: display_activate\ndata: ${JSON.stringify({ at: Date.now(), ...payload })}\n\n`;
  for (const response of [...displayClients.keys()]) {
    safeWriteSse(response, frame);
  }
}

function dropSseClient(response) {
  clients.delete(response);
  clientSessions.delete(response);
  displayClients.delete(response);
}

function dropPublicQueueClient(response) {
  publicQueueClients.delete(response);
}

const MAX_SSE_CLIENTS = LOW_MEM_HOST ? 24 : 64;
const SSE_MAX_BUFFERED_BYTES = 512 * 1024;

function safeWritePublicSse(response, payload) {
  if (!response || response.destroyed || response.writableEnded || response.writableLength > SSE_MAX_BUFFERED_BYTES) {
    try {
      response?.destroy?.();
    } catch {
      // Abaikan socket yang sudah tertutup.
    }
    dropPublicQueueClient(response);
    return false;
  }
  try {
    response.write(payload);
    return true;
  } catch {
    try {
      response.destroy();
    } catch {
      // Abaikan socket yang sudah tertutup.
    }
    dropPublicQueueClient(response);
    return false;
  }
}

function sendToPublicQueueClients(payload) {
  for (const response of [...publicQueueClients]) {
    safeWritePublicSse(response, payload);
  }
}

function broadcastPublicQueue() {
  if (publicQueueClients.size === 0) return;
  sendToPublicQueueClients(`data: ${JSON.stringify(publicQueueView())}\n\n`);
}

function broadcastPublicPlayback({ force = false } = {}) {
  if (publicQueueClients.size === 0) return;
  const now = Date.now();
  const pausedState = state.current ? Boolean(state.current.paused) : null;
  const stateChanged = pausedState !== lastPublicPausedState;
  if (!force && !stateChanged && now - lastPublicPlaybackBroadcastAt < 1800) return;
  lastPublicPausedState = pausedState;
  lastPublicPlaybackBroadcastAt = now;
  sendToPublicQueueClients(`event: playback\ndata: ${JSON.stringify(publicPlaybackView())}\n\n`);
}

function safeWriteSse(response, payload) {
  if (!response || response.destroyed || response.writableEnded || response.writableLength > SSE_MAX_BUFFERED_BYTES) {
    try {
      response?.destroy?.();
    } catch {
      // Abaikan socket yang sudah tertutup.
    }
    dropSseClient(response);
    return false;
  }
  try {
    response.write(payload);
    return true;
  } catch {
    try {
      response.destroy();
    } catch {
      // Abaikan socket yang sudah tertutup.
    }
    dropSseClient(response);
    return false;
  }
}

function sendToClients(payload) {
  for (const response of [...clients]) {
    safeWriteSse(response, payload);
  }
}

function broadcastAuthUpdated() {
  pruneExpiredSessions();
  const payload = `event: auth_updated\ndata: ${JSON.stringify({
    nextCode: currentAccessCode,
    activeSessions: authSessions.size,
  })}\n\n`;
  for (const response of [...clients]) {
    if (clientSessions.get(response)?.role !== "operator") continue;
    safeWriteSse(response, payload);
  }
}

function rotateAccessCode(reason = "digunakan") {
  currentAccessCode = generateOneTimeCode();
  writeLocalAccessCodeFile();
  console.log(`[keamanan] Kode akses baru (${reason}): ${formatAccessCode(currentAccessCode)}`);
  broadcastAuthUpdated();
  return currentAccessCode;
}

function resolveDisplaySlotTitle(slot) {
  if (!slot) return "";
  const pendingTitle = slot.pending?.title;
  if (pendingTitle && pendingTitle !== "Menyiapkan...") return pendingTitle;
  if (slot.title && slot.title !== "Menyiapkan...") return slot.title;
  const cached = slot.videoId ? metadataCache.get(slot.videoId) : null;
  if (cached?.title && cached.title !== "Menyiapkan...") return cached.title;
  return "";
}

function syncNativePlayer() {
  if (activePlayerMode !== "mpv" || !nativePlayer?.isConnected()) return;
  const cur = currentView();
  if (cur && state.current) {
    const slot = currentSlot();
    if (state.current.source === "file" && slot && isUsableFile(slot.file)) {
      cur.localFile = slot.file;
    }
  }
  const bgm = bgmView();
  if (bgm?.playingTrack) {
    const track = findBgmTrack(bgm.playingTrack.id);
    if (track && isUsableBgmFile(track.file)) {
      bgm.playingTrack.localFile = track.file;
    }
  }
  const nextSlotInfo = peekNextSlot();
  const nextUp = nextSlotInfo?.ticket
    ? {
        ticketId: nextSlotInfo.ticket.id,
        slotNo: nextSlotInfo.slot?.slotNo || null,
        number: nextSlotInfo.ticket.number,
        label: nextSlotInfo.ticket.label,
        title: resolveDisplaySlotTitle(nextSlotInfo.slot),
        sameTicket: Boolean(state.current && nextSlotInfo.ticket.id === state.current.ticketId),
        ready: Boolean(nextSlotInfo.ready),
      }
    : null;
  const queueCount = state.tickets.filter((ticket) => ["waiting", "playing"].includes(ticket.status)).length;
  const introBg = getBgSettings("intro");
  const introBgCustom = getBgCustomInfo("intro");
  const idleBg = getBgSettings("idle");
  const idleBgCustom = getBgCustomInfo("idle");
  nativePlayer.syncState({
    current: cur,
    intro: introView(),
    bgm,
    playback: playbackView(),
    nextUp,
    queueCount,
    settings: {
      tickerMode: getTickerMode(),
      chimeEnabled: state.settings.chimeEnabled !== false,
      introBgMode: introBg.mode,
      introBgDim: introBg.dim,
      introBgFit: introBg.fit,
      introBgZoom: introBg.zoom,
      introBgPanX: introBg.panX,
      introBgPanY: introBg.panY,
      introBgBlur: introBg.blur,
      introBgOpacity: introBg.opacity,
      introBgCustomFile: introBgCustom.exists ? introBgCustom.filePath : null,
      introBgCustomKind: introBgCustom.exists ? introBgCustom.kind : null,
      introBgStageFile: path.join(PUBLIC_DIR, "stage-backdrop.jpg"),
      idleBgMode: idleBg.mode,
      idleBgDim: idleBg.dim,
      idleBgFit: idleBg.fit,
      idleBgZoom: idleBg.zoom,
      idleBgPanX: idleBg.panX,
      idleBgPanY: idleBg.panY,
      idleBgBlur: idleBg.blur,
      idleBgOpacity: idleBg.opacity,
      idleBgCustomFile: idleBgCustom.exists ? idleBgCustom.filePath : null,
      idleBgCustomKind: idleBgCustom.exists ? idleBgCustom.kind : null,
    },
    searchMirror,
  });
}

function initNativePlayerIfRequested() {
  if (REQUESTED_PLAYER_MODE !== "mpv") return;
  const found = findMpvBinary(TOOLS_DIR, DATA_DIR);
  const check = found
    ? verifyMpvBinary(found.exe, TOOLS_DIR)
    : { ok: false, error: "mpv.exe tidak ditemukan di tools\\mpv\\ maupun PATH." };
  if (!check.ok) {
    activePlayerMode = "browser";
    nativePlayerNotice = "Native Player (mpv) belum terpasang atau tidak bisa dijalankan. Server otomatis memakai mode Browser.";
    console.warn(`[native-player] ${check.error} Otomatis beralih ke mode Browser.`);
    return;
  }

  activePlayerMode = "mpv";
  nativePlayerNotice = null;
  nativePlayer = createNativePlayer({
    exe: found.exe,
    toolsDir: TOOLS_DIR,
    lowMem: LOW_MEM_HOST,
    port: PORT,
    internalToken: INTERNAL_NATIVE_TOKEN,
    log: (line) => {
      console.warn(line);
      errorReporter.appendLog("mpv", line);
    },
    onConnected: () => {
      lastDisplaySeen = Date.now();
      displayAudioBlocked = false;
      console.log(`[native-player] Terhubung ke mpv (${check.version})`);
      broadcastPlayback();
      broadcastBgm();
      syncNativePlayer();
      if (!state.current && !state.intro) scheduleAdvance(200);
    },
    onDisconnected: (code) => {
      console.warn(`[native-player] Koneksi mpv terputus (kode: ${code ?? "-"}).`);
      errorReporter.appendLog("mpv", `Koneksi mpv terputus (kode: ${code ?? "-"})`);
      if (!shuttingDown && code !== 0 && code !== null && code !== undefined) {
        errorReporter.reportError("mpv.crash", new Error(`Native Player mpv keluar tidak wajar (kode: ${code})`), { code });
      }
      if (state.current) {
        state.current.paused = true;
        state.current.displayPlaying = false;
      }
      broadcastPlayback();
      broadcastBgm();
    },
    onProgress: (meta, pos) => {
      const current = state.current;
      if (!current) return;
      if (meta.ticketId !== current.ticketId || Number(meta.slotNo) !== Number(current.slotNo)) return;
      if (meta.startedAt && current.startedAt && meta.startedAt !== current.startedAt) return;
      const slot = currentSlot();
      const duration = Number(slot?.duration) || 0;
      current.position = duration > 0 ? Math.min(pos, duration) : pos;
      current.positionAt = nowIso();
      current.displayPlaying = true;
      current.displayBlocked = false;
      lastDisplaySeen = Date.now();
      lastDisplayPlayingAt = Date.now();
      maybePrewarmUpcomingHls(current.position, duration);
      if (playbackApproachingStreamTransition()) applyBackgroundCachePolicy();
      broadcastPlayback({ syncNative: false });
    },
    onTrackEnded: (meta) => {
      const current = state.current;
      if (!current || current.playbackError) return;
      if (meta.ticketId !== current.ticketId || Number(meta.slotNo) !== Number(current.slotNo)) return;
      if (meta.startedAt && current.startedAt && meta.startedAt !== current.startedAt) return;
      const check = isPrematureTrackEnd(current, currentSlot(), meta?.position, meta?.duration);
      if (check.premature) {
        handlePlaybackFailure(
          `Aliran video terputus lebih awal di ${formatDuration(check.pos)} / ${formatDuration(check.duration)} (EOF).`,
          { tag: "playback.premature_eof", position: check.pos, duration: check.duration },
        );
        return;
      }
      finishCurrent("played");
      scheduleAdvance(400);
    },
    onTrackError: (meta) => {
      const current = state.current;
      if (!current) return;
      if (meta.ticketId !== current.ticketId || Number(meta.slotNo) !== Number(current.slotNo)) return;
      if (meta.startedAt && current.startedAt && meta.startedAt !== current.startedAt) return;
      lastDisplaySeen = Date.now();
      handlePlaybackFailure(meta.message || "Native Player (mpv) gagal memutar video.");
    },
    onBgmProgress: (meta, pos) => {
      recordBgmProgress(meta?.trackId, pos, { syncNative: false });
    },
    onBgmEnded: (meta) => {
      const bgm = ensureBgm();
      const ready = getReadyBgmTracks();
      if (!ready.length) return;
      const curTrack = getActiveBgmTrack();
      if (meta?.trackId && curTrack && curTrack.id !== meta.trackId) return;
      bgm.activeIndex = (Math.max(0, Number(bgm.activeIndex) || 0) + 1) % ready.length;
      bgm.position = 0;
      lastSavedBgmPos = 0;
      bgm.seekId = (Number(bgm.seekId) || 0) + 1;
      bgm.transitionSeq = (Number(bgm.transitionSeq) || 0) + 1;
      saveState();
      broadcast();
      void prewarmBgmStreams();
    },
  });
}

function broadcast() {
  sendToClients(`data: ${JSON.stringify(publicState())}\n\n`);
  broadcastPublicQueue();
  syncNativePlayer();
}

function broadcastPlayback({ syncNative = true } = {}) {
  sendToClients(`event: playback\ndata: ${JSON.stringify(playbackView())}\n\n`);
  broadcastPublicPlayback();
  if (syncNative) syncNativePlayer();
}

function broadcastBgm({ syncNative = true } = {}) {
  sendToClients(`event: bgm\ndata: ${JSON.stringify(bgmView())}\n\n`);
  if (syncNative) syncNativePlayer();
}

function broadcastSearchMirror() {
  sendToClients(`event: search_mirror\ndata: ${JSON.stringify(searchMirror)}\n\n`);
  syncNativePlayer();
}

function broadcastBell(payload) {
  sendToClients(`event: bell\ndata: ${JSON.stringify(payload)}\n\n`);
  if (activePlayerMode === "mpv" && nativePlayer?.isConnected()) {
    nativePlayer.showBell(payload);
  }
}

// Kalau layar berhenti melapor, kabari operator bahwa kontrol tidak akan sampai.
setInterval(() => {
  if (!state.current) return;
  if (displayClients.size > 0 || Date.now() - lastDisplaySeen < DISPLAY_STALE_MS) return;
  broadcastPlayback();
}, 2000);

function peekNextSlot() {
  const active = activeTicketsInQueueOrder();

  const inspectTicket = (ticket) => {
    const slots = [...ticket.slots].sort((a, b) => a.slotNo - b.slotNo);
    for (const slot of slots) {
      if (state.current && state.current.ticketId === ticket.id && state.current.slotNo === slot.slotNo) {
        continue;
      }
      if (slot.status === "ready") {
        return slot.pending ? { ready: false, wait: true, ticket, slot } : { ready: true, ticket, slot };
      }
      if (slot.status === "preparing" || slot.pending) {
        return { ready: false, wait: true, ticket, slot };
      }
    }
    return null;
  };

  if (state.current) {
    const currentTicket = active.find((ticket) => ticket.id === state.current.ticketId);
    if (currentTicket) {
      const ownNext = inspectTicket(currentTicket);
      if (ownNext) return ownNext;
    }
  }

  for (const ticket of active) {
    if (state.current && ticket.id === state.current.ticketId) continue;
    const found = inspectTicket(ticket);
    if (found) return found;
  }
  return null;
}

function findNext() {
  const active = activeTicketsInQueueOrder();

  for (const ticket of active) {
    if (state.current && state.current.ticketId === ticket.id) continue;

    const slots = [...ticket.slots].sort((a, b) => a.slotNo - b.slotNo);
    for (const slot of slots) {
      if (slot.status === "playing") continue;
      if (slot.status === "ready") {
        if (slot.pending) return { wait: true, ticket, slot };
        return { ticket, slot };
      }
      if (slot.status === "preparing" || slot.pending) {
        return { wait: true, ticket, slot };
      }
    }

    const hasPendingFailed = slots.some((slot) => slot.status === "failed" && !slot.endedAt);
    if (!hasPendingFailed && (!state.current || state.current.ticketId !== ticket.id)) {
      ticket.status = "done";
      ticket.finishedAt = nowIso();
      logEvent("ticket.done_auto", {
        ticketId: ticket.id,
        number: ticket.number,
      });
    }
  }
  return null;
}

let advanceTimer = null;
let advanceScheduledAt = 0;
let advanceDeadline = 0;
let introTimer = null;
let lastStageTicketId = null;

function introView() {
  if (!state.intro) return null;
  const ticket = findTicket(state.intro.ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === state.intro.slotNo);
  if (!ticket || !slot) return null;
  const songNumber =
    visibleTicketSlots(ticket).findIndex((item) => item.slotNo === slot.slotNo) + 1 || slot.slotNo;
  const isReady = slot.status === "ready";
  const source = resolvePlaybackSource(state.intro, slot);
  return {
    ticketId: ticket.id,
    number: ticket.number,
    label: ticket.label,
    slotNo: slot.slotNo,
    songNumber,
    title: slot.title,
    duration: slot.duration,
    videoId: slot.videoId,
    thumbnail: slot.thumbnail || (slot.videoId ? `https://i.ytimg.com/vi/${slot.videoId}/hqdefault.jpg` : ""),
    mediaUrl: isReady
      ? `/media/${ticket.id}/${slot.slotNo}?v=${encodeURIComponent(slot.videoId)}&src=${source}`
      : null,
    hlsUrl:
      isReady && source === "stream" && slot.streamProtocol !== "progressive"
        ? hlsManifestUrlFor(ticket.id, slot.slotNo, slot.videoId)
        : null,
    preparing: !isReady,
    sameTicket: Boolean(state.intro.sameTicket),
    totalSec: state.intro.totalSec,
    remainingMs: Math.max(0, Number(state.intro.endsAt) - Date.now()),
    startedAt: state.intro.startedAt,
    endsAt: state.intro.endsAt,
  };
}

function getIntroSeconds(ticketId) {
  const mode = getIntroMode();
  if (mode === "off") return 0;
  if (mode === "short") return 5;
  const sameTicket = Boolean(lastStageTicketId && lastStageTicketId === ticketId);
  if (mode === "custom") {
    return sameTicket ? getIntroSongSec() : getIntroTableSec();
  }
  return sameTicket ? 4 : 8;
}

function clearIntro() {
  if (introTimer) {
    clearTimeout(introTimer);
    introTimer = null;
  }
  state.intro = null;
}

function cancelIntroToWaiting() {
  const intro = state.intro;
  if (!intro) return false;
  clearIntro();
  const introTicket = findTicket(intro.ticketId);
  const introSlot = introTicket?.slots.find((item) => item.slotNo === intro.slotNo);
  if (introSlot) introSlot.introCompleted = false;
  if (introTicket && introTicket.status === "playing") {
    introTicket.status = "waiting";
  }
  return true;
}

function startIntro(ticket, slot, totalSec) {
  clearIntro();
  clearDeferredMarker(ticket);
  prewarmedNextSlotKey = "";
  prewarmedNextManifestKey = "";
  streamResolveQuietUntil = 0;
  const sameTicket = Boolean(lastStageTicketId && lastStageTicketId === ticket.id);
  const source = isUsableFile(slot.file) ? "file" : "stream";
  ticket.status = "playing";
  saveState();

  const startedAtMs = Date.now();
  state.intro = {
    ticketId: ticket.id,
    slotNo: slot.slotNo,
    sameTicket,
    totalSec,
    source,
    startedAt: new Date(startedAtMs).toISOString(),
    endsAt: startedAtMs + totalSec * 1000,
  };
  if (source === "stream") {
    cancelDownload(slot.videoId);
    if (slot.status === "ready" && slot.streamProtocol !== "progressive") {
      void prewarmHlsVideo(slot.videoId, { priority: true, segments: 2 });
    }
  }
  removeQueuedSlotCacheDownload(ticket.id, slot.slotNo);
  broadcast();
  applyBackgroundCachePolicy();
  pumpDeferredSlotPreparations();

  introTimer = setTimeout(() => {
    introTimer = null;
    const intro = state.intro;
    state.intro = null;
    if (!intro) return;
    const nextTicket = findTicket(intro.ticketId);
    const nextSlot = nextTicket?.slots.find((item) => item.slotNo === intro.slotNo);
    if (!isDisplayReadyForPlayback()) {
      if (nextTicket && nextTicket.status === "playing") {
        nextTicket.status = "waiting";
      }
      saveState();
      broadcast();
      return;
    }
    if (nextTicket && nextSlot && nextTicket.status === "playing" && nextSlot.status === "ready") {
      nextSlot.introCompleted = false;
      startSlot(nextTicket, nextSlot, { source: resolvePlaybackSource(intro, nextSlot) });
      return;
    }
    if (nextTicket && nextSlot && nextSlot.status === "preparing") {
      nextSlot.introCompleted = true;
      if (nextTicket.status === "playing") nextTicket.status = "waiting";
      saveState();
      broadcast();
      scheduleAdvance(250);
      return;
    }
    if (nextTicket && nextTicket.status === "playing") {
      nextTicket.status = "waiting";
      saveState();
      broadcast();
    }
    scheduleAdvance(0);
  }, totalSec * 1000);
}

function scheduleAdvance(delay = 0) {
  const safeDelay = Math.max(0, delay);
  const targetAt = Date.now() + safeDelay;
  if (advanceTimer) {
    if (targetAt >= advanceScheduledAt) return;
    clearTimeout(advanceTimer);
    advanceTimer = null;
  }
  advanceScheduledAt = targetAt;
  advanceTimer = setTimeout(() => {
    advanceTimer = null;
    advanceScheduledAt = 0;
    advance();
  }, safeDelay);
}

function advance({ immediate = false } = {}) {
  if (state.current || state.intro) return;
  pumpDeferredSlotPreparations();
  if (!isDisplayReadyForPlayback()) {
    advanceDeadline = 0;
    notePlaybackStopped();
    return;
  }
  const next = findNext();
  if (!next) {
    notePlaybackStopped();
    saveState();
    broadcast();
    return;
  }
  if (next.wait) {
    const waitingSlot = next.slot;
    const hasMeta =
      waitingSlot &&
      waitingSlot.status === "preparing" &&
      !waitingSlot.streamDeferred &&
      !waitingSlot.pending &&
      !waitingSlot.introCompleted &&
      Boolean(waitingSlot.title) &&
      waitingSlot.title !== "Menyiapkan..." &&
      Number(waitingSlot.duration) > 0;
    if (!immediate && hasMeta) {
      const introSec = getIntroSeconds(next.ticket.id);
      if (introSec > 0) {
        advanceDeadline = 0;
        startIntro(next.ticket, waitingSlot, introSec);
        return;
      }
    }
    pumpDeferredSlotPreparations();
    if (!advanceDeadline) {
      advanceDeadline = Date.now() + 120_000;
      saveState();
      broadcast();
    }
    if (Date.now() < advanceDeadline) {
      scheduleAdvance(hasMeta || waitingSlot?.introCompleted ? 250 : 1000);
      return;
    }
    advanceDeadline = 0;
    logEvent("queue.wait_timeout", {
      ticketId: next.ticket?.id,
      number: next.ticket?.number,
    });
    saveState();
    broadcast();
    return;
  }
  advanceDeadline = 0;
  const introSec = immediate || next.slot.introCompleted ? 0 : getIntroSeconds(next.ticket.id);
  next.slot.introCompleted = false;
  if (introSec > 0) {
    startIntro(next.ticket, next.slot, introSec);
    return;
  }
  startSlot(next.ticket, next.slot);
}

function startSlot(ticket, slot, { source } = {}) {
  clearIntro();
  clearDeferredMarker(ticket);
  const mediaSource =
    source === "stream" || source === "file"
      ? source
      : isUsableFile(slot.file)
        ? "file"
        : "stream";
  lastStageTicketId = ticket.id;
  state.current = {
    ticketId: ticket.id,
    slotNo: slot.slotNo,
    startedAt: nowIso(),
    position: 0,
    positionAt: null,
    paused: false,
    seekId: 0,
    displayPlaying: false,
    displayBlocked: false,
    playbackError: null,
    retryCount: 0,
    forceProgressive: false,
    triedFile: mediaSource === "file",
    source: mediaSource,
  };
  if (displayClients.size === 0) lastDisplaySeen = 0;
  lastDisplayPlayingAt = 0;
  ticket.status = "playing";
  ticket.startedAt = ticket.startedAt || state.current.startedAt;
  slot.status = "playing";
  slot.startedAt = state.current.startedAt;
  slot.error = null;
  if (mediaSource === "stream") {
    cancelDownload(slot.videoId);
    streamResolveQuietUntil = Date.now() + STREAM_START_RESOLVE_GRACE_MS;
  } else {
    streamResolveQuietUntil = 0;
  }
  standbyHlsQuietUntil = 0;
  removeQueuedSlotCacheDownload(ticket.id, slot.slotNo);
  touchCacheFile(slot.file);
  if (parseLoudnessDb(slot.loudnessDb) === null && slot.videoId) {
    const startedTicketId = ticket.id;
    const startedSlotNo = slot.slotNo;
    const startedVideoId = slot.videoId;
    ensureVideoLoudness(startedVideoId, (db) => {
      const curTicket = findTicket(startedTicketId);
      const curSlot = curTicket?.slots.find((item) => item.slotNo === startedSlotNo);
      if (!curSlot || curSlot.videoId !== startedVideoId || curSlot.status === "removed") return;
      if (parseLoudnessDb(curSlot.loudnessDb) === db) return;
      curSlot.loudnessDb = db;
      saveState();
      broadcast();
    });
  }
  logEvent("slot.started", {
    ticketId: ticket.id,
    number: ticket.number,
    slotNo: slot.slotNo,
    title: slot.title,
    mode: mediaSource,
  });
  saveState();
  broadcast();
  applyBackgroundCachePolicy();
  pumpDeferredSlotPreparations();
}

function retryCurrentPlayback({ auto = false, resetPosition = false, resumePosition = null } = {}) {
  const current = state.current;
  if (!current) return null;
  const ticket = findTicket(current.ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === current.slotNo);
  if (!ticket || !slot) return null;

  const cachedFile = isUsableFile(slot.file) ? slot.file : findUsableCacheFile(slot.videoId);
  if (cachedFile) slot.file = cachedFile;

  const basePos = Math.max(
    0,
    Number(current.position) || 0,
    resumePosition !== null && Number.isFinite(Number(resumePosition)) ? Number(resumePosition) : 0,
  );
  const resumePos =
    !resetPosition && (auto || Boolean(current.playbackError)) && basePos > 4
      ? Math.max(0, Math.floor(basePos - 1))
      : 0;

  current.playbackError = null;
  slot.error = null;
  slot.lastError = null;
  current.retryCount = (Number(current.retryCount) || 0) + 1;
  invalidateVideoStreamCaches(slot.videoId);

  if (current.source === "file" && slot.videoId && VIDEO_ID_RE.test(slot.videoId)) {
    current.source = "stream";
    current.forceProgressive = auto ? true : (slot.streamProtocol === "progressive");
    current.triedFile = true;
  } else if (
    current.source === "stream" &&
    !current.forceProgressive &&
    slot.streamProtocol !== "progressive"
  ) {
    current.forceProgressive = true;
  } else if (current.source === "stream" && !current.triedFile && isUsableFile(slot.file)) {
    current.source = "file";
    current.triedFile = true;
    touchCacheFile(slot.file);
  } else if (
    !auto &&
    current.source === "stream" &&
    current.forceProgressive &&
    slot.streamProtocol !== "progressive"
  ) {
    current.forceProgressive = false;
  } else {
    current.source = isUsableFile(slot.file) && !slot.videoId ? "file" : "stream";
    current.forceProgressive = true;
  }

  const startedAt = nowIso();
  slot.startedAt = startedAt;
  current.startedAt = startedAt;
  current.position = resumePos;
  current.positionAt = null;
  current.paused = false;
  current.seekId = (Number(current.seekId) || 0) + 1;
  current.displayPlaying = false;
  current.displayBlocked = false;
  if (current.source === "stream" && slot.videoId) {
    cancelDownload(slot.videoId);
    streamResolveQuietUntil = Date.now() + STREAM_START_RESOLVE_GRACE_MS;
  } else {
    streamResolveQuietUntil = 0;
  }
  logEvent(auto ? "slot.playback_auto_retry" : "slot.playback_retry", {
    ticketId: ticket.id,
    number: ticket.number,
    slotNo: slot.slotNo,
    title: slot.title,
    attempt: current.retryCount,
    mode: current.source,
    progressive: Boolean(current.forceProgressive),
    resumePos,
  });
  saveState();
  broadcast();
  applyBackgroundCachePolicy();
  return { current: currentView(), playback: playbackView() };
}

function isPrematureTrackEnd(current, slot, reportedPos, observedDuration = 0) {
  if (!current || current.source !== "stream") return { premature: false };
  const slotDur = Number(slot?.duration) || 0;
  const obsDur = Number(observedDuration) || 0;
  const effectiveDuration =
    obsDur > 0 && slotDur > 0 ? Math.min(slotDur, obsDur) : (obsDur || slotDur);
  if (effectiveDuration < 30) return { premature: false };
  const pos = Math.max(0, Number(reportedPos) || 0, Number(current.position) || 0);
  const margin = Math.max(15, Math.min(25, effectiveDuration * 0.12));
  if (pos < effectiveDuration - margin) {
    return { premature: true, pos, duration: effectiveDuration };
  }
  return { premature: false };
}

function handlePlaybackFailure(rawMessage, opts = {}) {
  const current = state.current;
  if (!current) return { autoRetried: false, held: false };
  const slot = currentSlot();
  const ticket = findTicket(current.ticketId);
  if (slot) {
    const canSwitchHlsToProg =
      current.source === "stream" &&
      !current.forceProgressive &&
      slot.streamProtocol !== "progressive";
    const canSwitchStreamToFile =
      current.source === "stream" && !current.triedFile && isUsableFile(slot.file);
    const canSwitchFileToStream =
      current.source === "file" && Boolean(slot.videoId && VIDEO_ID_RE.test(slot.videoId));
    if (
      (Number(current.retryCount) || 0) < 1 &&
      (canSwitchHlsToProg || canSwitchStreamToFile || canSwitchFileToStream)
    ) {
      const retried = retryCurrentPlayback({
        auto: true,
        resumePosition: opts.position !== undefined ? opts.position : null,
      });
      if (retried) {
        errorReporter.reportError(
          opts.tag || "playback.auto_retry",
          new Error(String(rawMessage || "Auto-retry pemutaran")),
          {
            ticket: ticket?.number,
            table: ticket?.label,
            videoId: slot?.videoId,
            title: slot?.title,
            pos: Math.round(Number(opts.position ?? current.position) || 0),
            mode: current.source,
            player: activePlayerMode,
          },
        );
        return { autoRetried: true, ...retried };
      }
    }
  }
  const message = friendlyYtError(rawMessage).slice(0, 320) || "Video gagal diputar.";
  if (current.playbackError === message) {
    return { autoRetried: false, held: true, duplicate: true };
  }
  current.playbackError = message;
  current.paused = true;
  current.displayPlaying = false;
  if (slot) {
    slot.error = message;
    slot.lastError = message;
    if (slot.videoId) clearHlsSegmentVideoCache(slot.videoId);
  }
  logEvent("slot.failed_playback", {
    ticketId: current.ticketId,
    number: ticket?.number,
    slotNo: current.slotNo,
    title: slot?.title,
    error: message,
  });
  errorReporter.reportError("playback.failed", new Error(message), {
    ticket: ticket?.number,
    table: ticket?.label,
    videoId: slot?.videoId,
    title: slot?.title,
    raw: String(rawMessage || "").slice(0, 120),
    retryCount: current.retryCount,
    player: activePlayerMode,
  });
  saveState();
  broadcast();
  return { autoRetried: false, held: true };
}

function finishCurrent(nextStatus, message = "", { log = true } = {}) {
  const current = state.current;
  if (!current) return null;
  const ticket = findTicket(current.ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === current.slotNo);
  state.current = null;
  prewarmedNextSlotKey = "";
  prewarmedNextManifestKey = "";
  streamResolveQuietUntil = 0;
  pauseCacheAllowedAt = 0;
  standbyHlsQuietUntil = 0;
  notePlaybackStopped();
  if (displayClients.size === 0) lastDisplaySeen = 0;
  lastDisplayPlayingAt = 0;
  if (slot?.videoId) cleanupFinishedHlsCache(slot.videoId);
  if (!ticket || !slot) return null;
  removeQueuedSlotCacheDownload(ticket.id, slot.slotNo);

  slot.status = nextStatus;
  slot.endedAt = nowIso();
  if (message) slot.error = message;

  const remaining = ticket.slots.some(
    (item) =>
      ["ready", "preparing"].includes(item.status) ||
      Boolean(item.pending) ||
      (item.status === "failed" && !item.endedAt),
  );
  ticket.status = remaining ? "waiting" : "done";
  if (!remaining) ticket.finishedAt = nowIso();

  if (log) {
    logEvent(`slot.${nextStatus}`, {
      ticketId: ticket.id,
      number: ticket.number,
      slotNo: slot.slotNo,
      title: slot.title,
      message: message || undefined,
    });
  }
  pruneFinishedTickets();
  pruneCache();
  saveState();
  broadcast();
  pumpDeferredSlotPreparations();
  return ticket;
}

function parkCurrentPlaybackToReady() {
  const current = state.current;
  if (!current) return null;
  const ticket = findTicket(current.ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === current.slotNo);
  state.current = null;
  prewarmedNextSlotKey = "";
  prewarmedNextManifestKey = "";
  streamResolveQuietUntil = 0;
  pauseCacheAllowedAt = 0;
  standbyHlsQuietUntil = 0;
  notePlaybackStopped();
  if (displayClients.size === 0) lastDisplaySeen = 0;
  lastDisplayPlayingAt = 0;
  lastStageTicketId = null;
  if (!ticket || !slot) return null;
  slot.status = "ready";
  slot.startedAt = null;
  slot.endedAt = null;
  slot.introCompleted = false;
  slot.error = null;
  ticket.status = "waiting";
  return { ticket, slot };
}

function placeTicketAtStageOrFront(ticket, { forceInterrupt = false } = {}) {
  let ordered = activeTicketsInQueueOrder().filter((item) => item.id !== ticket.id);
  clearDeferredMarker(ticket);

  if (state.intro) {
    const introTicketId = state.intro.ticketId;
    cancelIntroToWaiting();
    lastStageTicketId = null;
    ordered.unshift(ticket);
    reindexActiveQueueOrders(ordered);
    return {
      mode: "stage",
      displacedTicketId: introTicketId !== ticket.id ? introTicketId : null,
      parkedNumber: null,
      delayMs: 150,
    };
  }

  if (state.current) {
    const curTicketId = state.current.ticketId;
    if (curTicketId === ticket.id) {
      if (forceInterrupt) {
        parkCurrentPlaybackToReady();
        ordered.unshift(ticket);
        reindexActiveQueueOrders(ordered);
        return { mode: "stage", displacedTicketId: ticket.id, parkedNumber: null, delayMs: 250 };
      }
      ordered.unshift(ticket);
      reindexActiveQueueOrders(ordered);
      return { mode: "active", displacedTicketId: null, parkedNumber: null, delayMs: null };
    }
    if (forceInterrupt) {
      const parked = parkCurrentPlaybackToReady();
      ordered = ordered.filter((item) => item.id !== curTicketId);
      if (parked?.ticket) ordered.unshift(parked.ticket);
      ordered.unshift(ticket);
      reindexActiveQueueOrders(ordered);
      return {
        mode: "stage",
        displacedTicketId: curTicketId,
        parkedNumber: parked?.ticket?.number || null,
        delayMs: 250,
      };
    }
    const curIdx = ordered.findIndex((item) => item.id === curTicketId);
    ordered.splice(curIdx >= 0 ? curIdx + 1 : 0, 0, ticket);
    reindexActiveQueueOrders(ordered);
    return { mode: "next", displacedTicketId: null, parkedNumber: null, delayMs: null };
  }

  ordered.unshift(ticket);
  reindexActiveQueueOrders(ordered);
  return { mode: "stage", displacedTicketId: null, parkedNumber: null, delayMs: 0 };
}

function endTicketAs(status, reason) {
  const current = state.current;
  const ticket = current ? findTicket(current.ticketId) : null;
  const currentSlotRef = current
    ? ticket?.slots.find((item) => item.slotNo === current.slotNo)
    : null;
  state.current = null;
  prewarmedNextSlotKey = "";
  prewarmedNextManifestKey = "";
  streamResolveQuietUntil = 0;
  pauseCacheAllowedAt = 0;
  standbyHlsQuietUntil = 0;
  notePlaybackStopped();
  if (displayClients.size === 0) lastDisplaySeen = 0;
  lastDisplayPlayingAt = 0;
  if (currentSlotRef?.videoId) cleanupFinishedHlsCache(currentSlotRef.videoId);
  if (!ticket || !currentSlotRef) return null;
  removeQueuedSlotCacheDownload(ticket.id, currentSlotRef.slotNo);

  for (const slot of ticket.slots) {
    slot.prepareToken = null;
    slot.streamDeferred = false;
    if (["ready", "playing", "preparing", "failed"].includes(slot.status)) {
      slot.status = "skipped";
    }
    slot.pending = null;
  }
  ticket.status = status;
  ticket.finishedAt = nowIso();
  ticket.note = reason || null;
  logEvent(`ticket.${status}`, {
    ticketId: ticket.id,
    number: ticket.number,
    reason: reason || undefined,
  });
  pruneFinishedTickets();
  pruneCache();
  saveState();
  broadcast();
  pumpDeferredSlotPreparations();
  return ticket;
}

const STATIC_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".woff2": "font/woff2",
};

function sendJson(response, status, data) {
  const payload = JSON.stringify(data);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store",
  });
  response.end(payload);
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function readJsonBody(request, limitBytes = 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > limitBytes) {
      throw new HttpError(413, "Payload terlalu besar.");
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw new HttpError(400, "Format JSON tidak valid.");
  }
}

async function readRawBody(request, limitBytes) {
  const declared = Number(request.headers["content-length"]);
  if (Number.isFinite(declared) && declared > limitBytes) {
    throw new HttpError(413, "Ukuran file maksimal 15 MB.");
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of request) {
    total += chunk.length;
    if (total > limitBytes) {
      throw new HttpError(413, "Ukuran file maksimal 15 MB.");
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, total);
}

function pipeFileStream(readStream, request, response) {
  let done = false;
  const cleanup = () => {
    if (done) return;
    done = true;
    request.removeListener("aborted", onClose);
    response.removeListener("close", onClose);
    response.removeListener("finish", cleanup);
  };
  const onClose = () => {
    cleanup();
    if (!readStream.destroyed) readStream.destroy();
  };
  readStream.on("error", () => {
    cleanup();
    if (!response.destroyed && !response.writableEnded) response.destroy();
  });
  request.on("aborted", onClose);
  response.on("close", onClose);
  response.on("finish", cleanup);
  readStream.pipe(response);
}

function sendStaticFile(request, response, filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
  } catch {
    return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  const cacheControl = ext === ".woff2"
    ? "public, max-age=31536000, immutable"
    : [".png", ".jpg", ".webp", ".svg"].includes(ext)
      ? "public, max-age=86400"
      : "no-cache";
  response.writeHead(200, {
    "Content-Type": STATIC_TYPES[ext] || "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": cacheControl,
  });
  if (request.method === "HEAD") {
    response.end();
    return true;
  }
  pipeFileStream(fs.createReadStream(filePath), request, response);
  return true;
}

function servePublic(request, response, pathname) {
  if (pathname === "/" || pathname === "/index.html") {
    return sendStaticFile(request, response, path.join(PUBLIC_DIR, "index.html"));
  }
  if (pathname === "/display") {
    return sendStaticFile(request, response, path.join(PUBLIC_DIR, "display.html"));
  }
  if (pathname === "/pilih") {
    return sendStaticFile(request, response, path.join(PUBLIC_DIR, "pilih.html"));
  }
  if (pathname === "/antrian" || pathname === "/antrian/") {
    return sendStaticFile(request, response, path.join(PUBLIC_DIR, "antrian.html"));
  }
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return false;
  }
  const rel = decoded.replace(/^\/+/, "");
  if (!rel) return false;
  const publicRoot = path.resolve(PUBLIC_DIR) + path.sep;
  const resolved = path.resolve(PUBLIC_DIR, rel);
  if (!resolved.startsWith(publicRoot)) return false;
  return sendStaticFile(request, response, resolved);
}

function streamLocalFileRange(request, response, file) {
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    response.writeHead(404);
    return response.end();
  }

  const commonHeaders = {
    "Accept-Ranges": "bytes",
    "Content-Type": mediaType(file),
    "Cache-Control": "no-store",
  };

  const range = request.headers.range;
  if (!range) {
    response.writeHead(200, {
      ...commonHeaders,
      "Content-Length": stat.size,
    });
    if (request.method === "HEAD") return response.end();
    pipeFileStream(fs.createReadStream(file), request, response);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) {
    response.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
    return response.end();
  }

  let start;
  let end;
  if (!match[1] && match[2]) {
    const suffix = Number(match[2]);
    start = Math.max(0, stat.size - suffix);
    end = stat.size - 1;
  } else {
    start = match[1] ? Number(match[1]) : 0;
    end = match[2] ? Number(match[2]) : stat.size - 1;
  }

  if (
    Number.isNaN(start) ||
    Number.isNaN(end) ||
    start > end ||
    start >= stat.size
  ) {
    response.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
    return response.end();
  }

  end = Math.min(end, stat.size - 1);
  response.writeHead(206, {
    ...commonHeaders,
    "Content-Range": `bytes ${start}-${end}/${stat.size}`,
    "Content-Length": end - start + 1,
  });
  if (request.method === "HEAD") return response.end();
  pipeFileStream(fs.createReadStream(file, { start, end }), request, response);
}

const BGM_INITIAL_CHUNK_BYTES = 512 * 1024;
const BGM_STREAM_CHUNK_BYTES = 1024 * 1024;

function parseGoogleVideoChunkRange(targetUrl, rangeHeader) {
  if (!targetUrl || !rangeHeader) return null;
  let u;
  try {
    u = new URL(targetUrl);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host !== "googlevideo.com" && !host.endsWith(".googlevideo.com")) return null;
  const total = Number(u.searchParams.get("clen"));
  if (!Number.isInteger(total) || total <= 0) return null;

  const match = String(rangeHeader).trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (match[1] === "" && match[2] === "")) {
    return { invalid: true, total };
  }
  let start;
  let reqEnd;
  if (match[1] === "") {
    const suffix = Number(match[2]);
    if (!Number.isFinite(suffix) || suffix <= 0) return { invalid: true, total };
    start = Math.max(0, total - suffix);
    reqEnd = total - 1;
  } else {
    start = Number(match[1]);
    reqEnd = match[2] === "" ? total - 1 : Math.min(total - 1, Number(match[2]));
  }
  if (!Number.isFinite(start) || !Number.isFinite(reqEnd) || start < 0 || start > reqEnd || start >= total) {
    return { invalid: true, total };
  }

  const maxChunk = start === 0 ? BGM_INITIAL_CHUNK_BYTES : BGM_STREAM_CHUNK_BYTES;
  const end = Math.min(reqEnd, total - 1, start + maxChunk - 1);
  u.searchParams.set("range", `${start}-${end}`);
  return { upstreamUrl: u.toString(), start, end, total };
}

async function proxyRemoteMediaStream(request, response, {
  videoId,
  allowAudioOnly = false,
  profile = "",
  fallbackFile = "",
  forceRefresh = false,
  errorMessage = "Aliran lagu tidak tersedia.",
}) {
  const controller = new AbortController();
  let usedFallback = false;
  let clientClosed = false;
  let hdrTimedOut = false;
  let activeNodeStream = null;
  let listenersCleaned = false;
  const cleanupListeners = () => {
    if (listenersCleaned) return;
    listenersCleaned = true;
    request.removeListener("aborted", abortUpstream);
    response.removeListener("close", abortUpstream);
  };
  const abortUpstream = () => {
    clientClosed = true;
    cleanupListeners();
    if (!response.writableEnded && !controller.signal.aborted) controller.abort();
    if (activeNodeStream && !activeNodeStream.destroyed) activeNodeStream.destroy();
  };
  request.on("aborted", abortUpstream);
  response.on("close", abortUpstream);

  const useFallback = () => {
    if (
      usedFallback ||
      !fallbackFile ||
      response.headersSent ||
      response.destroyed ||
      response.writableEnded
    ) {
      return false;
    }
    usedFallback = true;
    cleanupListeners();
    if (!controller.signal.aborted) controller.abort();
    touchCacheFile(fallbackFile);
    streamLocalFileRange(request, response, fallbackFile);
    return true;
  };

  const fetchUpstream = async (targetUrl) => {
    const chunk =
      profile === "bgm" && request.method !== "HEAD" && request.headers.range
        ? parseGoogleVideoChunkRange(targetUrl, request.headers.range)
        : null;
    if (chunk?.invalid) {
      return { invalidRange: true, total: chunk.total };
    }
    const headers = {
      "User-Agent": INNERTUBE_HEADERS["User-Agent"],
    };
    if (!chunk && request.headers.range) headers.Range = request.headers.range;
    hdrTimedOut = false;
    const hdrTimeout = setTimeout(() => {
      hdrTimedOut = true;
      if (!controller.signal.aborted) controller.abort();
    }, 15_000);
    try {
      const res = await fetchUpstreamWithWarmup(chunk ? chunk.upstreamUrl : targetUrl, {
        method: request.method === "HEAD" ? "HEAD" : "GET",
        headers,
        signal: controller.signal,
        maxRetries: profile === "bgm" && chunk ? 1 : 4,
      });
      return { upstream: res, chunk };
    } finally {
      clearTimeout(hdrTimeout);
    }
  };

  const cancelBody = async (upstream) => {
    try {
      await upstream?.body?.cancel();
    } catch {
      // Abaikan body yang sudah tertutup.
    }
  };

  const failResponse = (detail) => {
    if (useFallback()) return;
    if (!clientClosed && profile !== "preview") {
      errorReporter.reportError("stream.proxy", new Error(detail || errorMessage), {
        videoId,
        profile: profile || "main",
      });
    }
    if (response.destroyed || response.writableEnded) return;
    if (!response.headersSent) {
      sendJson(response, 502, { error: detail || errorMessage });
    } else {
      response.destroy();
    }
  };

  const isActivePriority = profile !== "preview" && Boolean(state.current && currentSlot()?.videoId === videoId);

  try {
    let fetched;
    try {
      const mode = profile || (allowAudioOnly ? "preview" : "main");
      const streamUrl = await resolveRemoteStreamUrl(videoId, {
        forceRefresh,
        allowAudioOnly,
        profile,
        priority: isActivePriority,
      });
      const firstClient = streamUrlCache.get(streamCacheKey(videoId, mode))?.client || "";
      fetched = await fetchUpstream(streamUrl);
      if (fetched.upstream && (fetched.upstream.status === 403 || fetched.upstream.status === 410)) {
        await cancelBody(fetched.upstream);
        const refreshedUrl = await resolveRemoteStreamUrl(videoId, {
          forceRefresh: true,
          allowAudioOnly,
          profile,
          priority: isActivePriority,
          excludeClients: firstClient ? [firstClient] : [],
        });
        fetched = await fetchUpstream(refreshedUrl);
      }
      const rangeHeader = String(request.headers.range || "").trim();
      const canFallbackToPreview = !rangeHeader || /^bytes=0-/i.test(rangeHeader);
      if (
        profile === "bgm" &&
        canFallbackToPreview &&
        fetched.upstream &&
        (fetched.upstream.status === 403 || fetched.upstream.status === 410)
      ) {
        await cancelBody(fetched.upstream);
        const fallbackUrl = await resolveRemoteStreamUrl(videoId, {
          forceRefresh: true,
          profile: "preview",
          priority: isActivePriority,
        });
        fetched = await fetchUpstream(fallbackUrl);
      }
    } catch (error) {
      if (clientClosed) return;
      failResponse(
        hdrTimedOut
          ? "Waktu muat aliran video habis (timeout)."
          : (cleanError(error) || errorMessage),
      );
      return;
    }

    if (fetched.invalidRange) {
      cleanupListeners();
      response.writeHead(416, { "Content-Range": `bytes */${fetched.total}` });
      return response.end();
    }

    const upstream = fetched.upstream;
    const activeChunk = fetched.chunk || null;

    if (!upstream.ok && upstream.status !== 206) {
      await cancelBody(upstream);
      failResponse(errorMessage);
      return;
    }

    let statusCode = upstream.status;
    let resHeaders;
    if (activeChunk) {
      const upstreamLen = Number(upstream.headers.get("content-length"));
      const hasLen = Number.isFinite(upstreamLen) && upstreamLen > 0;
      const effectiveEnd = hasLen
        ? Math.min(activeChunk.total - 1, activeChunk.start + upstreamLen - 1)
        : activeChunk.end;
      statusCode = 206;
      resHeaders = {
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${activeChunk.start}-${effectiveEnd}/${activeChunk.total}`,
        "Content-Length": String(hasLen ? upstreamLen : activeChunk.end - activeChunk.start + 1),
        "Content-Type": upstream.headers.get("content-type") || "audio/mp4",
        "Cache-Control": "no-store",
      };
    } else {
      resHeaders = {
        "Accept-Ranges": upstream.headers.get("accept-ranges") || "bytes",
        "Content-Type":
          upstream.headers.get("content-type") || (profile === "bgm" ? "audio/mp4" : "video/mp4"),
        "Cache-Control": "no-store",
      };
      const contentLength = upstream.headers.get("content-length");
      if (contentLength) resHeaders["Content-Length"] = contentLength;
      const contentRange = upstream.headers.get("content-range");
      if (contentRange) resHeaders["Content-Range"] = contentRange;
    }

    response.writeHead(statusCode, resHeaders);
    if (request.method === "HEAD" || !upstream.body) {
      cleanupListeners();
      return response.end();
    }

    const nodeStream = Readable.fromWeb(upstream.body);
    activeNodeStream = nodeStream;
    nodeStream.on("end", cleanupListeners);
    nodeStream.on("close", cleanupListeners);
    nodeStream.on("error", () => {
      cleanupListeners();
      if (!response.destroyed) response.destroy();
    });
    nodeStream.pipe(response);
  } catch (error) {
    cleanupListeners();
    if (clientClosed) return;
    failResponse(
      hdrTimedOut
        ? "Waktu muat aliran video habis (timeout)."
        : (cleanError(error) || errorMessage),
    );
  }
}

function findMediaSlot(ticketId, slotNo) {
  const ticket = findTicket(ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === Number(slotNo));
  if (!slot || slot.status === "removed") return null;
  return slot;
}

async function serveHlsManifest(request, response, ticketId, slotNo, expectedVideoId) {
  const slot = findMediaSlot(ticketId, slotNo);
  if (!slot) {
    return sendJson(response, 404, { error: "Lagu tidak ditemukan di antrian." });
  }
  const videoId = slot.videoId;
  if (!videoId || !VIDEO_ID_RE.test(videoId)) {
    return sendJson(response, 404, { error: "Lagu belum siap diputar." });
  }
  if (expectedVideoId && expectedVideoId !== videoId) {
    return sendJson(response, 404, { error: "Aliran lagu tidak cocok." });
  }
  noteStandbyHlsActivity(ticketId, slot.slotNo, 8000);

  let data;
  const introSlot = state.intro ? findSlot(state.intro.ticketId, state.intro.slotNo) : null;
  const isActivePlayback = Boolean(
    (state.current && currentSlot()?.videoId === videoId) ||
    (introSlot?.videoId === videoId),
  );
  try {
    data = await loadHlsPlaylistData(videoId, { priority: isActivePlayback });
  } catch (error) {
    if (isActivePlayback) {
      errorReporter.reportError("stream.hls_manifest", error, {
        videoId,
        ticketId,
        slotNo: slot.slotNo,
      });
    }
    if (!response.headersSent) {
      sendJson(response, 502, {
        error: cleanError(error) || "Playlist streaming tidak tersedia.",
      });
    }
    return;
  }

  pruneHlsSessions();
  const sessionId = crypto.randomBytes(12).toString("base64url");
  const session = {
    ticketId,
    slotNo: slot.slotNo,
    videoId,
    manifestUrl: data.manifestUrl,
    segments: data.segments,
    at: Date.now(),
  };
  hlsSessions.set(sessionId, session);
  prefetchHlsRange(session, 0, HLS_SEG_PREFETCH_AHEAD);

  let segmentIndex = 0;
  const playlist = data.lines
    .map((line) => {
      if (line.startsWith("#")) return line;
      const index = segmentIndex;
      segmentIndex += 1;
      return `seg/${sessionId}/${index}.ts`;
    })
    .join("\n");

  response.writeHead(200, {
    "Content-Type": "application/vnd.apple.mpegurl",
    "Cache-Control": "no-store",
  });
  if (request.method === "HEAD") return response.end();
  return response.end(playlist);
}

async function serveHlsSegment(request, response, ticketId, slotNo, sessionId, indexRaw) {
  const slot = findMediaSlot(ticketId, slotNo);
  if (!slot) {
    return sendJson(response, 404, { error: "Lagu tidak ditemukan di antrian." });
  }
  const session = hlsSessions.get(sessionId);
  if (
    !session ||
    session.ticketId !== ticketId ||
    session.slotNo !== slot.slotNo ||
    session.videoId !== slot.videoId
  ) {
    return sendJson(response, 404, { error: "Segmen streaming tidak ditemukan." });
  }
  const index = Number(indexRaw);
  if (!Number.isInteger(index) || index < 0 || index >= session.segments.length) {
    return sendJson(response, 404, { error: "Segmen streaming tidak ditemukan." });
  }
  session.at = Date.now();
  noteStandbyHlsActivity(ticketId, slot.slotNo, 6000);

  const entry = fetchHlsSegmentEntry(session, index, { prefetch: false });
  entry.waiters += 1;
  prefetchHlsRange(session, index + 1, HLS_SEG_PREFETCH_AHEAD);
  let closed = false;
  let resolveDisconnect = null;
  const disconnectPromise = new Promise((resolve) => {
    resolveDisconnect = resolve;
  });
  const onDisconnect = () => {
    if (closed) return;
    closed = true;
    entry.waiters = Math.max(0, entry.waiters - 1);
    if (!entry.buffer && !entry.prefetch && entry.waiters <= 0) {
      entry.abort?.();
    }
    resolveDisconnect();
  };
  request.on("aborted", onDisconnect);
  response.on("close", onDisconnect);

  try {
    if (!entry.buffer && entry.promise) {
      await Promise.race([entry.promise, disconnectPromise]);
    }
    if (closed || response.destroyed || response.writableEnded) return;
    if (!entry.buffer) {
      throw new Error("Segmen streaming tidak tersedia.");
    }

    const buf = entry.buffer;
    const total = buf.length;
    const contentType = entry.contentType || "video/mp2t";
    const rangeHeader = request.headers.range;
    if (rangeHeader) {
      const match = String(rangeHeader).match(/^bytes=(\d*)-(\d*)$/);
      if (!match || (match[1] === "" && match[2] === "")) {
        response.writeHead(416, { "Content-Range": `bytes */${total}` });
        return response.end();
      }
      let start = match[1] === "" ? Math.max(0, total - Number(match[2])) : Number(match[1]);
      let end = match[1] === "" || match[2] === "" ? total - 1 : Number(match[2]);
      end = Math.min(total - 1, end);
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= total) {
        response.writeHead(416, { "Content-Range": `bytes */${total}` });
        return response.end();
      }
      const chunk = buf.subarray(start, end + 1);
      response.writeHead(206, {
        "Accept-Ranges": "bytes",
        "Content-Range": `bytes ${start}-${end}/${total}`,
        "Content-Length": String(chunk.length),
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      });
      if (request.method === "HEAD") return response.end();
      return response.end(chunk);
    }

    response.writeHead(200, {
      "Accept-Ranges": "bytes",
      "Content-Length": String(total),
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    });
    if (request.method === "HEAD") return response.end();
    return response.end(buf);
  } catch (error) {
    if (closed) return;
    const isTimeout = error?.name === "AbortError";
    const msg = isTimeout
      ? "Waktu muat segmen streaming habis (timeout)."
      : (cleanError(error) || "Segmen streaming tidak tersedia.");
    if (state.current && currentSlot()?.videoId === slot.videoId) {
      errorReporter.reportError("stream.hls_segment", isTimeout ? new Error(msg) : error, {
        videoId: slot.videoId,
        ticketId,
        slotNo: slot.slotNo,
        index,
      });
    }
    if (!response.headersSent && !response.destroyed) {
      sendJson(response, 502, { error: msg });
    } else if (!response.destroyed) {
      response.destroy();
    }
  } finally {
    if (!closed) entry.waiters = Math.max(0, entry.waiters - 1);
    request.removeListener("aborted", onDisconnect);
    response.removeListener("close", onDisconnect);
  }
}

const refreshedMediaTokens = new Set();

function consumeMediaRefreshToken(videoId, token) {
  if (!videoId || !token) return false;
  const key = `${videoId}:${String(token).slice(0, 64)}`;
  if (refreshedMediaTokens.has(key)) return false;
  refreshedMediaTokens.add(key);
  while (refreshedMediaTokens.size > 32) {
    const oldest = refreshedMediaTokens.keys().next().value;
    refreshedMediaTokens.delete(oldest);
  }
  return true;
}

async function serveMedia(
  request,
  response,
  ticketId,
  slotNo,
  sourceParam,
  { decodeRetry = false, refreshToken = "" } = {},
) {
  const ticket = findTicket(ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === Number(slotNo));
  if (!slot || slot.status === "removed") {
    return sendJson(response, 404, { error: "Lagu tidak ditemukan di antrian." });
  }

  const cacheRoot = path.resolve(CACHE_DIR) + path.sep;
  let localFile = "";
  if (slot.file) {
    const file = path.resolve(slot.file);
    if (file.startsWith(cacheRoot)) localFile = file;
  }
  const usableLocal = isUsableFile(localFile) ? localFile : "";
  const source = sourceParam === "stream" || sourceParam === "file" ? sourceParam : "";

  if (decodeRetry && source === "file" && slot.videoId && VIDEO_ID_RE.test(slot.videoId)) {
    return proxyRemoteMediaStream(request, response, {
      videoId: slot.videoId,
      allowAudioOnly: false,
      fallbackFile: "",
      forceRefresh: consumeMediaRefreshToken(slot.videoId, refreshToken || "decode_retry"),
      errorMessage: "Lagu tidak dapat dialirkan.",
    });
  }
  if (source === "file") {
    if (!usableLocal) return sendJson(response, 404, { error: "File lagu belum siap." });
    touchCacheFile(usableLocal);
    return streamLocalFileRange(request, response, usableLocal);
  }
  if (source !== "stream" && usableLocal && !decodeRetry) {
    touchCacheFile(usableLocal);
    return streamLocalFileRange(request, response, usableLocal);
  }
  if (!slot.videoId || !VIDEO_ID_RE.test(slot.videoId)) {
    if (usableLocal) {
      touchCacheFile(usableLocal);
      return streamLocalFileRange(request, response, usableLocal);
    }
    return sendJson(response, 404, { error: "Lagu belum siap diputar." });
  }

  const shouldForceRefresh = Boolean(
    refreshToken && consumeMediaRefreshToken(slot.videoId, refreshToken),
  );
  return proxyRemoteMediaStream(request, response, {
    videoId: slot.videoId,
    allowAudioOnly: false,
    fallbackFile: decodeRetry ? "" : usableLocal,
    forceRefresh: shouldForceRefresh,
    errorMessage: "Lagu tidak dapat dialirkan.",
  });
}

async function serveBgmMedia(request, response, trackId, { refreshToken = "" } = {}) {
  const track = findBgmTrack(trackId);
  if (!track || !track.videoId || !VIDEO_ID_RE.test(track.videoId)) {
    return sendJson(response, 404, { error: "Musik latar belum siap." });
  }

  if (isUsableBgmFile(track.file)) {
    const cacheRoot = path.resolve(CACHE_DIR) + path.sep;
    const file = path.resolve(track.file);
    if (!file.startsWith(cacheRoot)) {
      response.writeHead(403);
      return response.end();
    }
    touchCacheFile(file);
    return streamLocalFileRange(request, response, file);
  }

  const shouldForceRefresh = Boolean(
    refreshToken && consumeMediaRefreshToken(`bgm:${track.videoId}`, refreshToken),
  );
  return proxyRemoteMediaStream(request, response, {
    videoId: track.videoId,
    profile: "bgm",
    forceRefresh: shouldForceRefresh,
    errorMessage: "Musik latar tidak dapat dialirkan.",
  });
}

async function servePreview(request, response, videoId) {
  if (!VIDEO_ID_RE.test(videoId)) {
    return sendJson(response, 400, { error: "ID lagu tidak valid." });
  }

  let stream;
  try {
    stream = await resolvePreviewStream(videoId);
  } catch (error) {
    if (response.headersSent) return;
    return sendJson(response, 502, { error: cleanError(error) || "Pratinjau lagu gagal dimuat." });
  }

  if (stream.type === "file") {
    return streamLocalFileRange(request, response, stream.filePath);
  }

  return proxyRemoteMediaStream(request, response, {
    videoId,
    allowAudioOnly: true,
    errorMessage: "Pratinjau lagu tidak tersedia.",
  });
}

function currentSlot() {
  if (!state.current) return null;
  return findSlot(state.current.ticketId, state.current.slotNo);
}

function clampPlaybackPosition(value, duration) {
  const position = Number(value);
  if (!Number.isFinite(position)) return null;
  const max = Number.isFinite(duration) && duration > 0 ? duration - 0.5 : position;
  return Math.max(0, Math.min(position, Math.max(0, max)));
}

function seekCurrent(position, { play = false } = {}) {
  const current = state.current;
  if (!current) return null;
  const slot = currentSlot();
  const target = clampPlaybackPosition(position, Number(slot?.duration) || 0);
  if (target === null) return null;
  current.position = target;
  current.positionAt = nowIso();
  current.seekId = (Number(current.seekId) || 0) + 1;
  if (play) current.paused = false;
  broadcastPlayback();
  return playbackView();
}

function closeOpenTableSession(rawLabel) {
  const label = String(rawLabel || "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (!label) {
    return { ok: false, status: 400, code: "invalid", error: "Nama meja wajib diisi." };
  }
  const key = normalizeTableKey(label);
  const curCycle = getTableCycle(label);
  const matching = state.tickets.filter(
    (ticket) =>
      normalizeTableKey(ticket.label) === key &&
      Math.max(1, Math.floor(Number(ticket.recapCycle) || 1)) === curCycle,
  );
  if (!matching.length) {
    return {
      ok: false,
      status: 409,
      code: "empty",
      error: "Belum ada catatan lagu aktif untuk meja ini.",
    };
  }
  if (matching.some((ticket) => ["waiting", "playing"].includes(ticket.status))) {
    return {
      ok: false,
      status: 409,
      code: "active",
      error: `${label} masih punya antrian aktif. Selesaikan atau batalkan tiketnya dulu sebelum tutup meja.`,
    };
  }
  const closedAt = nowIso();
  for (const ticket of matching) {
    ticket.recapCycle = curCycle;
    ticket.recapClosedAt = closedAt;
  }
  state.tableCycles = state.tableCycles && typeof state.tableCycles === "object" ? state.tableCycles : {};
  state.tableCycles[key] = curCycle + 1;
  logEvent("recap.table_closed", {
    label,
    cycle: curCycle,
    closedAt,
    tickets: matching.length,
  });
  return {
    ok: true,
    label,
    closedCycle: curCycle,
    nextCycle: curCycle + 1,
    closedAt,
    tickets: matching.length,
  };
}

async function handleRequest(request, response) {
  const method = request.method || "GET";
  const url = new URL(request.url || "/", `http://${request.headers.host || "localhost"}`);
  const pathname = url.pathname;

  if (method === "GET" && pathname === "/api/auth/status") {
    const session = getSessionFromRequest(request);
    return sendJson(response, 200, authStatusView(session));
  }

  if (method === "POST" && pathname === "/api/license/activate") {
    const body = await readJsonBody(request);
    try {
      saveLicenseCode(body?.code);
      const session = getSessionFromRequest(request);
      return sendJson(response, 200, { ok: true, status: authStatusView(session) });
    } catch (error) {
      return sendJson(response, 400, { error: cleanError(error) });
    }
  }

  if (method === "POST" && pathname === "/api/auth/login") {
    const lic = getLicenseStatus();
    if (!lic.valid) {
      return sendJson(response, 402, {
        error: lic.error || "Perangkat belum diaktivasi.",
        code: "LICENSE_REQUIRED",
      });
    }

    const ip = getClientIp(request);
    const rate = checkLoginRateLimit(ip);
    if (rate.limited) {
      return sendJson(response, 429, {
        error: `Terlalu banyak percobaan salah. Tunggu ${rate.waitSec} detik.`,
      });
    }

    const body = await readJsonBody(request);
    if (!verifyAccessCode(body?.code)) {
      recordLoginFailure(ip);
      return sendJson(response, 401, {
        error: "Kode akses salah atau sudah pernah dipakai.",
        code: "INVALID_CODE",
      });
    }

    clearLoginFailures(ip);
    const role = body?.role === "display" ? "display" : body?.role === "customer" ? "customer" : "operator";
    const ttlMs = role === "display" ? DISPLAY_SESSION_MS : OPERATOR_SESSION_MS;
    const token = crypto.randomBytes(32).toString("base64url");
    const session = {
      hash: hashToken(token),
      role,
      label: String(body?.label || (role === "display" ? "Layar TV" : role === "customer" ? "Pelanggan" : "Operator")).slice(0, 60),
      createdAt: nowIso(),
      expiresAt: Date.now() + ttlMs,
    };
    authSessions.set(session.hash, session);
    saveAuthSessions();
    setSessionCookie(response, token, Math.round(ttlMs / 1000));
    rotateAccessCode(`dipakai ${role}`);
    return sendJson(response, 200, { ok: true, status: authStatusView(session) });
  }

  if (method === "POST" && pathname === "/api/auth/logout") {
    const session = getSessionFromRequest(request);
    if (session) {
      authSessions.delete(session.hash);
      saveAuthSessions();
      for (const client of clients) {
        if (clientSessions.get(client)?.hash === session.hash) {
          dropSseClient(client);
          try {
            client.end();
          } catch {
            // Abaikan error saat menutup koneksi SSE keluar.
          }
        }
      }
      broadcastAuthUpdated();
    }
    clearSessionCookie(response);
    return sendJson(response, 200, { ok: true });
  }

  if (method === "GET" && (pathname === "/api/public/queue" || pathname === "/api/public/events")) {
    const lic = getLicenseStatus();
    if (!lic.valid) {
      return sendJson(response, 402, {
        error: lic.error || "Perangkat belum diaktivasi.",
        code: "LICENSE_REQUIRED",
      });
    }
    if (pathname === "/api/public/queue") {
      return sendJson(response, 200, publicQueueView());
    }
    if (publicQueueClients.size >= MAX_PUBLIC_QUEUE_CLIENTS) {
      return sendJson(response, 503, { error: "Terlalu banyak perangkat memantau antrian." });
    }
    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    response.write(`data: ${JSON.stringify(publicQueueView())}\n\n`);
    publicQueueClients.add(response);

    const heartbeat = setInterval(() => {
      if (!safeWritePublicSse(response, ": ping\n\n")) {
        clearInterval(heartbeat);
      }
    }, 25000);
    heartbeat.unref?.();

    const cleanup = () => {
      clearInterval(heartbeat);
      dropPublicQueueClient(response);
    };
    request.on("close", cleanup);
    response.on("close", cleanup);
    return;
  }

  let currentSession = null;
  if (
    pathname.startsWith("/api/") ||
    pathname.startsWith("/media/") ||
    pathname.startsWith("/bgm/media/") ||
    pathname.startsWith("/hls/")
  ) {
    const lic = getLicenseStatus();
    if (!lic.valid) {
      return sendJson(response, 402, {
        error: lic.error || "Perangkat belum diaktivasi.",
        code: "LICENSE_REQUIRED",
      });
    }

    currentSession = getSessionFromRequest(request);
    if (!currentSession) {
      clearSessionCookie(response);
      return sendJson(response, 401, {
        error: "Masukkan kode akses terlebih dahulu.",
        code: "AUTH_REQUIRED",
      });
    }

    const isDisplayAllowed =
      (method === "GET" && pathname === "/api/events" && url.searchParams.get("role") === "display") ||
      ((method === "GET" || method === "HEAD") && (pathname.startsWith("/media/") || pathname.startsWith("/bgm/media/") || pathname.startsWith("/hls/"))) ||
      (method === "POST" && ["/api/play/progress", "/api/play/ended", "/api/play/error", "/api/bgm/next", "/api/bgm/progress", "/api/display/status"].includes(pathname));

    const isCustomerAllowed =
      currentSession.role === "customer" &&
      ((method === "GET" && ["/api/state", "/api/search", "/api/suggest", "/api/config"].includes(pathname)) ||
        (method === "GET" && /^\/api\/preview\/[A-Za-z0-9_-]{11}$/.test(pathname)) ||
        (method === "GET" && pathname === "/api/events" && url.searchParams.get("role") === "customer") ||
        (method === "POST" && pathname === "/api/prewarm") ||
        (method === "POST" && pathname === "/api/tickets") ||
        (method === "POST" && /^\/api\/tickets\/[^/]+\/slots\/[^/]+\/replace$/.test(pathname)));

    if (!isDisplayAllowed && !isCustomerAllowed && currentSession.role !== "operator") {
      return sendJson(response, 403, {
        error: "Akses ini hanya untuk perangkat Operator.",
        code: "FORBIDDEN",
      });
    }
  }

  if (method === "POST" && pathname === "/api/auth/rotate") {
    rotateAccessCode("manual operator");
    return sendJson(response, 200, {
      ok: true,
      nextCode: currentAccessCode,
      activeSessions: authSessions.size,
    });
  }

  if (method === "POST" && pathname === "/api/auth/revoke-all") {
    const body = await readJsonBody(request);
    const keepCurrent = body?.keepCurrent !== false;
    const removedHashes = new Set();
    for (const hash of authSessions.keys()) {
      if (keepCurrent && currentSession && hash === currentSession.hash) continue;
      removedHashes.add(hash);
      authSessions.delete(hash);
    }
    saveAuthSessions();
    for (const client of clients) {
      if (removedHashes.has(clientSessions.get(client)?.hash)) {
        dropSseClient(client);
        try {
          client.end();
        } catch {
          // Abaikan error penutupan klien yang dicabut.
        }
      }
    }
    rotateAccessCode("sesi direset");
    return sendJson(response, 200, {
      ok: true,
      nextCode: currentAccessCode,
      activeSessions: authSessions.size,
    });
  }

  if (method === "GET" && pathname === "/api/config") {
    return sendJson(response, 200, { tables: getTables(), settings: settingsView() });
  }

  if (method === "GET" && pathname === "/api/state") {
    return sendJson(response, 200, publicState());
  }

  if (method === "GET" && pathname === "/api/search") {
    const query = String(url.searchParams.get("q") || "").trim();
    if (query.length < 2) {
      return sendJson(response, 400, { error: "Kata kunci minimal 2 karakter." });
    }
    const karaoke = ["1", "true"].includes(url.searchParams.get("karaoke"));
    const isBgm = ["1", "true"].includes(url.searchParams.get("bgm"));
    const maxSeconds = isBgm ? BGM_MAX_SECONDS : getMaxSongSeconds();
    try {
      const result = await searchYouTube(query, url.searchParams.get("pitch"), {
        karaoke: isBgm ? false : karaoke,
        maxSeconds,
      });
      return sendJson(response, 200, result);
    } catch (error) {
      errorReporter.reportError("search.failed", error, { query: query.slice(0, 60) });
      return sendJson(response, 502, { error: cleanError(error) });
    }
  }

  if (method === "GET" && pathname === "/api/suggest") {
    const query = String(url.searchParams.get("q") || "").trim();
    if (query.length < 2) {
      return sendJson(response, 200, { query, suggestions: [] });
    }
    const suggestions = await fetchSuggestions(query);
    return sendJson(response, 200, { query, suggestions });
  }

  const previewMatch =
    (method === "GET" || method === "HEAD") && pathname.match(/^\/api\/preview\/([A-Za-z0-9_-]{11})$/);
  if (previewMatch) {
    return servePreview(request, response, previewMatch[1]);
  }

  if (method === "GET" && pathname === "/api/events") {
    if (clients.size >= MAX_SSE_CLIENTS) {
      return sendJson(response, 503, { error: "Terlalu banyak koneksi aktif." });
    }
    const role = url.searchParams.get("role");
    const displayId = String(url.searchParams.get("id") || "").slice(0, 64);

    response.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    response.write(`data: ${JSON.stringify(publicState())}\n\n`);
    clients.add(response);
    clientSessions.set(response, { hash: currentSession.hash, role: currentSession.role });

    if (role === "display") {
      displayClients.set(response, { id: displayId, connectedAt: Date.now() });
      lastDisplaySeen = Date.now();
      broadcastPlayback();
      broadcastBgm();
      if (!displayAudioBlocked && !state.current && !state.intro) {
        scheduleAdvance(600);
      }
    }

    const heartbeat = setInterval(() => {
      if (!safeWriteSse(response, ": ping\n\n")) {
        clearInterval(heartbeat);
      }
    }, 15_000);

    request.on("close", () => {
      clearInterval(heartbeat);
      const wasDisplay = displayClients.has(response);
      dropSseClient(response);
      if (wasDisplay && displayClients.size === 0) {
        lastDisplaySeen = 0;
        activeDisplayId = null;
        displayAudioBlocked = false;
        if (cancelIntroToWaiting()) {
          saveState();
          broadcast();
        } else {
          broadcastPlayback();
          broadcastBgm();
        }
      }
    });
    return;
  }

  if (method === "POST" && pathname === "/api/prewarm") {
    const body = await readJsonBody(request);
    const videoId = parseYouTubeId(body?.videoId || "");
    if (!videoId) {
      return sendJson(response, 400, { ok: false, error: "ID video tidak valid." });
    }
    const cachedProtocol = getFreshPlayableStreamProtocol(videoId);
    const metaCached = metadataCache.get(videoId);
    const hasFreshMeta = Boolean(metaCached && Date.now() - metaCached.at < METADATA_TTL_MS);
    if (hasFreshMeta && (cachedProtocol || findUsableCacheFile(videoId))) {
      return sendJson(response, 200, { ok: true, skipped: "cached" });
    }
    const now = Date.now();
    if (now - lastSpeculativePrewarmAt < 1500) {
      return sendJson(response, 200, { ok: true, skipped: "cooldown" });
    }
    if (activeSpeculativePrewarmId) {
      return sendJson(response, 200, { ok: true, skipped: "in_flight" });
    }
    if (
      activeYtDlpProcs > 0 ||
      activeStreamResolveCount > 0 ||
      hasPreparingQueueWork() ||
      Boolean(state.intro)
    ) {
      return sendJson(response, 200, { ok: true, skipped: "busy" });
    }
    if (os.freemem() < LOW_FREE_MEM_BYTES) {
      return sendJson(response, 200, { ok: true, skipped: "low_mem" });
    }
    activeSpeculativePrewarmId = videoId;
    lastSpeculativePrewarmAt = now;
    void (async () => {
      try {
        const tasks = [];
        if (!hasFreshMeta) {
          tasks.push(resolveMetadata(videoId).catch(() => null));
        }
        if (
          !getFreshPlayableStreamProtocol(videoId) &&
          !findUsableCacheFile(videoId) &&
          !hasPreparingQueueWork() &&
          !state.intro
        ) {
          tasks.push(resolvePlayableStream(videoId, { urgent: false }).catch(() => null));
        }
        if (tasks.length) await Promise.allSettled(tasks);
      } finally {
        if (activeSpeculativePrewarmId === videoId) activeSpeculativePrewarmId = "";
      }
    })();
    return sendJson(response, 202, { ok: true, started: true });
  }

  if (method === "POST" && pathname === "/api/tickets") {
    const body = await readJsonBody(request);
    const label = String(body?.label || "").trim().replace(/\s+/g, " ").slice(0, 60);
    const rawSongs = Array.isArray(body?.songs) ? body.songs : [];
    if (rawSongs.length < 1 || rawSongs.length > 2) {
      return sendJson(response, 400, { error: "Isi 1 atau 2 lagu." });
    }

    const ids = rawSongs.map(parseYouTubeId);
    if (ids.some((id) => !id)) {
      return sendJson(response, 400, { error: "Tautan lagu tidak valid." });
    }

    let separatedPreviousSession = false;
    if (body?.startNewTableSession === true && currentSession?.role === "operator" && label) {
      const closed = closeOpenTableSession(label);
      if (!closed.ok && closed.code === "active") {
        return sendJson(response, 409, { error: closed.error });
      }
      separatedPreviousSession = Boolean(closed.ok);
    }

    const isPriority = body?.priority === true && currentSession?.role === "operator";
    let queueOrder = nextQueueOrder();
    if (isPriority) {
      const waiting = activeTicketsInQueueOrder().filter(
        (item) =>
          item.status === "waiting" &&
          item.id !== state.current?.ticketId &&
          item.id !== state.intro?.ticketId,
      );
      if (waiting.length) {
        const minWaitingOrder = waiting.reduce(
          (min, item) => Math.min(min, queueOrderValue(item)),
          Infinity,
        );
        if (Number.isFinite(minWaitingOrder)) queueOrder = minWaitingOrder - 1;
      }
    }

    const number = state.session.nextNumber++;
    const ticketLabel = label || `Tiket ${String(number).padStart(3, "0")}`;
    const ticket = {
      id: `tk_${crypto.randomUUID().slice(0, 8)}`,
      number,
      queueOrder,
      label: ticketLabel,
      recapCycle: getTableCycle(ticketLabel),
      status: "waiting",
      createdAt: nowIso(),
      slots: ids.map((videoId, index) => {
        const cachedMeta = metadataCache.get(videoId);
        const freshMeta =
          cachedMeta && Date.now() - cachedMeta.at < METADATA_TTL_MS ? cachedMeta : null;
        return {
          id: `sl_${crypto.randomUUID().slice(0, 8)}`,
          slotNo: index + 1,
          videoId,
          url: `https://www.youtube.com/watch?v=${videoId}`,
          title: freshMeta ? freshMeta.title : "Menyiapkan...",
          duration: freshMeta ? freshMeta.duration : 0,
          thumbnail: freshMeta ? freshMeta.thumbnail : "",
          loudnessDb: parseLoudnessDb(freshMeta?.loudnessDb),
          file: null,
          status: "preparing",
          streamDeferred: false,
          introCompleted: false,
          error: null,
          pending: null,
        };
      }),
    };

    state.tickets.push(ticket);
    logEvent("ticket.created", {
      ticketId: ticket.id,
      number: ticket.number,
      label: ticket.label,
      priority: isPriority || undefined,
    });
    saveState();
    broadcast();

    const idleStage =
      !state.current &&
      !state.intro &&
      activeTicketsInQueueOrder()[0]?.id === ticket.id;
    ticket.slots.forEach((slot, index) => {
      if (idleStage) {
        if (index === 0) {
          void prepareNewSlot(ticket.id, slot.slotNo, slot.videoId, { forceStream: true });
        } else {
          void prepareNewSlot(ticket.id, slot.slotNo, slot.videoId, { deferStream: true });
        }
      } else {
        void prepareNewSlot(ticket.id, slot.slotNo, slot.videoId);
      }
    });
    if (idleStage) scheduleAdvance(0);

    return sendJson(response, 201, {
      ticket: ticketView(ticket),
      separatedPreviousSession,
    });
  }

  const replaceMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/slots\/([^/]+)\/replace$/);
  if (replaceMatch) {
    const ticket = findTicket(decodeURIComponent(replaceMatch[1]));
    const slotNo = Number(decodeURIComponent(replaceMatch[2]));
    const slot = ticket?.slots.find((item) => item.slotNo === slotNo);
    if (!ticket || !slot) {
      return sendJson(response, 404, { error: "Tiket atau slot tidak ditemukan." });
    }
    if (["done", "no_show", "void"].includes(ticket.status)) {
      return sendJson(response, 409, { error: "Tiket ini sudah selesai." });
    }
    if (["played", "skipped", "removed"].includes(slot.status)) {
      return sendJson(response, 409, { error: "Lagu ini sudah diputar sampai selesai atau dilewati." });
    }
    if (slot.pending) {
      return sendJson(response, 409, { error: "Slot ini sedang diganti." });
    }
    const isPlayingNow =
      slot.status === "playing" &&
      state.current?.ticketId === ticket.id &&
      state.current.slotNo === slotNo;

    const body = await readJsonBody(request);
    const videoId = parseYouTubeId(body?.url);
    if (!videoId) {
      return sendJson(response, 400, { error: "Tautan lagu tidak valid." });
    }

    if (state.intro?.ticketId === ticket.id && state.intro.slotNo === slotNo) {
      clearIntro();
      if (ticket.status === "playing") ticket.status = "waiting";
    }

    // Batalkan persiapan lagu awal yang masih berjalan; pengganti mengambil alih slot.
    slot.introCompleted = false;
    if (slot.status === "preparing") {
      slot.prepareToken = null;
      slot.streamDeferred = false;
    }
    removeQueuedSlotCacheDownload(ticket.id, slotNo);
    if (slot.videoId && slot.videoId !== videoId) {
      const previousVideoId = slot.videoId;
      if (!hasOtherActiveSlotVideo(previousVideoId, ticket.id, slotNo)) {
        cancelDownload(previousVideoId);
      }
    }

    slot.pending = {
      videoId,
      title: "Menyiapkan...",
      duration: 0,
      thumbnail: "",
      file: null,
      status: "preparing",
      error: null,
      token: crypto.randomUUID(),
    };
    logEvent("slot.replace_requested", {
      ticketId: ticket.id,
      number: ticket.number,
      slotNo,
      playing: isPlayingNow,
    });
    saveState();
    broadcast();
    void prepareReplacement(ticket.id, slotNo, videoId, slot.pending.token);
    return sendJson(response, 200, { ok: true, playing: isPlayingNow });
  }

  const retrySlotMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/slots\/([^/]+)\/retry$/);
  if (retrySlotMatch) {
    const ticket = findTicket(decodeURIComponent(retrySlotMatch[1]));
    const slotNo = Number(decodeURIComponent(retrySlotMatch[2]));
    const slot = ticket?.slots.find((item) => item.slotNo === slotNo && item.status !== "removed");
    if (!ticket || !slot) {
      return sendJson(response, 404, { error: "Tiket atau slot tidak ditemukan." });
    }
    if (!["waiting", "playing"].includes(ticket.status)) {
      return sendJson(response, 409, { error: "Tiket ini sudah selesai." });
    }
    if (slot.pending) {
      return sendJson(response, 409, { error: "Slot ini sedang diganti." });
    }
    if (state.current?.ticketId === ticket.id && state.current.slotNo === slotNo) {
      const result = retryCurrentPlayback();
      if (!result) return sendJson(response, 409, { error: "Lagu tidak ditemukan." });
      return sendJson(response, 200, { ok: true, ...result });
    }
    if (slot.status !== "failed") {
      return sendJson(response, 409, { error: "Hanya lagu yang gagal yang bisa dicoba ulang." });
    }
    if (!slot.videoId || !VIDEO_ID_RE.test(slot.videoId)) {
      return sendJson(response, 400, { error: "ID video lagu tidak valid." });
    }
    invalidateVideoStreamCaches(slot.videoId);
    slot.status = "preparing";
    slot.error = null;
    slot.lastError = null;
    slot.endedAt = null;
    slot.file = null;
    slot.streamProtocol = null;
    slot.streamDeferred = false;
    slot.introCompleted = false;
    slot.prepareToken = null;
    logEvent("slot.retry", {
      ticketId: ticket.id,
      number: ticket.number,
      slotNo,
      title: slot.title,
    });
    saveState();
    broadcast();
    void prepareNewSlot(ticket.id, slot.slotNo, slot.videoId, { forceStream: true });
    return sendJson(response, 200, { ok: true });
  }

  if (method === "POST" && pathname === "/api/play/next") {
    if (state.current) {
      const upcoming = peekNextSlot();
      if (!upcoming) {
        return sendJson(response, 409, {
          error: "Belum ada lagu berikutnya di antrian.",
          current: currentView(),
        });
      }
      if (!upcoming.ready) {
        return sendJson(response, 202, {
          waiting: true,
          message: "Lagu berikutnya masih disiapkan. Tunggu sebentar sebelum lanjut.",
        });
      }
      if (state.current.playbackError) {
        finishCurrent("failed", state.current.playbackError);
      } else {
        finishCurrent("skipped");
      }
      advance();
      return sendJson(response, 200, {
        ok: true,
        advanced: true,
        current: currentView(),
      });
    }
    if (!state.current && !isDisplayReadyForPlayback()) {
      return sendJson(response, 409, { error: displayNotReadyError() });
    }
    advance();
    if (state.current || state.intro) {
      return sendJson(response, 200, { ok: true, intro: introView(), current: currentView() });
    }
    return sendJson(response, 202, {
      waiting: true,
      message: "Belum ada lagu siap. Tunggu proses penyiapan selesai.",
    });
  }

  if (method === "POST" && pathname === "/api/play/start-now") {
    const intro = state.intro;
    if (!intro) {
      return sendJson(response, 409, { error: "Tidak ada hitungan mundur aktif." });
    }
    if (!isDisplayReadyForPlayback()) {
      return sendJson(response, 409, { error: displayNotReadyError() });
    }
    clearIntro();
    const ticket = findTicket(intro.ticketId);
    const slot = ticket?.slots.find((item) => item.slotNo === intro.slotNo);
    if (ticket && slot && ticket.status === "playing" && slot.status === "ready") {
      slot.introCompleted = false;
      startSlot(ticket, slot, { source: resolvePlaybackSource(intro, slot) });
      return sendJson(response, 200, { ok: true, current: currentView() });
    }
    if (ticket && slot && slot.status === "preparing") {
      slot.introCompleted = true;
      if (ticket.status === "playing") ticket.status = "waiting";
      saveState();
      broadcast();
      scheduleAdvance(0);
      return sendJson(response, 202, {
        ok: true,
        waiting: true,
        message: "Menyiapkan aliran lagu, segera diputar otomatis.",
      });
    }
    if (ticket && ticket.status === "playing") {
      ticket.status = "waiting";
      saveState();
      broadcast();
    }
    scheduleAdvance(0);
    return sendJson(response, 200, { ok: true, current: currentView() });
  }

  if (method === "POST" && pathname === "/api/play/progress") {
    const current = state.current;
    if (!current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    const body = await readJsonBody(request);
    const { ticketId, slotNo, position, seekId, playing, blocked, displayId } = body || {};
    if (ticketId !== current.ticketId || Number(slotNo) !== current.slotNo) {
      return sendJson(response, 409, { error: "Lagu sudah berganti." });
    }

    const normalizedDisplayId = displayId ? String(displayId).slice(0, 64) : null;
    if (
      activeDisplayId &&
      normalizedDisplayId &&
      normalizedDisplayId !== activeDisplayId &&
      Date.now() - lastDisplaySeen < 6000 &&
      current.displayPlaying &&
      (!playing || blocked)
    ) {
      return sendJson(response, 200, { ok: true, ignored: true });
    }

    if (normalizedDisplayId) activeDisplayId = normalizedDisplayId;
    lastDisplaySeen = Date.now();

    if (Boolean(playing)) {
      current.displayPlaying = true;
      lastDisplayPlayingAt = Date.now();
    } else if (current.paused || Boolean(blocked) || Date.now() - lastDisplayPlayingAt > 3000) {
      current.displayPlaying = false;
    }
    const nextBlocked = Boolean(blocked);
    const blockedChanged = nextBlocked !== displayAudioBlocked;
    displayAudioBlocked = nextBlocked;
    current.displayBlocked = nextBlocked;
    if (blockedChanged) broadcastBgm();

    if (current.playbackError) {
      current.displayPlaying = false;
      broadcastPlayback();
      return sendJson(response, 200, { ok: true, ignored: true });
    }

    if (Number(seekId) !== (Number(current.seekId) || 0)) {
      return sendJson(response, 200, { ok: true, ignored: true });
    }

    const slot = currentSlot();
    const target = clampPlaybackPosition(position, Number(slot?.duration) || 0);
    if (target === null) {
      return sendJson(response, 400, { error: "Posisi tidak valid." });
    }
    current.position = target;
    current.positionAt = nowIso();
    maybePrewarmUpcomingHls(target, Number(slot?.duration) || 0);
    if (playbackApproachingStreamTransition()) applyBackgroundCachePolicy();
    broadcastPlayback();
    return sendJson(response, 200, { ok: true });
  }

  if (method === "POST" && pathname === "/api/display/search") {
    const body = await readJsonBody(request);
    const reqClientId = typeof body?.clientId === "string" ? body.clientId.slice(0, 64) : "";
    const reqSeq = Number(body?.seq);
    const hasSeq = Boolean(reqClientId && Number.isFinite(reqSeq) && reqSeq > 0);
    if (hasSeq && reqClientId === searchMirrorClientId && reqSeq <= searchMirrorSeq) {
      return sendJson(response, 200, { ok: true, ignored: true, searchMirror });
    }
    if (hasSeq) {
      searchMirrorClientId = reqClientId;
      searchMirrorSeq = reqSeq;
    } else if (!body?.active) {
      searchMirrorClientId = null;
      searchMirrorSeq = 0;
    }
    if (!body?.active) {
      searchMirror = null;
      broadcastSearchMirror();
      return sendJson(response, 200, { ok: true, searchMirror: null });
    }

    const rawScroll = Number(body.scrollRatio);
    const scrollRatio = Number.isFinite(rawScroll) ? Math.min(1, Math.max(0, rawScroll)) : 0;

    if (searchMirror?.active && !Array.isArray(body.results)) {
      if (body.query !== undefined) {
        searchMirror.query = String(body.query || "").trim().slice(0, 120);
      }
      if (body.pitch !== undefined) {
        searchMirror.pitch = normalizePitch(body.pitch);
      }
      if (body.loading !== undefined) {
        searchMirror.loading = Boolean(body.loading);
      }
      if (body.error !== undefined) {
        searchMirror.error = body.error ? String(body.error).slice(0, 240) : null;
      }
      if (body.highlightedIndex !== undefined) {
        const rawHighlight = Number(body.highlightedIndex);
        searchMirror.highlightedIndex =
          Number.isInteger(rawHighlight) && rawHighlight >= 0 && rawHighlight < searchMirror.results.length
            ? rawHighlight
            : -1;
      }
      if (body.scrollRatio !== undefined) {
        searchMirror.scrollRatio = scrollRatio;
      }
      searchMirror.updatedAt = nowIso();
      broadcastSearchMirror();
      return sendJson(response, 200, { ok: true, searchMirror });
    }

    const rawResults = Array.isArray(body.results) ? body.results.slice(0, SEARCH_LIMIT) : [];
    const rawHighlight = Number(body.highlightedIndex);
    const highlightedIndex =
      Number.isInteger(rawHighlight) && rawHighlight >= 0 && rawHighlight < rawResults.length
        ? rawHighlight
        : -1;

    searchMirror = {
      active: true,
      query: String(body.query || "").trim().slice(0, 120),
      pitch: normalizePitch(body.pitch),
      loading: Boolean(body.loading),
      error: body.error ? String(body.error).slice(0, 240) : null,
      highlightedIndex,
      scrollRatio,
      results: rawResults.map((item) => ({
        videoId: String(item?.videoId || "").slice(0, 32),
        title: String(item?.title || "Tanpa judul").slice(0, 220),
        channel: String(item?.channel || "").slice(0, 80),
        duration: Math.max(0, Number(item?.duration) || 0),
        thumbnail: String(item?.thumbnail || "").slice(0, 300),
        url: String(item?.url || "").slice(0, 300),
      })),
      updatedAt: nowIso(),
    };
    broadcastSearchMirror();
    return sendJson(response, 200, { ok: true, searchMirror });
  }

  if (method === "POST" && (pathname === "/api/display/prefs" || pathname === "/api/settings")) {
    const body = await readJsonBody(request);
    if (body?.resetTables) {
      state.settings.tables = [...TABLES];
    } else if (Array.isArray(body?.tables)) {
      const nextTables = sanitizeTables(body.tables);
      if (!nextTables) {
        return sendJson(response, 400, { error: "Minimal harus ada satu meja." });
      }
      state.settings.tables = nextTables;
    }
    if (body?.tickerMode === "smart" || body?.tickerMode === "always" || body?.tickerMode === "off") {
      state.settings.tickerMode = body.tickerMode;
      state.settings.showTicker = body.tickerMode !== "off";
    } else if (typeof body?.showTicker === "boolean") {
      state.settings.showTicker = body.showTicker;
      state.settings.tickerMode = body.showTicker ? "always" : "off";
    }
    if (typeof body?.chimeEnabled === "boolean") {
      state.settings.chimeEnabled = body.chimeEnabled;
    }
    if (typeof body?.crossfadeEnabled === "boolean") {
      state.settings.crossfadeEnabled = body.crossfadeEnabled;
    }
    if (
      body?.introMode === "smart" ||
      body?.introMode === "short" ||
      body?.introMode === "custom" ||
      body?.introMode === "off"
    ) {
      state.settings.introMode = body.introMode;
    }
    if (body?.introTableSec !== undefined) {
      const ts = Number(body.introTableSec);
      if (Number.isFinite(ts)) {
        state.settings.introTableSec = Math.max(INTRO_TABLE_MIN, Math.min(INTRO_TABLE_MAX, Math.round(ts)));
      }
    }
    if (body?.introSongSec !== undefined) {
      const ss = Number(body.introSongSec);
      if (Number.isFinite(ss)) {
        state.settings.introSongSec = Math.max(INTRO_SONG_MIN, Math.min(INTRO_SONG_MAX, Math.round(ss)));
      }
    }
    applyBgSettingsPatch(body, "intro");
    applyBgSettingsPatch(body, "idle");
    if (body?.maxHeight !== undefined) {
      const mh = Number(body.maxHeight);
      if (mh === 480 || mh === 720 || mh === 1080) {
        state.settings.maxHeight = mh;
      }
    }
    if (body?.maxSongSeconds !== undefined) {
      const ms = Number(body.maxSongSeconds);
      if (Number.isFinite(ms)) {
        state.settings.maxSongSeconds = Math.max(180, Math.min(1800, Math.round(ms)));
      }
    }
    let bgCacheChanged = false;
    let cacheLimitChanged = false;
    if (body?.cacheLimitMb !== undefined) {
      const limitMb = Number(body.cacheLimitMb);
      if (CACHE_LIMIT_PRESETS.has(limitMb)) {
        cacheLimitChanged = state.settings.cacheLimitMb !== limitMb;
        state.settings.cacheLimitMb = limitMb;
      }
    }
    if (typeof body?.backgroundCacheEnabled === "boolean") {
      bgCacheChanged = state.settings.backgroundCacheEnabled !== body.backgroundCacheEnabled;
      state.settings.backgroundCacheEnabled = body.backgroundCacheEnabled;
    }
    state.settings.settingsVersion = 2;
    if (cacheLimitChanged) pruneCache();
    saveState();
    broadcast();
    if (bgCacheChanged) applyBackgroundCachePolicy();
    const view = settingsView();
    return sendJson(response, 200, { ok: true, settings: view, displayPrefs: view });
  }

  if (method === "POST" && pathname === "/api/settings/intro-bg") {
    return handleCustomBgUpload(request, response, "intro");
  }

  if (method === "DELETE" && pathname === "/api/settings/intro-bg") {
    return handleCustomBgDelete(response, "intro");
  }

  if (method === "POST" && pathname === "/api/settings/idle-bg") {
    return handleCustomBgUpload(request, response, "idle");
  }

  if (method === "DELETE" && pathname === "/api/settings/idle-bg") {
    return handleCustomBgDelete(response, "idle");
  }

  if (method === "POST" && pathname === "/api/cache/clear") {
    const result = pruneCache({ forceClear: true });
    broadcast();
    return sendJson(response, 200, {
      ok: true,
      deletedCount: result.deletedCount,
      freedBytes: result.freedBytes,
      settings: settingsView(),
    });
  }

  if (method === "POST" && pathname === "/api/display/bell") {
    const body = await readJsonBody(request);
    let target = body?.ticketId ? findTicket(body.ticketId) : null;
    if (!target && state.current) {
      target = findTicket(state.current.ticketId);
    }
    if (!target && state.intro) {
      target = findTicket(state.intro.ticketId);
    }
    if (!target) {
      target = state.tickets
        .filter((ticket) => ticket.status === "waiting")
        .sort(compareQueueTickets)[0] || null;
    }
    const currentSlot = state.current && target?.id === state.current.ticketId
      ? target.slots?.find((s) => s.slotNo === state.current.slotNo)
      : null;
    const introSlot = !currentSlot && state.intro && target?.id === state.intro.ticketId
      ? target.slots?.find((s) => s.slotNo === state.intro.slotNo)
      : null;
    const targetSlot = currentSlot || introSlot || target?.slots?.find((s) => ["playing", "ready", "preparing"].includes(s.status));
    const bell = {
      id: Date.now(),
      number: target ? target.number : null,
      label: target ? target.label : "Panggilan operator",
      title: targetSlot?.title || "",
      message: target
        ? (currentSlot
            ? "Giliran Anda sekarang. Silakan ke mic."
            : introSlot
              ? "Bersiap ke mic, giliran Anda segera dimulai."
              : "Bersiap ke mic, giliran Anda berikutnya.")
        : "Mohon perhatian ke layar TV.",
    };
    broadcastBell(bell);
    return sendJson(response, 200, { ok: true, bell });
  }

  if (method === "POST" && pathname === "/api/play/pause") {
    if (!state.current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    state.current.paused = true;
    pauseCacheAllowedAt = Date.now() + PAUSE_CACHE_DELAY_MS;
    broadcastPlayback();
    // Lagu berhenti mengalir; jadwalkan pengisian cache setelah jeda singkat aman.
    pumpDeferredSlotPreparations();
    pumpBackgroundCacheDownloads();
    return sendJson(response, 200, { ok: true, playback: playbackView() });
  }

  if (method === "POST" && pathname === "/api/play/resume") {
    if (!state.current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    if (state.current.playbackError) {
      const result = retryCurrentPlayback();
      return sendJson(response, 200, { ok: true, playback: result?.playback || playbackView(), retried: true });
    }
    state.current.paused = false;
    pauseCacheAllowedAt = 0;
    broadcastPlayback();
    // Aliran lagu kembali jalan; unduhan latar harus berhenti agar tidak tersendat.
    applyBackgroundCachePolicy();
    return sendJson(response, 200, { ok: true, playback: playbackView() });
  }

  if (method === "POST" && pathname === "/api/play/seek") {
    if (!state.current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    const body = await readJsonBody(request);
    const playback = seekCurrent(body?.position);
    if (!playback) {
      return sendJson(response, 400, { error: "Posisi tidak valid." });
    }
    return sendJson(response, 200, { ok: true, playback });
  }

  if (method === "POST" && pathname === "/api/play/restart") {
    if (!state.current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    if (state.current.playbackError || !state.current.displayPlaying) {
      const result = retryCurrentPlayback({ resetPosition: true });
      return sendJson(response, 200, { ok: true, playback: result?.playback || playbackView(), retried: true });
    }
    return sendJson(response, 200, { ok: true, playback: seekCurrent(0, { play: true }) });
  }

  if (method === "POST" && pathname === "/api/play/retry") {
    if (!state.current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    if (!isDisplayConnectedNow()) {
      return sendJson(response, 409, { error: displayNotReadyError() });
    }
    const result = retryCurrentPlayback();
    if (!result) {
      return sendJson(response, 409, { error: "Lagu tidak ditemukan." });
    }
    return sendJson(response, 200, { ok: true, ...result });
  }

  if (method === "POST" && pathname === "/api/play/volume") {
    const body = await readJsonBody(request);
    const hasVolume = body?.volume !== undefined && body?.volume !== null && body?.volume !== "";
    const volume = hasVolume ? Number(body.volume) : NaN;
    if (Number.isFinite(volume)) {
      const nextVolume = Math.max(0, Math.min(100, Math.round(volume)));
      state.settings.volume = nextVolume;
      if (nextVolume > 0) lastAudibleVolume = nextVolume;
    }
    if (typeof body?.muted === "boolean") {
      state.settings.muted = body.muted;
      if (
        body.muted === false &&
        !Number.isFinite(volume) &&
        (Number(state.settings.volume) || 0) <= 0
      ) {
        state.settings.volume = Math.max(10, Math.min(100, lastAudibleVolume || 50));
      }
    }
    saveState();
    broadcastPlayback();
    return sendJson(response, 200, { ok: true, playback: playbackView() });
  }

  const isStaleCurrentReport = (body) => {
    const current = state.current;
    if (!current || !body || typeof body !== "object") return false;
    if (body.ticketId && body.ticketId !== current.ticketId) return true;
    if (body.slotNo != null && Number(body.slotNo) !== current.slotNo) return true;
    if (body.startedAt && current.startedAt && body.startedAt !== current.startedAt) return true;
    return false;
  };

  if (method === "POST" && pathname === "/api/play/ended") {
    if (!state.current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    const body = await readJsonBody(request);
    if (isStaleCurrentReport(body) || state.current.playbackError) {
      return sendJson(response, 200, { ok: true, ignored: true });
    }
    if (body?.position !== undefined && Number.isFinite(Number(body.position))) {
      const check = isPrematureTrackEnd(
        state.current,
        currentSlot(),
        Number(body.position),
        Number(body?.duration) || 0,
      );
      if (check.premature) {
        const outcome = handlePlaybackFailure(
          `Aliran video terputus lebih awal di ${formatDuration(check.pos)} / ${formatDuration(check.duration)} (EOF).`,
          { tag: "playback.premature_eof", position: check.pos, duration: check.duration },
        );
        return sendJson(response, 200, { ok: true, prematureEof: true, ...outcome });
      }
    }
    finishCurrent("played");
    scheduleAdvance(400);
    return sendJson(response, 200, { ok: true });
  }

  if (method === "POST" && pathname === "/api/play/error") {
    if (!state.current) {
      return sendJson(response, 409, { error: "Tidak ada lagu yang sedang diputar." });
    }
    const body = await readJsonBody(request);
    if (isStaleCurrentReport(body)) {
      return sendJson(response, 200, { ok: true, ignored: true });
    }
    lastDisplaySeen = Date.now();
    const outcome = handlePlaybackFailure(body?.message || "Video gagal diputar.");
    return sendJson(response, 200, { ok: true, ...outcome });
  }

  const slotDeleteMatch =
    method === "DELETE" && pathname.match(/^\/api\/tickets\/([^/]+)\/slots\/([^/]+)$/);
  if (slotDeleteMatch) {
    const ticket = findTicket(decodeURIComponent(slotDeleteMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    if (!["waiting", "playing"].includes(ticket.status)) {
      return sendJson(response, 409, { error: "Tiket ini sudah selesai." });
    }
    const slotNo = Number(decodeURIComponent(slotDeleteMatch[2]));
    const slot = Number.isInteger(slotNo)
      ? ticket.slots.find((item) => item.slotNo === slotNo && item.status !== "removed")
      : null;
    if (!slot) return sendJson(response, 404, { error: "Lagu tidak ditemukan di antrian." });
    if (["played", "skipped"].includes(slot.status)) {
      return sendJson(response, 409, {
        error: "Lagu ini sudah selesai diputar atau dilewati.",
      });
    }

    const wasCurrent =
      state.current?.ticketId === ticket.id && state.current.slotNo === slotNo;
    const wasIntro =
      state.intro?.ticketId === ticket.id && state.intro.slotNo === slotNo;
    const removingVideoId = slot.videoId;
    const removedTitle = slot.title || slot.videoId || "Tanpa judul";

    slot.prepareToken = null;
    slot.pending = null;
    removeQueuedSlotCacheDownload(ticket.id, slotNo);

    if (wasCurrent) {
      finishCurrent("skipped", "Dihapus operator.", { log: false });
    } else if (wasIntro) {
      clearIntro();
    }

    slot.status = "removed";
    slot.streamDeferred = false;
    slot.pending = null;
    slot.prepareToken = null;
    slot.file = null;
    slot.error = null;
    slot.endedAt = nowIso();

    const remainingSlots = ticket.slots.filter(
      (item) =>
        item !== slot &&
        (["ready", "preparing", "playing"].includes(item.status) ||
          Boolean(item.pending) ||
          (item.status === "failed" && !item.endedAt)),
    );
    if (wasIntro) {
      if (remainingSlots.length) {
        ticket.status = "waiting";
      } else {
        ticket.status = "void";
        ticket.finishedAt = nowIso();
      }
    } else if (!wasCurrent) {
      if (!remainingSlots.length) {
        ticket.status = "void";
        ticket.finishedAt = nowIso();
      }
    } else if (!remainingSlots.length && ticket.status !== "done") {
      ticket.status = "done";
      ticket.finishedAt = ticket.finishedAt || nowIso();
    }

    if (removingVideoId && !hasOtherActiveSlotVideo(removingVideoId, ticket.id, slotNo)) {
      cancelDownload(removingVideoId);
    }

    logEvent("slot.removed", {
      ticketId: ticket.id,
      number: ticket.number,
      slotNo,
      title: removedTitle,
      playing: wasCurrent,
    });
    pruneCache();
    saveState();
    broadcast();
    pumpDeferredSlotPreparations();
    if (wasCurrent || wasIntro) {
      scheduleAdvance(400);
    } else if (!state.current) {
      scheduleAdvance(0);
    }
    return sendJson(response, 200, { ok: true });
  }

  const moveMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/move$/);
  if (moveMatch) {
    const ticket = findTicket(decodeURIComponent(moveMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    const body = await readJsonBody(request);
    const direction = body?.direction === "down" ? "down" : body?.direction === "up" ? "up" : "";
    if (!direction) {
      return sendJson(response, 400, { error: "Arah perpindahan tidak valid." });
    }
    const blocked =
      ticket.status !== "waiting" ||
      state.current?.ticketId === ticket.id ||
      state.intro?.ticketId === ticket.id;
    if (blocked) {
      return sendJson(response, 409, {
        error: "Hanya tiket yang menunggu yang bisa dipindah.",
      });
    }
    const waiting = activeTicketsInQueueOrder().filter(
      (item) =>
        item.status === "waiting" &&
        item.id !== state.current?.ticketId &&
        item.id !== state.intro?.ticketId,
    );
    const index = waiting.findIndex((item) => item.id === ticket.id);
    if (index < 0) {
      return sendJson(response, 409, {
        error: "Hanya tiket yang menunggu yang bisa dipindah.",
      });
    }
    const neighbor = waiting[direction === "up" ? index - 1 : index + 1];
    if (!neighbor) {
      return sendJson(response, 200, { ok: true, moved: false });
    }
    const ticketOrder = queueOrderValue(ticket);
    const neighborOrder = queueOrderValue(neighbor);
    ticket.queueOrder = neighborOrder;
    neighbor.queueOrder = ticketOrder === neighborOrder
      ? neighborOrder + (direction === "up" ? -1 : 1)
      : ticketOrder;
    logEvent("ticket.moved", {
      ticketId: ticket.id,
      number: ticket.number,
      label: ticket.label,
      direction,
      neighborNumber: neighbor.number,
    });
    saveState();
    broadcast();
    pumpDeferredSlotPreparations();
    if (state.current && !state.current.paused) {
      maybePrewarmUpcomingManifest();
    }
    return sendJson(response, 200, { ok: true, moved: true });
  }

  const deferMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/defer$/);
  if (deferMatch) {
    const ticket = findTicket(decodeURIComponent(deferMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    if (!["waiting", "playing"].includes(ticket.status) || !ticketHasPlayableSlot(ticket)) {
      return sendJson(response, 409, {
        error: "Tiket ini tidak memiliki lagu aktif untuk ditunda.",
      });
    }
    const ordered = activeTicketsInQueueOrder();
    const wasCurrent = state.current?.ticketId === ticket.id;
    const wasIntro = state.intro?.ticketId === ticket.id;
    let replacement = null;
    if (wasCurrent || wasIntro) {
      replacement = ordered.find(
        (item) => item.id !== ticket.id && item.status === "waiting" && ticketHasPlayableSlot(item),
      );
    } else {
      const ownIdx = ordered.findIndex((item) => item.id === ticket.id);
      replacement = ordered.slice(ownIdx + 1).find(
        (item) =>
          item.status === "waiting" &&
          item.id !== state.current?.ticketId &&
          item.id !== state.intro?.ticketId &&
          ticketHasPlayableSlot(item),
      );
    }
    if (!replacement) {
      return sendJson(response, 409, {
        error: "Belum ada antrian lain di bawahnya untuk menggantikan giliran ini.",
      });
    }
    if (wasIntro) {
      cancelIntroToWaiting();
      lastStageTicketId = null;
    }
    if (wasCurrent) {
      parkCurrentPlaybackToReady();
    }
    const reordered = ordered.filter((item) => item.id !== ticket.id);
    const repIdx = reordered.findIndex((item) => item.id === replacement.id);
    reordered.splice(repIdx + 1, 0, ticket);
    reindexActiveQueueOrders(reordered);
    ticket.deferredCount = (Number(ticket.deferredCount) || 0) + 1;
    ticket.deferredAt = nowIso();
    ticket.deferredBehindTicketId = replacement.id;
    ticket.deferredBehindNumber = replacement.number;
    ticket.deferredBehindLabel = replacement.label;
    clearDeferredMarker(replacement);
    logEvent("ticket.deferred", {
      ticketId: ticket.id,
      number: ticket.number,
      label: ticket.label,
      replacementTicketId: replacement.id,
      replacementNumber: replacement.number,
      replacementLabel: replacement.label,
      deferredCount: ticket.deferredCount,
      from: wasCurrent ? "playing" : wasIntro ? "intro" : "waiting",
    });
    saveState();
    broadcast();
    pumpDeferredSlotPreparations();
    if (wasCurrent || wasIntro) {
      scheduleAdvance(250);
    } else if (state.current && !state.current.paused) {
      maybePrewarmUpcomingManifest();
    }
    return sendJson(response, 200, {
      ok: true,
      deferred: true,
      replacementNumber: replacement.number,
      replacementLabel: replacement.label,
      ticket: ticketView(ticket),
    });
  }

  const recallMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/recall$/);
  if (recallMatch) {
    const ticket = findTicket(decodeURIComponent(recallMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    const body = await readJsonBody(request);
    const forceInterrupt = Boolean(body?.forceInterrupt);
    if (
      ticket.status !== "waiting" ||
      state.current?.ticketId === ticket.id ||
      state.intro?.ticketId === ticket.id
    ) {
      return sendJson(response, 409, {
        error: "Tiket ini sedang berada di panggung atau sudah selesai.",
      });
    }
    if (!ticketHasPlayableSlot(ticket)) {
      return sendJson(response, 409, {
        error: "Tiket ini tidak memiliki lagu yang siap diputar.",
      });
    }
    const outcome = placeTicketAtStageOrFront(ticket, { forceInterrupt });
    logEvent("ticket.recalled", {
      ticketId: ticket.id,
      number: ticket.number,
      label: ticket.label,
      mode: outcome.mode,
      forceInterrupt,
      parkedNumber: outcome.parkedNumber || undefined,
    });
    saveState();
    broadcast();
    pumpDeferredSlotPreparations();
    if (outcome.delayMs !== null) {
      scheduleAdvance(outcome.delayMs);
    } else if (state.current && !state.current.paused) {
      maybePrewarmUpcomingManifest();
    }
    return sendJson(response, 200, {
      ok: true,
      mode: outcome.mode,
      parkedNumber: outcome.parkedNumber || null,
      ticket: ticketView(ticket),
    });
  }

  const restoreMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/restore$/);
  if (restoreMatch) {
    const ticket = findTicket(decodeURIComponent(restoreMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    const body = await readJsonBody(request);
    const forceInterrupt = Boolean(body?.forceInterrupt);
    const reqSlotNo = body?.slotNo != null ? Number(body.slotNo) : null;
    const sortedSlots = [...ticket.slots].sort((a, b) => a.slotNo - b.slotNo);
    const targetSlots =
      Number.isInteger(reqSlotNo) && reqSlotNo > 0
        ? sortedSlots.filter((item) => item.slotNo === reqSlotNo && item.status === "skipped")
        : sortedSlots.filter((item) => item.status === "skipped");
    if (!targetSlots.length) {
      return sendJson(response, 409, {
        error: "Tidak ada lagu yang dilewati pada tiket ini untuk dipulihkan.",
      });
    }
    const slotsToPrepare = [];
    targetSlots.forEach((slot, idx) => {
      slot.startedAt = null;
      slot.endedAt = null;
      slot.error = null;
      slot.lastError = null;
      slot.introCompleted = false;
      slot.pending = null;
      slot.prepareToken = null;
      slot.streamDeferred = false;
      const usableFile = isUsableFile(slot.file) ? slot.file : findUsableCacheFile(slot.videoId);
      if (usableFile) {
        slot.file = usableFile;
        slot.streaming = false;
        slot.status = "ready";
      } else if (
        hasFreshStreamCacheForVideo(slot.videoId) &&
        slot.title &&
        slot.title !== "Menyiapkan..." &&
        Number(slot.duration) > 0
      ) {
        slot.streaming = true;
        slot.status = "ready";
      } else {
        slot.status = "preparing";
        slotsToPrepare.push({ slot, idx });
      }
    });
    const previousStatus = ticket.status;
    if (previousStatus !== "playing") {
      ticket.status = "waiting";
    }
    ticket.finishedAt = null;
    ticket.note = null;
    clearDeferredMarker(ticket);
    const outcome = placeTicketAtStageOrFront(ticket, { forceInterrupt });
    logEvent("ticket.restored", {
      ticketId: ticket.id,
      number: ticket.number,
      label: ticket.label,
      fromStatus: previousStatus,
      restoredSlots: targetSlots.map((item) => item.slotNo),
      mode: outcome.mode,
      forceInterrupt,
    });
    saveState();
    broadcast();
    for (const { slot, idx } of slotsToPrepare) {
      void prepareNewSlot(ticket.id, slot.slotNo, slot.videoId, {
        forceStream: idx === 0,
        deferStream: idx > 0,
      });
    }
    pumpDeferredSlotPreparations();
    if (outcome.delayMs !== null) {
      scheduleAdvance(outcome.delayMs);
    } else if (state.current && !state.current.paused) {
      maybePrewarmUpcomingManifest();
    }
    return sendJson(response, 200, {
      ok: true,
      mode: outcome.mode,
      restoredSlots: targetSlots.map((item) => item.slotNo),
      parkedNumber: outcome.parkedNumber || null,
      ticket: ticketView(ticket),
    });
  }

  const skipMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/skip$/);
  if (skipMatch) {
    const ticket = findTicket(decodeURIComponent(skipMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    if (state.intro?.ticketId === ticket.id) {
      const introSlotNo = state.intro.slotNo;
      clearIntro();
      const slot = ticket.slots.find((item) => item.slotNo === introSlotNo);
      if (slot) {
        slot.status = "skipped";
        slot.prepareToken = null;
        slot.streamDeferred = false;
        slot.introCompleted = false;
        slot.pending = null;
        slot.endedAt = nowIso();
        removeQueuedSlotCacheDownload(ticket.id, introSlotNo);
      }
      const remaining = ticket.slots.some(
        (item) => ["ready", "preparing"].includes(item.status) || item.pending,
      );
      ticket.status = remaining ? "waiting" : "done";
      if (!remaining) ticket.finishedAt = nowIso();
      logEvent("slot.skipped", { ticketId: ticket.id, number: ticket.number, slotNo: introSlotNo, title: slot?.title });
      saveState();
      broadcast();
      pumpDeferredSlotPreparations();
      scheduleAdvance(400);
      return sendJson(response, 200, { ok: true });
    }
    if (state.current?.ticketId !== ticket.id) {
      return sendJson(response, 409, { error: "Hanya lagu yang sedang diputar yang bisa di-skip." });
    }
    if (state.current.playbackError) {
      finishCurrent("failed", state.current.playbackError);
    } else {
      finishCurrent("skipped");
    }
    scheduleAdvance(400);
    return sendJson(response, 200, { ok: true });
  }

  const noShowMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/no-show$/);
  if (noShowMatch) {
    const ticket = findTicket(decodeURIComponent(noShowMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    if (!["waiting", "playing"].includes(ticket.status)) {
      return sendJson(response, 409, { error: "Tiket ini sudah selesai." });
    }
    if (state.intro?.ticketId === ticket.id) clearIntro();
    if (state.current?.ticketId === ticket.id) {
      endTicketAs("no_show", "Tidak hadir saat dipanggil.");
      scheduleAdvance(400);
    } else {
      for (const slot of ticket.slots) {
        slot.prepareToken = null;
        slot.streamDeferred = false;
        if (["ready", "preparing", "failed"].includes(slot.status)) slot.status = "skipped";
        slot.pending = null;
      }
      ticket.status = "no_show";
      ticket.finishedAt = nowIso();
      logEvent("ticket.no_show", { ticketId: ticket.id, number: ticket.number });
      pruneFinishedTickets();
      saveState();
      broadcast();
      pumpDeferredSlotPreparations();
      scheduleAdvance(400);
    }
    return sendJson(response, 200, { ok: true });
  }

  const voidMatch = method === "POST" && pathname.match(/^\/api\/tickets\/([^/]+)\/void$/);
  if (voidMatch) {
    const ticket = findTicket(decodeURIComponent(voidMatch[1]));
    if (!ticket) return sendJson(response, 404, { error: "Tiket tidak ditemukan." });
    if (!["waiting", "playing"].includes(ticket.status)) {
      return sendJson(response, 409, { error: "Tiket ini sudah selesai." });
    }
    if (state.intro?.ticketId === ticket.id) clearIntro();
    if (state.current?.ticketId === ticket.id) {
      endTicketAs("void", "Dibatalkan operator.");
      scheduleAdvance(400);
    } else {
      for (const slot of ticket.slots) {
        slot.prepareToken = null;
        slot.streamDeferred = false;
        if (["ready", "preparing", "failed"].includes(slot.status)) slot.status = "skipped";
        slot.pending = null;
      }
      ticket.status = "void";
      ticket.finishedAt = nowIso();
      logEvent("ticket.void", { ticketId: ticket.id, number: ticket.number });
      pruneFinishedTickets();
      saveState();
      broadcast();
      pumpDeferredSlotPreparations();
      scheduleAdvance(400);
    }
    return sendJson(response, 200, { ok: true });
  }

  if (method === "POST" && pathname === "/api/display/status") {
    const body = await readJsonBody(request);
    const nextBlocked = Boolean(body?.blocked);
    const normalizedDisplayId = body?.displayId ? String(body.displayId).slice(0, 64) : null;
    if (normalizedDisplayId) activeDisplayId = normalizedDisplayId;
    lastDisplaySeen = Date.now();
    displayAudioBlocked = nextBlocked;
    if (state.current) state.current.displayBlocked = nextBlocked;
    if (nextBlocked && cancelIntroToWaiting()) {
      saveState();
      broadcast();
    } else {
      broadcastPlayback();
      broadcastBgm();
    }
    if (!nextBlocked && isDisplayReadyForPlayback() && !state.current && !state.intro) {
      scheduleAdvance(200);
    }
    return sendJson(response, 200, { ok: true, displayBlocked: displayAudioBlocked });
  }

  if (method === "POST" && pathname === "/api/display/activate") {
    const body = await readJsonBody(request);
    const launch = Boolean(body?.launch);
    if (activePlayerMode === "mpv") {
      if (nativePlayer?.isConnected() && !launch) {
        return sendJson(response, 200, {
          ok: true,
          mode: "signal",
          message: "Native Player (mpv) sudah aktif.",
        });
      }
      const found = findMpvBinary(TOOLS_DIR, DATA_DIR);
      const check = found ? verifyMpvBinary(found.exe, TOOLS_DIR) : { ok: false };
      if (!check.ok || !nativePlayer) {
        return sendJson(response, 200, {
          ok: true,
          mode: "manual",
          browserFound: false,
          message: "Native Player (mpv.exe) tidak ditemukan. Jalankan ulang Mulai-Karist.bat untuk mengunduh mpv atau pilih mode Browser.",
        });
      }
      nativePlayer.launch();
      return sendJson(response, 200, {
        ok: true,
        mode: "launched",
        browser: "Native Player (mpv)",
        message: "Native Player (mpv) dibuka kembali.",
      });
    }
    if (displayClients.size > 0 && !launch) {
      broadcastDisplayActivate({ source: "operator" });
      if (!displayAudioBlocked) {
        return sendJson(response, 200, {
          ok: true,
          mode: "signal",
          message: "Layar TV sudah aktif.",
        });
      }
      await sleepMs(850);
      if (!displayAudioBlocked) {
        return sendJson(response, 200, {
          ok: true,
          mode: "signal",
          message: "Layar TV berhasil diaktifkan.",
        });
      }
    }

    const token = createDisplayBootToken();
    const targetUrl = `http://127.0.0.1:${PORT}/display?boot=${encodeURIComponent(token)}`;
    const result = launchLocalDisplayWindow(targetUrl);
    if (result.launched) {
      return sendJson(response, 200, {
        ok: true,
        mode: "launched",
        browser: result.browser,
        message: `Layar TV dibuka di PC (${result.browser}) dengan suara aktif otomatis.`,
      });
    }
    return sendJson(response, 200, {
      ok: true,
      mode: "manual",
      browserFound: false,
      message: "Browser Chrome/Edge tidak ditemukan di PC. Buka /display di TV lalu sentuh sekali.",
    });
  }

  if (method === "POST" && pathname === "/api/bgm/tracks") {
    const body = await readJsonBody(request);
    const bgm = ensureBgm();
    if (bgm.tracks.length >= 15) {
      return sendJson(response, 400, { error: "Maksimal 15 lagu musik latar." });
    }
    const videoId = parseYouTubeId(body?.url);
    if (!videoId) {
      return sendJson(response, 400, { error: "Link atau ID lagu tidak valid." });
    }
    if (bgm.tracks.some((item) => item.videoId === videoId)) {
      return sendJson(response, 409, { error: "Lagu ini sudah ada di daftar musik latar." });
    }
    const track = {
      id: crypto.randomUUID(),
      videoId,
      url: `https://www.youtube.com/watch?v=${videoId}`,
      title: String(body?.title || "Menyiapkan...").slice(0, 220),
      duration: 0,
      thumbnail: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      status: "preparing",
      file: null,
      streaming: false,
      error: null,
    };
    bgm.tracks.push(track);
    saveState();
    broadcast();
    void prepareBgmTrack(track.id, videoId);
    return sendJson(response, 201, { ok: true, bgm: bgmView() });
  }

  const bgmDeleteMatch = method === "DELETE" && pathname.match(/^\/api\/bgm\/tracks\/([^/]+)$/);
  if (bgmDeleteMatch) {
    const bgm = ensureBgm();
    const id = decodeURIComponent(bgmDeleteMatch[1]);
    const idx = bgm.tracks.findIndex((item) => item.id === id);
    if (idx < 0) return sendJson(response, 404, { error: "Lagu musik latar tidak ditemukan." });
    const wasActive = getActiveBgmTrack()?.id === id;
    const removedTrack = bgm.tracks[idx];
    bgm.tracks.splice(idx, 1);
    if (
      removedTrack?.videoId &&
      !bgm.tracks.some((item) => item.videoId === removedTrack.videoId)
    ) {
      cancelBgmDownload(removedTrack.videoId);
    }
    if (!getReadyBgmTracks().length) {
      bgm.enabled = false;
      bgm.activeIndex = 0;
      bgm.position = 0;
      lastSavedBgmPos = 0;
    } else {
      bgm.activeIndex = bgm.activeIndex % getReadyBgmTracks().length;
      if (wasActive) {
        bgm.position = 0;
        lastSavedBgmPos = 0;
        bgm.seekId = (Number(bgm.seekId) || 0) + 1;
        bgm.transitionSeq = (Number(bgm.transitionSeq) || 0) + 1;
      }
    }
    pruneCache();
    saveState();
    broadcast();
    return sendJson(response, 200, { ok: true, bgm: bgmView() });
  }

  if (method === "POST" && pathname === "/api/bgm/toggle") {
    const body = await readJsonBody(request);
    const bgm = ensureBgm();
    const nextEnabled = typeof body?.enabled === "boolean" ? body.enabled : !bgm.enabled;
    const active = getActiveBgmTrack();
    if (nextEnabled && !active) {
      return sendJson(response, 409, { error: "Tambahkan dan tunggu minimal satu lagu musik latar siap." });
    }
    if (nextEnabled && active?.duration && Number(bgm.position) >= active.duration - 2) {
      bgm.position = 0;
    }
    lastSavedBgmPos = Math.max(0, Number(bgm.position) || 0);
    bgm.enabled = nextEnabled;
    saveState();
    broadcast();
    if (nextEnabled) void prewarmBgmStreams();
    return sendJson(response, 200, { ok: true, bgm: bgmView() });
  }

  if (method === "POST" && pathname === "/api/bgm/prev") {
    const body = await readJsonBody(request);
    const bgm = ensureBgm();
    const ready = getReadyBgmTracks();
    if (!ready.length) {
      return sendJson(response, 409, { error: "Belum ada lagu musik latar yang siap." });
    }
    bgm.activeIndex = ((Math.max(0, Number(bgm.activeIndex) || 0) - 1) + ready.length) % ready.length;
    bgm.position = 0;
    lastSavedBgmPos = 0;
    bgm.seekId = (Number(bgm.seekId) || 0) + 1;
    bgm.transitionSeq = (Number(bgm.transitionSeq) || 0) + 1;
    if (body?.enable !== false) bgm.enabled = true;
    saveState();
    broadcast();
    void prewarmBgmStreams();
    return sendJson(response, 200, { ok: true, bgm: bgmView() });
  }

  if (method === "POST" && pathname === "/api/bgm/next") {
    const body = await readJsonBody(request);
    const bgm = ensureBgm();
    const ready = getReadyBgmTracks();
    if (!ready.length) {
      return sendJson(response, 409, { error: "Belum ada lagu musik latar yang siap." });
    }
    const currentTrack = getActiveBgmTrack();
    if (body?.fromTrackId && currentTrack && body.fromTrackId !== currentTrack.id) {
      return sendJson(response, 200, { ok: true, unchanged: true, bgm: bgmView() });
    }
    if (body?.fromSeekId != null && Number(body.fromSeekId) !== (Number(bgm.seekId) || 0)) {
      return sendJson(response, 200, { ok: true, unchanged: true, bgm: bgmView() });
    }
    bgm.activeIndex = (Math.max(0, Number(bgm.activeIndex) || 0) + 1) % ready.length;
    bgm.position = 0;
    lastSavedBgmPos = 0;
    bgm.seekId = (Number(bgm.seekId) || 0) + 1;
    bgm.transitionSeq = (Number(bgm.transitionSeq) || 0) + 1;
    if (body?.enable === true) bgm.enabled = true;
    saveState();
    broadcast();
    void prewarmBgmStreams();
    return sendJson(response, 200, { ok: true, bgm: bgmView() });
  }

  if (method === "POST" && pathname === "/api/bgm/select") {
    const body = await readJsonBody(request);
    const bgm = ensureBgm();
    const ready = getReadyBgmTracks();
    const targetId = String(body?.trackId || "");
    const idx = ready.findIndex((item) => item.id === targetId);
    if (idx < 0) {
      return sendJson(response, 404, { error: "Lagu musik latar belum siap atau tidak ditemukan." });
    }
    bgm.activeIndex = idx;
    bgm.position = 0;
    lastSavedBgmPos = 0;
    bgm.seekId = (Number(bgm.seekId) || 0) + 1;
    bgm.transitionSeq = (Number(bgm.transitionSeq) || 0) + 1;
    bgm.enabled = true;
    saveState();
    broadcast();
    void prewarmBgmStreams();
    return sendJson(response, 200, { ok: true, bgm: bgmView() });
  }

  if (method === "POST" && pathname === "/api/bgm/seek") {
    const body = await readJsonBody(request);
    const bgm = ensureBgm();
    const active = getActiveBgmTrack();
    if (!active) {
      return sendJson(response, 409, { error: "Belum ada lagu musik latar yang siap." });
    }
    const pos = Number(body?.position);
    if (!Number.isFinite(pos) || pos < 0) {
      return sendJson(response, 400, { error: "Posisi waktu tidak valid." });
    }
    const dur = Number(active.duration) || 0;
    bgm.position = dur > 0 ? Math.min(pos, Math.max(0, dur - 1)) : pos;
    lastSavedBgmPos = bgm.position;
    bgm.seekId = (Number(bgm.seekId) || 0) + 1;
    saveState();
    broadcastBgm();
    return sendJson(response, 200, { ok: true, bgm: bgmView() });
  }

  if (method === "POST" && pathname === "/api/bgm/progress") {
    const body = await readJsonBody(request);
    const updated = recordBgmProgress(body?.trackId, body?.position, { syncNative: false });
    return sendJson(response, 200, updated ? { ok: true } : { ok: true, ignored: true });
  }

  if (method === "POST" && pathname === "/api/bgm/volume") {
    const body = await readJsonBody(request);
    const bgm = ensureBgm();
    const vol = Number(body?.volume);
    if (Number.isFinite(vol)) {
      bgm.volume = Math.max(10, Math.min(100, Math.round(vol)));
    }
    saveState();
    broadcast();
    return sendJson(response, 200, { ok: true, bgm: bgmView() });
  }

  if (method === "POST" && pathname === "/api/recap/close-table") {
    const body = await readJsonBody(request);
    const result = closeOpenTableSession(body?.label);
    if (!result.ok) {
      return sendJson(response, result.status || 409, { error: result.error });
    }
    saveState();
    broadcast();
    return sendJson(response, 200, {
      ok: true,
      label: result.label,
      closedCycle: result.closedCycle,
      nextCycle: result.nextCycle,
      closedAt: result.closedAt,
    });
  }

  if (method === "POST" && pathname === "/api/session/reset") {
    if (advanceTimer) {
      clearTimeout(advanceTimer);
      advanceTimer = null;
    }
    clearIntro();
    for (const videoId of [...activeDownloadStates.keys()]) cancelDownload(videoId);
    for (const timer of slotCacheTimers.values()) clearTimeout(timer);
    slotCacheTimers.clear();
    cacheDownloadQueue.clear();
    clearCacheDownloadPumpTimer();
    activeBackgroundCacheJob = null;
    prewarmedNextSlotKey = "";
    prewarmedNextManifestKey = "";
    streamResolveQuietUntil = 0;
    pauseCacheAllowedAt = 0;
    standbyHlsQuietUntil = 0;
    clearHlsSegmentVideoCache();
    hlsPlaylistCache.clear();
    hlsSessions.clear();
    lastStageTicketId = null;
    advanceDeadline = 0;
    const settings = state.settings;
    const bgm = state.bgm;
    state = freshState();
    state.settings = settings;
    state.bgm = bgm;
    lastDisplaySeen = 0;
    lastDisplayPlayingAt = 0;
    activeDisplayId = null;
    displayAudioBlocked = false;
    searchMirror = null;
    searchMirrorClientId = null;
    searchMirrorSeq = 0;
    pruneCache();
    saveState();
    broadcast();
    broadcastSearchMirror();
    return sendJson(response, 200, { ok: true });
  }

  const bgmMediaMatch =
    (method === "GET" || method === "HEAD") && pathname.match(/^\/bgm\/media\/([^/]+)$/);
  if (bgmMediaMatch) {
    const retryParam = url.searchParams.get("retry");
    const refreshToken = retryParam ? (url.searchParams.get("t") || retryParam) : "";
    return serveBgmMedia(
      request,
      response,
      decodeURIComponent(bgmMediaMatch[1]),
      { refreshToken },
    );
  }

  if ((method === "GET" || method === "HEAD") && pathname === "/media/intro-bg") {
    return serveCustomBgMedia(request, response, method, "intro");
  }

  if ((method === "GET" || method === "HEAD") && pathname === "/media/idle-bg") {
    return serveCustomBgMedia(request, response, method, "idle");
  }

  const mediaMatch =
    (method === "GET" || method === "HEAD") && pathname.match(/^\/media\/([^/]+)\/([^/]+)$/);
  if (mediaMatch) {
    const decodeRetry = url.searchParams.get("decode_retry") === "1";
    const refreshToken =
      url.searchParams.get("refresh") === "1"
        ? (url.searchParams.get("r") || url.searchParams.get("t") || "1")
        : "";
    return serveMedia(
      request,
      response,
      decodeURIComponent(mediaMatch[1]),
      decodeURIComponent(mediaMatch[2]),
      url.searchParams.get("src"),
      { decodeRetry, refreshToken },
    );
  }

  const hlsManifestMatch =
    (method === "GET" || method === "HEAD") &&
    pathname.match(/^\/hls\/([^/]+)\/([^/]+)\/manifest\.m3u8$/);
  if (hlsManifestMatch) {
    return serveHlsManifest(
      request,
      response,
      decodeURIComponent(hlsManifestMatch[1]),
      decodeURIComponent(hlsManifestMatch[2]),
      url.searchParams.get("v") || "",
    );
  }

  const hlsSegmentMatch =
    (method === "GET" || method === "HEAD") &&
    pathname.match(/^\/hls\/([^/]+)\/([^/]+)\/seg\/([A-Za-z0-9_-]+)\/(\d+)\.ts$/);
  if (hlsSegmentMatch) {
    return serveHlsSegment(
      request,
      response,
      decodeURIComponent(hlsSegmentMatch[1]),
      decodeURIComponent(hlsSegmentMatch[2]),
      hlsSegmentMatch[3],
      hlsSegmentMatch[4],
    );
  }

  if (method === "GET" && pathname === "/display" && url.searchParams.has("boot")) {
    const token = url.searchParams.get("boot") || "";
    if (
      isLoopbackIp(getClientIp(request)) &&
      getLicenseStatus().valid &&
      consumeDisplayBootToken(token)
    ) {
      const rawToken = crypto.randomBytes(32).toString("base64url");
      const hash = hashToken(rawToken);
      const maxAgeSec = Math.floor(DISPLAY_SESSION_MS / 1000);
      authSessions.set(hash, {
        hash,
        role: "display",
        label: "Layar TV (PC)",
        createdAt: nowIso(),
        expiresAt: Date.now() + DISPLAY_SESSION_MS,
      });
      saveAuthSessions();
      setSessionCookie(response, rawToken, maxAgeSec);
      broadcastAuthUpdated();
    }
    response.writeHead(302, {
      Location: "/display",
      "Cache-Control": "no-store",
    });
    return response.end();
  }

  if ((method === "GET" || method === "HEAD") && servePublic(request, response, pathname)) {
    return;
  }

  return sendJson(response, 404, { error: "Tidak ditemukan." });
}

recoverAfterRestart();
pruneCache();
pumpDeferredSlotPreparations();
setTimeout(() => void prewarmBgmStreams(), 1200).unref();
setInterval(sweepExpiredMemoryCaches, 120_000).unref();

if (
  state.tickets.some(
    (ticket) =>
      ticket.status === "waiting" &&
      ticket.slots.some((slot) => slot.status === "ready"),
  )
) {
  scheduleAdvance(0);
}

const server = http.createServer((request, response) => {
  handleRequest(request, response).catch((error) => {
    if (error instanceof HttpError) {
      if (!response.headersSent) {
        sendJson(response, error.status, { error: error.message });
      }
      return;
    }
    console.error("[server]", error);
    errorReporter.reportError("http.500", error, {
      method: request.method,
      path: String(request.url || "").slice(0, 120),
    });
    if (!response.headersSent) {
      sendJson(response, 500, { error: cleanError(error) });
    } else {
      response.destroy();
    }
  });
});

function classifyInterfaceName(name) {
  const value = String(name || "");
  if (/wi-?fi|wireless|wlan/i.test(value)) return "Wi-Fi";
  if (/ethernet|\blan\b/i.test(value)) return "LAN kabel";
  return value;
}

function isVirtualInterface(name) {
  return /vethernet|vmware|virtualbox|hyper-v|wsl|docker|tailscale|loopback/i.test(String(name || ""));
}

function collectLanInterfaces() {
  const entries = [];
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family !== "IPv4" || address.internal) continue;
      const ip = address.address;
      entries.push({
        name,
        ip,
        label: classifyInterfaceName(name),
        ignored: ip.startsWith("169.254.") || isVirtualInterface(name),
      });
    }
  }
  const physical = entries.filter((entry) => !entry.ignored);
  const claimed = new Set(physical.map((entry) => entry.ip));
  const unique = new Set();
  const dedupedPhysical = physical.filter((entry) => {
    if (unique.has(entry.ip)) return false;
    unique.add(entry.ip);
    return true;
  });
  const other = entries.filter((entry) => entry.ignored && !claimed.has(entry.ip) && !unique.has(entry.ip));
  return { physical: dedupedPhysical, other };
}

server.listen(PORT, "0.0.0.0", () => {
  const lic = getLicenseStatus();
  const { physical, other } = collectLanInterfaces();
  const recommended = physical.find((entry) => entry.label === "LAN kabel") || physical[0] || null;
  console.log(`\nKarist berjalan di komputer ini (${os.hostname()}): http://localhost:${PORT}`);
  const interfaceText = (entry) =>
    entry.label === entry.name ? entry.label : `${entry.label} ${entry.name}`;
  if (recommended) {
    console.log(`Alamat utama (${interfaceText(recommended)}): http://${recommended.ip}:${PORT}`);
  }
  for (const entry of physical) {
    if (entry === recommended) continue;
    console.log(`Alamat lain (${interfaceText(entry)}): http://${entry.ip}:${PORT}`);
  }
  for (const entry of other) {
    console.log(`Diabaikan (${entry.name}): ${entry.ip} (adapter virtual/link-local, bukan untuk pengunjung)`);
  }
  console.log(
    recommended
      ? `Layar TV: http://localhost:${PORT}/display atau http://${recommended.ip}:${PORT}/display`
      : `Layar TV: http://localhost:${PORT}/display`,
  );
  console.log(
    recommended
      ? `Pilih Lagu: http://${recommended.ip}:${PORT}/pilih`
      : `Pilih Lagu: http://localhost:${PORT}/pilih`,
  );
  console.log(
    recommended
      ? `Antrian Live: http://${recommended.ip}:${PORT}/antrian`
      : `Antrian Live: http://localhost:${PORT}/antrian`,
  );
  console.log("------------------------------------------------------------");
  console.log(`ID Perangkat : ${getDeviceId()}`);
  console.log(
    lic.valid
      ? `Lisensi      : Aktif (${lic.outlet}${lic.expiresAt ? `, sampai ${lic.expiresAt}` : ", Selamanya"})`
      : `Lisensi      : BELUM DIAKTIVASI (${lic.error})`,
  );
  console.log(`Kode Akses Sekali Pakai : ${formatAccessCode(currentAccessCode)}`);
  console.log(`File Kode Lokal         : data\\kode-akses.txt`);
  initNativePlayerIfRequested();
  console.log(
    activePlayerMode === "mpv"
      ? "Pemutar TV   : Native Player (mpv)"
      : "Pemutar TV   : Browser (/display)",
  );
  console.log("------------------------------------------------------------");
  console.log("Tekan Ctrl+C sekali atau tutup jendela ini untuk menghentikan server.\n");
  writeLocalAccessCodeFile();
  errorReporter.start();
  if (errorReporter.isEnabled()) {
    console.log("Laporan Error : Aktif (Telegram)");
  }
  if (activePlayerMode === "mpv" && nativePlayer) {
    nativePlayer.launch();
  }
  if (!fs.existsSync(YTDLP)) {
    console.warn(`[warning] yt-dlp tidak ditemukan di ${YTDLP}`);
    console.warn("Letakkan yt-dlp di tools/ atau set YTDLP_PATH.");
  }
  execFile("ffmpeg", ["-version"], { windowsHide: true }, (error) => {
    if (error) console.warn("[warning] ffmpeg tidak ditemukan di PATH.");
  });
});

let shuttingDown = false;
function shutdownServer() {
  if (shuttingDown) process.exit(0);
  shuttingDown = true;
  errorReporter.markCleanShutdown();
  errorReporter.stop();
  console.log("\nMenghentikan server Karist...");
  try {
    nativePlayer?.shutdown();
  } catch {
    // Abaikan kegagalan penutupan native player.
  }
  try {
    const finalBgmPos = Math.max(0, Number(state.bgm?.position) || 0);
    if (Math.abs(finalBgmPos - lastSavedBgmPos) >= 0.5) {
      lastSavedBgmPos = finalBgmPos;
      saveStateDirty = true;
    }
    flushStateNow();
  } catch {
    // Abaikan kegagalan simpan akhir saat keluar.
  }
  for (const map of [activeDownloadStates, activeBgmDownloadStates]) {
    for (const active of map.values()) {
      active.cancelled = true;
      for (const child of active.children || []) {
        try {
          child.kill();
        } catch {
          // Abaikan proses yang sudah berhenti.
        }
      }
    }
  }
  for (const client of clients) {
    try {
      client.end();
    } catch {
      // Abaikan koneksi yang sudah tertutup.
    }
  }
  clients.clear();
  displayClients.clear();
  for (const client of publicQueueClients) {
    try {
      client.end();
    } catch {
      // Abaikan koneksi yang sudah tertutup.
    }
  }
  publicQueueClients.clear();
  try {
    server.closeAllConnections?.();
  } catch {
    // Abaikan jika runtime tidak mendukung closeAllConnections.
  }
  const timer = setTimeout(() => process.exit(0), 500);
  timer.unref?.();
  server.close(() => {
    clearTimeout(timer);
    process.exit(0);
  });
}

process.on("SIGINT", shutdownServer);
process.on("SIGTERM", shutdownServer);
process.on("SIGHUP", shutdownServer);
process.on("SIGBREAK", shutdownServer);
process.on("unhandledRejection", (reason) => {
  console.error("[server] unhandledRejection:", cleanError(reason));
  errorReporter.reportError("unhandledRejection", reason);
});
process.on("uncaughtException", (err) => {
  console.error("[server] uncaughtException:", cleanError(err));
  if (err?.code === "EADDRINUSE" || err?.code === "EACCES") {
    errorReporter.appendLog("fatal", `uncaughtException: ${cleanError(err)}`);
    process.exit(1);
  }
  errorReporter.reportError("uncaughtException", err);
});
