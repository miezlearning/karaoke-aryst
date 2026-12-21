import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { execFileSync, spawn } from "node:child_process";
import {
  buildBellOverlay,
  buildDockOverlay,
  buildErrorOverlay,
  buildIdleOverlay,
  buildIntroOverlay,
  buildLoadingOverlay,
  buildPauseOverlay,
  buildSearchOverlay,
  ensureChimeWav,
} from "./native-osd.js";

function isNonEmptyFile(filePath) {
  if (!filePath) return false;
  try {
    return fs.statSync(filePath).size > 0;
  } catch {
    return false;
  }
}

const MPV_SCAN_SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".cache",
  "temp",
  "$recycle.bin",
  "windows",
  "microsoft",
  "google",
  "chromium",
  "bravesoftware",
  "mozilla",
  "npm-cache",
  "cache",
  "system volume information",
]);

function readSavedMpvPath(dataDir) {
  if (!dataDir) return null;
  const file = path.join(dataDir, ".mpv-path");
  try {
    if (!fs.existsSync(file)) return null;
    const line = String(fs.readFileSync(file, "utf8"))
      .split(/\r?\n/)
      .map((s) => s.trim())
      .find(Boolean);
    return line && isNonEmptyFile(line) ? line : null;
  } catch {
    return null;
  }
}

function saveMpvPath(dataDir, exePath) {
  if (!dataDir || !exePath) return;
  try {
    if (!fs.existsSync(dataDir)) return;
    fs.writeFileSync(path.join(dataDir, ".mpv-path"), `${exePath}\n`, "utf8");
  } catch {
    // Abaikan jika folder data tidak bisa ditulis.
  }
}

function scanForMpvExe(rootDir, maxDepth = 4, exeName = "mpv.exe") {
  if (!rootDir) return null;
  try {
    if (!fs.existsSync(rootDir)) return null;
  } catch {
    return null;
  }
  const targetLower = exeName.toLowerCase();
  const stack = [{ dir: rootDir, depth: 0 }];
  while (stack.length) {
    const { dir, depth } = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const name = entry.name;
      const full = path.join(dir, name);
      if (entry.isFile() && name.toLowerCase() === targetLower && isNonEmptyFile(full)) {
        return full;
      }
    }
    if (depth >= maxDepth) continue;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (MPV_SCAN_SKIP_DIRS.has(entry.name.toLowerCase())) continue;
      stack.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
    }
  }
  return null;
}

export function findMpvBinary(toolsDir, dataDir = null) {
  const envPath = String(process.env.MPV_PATH || "").trim();
  if (envPath) {
    if (isNonEmptyFile(envPath)) {
      return { exe: envPath, source: "env" };
    }
    return null;
  }

  const exeName = process.platform === "win32" ? "mpv.exe" : "mpv";

  // 1. Path tersimpan di data\.mpv-path
  const saved = readSavedMpvPath(dataDir);
  if (saved && verifyMpvBinary(saved, toolsDir).ok) {
    return { exe: saved, source: "saved" };
  }

  // 2. Folder portabel tools\mpv\ dan subfolder langsung tools\*\mpv.exe
  if (toolsDir) {
    const portable = path.join(toolsDir, "mpv", exeName);
    if (isNonEmptyFile(portable) && verifyMpvBinary(portable, toolsDir).ok) {
      return { exe: portable, source: "portable" };
    }
    const inTools = scanForMpvExe(toolsDir, 2, exeName);
    if (inTools && verifyMpvBinary(inTools, toolsDir).ok) {
      return { exe: inTools, source: "portable" };
    }
  }

  const rememberAndReturn = (exe, source) => {
    if (!verifyMpvBinary(exe, toolsDir).ok) return null;
    saveMpvPath(dataDir, exe);
    return { exe, source };
  };

  // 3. PATH sistem (where / which)
  try {
    const cmd = process.platform === "win32" ? "where" : "which";
    const out = execFileSync(cmd, ["mpv"], {
      windowsHide: true,
      encoding: "utf8",
      timeout: 3000,
    });
    const first = String(out || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (first && isNonEmptyFile(first)) {
      const hit = rememberAndReturn(first, "path");
      if (hit) return hit;
    }
  } catch {
    // mpv tidak ditemukan di PATH.
  }

  if (process.platform !== "win32") return null;

  const userProfile = process.env.USERPROFILE || "";
  const localAppData = process.env.LOCALAPPDATA || "";
  const pf = process.env.ProgramFiles || "C:\\Program Files";
  const pf86 = process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)";

  // 4. Cek lokasi instalasi umum secara instan
  const directCandidates = [
    "C:\\mpv\\mpv.exe",
    "D:\\mpv\\mpv.exe",
    "E:\\mpv\\mpv.exe",
    path.join(pf, "mpv", "mpv.exe"),
    path.join(pf86, "mpv", "mpv.exe"),
    path.join(pf, "mpv.net", "mpv.exe"),
    localAppData ? path.join(localAppData, "Programs", "mpv", "mpv.exe") : "",
    localAppData ? path.join(localAppData, "mpv", "mpv.exe") : "",
    userProfile ? path.join(userProfile, "scoop", "shims", "mpv.exe") : "",
    userProfile ? path.join(userProfile, "scoop", "apps", "mpv", "current", "mpv.exe") : "",
    "C:\\ProgramData\\chocolatey\\bin\\mpv.exe",
  ].filter(Boolean);

  for (const candidate of directCandidates) {
    if (isNonEmptyFile(candidate)) {
      const hit = rememberAndReturn(candidate, "detected");
      if (hit) return hit;
    }
  }

  // 5. Pindai cepat folder pengguna (Downloads, Desktop, Documents, WinGet, Programs)
  const scanRoots = [
    userProfile ? path.join(userProfile, "Downloads") : "",
    userProfile ? path.join(userProfile, "Desktop") : "",
    userProfile ? path.join(userProfile, "Documents") : "",
    localAppData ? path.join(localAppData, "Programs") : "",
    localAppData ? path.join(localAppData, "Microsoft", "WinGet", "Packages") : "",
  ].filter(Boolean);

  for (const root of scanRoots) {
    const found = scanForMpvExe(root, 4, exeName);
    if (found) {
      const hit = rememberAndReturn(found, "detected");
      if (hit) return hit;
    }
  }

  // 6. Cek subfolder bertema *mpv* di Program Files dan root drive
  for (const parent of [pf, pf86, "C:\\", "D:\\", "E:\\"]) {
    let entries;
    try {
      entries = fs.readdirSync(parent, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || !/mpv/i.test(entry.name)) continue;
      const found = scanForMpvExe(path.join(parent, entry.name), 3, exeName);
      if (found) {
        const hit = rememberAndReturn(found, "detected");
        if (hit) return hit;
      }
    }
  }

  return null;
}

