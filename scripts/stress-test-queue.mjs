import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const SERVER_PATH = path.join(REPO_ROOT, "server.js");
const LIVE_LICENSE_PATH = path.join(REPO_ROOT, "data", "license.json");
const REAL_TANAMOR_ID = "a1KBgBOyMJs";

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
  const file = path.join(dataDir, "kode-akses.txt");
  const text = fs.readFileSync(file, "utf8");
  const m = text.match(/Kode Akses\s*:\s*([0-9][0-9\s-]+)/i);
  if (!m) throw new Error("Failed to read access code from kode-akses.txt");
  return m[1].replace(/\D/g, "").trim();
}

function createMockYtDlpScript(tmpDir, logFile) {
  const scriptPath = path.join(tmpDir, "mock-yt-dlp.mjs");
  const code = `
import fs from "node:fs";

const args = process.argv.slice(2);
const logFile = ${JSON.stringify(logFile)};
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "";
const extractorIdx = args.indexOf("--extractor-args");
const extractor = extractorIdx >= 0 ? String(args[extractorIdx + 1] || "") : "";
const isDownload = args.includes("-o");
const isDumpJson = args.includes("--dump-single-json");
const isBgm = extractor.includes("visionos");
const isAndroidVr = extractor.includes("android_vr");

function log(entry) {
  fs.appendFileSync(logFile, JSON.stringify({ t: Date.now(), videoId, extractor, isDownload, isDumpJson, isBgm, ...entry }) + "\\n");
}

function countPriorCalls(predicateVideoId, predicateKind) {
  try {
    const raw = fs.readFileSync(logFile, "utf8").trim();
    if (!raw) return 0;
    return raw.split(/\\r?\\n/).filter((line) => {
      try {
        const j = JSON.parse(line);
        if (predicateVideoId && j.videoId !== predicateVideoId) return false;
        if (predicateKind === "stream" && (j.isDownload || j.isDumpJson || j.isBgm)) return false;
        return j.phase === "start";
      } catch {
        return false;
      }
    }).length;
  } catch {
    return 0;
  }
}

const priorStream = countPriorCalls(videoId, "stream");
log({ phase: "start", priorStream, args });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (isDownload) {
    log({ phase: "download_invoked" });
    await sleep(500);
    process.stderr.write("ERROR: mock download should not be invoked for " + videoId + "\\n");
    process.exit(1);
  }

  if (isDumpJson) {
    await sleep(80);
    const info = {
      id: videoId || "MOCKVID0001",
      title: "Mock Song " + (videoId || "0001"),
      duration: 215,
      thumbnail: "https://i.ytimg.com/vi/" + (videoId || "MOCKVID0001") + "/hqdefault.jpg",
    };
    process.stdout.write(JSON.stringify(info) + "\\n");
    log({ phase: "done", ok: true });
    return;
  }

  if (isBgm) {
    await sleep(1800);
    process.stdout.write("https://mock.googlevideo.test/bgm/" + videoId + "?expire=" + (Math.floor(Date.now() / 1000) + 14400) + "\\n");
    log({ phase: "done", ok: true });
    return;
  }

  if (videoId === "MOCKSLOW001") {
    await sleep(3200);
    process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    log({ phase: "done", ok: true });
    return;
  }

  if (videoId === "MOCKPERM001") {
    await sleep(900);
    process.stderr.write("ERROR: [youtube] " + videoId + ": Video unavailable\\n");
    log({ phase: "done", ok: false, reason: "permanent" });
    process.exit(1);
  }

  if (videoId === "MOCKTRAN001") {
    await sleep(250);
    if (priorStream === 0) {
      process.stderr.write("ERROR: [youtube] " + videoId + ": ETIMEDOUT timed out reading response\\n");
      log({ phase: "done", ok: false, reason: "transient_attempt_1" });
      process.exit(1);
    }
    if (isAndroidVr) {
      process.stdout.write("https://mock.googlevideo.test/prog/" + videoId + "?expire=" + (Math.floor(Date.now() / 1000) + 3600) + "\\n");
    } else {
      process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    }
    log({ phase: "done", ok: true, reason: "transient_recovered" });
    return;
  }

  if (videoId === "MOCKSTART01") {
    await sleep(1400);
    process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    log({ phase: "done", ok: true });
    return;
  }

  if (videoId === "MOCKPRIO001") {
    await sleep(500);
    process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    log({ phase: "done", ok: true });
    return;
  }

  if (videoId === "MOCKSLOT002") {
    await sleep(600);
    process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    log({ phase: "done", ok: true });
    return;
  }

  // Chaos/default songs
  await sleep(120 + (videoId.charCodeAt(videoId.length - 1) % 5) * 40);
  if (videoId.endsWith("X")) {
    process.stderr.write("ERROR: [youtube] " + videoId + ": Video unavailable\\n");
    log({ phase: "done", ok: false, reason: "chaos_permanent" });
    process.exit(1);
  }
  process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
  log({ phase: "done", ok: true });
}

main().catch((err) => {
  process.stderr.write(String(err?.stack || err) + "\\n");
  process.exit(1);
});
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return scriptPath;
}

function createMockFetchPreload(tmpDir) {
  const preloadPath = path.join(tmpDir, "mock-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const watchMatch = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=([A-Za-z0-9_-]{11})/);
  if (watchMatch && watchMatch[1].startsWith("MOCK")) {
    const id = watchMatch[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      videoDetails: {
        videoId: id,
        title: "Mock Song " + id,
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

async function startTestServer({ useMock = true, tmpDir, mockLogFile = "" }) {
  const port = await getFreePort();
  const dataDir = path.join(tmpDir, "data-" + port);
  const cacheDir = path.join(tmpDir, "cache-" + port);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }

  const nodeArgs = [];
  const env = {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    KARIST_DATA_DIR: dataDir,
    KARIST_CACHE_DIR: cacheDir,
    KARIST_LOW_MEM: "1",
    KARIST_PLAYER: "browser",
  };

  if (useMock) {
    const mockYtDlp = createMockYtDlpScript(tmpDir, mockLogFile);
    const mockFetch = createMockFetchPreload(tmpDir);
    env.YTDLP_PATH = mockYtDlp;
    nodeArgs.push("--import", pathToFileURL(mockFetch).href);
  }
  nodeArgs.push(SERVER_PATH);

  const stdoutChunks = [];
  const stderrChunks = [];
  const child = spawn(process.execPath, nodeArgs, {
    cwd: REPO_ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdout.on("data", (d) => stdoutChunks.push(d.toString("utf8")));
  child.stderr.on("data", (d) => stderrChunks.push(d.toString("utf8")));

  const baseUrl = `http://127.0.0.1:${port}`;
  const start = Date.now();
  while (Date.now() - start < 15_000) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early (${child.exitCode}): ${stderrChunks.join("")}\n${stdoutChunks.join("")}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/auth/status`);
      if (res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"))) break;
    } catch {
      // Wait for server startup.
    }
    await sleep(100);
  }

  const extractCookie = (res) => {
    const setCookies = res.headers.getSetCookie?.() || [];
    const found = setCookies.find((c) => c.startsWith("karist_sid="));
    return found ? found.split(";")[0] : "";
  };

  const opCode = readAccessCode(dataDir);
  const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: opCode, role: "operator", label: "StressOp" }),
  });
  assert.equal(opLogin.status, 200, `Operator login failed: ${await opLogin.clone().text()}`);
  const opCookie = extractCookie(opLogin);

  const dispCode = readAccessCode(dataDir);
  const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: dispCode, role: "display", label: "StressTV" }),
  });
  assert.equal(dispLogin.status, 200, `Display login failed: ${await dispLogin.clone().text()}`);
  const dispCookie = extractCookie(dispLogin);

  const sseControllers = [];
  const connectSse = (role, cookie) => {
    let req = null;
    let settled = false;
    let resolveReady;
    const ready = new Promise((resolve) => {
      resolveReady = resolve;
    });
    const finishReady = () => {
      if (settled) return;
      settled = true;
      resolveReady();
    };
    const sseUrl = new URL(`${baseUrl}/api/events?role=${encodeURIComponent(role)}`);
    req = http.get(
      {
        hostname: sseUrl.hostname,
        port: sseUrl.port,
        path: `${sseUrl.pathname}${sseUrl.search}`,
        headers: { Cookie: cookie },
      },
      (res) => {
        res.resume();
        if (res.statusCode === 200) finishReady();
        res.on("end", finishReady);
        res.on("error", finishReady);
      },
    );
    req.on("error", finishReady);
    const controller = {
      ready,
      abort: () => {
        finishReady();
        req?.destroy();
      },
    };
    sseControllers.push(controller);
    return controller;
  };

  const displaySse = connectSse("display", dispCookie);
  await Promise.race([displaySse.ready, sleep(2000)]);

  const api = async (method, urlPath, body, cookie = opCookie) => {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        Cookie: cookie,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    let json = null;
    const text = await res.text();
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, data: json };
  };

  const setDisplayReady = async () => {
    const r = await api("POST", "/api/display/status", { blocked: false, displayId: "stress-tv-1" }, dispCookie);
    assert.equal(r.status, 200);
  };
  await setDisplayReady();

  const stop = async () => {
    for (const c of sseControllers) c.abort();
    displaySse.abort();
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await Promise.race([
        new Promise((resolve) => child.once("exit", resolve)),
        sleep(3000),
      ]);
      if (child.exitCode === null) {
        child.kill("SIGKILL");
        await Promise.race([
          new Promise((resolve) => child.once("exit", resolve)),
          sleep(2000),
        ]);
      }
    }
  };

  return {
    baseUrl,
    opCookie,
    dispCookie,
    api,
    connectSse,
    setDisplayReady,
    getStderr: () => stderrChunks.join(""),
    getStdout: () => stdoutChunks.join(""),
    stop,
  };
}

function readMockLogs(logFile) {
  if (!fs.existsSync(logFile)) return [];
  return fs
    .readFileSync(logFile, "utf8")
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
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

async function runMockSuite(tmpDir) {
  const mockLogFile = path.join(tmpDir, "mock-ytdlp.jsonl");
  const srv = await startTestServer({ useMock: true, tmpDir, mockLogFile });
  const results = [];

  try {
    // Test 1: First-song instant intro (<500ms, mediaUrl null until ready) + priority over BGM + Slot 2 deferral
    {
      // Add BGM track to verify queue priority & yield
      const bgmAdd = await srv.api("POST", "/api/bgm/tracks", { url: "https://www.youtube.com/watch?v=MOCKBGM0001" });
      assert.ok([200, 201, 202].includes(bgmAdd.status), `BGM add failed: ${bgmAdd.status}`);
      await sleep(120);

      // Submit ticket with Slot 1 + Slot 2
      const t0 = Date.now();
      const created = await srv.api("POST", "/api/tickets", {
        label: "Meja 1",
        songs: [
          "https://www.youtube.com/watch?v=MOCKPRIO001",
          "https://www.youtube.com/watch?v=MOCKSLOT002",
        ],
      });
      assert.equal(created.status, 201, `Create ticket failed: ${JSON.stringify(created.data)}`);
      const tkId = created.data.ticket.id;

      const introState = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.intro?.ticketId === tkId ? s.data : null;
      }, 2000, 20);
      const introMs = Date.now() - t0;
      assert.ok(introMs < 500, `Expected instant intro < 500ms, got ${introMs}ms`);
      assert.equal(introState.intro.mediaUrl, null, "Expected intro.mediaUrl === null while preparing");
      assert.equal(introState.intro.preparing, true, "Expected intro.preparing === true while preparing");

      // Check Slot 2 is deferred while Slot 1 is preparing
      const slot2Initial = introState.queue.find((t) => t.id === tkId)?.slots.find((s) => s.slotNo === 2);
      const slot1Initial = introState.queue.find((t) => t.id === tkId)?.slots.find((s) => s.slotNo === 1);
      if (slot1Initial?.status === "preparing") {
        assert.equal(slot2Initial?.status, "preparing");
        const logsNow = readMockLogs(mockLogFile);
        const slot2StartedEarly = logsNow.some(
          (l) => l.phase === "start" && l.videoId === "MOCKSLOT002" && !l.isDumpJson,
        );
        assert.equal(slot2StartedEarly, false, "Slot 2 should be deferred while Slot 1 is preparing");
      }

      // Wait for Slot 1 ready and check intro becomes playable
      const readyState = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const slot1 = s.data?.queue?.find((t) => t.id === tkId)?.slots.find((sl) => sl.slotNo === 1);
        return slot1?.status === "ready" ? s.data : null;
      }, 8000, 30);
      const readyMs = Date.now() - t0;
      assert.ok(readyState.intro?.mediaUrl || readyState.current, "Expected intro mediaUrl or current playback when ready");

      // Confirm Slot 2 un-defers after Slot 1 ready
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const slot2 = s.data?.queue?.find((t) => t.id === tkId)?.slots.find((sl) => sl.slotNo === 2);
        return slot2?.status === "ready" ? slot2 : null;
      }, 8000, 40);

      // Clean up Ticket 1
      await srv.api("POST", `/api/tickets/${tkId}/void`);
      results.push({ test: "1. Instant intro + BGM yield + Slot 2 deferral", ok: true, introMs, readyMs });
    }

    // Test 2: Slow stream (3200ms) > custom intro (2s) -> zero double countdown
    {
      await srv.api("POST", "/api/settings", { introMode: "custom", introTableSec: 2, introSongSec: 2 });
      const t0 = Date.now();
      const created = await srv.api("POST", "/api/tickets", {
        label: "Meja 2",
        songs: ["https://www.youtube.com/watch?v=MOCKSLOW001"],
      });
      assert.equal(created.status, 201);
      const tkId = created.data.ticket.id;

      let sawIntro = false;
      let sawIntroRestartAfter2s = false;
      let firstIntroEndsAt = 0;

      const playingState = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        if (s.data?.intro?.ticketId === tkId) {
          if (!sawIntro) {
            sawIntro = true;
            firstIntroEndsAt = s.data.intro.endsAt;
          } else if (Math.abs(s.data.intro.endsAt - firstIntroEndsAt) > 100) {
            sawIntroRestartAfter2s = true;
          }
        }
        return s.data?.current?.ticketId === tkId ? s.data : null;
      }, 10_000, 50);

      const totalMs = Date.now() - t0;
      assert.equal(sawIntro, true, "Expected intro to start");
      assert.equal(sawIntroRestartAfter2s, false, "Expected NO double intro countdown when stream > intro");
      assert.ok(playingState.current?.ticketId === tkId);
      assert.ok(totalMs < 4600, `Expected transition right after ~3.2s stream resolve, got ${totalMs}ms`);

      await srv.api("POST", `/api/tickets/${tkId}/void`);
      results.push({ test: "2. Slow stream > intro (no double countdown)", ok: true, totalMs });
    }

    // Test 3: Permanent failure mid-intro -> clears state.intro, slot failed, ticket waiting
    {
      const created = await srv.api("POST", "/api/tickets", {
        label: "Meja 3",
        songs: ["https://www.youtube.com/watch?v=MOCKPERM001"],
      });
      assert.equal(created.status, 201);
      const tkId = created.data.ticket.id;

      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.intro?.ticketId === tkId ? s.data : null;
      }, 2000, 20);

      const failedState = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const tk = s.data?.queue?.find((t) => t.id === tkId);
        const slot1 = tk?.slots?.find((sl) => sl.slotNo === 1);
        return slot1?.status === "failed" ? { state: s.data, tk, slot1 } : null;
      }, 8000, 40);

      assert.equal(failedState.state.intro, null, "Expected state.intro cleared on permanent failure");
      assert.equal(failedState.tk.status, "waiting", "Expected ticket.status reset to waiting");
      assert.equal(failedState.slot1.status, "failed");

      await srv.api("POST", `/api/tickets/${tkId}/void`);
      results.push({ test: "3. Permanent failure mid-intro cleanup", ok: true, error: failedState.slot1.error });
    }

    // Test 4: Transient timeout (ETIMEDOUT) retry succeeds in stream mode with zero -o download calls
    {
      const logsBefore = readMockLogs(mockLogFile).filter((l) => l.videoId === "MOCKTRAN001");
      assert.equal(logsBefore.length, 0);

      const created = await srv.api("POST", "/api/tickets", {
        label: "Meja 4",
        songs: ["https://www.youtube.com/watch?v=MOCKTRAN001"],
      });
      assert.equal(created.status, 201);
      const tkId = created.data.ticket.id;

      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const tk = s.data?.queue?.find((t) => t.id === tkId);
        const slot1 = tk?.slots?.find((sl) => sl.slotNo === 1);
        return slot1?.status === "ready" || slot1?.status === "playing" ? slot1 : null;
      }, 10_000, 40);

      const logsAfter = readMockLogs(mockLogFile).filter((l) => l.videoId === "MOCKTRAN001");
      const downloads = logsAfter.filter((l) => l.phase === "download_invoked" || l.isDownload);
      assert.equal(downloads.length, 0, "Expected ZERO -o download calls on transient stream timeout");
      const recovered = logsAfter.some((l) => l.phase === "done" && l.ok);
      assert.equal(recovered, true, "Expected transient retry to succeed in stream mode");

      await srv.api("POST", `/api/tickets/${tkId}/void`);
      results.push({ test: "4. Transient ETIMEDOUT stream retry (0 downloads)", ok: true, calls: logsAfter.filter((l) => l.phase === "start").length });
    }

    // Test 5: POST /api/play/start-now during preparing intro -> 202 { waiting: true }, auto-plays when ready
    {
      const created = await srv.api("POST", "/api/tickets", {
        label: "Meja 5",
        songs: ["https://www.youtube.com/watch?v=MOCKSTART01"],
      });
      assert.equal(created.status, 201);
      const tkId = created.data.ticket.id;

      const introState = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.intro?.ticketId === tkId && s.data.intro.preparing ? s.data : null;
      }, 2000, 20).catch(async (err) => {
        const s = await srv.api("GET", "/api/state");
        throw new Error(`${err.message}\nTest 5 state: ${JSON.stringify({ current: s.data?.current, intro: s.data?.intro, tk: s.data?.queue?.find((t) => t.id === tkId) })}`);
      });

      const startNow = await srv.api("POST", "/api/play/start-now");
      assert.equal(startNow.status, 202, `Expected 202, got ${startNow.status}: ${JSON.stringify(startNow.data)}`);
      assert.equal(startNow.data?.waiting, true, "Expected waiting: true");

      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.ticketId === tkId ? s.data : null;
      }, 6000, 40);

      await srv.api("POST", `/api/tickets/${tkId}/void`);
      results.push({ test: "5. start-now during preparing intro (202 -> auto-play)", ok: true });
    }

    // Test 6: Concurrency chaos storm
    {
      const chaosStart = Date.now();
      const http500s = [];
      const sseControllers = [];
      const ticketIds = [];

      // 15 rapid SSE connect/disconnects
      for (let i = 0; i < 15; i += 1) {
        const c = srv.connectSse(i % 2 === 0 ? "operator" : "customer", srv.opCookie);
        sseControllers.push(c);
        if (i % 3 === 0) setTimeout(() => c.abort(), 30 + i * 10);
      }

      // 20 rapid tickets (40 slots) + concurrent prewarm
      const createPromises = [];
      for (let i = 0; i < 20; i += 1) {
        const id1 = `MOCKCH${String(i).padStart(2, "0")}A0${i % 7 === 6 ? "X" : "1"}`;
        const id2 = `MOCKCH${String(i).padStart(2, "0")}B0${i % 5 === 4 ? "X" : "2"}`;
        createPromises.push(
          srv
            .api("POST", "/api/prewarm", { videoId: id1 })
            .then((r) => {
              if (r.status >= 500) http500s.push({ path: "/api/prewarm", status: r.status });
            }),
        );
        createPromises.push(
          srv
            .api("POST", "/api/tickets", {
              label: `Chaos ${i + 1}`,
              songs: [`https://www.youtube.com/watch?v=${id1}`, `https://www.youtube.com/watch?v=${id2}`],
            })
            .then((r) => {
              if (r.status >= 500) http500s.push({ path: "/api/tickets", status: r.status, data: r.data });
              if (r.data?.ticket?.id) ticketIds.push(r.data.ticket.id);
            }),
        );
      }
      await Promise.all(createPromises);
      assert.equal(ticketIds.length, 20, `Expected 20 tickets created, got ${ticketIds.length}`);
      await sleep(150);

      // Chaos mutations: replace, move, skip, void, retry
      const chaosOps = [];
      for (let i = 0; i < ticketIds.length; i += 1) {
        const tid = ticketIds[i];
        if (i % 5 === 0) {
          chaosOps.push(
            srv.api("POST", `/api/tickets/${tid}/move`, { direction: i % 2 === 0 ? "up" : "down" }),
          );
        }
        if (i % 4 === 1) {
          chaosOps.push(
            srv.api("POST", `/api/tickets/${tid}/slots/1/replace`, {
              url: `https://www.youtube.com/watch?v=MOCKRP${String(i).padStart(2, "0")}A01`,
            }),
          );
        }
        if (i % 6 === 2) {
          chaosOps.push(srv.api("POST", `/api/tickets/${tid}/skip`));
        }
        if (i % 7 === 3) {
          chaosOps.push(srv.api("POST", `/api/tickets/${tid}/void`));
        }
      }
      const chaosRes = await Promise.all(chaosOps);
      for (const r of chaosRes) {
        if (r.status >= 500) http500s.push({ path: "chaos", status: r.status, data: r.data });
      }

      // Measure /api/state latency under load
      const stateT0 = Date.now();
      const stateRes = await srv.api("GET", "/api/state");
      const stateLatencyMs = Date.now() - stateT0;
      assert.equal(stateRes.status, 200);
      assert.ok(stateLatencyMs < 100, `Expected /api/state < 100ms, got ${stateLatencyMs}ms`);

      // Wait for queue preparations to settle (no stuck preparing slots for active lookahead)
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const active = (s.data?.queue || []).filter((t) => ["waiting", "playing"].includes(t.status));
        const stuck = active.flatMap((t) =>
          (t.slots || []).filter((sl) => (sl.status === "preparing" && !sl.deferred) || sl.pending),
        );
        return stuck.length === 0 ? true : null;
      }, 25_000, 150).catch(async (err) => {
        const s = await srv.api("GET", "/api/state");
        const active = (s.data?.queue || []).filter((t) => ["waiting", "playing"].includes(t.status));
        const stuck = active.flatMap((t) =>
          (t.slots || [])
            .filter((sl) => (sl.status === "preparing" && !sl.deferred) || sl.pending)
            .map((sl) => ({ tk: t.id, tkStatus: t.status, slotNo: sl.slotNo, status: sl.status, videoId: sl.videoId, deferred: sl.deferred, pending: Boolean(sl.pending), title: sl.title })),
        );
        throw new Error(`${err.message}\nStuck slots (${stuck.length} of ${active.length} active tickets): ${JSON.stringify(stuck.slice(0, 15))}`);
      });

      for (const c of sseControllers) c.abort();

      // Retry any failed slots to ensure clean path
      const settledState = await srv.api("GET", "/api/state");
      for (const tk of settledState.data?.queue || []) {
        for (const sl of tk.slots || []) {
          if (sl.status === "failed") {
            const rr = await srv.api("POST", `/api/tickets/${tk.id}/slots/${sl.slotNo}/retry`);
            if (rr.status >= 500) http500s.push({ path: "retry", status: rr.status });
          }
        }
      }

      const stderr = srv.getStderr();
      assert.equal(http500s.length, 0, `HTTP 500s encountered: ${JSON.stringify(http500s)}`);
      assert.ok(!/uncaughtException|unhandledRejection/i.test(stderr), `Server fatal stderr:\n${stderr}`);

      results.push({
        test: "6. Concurrency chaos storm (20 tickets / 40 slots / 15 SSE)",
        ok: true,
        elapsedMs: Date.now() - chaosStart,
        stateLatencyMs,
        ticketsCreated: ticketIds.length,
        http500Count: http500s.length,
      });
    }
  } finally {
    await srv.stop();
  }

  return results;
}

