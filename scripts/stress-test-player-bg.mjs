import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createNativePlayer, findMpvBinary } from "../native-player.js";
import { ensureChimeWav } from "../native-osd.js";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SERVER_PATH = path.join(REPO_ROOT, "server.js");
const LIVE_LICENSE_PATH = path.join(REPO_ROOT, "data", "license.json");
const STAGE_FILE = path.join(REPO_ROOT, "public", "stage-backdrop.jpg");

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

async function waitFor(fn, timeoutMs = 15_000, intervalMs = 50) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

function makeMinimalPng() {
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082",
    "hex",
  );
}

function makeMinimalMp4Header() {
  const buf = Buffer.alloc(32, 0);
  buf.writeUInt32BE(24, 0);
  buf.write("ftypisom", 4, "ascii");
  buf.writeUInt32BE(0x200, 12);
  buf.write("isomiso2", 16, "ascii");
  buf.writeUInt32BE(8, 24);
  buf.write("free", 28, "ascii");
  return buf;
}

function createMockYtDlpScript(tmpDir) {
  const scriptPath = path.join(tmpDir, "pbg-yt-dlp.mjs");
  const code = `
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "SIMPBG00001";
const isDumpJson = args.includes("--dump-single-json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (videoId.startsWith("SIMFL1")) {
    await sleep(60);
    process.stderr.write("ERROR: [youtube] " + videoId + ": Video unavailable\\n");
    process.exit(1);
  }
  if (isDumpJson) {
    await sleep(30);
    process.stdout.write(JSON.stringify({
      id: videoId,
      title: "Judul " + videoId,
      duration: 210,
      thumbnail: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    }) + "\\n");
    return;
  }
  await sleep(50);
  process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
}
main().catch((e) => { process.stderr.write(String(e) + "\\n"); process.exit(1); });
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return scriptPath;
}

function createMockFetchPreload(tmpDir) {
  const preloadPath = path.join(tmpDir, "pbg-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(SIM[A-Za-z0-9_-]{8})/);
  if (m) {
    const id = m[1];
    if (id.startsWith("SIMFL1")) {
      const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
        playabilityStatus: { status: "ERROR", reason: "Video unavailable" },
      }) + ";</script></html>";
      return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
    }
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      videoDetails: {
        videoId: id,
        title: "Judul " + id,
        lengthSeconds: "210",
        thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" }] },
      },
    }) + ";</script></html>";
    return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
  }
  if (url.startsWith("https://mock.googlevideo.test/")) {
    return new Response("#EXTM3U\\n#EXT-X-ENDLIST\\n", { status: 200 });
  }
  return origFetch(input, init);
};
`;
  fs.writeFileSync(preloadPath, code, "utf8");
  return preloadPath;
}

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function afSummary(afData) {
  if (!afData) return "";
  if (typeof afData === "string") return afData;
  if (Array.isArray(afData)) {
    return afData
      .map((e) => (e && typeof e === "object" ? `${e.name || ""}:${JSON.stringify(e.params || {})}` : String(e)))
      .join(",");
  }
  return JSON.stringify(afData);
}

