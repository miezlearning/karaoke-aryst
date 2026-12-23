import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { pathToFileURL } from "node:url";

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

async function waitFor(fn, timeoutMs = 15_000, intervalMs = 60) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

function loadServerErrorHelpers() {
  const src = fs.readFileSync(SERVER_PATH, "utf8");
  const extract = (pattern, label) => {
    const m = src.match(pattern);
    if (!m) throw new Error(`Could not extract ${label} from server.js`);
    return m[0];
  };
  const snippet = [
    "function cleanError(error) { return String(error?.stderr || error?.message || error || '').trim(); }",
    extract(/const EMBED_DISABLED_ERROR_RE =[\s\S]*?function friendlyYtError\(error\) \{[\s\S]*?\n\}/, "friendlyYtError block"),
    extract(/const TRANSIENT_PREPARE_ERROR_RE =[\s\S]*?function isTransientPrepareError\(error\) \{[\s\S]*?\n\}/, "prepare error classifiers"),
    "({ isEmbedDisabledError, isClientRecoverableError, isPermanentPrepareError, isTransientPrepareError, friendlyYtError })",
  ].join("\n");
  return vm.runInNewContext(snippet, {});
}

function testErrorClassificationAndMessages() {
  const {
    isEmbedDisabledError,
    isClientRecoverableError,
    isPermanentPrepareError,
    isTransientPrepareError,
    friendlyYtError,
  } = loadServerErrorHelpers();

  const cases = [
    {
      name: "embed disabled",
      input: "ERROR: [youtube] lTMHgTdKang: Video unavailable. Playback on other websites has been disabled by the video owner",
      recoverable: true,
      permanent: false,
      embed: true,
      expectMatch: /menonaktifkan pemutaran embed/i,
    },
    {
      name: "plain video unavailable",
      input: "ERROR: [youtube] SIMFL100001: Video unavailable",
      recoverable: false,
      permanent: true,
      embed: false,
      expectMatch: /Video unavailable/i,
    },
    {
      name: "bot check",
      input: "ERROR: [youtube] abc12345678: Sign in to confirm you're not a bot",
      recoverable: true,
      permanent: false,
      embed: false,
      expectMatch: /anti-bot/i,
    },
    {
      name: "age restricted",
      input: "ERROR: [youtube] abc12345678: Sign in to confirm your age. This video may be inappropriate",
      recoverable: true,
      permanent: false,
      embed: false,
      expectMatch: /dibatasi usia/i,
    },
    {
      name: "private video",
      input: "ERROR: [youtube] abc12345678: Private video. Sign in if you've been granted access",
      recoverable: true,
      permanent: false,
      embed: false,
      expectMatch: /disetel pribadi/i,
    },
    {
      name: "premiere upcoming",
      input: "ERROR: [youtube] abc12345678: Premiere will begin in 2 hours",
      recoverable: false,
      permanent: true,
      embed: false,
      expectMatch: /premiere/i,
    },
    {
      name: "live event upcoming",
      input: "Live event will begin in 30 minutes",
      recoverable: false,
      permanent: true,
      embed: false,
      expectMatch: /premiere/i,
    },
    {
      name: "region blocked",
      input: "ERROR: [youtube] abc12345678: The uploader has not made this video available in your country",
      recoverable: false,
      permanent: true,
      embed: false,
      expectMatch: /wilayah Indonesia/i,
    },
    {
      name: "members only",
      input: "ERROR: [youtube] abc12345678: Join this channel to get access to members-only content",
      recoverable: false,
      permanent: true,
      embed: false,
      expectMatch: /khusus anggota/i,
    },
    {
      name: "removed copyright terminated",
      input: "ERROR: [youtube] abc12345678: This video is no longer available because the YouTube account associated with this video has been terminated",
      recoverable: false,
      permanent: true,
      embed: false,
      expectMatch: /dihapus|hak cipta/i,
    },
    {
      name: "format unavailable / SABR / PO token",
      input: "ERROR: [youtube] abc12345678: Requested format is not available. SABR streaming requires PO token",
      recoverable: true,
      permanent: false,
      embed: false,
      expectMatch: /Format video/i,
    },
    {
      name: "403 forbidden",
      input: "HTTP Error 403: Forbidden",
      recoverable: true,
      permanent: false,
      embed: false,
      expectMatch: /403/,
    },
    {
      name: "network timeout",
      input: "ERROR: ETIMEDOUT fetch failed",
      recoverable: false,
      permanent: false,
      transient: true,
      embed: false,
      expectMatch: /Koneksi ke YouTube/i,
    },
  ];

  for (const c of cases) {
    assert.equal(isEmbedDisabledError(c.input), c.embed, `[${c.name}] isEmbedDisabledError`);
    assert.equal(isClientRecoverableError(c.input), c.recoverable, `[${c.name}] isClientRecoverableError`);
    assert.equal(isPermanentPrepareError(c.input), c.permanent, `[${c.name}] isPermanentPrepareError`);
    if (c.transient !== undefined) {
      assert.equal(isTransientPrepareError(new Error(c.input)), c.transient, `[${c.name}] isTransientPrepareError`);
    }
    const msg = friendlyYtError(c.input);
    assert.ok(c.expectMatch.test(msg), `[${c.name}] friendlyYtError mismatch: "${msg}"`);
    assert.ok(!msg.includes("\u2014"), `[${c.name}] must not contain em-dash: "${msg}"`);
  }

  // Private video without "sign in" must still be permanent
  assert.equal(isPermanentPrepareError("Video pribadi"), true);
  assert.equal(friendlyYtError("Video pribadi"), "Video ini disetel pribadi oleh pemiliknya. Pilih versi karaoke lain.");

  console.log(`[PASS] 1. Error classification & friendly Indonesian messages (${cases.length} patterns)`);
}

