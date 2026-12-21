import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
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

function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function createMockYtDlp(tmpDir, stateFile) {
  const scriptPath = path.join(tmpDir, "stutter-yt-dlp.mjs");
  const code = `
import fs from "node:fs";
const args = process.argv.slice(2);
const url = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const id = (url.match(/[?&]v=([A-Za-z0-9_-]{11})/) || [])[1] || "STUT0000001";
const stateFile = ${JSON.stringify(stateFile)};

function readCount() {
  try {
    return JSON.parse(fs.readFileSync(stateFile, "utf8")).manifestGen || 0;
  } catch {
    return 0;
  }
}
function bumpCount() {
  const next = readCount() + 1;
  fs.writeFileSync(stateFile, JSON.stringify({ manifestGen: next }));
  return next;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (args.includes("--dump-single-json")) {
    await sleep(40);
    process.stdout.write(JSON.stringify({ id, title: "Stutter Test " + id, duration: 240, thumbnail: "" }) + "\\n");
    return;
  }
  const extractorIdx = args.indexOf("--extractor-args");
  const extractor = extractorIdx >= 0 ? String(args[extractorIdx + 1] || "") : "";
  if (extractor.includes("visionos")) {
    // Slow background BGM job to verify priority refresh jumps ahead
    await sleep(2200);
    process.stdout.write("https://mock.googlevideo.test/bgm/" + id + "?expire=" + (Math.floor(Date.now() / 1000) + 14400) + "\\n");
    return;
  }
  const gen = id === "STUTHLS0001" ? bumpCount() : 1;
  const exp = Math.floor(Date.now() / 1000) + 3600;
  await sleep(60);
  const urlOut = "https://mock.googlevideo.test/hls/" + id + "/expire/" + exp + "/gen/" + gen + "/manifest.m3u8";
  if (args.includes("--print")) {
    process.stdout.write("m3u8_native\\t" + urlOut + "\\n");
  } else {
    process.stdout.write(urlOut + "\\n");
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

function createMockFetchPreload(tmpDir) {
  const preloadPath = path.join(tmpDir, "stutter-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
const stalledOnce = new Set();

function makePlaylist(id, gen) {
  const lines = ["#EXTM3U", "#EXT-X-VERSION:3", "#EXT-X-TARGETDURATION:5", "#EXT-X-MEDIA-SEQUENCE:0"];
  for (let i = 0; i < 25; i += 1) {
    lines.push("#EXTINF:5.0,");
    lines.push("https://mock.googlevideo.test/seg/" + id + "/gen/" + gen + "/idx/" + i + ".ts");
  }
  lines.push("#EXT-X-ENDLIST");
  return lines.join("\\n");
}

globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const watchMatch = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(STUT[A-Za-z0-9_-]{7})/);
  if (watchMatch) {
    const id = watchMatch[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      playerConfig: { audioConfig: { loudnessDb: -1.2 } },
      videoDetails: {
        videoId: id,
        title: "Stutter Song " + id,
        lengthSeconds: "240",
        thumbnail: { thumbnails: [{ url: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" }] },
      },
    }) + ";</script></html>";
    return new Response(html, { status: 200, headers: { "content-type": "text/html" } });
  }

  const mMatch = url.match(/^https:\\/\\/mock\\.googlevideo\\.test\\/hls\\/([A-Za-z0-9_-]{11})\\/expire\\/\\d+\\/gen\\/(\\d+)\\/manifest\\.m3u8/);
  if (mMatch) {
    return new Response(makePlaylist(mMatch[1], Number(mMatch[2])), {
      status: 200,
      headers: { "content-type": "application/vnd.apple.mpegurl" },
    });
  }

  const sMatch = url.match(/^https:\\/\\/mock\\.googlevideo\\.test\\/seg\\/([A-Za-z0-9_-]{11})\\/gen\\/(\\d+)\\/idx\\/(\\d+)\\.ts/);
  if (sMatch) {
    const id = sMatch[1];
    const gen = Number(sMatch[2]);
    const idx = Number(sMatch[3]);
    // Segment 12 returns 403 on gen <= 1 (initial URL) to force mid-song priority refresh
    if (id === "STUTHLS0001" && idx === 12 && gen <= 1) {
      return new Response("Forbidden", { status: 403 });
    }
    // Segment 18 stalls 5200ms on attempt 1 (exceeds 4500ms timeout), then succeeds quickly
    if (id === "STUTHLS0001" && idx === 18 && !stalledOnce.has(id + ":" + idx)) {
      stalledOnce.add(id + ":" + idx);
      await new Promise((resolve, reject) => {
        const t = setTimeout(resolve, 5200);
        if (init?.signal) {
          if (init.signal.aborted) {
            clearTimeout(t);
            reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
            return;
          }
          init.signal.addEventListener("abort", () => {
            clearTimeout(t);
            reject(Object.assign(new Error("Aborted"), { name: "AbortError" }));
          }, { once: true });
        }
      });
    } else {
      await new Promise((r) => setTimeout(r, 25));
    }
    const payload = Buffer.alloc(16 * 1024, idx + gen);
    return new Response(payload, { status: 200, headers: { "content-type": "video/mp2t" } });
  }

  if (url.startsWith("https://mock.googlevideo.test/")) {
    return new Response("ok", { status: 200 });
  }
  return origFetch(input, init);
};
`;
  fs.writeFileSync(preloadPath, code, "utf8");
  return preloadPath;
}

