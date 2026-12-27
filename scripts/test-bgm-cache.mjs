import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SERVER_PATH = path.join(REPO_ROOT, "server.js");
const LIVE_LICENSE_PATH = path.join(REPO_ROOT, "data", "license.json");

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function getFreePort() {
  const http = await import("node:http");
  return new Promise((resolve, reject) => {
    const srv = http.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
    srv.on("error", reject);
  });
}

function createMockYtDlpScript(tmpDir) {
  const scriptPath = path.join(tmpDir, "bgm-cache-yt-dlp.mjs");
  const logFile = path.join(tmpDir, "ytdlp-events.jsonl");
  const countFile = path.join(tmpDir, "tv-simply-counts.json");
  const code = `
import fs from "node:fs";
import path from "node:path";

const logFile = ${JSON.stringify(logFile)};
const countFile = ${JSON.stringify(countFile)};
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "BGMCACHE001";
const isDumpJson = args.includes("--dump-single-json");
const isGetUrl = args.includes("-g");
const outIdx = args.indexOf("-o");
const outTemplate = outIdx >= 0 ? args[outIdx + 1] : "";
const extractorIdx = args.indexOf("--extractor-args");
const extractor = extractorIdx >= 0 ? args[extractorIdx + 1] : "";
const clientMatch = extractor.match(/player_client=([a-z0-9_]+)/i);
const client = clientMatch ? clientMatch[1] : "default";

function logEvent(evt) {
  fs.appendFileSync(logFile, JSON.stringify({ t: Date.now(), videoId, client, ...evt }) + "\\n");
}

function bumpTvSimplyCount(id) {
  let counts = {};
  try { counts = JSON.parse(fs.readFileSync(countFile, "utf8")); } catch {}
  counts[id] = (counts[id] || 0) + 1;
  fs.writeFileSync(countFile, JSON.stringify(counts));
  return counts[id];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (isDumpJson) {
    logEvent({ kind: "meta" });
    await sleep(25);
    process.stdout.write(JSON.stringify({
      id: videoId,
      title: "Track " + videoId,
      duration: videoId.startsWith("BGMLONG") ? 7200 : 210,
      thumbnail: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    }) + "\\n");
    return;
  }

  if (isGetUrl) {
    logEvent({ kind: "get-url" });
    await sleep(25);
    if (videoId === "BGM403TEST1") {
      if (client === "visionos") {
        process.stdout.write("https://mock.googlevideo.com/bgm-403-a/" + videoId + "?clen=20000000&itag=140\\n");
        return;
      }
      if (client === "tv_simply") {
        const n = bumpTvSimplyCount(videoId);
        if (n === 1) {
          process.stdout.write("https://mock.googlevideo.com/bgm-403-b/" + videoId + "?clen=20000000&itag=18\\n");
        } else {
          process.stdout.write("https://mock.googlevideo.com/preview-ok/" + videoId + "?clen=20000000&itag=18\\n");
        }
        return;
      }
    }
    if (videoId.startsWith("BGMSLOW")) {
      // Simulasi track BGM gagal stream / lambat agar tidak mempengaruhi test lain
      process.stdout.write("https://mock.googlevideo.com/bgm-ok/" + videoId + "?clen=2000000&itag=140\\n");
      return;
    }
    if (videoId.startsWith("KARAOKE")) {
      // Paksa fallback ke ensureDownload (bukan permanent/transient error)
      process.stderr.write("ERROR: Requested format is not available\\n");
      process.exit(1);
    }
    process.stdout.write("https://mock.googlevideo.com/bgm-ok/" + videoId + "?clen=2000000&itag=140\\n");
    return;
  }

  // Full download path
  const isBgm = outTemplate.includes(".bgm.");
  const target = isBgm
    ? outTemplate.replace("%(ext)s", "m4a")
    : outTemplate.replace("%(ext)s", "mp4");
  const throttled = args.includes("--limit-rate");
  logEvent({ kind: isBgm ? "bgm-dl-start" : "karaoke-dl-start", throttled, target });

  process.on("SIGTERM", () => {
    logEvent({ kind: isBgm ? "bgm-dl-killed" : "karaoke-dl-killed" });
    process.exit(143);
  });

  if (videoId === "BGMSLOWDL01") {
    await sleep(15_000);
  } else if (videoId === "BGM403TEST1") {
    await sleep(15_000);
  } else {
    await sleep(150);
  }

  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, Buffer.alloc(isBgm ? 48_000 : 120_000, 1));
  logEvent({ kind: isBgm ? "bgm-dl-done" : "karaoke-dl-done", target });
}

main().catch((e) => { process.stderr.write(String(e) + "\\n"); process.exit(1); });
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return { scriptPath, logFile };
}

function createMockFetchPreload(tmpDir) {
  const preloadPath = path.join(tmpDir, "bgm-cache-fetch.mjs");
  const fetchLogFile = path.join(tmpDir, "fetch-events.jsonl");
  const code = `
import fs from "node:fs";
const fetchLogFile = ${JSON.stringify(fetchLogFile)};
const origFetch = globalThis.fetch;

globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  if (url.startsWith("https://mock.googlevideo.com/")) {
    fs.appendFileSync(fetchLogFile, JSON.stringify({ t: Date.now(), url, range: init?.headers?.Range || "" }) + "\\n");
    if (url.includes("/bgm-403-a/") || url.includes("/bgm-403-b/")) {
      const m = url.match(/range=(\\d+)-(\\d+)/);
      const start = m ? Number(m[1]) : 0;
      if (start > 0) {
        return new Response("Forbidden", { status: 403 });
      }
      const body = Buffer.alloc(512 * 1024, 2);
      return new Response(body, {
        status: 200,
        headers: { "content-type": "audio/mp4", "content-length": String(body.length) },
      });
    }
    if (url.includes("/preview-ok/")) {
      const body = Buffer.alloc(64 * 1024, 3);
      return new Response(body, {
        status: 200,
        headers: { "content-type": "video/mp4", "content-length": String(body.length) },
      });
    }
    const body = Buffer.alloc(64 * 1024, 4);
    return new Response(body, {
      status: 200,
      headers: { "content-type": "audio/mp4", "content-length": String(body.length) },
    });
  }
  const ytMatch = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=([A-Za-z0-9_-]{11})/);
  if (ytMatch && /^(BGM|KARAOKE)/.test(ytMatch[1])) {
    const id = ytMatch[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      videoDetails: {
        videoId: id,
        title: "Track " + id,
        lengthSeconds: id.startsWith("BGMLONG") ? "7200" : "210",
        thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" }] },
      },
    }) + ";</script></html>";
    return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
  }
  return origFetch(input, init);
};
`;
  fs.writeFileSync(preloadPath, code, "utf8");
  return { preloadPath, fetchLogFile };
}

function readJsonl(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs
    .readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

async function startServer(tmpDir, dataDir, cacheDir, mockYtDlp, mockFetch) {
  const port = await getFreePort();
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
      KARIST_TELEGRAM_BOT_TOKEN: "",
      KARIST_TELEGRAM_CHAT_ID: "",
      KARIST_TELEGRAM_RELAY_URL: "",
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
    15_000,
    50,
    "server startup",
  );
  return { child, baseUrl, logs };
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill("SIGTERM");
  await new Promise((resolve) => {
    const t = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {}
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(t);
      resolve();
    });
  });
}

function extractCookie(res) {
  return (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("karist_sid="))?.split(";")[0] || "";
}

async function login(baseUrl, dataDir, role, label) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: readAccessCode(dataDir), role, label }),
  });
  assert.equal(res.status, 200);
  return extractCookie(res);
}

async function testBackgroundCacheWhileIdle() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgm-cache-1-"));
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }
  const { scriptPath, logFile } = createMockYtDlpScript(tmpDir);
  const { preloadPath } = createMockFetchPreload(tmpDir);
  const srv = await startServer(tmpDir, dataDir, cacheDir, scriptPath, preloadPath);
  try {
    const opCookie = await login(srv.baseUrl, dataDir, "operator", "BgmCacheOp");
    const addRes = await fetch(`${srv.baseUrl}/api/bgm/tracks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ url: "https://www.youtube.com/watch?v=BGMLONG0001" }),
    });
    assert.equal(addRes.status, 201);

    const cachedState = await waitFor(
      async () => {
        const res = await fetch(`${srv.baseUrl}/api/state`, { headers: { Cookie: opCookie } });
        const st = await res.json();
        const track = (st.bgm?.tracks || []).find((t) => t.videoId === "BGMLONG0001");
        if (track && track.status === "ready" && track.streaming === false) return track;
        return null;
      },
      10_000,
      50,
      "BGM track cached in background",
    );
    assert.equal(cachedState.streaming, false);
    assert.ok(fs.existsSync(path.join(cacheDir, "BGMLONG0001.bgm.m4a")), "BGM cache file must exist");

    const evts = readJsonl(logFile);
    const dlEvt = evts.find((e) => e.kind === "bgm-dl-start" && e.videoId === "BGMLONG0001");
    assert.ok(dlEvt, "Expected bgm-dl-start event");
    assert.equal(dlEvt.throttled, true, "Background BGM cache must be throttled");
    console.log("PASS 1: Idle streaming BGM track cached in background (throttled=true, streaming=false)");
  } finally {
    await stopServer(srv.child);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function testKaraokeCancelsBgmCache() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgm-cache-2-"));
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }
  const { scriptPath, logFile } = createMockYtDlpScript(tmpDir);
  const { preloadPath } = createMockFetchPreload(tmpDir);
  const srv = await startServer(tmpDir, dataDir, cacheDir, scriptPath, preloadPath);
  try {
    const opCookie = await login(srv.baseUrl, dataDir, "operator", "BgmCacheOp2");
    const addRes = await fetch(`${srv.baseUrl}/api/bgm/tracks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ url: "https://www.youtube.com/watch?v=BGMSLOWDL01" }),
    });
    assert.equal(addRes.status, 201);

    await waitFor(
      () => readJsonl(logFile).some((e) => e.kind === "bgm-dl-start" && e.videoId === "BGMSLOWDL01"),
      10_000,
      50,
      "slow BGM cache download started",
    );

    // Paksa mode unduhan penuh lewat pengaturan /api/settings? Tidak perlu jika
    // karaoke slot menggunakan ensureDownload saat stream-only gagal atau ketika mode download aktif.
    const tRes = await fetch(`${srv.baseUrl}/api/tickets`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({
        label: "Meja 1",
        songs: ["https://www.youtube.com/watch?v=KARAOKE0001"],
      }),
    });
    assert.equal(tRes.status, 201);

    await waitFor(
      () => {
        const evts = readJsonl(logFile);
        return evts.some((e) => e.kind === "karaoke-dl-done" && e.videoId === "KARAOKE0001");
      },
      10_000,
      50,
      "karaoke download completed",
    );

    const evts = readJsonl(logFile);
    const bgmStart = evts.find((e) => e.kind === "bgm-dl-start" && e.videoId === "BGMSLOWDL01");
    const bgmDone = evts.find((e) => e.kind === "bgm-dl-done" && e.videoId === "BGMSLOWDL01");
    const karaokeStart = evts.find((e) => e.kind === "karaoke-dl-start" && e.videoId === "KARAOKE0001");
    assert.ok(bgmStart && karaokeStart, "Expected both BGM and karaoke download starts");
    assert.ok(!bgmDone, "Slow BGM cache must have been cancelled before finishing");
    assert.ok(
      karaokeStart.t - bgmStart.t < 5000,
      `Karaoke download should not wait 15s for slow BGM cache (delta=${karaokeStart.t - bgmStart.t}ms)`,
    );
    console.log(
      `PASS 2: Karaoke download cancelled throttled BGM cache and finished cleanly (delta=${karaokeStart.t - bgmStart.t}ms)`,
    );
  } finally {
    await stopServer(srv.child);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function testMidFile403NoPreviewFallbackAndSingleRetry() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-bgm-cache-3-"));
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }
  const { scriptPath, logFile } = createMockYtDlpScript(tmpDir);
  const { preloadPath, fetchLogFile } = createMockFetchPreload(tmpDir);
  const srv = await startServer(tmpDir, dataDir, cacheDir, scriptPath, preloadPath);
  try {
    const opCookie = await login(srv.baseUrl, dataDir, "operator", "BgmCacheOp3");
    const dispCookie = await login(srv.baseUrl, dataDir, "display", "BgmCacheDisp3");
    const addRes = await fetch(`${srv.baseUrl}/api/bgm/tracks`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ url: "https://www.youtube.com/watch?v=BGM403TEST1" }),
    });
    assert.equal(addRes.status, 201);

    const track = await waitFor(
      async () => {
        const res = await fetch(`${srv.baseUrl}/api/state`, { headers: { Cookie: opCookie } });
        const st = await res.json();
        const t = (st.bgm?.tracks || []).find((x) => x.videoId === "BGM403TEST1");
        return t && t.status === "ready" ? t : null;
      },
      10_000,
      50,
      "BGM403TEST1 ready",
    );

    // Clear fetch log before Range request
    fs.writeFileSync(fetchLogFile, "");
    const midRes = await fetch(`${srv.baseUrl}${track.mediaUrl || `/bgm/media/${encodeURIComponent(track.id)}`}`, {
      headers: { Cookie: dispCookie, Range: "bytes=1048576-2097151" },
    });
    assert.equal(midRes.status, 502, `Expected 502 on mid-file BGM 403 (no preview fallback), got ${midRes.status}`);

    const fetches = readJsonl(fetchLogFile);
    const fetchesA = fetches.filter((f) => f.url.includes("/bgm-403-a/"));
    const fetchesB = fetches.filter((f) => f.url.includes("/bgm-403-b/"));
    const fetchesPreview = fetches.filter((f) => f.url.includes("/preview-ok/"));
    assert.equal(fetchesPreview.length, 0, "Must never fall back to preview file for start > 0");
    assert.equal(fetchesA.length, 2, `Expected 1 retry (2 total fetches) on first 403 URL, got ${fetchesA.length}`);
    assert.equal(fetchesB.length, 2, `Expected 1 retry (2 total fetches) on refreshed 403 URL, got ${fetchesB.length}`);

    const tvSimplyCalls = readJsonl(logFile).filter((e) => e.kind === "get-url" && e.client === "tv_simply");
    assert.equal(tvSimplyCalls.length, 1, `Expected 1 tv_simply resolve (no preview fallback), got ${tvSimplyCalls.length}`);

    console.log(
      "PASS 3: Mid-file BGM Range 403 returned 502 (0 preview fallback, maxRetries=1 => 2 fetches/URL)",
    );
  } finally {
    await stopServer(srv.child);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  await testBackgroundCacheWhileIdle();
  await testKaraokeCancelsBgmCache();
  await testMidFile403NoPreviewFallbackAndSingleRetry();
  console.log("ALL BGM CACHE TESTS PASSED");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
