import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createNativePlayer, findMpvBinary } from "../native-player.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SERVER_PATH = path.join(REPO_ROOT, "server.js");
const LIVE_LICENSE_PATH = path.join(REPO_ROOT, "data", "license.json");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on("error", reject);
  });
}

function readAccessCode(dataDir) {
  const text = fs.readFileSync(path.join(dataDir, "kode-akses.txt"), "utf8");
  const m = text.match(/Kode Akses\s*:\s*([0-9][0-9\s-]+)/i);
  if (!m) throw new Error("Failed to read access code from kode-akses.txt");
  return m[1].replace(/\D/g, "").trim();
}

async function waitFor(fn, timeoutMs = 15_000, intervalMs = 50, label = "condition") {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}`);
}

function makeTestWav(durationSec = 15, sampleRate = 16000) {
  const samples = Math.floor(sampleRate * durationSec);
  const dataSize = samples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write("WAVE", 8);
  buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < samples; i += 1) {
    const s = Math.sin((2 * Math.PI * 330 * i) / sampleRate) * 0.1;
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

function connectMpvInspector(pipePrefix) {
  const pipeName = fs.readdirSync("\\\\.\\pipe\\").find((n) => n.startsWith(pipePrefix));
  assert.ok(pipeName, `mpv IPC pipe not found for prefix ${pipePrefix}`);
  const sock = net.connect(`\\\\.\\pipe\\${pipeName}`);
  let buf = "";
  let seq = 6000;
  const pending = new Map();
  sock.on("data", (d) => {
    buf += d.toString("utf8");
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (!line) continue;
      const msg = JSON.parse(line);
      if (msg.request_id && pending.has(msg.request_id)) {
        const p = pending.get(msg.request_id);
        pending.delete(msg.request_id);
        if (msg.error && msg.error !== "success") p.rej(new Error(msg.error));
        else p.res(msg.data);
      }
    }
  });
  const getProp = (name) =>
    new Promise((res, rej) => {
      const id = seq++;
      pending.set(id, { res, rej });
      sock.write(JSON.stringify({ command: ["get_property", name], request_id: id }) + "\n");
    });
  return { sock, getProp };
}

async function runScenario1DirectMpvResume() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    console.log("SKIP 1: mpv binary not found");
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgm-res-1-"));
  const wav15 = path.join(tmpDir, "track15.wav");
  fs.writeFileSync(wav15, makeTestWav(15));

  const prevExtra = process.env.KARIST_MPV_EXTRA_ARGS;
  const prevWin = process.env.KARIST_MPV_WINDOWED;
  process.env.KARIST_MPV_EXTRA_ARGS = "--vo=null --ao=null";
  process.env.KARIST_MPV_WINDOWED = "1";

  let connected = false;
  let disconnects = 0;
  const bgmReports = [];
  const karaokeReports = [];
  const player = createNativePlayer({
    exe: found.exe,
    toolsDir: path.join(REPO_ROOT, "tools"),
    lowMem: true,
    port: 39992,
    internalToken: "bgm-res-token",
    onConnected: () => { connected = true; },
    onDisconnected: () => { disconnects += 1; },
    onBgmProgress: (meta, pos) => { bgmReports.push({ trackId: meta.trackId, pos }); },
    onProgress: (meta, pos) => { karaokeReports.push({ ticketId: meta.ticketId, pos }); },
    log: () => {},
  });

  let insp = null;
  try {
    assert.equal(player.launch(), true);
    await waitFor(() => connected, 8000, 40, "mpv connect");
    insp = connectMpvInspector(`karist-mpv-${process.pid}-`);

    const settings = { tickerMode: "off", chimeEnabled: false, idleBgMode: "plain" };

    // A. Initial load with saved position 6.5s -> must NOT emit < 5.0s reports
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 35,
        position: 6.5,
        seekId: 1,
        transitionSeq: 1,
        playingTrack: { id: "t1", title: "Track 1", duration: 15, localFile: wav15 },
      },
      playback: { volume: 70, muted: false },
      settings,
    });
    assert.equal(player.getOverlayState().appliedStartProp, "6.50");
    await waitFor(async () => {
      const pos = await insp.getProp("time-pos").catch(() => 0);
      return pos >= 6.2;
    }, 4000, 40, "BGM resume at 6.5s");
    await sleep(300);
    assert.ok(
      bgmReports.filter((r) => r.trackId === "t1").every((r) => r.pos >= 5.0),
      `Expected zero <5.0s BGM progress reports after resume, got ${JSON.stringify(bgmReports)}`,
    );

    // B. Manual Pause (Plain Idle) -> Resume Track 1 at 7.4s
    player.syncState({
      current: null,
      intro: null,
      bgm: { volume: 35, position: 7.4, seekId: 1, transitionSeq: 1, playingTrack: null },
      playback: { volume: 70, muted: false },
      settings,
    });
    await sleep(150);
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 35,
        position: 7.4,
        seekId: 1,
        transitionSeq: 1,
        playingTrack: { id: "t1", title: "Track 1", duration: 15, localFile: wav15 },
      },
      playback: { volume: 70, muted: false },
      settings,
    });
    await waitFor(async () => {
      const pos = await insp.getProp("time-pos").catch(() => 0);
      return pos >= 7.1;
    }, 4000, 40, "BGM resume after pause at 7.4s");

    // C. Karaoke interrupt -> start MUST reset to "none" and Karaoke plays near 0:00
    player.syncState({
      current: {
        ticketId: "tk1",
        slotNo: 1,
        number: 1,
        label: "Meja 1",
        title: "Karaoke 1",
        duration: 15,
        loudnessDb: 0,
        localFile: wav15,
        startedAt: "2026-12-26T00:00:00Z",
        retryCount: 0,
      },
      intro: null,
      bgm: { volume: 35, position: 7.4, seekId: 1, transitionSeq: 1, playingTrack: null },
      playback: { volume: 70, muted: false, paused: false, seekId: 0, position: 0 },
      settings,
    });
    assert.equal(player.getOverlayState().appliedStartProp, "none", "Karaoke must reset start=none");
    await waitFor(async () => {
      const pos = await insp.getProp("time-pos").catch(() => -1);
      return pos >= 0.05 && pos < 2.0;
    }, 4000, 40, "Karaoke starts near 0:00");

    // D. Karaoke ends -> BGM resumes Track 1 at 7.4s
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 35,
        position: 7.4,
        seekId: 1,
        transitionSeq: 1,
        playingTrack: { id: "t1", title: "Track 1", duration: 15, localFile: wav15 },
      },
      playback: { volume: 70, muted: false },
      settings,
    });
    await waitFor(async () => {
      const pos = await insp.getProp("time-pos").catch(() => 0);
      return pos >= 7.1;
    }, 4000, 40, "BGM auto-resume after Karaoke at 7.4s");

    // E. Switch to Track 2 at 0s -> start resets to "none" and plays near 0:00
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 35,
        position: 0,
        seekId: 2,
        transitionSeq: 2,
        playingTrack: { id: "t2", title: "Track 2", duration: 15, localFile: wav15 },
      },
      playback: { volume: 70, muted: false },
      settings,
    });
    assert.equal(player.getOverlayState().appliedStartProp, "none", "Track 2 at 0s must reset start=none");
    await waitFor(async () => {
      const pos = await insp.getProp("time-pos").catch(() => -1);
      return pos >= 0.05 && pos < 1.8;
    }, 4000, 40, "Track 2 starts near 0:00");

    assert.equal(disconnects, 0, "mpv must stay connected in Scenario 1");
    console.log("PASS 1: Direct mpv.exe BGM resume (6.5s -> pause/resume 7.4s -> Karaoke 0s -> BGM 7.4s -> Track2 0s)");
  } finally {
    insp?.sock?.destroy();
    player.shutdown();
    if (prevExtra === undefined) delete process.env.KARIST_MPV_EXTRA_ARGS;
    else process.env.KARIST_MPV_EXTRA_ARGS = prevExtra;
    if (prevWin === undefined) delete process.env.KARIST_MPV_WINDOWED;
    else process.env.KARIST_MPV_WINDOWED = prevWin;
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

async function startMpvServer(port, dataDir, cacheDir) {
  const child = spawn(process.execPath, [SERVER_PATH], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      KARIST_DATA_DIR: dataDir,
      KARIST_CACHE_DIR: cacheDir,
      KARIST_LOW_MEM: "1",
      KARIST_PLAYER: "mpv",
      KARIST_MPV_WINDOWED: "1",
      KARIST_MPV_EXTRA_ARGS: "--vo=null --ao=null",
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  const logs = [];
  child.stdout.on("data", (d) => logs.push(d.toString("utf8")));
  child.stderr.on("data", (d) => logs.push(d.toString("utf8")));
  const baseUrl = `http://127.0.0.1:${port}`;
  await waitFor(
    async () => {
      if (child.exitCode !== null) {
        throw new Error(`Server exited early (${child.exitCode}): ${logs.join("")}`);
      }
      try {
        const res = await fetch(`${baseUrl}/api/auth/status`);
        return res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"));
      } catch {
        return false;
      }
    },
    12_000,
    60,
    "server boot",
  );
  const extractCookie = (res) =>
    (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("karist_sid="))?.split(";")[0] || "";
  const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "ResOp" }),
  });
  assert.equal(opLogin.status, 200);
  const opCookie = extractCookie(opLogin);
  const stop = async () => {
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await Promise.race([new Promise((r) => child.once("exit", r)), sleep(2500)]);
      if (child.exitCode === null) child.kill("SIGKILL");
    }
    await sleep(300);
  };
  return { child, baseUrl, opCookie, stop, logs };
}

