import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { buildLoadingOverlay } from "../native-osd.js";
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

async function waitFor(fn, timeoutMs = 15_000, intervalMs = 40) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

function makeTestWav(durationSec = 1.6, sampleRate = 16000) {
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
    const s = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.2;
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  return buf;
}

function createFakeTsSegment(sizeBytes = 64 * 1024) {
  const buf = Buffer.alloc(sizeBytes, 0x47);
  for (let i = 0; i < sizeBytes; i += 188) {
    buf[i] = 0x47;
  }
  return buf;
}

async function testLoadingOverlayUnit() {
  const ass = buildLoadingOverlay({
    number: 40,
    label: "Meja VIP 4",
    title: "DALAM KERINDUAN - The Mercys | Karaoke nada pria | Lirik",
  });
  assert.ok(ass.includes("Memulai Lagu"), "Expected 'Memulai Lagu' kicker");
  assert.ok(ass.includes("040"), "Expected padded ticket number '040'");
  assert.ok(ass.includes("Meja VIP 4"), "Expected table label");
  assert.ok(ass.includes("DALAM KERINDUAN"), "Expected song title");
  assert.ok(!ass.includes("Menyiapkan..."), "Raw 'Menyiapkan...' must not leak");
  assert.ok(!ass.includes("\u2014"), "Zero em dashes allowed in overlay");

  const fallback = buildLoadingOverlay({ number: 7, label: "Meja 2", title: "Menyiapkan..." });
  assert.ok(fallback.includes("Lagu Karaoke"), "Expected clean fallback title");
  assert.ok(!fallback.includes("Menyiapkan..."), "Fallback must hide raw 'Menyiapkan...'");
  assert.equal(buildLoadingOverlay(null), "");
  console.log("[PASS] 1. buildLoadingOverlay() unit checks");
}

function startMockUpstream() {
  const segBuf = createFakeTsSegment(48 * 1024);
  const log = [];
  const manifestHits = new Map();
  const segHits = new Map();

  const server = http.createServer((req, res) => {
    const url = req.url || "/";
    log.push({ url, at: Date.now() });

    const mm = url.match(/^\/hls\/([A-Za-z0-9_-]{11})\/(v\d+)\/manifest\.m3u8$/);
    if (mm) {
      const [, videoId, ver] = mm;
      const count = (manifestHits.get(videoId) || 0) + 1;
      manifestHits.set(videoId, count);
      // Scenario 3: first URL version for BLK40300001 returns 403 to force live refresh
      if (videoId === "BLK40300001" && ver === "v1") {
        res.writeHead(403);
        res.end("Expired");
        return;
      }
      const host = req.headers.host;
      const playlist = [
        "#EXTM3U",
        "#EXT-X-VERSION:3",
        "#EXT-X-TARGETDURATION:4",
        "#EXTINF:4.0,",
        `http://${host}/seg/${videoId}/${ver}/0.ts`.replace("http://", "https://"),
        "#EXTINF:4.0,",
        `http://${host}/seg/${videoId}/${ver}/1.ts`.replace("http://", "https://"),
        "#EXTINF:4.0,",
        `http://${host}/seg/${videoId}/${ver}/2.ts`.replace("http://", "https://"),
        "#EXT-X-ENDLIST",
      ].join("\n");
      res.writeHead(200, { "Content-Type": "application/vnd.apple.mpegurl" });
      res.end(playlist);
      return;
    }

    const sm = url.match(/^\/seg\/([A-Za-z0-9_-]{11})\/(v\d+)\/(\d+)\.ts$/);
    if (sm) {
      const [, videoId, , idx] = sm;
      const key = `${videoId}:${idx}`;
      segHits.set(key, (segHits.get(key) || 0) + 1);
      res.writeHead(200, { "Content-Type": "video/mp2t", "Content-Length": String(segBuf.length) });
      res.end(segBuf);
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolve({
        port: addr.port,
        log,
        manifestHits,
        segHits,
        close: () => {
          server.closeAllConnections?.();
          return new Promise((r) => server.close(r));
        },
      });
    });
  });
}

