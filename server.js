import express from "express";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileP = promisify(execFile);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const CACHE_DIR = path.join(ROOT, "cache");
const TOOLS_DIR = path.join(ROOT, "tools");
const STATE_FILE = path.join(DATA_DIR, "state.json");
const PORT = Number(process.env.PORT || 3000);
const MAX_SONG_SECONDS = Number(process.env.MAX_SONG_SECONDS || 600);
const MAX_HEIGHT = Number(process.env.MAX_HEIGHT || 720);
const YTDLP =
  process.env.YTDLP_PATH ||
  path.join(TOOLS_DIR, process.platform === "win32" ? "yt-dlp.exe" : "yt-dlp");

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
const app = express();
app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(ROOT, "public")));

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
  const minutes = Math.floor(value / 60);
  const rest = String(value % 60).padStart(2, "0");
  return `${minutes}:${rest}`;
}

function freshState() {
  return {
    session: {
      id: crypto.randomUUID(),
      date: new Date().toISOString().slice(0, 10),
      nextNumber: 1,
    },
    tickets: [],
    current: null,
    events: [],
    settings: {
      maxSongSeconds: MAX_SONG_SECONDS,
      maxHeight: MAX_HEIGHT,
      volume: 100,
      muted: false,
    },
  };
}

function loadState() {
  if (!fs.existsSync(STATE_FILE)) return freshState();
  try {
    const parsed = JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
    return {
      ...freshState(),
      ...parsed,
      session: { ...freshState().session, ...(parsed.session || {}) },
      settings: { ...freshState().settings, ...(parsed.settings || {}) },
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
      events: Array.isArray(parsed.events) ? parsed.events : [],
    };
  } catch (error) {
    console.error("[state] gagal membaca state, mulai baru:", cleanError(error));
    return freshState();
  }
}

let state = loadState();

const DISPLAY_STALE_MS = 5000;
let lastDisplaySeen = 0;