async function runScenario2ServerRestartPersistence() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe || !fs.existsSync(LIVE_LICENSE_PATH)) {
    console.log("SKIP 2: mpv binary or data/license.json not found");
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgm-res-2-"));
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));

  const f1 = path.join(cacheDir, "RESBGM00001.bgm.m4a");
  const f2 = path.join(cacheDir, "RESBGM00002.bgm.m4a");
  const wav25 = makeTestWav(25);
  fs.writeFileSync(f1, wav25);
  fs.writeFileSync(f2, wav25);

  fs.writeFileSync(
    path.join(dataDir, "state.json"),
    JSON.stringify({
      session: { id: "res-sess", date: "2026-12-26", nextNumber: 1, archivedDone: 0 },
      tickets: [],
      tableCycles: {},
      current: null,
      intro: null,
      events: [],
      bgm: {
        enabled: true,
        activeIndex: 0,
        volume: 35,
        position: 0,
        seekId: 1,
        transitionSeq: 1,
        tracks: [
          {
            id: "bgm_r1",
            videoId: "RESBGM00001",
            url: "https://www.youtube.com/watch?v=RESBGM00001",
            title: "BGM Resume 1",
            duration: 25,
            thumbnail: "",
            status: "ready",
            file: f1,
            error: null,
          },
          {
            id: "bgm_r2",
            videoId: "RESBGM00002",
            url: "https://www.youtube.com/watch?v=RESBGM00002",
            title: "BGM Resume 2",
            duration: 25,
            thumbnail: "",
            status: "ready",
            file: f2,
            error: null,
          },
        ],
      },
      settings: {
        introMode: "off",
        idleBgMode: "plain",
        chimeEnabled: false,
      },
    }),
    "utf8",
  );

  const port = await getFreePort();
  let srv = null;
  try {
    // Run 1: seek to 10s, let mpv play and periodically save to state.json (>= 13s saved on disk)
    srv = await startMpvServer(port, dataDir, cacheDir);
    const seek1 = await fetch(`${srv.baseUrl}/api/bgm/seek`, {
      method: "POST",
      headers: { Cookie: srv.opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ position: 10 }),
    });
    assert.equal(seek1.status, 200);

    // Wait for periodic 3s disk persistence to actually flush >= 12.5s (simulates hard X-close on Windows)
    await waitFor(
      () => {
        try {
          const raw = JSON.parse(fs.readFileSync(path.join(dataDir, "state.json"), "utf8"));
          return Number(raw?.bgm?.position) >= 12.5;
        } catch {
          return false;
        }
      },
      10_000,
      150,
      "periodic bgm.position >= 12.5 persisted to disk",
    );
    const savedBeforeRestart = JSON.parse(fs.readFileSync(path.join(dataDir, "state.json"), "utf8"));
    const savedPos = Number(savedBeforeRestart.bgm.position);
    await srv.stop();
    srv = null;

    // Run 2: restart server -> must resume bgm_r1 at savedPos (never 0)
    srv = await startMpvServer(port, dataDir, cacheDir);
    await waitFor(
      async () => {
        const res = await fetch(`${srv.baseUrl}/api/state`, { headers: { Cookie: srv.opCookie } });
        const st = await res.json();
        return st.bgm?.currentTrack?.id === "bgm_r1" && Number(st.bgm?.position) >= savedPos - 0.5;
      },
      8000,
      100,
      "resumed bgm_r1 after restart",
    );
    // Let mpv report live ticks and ensure it did NOT jump back to 0
    await sleep(1600);
    const stAfterTicks = await (await fetch(`${srv.baseUrl}/api/state`, { headers: { Cookie: srv.opCookie } })).json();
    assert.equal(stAfterTicks.bgm?.currentTrack?.id, "bgm_r1");
    assert.ok(
      Number(stAfterTicks.bgm?.position) >= savedPos - 0.5,
      `Expected resumed position >= ${savedPos - 0.5}, got ${stAfterTicks.bgm?.position}`,
    );

    // Run 2 -> seek to 18s (only 7s < 10s left on 25s track!) -> wait flush -> restart -> must advance to bgm_r2 at 0:00
    const seek2 = await fetch(`${srv.baseUrl}/api/bgm/seek`, {
      method: "POST",
      headers: { Cookie: srv.opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ position: 18 }),
    });
    assert.equal(seek2.status, 200);
    await waitFor(
      () => {
        try {
          const raw = JSON.parse(fs.readFileSync(path.join(dataDir, "state.json"), "utf8"));
          return Number(raw?.bgm?.position) >= 18;
        } catch {
          return false;
        }
      },
      4000,
      100,
      "bgm.position >= 18 persisted to disk",
    );
    await srv.stop();
    srv = null;

    // Run 3: restart -> recoverAfterRestart sees <10s left -> advances to bgm_r2 at 0:00
    srv = await startMpvServer(port, dataDir, cacheDir);
    const stAdvanced = await waitFor(
      async () => {
        const res = await fetch(`${srv.baseUrl}/api/state`, { headers: { Cookie: srv.opCookie } });
        const st = await res.json();
        return st.bgm?.currentTrack?.id === "bgm_r2" ? st : null;
      },
      8000,
      100,
      "auto-advance to bgm_r2 when <10s left on restart",
    );
    assert.ok(
      Number(stAdvanced.bgm?.position) < 4,
      `Expected bgm_r2 to start near 0:00, got ${stAdvanced.bgm?.position}`,
    );
    console.log(
      `PASS 2: Full server+mpv restart persistence (resumed bgm_r1 at ${savedPos.toFixed(1)}s->${stAfterTicks.bgm.position.toFixed(1)}s; <10s left advanced to bgm_r2 at ${stAdvanced.bgm.position.toFixed(1)}s)`,
    );
  } finally {
    await srv?.stop();
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

async function main() {
  await runScenario1DirectMpvResume();
  await runScenario2ServerRestartPersistence();
  console.log("ALL BGM RESUME TESTS PASSED");
}

main().catch((err) => {
  console.error("BGM RESUME TEST FAILED:", err);
  process.exit(1);
});
