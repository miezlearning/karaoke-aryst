import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import v8 from "node:v8";
import { fileURLToPath } from "node:url";

const LOG_MAX_BYTES = 256 * 1024;
const LOG_LINE_MAX_CHARS = 280;
const TAIL_READ_BYTES = 16 * 1024;
const MAX_FINGERPRINTS = 32;
const DEDUPE_WINDOW_MS = 5 * 60_000;
const MAX_SEND_QUEUE = 5;
const MAX_MSG_CHARS = 3800;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_PENDING_FILES = 10;
const PENDING_MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const PENDING_MAX_BYTES = 12 * 1024;
const MAX_ARCHIVED_REPORTS = 3;
const MAX_REPORT_READ_BYTES = 2 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 64 * 1024;
const MONITOR_INTERVAL_MS = 30_000;
const HEARTBEAT_WRITE_MS = 60_000;
const PRE_OOM_COOLDOWN_MS = 10 * 60_000;
const PENDING_FLUSH_INTERVAL_MS = 5 * 60_000;
const PRE_OOM_HEAP_RATIO = 0.82;
const PRE_OOM_AFTER_HEAP_RATIO = 0.78;
const PRE_OOM_FREE_MEM_BYTES = 180 * 1024 * 1024;
const PRE_OOM_AFTER_FREE_MEM_BYTES = 200 * 1024 * 1024;

const NORMAL_EXIT_CODES = new Set([0, 3221225786, -1073741510]);
const REPORT_FILE_RE = /^report(?:\.\d+){4,6}\.json$/i;
const BOT_TOKEN_RE = /bot\d+:[A-Za-z0-9_-]{10,}/g;
const COOKIE_SID_RE = /karist_sid=[^;\s"'&]+/gi;
const AUTH_HEADER_RE = /Authorization:\s*[^\r\n]+/gi;

function ensureDir(dirPath) {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    return true;
  } catch {
    return false;
  }
}

function readJsonSafe(filePath, maxBytes = 64 * 1024) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size > maxBytes) return null;
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath, value) {
  const tmpPath = `${filePath}.${process.pid}.tmp`;
  try {
    ensureDir(path.dirname(filePath));
    fs.writeFileSync(tmpPath, JSON.stringify(value), "utf8");
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    try {
      fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup errors.
    }
    return false;
  }
}

function roundMB(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round((n / (1024 * 1024)) * 10) / 10;
}

function isNormalExitCode(code) {
  const n = Number(code);
  return Number.isFinite(n) && NORMAL_EXIT_CODES.has(n);
}

function formatExitCode(code) {
  const n = Number(code);
  if (!Number.isFinite(n)) return String(code ?? "-");
  if (n < 0 || n > 255) {
    const unsigned = n >>> 0;
    return `${n} (0x${unsigned.toString(16).toUpperCase()})`;
  }
  return String(n);
}

function truncateChars(text, maxChars) {
  const s = String(text ?? "");
  if (s.length <= maxChars) return s;
  return `${s.slice(0, Math.max(0, maxChars - 16))}\n...[dipotong]`;
}

function errorToText(err) {
  if (!err) return "Error tidak diketahui";
  if (typeof err === "string") return err;
  const msg = err.message || String(err);
  if (err.stack && typeof err.stack === "string") {
    const lines = err.stack.split(/\r?\n/).slice(0, 6).join("\n");
    return lines.length > msg.length ? lines : msg;
  }
  return msg;
}

function errorHeadline(err) {
  if (!err) return "Error tidak diketahui";
  if (typeof err === "string") return err.split(/\r?\n/)[0] || err;
  return String(err.message || err).split(/\r?\n/)[0] || "Error";
}

function normalizeFingerprint(tag, err) {
  const msg = errorHeadline(err)
    .toLowerCase()
    .replace(/\b\d{2,}\b/g, "#")
    .replace(/[0-9a-f]{8,}/g, "<hex>")
    .slice(0, 120);
  return `${tag}:${msg}`;
}

export function loadTelegramConfig(dataDir) {
  const fileCfg = readJsonSafe(path.join(dataDir, "telegram.json")) || {};
  const botToken = String(process.env.KARIST_TELEGRAM_BOT_TOKEN ?? fileCfg.botToken ?? "").trim();
  const chatId = String(process.env.KARIST_TELEGRAM_CHAT_ID ?? fileCfg.chatId ?? "").trim();
  const relayUrl = String(process.env.KARIST_TELEGRAM_RELAY_URL ?? fileCfg.relayUrl ?? "").trim();
  const relaySecret = String(
    process.env.KARIST_TELEGRAM_RELAY_SECRET ?? fileCfg.relaySecret ?? "",
  ).trim();
  const label = String(process.env.KARIST_TELEGRAM_LABEL ?? fileCfg.label ?? "").trim();
  const apiBase = String(
    process.env.KARIST_TELEGRAM_API_BASE ?? fileCfg.apiBase ?? "https://api.telegram.org",
  )
    .trim()
    .replace(/\/+$/, "");

  const hasDirect = Boolean(botToken && chatId);
  const hasRelay = Boolean(relayUrl);
  const enabled = fileCfg.enabled === false ? false : hasDirect || hasRelay;

  return {
    enabled,
    mode: hasRelay ? "relay" : hasDirect ? "direct" : "none",
    botToken,
    chatId,
    relayUrl,
    relaySecret,
    label,
    apiBase: apiBase || "https://api.telegram.org",
  };
}