function getPeArch(filePath) {
  if (!isNonEmptyFile(filePath)) return null;
  let fd = null;
  try {
    fd = fs.openSync(filePath, "r");
    const header = Buffer.alloc(64);
    if (fs.readSync(fd, header, 0, 64, 0) < 64) return null;
    const peOffset = header.readInt32LE(0x3c);
    if (peOffset < 0) return null;
    const pe = Buffer.alloc(6);
    if (fs.readSync(fd, pe, 0, 6, peOffset) < 6) return null;
    if (pe.readUInt32LE(0) !== 0x00004550) return null;
    const machine = pe.readUInt16LE(4);
    if (machine === 0x8664) return "x64";
    if (machine === 0x014c) return "x86";
    return null;
  } catch {
    return null;
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function getEnvPathInfo(env) {
  const pathKey = Object.keys(env).find((k) => k.toLowerCase() === "path") || "PATH";
  return { key: pathKey, value: String(env[pathKey] || "") };
}

function resolveMpvVulkanEnv(exePath, toolsDir = null) {
  if (process.platform !== "win32") {
    return { ok: true, env: process.env };
  }

  const osIs64 =
    process.arch === "x64" ||
    process.arch === "arm64" ||
    Boolean(process.env.PROCESSOR_ARCHITEW6432);
  const arch = getPeArch(exePath) || (osIs64 ? "x64" : "x86");
  const matchesArch = (dllPath) => isNonEmptyFile(dllPath) && getPeArch(dllPath) === arch;

  // 1. Folder yang sama dengan mpv.exe
  if (matchesArch(path.join(path.dirname(exePath), "vulkan-1.dll"))) {
    return { ok: true, env: process.env };
  }

  // 2. Folder sistem Windows
  const sysRoot = process.env.SystemRoot || "C:\\Windows";
  const sysCandidates = [];
  if (osIs64) {
    if (arch === "x64") {
      if (process.arch === "ia32") {
        sysCandidates.push(path.join(sysRoot, "Sysnative", "vulkan-1.dll"));
      }
      sysCandidates.push(path.join(sysRoot, "System32", "vulkan-1.dll"));
    } else if (arch === "x86") {
      sysCandidates.push(path.join(sysRoot, "SysWOW64", "vulkan-1.dll"));
    }
  } else {
    sysCandidates.push(path.join(sysRoot, "System32", "vulkan-1.dll"));
  }
  if (sysCandidates.some(matchesArch)) {
    return { ok: true, env: process.env };
  }

  // 3. Direktori yang sudah ada di PATH
  const pathInfo = getEnvPathInfo(process.env);
  for (const entry of pathInfo.value.split(";")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    if (matchesArch(path.join(trimmed, "vulkan-1.dll"))) {
      return { ok: true, env: process.env };
    }
  }

  // 4. Salinan portabel di tools\mpv atau tools\browser
  const baseTools = toolsDir || path.join(process.cwd(), "tools");
  const bundledDirs = [path.join(baseTools, "mpv"), path.join(baseTools, "browser")];
  for (const dllDir of bundledDirs) {
    if (matchesArch(path.join(dllDir, "vulkan-1.dll"))) {
      const nextEnv = { ...process.env };
      nextEnv[pathInfo.key] = pathInfo.value ? `${dllDir};${pathInfo.value}` : dllDir;
      return { ok: true, env: nextEnv };
    }
  }

  return {
    ok: false,
    error:
      "Komponen vulkan-1.dll belum ada di PC ini. Jalankan Mulai-Karist.bat lalu pilih Native Player mpv untuk memasang vulkan-1.dll otomatis.",
  };
}

export function verifyMpvBinary(exePath, toolsDir = null) {
  if (!isNonEmptyFile(exePath)) {
    return { ok: false, error: `File mpv tidak ditemukan atau kosong: ${exePath || "-"}` };
  }
  const vk = resolveMpvVulkanEnv(exePath, toolsDir);
  if (!vk.ok) {
    return { ok: false, error: vk.error };
  }
  try {
    const out = execFileSync(exePath, ["--no-config", "--version"], {
      windowsHide: true,
      encoding: "utf8",
      timeout: 4000,
      env: vk.env,
    });
    const firstLine = String(out || "").split(/\r?\n/).find(Boolean)?.trim() || "mpv";
    return { ok: true, version: firstLine };
  } catch (error) {
    const detail = String(error?.message || error).split(/\r?\n/)[0].slice(0, 180);
    return { ok: false, error: `mpv gagal dijalankan (${detail})` };
  }
}

export function createNativePlayer({
  exe,
  toolsDir = null,
  lowMem = false,
  port,
  internalToken,
  onConnected,
  onDisconnected,
  onProgress,
  onTrackEnded,
  onTrackError,
  onBgmProgress,
  onBgmEnded,
  log = console.log,
}) {
  let child = null;
  let socket = null;
  let connected = false;
  let shuttingDown = false;
  let launchSeq = 0;
  let pipePath = "";
  let recvBuffer = "";
  let reqSeq = 1;

  let activeMode = "idle"; // "idle" | "karaoke" | "intro" | "bgm"
  let activeKey = "";
  let activeMeta = null;
  let activeLoadSeq = 0;
  let activeEntryId = null;
  let activeFileLoaded = false;
  let awaitingFirstFrame = false;
  let pendingLoadReqId = null;
  let pendingReplaceCount = 0;
  let lastSeekId = -1;
  let lastBgmSeekId = -1;
  let targetVolume = null;
  let targetMuted = null;
  let observedVolume = null;
  let observedMuted = null;
  let lastVolumeSentAt = 0;
  let lastMuteSentAt = 0;
  let volumeCheckTimer = null;
  let targetAf = null;
  let lastPaused = null;
  let lastBottomMargin = 0;
  let lastDockDrawAt = 0;
  let lastDockForceKey = "";
  let lastProgressSentAt = 0;
  let lastBgmProgressSentAt = 0;

  let introTimer = null;
  let idleTimer = null;
  let bellTimer = null;
  let idleTick = 0;
  let lastSnapshot = null;
  let lastNextUpKey = "";
  let nextUpChangedAt = 0;
  let currentLivePos = 0;
  let bgmLivePos = 0;

  const overlayCache = new Map();
  const pendingReplies = new Map();

  function clearIntroTimer() {
    if (introTimer) {
      clearInterval(introTimer);
      introTimer = null;
    }
  }

  function clearIdleTimer() {
    if (idleTimer) {
      clearInterval(idleTimer);
      idleTimer = null;
    }
  }

  function clearBellTimer() {
    if (bellTimer) {
      clearTimeout(bellTimer);
      bellTimer = null;
    }
  }

  function clearVolumeCheckTimer() {
    if (volumeCheckTimer) {
      clearTimeout(volumeCheckTimer);
      volumeCheckTimer = null;
    }
  }

  function sendCommand(command, { droppable = false } = {}) {
    if (!connected || !socket || socket.destroyed) return 0;
    if (droppable && socket.writableLength > 256 * 1024) return 0;
    const id = reqSeq++;
    try {
      const payload = JSON.stringify({ command, request_id: id }) + "\n";
      socket.write(payload);
      return id;
    } catch {
      return 0;
    }
  }

  function issueLoadFile(target) {
    const reqId = sendCommand(["loadfile", target, "replace"]);
    pendingLoadReqId = reqId || null;
    activeEntryId = null;
    return reqId;
  }

  function sendCommandAsync(command, timeoutMs = 4000) {
    if (!connected || !socket || socket.destroyed) {
      return Promise.reject(new Error("mpv belum terhubung"));
    }
    const id = reqSeq++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingReplies.delete(id);
        reject(new Error("mpv IPC timeout"));
      }, timeoutMs);
      pendingReplies.set(id, { resolve, reject, timer });
      try {
        socket.write(JSON.stringify({ command, request_id: id }) + "\n");
      } catch (err) {
        clearTimeout(timer);
        pendingReplies.delete(id);
        reject(err);
      }
    });
  }

  function setOverlay(id, assData, z = 0, { droppable = false } = {}) {
    if (!connected) return;
    if (!assData) {
      clearOverlay(id);
      return;
    }
    if (overlayCache.get(id) === assData) return;
    const reqId = sendCommand(
      {
        name: "osd-overlay",
        id,
        format: "ass-events",
        data: assData,
        res_x: 1920,
        res_y: 1080,
        z,
      },
      { droppable },
    );
    if (reqId) overlayCache.set(id, assData);
  }

  function clearOverlay(id) {
    if (!connected) return;
    if (!overlayCache.has(id)) return;
    overlayCache.delete(id);
    sendCommand({
      name: "osd-overlay",
      id,
      format: "none",
      data: "",
    });
  }

  function clearAllTimersAndCache() {
    clearIntroTimer();
    clearIdleTimer();
    clearBellTimer();
    clearVolumeCheckTimer();
    overlayCache.clear();
    for (const [id, entry] of pendingReplies) {
      clearTimeout(entry.timer);
      entry.reject(new Error("mpv terputus"));
      pendingReplies.delete(id);
    }
  }

  function resetPlaybackState() {
    clearAllTimersAndCache();
    activeMode = "idle";
    activeKey = "";
    activeMeta = null;
    activeEntryId = null;
    activeFileLoaded = false;
    awaitingFirstFrame = false;
    pendingLoadReqId = null;
    pendingReplaceCount = 0;
    lastSeekId = -1;
    lastBgmSeekId = -1;
    targetVolume = null;
    targetMuted = null;
    observedVolume = null;
    observedMuted = null;
    lastVolumeSentAt = 0;
    lastMuteSentAt = 0;
    targetAf = null;
    lastPaused = null;
    lastBottomMargin = 0;
    lastDockDrawAt = 0;
    lastDockForceKey = "";
    lastSnapshot = null;
    currentLivePos = 0;
    bgmLivePos = 0;
  }

  function shouldShowDock(snap) {
    const current = snap?.current;
    if (!current || current.playbackError) return false;
    const mode = snap?.settings?.tickerMode || "smart";
    if (mode === "off") return false;
    if (mode === "always") return true;
    const duration = Math.max(0, Number(current.duration) || 0);
    const pos = Math.max(0, Number(currentLivePos) || Number(snap?.playback?.position) || 0);
    if (snap?.playback?.paused) return true;
    if (pos <= 15) return true;
    if (duration > 0 && duration - pos <= 25) return true;
    if (nextUpChangedAt > 0 && Date.now() - nextUpChangedAt <= 10_000) return true;
    return false;
  }

  function applyVideoBottomMargin(ratio) {
    const target = Math.max(0, Math.min(0.4, Number(ratio) || 0));
    if (Math.abs(target - lastBottomMargin) < 0.001) return;
    lastBottomMargin = target;
    sendCommand(["set_property", "video-margin-ratio-bottom", target]);
  }

  function updateDockLayer(snap, { force = false } = {}) {
    if (shouldShowDock(snap)) {
      const forceKey = `${snap?.current?.ticketId}:${snap?.current?.slotNo}:${snap?.current?.title || ""}:${Boolean(snap?.playback?.paused)}:${lastNextUpKey}:${Boolean(snap?.nextUp?.sameTicket)}:${snap?.settings?.tickerMode || "smart"}`;
      const now = Date.now();
      if (!force && forceKey === lastDockForceKey && now - lastDockDrawAt < 500) {
        return;
      }
      lastDockDrawAt = now;
      lastDockForceKey = forceKey;
      applyVideoBottomMargin(0.126);
      const dockAss = buildDockOverlay({
        current: snap.current,
        playback: { ...(snap.playback || {}), position: currentLivePos },
        nextUp: snap.nextUp || null,
      });
      setOverlay(2, dockAss, 20, { droppable: !force });
    } else {
      lastDockForceKey = "";
      lastDockDrawAt = 0;
      applyVideoBottomMargin(0);
      clearOverlay(2);
    }
  }

  function startIdleLoop() {
    if (idleTimer) return;
    const draw = (droppable = true) => {
      if (!connected || !lastSnapshot) return;
      if (lastSnapshot.intro || lastSnapshot.current) {
        clearIdleTimer();
        return;
      }
      idleTick += 1;
      const bgmWithPos = lastSnapshot.bgm
        ? { ...lastSnapshot.bgm, position: bgmLivePos }
        : null;
      setOverlay(
        1,
        buildIdleOverlay({
          bgm: bgmWithPos,
          nextUp: lastSnapshot.nextUp || null,
          queueCount: lastSnapshot.queueCount || 0,
          tick: idleTick,
        }),
        10,
        { droppable },
      );
    };
    draw(false);
    idleTimer = setInterval(() => draw(true), 500);
  }

  function revealKaraokeVideoIfReady() {
    if (!awaitingFirstFrame || activeMode !== "karaoke") return;
    awaitingFirstFrame = false;
    if (lastPaused) {
      setOverlay(1, buildPauseOverlay(), 10);
    } else {
      clearOverlay(1);
    }
    if (lastSnapshot?.current && !lastSnapshot.current.playbackError) {
      updateDockLayer(lastSnapshot, { force: true });
    }
  }

  function startIntroLoop(intro) {
    clearIdleTimer();
    clearIntroTimer();
    const draw = () => {
      if (!connected || !lastSnapshot?.intro || lastSnapshot.current) {
        clearIntroTimer();
        return;
      }
      setOverlay(1, buildIntroOverlay(lastSnapshot.intro), 10, { droppable: true });
    };
    setOverlay(1, buildIntroOverlay(intro), 10);
    introTimer = setInterval(draw, 150);
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== "object") return;

    if (msg.request_id && pendingReplies.has(msg.request_id)) {
      const entry = pendingReplies.get(msg.request_id);
      pendingReplies.delete(msg.request_id);
      clearTimeout(entry.timer);
      if (msg.error && msg.error !== "success") {
        entry.reject(new Error(String(msg.error)));
      } else {
        entry.resolve(msg.data);
      }
      return;
    }

    if (msg.request_id && msg.request_id === pendingLoadReqId) {
      pendingLoadReqId = null;
      if (!msg.error || msg.error === "success") {
        const entryId = Number(msg.data?.playlist_entry_id);
        activeEntryId = Number.isInteger(entryId) && entryId > 0 ? entryId : null;
      }
      return;
    }

    if (msg.event === "start-file") {
      const entryId = Number(msg.playlist_entry_id);
      if (pendingLoadReqId === null && activeEntryId === null && Number.isInteger(entryId) && entryId > 0) {
        activeEntryId = entryId;
      }
      return;
    }

    if (msg.event === "end-file") {
      const reason = String(msg.reason || "");
      if (reason === "stop" || reason === "redirect") {
        if (pendingReplaceCount > 0) pendingReplaceCount -= 1;
        return;
      }
      if (reason === "quit") return;

      // Race guard: abaikan end-file lama saat loadfile baru belum dikonfirmasi mpv.
      if (pendingLoadReqId !== null) return;
      const eventEntryId = Number(msg.playlist_entry_id);
      if (activeEntryId !== null && Number.isInteger(eventEntryId) && eventEntryId > 0 && eventEntryId !== activeEntryId) {
        return;
      }

      const mode = activeMode;
      const meta = activeMeta ? { ...activeMeta } : null;
      if (mode === "intro") {
        // Selesai memutar efek suara chime intro; abaikan agar tidak memicu end-file lagu.
        return;
      }
      if (reason === "eof") {
        if (mode === "karaoke" && meta) {
          activeMode = "idle";
          activeKey = "";
          activeMeta = null;
          activeEntryId = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          onTrackEnded?.(meta);
        } else if (mode === "bgm" && meta) {
          activeMode = "idle";
          activeKey = "";
          activeMeta = null;
          activeEntryId = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          onBgmEnded?.(meta);
        }
        return;
      }
      if (reason === "error") {
        const message = String(msg.file_error || "Native Player (mpv) gagal memutar video.").slice(0, 320);
        if (mode === "karaoke" && meta) {
          activeMode = "idle";
          activeMeta = null;
          activeEntryId = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          onTrackError?.({ ...meta, message });
        } else if (mode === "bgm" && meta) {
          activeMode = "idle";
          activeKey = "";
          activeMeta = null;
          activeEntryId = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          onBgmEnded?.(meta);
        }
      }
      return;
    }

    if (msg.event === "file-loaded") {
      if (targetVolume !== null) {
        applyVolume(targetVolume, targetMuted, { force: true });
      }
      if (pendingLoadReqId === null && activeMode === "karaoke") {
        activeFileLoaded = true;
      }
      return;
    }

    if (msg.event === "playback-restart") {
      if (pendingLoadReqId === null && activeMode === "karaoke" && activeFileLoaded && awaitingFirstFrame) {
        revealKaraokeVideoIfReady();
      }
      return;
    }

    if (msg.event === "audio-reconfig") {
      if (targetVolume !== null) {
        applyVolume(targetVolume, targetMuted, { force: true });
      }
      return;
    }

    if (msg.event === "property-change" && msg.name === "volume") {
      const v = Number(msg.data);
      if (Number.isFinite(v)) {
        observedVolume = v;
        if (targetVolume !== null && Math.abs(observedVolume - targetVolume) >= 1) {
          if (Date.now() - lastVolumeSentAt >= 150) {
            lastVolumeSentAt = Date.now();
            sendCommand(["set_property", "volume", targetVolume]);
          } else {
            scheduleVolumeEnforce();
          }
        }
      }
      return;
    }

    if (msg.event === "property-change" && msg.name === "mute") {
      observedMuted = Boolean(msg.data);
      if (targetMuted !== null && observedMuted !== targetMuted) {
        if (Date.now() - lastMuteSentAt >= 150) {
          lastMuteSentAt = Date.now();
          sendCommand(["set_property", "mute", targetMuted]);
        } else {
          scheduleVolumeEnforce();
        }
      }
      return;
    }

    if (msg.event === "property-change" && msg.name === "time-pos") {
      if (pendingLoadReqId !== null) return;
      const pos = Number(msg.data);
      if (!Number.isFinite(pos) || pos < 0) return;
      const now = Date.now();
      if (activeMode === "karaoke" && activeMeta) {
        currentLivePos = pos;
        if (activeFileLoaded && awaitingFirstFrame && pos > 0.02) {
          revealKaraokeVideoIfReady();
        }
        if (lastSnapshot?.current && !awaitingFirstFrame) {
          updateDockLayer(lastSnapshot, { force: false });
        }
        if (now - lastProgressSentAt >= 800) {
          lastProgressSentAt = now;
          onProgress?.({ ...activeMeta }, pos);
        }
      } else if (activeMode === "bgm" && activeMeta) {
        bgmLivePos = pos;
        if (now - lastBgmProgressSentAt >= 1200) {
          lastBgmProgressSentAt = now;
          onBgmProgress?.({ ...activeMeta }, pos);
        }
      }
    }
  }

  function handleDisconnected(code) {
    const wasConnected = connected;
    connected = false;
    if (socket) {
      try { socket.destroy(); } catch {}
      socket = null;
    }
    resetPlaybackState();
    if (wasConnected || !shuttingDown) {
      onDisconnected?.(code);
    }
  }

  function connectIpc(targetPipe, currentLaunchSeq) {
    const deadline = Date.now() + 6000;
    const tryConnect = () => {
      if (shuttingDown || currentLaunchSeq !== launchSeq || !child) return;
      const sock = net.connect(targetPipe);
      let opened = false;
      sock.once("connect", () => {
        if (shuttingDown || currentLaunchSeq !== launchSeq) {
          sock.destroy();
          return;
        }
        opened = true;
        socket = sock;
        connected = true;
        recvBuffer = "";
        sendCommand(["observe_property", 1, "time-pos"]);
        sendCommand(["observe_property", 2, "pause"]);
        sendCommand(["observe_property", 3, "duration"]);
        sendCommand(["observe_property", 4, "core-idle"]);
        sendCommand(["observe_property", 5, "volume"]);
        sendCommand(["observe_property", 6, "mute"]);
        onConnected?.();
      });
      sock.on("data", (chunk) => {
        recvBuffer += chunk.toString("utf8");
        if (recvBuffer.length > 2 * 1024 * 1024) {
          recvBuffer = "";
          return;
        }
        let idx;
        while ((idx = recvBuffer.indexOf("\n")) !== -1) {
          const line = recvBuffer.slice(0, idx).trim();
          recvBuffer = recvBuffer.slice(idx + 1);
          if (!line) continue;
          try {
            handleMessage(JSON.parse(line));
          } catch {
            // Abaikan baris IPC yang bukan JSON utuh.
          }
        }
      });
      sock.once("close", () => {
        if (opened && socket === sock) {
          handleDisconnected(null);
        } else if (!opened && currentLaunchSeq === launchSeq && Date.now() < deadline && child && !shuttingDown) {
          setTimeout(tryConnect, 150);
        }
      });
      sock.once("error", () => {
        // Error ditangani oleh event close / retry.
      });
    };
    tryConnect();
  }

  function launch() {
    if (child && !child.killed) {
      if (connected) return true;
      try { child.kill(); } catch {}
    }
    shuttingDown = false;
    launchSeq += 1;
    const mySeq = launchSeq;
    pipePath =
      process.platform === "win32"
        ? `\\\\.\\pipe\\karist-mpv-${process.pid}-${Date.now()}-${mySeq}`
        : `/tmp/karist-mpv-${process.pid}-${mySeq}.sock`;

    const extraRaw = String(process.env.KARIST_MPV_EXTRA_ARGS || "").trim();
    const extraArgs = extraRaw ? extraRaw.split(/\s+/).filter(Boolean) : [];
    const args = [
      "--no-config",
      "--idle=yes",
      "--force-window=yes",
      ...(process.env.KARIST_MPV_WINDOWED === "1" ? [] : ["--fs"]),
      "--keep-open=no",
      "--osc=no",
      "--osd-bar=no",
      "--osd-level=0",
      "--title=Karist - Layar TV (Native Player mpv)",
      `--input-ipc-server=${pipePath}`,
      "--cache=yes",
      `--demuxer-max-bytes=${lowMem ? "16MiB" : "24MiB"}`,
      `--demuxer-max-back-bytes=${lowMem ? "2MiB" : "4MiB"}`,
      "--demuxer-readahead-secs=20",
      "--cache-pause-wait=1.5",
      ...(lowMem ? ["--vd-lavc-threads=2"] : []),
      "--hwdec=auto-safe",
      "--volume-max=100",
      "--no-ytdl",
      `--http-header-fields=Cookie: karist_sid=${internalToken}`,
      ...extraArgs,
    ];

    const vk = resolveMpvVulkanEnv(exe, toolsDir);
    if (!vk.ok) {
      log?.(`[native-player] ${vk.error}`);
      return false;
    }

    try {
      const spawned = spawn(exe, args, {
        stdio: ["ignore", "ignore", "ignore"],
        windowsHide: false,
        env: vk.env,
      });
      child = spawned;
      spawned.once("exit", (code) => {
        if (child === spawned) child = null;
        if (mySeq === launchSeq) {
          handleDisconnected(code);
        }
      });
      spawned.once("error", (err) => {
        log?.(`[native-player] Gagal menjalankan mpv: ${err?.message || err}`);
        if (child === spawned) child = null;
        if (mySeq === launchSeq) {
          handleDisconnected(-1);
        }
      });
      connectIpc(pipePath, mySeq);
      return true;
    } catch (error) {
      log?.(`[native-player] Gagal spawn mpv: ${error?.message || error}`);
      return false;
    }
  }

  function scheduleVolumeEnforce() {
    if (volumeCheckTimer) return;
    volumeCheckTimer = setTimeout(() => {
      volumeCheckTimer = null;
      if (!connected || targetVolume === null) return;
      if (observedVolume !== null && Math.abs(observedVolume - targetVolume) >= 1) {
        lastVolumeSentAt = Date.now();
        sendCommand(["set_property", "volume", targetVolume]);
      }
      if (targetMuted !== null && observedMuted !== null && observedMuted !== targetMuted) {
        lastMuteSentAt = Date.now();
        sendCommand(["set_property", "mute", targetMuted]);
      }
    }, 160);
  }

  function applyVolume(volume, muted, { force = false } = {}) {
    const rawVol = Number(volume);
    const v = Number.isFinite(rawVol) ? Math.max(0, Math.min(100, Math.round(rawVol))) : 100;
    const m = Boolean(muted);
    const needVol =
      force ||
      v !== targetVolume ||
      (observedVolume !== null && Math.abs(observedVolume - v) >= 1);
    const needMute =
      force ||
      m !== targetMuted ||
      (observedMuted !== null && observedMuted !== m);
    targetVolume = v;
    targetMuted = m;
    if (needVol) {
      lastVolumeSentAt = Date.now();
      sendCommand(["set_property", "volume", v]);
    }
    if (needMute) {
      lastMuteSentAt = Date.now();
      sendCommand(["set_property", "mute", m]);
    }
  }

  function computeLoudnessGainDb(loudnessDb) {
    if (loudnessDb === null || loudnessDb === undefined || loudnessDb === "") return 0;
    const raw = Number(loudnessDb);
    if (!Number.isFinite(raw)) return 0;
    const gain = Math.max(-14, Math.min(6, -raw));
    if (Math.abs(gain) < 0.25) return 0;
    return Math.round(gain * 10) / 10;
  }

  function applyLoudnessFilter(loudnessDb, { force = false } = {}) {
    const gain = computeLoudnessGainDb(loudnessDb);
    const af =
      gain === 0
        ? ""
        : gain > 0
          ? `lavfi=[volume=${gain}dB,alimiter=limit=0.95:attack=5:release=50:level=disabled]`
          : `lavfi=[volume=${gain}dB]`;
    if (force || af !== targetAf) {
      targetAf = af;
      sendCommand(["set_property", "af", af]);
    }
  }

  function issueStop() {
    if (activeMode === "karaoke" || activeMode === "bgm") {
      pendingReplaceCount += 1;
    }
    pendingLoadReqId = null;
    activeEntryId = null;
    sendCommand(["stop"]);
  }

  function syncState(snapshot = {}) {
    if (!connected) return;
    lastSnapshot = snapshot;
    const { current, intro, bgm, playback, searchMirror, settings } = snapshot;

    const nextUpKey = snapshot.nextUp
      ? `${snapshot.nextUp.number}:${snapshot.nextUp.label}:${snapshot.nextUp.title}:${Boolean(snapshot.nextUp.sameTicket)}`
      : "";
    if (nextUpKey && nextUpKey !== lastNextUpKey) {
      lastNextUpKey = nextUpKey;
      nextUpChangedAt = Date.now();
    } else if (!nextUpKey) {
      lastNextUpKey = "";
    }

    // Layer 3: Search mirror overlay (works on both idle & active video)
    if (searchMirror?.active) {
      setOverlay(3, buildSearchOverlay(searchMirror, Boolean(current && !current.playbackError)), 30);
    } else {
      clearOverlay(3);
    }

    // 1. Intro countdown screen
    if (intro && !current) {
      applyLoudnessFilter(null);
      applyVolume(playback?.volume ?? 100, playback?.muted ?? false);
      applyVideoBottomMargin(0);
      clearOverlay(2);
      const introKey = `intro:${intro.ticketId}:${intro.slotNo}:${intro.startedAt}`;
      if (activeKey !== introKey) {
        if (activeMode === "karaoke" || activeMode === "bgm") {
          issueStop();
        }
        activeMode = "intro";
        activeKey = introKey;
        activeMeta = null;
        activeFileLoaded = false;
        awaitingFirstFrame = false;
        lastSeekId = -1;
        lastPaused = null;
        startIntroLoop(intro);
        if (settings?.chimeEnabled !== false) {
          const chimeFile = ensureChimeWav();
          if (chimeFile) {
            issueLoadFile(chimeFile);
            applyVolume(playback?.volume ?? 100, playback?.muted ?? false, { force: true });
            sendCommand(["set_property", "pause", false]);
          }
        }
      }
      return;
    }

    // 2. Active karaoke song
    if (current) {
      clearIntroTimer();
      clearIdleTimer();
      applyLoudnessFilter(current.loudnessDb);
      applyVolume(playback?.volume ?? 100, playback?.muted ?? false);

      if (current.playbackError) {
        applyVideoBottomMargin(0);
        clearOverlay(2);
        const errKey = `err:${current.ticketId}:${current.slotNo}:${current.startedAt}:${current.retryCount || 0}`;
        if (activeKey !== errKey) {
          if (activeMode === "karaoke" || activeMode === "bgm") issueStop();
          activeMode = "idle";
          activeKey = errKey;
          activeMeta = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          lastPaused = true;
        }
        setOverlay(1, buildErrorOverlay(current.playbackError, current), 10);
        return;
      }

      const key = `${current.ticketId}:${current.slotNo}:${current.startedAt}:${current.retryCount || 0}`;
      const paused = Boolean(playback?.paused);
      const seekId = Number(playback?.seekId) || 0;

      if (key !== activeKey) {
        const target =
          current.localFile && isNonEmptyFile(current.localFile)
            ? current.localFile
            : `http://127.0.0.1:${port}${current.hlsUrl || current.mediaUrl}`;
        if (activeMode === "karaoke" || activeMode === "bgm") {
          pendingReplaceCount += 1;
        }
        activeLoadSeq += 1;
        activeMode = "karaoke";
        activeKey = key;
        activeMeta = {
          ticketId: current.ticketId,
          slotNo: current.slotNo,
          startedAt: current.startedAt,
          loadSeq: activeLoadSeq,
        };
        currentLivePos = Math.max(0, Number(playback?.position) || 0);
        lastSeekId = seekId;
        lastPaused = paused;
        lastProgressSentAt = 0;
        activeFileLoaded = false;
        awaitingFirstFrame = true;
        clearOverlay(2);
        applyVideoBottomMargin(0);
        issueLoadFile(target);
        applyVolume(playback?.volume ?? 100, playback?.muted ?? false, { force: true });
        sendCommand(["set_property", "pause", paused]);
      } else {
        if (paused !== lastPaused) {
          lastPaused = paused;
          sendCommand(["set_property", "pause", paused]);
        }
        if (seekId !== lastSeekId) {
          lastSeekId = seekId;
          const pos = Math.max(0, Number(playback?.position) || 0);
          currentLivePos = pos;
          sendCommand(["seek", pos, "absolute"]);
        }
      }

      if (paused) {
        setOverlay(1, buildPauseOverlay(), 10);
      } else if (awaitingFirstFrame) {
        setOverlay(1, buildLoadingOverlay(current), 10);
      } else {
        clearOverlay(1);
      }
      if (!awaitingFirstFrame) {
        updateDockLayer(snapshot, { force: true });
      }
      return;
    }

    // 3. Idle with background music
    clearIntroTimer();
    applyVideoBottomMargin(0);
    clearOverlay(2);
    if (bgm?.playingTrack) {
      applyLoudnessFilter(bgm.playingTrack.loudnessDb);
      applyVolume(bgm.volume ?? 35, playback?.muted ?? false);
      const track = bgm.playingTrack;
      const bgmKey = `bgm:${track.id}:${bgm.transitionSeq || 0}`;
      const bgmSeekId = Number(bgm.seekId) || 0;
      if (bgmKey !== activeKey) {
        const target =
          track.localFile && isNonEmptyFile(track.localFile)
            ? track.localFile
            : `http://127.0.0.1:${port}${track.mediaUrl}`;
        if (activeMode === "karaoke" || activeMode === "bgm") {
          pendingReplaceCount += 1;
        }
        activeLoadSeq += 1;
        activeMode = "bgm";
        activeKey = bgmKey;
        activeMeta = {
          trackId: track.id,
          transitionSeq: bgm.transitionSeq || 0,
          loadSeq: activeLoadSeq,
        };
        activeFileLoaded = false;
        awaitingFirstFrame = false;
        bgmLivePos = Math.max(0, Number(bgm.position) || 0);
        lastBgmSeekId = bgmSeekId;
        lastPaused = false;
        lastBgmProgressSentAt = 0;
        issueLoadFile(target);
        applyVolume(bgm.volume ?? 35, playback?.muted ?? false, { force: true });
        sendCommand(["set_property", "pause", false]);
      } else if (bgmSeekId !== lastBgmSeekId) {
        lastBgmSeekId = bgmSeekId;
        const pos = Math.max(0, Number(bgm.position) || 0);
        bgmLivePos = pos;
        sendCommand(["seek", pos, "absolute"]);
      } else if (Math.abs((Number(bgm.position) || 0) - bgmLivePos) > 2) {
        bgmLivePos = Math.max(0, Number(bgm.position) || 0);
      }
      startIdleLoop();
      return;
    }

    // 4. Plain idle screen
    applyLoudnessFilter(null);
    applyVolume(playback?.volume ?? 100, playback?.muted ?? false);
    if (activeMode !== "idle" || activeKey !== "") {
      if (activeMode === "karaoke" || activeMode === "bgm") {
        issueStop();
      }
      activeMode = "idle";
      activeKey = "";
      activeMeta = null;
      activeFileLoaded = false;
      awaitingFirstFrame = false;
      lastPaused = null;
    }
    startIdleLoop();
  }

  function showBell(bell) {
    if (!connected) return;
    const payload =
      typeof bell === "string"
        ? { number: null, label: "Panggilan Operator", message: bell }
        : bell;
    clearBellTimer();
    setOverlay(4, buildBellOverlay(payload), 40);
    bellTimer = setTimeout(() => {
      bellTimer = null;
      clearOverlay(4);
    }, 4500);
  }

  async function takeScreenshot(destPath) {
    return sendCommandAsync(["screenshot-to-file", destPath, "window"], 6000);
  }

  function shutdown() {
    shuttingDown = true;
    clearAllTimersAndCache();
    if (connected) {
      sendCommand(["quit"]);
    }
    const proc = child;
    if (socket) {
      try { socket.end(); } catch {}
      socket = null;
    }
    connected = false;
    resetPlaybackState();
    if (proc && !proc.killed) {
      const killer = setTimeout(() => {
        try { proc.kill(); } catch {}
      }, 400);
      killer.unref?.();
    }
    child = null;
  }

  return {
    launch,
    syncState,
    showBell,
    takeScreenshot,
    shutdown,
    isConnected: () => connected,
    getOverlayState: () => ({
      awaitingFirstFrame,
      activeFileLoaded,
      activeMode,
      layer1Active: overlayCache.has(1),
      layer1Data: overlayCache.get(1) || "",
    }),
  };
}
