import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { execFileSync, spawn } from "node:child_process";

function isNonEmptyFile(filePath) {
  if (!filePath) return false;
  try {
    return fs.statSync(filePath).size > 0;
  } catch {
    return false;
  }
}

export function findMpvBinary(toolsDir) {
  const envPath = String(process.env.MPV_PATH || "").trim();
  if (envPath) {
    if (isNonEmptyFile(envPath)) {
      return { exe: envPath, source: "env" };
    }
    return null;
  }

  const exeName = process.platform === "win32" ? "mpv.exe" : "mpv";
  if (toolsDir) {
    const portable = path.join(toolsDir, "mpv", exeName);
    if (isNonEmptyFile(portable)) {
      return { exe: portable, source: "portable" };
    }
  }

  try {
    const cmd = process.platform === "win32" ? "where" : "which";
    const out = execFileSync(cmd, [process.platform === "win32" ? "mpv" : "mpv"], {
      windowsHide: true,
      encoding: "utf8",
      timeout: 3000,
    });
    const first = String(out || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find(Boolean);
    if (first && isNonEmptyFile(first)) {
      return { exe: first, source: "path" };
    }
  } catch {
    // mpv tidak ditemukan di PATH.
  }
  return null;
}

export function verifyMpvBinary(exePath) {
  if (!isNonEmptyFile(exePath)) {
    return { ok: false, error: `File mpv tidak ditemukan atau kosong: ${exePath || "-"}` };
  }
  try {
    const out = execFileSync(exePath, ["--version"], {
      windowsHide: true,
      encoding: "utf8",
      timeout: 4000,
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
  let pendingReplaceCount = 0;
  let lastSeekId = -1;
  let lastBgmSeekId = -1;
  let lastVolume = null;
  let lastMuted = null;
  let lastPaused = null;
  let lastProgressSentAt = 0;
  let lastBgmProgressSentAt = 0;
  let introTimer = null;

  function clearIntroTimer() {
    if (introTimer) {
      clearInterval(introTimer);
      introTimer = null;
    }
  }

  function sendCommand(command) {
    if (!connected || !socket || socket.destroyed) return false;
    try {
      const payload = JSON.stringify({ command, request_id: reqSeq++ }) + "\n";
      socket.write(payload);
      return true;
    } catch {
      return false;
    }
  }

  function showOsd(text, ms = 4000) {
    if (!text) return;
    sendCommand(["show-text", String(text), Math.max(500, Math.round(ms))]);
  }

  function resetPlaybackState() {
    clearIntroTimer();
    activeMode = "idle";
    activeKey = "";
    activeMeta = null;
    pendingReplaceCount = 0;
    lastSeekId = -1;
    lastBgmSeekId = -1;
    lastVolume = null;
    lastMuted = null;
    lastPaused = null;
  }

  function handleMessage(msg) {
    if (!msg || typeof msg !== "object") return;

    if (msg.event === "end-file") {
      const reason = String(msg.reason || "");
      if (reason === "stop" || reason === "redirect") {
        if (pendingReplaceCount > 0) pendingReplaceCount -= 1;
        return;
      }
      if (reason === "quit") return;

      const mode = activeMode;
      const meta = activeMeta ? { ...activeMeta } : null;
      if (reason === "eof") {
        if (mode === "karaoke" && meta) {
          activeMode = "idle";
          activeKey = "";
          activeMeta = null;
          onTrackEnded?.(meta);
        } else if (mode === "bgm" && meta) {
          activeMode = "idle";
          activeKey = "";
          activeMeta = null;
          onBgmEnded?.(meta);
        }
        return;
      }
      if (reason === "error") {
        const message = String(msg.file_error || "Native Player (mpv) gagal memutar video.").slice(0, 320);
        if (mode === "karaoke" && meta) {
          activeMode = "idle";
          activeMeta = null;
          onTrackError?.({ ...meta, message });
        } else if (mode === "bgm" && meta) {
          activeMode = "idle";
          activeKey = "";
          activeMeta = null;
          onBgmEnded?.(meta);
        }
      }
      return;
    }

    if (msg.event === "property-change" && msg.name === "time-pos") {
      const pos = Number(msg.data);
      if (!Number.isFinite(pos) || pos < 0) return;
      const now = Date.now();
      if (activeMode === "karaoke" && activeMeta && now - lastProgressSentAt >= 800) {
        lastProgressSentAt = now;
        onProgress?.({ ...activeMeta }, pos);
      } else if (activeMode === "bgm" && activeMeta && now - lastBgmProgressSentAt >= 1200) {
        lastBgmProgressSentAt = now;
        onBgmProgress?.({ ...activeMeta }, pos);
      }
    }
  }

  function handleDisconnected(code) {
    const wasConnected = connected;
    connected = false;
    clearIntroTimer();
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
        showOsd("Karist Native Player (mpv) siap", 2500);
        onConnected?.();
      });
      sock.on("data", (chunk) => {
        recvBuffer += chunk.toString("utf8");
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
      "--idle=yes",
      "--force-window=yes",
      ...(process.env.KARIST_MPV_WINDOWED === "1" ? [] : ["--fs"]),
      "--keep-open=no",
      "--osc=no",
      "--osd-level=1",
      "--osd-font-size=38",
      "--osd-duration=4000",
      "--title=Karist - Layar TV (Native Player mpv)",
      `--input-ipc-server=${pipePath}`,
      "--cache=yes",
      "--demuxer-max-bytes=24MiB",
      "--demuxer-max-back-bytes=4MiB",
      "--hwdec=auto-safe",
      "--no-ytdl",
      `--http-header-fields=Cookie: karist_sid=${internalToken}`,
      ...extraArgs,
    ];

    try {
      const spawned = spawn(exe, args, {
        stdio: ["ignore", "ignore", "ignore"],
        windowsHide: false,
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

  function applyVolume(volume, muted) {
    const v = Math.max(0, Math.min(100, Math.round(Number(volume) || 0)));
    const m = Boolean(muted);
    if (v !== lastVolume) {
      lastVolume = v;
      sendCommand(["set_property", "volume", v]);
    }
    if (m !== lastMuted) {
      lastMuted = m;
      sendCommand(["set_property", "mute", m]);
    }
  }

  function issueStop() {
    if (activeMode === "karaoke" || activeMode === "bgm") {
      pendingReplaceCount += 1;
    }
    sendCommand(["stop"]);
  }

  function syncState({ current, intro, bgm, playback } = {}) {
    if (!connected) return;

    if (intro && !current) {
      applyVolume(playback?.volume ?? 100, playback?.muted ?? false);
      const introKey = `intro:${intro.ticketId}:${intro.slotNo}:${intro.startedAt}`;
      if (activeKey !== introKey) {
        clearIntroTimer();
        if (activeMode === "karaoke" || activeMode === "bgm") issueStop();
        activeMode = "intro";
        activeKey = introKey;
        activeMeta = null;
        lastSeekId = -1;
        lastPaused = null;
        const renderIntroOsd = () => {
          const leftSec = Math.max(0, Math.ceil((Number(intro.endsAt) - Date.now()) / 1000));
          const num = String(intro.number || 0).padStart(3, "0");
          showOsd(`Bersiap #${num} · ${intro.label || ""}\n${intro.title || ""} (${leftSec} dtk)`, 1500);
        };
        renderIntroOsd();
        introTimer = setInterval(renderIntroOsd, 1000);
      }
      return;
    }

    if (current) {
      clearIntroTimer();
      applyVolume(playback?.volume ?? 100, playback?.muted ?? false);

      if (current.playbackError) {
        const errKey = `err:${current.ticketId}:${current.slotNo}:${current.startedAt}:${current.retryCount || 0}`;
        if (activeKey !== errKey) {
          if (activeMode === "karaoke" || activeMode === "bgm") issueStop();
          activeMode = "idle";
          activeKey = errKey;
          activeMeta = null;
          lastPaused = true;
          showOsd("Pemutaran bermasalah - menunggu tindakan Operator", 8000);
        }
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
        lastSeekId = seekId;
        lastPaused = paused;
        lastProgressSentAt = 0;
        sendCommand(["loadfile", target, "replace"]);
        sendCommand(["set_property", "pause", paused]);
        const num = String(current.number || 0).padStart(3, "0");
        showOsd(`#${num} ${current.label || ""} · ${current.title || ""}`, 5000);
      } else {
        if (paused !== lastPaused) {
          lastPaused = paused;
          sendCommand(["set_property", "pause", paused]);
        }
        if (seekId !== lastSeekId) {
          lastSeekId = seekId;
          const pos = Math.max(0, Number(playback?.position) || 0);
          sendCommand(["seek", pos, "absolute"]);
        }
      }
      return;
    }

    if (bgm?.playingTrack) {
      clearIntroTimer();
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
        lastBgmSeekId = bgmSeekId;
        lastPaused = false;
        lastBgmProgressSentAt = 0;
        sendCommand(["loadfile", target, "replace"]);
        sendCommand(["set_property", "pause", false]);
        showOsd(`Musik Latar · ${track.title || ""}`, 4000);
      } else if (bgmSeekId !== lastBgmSeekId) {
        lastBgmSeekId = bgmSeekId;
        const pos = Math.max(0, Number(bgm.position) || 0);
        sendCommand(["seek", pos, "absolute"]);
      }
      return;
    }

    clearIntroTimer();
    if (activeMode !== "idle" || activeKey !== "") {
      if (activeMode === "karaoke" || activeMode === "bgm") {
        issueStop();
      }
      activeMode = "idle";
      activeKey = "";
      activeMeta = null;
      lastPaused = null;
      showOsd("Karist Siap · Menunggu Antrian", 3000);
    }
  }

  function showBell(text) {
    if (!connected) return;
    showOsd(text || "Panggilan antrian!", 3500);
  }

  function shutdown() {
    shuttingDown = true;
    clearIntroTimer();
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
    shutdown,
    isConnected: () => connected,
  };
}