function sanitizeText(input, secrets = []) {
  let out = String(input ?? "");
  for (const secret of secrets) {
    if (typeof secret === "string" && secret.length >= 6) {
      out = out.split(secret).join("[REDACTED]");
    }
  }
  out = out.replace(BOT_TOKEN_RE, "bot[REDACTED]");
  out = out.replace(COOKIE_SID_RE, "karist_sid=[REDACTED]");
  out = out.replace(AUTH_HEADER_RE, "Authorization: [REDACTED]");
  return out;
}

function readLogTail(logPath, maxLines = 20) {
  let fd = null;
  try {
    const stat = fs.statSync(logPath);
    if (!stat.isFile() || stat.size === 0) return [];
    const readSize = Math.min(stat.size, TAIL_READ_BYTES);
    const start = Math.max(0, stat.size - readSize);
    const buf = Buffer.allocUnsafe(readSize);
    fd = fs.openSync(logPath, "r");
    const bytesRead = fs.readSync(fd, buf, 0, readSize, start);
    if (bytesRead <= 0) return [];
    const text = buf.subarray(0, bytesRead).toString("utf8");
    const lines = text.split(/\r?\n/).filter(Boolean);
    if (start > 0 && lines.length > 0) lines.shift();
    return lines.slice(-maxLines);
  } catch {
    return [];
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors.
      }
    }
  }
}

function listUnprocessedReports(crashReportsDir) {
  try {
    const entries = fs.readdirSync(crashReportsDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && REPORT_FILE_RE.test(entry.name))
      .map((entry) => {
        const fullPath = path.join(crashReportsDir, entry.name);
        let mtimeMs = 0;
        let size = 0;
        try {
          const st = fs.statSync(fullPath);
          mtimeMs = st.mtimeMs;
          size = st.size;
        } catch {
          // Ignore disappeared file.
        }
        return { name: entry.name, path: fullPath, mtimeMs, size };
      })
      .sort((a, b) => a.mtimeMs - b.mtimeMs);
  } catch {
    return [];
  }
}