async function waitFor(fn, timeoutMs = 15_000, intervalMs = 40) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms`);
}

function findProcessMpvPipe(pid) {
  if (process.platform === "win32") {
    const prefix = `karist-mpv-${pid}-`;
    const match = fs.readdirSync("\\\\.\\pipe\\").find((name) => name.startsWith(prefix));
    return match ? `\\\\.\\pipe\\${match}` : null;
  }
  const prefix = `karist-mpv-${pid}-`;
  const match = fs.readdirSync("/tmp").find((name) => name.startsWith(prefix));
  return match ? `/tmp/${match}` : null;
}

function connectMpvInspector(pipePath) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(pipePath);
    let buf = "";
    let seq = 2000;
    const pending = new Map();
    sock.once("error", reject);
    sock.once("connect", () => {
      const getProp = (name) =>
        new Promise((res, rej) => {
          const id = seq++;
          const t = setTimeout(() => {
            pending.delete(id);
            rej(new Error(`timeout getting ${name}`));
          }, 4000);
          pending.set(id, { res, rej, t });
          sock.write(JSON.stringify({ command: ["get_property", name], request_id: id }) + "\n");
        });
      resolve({ getProp, close: () => sock.destroy() });
    });
    sock.on("data", (chunk) => {
      buf += chunk.toString("utf8");
      let idx;
      while ((idx = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, idx).trim();
        buf = buf.slice(idx + 1);
        if (!line) continue;
        try {
          const msg = JSON.parse(line);
          if (msg.request_id && pending.has(msg.request_id)) {
            const p = pending.get(msg.request_id);
            pending.delete(msg.request_id);
            clearTimeout(p.t);
            if (msg.error && msg.error !== "success") p.rej(new Error(String(msg.error)));
            else p.res(msg.data);
          }
        } catch {
          // Ignore malformed IPC lines
        }
      }
    });
  });
}

async function runServerStutterTests(tmpDir) {
  const port = await getFreePort();
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  const mockStateFile = path.join(tmpDir, "mock-state.json");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }

  const mockYtDlp = createMockYtDlp(tmpDir, mockStateFile);
  const mockFetch = createMockFetchPreload(tmpDir);
  const stderrChunks = [];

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
    stdio: ["ignore", "ignore", "pipe"],
    windowsHide: true,
  });
  child.stderr.on("data", (d) => stderrChunks.push(d.toString("utf8")));

  const baseUrl = `http://127.0.0.1:${port}`;
  const sseReqs = [];
  try {
    await waitFor(async () => {
      try {
        const res = await fetch(`${baseUrl}/api/auth/status`);
        return res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"));
      } catch {
        return false;
      }
    }, 10_000, 100);

    const extractCookie = (res) =>
      (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("karist_sid="))?.split(";")[0] || "";

    const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "StutOp" }),
    });
    const opCookie = extractCookie(opLogin);
    const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "StutTV" }),
    });
    const dispCookie = extractCookie(dispLogin);

    const openSse = (role, cookie) => {
      const req = http.get(
        { hostname: "127.0.0.1", port, path: `/api/events?role=${role}`, headers: { Cookie: cookie } },
        (res) => res.resume(),
      );
      req.on("error", () => {});
      sseReqs.push(req);
    };

    openSse("display", dispCookie);
    for (let i = 0; i < 9; i += 1) openSse("operator", opCookie);
    await sleep(150);

    const api = async (method, urlPath, body, cookie = opCookie) => {
      const t0 = Date.now();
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
      try {
        data = JSON.parse(text);
      } catch {
        // plain text
      }
      return { status: res.status, data, ms: Date.now() - t0 };
    };

    await api("POST", "/api/display/status", { blocked: false, displayId: "stut-tv" }, dispCookie);
    await api("POST", "/api/settings", { introMode: "off" });

    // Test 1: Event-loop latency under 25 tickets (50 slots) + rapid mutations + 10 SSE clients
    const stateLatencies = [];
    const http500s = [];
    const createOps = [];
    for (let i = 0; i < 25; i += 1) {
      const s1 = i === 0 ? "STUTHLS0001" : `STUTT${String(i).padStart(2, "0")}A001`;
      const s2 = `STUTT${String(i).padStart(2, "0")}B002`;
      createOps.push(
        api("POST", "/api/tickets", {
          label: `Meja ${i + 1}`,
          songs: [`https://www.youtube.com/watch?v=${s1}`, `https://www.youtube.com/watch?v=${s2}`],
        }).then((r) => {
          if (r.status >= 500) http500s.push(r);
          return r;
        }),
      );
    }

    let probing = true;
    const probeLoop = (async () => {
      while (probing) {
        const r = await api("GET", "/api/state");
        if (r.status >= 500) http500s.push(r);
        stateLatencies.push(r.ms);
        await sleep(15);
      }
    })();

    const created = await Promise.all(createOps);
    for (let v = 60; v <= 90; v += 5) {
      await api("POST", "/api/play/volume", { volume: v, muted: false });
    }
    // Sustain polling for 800ms after burst to confirm fast steady-state latency
    await sleep(800);
    probing = false;
    await probeLoop;

    const p50 = percentile(stateLatencies, 50);
    const p90 = percentile(stateLatencies, 90);
    const p95 = percentile(stateLatencies, 95);
    const p99 = percentile(stateLatencies, 99);
    const maxLat = Math.max(...stateLatencies);
    const top5 = [...stateLatencies].sort((a, b) => b - a).slice(0, 5);
    console.log(`Latency profile: n=${stateLatencies.length} p50=${p50}ms p90=${p90}ms p95=${p95}ms p99=${p99}ms max=${maxLat}ms top5=${JSON.stringify(top5)}`);
    assert.equal(http500s.length, 0, `HTTP 500s under load: ${JSON.stringify(http500s)}`);
    assert.ok(p90 < 50, `Expected /api/state p90 < 50ms, got ${p90}ms (max=${maxLat}ms)`);
    assert.ok(p50 < 15, `Expected /api/state p50 < 15ms, got ${p50}ms`);

    // Wait for async saveState flush and verify state.json integrity with all 25 tickets
    await sleep(500);
    const diskState = JSON.parse(fs.readFileSync(path.join(dataDir, "state.json"), "utf8"));
    assert.equal(diskState.tickets.length, 25, `Expected 25 tickets saved to state.json, got ${diskState.tickets.length}`);
    console.log(`PASS 1: Event-loop under 25 tickets (50 slots) + 10 SSE: p99=${p99}ms, max=${maxLat}ms, samples=${stateLatencies.length}`);

    // Test 2: HLS segment streaming concurrency, mid-song 403 priority refresh & stalled socket retry
    const tk1Id = created[0].data.ticket.id;
    const current = await waitFor(async () => {
      const s = await api("GET", "/api/state");
      return s.data?.current?.ticketId === tk1Id ? s.data.current : null;
    }, 10_000, 50);
    assert.ok(current.hlsUrl, "Expected HLS URL for STUTHLS0001");

    const manifestRes = await fetch(`${baseUrl}${current.hlsUrl}`, { headers: { Cookie: dispCookie } });
    assert.equal(manifestRes.status, 200, `Manifest failed: ${manifestRes.status}`);
    const manifestText = await manifestRes.text();
    const segPaths = manifestText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith("#"))
      .map((seg) => new URL(seg, `${baseUrl}${current.hlsUrl}`).pathname);
    assert.equal(segPaths.length, 25, `Expected 25 segments, got ${segPaths.length}`);

    let seg12RefreshMs = 0;
    let seg18RetryMs = 0;
    const segStatuses = [];

    for (let i = 0; i < segPaths.length; i += 1) {
      const t0 = Date.now();
      const burst = [fetch(`${baseUrl}${segPaths[i]}`, { headers: { Cookie: dispCookie } })];
      // Simulate mpv demuxer overlapping 1-2 ahead reads
      if (i + 1 < segPaths.length && i !== 11 && i !== 17 && i % 3 === 0) {
        burst.push(fetch(`${baseUrl}${segPaths[i + 1]}`, { headers: { Cookie: dispCookie } }));
      }
      const resArr = await Promise.all(burst);
      const r = resArr[0];
      const buf = Buffer.from(await r.arrayBuffer());
      for (let j = 1; j < resArr.length; j += 1) await resArr[j].arrayBuffer();

      segStatuses.push(r.status);
      assert.equal(r.status, 200, `Segment ${i} returned ${r.status}: ${buf.toString("utf8")}`);
      assert.equal(buf.length, 16 * 1024, `Segment ${i} size mismatch: ${buf.length}`);
      const elapsed = Date.now() - t0;
      if (i === 12) seg12RefreshMs = elapsed;
      if (i === 18) seg18RetryMs = elapsed;
    }

    assert.equal(segStatuses.filter((s) => s === 200).length, 25);
    assert.ok(seg12RefreshMs < 2500, `Expected fast mid-song 403 refresh < 2500ms, got ${seg12RefreshMs}ms`);
    assert.ok(seg18RetryMs < 6500, `Expected stalled segment retry < 6500ms, got ${seg18RetryMs}ms`);

    const stderr = stderrChunks.join("");
    assert.ok(!/uncaughtException|unhandledRejection/i.test(stderr), `Server fatal stderr:\n${stderr}`);
    console.log(`PASS 2: HLS 25/25 segments 200 OK (mid-song 403 refresh=${seg12RefreshMs}ms, stalled retry=${seg18RetryMs}ms)`);
  } finally {
    for (const r of sseReqs) r.destroy();
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await Promise.race([new Promise((resolve) => child.once("exit", resolve)), sleep(3000)]);
      if (child.exitCode === null) child.kill("SIGKILL");
    }
    const errOut = stderrChunks.join("").trim();
    if (errOut) console.log("SERVER_DIAG:", errOut);
  }
}