function createMockYtDlp(tmpDir, upstreamPort, callLogPath) {
  const scriptPath = path.join(tmpDir, "blk-yt-dlp.mjs");
  const code = `
import fs from "node:fs";
const args = process.argv.slice(2);
const logFile = ${JSON.stringify(callLogPath)};
const upstreamPort = ${JSON.stringify(upstreamPort)};
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "BLKVID00001";
const isSearch = args.some((a) => a.startsWith("ytsearch"));
const isDumpJson = args.includes("--dump-single-json");
const wantsPrint = args.includes("--print");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function appendLog(entry) {
  fs.appendFileSync(logFile, JSON.stringify({ ...entry, at: Date.now() }) + "\\n", "utf8");
}

function countPriorResolves(id) {
  try {
    return fs.readFileSync(logFile, "utf8").split("\\n").filter(Boolean)
      .map((l) => JSON.parse(l))
      .filter((e) => e.kind === "resolve" && e.videoId === id).length;
  } catch {
    return 0;
  }
}

async function main() {
  if (isSearch) {
    appendLog({ kind: "search", videoId: "search" });
    await sleep(600);
    process.stdout.write(JSON.stringify({
      entries: [
        { id: "BLKSRCH0001", title: "Search Result 1", duration: 180, channel: "Karaoke" },
      ],
    }) + "\\n");
    return;
  }
  if (isDumpJson) {
    await sleep(25);
    process.stdout.write(JSON.stringify({
      id: videoId,
      title: "Judul " + videoId,
      duration: 210,
      thumbnail: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    }) + "\\n");
    return;
  }
  const n = countPriorResolves(videoId) + 1;
  appendLog({ kind: "resolve", videoId, attempt: n, client: args.join(" ").includes("web_embedded,web") ? "combined" : "other" });
  const delay = videoId === "BLK40300001" ? 500 : videoId === "BLKVID00040" ? 700 : 40;
  await sleep(delay);
  const ver = "v" + n;
  const manifestUrl = "https://127.0.0.1:" + upstreamPort + "/hls/" + videoId + "/" + ver + "/manifest.m3u8";
  if (wantsPrint) {
    process.stdout.write("m3u8_native\\t" + manifestUrl + "\\n");
  } else {
    process.stdout.write(manifestUrl + "\\n");
  }
}
main().catch((err) => {
  process.stderr.write(String(err) + "\\n");
  process.exit(1);
});
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return scriptPath;
}

function createMockFetchPreload(tmpDir, upstreamPort) {
  const preloadPath = path.join(tmpDir, "blk-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
const upstreamOrigin = "https://127.0.0.1:${upstreamPort}/";
const localOrigin = "http://127.0.0.1:${upstreamPort}/";
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(BLK[A-Za-z0-9_-]{8})/);
  if (m) {
    const id = m[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      playerConfig: { audioConfig: { loudnessDb: 0 } },
      videoDetails: {
        videoId: id,
        title: "Judul " + id,
        lengthSeconds: "210",
        thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" }] },
      },
    }) + ";</script></html>";
    return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
  }
  if (url.startsWith(upstreamOrigin)) {
    return origFetch(localOrigin + url.slice(upstreamOrigin.length), init);
  }
  return origFetch(input, init);
};
`;
  fs.writeFileSync(preloadPath, code, "utf8");
  return preloadPath;
}