function archiveReports(crashReportsDir, reportFiles) {
  if (!reportFiles.length) return;
  const archiveDir = path.join(crashReportsDir, "archive");
  ensureDir(archiveDir);
  for (const file of reportFiles) {
    const dest = path.join(archiveDir, file.name);
    try {
      fs.renameSync(file.path, dest);
    } catch {
      try {
        fs.unlinkSync(file.path);
      } catch {
        // Ignore cleanup errors.
      }
    }
  }
  try {
    const archived = fs
      .readdirSync(archiveDir, { withFileTypes: true })
      .filter((e) => e.isFile() && REPORT_FILE_RE.test(e.name))
      .map((e) => {
        const fullPath = path.join(archiveDir, e.name);
        let mtimeMs = 0;
        try {
          mtimeMs = fs.statSync(fullPath).mtimeMs;
        } catch {
          // Ignore stat error.
        }
        return { path: fullPath, mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    for (const stale of archived.slice(MAX_ARCHIVED_REPORTS)) {
      try {
        fs.unlinkSync(stale.path);
      } catch {
        // Ignore delete error.
      }
    }
  } catch {
    // Ignore archive pruning errors.
  }
}

function summarizeCrashReport(filePath) {
  const raw = readJsonSafe(filePath, MAX_REPORT_READ_BYTES);
  if (!raw) return null;
  const header = raw.header || {};
  const heap = raw.javascriptHeap || {};
  const usage = raw.resourceUsage || {};

  const spaces = [];
  if (heap.heapSpaces && typeof heap.heapSpaces === "object") {
    for (const [name, info] of Object.entries(heap.heapSpaces)) {
      const used = Number(info?.used) || 0;
      if (used > 0) spaces.push({ name, usedMB: roundMB(used) });
    }
    spaces.sort((a, b) => b.usedMB - a.usedMB);
  }

  let jsStack = [];
  if (Array.isArray(raw.javascriptStack?.stack)) {
    jsStack = raw.javascriptStack.stack
      .map((line) => String(line || "").trim())
      .filter((line) => line && line !== "Unavailable." && line !== "No stack.")
      .slice(0, 6);
  }

  let nativeStack = [];
  if (!jsStack.length && Array.isArray(raw.nativeStack)) {
    nativeStack = raw.nativeStack
      .map((frame) => String(frame?.symbol || frame?.pc || "").trim())
      .filter(Boolean)
      .slice(0, 5);
  }

  const uvCounts = Object.create(null);
  if (Array.isArray(raw.libuv)) {
    for (const handle of raw.libuv) {
      const type = String(handle?.type || "").trim();
      if (!type) continue;
      if (handle?.is_active === false && handle?.is_referenced === false) continue;
      uvCounts[type] = (uvCounts[type] || 0) + 1;
    }
  }
  const uvSummary = Object.entries(uvCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([k, v]) => `${k}:${v}`)
    .join(", ");

  return {
    fileName: path.basename(filePath),
    event: String(header.event || "Fatal error").slice(0, 140),
    trigger: String(header.trigger || "Unknown").slice(0, 60),
    nodeVersion: String(header.nodeVersion || "").slice(0, 32),
    dumpEventTime: String(header.dumpEventTime || "").slice(0, 40),
    heapUsedMB: roundMB(heap.usedMemory),
    heapLimitMB: roundMB(heap.memoryLimit),
    externalMB: roundMB(heap.externalMemory),
    rssMB: roundMB(usage.rss),
    maxRssMB: roundMB(usage.maxRss),
    topSpaces: spaces.slice(0, 3),
    jsStack,
    nativeStack,
    uvSummary,
  };
}

function formatSnapshotLines(snap) {
  if (!snap || typeof snap !== "object") return [];
  const lines = [];
  const parts = [];
  if (snap.hlsCacheMB !== undefined) parts.push(`HLS=${snap.hlsCacheMB}MB`);
  if (snap.hlsSessions !== undefined) parts.push(`hlsSess=${snap.hlsSessions}`);
  if (snap.metadataCache !== undefined) parts.push(`meta=${snap.metadataCache}`);
  if (snap.searchCache !== undefined) parts.push(`search=${snap.searchCache}`);
  if (snap.streamUrlCache !== undefined) parts.push(`streamUrl=${snap.streamUrlCache}`);
  if (parts.length) lines.push(`Cache: ${parts.join(", ")}`);

  const ioParts = [];
  if (snap.sseClients !== undefined) ioParts.push(`SSE=${snap.sseClients}`);
  if (snap.displayClients !== undefined) ioParts.push(`TV=${snap.displayClients}`);
  if (snap.activeDownloads !== undefined) ioParts.push(`dl=${snap.activeDownloads}`);
  if (snap.activeBgmDownloads !== undefined) ioParts.push(`bgmDl=${snap.activeBgmDownloads}`);
  if (snap.activeYtDlpProcs !== undefined) ioParts.push(`ytdlp=${snap.activeYtDlpProcs}`);
  if (snap.tickets !== undefined) ioParts.push(`tiket=${snap.tickets}`);
  if (ioParts.length) lines.push(`Koneksi/Proses: ${ioParts.join(", ")}`);

  const modeParts = [];
  if (snap.playerMode) modeParts.push(`player=${snap.playerMode}`);
  if (snap.bgmPlaying !== undefined) modeParts.push(`bgm=${snap.bgmPlaying ? "play" : "stop"}`);
  if (snap.currentSong) modeParts.push(`lagu="${String(snap.currentSong).slice(0, 50)}"`);
  if (modeParts.length) lines.push(`Status: ${modeParts.join(", ")}`);
  return lines;
}

function listPendingFiles(pendingDir) {
  try {
    return fs
      .readdirSync(pendingDir, { withFileTypes: true })
      .filter((e) => e.isFile() && e.name.endsWith(".json"))
      .map((e) => {
        const fullPath = path.join(pendingDir, e.name);
        let mtimeMs = 0;
        try {
          mtimeMs = fs.statSync(fullPath).mtimeMs;
        } catch {
          // Ignore stat error.
        }
        return { name: e.name, path: fullPath, mtimeMs };
      })
      .sort((a, b) => a.mtimeMs - b.mtimeMs);
  } catch {
    return [];
  }
}

function prunePendingFiles(pendingDir, reserveSlots = 0) {
  const now = Date.now();
  const files = listPendingFiles(pendingDir);
  const kept = [];
  for (const file of files) {
    if (now - file.mtimeMs > PENDING_MAX_AGE_MS) {
      try {
        fs.unlinkSync(file.path);
      } catch {
        // Ignore delete error.
      }
      continue;
    }
    kept.push(file);
  }
  const maxKeep = Math.max(0, MAX_PENDING_FILES - reserveSlots);
  while (kept.length > maxKeep) {
    const oldest = kept.shift();
    try {
      fs.unlinkSync(oldest.path);
    } catch {
      // Ignore delete error.
    }
  }
  return kept.length;
}

function enqueuePendingPayload(pendingDir, payload) {
  ensureDir(pendingDir);
  prunePendingFiles(pendingDir, 1);
  const safePayload = {
    kind: String(payload.kind || "error").slice(0, 40),
    createdAt: new Date().toISOString(),
    text: truncateChars(payload.text || "", MAX_MSG_CHARS),
  };
  let serialized = JSON.stringify(safePayload);
  if (Buffer.byteLength(serialized, "utf8") > PENDING_MAX_BYTES) {
    safePayload.text = truncateChars(safePayload.text, 2000);
    serialized = JSON.stringify(safePayload);
  }
  const name = `${Date.now()}-${Math.floor(Math.random() * 1e6)}.json`;
  const target = path.join(pendingDir, name);
  try {
    fs.writeFileSync(target, serialized, "utf8");
    return true;
  } catch {
    return false;
  }
}

async function consumeResponse(res) {
  try {
    await res.text();
  } catch {
    try {
      await res.body?.cancel();
    } catch {
      // Ignore body cleanup errors.
    }
  }
}

async function sendTextPayload(cfg, text, kind = "error") {
  if (!cfg.enabled) return { ok: false, skipped: true, error: "Konfigurasi Telegram belum aktif." };
  const safeText = truncateChars(text, MAX_MSG_CHARS);
  const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);

  if (cfg.mode === "relay") {
    const headers = { "Content-Type": "application/json" };
    if (cfg.relaySecret) headers["X-Karist-Secret"] = cfg.relaySecret;
    let res;
    try {
      res = await fetch(cfg.relayUrl, {
        method: "POST",
        headers,
        body: JSON.stringify({
          source: "karist",
          kind,
          label: cfg.label || os.hostname(),
          host: os.hostname(),
          at: new Date().toISOString(),
          text: safeText,
        }),
        signal,
      });
      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        return { ok: false, error: `Relay HTTP ${res.status}: ${bodyText.slice(0, 120)}` };
      }
      await consumeResponse(res);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: errorHeadline(err) };
    }
  }

  const url = `${cfg.apiBase}/bot${cfg.botToken}/sendMessage`;
  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: cfg.chatId,
        text: safeText,
        disable_web_page_preview: true,
      }),
      signal,
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      return { ok: false, error: `Telegram HTTP ${res.status}: ${bodyText.slice(0, 160)}` };
    }
    await consumeResponse(res);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorHeadline(err) };
  }
}