async function runScenario1And3() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-pbg-"));
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const mockYtDlp = createMockYtDlpScript(tmpDir);
  const mockFetch = createMockFetchPreload(tmpDir);
  const child = spawn(process.execPath, ["--import", pathToFileURL(mockFetch).href, SERVER_PATH], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      KARIST_DATA_DIR: dataDir,
      KARIST_CACHE_DIR: cacheDir,
      KARIST_LOW_MEM: "1",
      KARIST_PLAYER: "browser",
      YTDLP_PATH: mockYtDlp,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });

  const logs = [];
  child.stdout.on("data", (d) => logs.push(d.toString("utf8")));
  child.stderr.on("data", (d) => logs.push(d.toString("utf8")));

  const sseReqs = [];
  try {
    await waitFor(async () => {
      if (child.exitCode !== null) {
        throw new Error(`Server exited early (${child.exitCode}): ${logs.join("")}`);
      }
      try {
        const res = await fetch(`${baseUrl}/api/auth/status`);
        return res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"));
      } catch {
        return false;
      }
    });

    const extractCookie = (res) =>
      (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("karist_sid="))?.split(";")[0] || "";

    const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "StressOp" }),
    });
    assert.equal(opLogin.status, 200);
    const opCookie = extractCookie(opLogin);

    const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "StressTV" }),
    });
    assert.equal(dispLogin.status, 200);
    const dispCookie = extractCookie(dispLogin);

    // Upload valid custom backgrounds to BOTH intro-bg (PNG) and idle-bg (MP4)
    const upIntro = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "image/png", "X-File-Name": "intro.png" },
      body: makeMinimalPng(),
    });
    assert.equal(upIntro.status, 200);
    const upIdle = await fetch(`${baseUrl}/api/settings/idle-bg`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "video/mp4", "X-File-Name": "idle.mp4" },
      body: makeMinimalMp4Header(),
    });
    assert.equal(upIdle.status, 200);

    // Connect 10 SSE clients (5 operator + 5 display)
    for (let i = 0; i < 10; i += 1) {
      const role = i < 5 ? "operator" : "display";
      const cookie = i < 5 ? opCookie : dispCookie;
      const req = http.get(
        { hostname: "127.0.0.1", port, path: `/api/events?role=${role}`, headers: { Cookie: cookie } },
        (res) => res.resume(),
      );
      req.on("error", () => {});
      sseReqs.push(req);
    }
    await sleep(150);

    // Scenario 1: Burst 40 rapid settings updates + 15 tickets (30 slots) + 25 latency samples
    let http500s = 0;
    const settingsPromises = [];
    for (let i = 0; i < 40; i += 1) {
      const p = fetch(`${baseUrl}/api/settings`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          introBgMode: i % 2 === 0 ? "custom" : "stage",
          introBgZoom: 1 + (i % 15) * 0.1,
          introBgBlur: i % 21,
          introBgOpacity: 50 + (i % 38),
          idleBgMode: ["default", "plain", "same", "custom"][i % 4],
          idleBgZoom: 1 + (i % 10) * 0.12,
          idleBgPanX: ((i * 7) % 60) - 30,
          idleBgOpacity: 52 + (i % 36),
        }),
      }).then((r) => {
        if (r.status >= 500) http500s += 1;
        return r.status;
      });
      settingsPromises.push(p);
    }

    const ticketPromises = [];
    for (let i = 0; i < 15; i += 1) {
      const idA = `SIMPBG${String(i * 2 + 1).padStart(5, "0")}`;
      const idB = `SIMPBG${String(i * 2 + 2).padStart(5, "0")}`;
      const p = fetch(`${baseUrl}/api/tickets`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: JSON.stringify({
          label: `Meja ${i + 1}`,
          songs: [
            `https://www.youtube.com/watch?v=${idA}`,
            `https://youtu.be/${idB}`,
          ],
        }),
      }).then((r) => {
        if (r.status >= 500) http500s += 1;
        return r.status;
      });
      ticketPromises.push(p);
    }

    const latencies = [];
    for (let i = 0; i < 25; i += 1) {
      const t0 = performance.now();
      const res = await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } });
      if (res.status >= 500) http500s += 1;
      await res.text();
      latencies.push(performance.now() - t0);
      await sleep(15);
    }

    await Promise.all([...settingsPromises, ...ticketPromises]);
    assert.equal(http500s, 0, "Expected zero HTTP 500 errors during storm");
    assert.equal(child.exitCode, null, "Server process must remain healthy");
    const p50 = percentile(latencies, 50);
    const p90 = percentile(latencies, 90);
    const p95 = percentile(latencies, 95);
    const p99 = percentile(latencies, 99);
    const top5 = [...latencies].sort((a, b) => b - a).slice(0, 5).map((v) => Number(v.toFixed(1)));
    assert.ok(p50 < 15, `Expected p50 < 15ms, got ${p50.toFixed(1)}ms (top5=${JSON.stringify(top5)})`);
    assert.ok(p90 < 50, `Expected p90 < 50ms, got ${p90.toFixed(1)}ms (top5=${JSON.stringify(top5)})`);
    assert.ok(p99 < 600, `Expected p99 < 600ms, got ${p99.toFixed(1)}ms (top5=${JSON.stringify(top5)})`);
    console.log(
      `PASS 1: Hot-path lightness under custom intro+idle bg & storm (p50=${p50.toFixed(1)}ms, p90=${p90.toFixed(1)}ms, p95=${p95.toFixed(1)}ms, p99=${p99.toFixed(1)}ms, top5=${JSON.stringify(top5)}, 500s=0)`,
    );

    // Clear queue cleanly before Scenario 3
    const stBefore = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } })).json();
    for (const tk of stBefore.queue || []) {
      await fetch(`${baseUrl}/api/tickets/${tk.id}/void`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
    }
    await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ introMode: "off" }),
    });
    await waitFor(async () => {
      const s = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } })).json();
      return !s.current && !s.intro && (s.queue || []).length === 0;
    });

    // Scenario 3: Queue resilience & auto-recovery under mixed errors
    const permRes = await fetch(`${baseUrl}/api/tickets`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ label: "Meja Fail", songs: ["https://www.youtube.com/watch?v=SIMFL100001"] }),
    });
    assert.equal(permRes.status, 201);
    const permTicketId = (await permRes.json()).ticket.id;

    const okRes = await fetch(`${baseUrl}/api/tickets`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ label: "Meja Gas", songs: ["Gas karaoke https://youtu.be/SIMHLS00001!"] }),
    });
    assert.equal(okRes.status, 201);

    // Permanent failure fails fast and valid WhatsApp share-text song enters playing state
    const playingState = await waitFor(async () => {
      const s = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } })).json();
      const failed = (s.queue || []).find((t) => t.id === permTicketId)?.slots?.[0]?.status === "failed";
      return failed && s.current && s.current.videoId === "SIMHLS00001" ? s : null;
    }, 10_000);
    assert.ok(playingState.current.hlsUrl, "Valid song should start via HLS");

    // First playback error auto-recovers (HLS -> progressive)
    const e1 = await (await fetch(`${baseUrl}/api/play/error`, {
      method: "POST",
      headers: { Cookie: dispCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: playingState.current.ticketId,
        slotNo: playingState.current.slotNo,
        startedAt: playingState.current.startedAt,
        message: "HTTP Error 403: Forbidden",
      }),
    })).json();
    assert.equal(e1.ok, true);
    assert.equal(e1.autoRetried, true);
    assert.equal(e1.current.hlsUrl, null);
    assert.equal(e1.current.retryCount, 1);

    // Second playback error holds cleanly (no infinite loop)
    const e2 = await (await fetch(`${baseUrl}/api/play/error`, {
      method: "POST",
      headers: { Cookie: dispCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        ticketId: e1.current.ticketId,
        slotNo: e1.current.slotNo,
        startedAt: e1.current.startedAt,
        message: "HTTP Error 403: Forbidden",
      }),
    })).json();
    assert.equal(e2.ok, true);
    assert.equal(e2.autoRetried, false);
    assert.equal(e2.held, true);

    // Skip cleanly returns to idle
    const skipRes = await fetch(`${baseUrl}/api/tickets/${e2.current ? e2.current.ticketId : playingState.current.ticketId}/skip`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(skipRes.status, 200);
    await fetch(`${baseUrl}/api/tickets/${permTicketId}/void`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    await waitFor(async () => {
      const s = await (await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } })).json();
      return !s.current && !s.intro;
    });
    console.log("PASS 3: Mixed-error queue resilience, WhatsApp URL parse, auto-recovery & clean skip to idle");
  } finally {
    for (const req of sseReqs) req.destroy();
    child.kill("SIGTERM");
    await sleep(300);
    if (child.exitCode === null) child.kill("SIGKILL");
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore Windows temp lock.
    }
  }
}