async function runMpvReadaheadTest() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    console.log("SKIP 3: mpv binary not found");
    return;
  }
  const prevExtra = process.env.KARIST_MPV_EXTRA_ARGS;
  const prevWin = process.env.KARIST_MPV_WINDOWED;
  process.env.KARIST_MPV_EXTRA_ARGS = "--ao=null --vo=null";
  process.env.KARIST_MPV_WINDOWED = "1";
  let connected = false;
  const player = createNativePlayer({
    exe: found.exe,
    toolsDir: path.join(REPO_ROOT, "tools"),
    lowMem: true,
    port: 39998,
    internalToken: "test-token",
    onConnected: () => {
      connected = true;
    },
    log: () => {},
  });
  let inspector = null;
  try {
    assert.equal(player.launch(), true);
    await waitFor(() => connected, 8000, 50);
    const pipePath = await waitFor(() => findProcessMpvPipe(process.pid), 4000, 50);
    inspector = await connectMpvInspector(pipePath);

    const readahead = Number(await inspector.getProp("demuxer-readahead-secs"));
    const pauseWait = Number(await inspector.getProp("cache-pause-wait"));
    const volMax = Number(await inspector.getProp("volume-max"));
    assert.equal(readahead, 20, `Expected demuxer-readahead-secs=20, got ${readahead}`);
    assert.equal(pauseWait, 1.5, `Expected cache-pause-wait=1.5, got ${pauseWait}`);
    assert.equal(volMax, 100, `Expected volume-max=100, got ${volMax}`);
    console.log(`PASS 3: Real mpv.exe demuxer-readahead-secs=${readahead}, cache-pause-wait=${pauseWait}, volume-max=${volMax}`);
  } finally {
    inspector?.close();
    player.shutdown();
    if (prevExtra === undefined) delete process.env.KARIST_MPV_EXTRA_ARGS;
    else process.env.KARIST_MPV_EXTRA_ARGS = prevExtra;
    if (prevWin === undefined) delete process.env.KARIST_MPV_WINDOWED;
    else process.env.KARIST_MPV_WINDOWED = prevWin;
  }
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-stutter-"));
  try {
    await runServerStutterTests(tmpDir);
    await runMpvReadaheadTest();
    console.log("\nALL STUTTER STRESS TESTS PASSED.");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