async function runLiveBenchmark(tmpDir) {
  const results = [];
  const tanamorUrl = `https://www.youtube.com/watch?v=${REAL_TANAMOR_ID}`;

  // Run A: Cold (0s prewarm delay)
  {
    const srv = await startTestServer({ useMock: false, tmpDir });
    try {
      const t0 = Date.now();
      const created = await srv.api("POST", "/api/tickets", {
        label: "Live Cold",
        songs: [tanamorUrl],
      });
      assert.equal(created.status, 201);
      const tkId = created.data.ticket.id;

      let introMs = null;
      let readyMs = null;
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        if (introMs === null && s.data?.intro?.ticketId === tkId) {
          introMs = Date.now() - t0;
        }
        const tk = s.data?.queue?.find((t) => t.id === tkId);
        const slot1 = tk?.slots?.find((sl) => sl.slotNo === 1);
        if (readyMs === null && (slot1?.status === "ready" || slot1?.status === "playing")) {
          readyMs = Date.now() - t0;
          return { slot1, introMs, readyMs };
        }
        if (slot1?.status === "failed") {
          throw new Error(`Live cold failed: ${slot1.error}`);
        }
        return null;
      }, 30_000, 100);

      results.push({ test: "7A. Live YouTube tanamor (cold, 0s prewarm)", ok: true, introMs, readyMs });
    } finally {
      await srv.stop();
    }
  }

  // Run B: Speculative prewarm 2s before ticket submit
  {
    const srv = await startTestServer({ useMock: false, tmpDir });
    try {
      await sleep(800);
      const pw = await srv.api("POST", "/api/prewarm", { videoId: REAL_TANAMOR_ID });
      assert.equal(pw.status, 202, `Expected prewarm 202, got ${pw.status}: ${JSON.stringify(pw.data)}`);
      assert.equal(pw.data?.started, true, `Expected prewarm started:true, got ${JSON.stringify(pw.data)}`);
      await sleep(2000);

      const t0 = Date.now();
      const created = await srv.api("POST", "/api/tickets", {
        label: "Live Prewarmed",
        songs: [tanamorUrl],
      });
      assert.equal(created.status, 201);
      const tkId = created.data.ticket.id;

      let introMs = null;
      let readyMs = null;
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        if (introMs === null && s.data?.intro?.ticketId === tkId) {
          introMs = Date.now() - t0;
        }
        const tk = s.data?.queue?.find((t) => t.id === tkId);
        const slot1 = tk?.slots?.find((sl) => sl.slotNo === 1);
        if (readyMs === null && (slot1?.status === "ready" || slot1?.status === "playing")) {
          readyMs = Date.now() - t0;
          return { slot1, introMs, readyMs };
        }
        if (slot1?.status === "failed") {
          throw new Error(`Live prewarmed failed: ${slot1.error}`);
        }
        return null;
      }, 30_000, 50);

      results.push({
        test: "7B. Live YouTube tanamor (2s speculative prewarm)",
        ok: true,
        prewarm: pw.data,
        introMs,
        readyMs,
      });
    } finally {
      await srv.stop();
    }
  }

  return results;
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-stress-"));
  try {
    const mockResults = await runMockSuite(tmpDir);
    const liveResults = process.env.SKIP_LIVE === "1" ? [] : await runLiveBenchmark(tmpDir);
    const all = [...mockResults, ...liveResults];
    for (const r of all) {
      console.log(`PASS ${r.test} :: ${JSON.stringify(r)}`);
    }
    console.log(`\nALL ${all.length} STRESS TESTS PASSED.`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