function createMockYtDlpScript(tmpDir) {
  const scriptPath = path.join(tmpDir, "res-yt-dlp.mjs");
  const code = `
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "SIMRES00001";
const isDumpJson = args.includes("--dump-single-json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (isDumpJson) {
    await sleep(40);
    process.stdout.write(JSON.stringify({
      id: videoId,
      title: "Judul " + videoId,
      duration: 210,
      thumbnail: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    }) + "\\n");
    return;
  }
  await sleep(60);
  process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
}
main().catch((e) => { process.stderr.write(String(e) + "\\n"); process.exit(1); });
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return scriptPath;
}

function createMockFetchPreload(tmpDir) {
  const preloadPath = path.join(tmpDir, "res-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(SIM[A-Za-z0-9_-]{8})/);
  if (m) {
    const id = m[1];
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

async function runServerTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-yt-res-"));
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
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "ResOp" }),
    });
    assert.equal(opLogin.status, 200);
    const opCookie = extractCookie(opLogin);

    const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "ResTV" }),
    });
    assert.equal(dispLogin.status, 200);
    const dispCookie = extractCookie(dispLogin);

    // Keep a display SSE connection alive so auto-advance starts playback
    const dispSse = http.get(
      { hostname: "127.0.0.1", port, path: "/api/events?role=display", headers: { Cookie: dispCookie } },
      (res) => res.resume(),
    );
    dispSse.on("error", () => {});
    sseReqs.push(dispSse);
    await sleep(120);

    // Disable intro countdown so simulated HLS slot enters playing state immediately
    const patchRes = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ introMode: "off" }),
    });
    assert.equal(patchRes.status, 200);

    // 2. Forgiving parseYouTubeId tests via POST /api/prewarm
    const validUrls = [
      "Yuk karaoke bareng! https://youtu.be/dQw4w9WgXcQ!",
      "Cek lagu ini https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=RD123).",
      "youtu.be/dQw4w9WgXcQ",
      "m.youtube.com/shorts/dQw4w9WgXcQ",
      "https://music.youtube.com/watch?v=dQw4w9WgXcQ",
      "dQw4w9WgXcQ",
      "Tonton ini youtube.com/watch?v=dQw4w9WgXcQ,",
    ];
    for (const raw of validUrls) {
      const r = await fetch(`${baseUrl}/api/prewarm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: opCookie },
        body: JSON.stringify({ videoId: raw }),
      });
      assert.equal(r.status, 200, `Expected 200 for valid URL: ${raw}`);
      const json = await r.json();
      assert.equal(json.ok, true, `Expected ok:true for valid URL: ${raw}`);
    }

    const invalidUrls = [
      "",
      "bukan link youtube",
      "https://example.com/watch?v=dQw4w9WgXcQ",
      "https://youtube.com/watch?v=short",
    ];
    for (const raw of invalidUrls) {
      const r = await fetch(`${baseUrl}/api/prewarm`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: opCookie },
        body: JSON.stringify({ videoId: raw }),
      });
      assert.equal(r.status, 400, `Expected 400 for invalid URL: ${raw}`);
    }
    console.log(`[PASS] 2. Forgiving parseYouTubeId via POST /api/prewarm (${validUrls.length} valid, ${invalidUrls.length} invalid)`);

    // 3. Automatic silent playback self-recovery via POST /api/play/error
    const createRes = await fetch(`${baseUrl}/api/tickets`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: opCookie },
      body: JSON.stringify({ label: "Meja Test", songs: ["https://www.youtube.com/watch?v=SIMHLS00001"] }),
    });
    assert.equal(createRes.status, 201);

    const getState = async () => {
      const res = await fetch(`${baseUrl}/api/state`, { headers: { Cookie: opCookie } });
      assert.equal(res.status, 200);
      return res.json();
    };

    const initialState = await waitFor(async () => {
      const s = await getState();
      return s.current && s.current.videoId === "SIMHLS00001" ? s : null;
    });
    assert.ok(initialState.current.hlsUrl, "Initial simulated slot should play via HLS");
    assert.equal(initialState.current.retryCount, 0);
    assert.equal(initialState.current.playbackError, null);

    // First playback error -> auto-retries silently (HLS -> progressive)
    const err1Res = await fetch(`${baseUrl}/api/play/error`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: dispCookie },
      body: JSON.stringify({
        ticketId: initialState.current.ticketId,
        slotNo: initialState.current.slotNo,
        startedAt: initialState.current.startedAt,
        message: "HTTP Error 403: Forbidden",
      }),
    });
    assert.equal(err1Res.status, 200);
    const err1 = await err1Res.json();
    assert.equal(err1.ok, true);
    assert.equal(err1.autoRetried, true, "First error must trigger autoRetried");
    assert.equal(err1.current.hlsUrl, null, "Auto-retry must downgrade HLS to progressive");
    assert.equal(err1.current.retryCount, 1);
    assert.equal(err1.current.playbackError, null);

    // Second playback error on the retried stream -> must hold (no infinite loop)
    const err2Res = await fetch(`${baseUrl}/api/play/error`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: dispCookie },
      body: JSON.stringify({
        ticketId: err1.current.ticketId,
        slotNo: err1.current.slotNo,
        startedAt: err1.current.startedAt,
        message: "HTTP Error 403: Forbidden",
      }),
    });
    assert.equal(err2Res.status, 200);
    const err2 = await err2Res.json();
    assert.equal(err2.ok, true);
    assert.equal(err2.autoRetried, false, "Second error must NOT loop");
    assert.equal(err2.held, true, "Second error must hold playback");

    const finalState = await getState();
    assert.ok(finalState.current.playbackError, "playbackError must be populated after second failure");
    assert.ok(!finalState.current.playbackError.includes("\u2014"), "playbackError must not contain em-dash");
    assert.equal(finalState.current.retryCount, 1);

    console.log("[PASS] 3. POST /api/play/error auto-recovery (HLS -> progressive) & hold without loop");
  } finally {
    for (const req of sseReqs) req.destroy();
    child.kill("SIGTERM");
    await sleep(300);
    if (child.exitCode === null) child.kill("SIGKILL");
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Ignore temp cleanup lock on Windows.
    }
  }
}

async function main() {
  testErrorClassificationAndMessages();
  await runServerTests();
  console.log("ALL YOUTUBE RESILIENCE TESTS PASSED");
}

main().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