async function startServerWithUpstream(tmpDir, upstream, callLogPath) {
  const port = await getFreePort();
  const dataDir = path.join(tmpDir, `data-${port}`);
  const cacheDir = path.join(tmpDir, `cache-${port}`);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }
  const ytPath = createMockYtDlp(tmpDir, upstream.port, callLogPath);
  const fetchPath = createMockFetchPreload(tmpDir, upstream.port);
  const stderrChunks = [];

  const child = spawn(process.execPath, ["--import", pathToFileURL(fetchPath).href, SERVER_PATH], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      HOST: "127.0.0.1",
      KARIST_DATA_DIR: dataDir,
      KARIST_CACHE_DIR: cacheDir,
      KARIST_LOW_MEM: "1",
      KARIST_PLAYER: "browser",
      YTDLP_PATH: ytPath,
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stderr.on("data", (d) => stderrChunks.push(d.toString("utf8")));

  const baseUrl = `http://127.0.0.1:${port}`;
  await waitFor(async () => {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early (${child.exitCode}): ${stderrChunks.join("")}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/auth/status`);
      return res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"));
    } catch {
      return false;
    }
  }, 15_000, 100);

  const extractCookie = (res) =>
    (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("karist_sid="))?.split(";")[0] || "";

  const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "BlkOp" }),
  });
  assert.equal(opLogin.status, 200);
  const opCookie = extractCookie(opLogin);

  const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "BlkTV" }),
  });
  assert.equal(dispLogin.status, 200);
  const dispCookie = extractCookie(dispLogin);

  const sseReq = http.get(
    {
      hostname: "127.0.0.1",
      port,
      path: "/api/events?role=display",
      headers: { Cookie: dispCookie },
    },
    (res) => res.resume(),
  );
  sseReq.on("error", () => {});

  const api = async (method, urlPath, body, cookie = opCookie) => {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        Cookie: cookie,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = text;
    try { data = JSON.parse(text); } catch {}
    return { status: res.status, data };
  };

  await api("POST", "/api/display/status", { blocked: false, displayId: "blk-tv" }, dispCookie);
  const close = async () => {
    try { sseReq.destroy(); } catch {}
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await Promise.race([new Promise((r) => child.once("exit", r)), sleep(2000)]);
      if (child.exitCode === null) {
        child.kill("SIGKILL");
        await Promise.race([new Promise((r) => child.once("exit", r)), sleep(2000)]);
      }
    }
  };
  return { baseUrl, opCookie, dispCookie, api, getStderr: () => stderrChunks.join(""), close };
}

function readCalls(callLogPath) {
  if (!fs.existsSync(callLogPath)) return [];
  return fs.readFileSync(callLogPath, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}

async function testLongSessionAndPriorityPrewarm(tmpDir) {
  const upstream = await startMockUpstream();
  const callLogPath = path.join(tmpDir, "calls-long.jsonl");
  const srv = await startServerWithUpstream(tmpDir, upstream, callLogPath);

  try {
    await srv.api("POST", "/api/settings", { introMode: "custom", introTableSec: 3, introSongSec: 3 });

    // Create Song #39 and Song #40 plus warm 45 cache entries before checking #40
    for (let i = 1; i <= 38; i += 1) {
      const id = `BLKVID${String(i).padStart(5, "0")}`;
      const r = await srv.api("POST", "/api/tickets", {
        label: `Meja ${i}`,
        songs: [`https://www.youtube.com/watch?v=${id}`],
      });
      assert.equal(r.status, 201);
      await srv.api("POST", `/api/tickets/${r.data.ticket.id}/void`, {});
    }

    // Queue Song #39 and Song #40
    const t39 = (await srv.api("POST", "/api/tickets", {
      label: "Meja 39",
      songs: ["https://www.youtube.com/watch?v=BLKVID00039"],
    })).data.ticket;
    const t40 = (await srv.api("POST", "/api/tickets", {
      label: "Meja 40",
      songs: ["https://www.youtube.com/watch?v=BLKVID00040"],
    })).data.ticket;

    // Wait for Song #39 intro, skip to playing
    await waitFor(async () => (await srv.api("GET", "/api/state")).data.intro?.ticketId === t39.id);
    await srv.api("POST", "/api/play/start-now", {});
    await waitFor(async () => {
      const s = (await srv.api("GET", "/api/state")).data;
      return s.current?.ticketId === t39.id && s.queue.find((t) => t.id === t40.id)?.slots[0]?.status === "ready";
    });

    // Fire 3 low-priority searches AND push Song #39 to last 10s (triggers priority prewarm of #40)
    const searchPromises = [
      srv.api("GET", "/api/search?q=lagu%20uji%20satu"),
      srv.api("GET", "/api/search?q=lagu%20uji%20dua"),
      srv.api("GET", "/api/search?q=lagu%20uji%20tiga"),
    ];
    await sleep(40);
    const progRes = await srv.api(
      "POST",
      "/api/play/progress",
      { ticketId: t39.id, slotNo: 1, seekId: 0, position: 200, playing: true },
      srv.dispCookie,
    );
    assert.equal(progRes.status, 200, `Expected progress 200, got ${progRes.status}: ${JSON.stringify(progRes.data)}`);
    assert.ok(!progRes.data?.ignored, `Progress update was unexpectedly ignored: ${JSON.stringify(progRes.data)}`);

    // Wait for Song #40 priority prewarm to warm manifest + BOTH seg[0] AND seg[1]
    await waitFor(async () => {
      return (
        (upstream.manifestHits.get("BLKVID00040") || 0) >= 1 &&
        (upstream.segHits.get("BLKVID00040:0") || 0) >= 1 &&
        (upstream.segHits.get("BLKVID00040:1") || 0) >= 1
      );
    }, 10_000, 40);

    // End Song #39 -> Song #40 starts intro -> start-now -> measure cold-switch latency to manifest + seg0 + seg1
    const st39 = (await srv.api("GET", "/api/state")).data;
    await srv.api("POST", "/api/play/ended", {
      ticketId: st39.current.ticketId,
      slotNo: st39.current.slotNo,
    }, srv.dispCookie);
    await waitFor(async () => (await srv.api("GET", "/api/state")).data.intro?.ticketId === t40.id);
    await srv.api("POST", "/api/play/start-now", {});
    const st40 = await waitFor(async () => {
      const s = (await srv.api("GET", "/api/state")).data;
      return s.current?.ticketId === t40.id ? s : null;
    });

    const t0 = Date.now();
    const mRes = await fetch(`${srv.baseUrl}${st40.current.hlsUrl}`, { headers: { Cookie: srv.dispCookie } });
    const mBody = await mRes.text();
    const manifestMs = Date.now() - t0;
    assert.equal(mRes.status, 200);
    const segPaths = mBody.split(/\r?\n/).filter((l) => l.startsWith("seg/"));
    assert.ok(segPaths.length >= 2, "Expected at least 2 segment URLs in manifest");
    const baseHls = `${srv.baseUrl}${st40.current.hlsUrl.split("/manifest.m3u8")[0]}/`;
    const s0Start = Date.now();
    const s0Res = await fetch(`${baseHls}${segPaths[0]}`, { headers: { Cookie: srv.dispCookie } });
    await s0Res.arrayBuffer();
    const seg0Ms = Date.now() - s0Start;
    const s1Start = Date.now();
    const s1Res = await fetch(`${baseHls}${segPaths[1]}`, { headers: { Cookie: srv.dispCookie } });
    await s1Res.arrayBuffer();
    const seg1Ms = Date.now() - s1Start;

    assert.equal(s0Res.status, 200);
    assert.equal(s1Res.status, 200);
    assert.ok(manifestMs < 60, `Expected warm manifest < 60ms, got ${manifestMs}ms`);
    assert.ok(seg0Ms < 60, `Expected warm seg[0] < 60ms, got ${seg0Ms}ms`);
    assert.ok(seg1Ms < 60, `Expected warm seg[1] < 60ms, got ${seg1Ms}ms`);

    await Promise.allSettled(searchPromises);
    console.log(`[PASS] 2. Song #40 priority prewarm + cache retention (manifest=${manifestMs}ms, seg0=${seg0Ms}ms, seg1=${seg1Ms}ms)`);

    // Scenario 3: 403 refresh during intro deduplication
    await srv.api("POST", `/api/tickets/${t40.id}/void`, {});
    await waitFor(async () => (await srv.api("GET", "/api/state")).data.queue.length === 0);

    const t403 = (await srv.api("POST", "/api/tickets", {
      label: "Meja 403",
      songs: ["https://www.youtube.com/watch?v=BLK40300001"],
    })).data.ticket;
    await waitFor(async () => {
      const s = (await srv.api("GET", "/api/state")).data;
      return s.intro?.ticketId === t403.id;
    });
    // Trigger manifest load immediately while intro's 403 refresh prewarm is running
    await sleep(120);
    const m403Res = await fetch(
      `${srv.baseUrl}/hls/${encodeURIComponent(t403.id)}/1/manifest.m3u8?v=BLK40300001`,
      { headers: { Cookie: srv.dispCookie } },
    );
    assert.equal(m403Res.status, 200, "Expected 403 refresh to succeed seamlessly");
    const m403Body = await m403Res.text();
    const s403Paths = m403Body.split(/\r?\n/).filter((l) => l.startsWith("seg/"));
    const base403 = `${srv.baseUrl}/hls/${encodeURIComponent(t403.id)}/1/`;
    const r0 = await fetch(`${base403}${s403Paths[0]}`, { headers: { Cookie: srv.dispCookie } });
    const r1 = await fetch(`${base403}${s403Paths[1]}`, { headers: { Cookie: srv.dispCookie } });
    assert.equal(r0.status, 200);
    assert.equal(r1.status, 200);
    const resolves403 = readCalls(callLogPath).filter((c) => c.kind === "resolve" && c.videoId === "BLK40300001");
    assert.equal(resolves403.length, 2, `Expected exactly 2 resolves (initial + single deduplicated refresh), got ${resolves403.length}`);
    assert.ok(resolves403.every((c) => c.client === "combined"), "Expected aligned web_embedded,web client on refresh");

    const stderr = srv.getStderr();
    assert.ok(!/uncaughtException|unhandledRejection/i.test(stderr), `Server fatal stderr:\n${stderr}`);
    console.log(`[PASS] 3. 403 refresh during intro deduplicated cleanly (resolves=${resolves403.length}, seg0+seg1=200 OK)`);
  } finally {
    await srv.close();
    await upstream.close();
  }
}