async function sendDocumentPayload(cfg, filename, contentText, caption = "") {
  if (!cfg.enabled || cfg.mode !== "direct") return { ok: false, skipped: true };
  const safeContent = Buffer.from(String(contentText || ""), "utf8").subarray(0, MAX_DOCUMENT_BYTES);
  const form = new FormData();
  form.append("chat_id", cfg.chatId);
  if (caption) form.append("caption", truncateChars(caption, 200));
  form.append(
    "document",
    new Blob([safeContent], { type: "text/plain;charset=utf-8" }),
    filename,
  );
  const url = `${cfg.apiBase}/bot${cfg.botToken}/sendDocument`;
  try {
    const res = await fetch(url, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      const bodyText = await res.text().catch(() => "");
      return { ok: false, error: `sendDocument HTTP ${res.status}: ${bodyText.slice(0, 140)}` };
    }
    await consumeResponse(res);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: errorHeadline(err) };
  }
}

function buildDiagnosticAttachmentText({ summary, exitCode, session, heartbeat, tailLines }) {
  const lines = [
    "Karist Crash/OOM Diagnostic Report",
    `Generated: ${new Date().toISOString()}`,
    `Host: ${os.hostname()} (${process.platform}/${process.arch})`,
    `Exit Code: ${formatExitCode(exitCode)}`,
  ];
  if (session) {
    lines.push(
      `Session: pid=${session.pid ?? "-"} startedAt=${session.startedAt ?? "-"} outlet=${session.outlet ?? "-"} device=${session.deviceId ?? "-"}`,
    );
  }
  if (summary) {
    lines.push("");
    lines.push("[Diagnostic Report Summary]");
    lines.push(`File: ${summary.fileName}`);
    lines.push(`Event: ${summary.event}`);
    lines.push(`Trigger: ${summary.trigger}`);
    lines.push(`Node: ${summary.nodeVersion}`);
    lines.push(
      `Heap: ${summary.heapUsedMB} / ${summary.heapLimitMB} MB | External: ${summary.externalMB} MB | RSS: ${summary.rssMB} MB (max ${summary.maxRssMB} MB)`,
    );
    if (summary.topSpaces.length) {
      lines.push(
        `Top Spaces: ${summary.topSpaces.map((s) => `${s.name}=${s.usedMB}MB`).join(", ")}`,
      );
    }
    if (summary.uvSummary) lines.push(`Libuv Handles: ${summary.uvSummary}`);
    if (summary.jsStack.length) {
      lines.push("JS Stack:");
      for (const s of summary.jsStack) lines.push(`  ${s}`);
    } else if (summary.nativeStack.length) {
      lines.push("Native Stack:");
      for (const s of summary.nativeStack) lines.push(`  ${s}`);
    }
  }
  if (heartbeat) {
    lines.push("");
    lines.push("[Last Heartbeat]");
    lines.push(JSON.stringify(heartbeat));
  }
  if (tailLines.length) {
    lines.push("");
    lines.push("[Recent karist.log]");
    for (const l of tailLines) lines.push(l);
  }
  return lines.join("\n");
}