async function runScenario2MpvCycles() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    console.log("SKIP 2: mpv binary not found");
    return;
  }
  const wavFile = ensureChimeWav();
  assert.ok(wavFile, "chime wav must exist");

  const prevExtra = process.env.KARIST_MPV_EXTRA_ARGS;
  const prevWin = process.env.KARIST_MPV_WINDOWED;
  process.env.KARIST_MPV_EXTRA_ARGS = "--vo=null --ao=null";
  process.env.KARIST_MPV_WINDOWED = "1";

  let connected = false;
  let disconnects = 0;
  const player = createNativePlayer({
    exe: found.exe,
    toolsDir: path.join(REPO_ROOT, "tools"),
    lowMem: true,
    port: 39997,
    internalToken: "stress-token",
    onConnected: () => { connected = true; },
    onDisconnected: () => { disconnects += 1; },
    log: () => {},
  });

  let sock = null;
  try {
    assert.equal(player.launch(), true);
    await waitFor(() => connected, 8000, 50);
    const pipeName = fs.readdirSync("\\\\.\\pipe\\").find((n) => n.startsWith(`karist-mpv-${process.pid}-`));
    assert.ok(pipeName, "mpv IPC pipe not found");
    sock = net.connect(`\\\\.\\pipe\\${pipeName}`);
    let buf = "";
    let seq = 900;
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
    const getProp = (name) => new Promise((res, rej) => {
      const id = seq++;
      pending.set(id, { res, rej });
      sock.write(JSON.stringify({ command: ["get_property", name], request_id: id }) + "\n");
    });

    const CYCLES = 6;
    for (let c = 1; c <= CYCLES; c += 1) {
      const baseSettings = {
        tickerMode: "off",
        chimeEnabled: c % 2 === 1,
        introBgMode: "custom",
        introBgCustomFile: STAGE_FILE,
        introBgCustomKind: "image",
        introBgFit: "cover",
        introBgZoom: 1.4,
        introBgBlur: 6,
        introBgOpacity: 78,
        introBgStageFile: STAGE_FILE,
        idleBgMode: "custom",
        idleBgCustomFile: STAGE_FILE,
        idleBgCustomKind: "image",
        idleBgFit: "contain",
        idleBgZoom: 1.8,
        idleBgPanX: 20,
        idleBgPanY: -15,
        idleBgBlur: 8,
        idleBgOpacity: 62,
      };

      // A. Idle custom framed
      player.syncState({
        current: null,
        intro: null,
        bgm: { volume: 35, playingTrack: null },
        playback: { volume: 78, muted: false },
        settings: baseSettings,
      });
      await waitFor(async () => {
        const ps = await getProp("panscan");
        const vz = await getProp("video-zoom");
        return ps === 0 && Math.abs(vz - Math.log2(1.8)) < 0.02;
      }, 4000, 40);

      // B. BGM + idle video-add -> live plain -> live same
      player.syncState({
        current: null,
        intro: null,
        bgm: {
          volume: 35,
          position: 0,
          seekId: 0,
          transitionSeq: c,
          playingTrack: { id: `bgm-${c}`, title: `BGM ${c}`, duration: 10, localFile: wavFile },
        },
        playback: { volume: 78, muted: false },
        settings: baseSettings,
      });
      await waitFor(async () => (await getProp("vid")) === 1, 4000, 40);

      player.syncState({
        current: null,
        intro: null,
        bgm: {
          volume: 35,
          position: 0,
          seekId: 0,
          transitionSeq: c,
          playingTrack: { id: `bgm-${c}`, title: `BGM ${c}`, duration: 10, localFile: wavFile },
        },
        playback: { volume: 78, muted: false },
        settings: { ...baseSettings, idleBgMode: "plain" },
      });
      await waitFor(async () => (await getProp("vid")) === false, 4000, 40);

      player.syncState({
        current: null,
        intro: null,
        bgm: {
          volume: 35,
          position: 0,
          seekId: 0,
          transitionSeq: c,
          playingTrack: { id: `bgm-${c}`, title: `BGM ${c}`, duration: 10, localFile: wavFile },
        },
        playback: { volume: 78, muted: false },
        settings: { ...baseSettings, idleBgMode: "same" },
      });
      await waitFor(async () => {
        const vid = await getProp("vid");
        const ps = await getProp("panscan");
        return Boolean(vid) && ps === 1;
      }, 4000, 40);

      // C. Intro custom framed
      player.syncState({
        current: null,
        intro: {
          ticketId: `tk-${c}`,
          slotNo: 1,
          number: c,
          label: `Meja ${c}`,
          title: `Intro ${c}`,
          totalSec: 6,
          endsAt: Date.now() + 6000,
          startedAt: `2026-12-23T00:0${c}:00Z`,
        },
        playback: { volume: 78, muted: false },
        settings: baseSettings,
      });
      await waitFor(async () => {
        const vz = await getProp("video-zoom");
        return Math.abs(vz - Math.log2(1.4)) < 0.02;
      }, 4000, 40);

      // D. Karaoke playback purity check (zero leaked bg props, attenuate-only af applied)
      const loudnessDb = c % 2 === 0 ? 3.2 : -4.0;
      const expectAtten = c % 2 === 0;
      player.syncState({
        current: {
          ticketId: `tk-${c}`,
          slotNo: 1,
          startedAt: `2026-12-23T00:0${c}:10Z`,
          title: `Song ${c}`,
          duration: 180,
          loudnessDb,
          localFile: wavFile,
          retryCount: 0,
        },
        playback: { volume: 78, muted: false, paused: false, seekId: 0, position: 0 },
        settings: baseSettings,
      });
      await waitFor(async () => {
        const ps = await getProp("panscan");
        const vz = await getProp("video-zoom");
        const px = await getProp("video-pan-x");
        const py = await getProp("video-pan-y");
        const vf = await getProp("vf");
        const af = afSummary(await getProp("af"));
        const afOk = expectAtten
          ? af.includes("volume=-3.2dB") && !af.includes("alimiter")
          : af === "";
        return ps === 0 && vz === 0 && px === 0 && py === 0 && (!vf || vf.length === 0) && afOk;
      }, 4000, 40);

      // E. Pause -> resume -> error card -> recovery retry -> back to idle
      player.syncState({
        current: {
          ticketId: `tk-${c}`,
          slotNo: 1,
          startedAt: `2026-12-23T00:0${c}:10Z`,
          title: `Song ${c}`,
          duration: 180,
          loudnessDb,
          localFile: wavFile,
          retryCount: 0,
        },
        playback: { volume: 78, muted: false, paused: true, seekId: 0, position: 0.3 },
        settings: baseSettings,
      });
      await waitFor(async () => (await getProp("pause")) === true, 3000, 40);

      player.syncState({
        current: {
          ticketId: `tk-${c}`,
          slotNo: 1,
          startedAt: `2026-12-23T00:0${c}:10Z`,
          title: `Song ${c}`,
          duration: 180,
          loudnessDb,
          localFile: wavFile,
          retryCount: 0,
        },
        playback: { volume: 78, muted: false, paused: false, seekId: 0, position: 0.3 },
        settings: baseSettings,
      });
      await waitFor(async () => (await getProp("pause")) === false, 3000, 40);

      player.syncState({
        current: {
          ticketId: `tk-${c}`,
          slotNo: 1,
          startedAt: `2026-12-23T00:0${c}:10Z`,
          title: `Song ${c}`,
          duration: 180,
          playbackError: "HTTP Error 403",
          retryCount: 0,
        },
        playback: { volume: 78, muted: false, paused: true, seekId: 0, position: 0.3 },
        settings: baseSettings,
      });
      await sleep(80);

      player.syncState({
        current: {
          ticketId: `tk-${c}`,
          slotNo: 1,
          startedAt: `2026-12-23T00:0${c}:20Z`,
          title: `Song ${c}`,
          duration: 180,
          loudnessDb,
          localFile: wavFile,
          retryCount: 1,
        },
        playback: { volume: 78, muted: false, paused: false, seekId: 1, position: 0.3 },
        settings: baseSettings,
      });
      await waitFor(async () => (await getProp("pause")) === false && (await getProp("panscan")) === 0, 3000, 40);
    }

    // Final return to idle
    player.syncState({
      current: null,
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 78, muted: false },
      settings: { idleBgMode: "plain" },
    });
    await sleep(120);
    assert.equal(disconnects, 0, "mpv must stay connected across all 6 cycles");
    console.log(`PASS 2: Real mpv.exe ${CYCLES}-cycle transition & playback purity stress (0 disconnects, 0 leaked props)`);
  } finally {
    sock?.destroy();
    player.shutdown();
    if (prevExtra === undefined) delete process.env.KARIST_MPV_EXTRA_ARGS;
    else process.env.KARIST_MPV_EXTRA_ARGS = prevExtra;
    if (prevWin === undefined) delete process.env.KARIST_MPV_WINDOWED;
    else process.env.KARIST_MPV_WINDOWED = prevWin;
  }
}

async function main() {
  await runScenario1And3();
  await runScenario2MpvCycles();
  console.log("ALL PLAYER & BACKGROUND STRESS TESTS PASSED");
}

main().catch((err) => {
  console.error("STRESS TEST FAILED:", err);
  process.exit(1);
});