function recoverAfterRestart() {
  let changed = false;
  for (const ticket of state.tickets) {
    for (const slot of ticket.slots || []) {
      if (slot.status === "playing") {
        slot.status = "ready";
        changed = true;
      }
      if (slot.status === "preparing") {
        if (isUsableFile(slot.file)) {
          slot.status = "ready";
        } else {
          slot.status = "failed";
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
  if (changed) {
    logEvent("server.recovered", { message: "State dipulihkan setelah restart." });
    saveState();
  }
}

function saveState() {
  const temp = `${STATE_FILE}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(state, null, 2), "utf8");
  fs.renameSync(temp, STATE_FILE);
}

function logEvent(type, data = {}) {
  state.events.push({ at: nowIso(), type, ...data });
  if (state.events.length > 200) {
    state.events.splice(0, state.events.length - 200);
  }
}

function findTicket(id) {
  return state.tickets.find((ticket) => ticket.id === id);
}

function findSlot(ticketId, slotNo) {
  return findTicket(ticketId)?.slots.find((slot) => slot.slotNo === slotNo) || null;
}

function prepareStillActive(ticketId, slotNo, token) {
  return findSlot(ticketId, slotNo)?.prepareToken === token;
}

function replacementStillActive(ticketId, slotNo, token) {
  return findSlot(ticketId, slotNo)?.pending?.token === token;
}

function parseYouTubeId(input) {
  if (typeof input !== "string") return null;
  const value = input.trim();
  if (VIDEO_ID_RE.test(value)) return value;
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

const MEDIA_TYPES = {
  ".mp4": "video/mp4",
  ".m4v": "video/mp4",
  ".webm": "video/webm",
};

function mediaType(file) {
  return MEDIA_TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
}

async function resolveMetadata(videoId) {
  const url = `https://www.youtube.com/watch?v=${videoId}`;
  let stdout;
  try {
    const result = await execFileP(
      YTDLP,
      [
        "--no-warnings",
        "--no-playlist",
        "--skip-download",
        "--no-progress",
        "--dump-single-json",
        url,
      ],
      { maxBuffer: 32 * 1024 * 1024, timeout: 120_000, windowsHide: true },
    );
    stdout = result.stdout;
  } catch (error) {
    throw new Error(cleanError(error));
  }

  let info;
  try {
    info = JSON.parse(stdout);
  } catch {
    throw new Error("Gagal membaca metadata YouTube.");
  }

  if (info._type === "playlist") throw new Error("URL harus video tunggal.");
  if (info.is_live || info.live_status === "is_live") {
    throw new Error("Live stream tidak didukung.");
  }

  const duration = Number(info.duration) || 0;
  if (!duration) throw new Error("Durasi video tidak diketahui.");
  if (duration > MAX_SONG_SECONDS) {
    throw new Error(
      `Durasi ${formatDuration(duration)} melebihi batas ${formatDuration(MAX_SONG_SECONDS)}.`,
    );
  }

  return {
    videoId: info.id || videoId,
    title: String(info.title || videoId).slice(0, 220),
    duration,
    thumbnail: String(info.thumbnail || ""),
  };
}

const SEARCH_LIMIT = 10;
const SEARCH_TTL_MS = 10 * 60_000;
const SEARCH_CACHE_MAX = 40;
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

async function runSearch(query) {
  let stdout;
  try {
    const result = await execFileP(
      YTDLP,
      [
        "--no-warnings",
        "--flat-playlist",
        "--dump-single-json",
        "--no-progress",
        `ytsearch${SEARCH_LIMIT}:${query}`,
      ],
      { maxBuffer: 64 * 1024 * 1024, timeout: 45_000, windowsHide: true },
    );
    stdout = result.stdout;
  } catch (error) {
    throw new Error(cleanError(error));
  }

  let info;
  try {
    info = JSON.parse(stdout);
  } catch {
    throw new Error("Gagal membaca hasil pencarian YouTube.");
  }

  const seen = new Set();
  const results = [];
  for (const entry of Array.isArray(info.entries) ? info.entries : []) {
    if (typeof entry.id !== "string" || !VIDEO_ID_RE.test(entry.id)) continue;
    if (seen.has(entry.id)) continue;
    seen.add(entry.id);
    const duration = Number(entry.duration) || 0;
    if (duration > MAX_SONG_SECONDS) continue;
    results.push({
      videoId: entry.id,
      title: String(entry.title || "Tanpa judul").slice(0, 220),
      duration,
      thumbnail: `https://i.ytimg.com/vi/${entry.id}/mqdefault.jpg`,
      url: `https://www.youtube.com/watch?v=${entry.id}`,
    });
  }
  return results;
}

async function searchYouTube(rawQuery, rawPitch) {
  const baseQuery = String(rawQuery || "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (baseQuery.length < 2) throw new Error("Kata kunci minimal 2 karakter.");

  const pitch = normalizePitch(rawPitch);
  const query = applyPitch(baseQuery, pitch);
  const key = `${pitch}:${query.toLowerCase()}`;
  const cached = searchCache.get(key);
  if (cached && Date.now() - cached.at < SEARCH_TTL_MS) {
    return { query, pitch, results: cached.results };
  }
  if (searchJobs.has(key)) return searchJobs.get(key);

  const job = runSearch(query)
    .then((results) => {
      searchCache.set(key, { at: Date.now(), results });
      while (searchCache.size > SEARCH_CACHE_MAX) {
        const oldest = searchCache.keys().next().value;
        searchCache.delete(oldest);
      }
      return { query, pitch, results };
    })
    .finally(() => searchJobs.delete(key));
  searchJobs.set(key, job);
  return job;
}

const downloads = new Map();

function ensureDownload(videoId) {
  if (downloads.has(videoId)) return downloads.get(videoId);
  const promise = (async () => {
    const target = path.join(CACHE_DIR, `${videoId}.mp4`);
    if (isUsableFile(target)) return target;

    const template = path.join(CACHE_DIR, `${videoId}.%(ext)s`);
    const format = [
      `bv*[height<=${MAX_HEIGHT}][vcodec^=avc1][ext=mp4]+ba[ext=m4a]`,
      `bv*[height<=${MAX_HEIGHT}][ext=mp4]+ba[ext=m4a]`,
      `b[height<=${MAX_HEIGHT}][ext=mp4]`,
      `b`,
    ].join("/");

    try {
      await execFileP(
        YTDLP,
        [
          "--no-warnings",
          "--no-playlist",
          "--no-progress",
          "-f",
          format,
          "--merge-output-format",
          "mp4",
          "-o",
          template,
          `https://www.youtube.com/watch?v=${videoId}`,
        ],
        { maxBuffer: 32 * 1024 * 1024, timeout: 600_000, windowsHide: true },
      );
    } catch (error) {
      throw new Error(cleanError(error));
    }

    if (isUsableFile(target)) return target;

    const candidates = fs
      .readdirSync(CACHE_DIR)
      .filter(
        (name) =>
          name.startsWith(`${videoId}.`) &&
          !name.endsWith(".part") &&
          !name.endsWith(".ytdl"),
      );
    if (!candidates.length) throw new Error("Hasil unduhan tidak ditemukan.");
    return path.join(CACHE_DIR, candidates[0]);
  })().finally(() => downloads.delete(videoId));
  downloads.set(videoId, promise);
  return promise;
}

async function prepareNewSlot(ticketId, slotNo, videoId) {
  const ticket = findTicket(ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === slotNo);
  if (!slot) return;

  const token = crypto.randomUUID();
  slot.prepareToken = token;

  try {
    const meta = await resolveMetadata(videoId);
    if (!prepareStillActive(ticketId, slotNo, token)) return;
    slot.title = meta.title;
    slot.duration = meta.duration;
    slot.thumbnail = meta.thumbnail;
    saveState();
    broadcast();

    const file = await ensureDownload(meta.videoId);
    if (!prepareStillActive(ticketId, slotNo, token)) return;

    Object.assign(slot, {
      videoId: meta.videoId,
      title: meta.title,
      duration: meta.duration,
      thumbnail: meta.thumbnail,
      file,
      status: "ready",
      error: null,
      prepareToken: null,
    });
    logEvent("slot.ready", {
      ticketId,
      number: ticket.number,
      slotNo,
      title: meta.title,
    });
    saveState();
    broadcast();
    if (!state.current) scheduleAdvance(0);
  } catch (error) {
    if (!prepareStillActive(ticketId, slotNo, token)) return;
    slot.status = "failed";
    slot.error = cleanError(error);
    slot.prepareToken = null;
    logEvent("slot.failed", {
      ticketId,
      number: ticket.number,
      slotNo,
      error: slot.error,
    });
    saveState();
    broadcast();
    if (!state.current) scheduleAdvance(0);
  }
}

async function prepareReplacement(ticketId, slotNo, videoId, token) {
  const ticket = findTicket(ticketId);
  const slot = findSlot(ticketId, slotNo);
  if (!ticket || !slot || !replacementStillActive(ticketId, slotNo, token)) return;

  try {
    const meta = await resolveMetadata(videoId);
    if (!replacementStillActive(ticketId, slotNo, token)) return;
    slot.pending.title = meta.title;
    slot.pending.duration = meta.duration;
    slot.pending.thumbnail = meta.thumbnail;
    saveState();
    broadcast();

    const file = await ensureDownload(meta.videoId);
    if (!replacementStillActive(ticketId, slotNo, token)) return;

    Object.assign(slot, {
      videoId: meta.videoId,
      title: meta.title,
      duration: meta.duration,
      thumbnail: meta.thumbnail,
      file,
      status: "ready",
      error: null,
      lastError: null,
      pending: null,
    });
    logEvent("slot.replaced", {
      ticketId,
      number: ticket.number,
      slotNo,
      title: meta.title,
    });
    saveState();
    broadcast();
    if (!state.current) scheduleAdvance(0);
  } catch (error) {
    if (!replacementStillActive(ticketId, slotNo, token)) return;
    slot.pending = null;
    slot.lastError = cleanError(error);
    if (!isUsableFile(slot.file)) {
      slot.status = "failed";
      slot.error = slot.lastError;
      slot.prepareToken = null;
    }
    logEvent("slot.replace_failed", {
      ticketId,
      number: ticket.number,
      slotNo,
      error: slot.lastError,
    });
    saveState();
    broadcast();
    if (!state.current) scheduleAdvance(0);
  }
}

function slotView(slot) {
  return {
    slotNo: slot.slotNo,
    videoId: slot.videoId,
    title: slot.title,
    duration: slot.duration,
    thumbnail: slot.thumbnail,
    status: slot.status,
    error: slot.error,
    lastError: slot.lastError || null,
    pending: slot.pending
      ? {
          title: slot.pending.title,
          duration: slot.pending.duration,
          status: slot.pending.status,
          error: slot.pending.error || null,
        }
      : null,
  };
}

function ticketView(ticket) {
  return {
    id: ticket.id,
    number: ticket.number,
    label: ticket.label,
    status: ticket.status,
    createdAt: ticket.createdAt,
    startedAt: ticket.startedAt || null,
    finishedAt: ticket.finishedAt || null,
    slots: ticket.slots.map(slotView),
  };
}

function currentView() {
  if (!state.current) return null;
  const ticket = findTicket(state.current.ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === state.current.slotNo);
  if (!ticket || !slot) return null;
  return {
    ticketId: ticket.id,
    number: ticket.number,
    label: ticket.label,
    slotNo: slot.slotNo,
    title: slot.title,
    duration: slot.duration,
    videoId: slot.videoId,
    mediaUrl: `/media/${ticket.id}/${slot.slotNo}?v=${encodeURIComponent(slot.videoId)}`,
    startedAt: state.current.startedAt,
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
    displayConnected: Boolean(current && seen && Date.now() - seen < DISPLAY_STALE_MS),
    displayLastSeenAt: seen ? new Date(seen).toISOString() : null,
    displayPlaying: Boolean(current?.displayPlaying),
    displayBlocked: Boolean(current?.displayBlocked),
  };
}

function publicState() {
  const activeStatuses = new Set(["waiting", "playing"]);
  const active = state.tickets
    .filter((ticket) => activeStatuses.has(ticket.status))
    .sort((a, b) => a.number - b.number);
  const history = state.tickets
    .filter((ticket) => !activeStatuses.has(ticket.status))
    .sort((a, b) => b.number - a.number)
    .slice(0, 12);

  return {
    session: {
      date: state.session.date,
      nextNumber: state.session.nextNumber,
    },
    current: currentView(),
    playback: playbackView(),
    queue: active.map(ticketView),
    history: history.map(ticketView),
    events: state.events.slice(-12),
    stats: {
      waiting: active.filter((ticket) => ticket.status === "waiting").length,
      done: state.tickets.filter((ticket) => ticket.status === "done").length,
    },
  };
}

const clients = new Set();

function sendToClients(payload) {
  for (const response of clients) {
    try {
      response.write(payload);
    } catch {
      clients.delete(response);
    }
  }
}

function broadcast() {
  sendToClients(`data: ${JSON.stringify(publicState())}\n\n`);
}

function broadcastPlayback() {
  sendToClients(`event: playback\ndata: ${JSON.stringify(playbackView())}\n\n`);
}

// Kalau layar berhenti melapor, kabari operator bahwa kontrol tidak akan sampai.
setInterval(() => {
  if (!state.current) return;
  if (Date.now() - lastDisplaySeen < DISPLAY_STALE_MS) return;
  broadcastPlayback();
}, 2000);

function findNext() {
  const active = state.tickets
    .filter((ticket) => ["waiting", "playing"].includes(ticket.status))
    .sort((a, b) => a.number - b.number);

  for (const ticket of active) {
    if (state.current && state.current.ticketId === ticket.id) continue;

    const slots = [...ticket.slots].sort((a, b) => a.slotNo - b.slotNo);
    for (const slot of slots) {
      if (slot.status === "playing") continue;
      if (slot.status === "ready") {
        if (slot.pending) return { wait: true, ticket };
        return { ticket, slot };
      }
      if (slot.status === "preparing" || slot.pending) {
        return { wait: true, ticket };
      }
    }

    if (!state.current || state.current.ticketId !== ticket.id) {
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
let advanceDeadline = 0;

function scheduleAdvance(delay = 0) {
  if (advanceTimer) return;
  advanceTimer = setTimeout(() => {
    advanceTimer = null;
    advance();
  }, Math.max(0, delay));
}

function advance() {
  if (state.current) return;
  const next = findNext();
  if (!next) {
    saveState();
    broadcast();
    return;
  }
  if (next.wait) {
    if (!advanceDeadline) {
      advanceDeadline = Date.now() + 120_000;
      saveState();
      broadcast();
    }
    if (Date.now() < advanceDeadline) {
      scheduleAdvance(1000);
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
  startSlot(next.ticket, next.slot);
}

function startSlot(ticket, slot) {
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
  };
  lastDisplaySeen = 0;
  ticket.status = "playing";
  ticket.startedAt = ticket.startedAt || state.current.startedAt;
  slot.status = "playing";
  slot.startedAt = state.current.startedAt;
  logEvent("slot.started", {
    ticketId: ticket.id,
    number: ticket.number,
    slotNo: slot.slotNo,
    title: slot.title,
  });
  saveState();
  broadcast();
}

function finishCurrent(nextStatus, message = "") {
  const current = state.current;
  if (!current) return null;
  const ticket = findTicket(current.ticketId);
  const slot = ticket?.slots.find((item) => item.slotNo === current.slotNo);
  state.current = null;
  lastDisplaySeen = 0;
  if (!ticket || !slot) return null;

  slot.status = nextStatus;
  slot.endedAt = nowIso();
  if (message) slot.error = message;

  const remaining = ticket.slots.some(
    (item) => ["ready", "preparing"].includes(item.status) || item.pending,
  );
  ticket.status = remaining ? "waiting" : "done";
  if (!remaining) ticket.finishedAt = nowIso();

  logEvent(`slot.${nextStatus}`, {
    ticketId: ticket.id,
    number: ticket.number,
    slotNo: slot.slotNo,
    title: slot.title,
    message: message || undefined,
  });
  saveState();
  broadcast();
  return ticket;
}

function endTicketAs(status, reason) {
  const current = state.current;
  const ticket = current ? findTicket(current.ticketId) : null;
  state.current = null;
  lastDisplaySeen = 0;
  if (!ticket) return null;

  for (const slot of ticket.slots) {
    slot.prepareToken = null;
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
  saveState();
  broadcast();
  return ticket;
}

function asyncHandler(handler) {
  return (request, response, next) => {
    Promise.resolve(handler(request, response, next)).catch(next);
  };
}

app.get("/api/config", (request, response) => {
  response.json({ tables: TABLES });
});

app.get("/api/state", (request, response) => {
  response.json(publicState());
});

app.get(
  "/api/search",
  asyncHandler(async (request, response) => {
    const query = String(request.query.q || "").trim();
    if (query.length < 2) {
      return response.status(400).json({ error: "Kata kunci minimal 2 karakter." });
    }
    try {
      const result = await searchYouTube(query, request.query.pitch);
      response.json(result);
    } catch (error) {
      response.status(502).json({ error: cleanError(error) });
    }
  }),
);

app.get("/api/events", (request, response) => {
  response.setHeader("Content-Type", "text/event-stream");
  response.setHeader("Cache-Control", "no-cache, no-transform");
  response.setHeader("Connection", "keep-alive");
  response.setHeader("X-Accel-Buffering", "no");
  response.flushHeaders();
  response.write(`data: ${JSON.stringify(publicState())}\n\n`);
  clients.add(response);

  const heartbeat = setInterval(() => {
    try {
      response.write(": ping\n\n");
    } catch {
      clearInterval(heartbeat);
      clients.delete(response);
    }
  }, 15_000);

  request.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(response);
  });
});

app.post(
  "/api/tickets",
  asyncHandler(async (request, response) => {
    const label = String(request.body?.label || "").trim().slice(0, 60);
    const rawSongs = Array.isArray(request.body?.songs) ? request.body.songs : [];
    if (rawSongs.length < 1 || rawSongs.length > 2) {
      return response.status(400).json({ error: "Isi 1 atau 2 lagu." });
    }

    const ids = rawSongs.map(parseYouTubeId);
    if (ids.some((id) => !id)) {
      return response.status(400).json({ error: "URL YouTube tidak valid." });
    }

    const number = state.session.nextNumber++;
    const ticket = {
      id: `tk_${crypto.randomUUID().slice(0, 8)}`,
      number,
      label: label || `Tiket ${String(number).padStart(3, "0")}`,
      status: "waiting",
      createdAt: nowIso(),
      slots: ids.map((videoId, index) => ({
        id: `sl_${crypto.randomUUID().slice(0, 8)}`,
        slotNo: index + 1,
        videoId,
        url: `https://www.youtube.com/watch?v=${videoId}`,
        title: "Menyiapkan...",
        duration: 0,
        thumbnail: "",
        file: null,
        status: "preparing",
        error: null,
        pending: null,
      })),
    };

    state.tickets.push(ticket);
    logEvent("ticket.created", {
      ticketId: ticket.id,
      number: ticket.number,
      label: ticket.label,
    });
    saveState();
    broadcast();

    for (const slot of ticket.slots) {
      void prepareNewSlot(ticket.id, slot.slotNo, slot.videoId);
    }

    response.status(201).json({ ticket: ticketView(ticket) });
  }),
);

app.post(
  "/api/tickets/:id/slots/:slotNo/replace",
  asyncHandler(async (request, response) => {
    const ticket = findTicket(request.params.id);
    const slotNo = Number(request.params.slotNo);
    const slot = ticket?.slots.find((item) => item.slotNo === slotNo);
    if (!ticket || !slot) {
      return response.status(404).json({ error: "Tiket atau slot tidak ditemukan." });
    }
    if (["done", "no_show", "void"].includes(ticket.status)) {
      return response.status(409).json({ error: "Tiket ini sudah selesai." });
    }
    if (["playing", "played", "skipped"].includes(slot.status)) {
      return response.status(409).json({ error: "Lagu ini sudah diputar atau dilewati." });
    }
    if (slot.pending) {
      return response.status(409).json({ error: "Slot ini sedang diganti." });
    }
    if (state.current?.ticketId === ticket.id && state.current.slotNo === slotNo) {
      return response.status(409).json({ error: "Lagu ini sedang diputar." });
    }

    const videoId = parseYouTubeId(request.body?.url);
    if (!videoId) {
      return response.status(400).json({ error: "URL YouTube tidak valid." });
    }

    // Batalkan persiapan lagu awal yang masih berjalan; pengganti mengambil alih slot.
    if (slot.status === "preparing") slot.prepareToken = null;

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
    });
    saveState();
    broadcast();
    void prepareReplacement(ticket.id, slotNo, videoId, slot.pending.token);
    response.json({ ok: true });
  }),
);

app.post("/api/play/next", (request, response) => {
  if (state.current) {
    return response.status(409).json({
      error: "Masih ada lagu yang sedang diputar.",
      current: currentView(),
    });
  }
  advance();
  if (state.current) return response.json({ current: currentView() });
  return response.status(202).json({
    waiting: true,
    message: "Belum ada lagu yang siap. Tunggu proses unduh selesai.",
  });
});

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

app.post("/api/play/progress", (request, response) => {
  const current = state.current;
  if (!current) {
    return response.status(409).json({ error: "Tidak ada lagu yang sedang diputar." });
  }
  const { ticketId, slotNo, position, seekId, playing, blocked } = request.body || {};
  if (ticketId !== current.ticketId || Number(slotNo) !== current.slotNo) {
    return response.status(409).json({ error: "Lagu sudah berganti." });
  }

  lastDisplaySeen = Date.now();
  current.displayPlaying = Boolean(playing);
  current.displayBlocked = Boolean(blocked);

  if (Number(seekId) !== (Number(current.seekId) || 0)) {
    return response.json({ ok: true, ignored: true });
  }

  const slot = currentSlot();
  const target = clampPlaybackPosition(position, Number(slot?.duration) || 0);
  if (target === null) {
    return response.status(400).json({ error: "Posisi tidak valid." });
  }
  current.position = target;
  current.positionAt = nowIso();
  broadcastPlayback();
  response.json({ ok: true });
});

app.post("/api/play/pause", (request, response) => {
  if (!state.current) {
    return response.status(409).json({ error: "Tidak ada lagu yang sedang diputar." });
  }
  state.current.paused = true;
  broadcastPlayback();
  response.json({ ok: true, playback: playbackView() });
});

app.post("/api/play/resume", (request, response) => {
  if (!state.current) {
    return response.status(409).json({ error: "Tidak ada lagu yang sedang diputar." });
  }
  state.current.paused = false;
  broadcastPlayback();
  response.json({ ok: true, playback: playbackView() });
});

app.post("/api/play/seek", (request, response) => {
  if (!state.current) {
    return response.status(409).json({ error: "Tidak ada lagu yang sedang diputar." });
  }
  const playback = seekCurrent(request.body?.position);
  if (!playback) {
    return response.status(400).json({ error: "Posisi tidak valid." });
  }
  response.json({ ok: true, playback });
});

app.post("/api/play/restart", (request, response) => {
  if (!state.current) {
    return response.status(409).json({ error: "Tidak ada lagu yang sedang diputar." });
  }
  response.json({ ok: true, playback: seekCurrent(0, { play: true }) });
});

app.post("/api/play/volume", (request, response) => {
  const volume = Number(request.body?.volume);
  if (Number.isFinite(volume)) {
    state.settings.volume = Math.max(0, Math.min(100, Math.round(volume)));
  }
  if (typeof request.body?.muted === "boolean") {
    state.settings.muted = request.body.muted;
  }
  saveState();
  broadcastPlayback();
  response.json({ ok: true, playback: playbackView() });
});

app.post("/api/play/ended", (request, response) => {
  if (!state.current) {
    return response.status(409).json({ error: "Tidak ada lagu yang sedang diputar." });
  }
  finishCurrent("played");
  scheduleAdvance(400);
  response.json({ ok: true });
});

app.post("/api/play/error", (request, response) => {
  if (!state.current) {
    return response.status(409).json({ error: "Tidak ada lagu yang sedang diputar." });
  }
  const message = String(request.body?.message || "Video gagal diputar.").slice(0, 320);
  finishCurrent("failed", message);
  scheduleAdvance(400);
  response.json({ ok: true });
});

app.post("/api/tickets/:id/skip", (request, response) => {
  const ticket = findTicket(request.params.id);
  if (!ticket) return response.status(404).json({ error: "Tiket tidak ditemukan." });
  if (state.current?.ticketId !== ticket.id) {
    return response.status(409).json({ error: "Hanya lagu yang sedang diputar yang bisa di-skip." });
  }
  finishCurrent("skipped");
  scheduleAdvance(400);
  response.json({ ok: true });
});

app.post("/api/tickets/:id/no-show", (request, response) => {
  const ticket = findTicket(request.params.id);
  if (!ticket) return response.status(404).json({ error: "Tiket tidak ditemukan." });
  if (!["waiting", "playing"].includes(ticket.status)) {
    return response.status(409).json({ error: "Tiket ini sudah selesai." });
  }
  if (state.current?.ticketId === ticket.id) {
    endTicketAs("no_show", "Tidak hadir saat dipanggil.");
    scheduleAdvance(400);
  } else {
    for (const slot of ticket.slots) {
      slot.prepareToken = null;
      if (["ready", "preparing", "failed"].includes(slot.status)) slot.status = "skipped";
      slot.pending = null;
    }
    ticket.status = "no_show";
    ticket.finishedAt = nowIso();
    logEvent("ticket.no_show", { ticketId: ticket.id, number: ticket.number });
    saveState();
    broadcast();
  }
  response.json({ ok: true });
});

app.post("/api/tickets/:id/void", (request, response) => {
  const ticket = findTicket(request.params.id);
  if (!ticket) return response.status(404).json({ error: "Tiket tidak ditemukan." });
  if (!["waiting", "playing"].includes(ticket.status)) {
    return response.status(409).json({ error: "Tiket ini sudah selesai." });
  }
  if (state.current?.ticketId === ticket.id) {
    endTicketAs("void", "Dibatalkan operator.");
    scheduleAdvance(400);
  } else {
    for (const slot of ticket.slots) {
      slot.prepareToken = null;
      if (["ready", "preparing", "failed"].includes(slot.status)) slot.status = "skipped";
      slot.pending = null;
    }
    ticket.status = "void";
    ticket.finishedAt = nowIso();
    logEvent("ticket.void", { ticketId: ticket.id, number: ticket.number });
    saveState();
    broadcast();
  }
  response.json({ ok: true });
});

app.post("/api/session/reset", (request, response) => {
  if (advanceTimer) {
    clearTimeout(advanceTimer);
    advanceTimer = null;
  }
  advanceDeadline = 0;
  const settings = state.settings;
  state = freshState();
  state.settings = settings;
  lastDisplaySeen = 0;
  saveState();
  broadcast();
  response.json({ ok: true });
});

app.get("/media/:ticketId/:slotNo", (request, response) => {
  const ticket = findTicket(request.params.ticketId);
  const slot = ticket?.slots.find(
    (item) => item.slotNo === Number(request.params.slotNo),
  );
  if (!slot?.file) {
    return response.status(404).json({ error: "File belum siap." });
  }

  const cacheRoot = path.resolve(CACHE_DIR) + path.sep;
  const file = path.resolve(slot.file);
  if (!file.startsWith(cacheRoot)) {
    return response.status(403).end();
  }

  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    return response.status(404).end();
  }

  response.setHeader("Accept-Ranges", "bytes");
  response.setHeader("Content-Type", mediaType(file));
  response.setHeader("Cache-Control", "no-store");

  const range = request.headers.range;
  if (!range) {
    response.setHeader("Content-Length", stat.size);
    fs.createReadStream(file).pipe(response);
    return;
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match) {
    response.status(416).setHeader("Content-Range", `bytes */${stat.size}`);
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
    response.status(416).setHeader("Content-Range", `bytes */${stat.size}`);
    return response.end();
  }

  end = Math.min(end, stat.size - 1);
  response.status(206);
  response.setHeader("Content-Range", `bytes ${start}-${end}/${stat.size}`);
  response.setHeader("Content-Length", end - start + 1);
  fs.createReadStream(file, { start, end }).pipe(response);
});

app.get("/display", (request, response) => {
  response.sendFile(path.join(ROOT, "public", "display.html"));
});

app.use((request, response) => {
  response.status(404).json({ error: "Tidak ditemukan." });
});

app.use((error, request, response, next) => {
  console.error("[server]", error);
  if (response.headersSent) return next(error);
  response.status(500).json({ error: cleanError(error) });
});

recoverAfterRestart();

if (
  state.tickets.some(
    (ticket) =>
      ticket.status === "waiting" &&
      ticket.slots.some((slot) => slot.status === "ready"),
  )
) {
  scheduleAdvance(0);
}

app.listen(PORT, "0.0.0.0", () => {
  console.log(`\nKaraoke prototype berjalan di http://localhost:${PORT}`);
  for (const [name, addresses] of Object.entries(os.networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family === "IPv4" && !address.internal) {
        console.log(`LAN ${name}: http://${address.address}:${PORT}`);
      }
    }
  }
  console.log(`Layar TV: http://localhost:${PORT}/display\n`);
  if (!fs.existsSync(YTDLP)) {
    console.warn(`[warning] yt-dlp tidak ditemukan di ${YTDLP}`);
    console.warn("Letakkan yt-dlp di tools/ atau set YTDLP_PATH.");
  }
  execFile("ffmpeg", ["-version"], { windowsHide: true }, (error) => {
    if (error) console.warn("[warning] ffmpeg tidak ditemukan di PATH.");
  });
});