function buildCrashAlertMessage({
  cfg,
  exitCode,
  summary,
  session,
  heartbeat,
  tailLines,
  secrets,
}) {
  const isOom =
    summary?.trigger === "OOMError" ||
    /out of memory/i.test(summary?.event || "") ||
    (Number(exitCode) === 134 && (Number(heartbeat?.heapPct) || 0) >= 70);

  const label = cfg.label || session?.outlet || os.hostname();
  const title = isOom
    ? "[KARIST] OOM (Heap Out of Memory)"
    : "[KARIST] Server Berhenti Tidak Wajar";

  const lines = [
    title,
    `Lokasi: ${label} (${os.hostname()})`,
    `Waktu: ${new Date().toISOString()}`,
    `Exit code: ${formatExitCode(exitCode)}`,
  ];

  if (summary) {
    lines.push(`Event: ${summary.event}`);
    lines.push(`Trigger: ${summary.trigger} | Node ${summary.nodeVersion || "-"}`);
    lines.push(
      `Heap: ${summary.heapUsedMB}/${summary.heapLimitMB} MB | Ext: ${summary.externalMB} MB | RSS: ${summary.rssMB} MB`,
    );
    if (summary.topSpaces.length) {
      lines.push(
        `Heap Spaces: ${summary.topSpaces.map((s) => `${s.name}=${s.usedMB}MB`).join(", ")}`,
      );
    }
    if (summary.uvSummary) lines.push(`Handles: ${summary.uvSummary}`);
    if (summary.jsStack.length) {
      lines.push(`Stack: ${summary.jsStack.slice(0, 3).join(" | ")}`);
    } else if (summary.nativeStack.length) {
      lines.push(`Native: ${summary.nativeStack.slice(0, 3).join(" | ")}`);
    }
  } else if (heartbeat) {
    lines.push(
      `Heartbeat terakhir (${heartbeat.at || "-"}): heap ${heartbeat.heapUsedMB}/${heartbeat.heapLimitMB} MB (${heartbeat.heapPct}%), free OS ${heartbeat.freeMB} MB`,
    );
  }

  if (heartbeat?.snapshot) {
    lines.push(...formatSnapshotLines(heartbeat.snapshot));
  }

  if (tailLines.length) {
    lines.push("", "Log terakhir:");
    for (const line of tailLines.slice(-15)) {
      lines.push(line.slice(0, 180));
    }
  }

  return {
    isOom,
    text: truncateChars(sanitizeText(lines.join("\n"), secrets), MAX_MSG_CHARS),
  };
}

export async function runPostCrash(exitCode, options = {}) {
  const dataDir = path.resolve(
    options.dataDir || process.env.KARIST_DATA_DIR || path.join(process.cwd(), "data"),
  );
  const logsDir = path.join(dataDir, "logs");
  const pendingDir = path.join(logsDir, "pending");
  const crashReportsDir = path.join(dataDir, "crash-reports");
  const logPath = path.join(logsDir, "karist.log");
  const sessionPath = path.join(logsDir, "session.json");
  const heartbeatPath = path.join(logsDir, "heartbeat.json");

  const cfg = loadTelegramConfig(dataDir);
  const secrets = [cfg.botToken, cfg.relaySecret].filter(Boolean);
  const reports = listUnprocessedReports(crashReportsDir);
  const session = readJsonSafe(sessionPath);

  if (reports.length === 0 && (isNormalExitCode(exitCode) || session?.cleanExit === true)) {
    return { sent: false, skipped: true, reason: "clean-exit" };
  }

  const newestReport = reports.length ? reports[reports.length - 1] : null;
  const summary = newestReport ? summarizeCrashReport(newestReport.path) : null;
  const heartbeat = readJsonSafe(heartbeatPath);
  const tailLines = readLogTail(logPath, 20).map((l) => sanitizeText(l, secrets));

  const alert = buildCrashAlertMessage({
    cfg,
    exitCode,
    summary,
    session,
    heartbeat,
    tailLines,
    secrets,
  });

  if (!cfg.enabled) {
    archiveReports(crashReportsDir, reports);
    return { sent: false, skipped: true, reason: "disabled", isOom: alert.isOom };
  }

  const sendRes = await sendTextPayload(cfg, alert.text, alert.isOom ? "oom" : "crash");
  if (sendRes.ok) {
    if (summary && cfg.mode === "direct") {
      const docText = sanitizeText(
        buildDiagnosticAttachmentText({
          summary,
          exitCode,
          session,
          heartbeat,
          tailLines,
        }),
        secrets,
      );
      await sendDocumentPayload(
        cfg,
        `karist-crash-${Date.now()}.txt`,
        docText,
        `Diagnostic report: ${summary.fileName}`,
      );
    }
    archiveReports(crashReportsDir, reports);
    return { sent: true, isOom: alert.isOom, archived: reports.length };
  }

  enqueuePendingPayload(pendingDir, {
    kind: alert.isOom ? "oom" : "crash",
    text: alert.text,
  });
  archiveReports(crashReportsDir, reports);
  return { sent: false, queued: true, error: sendRes.error, isOom: alert.isOom };
}

