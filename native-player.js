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

  let activeMode = "idle"; // "idle" | "karaoke" | "intro" | "bgm" | "transition" | "idle_ready"
  let activeKey = "";
  let activeMeta = null;
  let activeLoadSeq = 0;
  let activeEntryId = null;
  let activeFileLoaded = false;
  let awaitingFirstFrame = false;
  let pendingLoadReqId = null;
  let pendingReplaceCount = 0;
  let lastSeekId = -1;
  let pendingStartSeekPos = 0;
  let awaitingStartSeekTarget = 0;
  let startSeekDeadline = 0;
  let appliedStartProp = "none";
  let bgmAwaitingStartSeekTarget = 0;
  let bgmStartSeekDeadline = 0;
  let bgmFallbackSeekSent = false;
  let lastBgmSeekId = -1;
  let targetVolume = null;
  let targetMuted = null;
  let observedVolume = null;
  let observedMuted = null;
  let observedDuration = 0;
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
  let idleGraceTimer = null;
  let bellTimer = null;
  let introChimeMuteTimer = null;
  let bgMediaPropsActive = false;
  let pendingIntroChime = false;
  let loadedPrimaryBgTarget = "";
  let loadedPrimaryBgReady = false;
  let bgmBgReady = false;
  let bgmVideoTarget = "";
  let pendingBgmVideoAdd = null;
  let bgmEofSentSeq = 0;
  let observedVid = null;
  let loadFileCount = 0;
  let videoAddCount = 0;
  let vfSetCount = 0;
  const defaultBgProps = () => ({
    panscan: 0,
    zoom: 0,
    panX: 0,
    panY: 0,
    vf: "",
    loopFile: "no",
    aid: "auto",
    vid: "auto",
    coverArt: "",
    keepOpen: "no",
  });
  let appliedBgProps = defaultBgProps();
  const emptyBgState = () => ({
    active: false,
    target: null,
    kind: null,
    fit: "cover",
    zoom: 1,
    panX: 0,
    panY: 0,
    blur: 0,
    dim: "medium",
    opacity: 72,
  });
  let activeIntroBg = emptyBgState();
  let activeIntroBgSig = "";
  let activeIdleBg = emptyBgState();
  let activeIdleBgSig = "";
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

  function clearIdleGraceTimer() {
    if (idleGraceTimer) {
      clearTimeout(idleGraceTimer);
      idleGraceTimer = null;
    }
  }

  function clearBellTimer() {
    if (bellTimer) {
      clearTimeout(bellTimer);
      bellTimer = null;
    }
  }

  function clearIntroChimeMuteTimer() {
    if (introChimeMuteTimer) {
      clearTimeout(introChimeMuteTimer);
      introChimeMuteTimer = null;
    }
  }

  function normalizeBgCfg(settings, prefix = "intro", defaultBlur = 0) {
    const dim = settings?.[`${prefix}BgDim`] || "medium";
    const fit = settings?.[`${prefix}BgFit`] === "contain" ? "contain" : "cover";
    const rawZoom = Number(settings?.[`${prefix}BgZoom`]);
    const zoom = Number.isFinite(rawZoom) ? Math.round(Math.max(1, Math.min(2.5, rawZoom)) * 100) / 100 : 1;
    const rawPanX = Number(settings?.[`${prefix}BgPanX`]);
    const panX = Number.isFinite(rawPanX) ? Math.round(Math.max(-100, Math.min(100, rawPanX)) * 10) / 10 : 0;
    const rawPanY = Number(settings?.[`${prefix}BgPanY`]);
    const panY = Number.isFinite(rawPanY) ? Math.round(Math.max(-100, Math.min(100, rawPanY)) * 10) / 10 : 0;
    const rawBlur = settings?.[`${prefix}BgBlur`];
    const blur = rawBlur !== undefined && rawBlur !== null && rawBlur !== "" && Number.isFinite(Number(rawBlur))
      ? Math.max(0, Math.min(20, Math.round(Number(rawBlur))))
      : defaultBlur;
    const dimOpacity = dim === "light" ? 58 : dim === "dark" ? 84 : 72;
    const rawOpacity = settings?.[`${prefix}BgOpacity`];
    const opacity = rawOpacity !== undefined && rawOpacity !== null && rawOpacity !== "" && Number.isFinite(Number(rawOpacity))
      ? Math.max(50, Math.min(88, Math.round(Number(rawOpacity))))
      : dimOpacity;
    return { fit, zoom, panX, panY, blur, dim, opacity };
  }

  function bgSignature(bg) {
    return `${bg.active}:${bg.target || ""}:${bg.kind || ""}:${bg.fit}:${bg.zoom}:${bg.panX}:${bg.panY}:${bg.blur}:${bg.dim}:${bg.opacity}`;
  }

  function resolveIntroBg(intro, settings) {
    const mode = settings?.introBgMode || "default";
    const cfg = normalizeBgCfg(settings, "intro", mode === "thumbnail" ? 12 : 0);

    if (mode === "custom" && settings?.introBgCustomFile && isNonEmptyFile(settings.introBgCustomFile)) {
      return {
        active: true,
        target: settings.introBgCustomFile,
        kind: settings.introBgCustomKind === "video" ? "video" : "image",
        ...cfg,
      };
    }
    if (mode === "stage" && settings?.introBgStageFile && isNonEmptyFile(settings.introBgStageFile)) {
      return {
        active: true,
        target: settings.introBgStageFile,
        kind: "image",
        ...cfg,
      };
    }
    if (mode === "thumbnail" && intro?.thumbnail && /^https?:\/\//i.test(String(intro.thumbnail))) {
      return {
        active: true,
        target: String(intro.thumbnail),
        kind: "image",
        ...cfg,
      };
    }
    return { active: false, target: null, kind: null, ...cfg };
  }

  function resolveIdleBg(settings) {
    const mode = settings?.idleBgMode || "default";
    const cfg = normalizeBgCfg(settings, "idle", 0);

    if (mode === "plain") {
      return { active: false, target: null, kind: null, ...cfg };
    }
    if (mode === "same") {
      const introMode = settings?.introBgMode || "default";
      const introCfg = normalizeBgCfg(settings, "intro", introMode === "thumbnail" ? 12 : 0);
      if (introMode === "custom" && settings?.introBgCustomFile && isNonEmptyFile(settings.introBgCustomFile)) {
        return {
          active: true,
          target: settings.introBgCustomFile,
          kind: settings.introBgCustomKind === "video" ? "video" : "image",
          ...introCfg,
        };
      }
      if ((introMode === "stage" || introMode === "thumbnail") && settings?.introBgStageFile && isNonEmptyFile(settings.introBgStageFile)) {
        return {
          active: true,
          target: settings.introBgStageFile,
          kind: "image",
          ...introCfg,
        };
      }
      return { active: false, target: null, kind: null, ...introCfg };
    }
    if (mode === "custom") {
      if (settings?.idleBgCustomFile && isNonEmptyFile(settings.idleBgCustomFile)) {
        return {
          active: true,
          target: settings.idleBgCustomFile,
          kind: settings.idleBgCustomKind === "video" ? "video" : "image",
          ...cfg,
        };
      }
      return { active: false, target: null, kind: null, ...cfg };
    }
    // ponytail: mpv default idle uses local stage photo rather than remote BGM thumbnail URLs to avoid network stalls on video-add
    if (settings?.introBgStageFile && isNonEmptyFile(settings.introBgStageFile)) {
      return {
        active: true,
        target: settings.introBgStageFile,
        kind: "image",
        ...cfg,
      };
    }
    return { active: false, target: null, kind: null, ...cfg };
  }

  function setBgProp(key, mpvProp, value) {
    if (appliedBgProps[key] === value) return;
    appliedBgProps[key] = value;
    if (key === "coverArt") {
      sendCommand(["set_property", "cover-art-files", value ? [value] : []]);
      return;
    }
    if (key === "vf") vfSetCount += 1;
    sendCommand(["set_property", mpvProp, value]);
  }

  function applyBgMediaProps(bg, { isBgm = false } = {}) {
    bgMediaPropsActive = true;
    const panscan = bg.fit === "contain" ? 0 : 1.0;
    const zoom = bg.zoom > 1 ? Number(Math.log2(bg.zoom).toFixed(4)) : 0;
    const mpvPanX = Math.max(-1, Math.min(1, Number(((bg.panX / 100) / bg.zoom).toFixed(4))));
    const mpvPanY = Math.max(-1, Math.min(1, Number(((bg.panY / 100) / bg.zoom).toFixed(4))));
    // ponytail: skip live video blur on low-mem hosts to avoid CPU stutter
    const useBlur = bg.blur > 0 && (bg.kind === "image" || !lowMem);
    const sigma = useBlur ? Math.max(1, Math.min(18, Math.round(bg.blur * 0.85))) : 0;
    const vf = useBlur ? `lavfi=[scale=640:-2,gblur=sigma=${sigma}]` : "";

    setBgProp("panscan", "panscan", panscan);
    setBgProp("zoom", "video-zoom", zoom);
    setBgProp("panX", "video-pan-x", mpvPanX);
    setBgProp("panY", "video-pan-y", mpvPanY);
    setBgProp("vf", "vf", vf);

    if (isBgm) {
      setBgProp("keepOpen", "keep-open", "yes");
      setBgProp("loopFile", "loop-file", "no");
      setBgProp("aid", "aid", "auto");
      setBgProp("vid", "vid", "auto");
      setBgProp("coverArt", "cover-art-files", bg.kind === "image" ? bg.target : "");
    } else {
      setBgProp("keepOpen", "keep-open", "no");
      setBgProp("coverArt", "cover-art-files", "");
      setBgProp("loopFile", "loop-file", bg.kind === "video" ? "inf" : "no");
      setBgProp("aid", "aid", "no");
      setBgProp("vid", "vid", "auto");
    }
  }

  function resetBgMediaProps() {
    clearIntroChimeMuteTimer();
    pendingIntroChime = false;
    loadedPrimaryBgTarget = "";
    loadedPrimaryBgReady = false;
    bgmBgReady = false;
    bgmVideoTarget = "";
    pendingBgmVideoAdd = null;
    if (bgMediaPropsActive) {
      setBgProp("panscan", "panscan", 0);
      setBgProp("zoom", "video-zoom", 0);
      setBgProp("panX", "video-pan-x", 0);
      setBgProp("panY", "video-pan-y", 0);
      setBgProp("loopFile", "loop-file", "no");
      setBgProp("aid", "aid", "auto");
      setBgProp("vid", "vid", "auto");
      setBgProp("vf", "vf", "");
      setBgProp("coverArt", "cover-art-files", "");
      setBgProp("keepOpen", "keep-open", "no");
      bgMediaPropsActive = false;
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

  function issueLoadFile(target, { startPos = 0 } = {}) {
    const safeStart = Number.isFinite(startPos) && startPos > 0.5 ? startPos.toFixed(2) : "none";
    if (appliedStartProp !== safeStart) {
      appliedStartProp = safeStart;
      sendCommand(["set_property", "start", safeStart]);
    }
    loadFileCount += 1;
    const reqId = sendCommand(["loadfile", target, "replace"]);
    pendingLoadReqId = reqId || null;
    activeEntryId = null;
    return reqId;
  }

  function issueVideoAdd(target) {
    videoAddCount += 1;
    return sendCommand(["video-add", target, "select"]);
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
    clearIdleGraceTimer();
    clearBellTimer();
    clearIntroChimeMuteTimer();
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
    pendingStartSeekPos = 0;
    awaitingStartSeekTarget = 0;
    startSeekDeadline = 0;
    appliedStartProp = "none";
    bgmAwaitingStartSeekTarget = 0;
    bgmStartSeekDeadline = 0;
    bgmFallbackSeekSent = false;
    lastBgmSeekId = -1;
    targetVolume = null;
    targetMuted = null;
    observedVolume = null;
    observedMuted = null;
    observedDuration = 0;
    lastVolumeSentAt = 0;
    lastMuteSentAt = 0;
    targetAf = null;
    lastPaused = null;
    lastBottomMargin = 0;
    lastDockDrawAt = 0;
    lastDockForceKey = "";
    bgMediaPropsActive = false;
    pendingIntroChime = false;
    loadedPrimaryBgTarget = "";
    loadedPrimaryBgReady = false;
    bgmBgReady = false;
    bgmVideoTarget = "";
    pendingBgmVideoAdd = null;
    bgmEofSentSeq = 0;
    observedVid = null;
    loadFileCount = 0;
    videoAddCount = 0;
    vfSetCount = 0;
    appliedBgProps = defaultBgProps();
    activeIntroBg = emptyBgState();
    activeIntroBgSig = "";
    activeIdleBg = emptyBgState();
    activeIdleBgSig = "";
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

  function drawIdleOverlay(droppable = true) {
    if (!connected || !lastSnapshot) return;
    if (lastSnapshot.intro || lastSnapshot.current) {
      clearIdleTimer();
      return;
    }
    idleTick += 1;
    const bgmWithPos = lastSnapshot.bgm
      ? { ...lastSnapshot.bgm, position: bgmLivePos }
      : null;
    const showBg = activeIdleBg.active && (activeMode === "bgm" ? bgmBgReady : loadedPrimaryBgReady);
    setOverlay(
      1,
      buildIdleOverlay({
        bgm: bgmWithPos,
        nextUp: lastSnapshot.nextUp || null,
        queueCount: lastSnapshot.queueCount || 0,
        hasBg: showBg,
        dim: activeIdleBg.dim,
        opacity: activeIdleBg.opacity,
        tick: idleTick,
      }),
      10,
      { droppable },
    );
  }

  function startIdleLoop() {
    if (idleTimer) return;
    drawIdleOverlay(false);
    idleTimer = setInterval(() => drawIdleOverlay(true), 500);
  }

  function revealKaraokeVideoIfReady() {
    if (!awaitingFirstFrame || activeMode !== "karaoke") return;
    if (
      awaitingStartSeekTarget > 0 &&
      Date.now() < startSeekDeadline &&
      currentLivePos < Math.max(0, awaitingStartSeekTarget - 2)
    ) {
      return;
    }
    awaitingStartSeekTarget = 0;
    startSeekDeadline = 0;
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
      setOverlay(
        1,
        buildIntroOverlay(lastSnapshot.intro, {
          hasBg: activeIntroBg.active && loadedPrimaryBgReady,
          dim: activeIntroBg.dim,
          opacity: activeIntroBg.opacity,
        }),
        10,
        { droppable: true },
      );
    };
    setOverlay(
      1,
      buildIntroOverlay(intro, {
        hasBg: activeIntroBg.active && loadedPrimaryBgReady,
        dim: activeIntroBg.dim,
        opacity: activeIntroBg.opacity,
      }),
      10,
    );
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
      if (mode === "idle") {
        if (reason === "error" && activeIdleBg.active) {
          activeIdleBg = { ...activeIdleBg, active: false };
          loadedPrimaryBgTarget = "";
          loadedPrimaryBgReady = false;
          drawIdleOverlay(false);
        }
        return;
      }
      if (mode === "intro") {
        if (reason === "error" && activeIntroBg.active) {
          activeIntroBg = { ...activeIntroBg, active: false };
          loadedPrimaryBgTarget = "";
          loadedPrimaryBgReady = false;
          if (lastSnapshot?.intro && !lastSnapshot.current) {
            setOverlay(1, buildIntroOverlay(lastSnapshot.intro, { hasBg: false }), 10);
          }
          if (pendingIntroChime) {
            pendingIntroChime = false;
            const chimeFile = ensureChimeWav();
            if (chimeFile) {
              issueLoadFile(chimeFile);
              applyVolume(lastSnapshot?.playback?.volume ?? 100, lastSnapshot?.playback?.muted ?? false, { force: true });
              sendCommand(["set_property", "pause", false]);
            }
          }
        }
        // Selesai memutar efek suara chime intro atau error latar; abaikan agar tidak memicu end-file lagu.
        return;
      }
      if (reason === "eof") {
        const endedPos = currentLivePos;
        const endedDur = observedDuration;
        observedDuration = 0;
        if (mode === "karaoke" && meta) {
          activeMode = "karaoke_eof";
          activeKey = "";
          activeMeta = null;
          activeEntryId = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          awaitingStartSeekTarget = 0;
          startSeekDeadline = 0;
          onTrackEnded?.({ ...meta, position: endedPos, duration: endedDur });
        } else if (mode === "bgm" && meta && bgmEofSentSeq !== meta.loadSeq) {
          bgmEofSentSeq = meta.loadSeq;
          bgmAwaitingStartSeekTarget = 0;
          bgmStartSeekDeadline = 0;
          bgmFallbackSeekSent = false;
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
        observedDuration = 0;
        const message = String(msg.file_error || "Native Player (mpv) gagal memutar video.").slice(0, 320);
        if (mode === "karaoke" && meta) {
          activeMode = "idle";
          activeMeta = null;
          activeEntryId = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          awaitingStartSeekTarget = 0;
          startSeekDeadline = 0;
          onTrackError?.({ ...meta, message });
        } else if (mode === "bgm" && meta && bgmEofSentSeq !== meta.loadSeq) {
          bgmEofSentSeq = meta.loadSeq;
          bgmAwaitingStartSeekTarget = 0;
          bgmStartSeekDeadline = 0;
          bgmFallbackSeekSent = false;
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
      if (pendingLoadReqId === null && activeMode === "intro") {
        if (activeIntroBg.active && !loadedPrimaryBgReady) {
          loadedPrimaryBgReady = true;
          if (lastSnapshot?.intro && !lastSnapshot.current) {
            setOverlay(
              1,
              buildIntroOverlay(lastSnapshot.intro, {
                hasBg: true,
                dim: activeIntroBg.dim,
                opacity: activeIntroBg.opacity,
              }),
              10,
            );
          }
        }
        if (pendingIntroChime) {
          pendingIntroChime = false;
          const chimeFile = ensureChimeWav();
          if (chimeFile) {
            sendCommand(["audio-add", chimeFile, "select"]);
            applyVolume(lastSnapshot?.playback?.volume ?? 100, lastSnapshot?.playback?.muted ?? false, { force: true });
          }
          if (activeIntroBg.kind === "video") {
            clearIntroChimeMuteTimer();
            introChimeMuteTimer = setTimeout(() => {
              introChimeMuteTimer = null;
              if (activeMode === "intro") setBgProp("aid", "aid", "no");
            }, 1100);
          }
        }
      }
      if (pendingLoadReqId === null && activeMode === "idle" && activeIdleBg.active && !loadedPrimaryBgReady) {
        loadedPrimaryBgReady = true;
        drawIdleOverlay(false);
      }
      if (pendingLoadReqId === null && activeMode === "bgm") {
        activeFileLoaded = true;
        if (pendingBgmVideoAdd && activeIdleBg.active) {
          const vidTarget = pendingBgmVideoAdd;
          pendingBgmVideoAdd = null;
          bgmVideoTarget = vidTarget;
          applyBgMediaProps(activeIdleBg, { isBgm: true });
          issueVideoAdd(vidTarget);
        } else if (activeIdleBg.active && activeIdleBg.kind === "image") {
          bgmVideoTarget = activeIdleBg.target;
          if (!bgmBgReady && typeof observedVid === "number" && observedVid > 0) {
            bgmBgReady = true;
            drawIdleOverlay(false);
          }
        } else if (!activeIdleBg.active) {
          bgmBgReady = false;
          bgMediaPropsActive = true;
          setBgProp("vid", "vid", "no");
        }
      }
      if (pendingLoadReqId === null && activeMode === "karaoke") {
        activeFileLoaded = true;
        if (pendingStartSeekPos > 0) {
          const seekTarget = pendingStartSeekPos;
          pendingStartSeekPos = 0;
          sendCommand(["seek", seekTarget, "absolute"]);
        }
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

    if (msg.event === "property-change" && msg.name === "duration") {
      const d = Number(msg.data);
      if (Number.isFinite(d) && d > 0) {
        observedDuration = d;
      }
      return;
    }

    if (msg.event === "property-change" && msg.name === "vid") {
      observedVid = msg.data;
      if (
        pendingLoadReqId === null &&
        activeMode === "bgm" &&
        activeIdleBg.active &&
        typeof msg.data === "number" &&
        msg.data > 0 &&
        !bgmBgReady
      ) {
        bgmBgReady = true;
        drawIdleOverlay(false);
      }
      return;
    }

    if (msg.event === "property-change" && msg.name === "eof-reached") {
      if (
        msg.data === true &&
        pendingLoadReqId === null &&
        activeMode === "bgm" &&
        activeFileLoaded &&
        activeMeta &&
        bgmEofSentSeq !== activeMeta.loadSeq
      ) {
        bgmEofSentSeq = activeMeta.loadSeq;
        bgmAwaitingStartSeekTarget = 0;
        bgmStartSeekDeadline = 0;
        bgmFallbackSeekSent = false;
        const meta = { ...activeMeta };
        activeFileLoaded = false;
        onBgmEnded?.(meta);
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
        if (bgmAwaitingStartSeekTarget > 0.5) {
          if (pos >= Math.max(0, bgmAwaitingStartSeekTarget - 2)) {
            bgmAwaitingStartSeekTarget = 0;
            bgmStartSeekDeadline = 0;
            bgmFallbackSeekSent = false;
          } else if (Date.now() < bgmStartSeekDeadline) {
            if (activeFileLoaded && !bgmFallbackSeekSent) {
              bgmFallbackSeekSent = true;
              sendCommand(["seek", bgmAwaitingStartSeekTarget, "absolute"]);
            }
            return;
          } else {
            bgmAwaitingStartSeekTarget = 0;
            bgmStartSeekDeadline = 0;
            bgmFallbackSeekSent = false;
          }
        }
        bgmLivePos = pos;
        if (now - lastBgmProgressSentAt >= 1000) {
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
        sendCommand(["observe_property", 7, "vid"]);
        sendCommand(["observe_property", 8, "eof-reached"]);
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
      "--image-display-duration=inf",
      "--audio-display=external-first",
      "--background-color=#FF0D0F11",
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
    if (!Number.isFinite(raw) || raw <= 0.25) return 0;
    return Math.round(Math.max(-14, -raw) * 10) / 10;
  }

  function applyLoudnessFilter(loudnessDb, { force = false } = {}) {
    const gain = computeLoudnessGainDb(loudnessDb);
    const af = gain < 0 ? `lavfi=[volume=${gain}dB]` : "";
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
      clearIdleGraceTimer();
      applyVideoBottomMargin(0);
      clearOverlay(2);
      activeIdleBgSig = "";
      const introKey = `intro:${intro.ticketId}:${intro.slotNo}:${intro.startedAt}`;
      const bg = resolveIntroBg(intro, settings);
      const bgSig = bgSignature(bg);
      const isNewIntro = activeKey !== introKey;
      if (!isNewIntro) {
        applyLoudnessFilter(null);
        applyVolume(playback?.volume ?? 100, playback?.muted ?? false);
      }
      if (isNewIntro || bgSig !== activeIntroBgSig) {
        activeIntroBg = bg;
        activeIntroBgSig = bgSig;
        const prevMode = activeMode;
        const hadLoadedTarget = Boolean(loadedPrimaryBgTarget || bgmVideoTarget);
        const canReusePrimary =
          bg.active &&
          loadedPrimaryBgReady &&
          loadedPrimaryBgTarget === bg.target &&
          prevMode === "idle";
        if (isNewIntro) {
          bgmVideoTarget = "";
          pendingBgmVideoAdd = null;
          bgmBgReady = false;
          bgmAwaitingStartSeekTarget = 0;
          bgmStartSeekDeadline = 0;
          bgmFallbackSeekSent = false;
          pendingStartSeekPos = 0;
          awaitingStartSeekTarget = 0;
          startSeekDeadline = 0;
          if (!canReusePrimary) {
            loadedPrimaryBgReady = false;
          }
          startIntroLoop(intro);
          if (
            prevMode === "karaoke" ||
            (prevMode === "bgm" && !bg.active && settings?.chimeEnabled === false)
          ) {
            issueStop();
          }
          activeMode = "intro";
          activeKey = introKey;
          activeMeta = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          lastSeekId = -1;
          lastPaused = null;
        }
        if (bg.active) {
          const needsLoad = !loadedPrimaryBgReady || loadedPrimaryBgTarget !== bg.target;
          if (needsLoad) {
            loadedPrimaryBgReady = false;
            startIntroLoop(intro);
            applyBgMediaProps(bg, { isBgm: false });
            if (isNewIntro && settings?.chimeEnabled !== false) {
              pendingIntroChime = true;
            }
            loadedPrimaryBgTarget = bg.target;
            issueLoadFile(bg.target);
            sendCommand(["set_property", "pause", false]);
          } else {
            applyBgMediaProps(bg, { isBgm: false });
            loadedPrimaryBgReady = true;
            startIntroLoop(intro);
            if (isNewIntro && settings?.chimeEnabled !== false) {
              const chimeFile = ensureChimeWav();
              if (chimeFile) {
                sendCommand(["audio-add", chimeFile, "select"]);
                applyVolume(lastSnapshot?.playback?.volume ?? 100, lastSnapshot?.playback?.muted ?? false, { force: true });
              }
              if (bg.kind === "video") {
                clearIntroChimeMuteTimer();
                introChimeMuteTimer = setTimeout(() => {
                  introChimeMuteTimer = null;
                  if (activeMode === "intro") setBgProp("aid", "aid", "no");
                }, 1100);
              }
            }
          }
        } else {
          loadedPrimaryBgReady = false;
          startIntroLoop(intro);
          resetBgMediaProps();
          if (isNewIntro && settings?.chimeEnabled !== false) {
            const chimeFile = ensureChimeWav();
            if (chimeFile) {
              issueLoadFile(chimeFile);
              applyVolume(playback?.volume ?? 100, playback?.muted ?? false, { force: true });
              sendCommand(["set_property", "pause", false]);
            }
          } else if (hadLoadedTarget) {
            issueStop();
          }
        }
        if (isNewIntro) {
          applyLoudnessFilter(null);
          applyVolume(playback?.volume ?? 100, playback?.muted ?? false);
        }
      }
      return;
    }

    // 2. Active karaoke song
    if (current) {
      clearIntroTimer();
      clearIdleTimer();
      clearIdleGraceTimer();
      const key = `${current.ticketId}:${current.slotNo}:${current.startedAt}:${current.retryCount || 0}`;
      const paused = Boolean(playback?.paused);
      const seekId = Number(playback?.seekId) || 0;
      const isNewKaraoke = !current.playbackError && key !== activeKey;
      // Cover screen with opaque Layer 1 BEFORE resetting background media properties or loading new file.
      if (isNewKaraoke) {
        setOverlay(1, paused ? buildPauseOverlay() : buildLoadingOverlay(current), 10);
      }
      const hadLoadedBg = Boolean(loadedPrimaryBgTarget || bgmVideoTarget);
      resetBgMediaProps();
      bgmAwaitingStartSeekTarget = 0;
      bgmStartSeekDeadline = 0;
      bgmFallbackSeekSent = false;
      activeIntroBgSig = "";
      activeIdleBgSig = "";
      if (isNewKaraoke) {
        applyLoudnessFilter(current.loudnessDb);
      }
      applyVolume(playback?.volume ?? 100, playback?.muted ?? false);

      if (current.playbackError) {
        applyVideoBottomMargin(0);
        clearOverlay(2);
        const errKey = `err:${current.ticketId}:${current.slotNo}:${current.startedAt}:${current.retryCount || 0}`;
        if (activeKey !== errKey) {
          setOverlay(1, buildErrorOverlay(current.playbackError, current), 10);
          if (activeMode === "karaoke" || activeMode === "bgm" || hadLoadedBg) issueStop();
          applyLoudnessFilter(null);
          activeMode = "idle";
          activeKey = errKey;
          activeMeta = null;
          activeFileLoaded = false;
          awaitingFirstFrame = false;
          pendingStartSeekPos = 0;
          awaitingStartSeekTarget = 0;
          startSeekDeadline = 0;
          observedDuration = 0;
          lastPaused = true;
        } else {
          setOverlay(1, buildErrorOverlay(current.playbackError, current), 10);
        }
        return;
      }

      if (isNewKaraoke) {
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
        pendingStartSeekPos = currentLivePos > 1 ? currentLivePos : 0;
        awaitingStartSeekTarget = pendingStartSeekPos;
        startSeekDeadline = pendingStartSeekPos > 0 ? Date.now() + 1500 : 0;
        observedDuration = 0;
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
    clearIdleGraceTimer();
    activeIntroBgSig = "";
    applyVideoBottomMargin(0);
    clearOverlay(2);
    if (bgm?.playingTrack) {
      const track = bgm.playingTrack;
      const bgmKey = `bgm:${track.id}:${bgm.transitionSeq || 0}`;
      const bgmSeekId = Number(bgm.seekId) || 0;
      const bg = resolveIdleBg(settings);
      const bgSig = bgSignature(bg);
      if (bgmKey !== activeKey) {
        const prevMode = activeMode;
        const prevBgTarget = prevMode === "bgm" ? bgmVideoTarget : loadedPrimaryBgTarget;
        const prevBgWasReady = prevMode === "bgm" ? bgmBgReady : loadedPrimaryBgReady;
        const sameImageBg =
          bg.active && bg.kind === "image" && prevBgWasReady && prevBgTarget === bg.target;

        clearIntroChimeMuteTimer();
        pendingIntroChime = false;
        loadedPrimaryBgTarget = "";
        loadedPrimaryBgReady = false;
        activeIdleBg = bg;
        activeIdleBgSig = bgSig;

        if (bg.active) {
          bgmBgReady = sameImageBg;
          if (!bgmBgReady) {
            drawIdleOverlay(false);
          }
          applyBgMediaProps(bg, { isBgm: true });
          if (bg.kind === "image") {
            pendingBgmVideoAdd = null;
            bgmVideoTarget = bg.target;
          } else {
            pendingBgmVideoAdd = bg.target;
            bgmVideoTarget = "";
          }
        } else {
          bgmBgReady = false;
          bgmVideoTarget = "";
          pendingBgmVideoAdd = null;
          drawIdleOverlay(false);
          resetBgMediaProps();
          bgMediaPropsActive = true;
          setBgProp("keepOpen", "keep-open", "yes");
          setBgProp("vid", "vid", "no");
        }

        const target =
          track.localFile && isNonEmptyFile(track.localFile)
            ? track.localFile
            : `http://127.0.0.1:${port}${track.mediaUrl}`;
        if (prevMode === "karaoke" || prevMode === "bgm") {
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
        pendingStartSeekPos = 0;
        const rawPos = Math.max(0, Number(bgm.position) || 0);
        const trackDur = Math.max(0, Number(track.duration) || 0);
        const clampedPos = trackDur > 0 ? Math.min(rawPos, Math.max(0, trackDur - 2)) : rawPos;
        const resumePos = clampedPos > 0.5 ? clampedPos : 0;
        bgmLivePos = resumePos;
        bgmAwaitingStartSeekTarget = resumePos;
        bgmStartSeekDeadline = resumePos > 0 ? Date.now() + 2500 : 0;
        bgmFallbackSeekSent = false;
        lastBgmSeekId = bgmSeekId;
        lastPaused = false;
        lastBgmProgressSentAt = 0;
        applyLoudnessFilter(track.loudnessDb);
        issueLoadFile(target, { startPos: resumePos });
        applyVolume(bgm.volume ?? 35, playback?.muted ?? false, { force: true });
        sendCommand(["set_property", "pause", false]);
        drawIdleOverlay(false);
      } else {
        applyVolume(bgm.volume ?? 35, playback?.muted ?? false);
        if (bgmSeekId !== lastBgmSeekId) {
          lastBgmSeekId = bgmSeekId;
          bgmAwaitingStartSeekTarget = 0;
          bgmStartSeekDeadline = 0;
          bgmFallbackSeekSent = false;
          const pos = Math.max(0, Number(bgm.position) || 0);
          bgmLivePos = pos;
          sendCommand(["seek", pos, "absolute"]);
        } else if (Math.abs((Number(bgm.position) || 0) - bgmLivePos) > 2) {
          bgmLivePos = Math.max(0, Number(bgm.position) || 0);
        }
        if (bgSig !== activeIdleBgSig) {
          const targetChanged = bg.target !== bgmVideoTarget || bg.kind !== activeIdleBg.kind;
          activeIdleBg = bg;
          activeIdleBgSig = bgSig;
          if (bg.active) {
            applyBgMediaProps(bg, { isBgm: true });
            if (targetChanged || !bgmBgReady) {
              if (activeFileLoaded) {
                bgmVideoTarget = bg.target;
                issueVideoAdd(bg.target);
                if (typeof observedVid === "number" && observedVid > 0) {
                  bgmBgReady = true;
                }
              } else {
                pendingBgmVideoAdd = bg.target;
                bgmVideoTarget = "";
              }
            }
          } else {
            pendingBgmVideoAdd = null;
            bgmVideoTarget = "";
            bgmBgReady = false;
            drawIdleOverlay(false);
            setBgProp("coverArt", "cover-art-files", "");
            setBgProp("vid", "vid", "no");
            setBgProp("vf", "vf", "");
            setBgProp("panscan", "panscan", 0);
            setBgProp("zoom", "video-zoom", 0);
            setBgProp("panX", "video-pan-x", 0);
            setBgProp("panY", "video-pan-y", 0);
          }
          drawIdleOverlay(false);
        }
      }
      startIdleLoop();
      return;
    }

    // 4. Plain idle screen
    if (
      (activeMode === "karaoke" ||
        activeMode === "karaoke_eof" ||
        activeMode === "intro" ||
        activeMode === "transition") &&
      Number(snapshot.queueCount) > 0
    ) {
      clearIntroTimer();
      clearIdleTimer();
      const prevMode = activeMode;
      const enteringTransition = prevMode !== "transition";
      activeMode = "transition";
      activeKey = "transition";
      activeMeta = null;
      activeFileLoaded = false;
      awaitingFirstFrame = false;
      pendingStartSeekPos = 0;
      awaitingStartSeekTarget = 0;
      startSeekDeadline = 0;
      observedDuration = 0;
      lastPaused = null;
      bgmVideoTarget = "";
      pendingBgmVideoAdd = null;
      bgmBgReady = false;
      bgmAwaitingStartSeekTarget = 0;
      bgmStartSeekDeadline = 0;
      bgmFallbackSeekSent = false;
      loadedPrimaryBgTarget = "";
      loadedPrimaryBgReady = false;
      const nextTarget = snapshot.nextUp || {
        number: 0,
        label: "Antrian",
        title: "Menyiapkan Lagu Berikutnya",
      };
      setOverlay(1, buildLoadingOverlay(nextTarget), 10);
      if (enteringTransition) {
        clearOverlay(2);
        applyVideoBottomMargin(0);
        if (prevMode !== "karaoke_eof") {
          issueStop();
        }
        clearIdleGraceTimer();
        idleGraceTimer = setTimeout(() => {
          idleGraceTimer = null;
          if (
            activeMode === "transition" &&
            lastSnapshot &&
            !lastSnapshot.current &&
            !lastSnapshot.intro &&
            !lastSnapshot.bgm?.playingTrack
          ) {
            activeMode = "idle_ready";
            syncState(lastSnapshot);
          }
        }, 1800);
      }
      return;
    }

    clearIdleGraceTimer();
    const idleBg = resolveIdleBg(settings);
    const idleBgSig = bgSignature(idleBg);
    const prevMode = activeMode;
    const prevBgmTarget = bgmVideoTarget;
    const prevBgmReady = bgmBgReady;
    const enteringPlainIdle = prevMode !== "idle" || activeKey !== "";
    if (enteringPlainIdle) {
      activeMode = "idle";
      activeKey = "";
      activeMeta = null;
      activeFileLoaded = false;
      awaitingFirstFrame = false;
      pendingStartSeekPos = 0;
      awaitingStartSeekTarget = 0;
      startSeekDeadline = 0;
      observedDuration = 0;
      lastPaused = null;
      bgmVideoTarget = "";
      pendingBgmVideoAdd = null;
      bgmBgReady = false;
      bgmAwaitingStartSeekTarget = 0;
      bgmStartSeekDeadline = 0;
      bgmFallbackSeekSent = false;
      if (!idleBg.active && (prevMode === "karaoke" || prevMode === "bgm" || prevMode === "intro")) {
        loadedPrimaryBgReady = false;
        drawIdleOverlay(false);
        issueStop();
      }
    }
    if (enteringPlainIdle || idleBgSig !== activeIdleBgSig) {
      activeIdleBg = idleBg;
      activeIdleBgSig = idleBgSig;
      if (idleBg.active) {
        const canReusePrimary =
          idleBg.active &&
          loadedPrimaryBgReady &&
          loadedPrimaryBgTarget === idleBg.target &&
          prevMode === "intro";
        const seamlessFromBgm =
          idleBg.active &&
          prevMode === "bgm" &&
          prevBgmReady &&
          prevBgmTarget === idleBg.target &&
          idleBg.kind === "image";
        const needsLoad = !canReusePrimary && loadedPrimaryBgTarget !== idleBg.target;
        if (needsLoad) {
          if (!seamlessFromBgm) {
            loadedPrimaryBgReady = false;
            drawIdleOverlay(false);
          } else {
            loadedPrimaryBgReady = true;
          }
          applyBgMediaProps(idleBg, { isBgm: false });
          loadedPrimaryBgTarget = idleBg.target;
          issueLoadFile(idleBg.target);
          sendCommand(["set_property", "pause", false]);
        } else {
          loadedPrimaryBgReady = true;
          applyBgMediaProps(idleBg, { isBgm: false });
        }
      } else {
        loadedPrimaryBgReady = false;
        const hadFile = Boolean(loadedPrimaryBgTarget);
        drawIdleOverlay(false);
        resetBgMediaProps();
        if (hadFile) issueStop();
      }
      drawIdleOverlay(false);
    }
    applyLoudnessFilter(null);
    applyVolume(playback?.volume ?? 100, playback?.muted ?? false);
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
      bgmBgReady,
      loadedPrimaryBgTarget,
      loadedPrimaryBgReady,
      loadFileCount,
      videoAddCount,
      vfSetCount,
      appliedBgProps: { ...appliedBgProps },
      bgmLivePos,
      appliedStartProp,
    }),
  };
}