async function testRealMpvOverlayLifecycle() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    console.log("[SKIP] 4. Real mpv.exe overlay lifecycle (mpv not found)");
    return;
  }

  const wavBuf = makeTestWav(1.8);
  const mediaSrv = http.createServer(async (req, res) => {
    const url = req.url || "/";
    if (url.startsWith("/slow.wav")) {
      await sleep(1200);
      res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": String(wavBuf.length) });
      res.end(wavBuf);
      return;
    }
    if (url.startsWith("/fast.wav")) {
      await sleep(600);
      res.writeHead(200, { "Content-Type": "audio/wav", "Content-Length": String(wavBuf.length) });
      res.end(wavBuf);
      return;
    }
    res.writeHead(500);
    res.end("Fail");
  });
  await new Promise((r) => mediaSrv.listen(0, "127.0.0.1", r));
  const port = mediaSrv.address().port;

  const prevExtra = process.env.KARIST_MPV_EXTRA_ARGS;
  const prevWin = process.env.KARIST_MPV_WINDOWED;
  process.env.KARIST_MPV_EXTRA_ARGS = "--ao=null --vo=null";
  process.env.KARIST_MPV_WINDOWED = "1";
  let connected = false;
  const player = createNativePlayer({
    exe: found.exe,
    port,
    internalToken: "blk-test-token",
    toolsDir: path.join(REPO_ROOT, "tools"),
    lowMem: true,
    onConnected: () => { connected = true; },
    log: () => {},
  });

  try {
    assert.ok(player.launch(), "Expected mpv launch to succeed");
    await waitFor(() => connected, 8000, 50);

    // 4A. Intro -> slow track (1200ms server delay): loading overlay stays visible until playback starts
    player.syncState({
      intro: {
        ticketId: "tk40",
        slotNo: 1,
        number: 40,
        label: "Meja 40",
        title: "DALAM KERINDUAN",
        totalSec: 8,
        startedAt: "2026-12-22T00:00:00.000Z",
        endsAt: Date.now() + 8000,
      },
      current: null,
      playback: { volume: 70, muted: false },
      settings: { chimeEnabled: false, tickerMode: "smart" },
    });
    await sleep(150);

    player.syncState({
      intro: null,
      current: {
        ticketId: "tk40",
        slotNo: 1,
        number: 40,
        label: "Meja 40",
        title: "DALAM KERINDUAN",
        duration: 1.8,
        mediaUrl: "/slow.wav",
        startedAt: "2026-12-22T00:00:01.000Z",
        retryCount: 0,
      },
      playback: { volume: 70, muted: false, paused: false, seekId: 0, position: 0 },
      settings: { tickerMode: "smart" },
    });

    await sleep(350);
    const duringLoad = player.getOverlayState();
    assert.equal(duringLoad.awaitingFirstFrame, true, "Must hold awaitingFirstFrame during 1200ms delay");
    assert.equal(duringLoad.layer1Active, true, "Layer 1 loading overlay must be visible (no black screen)");
    assert.ok(duringLoad.layer1Data.includes("Memulai Lagu"), "Expected Memulai Lagu overlay during load");
    assert.ok(duringLoad.layer1Data.includes("040"), "Expected ticket number 040 in loading overlay");

    // Wait for playback to start -> overlay must auto-clear cleanly
    const afterStart = await waitFor(() => {
      const s = player.getOverlayState();
      return !s.awaitingFirstFrame && !s.layer1Active ? s : null;
    }, 6000, 50);
    assert.equal(afterStart.awaitingFirstFrame, false);
    assert.equal(afterStart.layer1Active, false);

    // 4B. Pause while Track 2 is still loading -> switches to Pause overlay cleanly
    player.syncState({
      intro: null,
      current: {
        ticketId: "tk41",
        slotNo: 1,
        number: 41,
        label: "Meja 41",
        title: "Track Dua",
        duration: 1.8,
        mediaUrl: "/fast.wav",
        startedAt: "2026-12-22T00:00:05.000Z",
        retryCount: 0,
      },
      playback: { volume: 70, muted: false, paused: true, seekId: 0, position: 0 },
      settings: { tickerMode: "smart" },
    });
    await sleep(150);
    const pausedLoad = player.getOverlayState();
    assert.ok(pausedLoad.layer1Data.includes("Jeda Oleh Operator"), "Expected pause overlay while paused during load");

    // 4C. Error overlay clears awaitingFirstFrame immediately
    player.syncState({
      intro: null,
      current: {
        ticketId: "tk42",
        slotNo: 1,
        number: 42,
        label: "Meja 42",
        title: "Track Gagal",
        duration: 1.8,
        mediaUrl: "/fail.wav",
        playbackError: "Gagal memuat stream",
        startedAt: "2026-12-22T00:00:08.000Z",
        retryCount: 0,
      },
      playback: { volume: 70, muted: false, paused: true, seekId: 0, position: 0 },
      settings: { tickerMode: "smart" },
    });
    await sleep(120);
    const errState = player.getOverlayState();
    assert.equal(errState.awaitingFirstFrame, false);
    assert.ok(errState.layer1Data.includes("Video Belum Dapat Diputar"));

    console.log("[PASS] 4. Real mpv.exe zero-black-screen overlay lifecycle (load -> clear -> pause -> error)");
  } finally {
    player.shutdown();
    if (prevExtra === undefined) delete process.env.KARIST_MPV_EXTRA_ARGS;
    else process.env.KARIST_MPV_EXTRA_ARGS = prevExtra;
    if (prevWin === undefined) delete process.env.KARIST_MPV_WINDOWED;
    else process.env.KARIST_MPV_WINDOWED = prevWin;
    mediaSrv.closeAllConnections?.();
    await new Promise((r) => mediaSrv.close(r));
  }
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-blk-"));
  try {
    await testLoadingOverlayUnit();
    await testLongSessionAndPriorityPrewarm(tmpDir);
    await testRealMpvOverlayLifecycle();
    console.log("\nALL 4 BLACK-SCREEN STRESS TESTS PASSED.");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