export function createTelegramReporter(options = {}) {
  const dataDir = path.resolve(
    options.dataDir || process.env.KARIST_DATA_DIR || path.join(process.cwd(), "data"),
  );
  const logsDir = path.join(dataDir, "logs");
  const pendingDir = path.join(logsDir, "pending");
  const crashReportsDir = path.join(dataDir, "crash-reports");
  const logPath = path.join(logsDir, "karist.log");
  const prevLogPath = path.join(logsDir, "karist.prev.log");
  const sessionPath = path.join(logsDir, "session.json");
  const heartbeatPath = path.join(logsDir, "heartbeat.json");

  const getSnapshot = typeof options.getSnapshot === "function" ? options.getSnapshot : null;
  const onMemoryPressure =
    typeof options.onMemoryPressure === "function" ? options.onMemoryPressure : null;
  const getIdentity = typeof options.getIdentity === "function" ? options.getIdentity : null;
  const getExtraSecrets =
    typeof options.secretScrubs === "function" ? options.secretScrubs : () => [];

  ensureDir(crashReportsDir);
  ensureDir(logsDir);

  try {
    process.report.reportOnFatalError = true;
    process.report.directory = crashReportsDir;
  } catch {
    // Ignore if runtime disables process.report.
  }

  const cfg = loadTelegramConfig(dataDir);

  let logFileBytes = 0;
  try {
    logFileBytes = fs.statSync(logPath).size;
  } catch {
    logFileBytes = 0;
  }

  const recentFingerprints = new Map();
  const sendQueue = [];
  let sending = false;
  let droppedCount = 0;
  let monitorTimer = null;
  let startupTimer = null;
  let started = false;
  let flushingPending = false;
  let lastHeartbeatAt = 0;
  let lastPendingFlushAt = 0;
  let lastPreOomAlertAt = 0;
  let hasPending = listPendingFiles(pendingDir).length > 0;

  function activeSecrets() {
    const extra = getExtraSecrets();
    const list = [cfg.botToken, cfg.relaySecret];
    if (Array.isArray(extra)) {
      for (const s of extra) {
        if (s) list.push(String(s));
      }
    }
    return list.filter(Boolean);
  }

  function sanitize(text) {
    return sanitizeText(text, activeSecrets());
  }

  function appendLog(tag, text) {
    const cleanTag = String(tag || "info")
      .replace(/[^a-zA-Z0-9._-]/g, "")
      .slice(0, 20);
    const cleanedBody = sanitize(text)
      .replace(/\r?\n/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, LOG_LINE_MAX_CHARS);
    if (!cleanedBody) return;
    const line = `${new Date().toISOString()} [${cleanTag}] ${cleanedBody}\n`;
    const byteLen = Buffer.byteLength(line, "utf8");
    try {
      if (logFileBytes + byteLen > LOG_MAX_BYTES) {
        try {
          if (fs.existsSync(logPath)) {
            fs.renameSync(logPath, prevLogPath);
          }
        } catch {
          // If rename fails, truncate current file to stay bounded.
          try {
            fs.writeFileSync(logPath, "", "utf8");
          } catch {
            return;
          }
        }
        logFileBytes = 0;
      }
      fs.appendFileSync(logPath, line, "utf8");
      logFileBytes += byteLen;
    } catch {
      // Never throw from logging.
    }
  }

  function isDuplicate(fingerprint) {
    const now = Date.now();
    for (const [key, at] of recentFingerprints) {
      if (now - at >= DEDUPE_WINDOW_MS) {
        recentFingerprints.delete(key);
      }
    }
    const prev = recentFingerprints.get(fingerprint);
    if (prev !== undefined && now - prev < DEDUPE_WINDOW_MS) {
      return true;
    }
    while (recentFingerprints.size >= MAX_FINGERPRINTS) {
      const oldestKey = recentFingerprints.keys().next().value;
      if (oldestKey === undefined) break;
      recentFingerprints.delete(oldestKey);
    }
    recentFingerprints.set(fingerprint, now);
    return false;
  }

  function formatHeader(tag) {
    const identity = getIdentity?.() || {};
    const label = cfg.label || identity.outlet || os.hostname();
    return [
      `[KARIST] ${tag}`,
      `Lokasi: ${label} (${os.hostname()})`,
      `Waktu: ${new Date().toISOString()}`,
    ];
  }

  function processQueue() {
    if (sending || sendQueue.length === 0) return;
    sending = true;
    void (async () => {
      try {
        while (sendQueue.length > 0) {
          const item = sendQueue.shift();
          let body = item.text;
          if (droppedCount > 0) {
            body = truncateChars(
              `${body}\n(Catatan: ${droppedCount} alert sebelumnya dilewati karena batas antrean)`,
              MAX_MSG_CHARS,
            );
            droppedCount = 0;
          }
          const res = await sendTextPayload(cfg, body, item.kind);
          if (!res.ok && !res.skipped) {
            if (enqueuePendingPayload(pendingDir, { kind: item.kind, text: body })) {
              hasPending = true;
            }
          }
        }
      } finally {
        sending = false;
      }
    })();
  }

  function enqueueMessage(kind, text) {
    if (!cfg.enabled) return false;
    const safeText = truncateChars(sanitize(text), MAX_MSG_CHARS);
    if (sendQueue.length >= MAX_SEND_QUEUE) {
      droppedCount += 1;
      return false;
    }
    sendQueue.push({ kind: String(kind || "error").slice(0, 32), text: safeText });
    processQueue();
    return true;
  }

  function reportError(tag, err, context = null) {
    const cleanTag = String(tag || "error").slice(0, 40);
    const fullText = errorToText(err);
    appendLog(cleanTag, errorHeadline(err));
    if (!cfg.enabled) return false;

    const fingerprint = normalizeFingerprint(cleanTag, err);
    if (isDuplicate(fingerprint)) return false;

    const lines = [...formatHeader(cleanTag), sanitize(fullText)];
    if (context && typeof context === "object") {
      const ctxParts = [];
      for (const [k, v] of Object.entries(context).slice(0, 6)) {
        if (v === undefined || v === null || v === "") continue;
        ctxParts.push(`${k}=${String(v).slice(0, 80)}`);
      }
      if (ctxParts.length) lines.push(`Info: ${ctxParts.join(", ")}`);
    }
    return enqueueMessage(cleanTag, lines.join("\n"));
  }

  function writeHeartbeat(now = Date.now(), precomputed = null) {
    const mem = precomputed?.mem || process.memoryUsage();
    const heapLimit = precomputed?.heapLimit || v8.getHeapStatistics().heap_size_limit;
    const freeMem = precomputed?.freeMem ?? os.freemem();
    const totalMem = os.totalmem();
    const snapshot = precomputed?.snapshot ?? (getSnapshot ? getSnapshot() : null);
    const heapPct = heapLimit > 0 ? Math.round((mem.heapUsed / heapLimit) * 100) : 0;

    writeJsonAtomic(heartbeatPath, {
      at: new Date(now).toISOString(),
      pid: process.pid,
      uptimeSec: Math.round(process.uptime()),
      heapUsedMB: roundMB(mem.heapUsed),
      heapTotalMB: roundMB(mem.heapTotal),
      heapLimitMB: roundMB(heapLimit),
      heapPct,
      externalMB: roundMB(mem.external),
      rssMB: roundMB(mem.rss),
      freeMB: roundMB(freeMem),
      totalMB: roundMB(totalMem),
      snapshot,
    });
    lastHeartbeatAt = now;
  }

  function writeSessionMarker(cleanExit) {
    const identity = getIdentity?.() || {};
    writeJsonAtomic(sessionPath, {
      pid: process.pid,
      startedAt: startedAtIso,
      cleanExit: Boolean(cleanExit),
      host: os.hostname(),
      deviceId: identity.deviceId ? String(identity.deviceId).slice(0, 64) : "",
      outlet: identity.outlet ? String(identity.outlet).slice(0, 80) : "",
    });
  }

  const startedAtIso = new Date().toISOString();

  async function flushStartupPending() {
    if (!cfg.enabled || flushingPending) return;
    flushingPending = true;
    try {
      const leftoverReports = listUnprocessedReports(crashReportsDir);
      if (leftoverReports.length > 0) {
        const newest = leftoverReports[leftoverReports.length - 1];
        const summary = summarizeCrashReport(newest.path);
        const heartbeat = readJsonSafe(heartbeatPath);
        const session = readJsonSafe(sessionPath);
        const tailLines = readLogTail(logPath, 20).map((l) => sanitize(l));
        const alert = buildCrashAlertMessage({
          cfg,
          exitCode: 134,
          summary,
          session,
          heartbeat,
          tailLines,
          secrets: activeSecrets(),
        });
        const sendRes = await sendTextPayload(cfg, alert.text, alert.isOom ? "oom" : "crash");
        if (sendRes.ok) {
          if (summary && cfg.mode === "direct") {
            const docText = sanitize(
              buildDiagnosticAttachmentText({
                summary,
                exitCode: 134,
                session,
                heartbeat,
                tailLines,
              }),
            );
            await sendDocumentPayload(
              cfg,
              `karist-crash-${Date.now()}.txt`,
              docText,
              `Diagnostic report: ${summary.fileName}`,
            );
          }
          archiveReports(crashReportsDir, leftoverReports);
        } else {
          if (enqueuePendingPayload(pendingDir, { kind: alert.isOom ? "oom" : "crash", text: alert.text })) {
            hasPending = true;
          }
          archiveReports(crashReportsDir, leftoverReports);
          return;
        }
      }

      prunePendingFiles(pendingDir, 0);
      const pendingFiles = listPendingFiles(pendingDir);
      if (pendingFiles.length === 0) {
        hasPending = false;
        return;
      }
      hasPending = true;
      for (const file of pendingFiles) {
        const item = readJsonSafe(file.path, PENDING_MAX_BYTES * 2);
        if (!item || !item.text) {
          try {
            fs.unlinkSync(file.path);
          } catch {
            // Ignore delete error.
          }
          continue;
        }
        const res = await sendTextPayload(cfg, item.text, item.kind || "pending");
        if (!res.ok) {
          break;
        }
        try {
          fs.unlinkSync(file.path);
        } catch {
          // Ignore delete error.
        }
      }
      hasPending = listPendingFiles(pendingDir).length > 0;
    } finally {
      flushingPending = false;
      lastPendingFlushAt = Date.now();
    }
  }

  function monitorTick() {
    const now = Date.now();
    const mem = process.memoryUsage();
    const heapLimit = v8.getHeapStatistics().heap_size_limit;
    const freeMem = os.freemem();
    const heapRatio = heapLimit > 0 ? mem.heapUsed / heapLimit : 0;
    const underPressure = heapRatio >= PRE_OOM_HEAP_RATIO || freeMem < PRE_OOM_FREE_MEM_BYTES;

    if (underPressure) {
      try {
        onMemoryPressure?.();
      } catch {
        // Ignore pressure sweep errors.
      }
      const memAfter = process.memoryUsage();
      const freeAfter = os.freemem();
      const heapRatioAfter = heapLimit > 0 ? memAfter.heapUsed / heapLimit : 0;
      const snapshot = getSnapshot ? getSnapshot() : null;
      writeHeartbeat(now, { mem: memAfter, heapLimit, freeMem: freeAfter, snapshot });

      const stillHigh =
        heapRatioAfter >= PRE_OOM_AFTER_HEAP_RATIO || freeAfter < PRE_OOM_AFTER_FREE_MEM_BYTES;
      if (stillHigh && now - lastPreOomAlertAt >= PRE_OOM_COOLDOWN_MS) {
        lastPreOomAlertAt = now;
        const pctBefore = Math.round(heapRatio * 100);
        const pctAfter = Math.round(heapRatioAfter * 100);
        appendLog(
          "pre-oom",
          `Tekanan memori: heap ${roundMB(memAfter.heapUsed)}/${roundMB(heapLimit)} MB (${pctAfter}%), free OS ${roundMB(freeAfter)} MB`,
        );
        if (cfg.enabled) {
          const lines = [
            ...formatHeader("Peringatan Dini Memori (Pre-OOM)"),
            `Heap sebelum sweep: ${roundMB(mem.heapUsed)}/${roundMB(heapLimit)} MB (${pctBefore}%) | free OS: ${roundMB(freeMem)} MB`,
            `Heap sesudah sweep: ${roundMB(memAfter.heapUsed)}/${roundMB(heapLimit)} MB (${pctAfter}%) | free OS: ${roundMB(freeAfter)} MB`,
            `RSS: ${roundMB(memAfter.rss)} MB | External: ${roundMB(memAfter.external)} MB`,
            ...formatSnapshotLines(snapshot),
          ];
          const tail = readLogTail(logPath, 12);
          if (tail.length) {
            lines.push("", "Log terakhir:");
            for (const l of tail) lines.push(l.slice(0, 180));
          }
          enqueueMessage("pre-oom", lines.join("\n"));
        }
      }
    } else if (now - lastHeartbeatAt >= HEARTBEAT_WRITE_MS) {
      writeHeartbeat(now, { mem, heapLimit, freeMem });
    }

    if (cfg.enabled && hasPending && now - lastPendingFlushAt >= PENDING_FLUSH_INTERVAL_MS) {
      void flushStartupPending();
    }
  }

  function start() {
    if (started) return;
    started = true;
    writeSessionMarker(false);
    writeHeartbeat();
    appendLog("start", `Server mulai (pid=${process.pid}, telegram=${cfg.enabled ? cfg.mode : "off"})`);

    monitorTimer = setInterval(monitorTick, MONITOR_INTERVAL_MS);
    monitorTimer.unref?.();

    if (cfg.enabled) {
      startupTimer = setTimeout(() => {
        startupTimer = null;
        void flushStartupPending();
      }, 3000);
      startupTimer.unref?.();
    }
  }

  function markCleanShutdown() {
    writeSessionMarker(true);
    appendLog("shutdown", "Server berhenti normal");
  }

  function stop() {
    if (monitorTimer) {
      clearInterval(monitorTimer);
      monitorTimer = null;
    }
    if (startupTimer) {
      clearTimeout(startupTimer);
      startupTimer = null;
    }
  }

  function getDebugStats() {
    return {
      fingerprints: recentFingerprints.size,
      queueLength: sendQueue.length,
      droppedCount,
      logFileBytes,
      enabled: cfg.enabled,
      mode: cfg.mode,
    };
  }

  return {
    start,
    stop,
    markCleanShutdown,
    appendLog,
    reportError,
    flushStartupPending,
    isEnabled: () => cfg.enabled,
    getDebugStats,
  };
}

async function runCli() {
  const args = process.argv.slice(2);
  const dataDir = path.resolve(process.env.KARIST_DATA_DIR || path.join(process.cwd(), "data"));

  if (args[0] === "--post-crash") {
    const exitCode = args[1] !== undefined ? Number(args[1]) : 1;
    await runPostCrash(exitCode, { dataDir });
    return;
  }

  if (args[0] === "--test") {
    const cfg = loadTelegramConfig(dataDir);
    if (!cfg.enabled) {
      console.error(
        "[telegram] Belum dikonfigurasi. Isi data/telegram.json (botToken + chatId, atau relayUrl) atau set env var KARIST_TELEGRAM_*.",
      );
      process.exitCode = 1;
      return;
    }
    const label = cfg.label || os.hostname();
    const res = await sendTextPayload(
      cfg,
      [
        "[KARIST] Uji Notifikasi Telegram Berhasil",
        `Lokasi: ${label} (${os.hostname()})`,
        `Mode: ${cfg.mode}`,
        `Waktu: ${new Date().toISOString()}`,
      ].join("\n"),
      "test",
    );
    if (res.ok) {
      console.log(`[telegram] Berhasil mengirim pesan uji (${cfg.mode}).`);
    } else {
      console.error(`[telegram] Gagal mengirim pesan uji: ${res.error}`);
      process.exitCode = 1;
    }
    return;
  }

  console.error("Pemakaian: node telegram-reporter.js [--test | --post-crash <exitCode>]");
  process.exitCode = 1;
}

const isMain =
  Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli().catch((err) => {
    console.error("[telegram]", errorHeadline(err));
    process.exitCode = 1;
  });
}
