import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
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

function findProcessMpvPipe(pid) {
  if (process.platform === "win32") {
    const pipes = fs.readdirSync("\\\\.\\pipe\\");
    const prefix = `karist-mpv-${pid}-`;
    const match = pipes.find((name) => name.startsWith(prefix));
    return match ? `\\\\.\\pipe\\${match}` : null;
  }
  const files = fs.readdirSync("/tmp");
  const prefix = `karist-mpv-${pid}-`;
  const match = files.find((name) => name.startsWith(prefix));
  return match ? `/tmp/${match}` : null;
}

function connectMpvInspector(pipePath) {
  return new Promise((resolve, reject) => {
    const sock = net.connect(pipePath);
    let buf = "";
    let seq = 1000;
    const pending = new Map();
    sock.once("error", reject);
    sock.once("connect", () => {
      const send = (command, timeoutMs = 4000) =>
        new Promise((res, rej) => {
          const id = seq++;
          const timer = setTimeout(() => {
            pending.delete(id);
            rej(new Error(`IPC timeout for ${JSON.stringify(command)}`));
          }, timeoutMs);
          pending.set(id, { res, rej, timer });
          sock.write(JSON.stringify({ command, request_id: id }) + "\n");
        });
      resolve({
        send,
        getProp: (name) => send(["get_property", name]),
        setProp: (name, value) => send(["set_property", name, value]),
        close: () => sock.destroy(),
      });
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
            clearTimeout(p.timer);
            if (msg.error && msg.error !== "success") p.rej(new Error(String(msg.error)));
            else p.res(msg.data);
          }
        } catch {
          // Ignore malformed lines
        }
      }
    });
  });
}

function afSummary(afData) {
  if (!afData) return "";
  if (typeof afData === "string") return afData;
  if (Array.isArray(afData)) {
    return afData
      .map((entry) => {
        if (!entry || typeof entry !== "object") return String(entry);
        const params = entry.params ? JSON.stringify(entry.params) : "";
        return `${entry.name || ""}:${params}`;
      })
      .join(",");
  }
  return JSON.stringify(afData);
}

async function waitFor(fn, timeoutMs = 8000, intervalMs = 50) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms`);
}

async function runMpvVolumeTest() {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    console.log("SKIP mpv IPC test: mpv binary not found");
    return;
  }

  const prevExtra = process.env.KARIST_MPV_EXTRA_ARGS;
  const prevWin = process.env.KARIST_MPV_WINDOWED;
  process.env.KARIST_MPV_EXTRA_ARGS = "--ao=null --vo=null";
  process.env.KARIST_MPV_WINDOWED = "1";
  const tmpWavPath = path.join(os.tmpdir(), `karist-vol-bgm-${process.pid}.wav`);
  {
    const sr = 16000;
    const n = sr * 4;
    const buf = Buffer.alloc(44 + n * 2);
    buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8);
    buf.write("fmt ", 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22);
    buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
    buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
    fs.writeFileSync(tmpWavPath, buf);
  }

  let connected = false;
  const player = createNativePlayer({
    exe: found.exe,
    toolsDir: path.join(REPO_ROOT, "tools"),
    lowMem: true,
    port: 39999,
    internalToken: "test-token",
    onConnected: () => {
      connected = true;
    },
    log: () => {},
  });

  let inspector = null;
  try {
    const launched = player.launch();
    assert.equal(launched, true, "mpv failed to launch");
    await waitFor(() => connected, 8000, 50);

    const pipePath = await waitFor(() => findProcessMpvPipe(process.pid), 4000, 50);
    inspector = await connectMpvInspector(pipePath);

    // 1. Karaoke quiet song: loudnessDb = -4.5 -> attenuate-only (af === "", no alimiter pumping), volume = 72
    player.syncState({
      current: {
        ticketId: "tk1",
        slotNo: 1,
        startedAt: "2026-12-21T00:00:00Z",
        title: "Quiet Song",
        duration: 200,
        loudnessDb: -4.5,
        mediaUrl: "/media/tk1/1",
      },
      playback: { volume: 72, muted: false, paused: true, seekId: 0, position: 0 },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => {
      const vol = await inspector.getProp("volume");
      const af = afSummary(await inspector.getProp("af"));
      return Math.round(vol) === 72 && af === "";
    }, 4000, 60);
    assert.equal(await inspector.getProp("mute"), false);
    console.log("PASS mpv 1: Karaoke quiet song volume=72, mute=false, attenuate-only af=\"\" (no alimiter)");

    // 1b. Mid-song loudness lock: late loudnessDb update on SAME track must NOT change af, while volume slider applies immediately
    player.syncState({
      current: {
        ticketId: "tk1",
        slotNo: 1,
        startedAt: "2026-12-21T00:00:00Z",
        title: "Quiet Song",
        duration: 200,
        loudnessDb: 5.5,
        mediaUrl: "/media/tk1/1",
      },
      playback: { volume: 64, muted: false, paused: true, seekId: 0, position: 5 },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => Math.round(await inspector.getProp("volume")) === 64, 3000, 50);
    await sleep(120);
    assert.equal(afSummary(await inspector.getProp("af")), "", "Mid-song loudnessDb update must not change af");
    // Restore volume=72 for drift check
    player.syncState({
      current: {
        ticketId: "tk1",
        slotNo: 1,
        startedAt: "2026-12-21T00:00:00Z",
        title: "Quiet Song",
        duration: 200,
        loudnessDb: 5.5,
        mediaUrl: "/media/tk1/1",
      },
      playback: { volume: 72, muted: false, paused: true, seekId: 0, position: 5 },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => Math.round(await inspector.getProp("volume")) === 72, 3000, 50);
    console.log("PASS mpv 1b: Mid-song karaoke af locked while live volume change (72->64->72) applies");

    // 2. Simulate local mpv drift (volume -> 25, mute -> true) and verify auto-recovery
    await inspector.setProp("volume", 25);
    await inspector.setProp("mute", true);
    await waitFor(async () => {
      const vol = await inspector.getProp("volume");
      const mute = await inspector.getProp("mute");
      return Math.round(vol) === 72 && mute === false;
    }, 3000, 50);
    console.log("PASS mpv 2: Local drift (vol=25, mute=true) auto-corrected back to (vol=72, mute=false)");

    // 3. Transition to BGM (35%, loudnessDb = +5.9 -> -5.9dB, no alimiter)
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 35,
        position: 0,
        seekId: 0,
        transitionSeq: 1,
        playingTrack: {
          id: "bgm1",
          title: "Loud BGM",
          loudnessDb: 5.9,
          localFile: tmpWavPath,
          mediaUrl: "/bgm/media/bgm1",
        },
      },
      playback: { volume: 72, muted: false },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => {
      const vol = await inspector.getProp("volume");
      const af = afSummary(await inspector.getProp("af"));
      return Math.round(vol) === 35 && af.includes("volume=-5.9dB") && !af.includes("alimiter");
    }, 4000, 60);
    console.log("PASS mpv 3: BGM volume=35, af attenuate -5.9dB");

    // 3b. Mid-song BGM loudness lock: late loudnessDb update on SAME track must NOT change af, while live BGM volume applies
    player.syncState({
      current: null,
      intro: null,
      bgm: {
        volume: 45,
        position: 5,
        seekId: 0,
        transitionSeq: 1,
        playingTrack: {
          id: "bgm1",
          title: "Loud BGM",
          loudnessDb: 0,
          localFile: tmpWavPath,
          mediaUrl: "/bgm/media/bgm1",
        },
      },
      playback: { volume: 72, muted: false },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => Math.round(await inspector.getProp("volume")) === 45, 3000, 50);
    await sleep(120);
    const bgmLockedAf = afSummary(await inspector.getProp("af"));
    assert.ok(bgmLockedAf.includes("volume=-5.9dB"), `Expected BGM af locked at -5.9dB, got ${bgmLockedAf}`);
    console.log("PASS mpv 3b: Mid-song BGM af locked at -5.9dB while live BGM volume (35->45) applies");

    // 4. Transition to Intro (72%, af cleared)
    player.syncState({
      current: null,
      intro: {
        ticketId: "tk2",
        slotNo: 1,
        number: 2,
        label: "Meja 2",
        title: "Next Song",
        duration: 180,
        startedAt: "2026-12-21T00:01:00Z",
        endsAt: Date.now() + 8000,
        totalSec: 8,
      },
      playback: { volume: 72, muted: false },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => {
      const vol = await inspector.getProp("volume");
      const af = afSummary(await inspector.getProp("af"));
      return Math.round(vol) === 72 && af === "";
    }, 4000, 60);
    console.log("PASS mpv 4: Intro volume=72, af cleared");

    // 5. Transition to Karaoke loud song (72%, loudnessDb = +3.7 -> -3.7dB)
    player.syncState({
      current: {
        ticketId: "tk2",
        slotNo: 1,
        startedAt: "2026-12-21T00:01:08Z",
        title: "Loud Song",
        duration: 180,
        loudnessDb: 3.7,
        mediaUrl: "/media/tk2/1",
      },
      playback: { volume: 72, muted: false, paused: true, seekId: 0, position: 0 },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => {
      const vol = await inspector.getProp("volume");
      const af = afSummary(await inspector.getProp("af"));
      return Math.round(vol) === 72 && af.includes("volume=-3.7dB");
    }, 4000, 60);
    console.log("PASS mpv 5: Karaoke loud song volume=72, af attenuate -3.7dB");

    // 6. Plain Idle (72%, af cleared)
    player.syncState({
      current: null,
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: 72, muted: false },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => {
      const vol = await inspector.getProp("volume");
      const af = afSummary(await inspector.getProp("af"));
      return Math.round(vol) === 72 && af === "";
    }, 4000, 60);
    console.log("PASS mpv 6: Plain Idle volume=72, af cleared");

    // 7. Invalid NaN volume must NOT silence to 0%
    player.syncState({
      current: null,
      intro: null,
      bgm: { volume: 35, playingTrack: null },
      playback: { volume: Number.NaN, muted: false },
      settings: { tickerMode: "off", chimeEnabled: false },
    });
    await waitFor(async () => Math.round(await inspector.getProp("volume")) === 100, 3000, 50);
    console.log("PASS mpv 7: NaN volume defaults safely to 100 (never 0)");

    // 8. Real PCM gain stability check (0.00 dB swing / zero pumping for both quiet and loud tracks)
    const sampleAudio = path.join(REPO_ROOT, "cache", "D-VytLhH-KE.bgm.m4a");
    if (fs.existsSync(sampleAudio)) {
      const measureWins = (af) => {
        const out = path.join(os.tmpdir(), `karist-vol-pcm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.wav`);
        try {
          execFileSync(found.exe, [
            "--no-config", "--vo=null", "--ao=pcm", "--audio-format=s16", `--ao-pcm-file=${out}`,
            "--start=25", "--length=10", "--volume=100",
            ...(af ? [`--af=${af}`] : []),
            sampleAudio,
          ], { stdio: "ignore", timeout: 15000 });
          const buf = fs.readFileSync(out);
          const pcmStart = buf.indexOf("data") + 8;
          const sr = buf.readUInt32LE(24);
          const ch = buf.readUInt16LE(22);
          const fb = ch * 2;
          const win = Math.floor(sr * 0.25);
          const total = Math.floor((buf.length - pcmStart) / fb);
          const wins = [];
          for (let p = 0; p + win <= total; p += win) {
            let ssq = 0;
            for (let i = 0; i < win; i += 1) {
              for (let c = 0; c < ch; c += 1) {
                const s = buf.readInt16LE(pcmStart + (p + i) * fb + c * 2) / 32768;
                ssq += s * s;
              }
            }
            wins.push(20 * Math.log10(Math.sqrt(ssq / (win * ch)) + 1e-9));
          }
          return wins;
        } finally {
          try { fs.unlinkSync(out); } catch {}
        }
      };
      const baseWins = measureWins("");
      const loudWins = measureWins("lavfi=[volume=-4.5dB]");
      const diffs = baseWins.map((v, i) => loudWins[i] - v);
      const swing = Math.max(...diffs) - Math.min(...diffs);
      assert.ok(swing < 0.05, `Expected ~0.00 dB gain swing with attenuate-only af, got ${swing.toFixed(3)} dB`);
      assert.ok(Math.abs(diffs[0] - -4.5) < 0.1, `Expected -4.5 dB attenuation, got ${diffs[0].toFixed(2)} dB`);
      console.log(`PASS mpv 8: Real PCM gain stability verified (attenuation=${diffs[0].toFixed(2)}dB, swing=${swing.toFixed(2)}dB)`);
    } else {
      console.log("SKIP mpv 8: sample cached audio not found");
    }
  } finally {
    inspector?.close();
    player.shutdown();
    try { fs.unlinkSync(tmpWavPath); } catch {}
    if (prevExtra === undefined) delete process.env.KARIST_MPV_EXTRA_ARGS;
    else process.env.KARIST_MPV_EXTRA_ARGS = prevExtra;
    if (prevWin === undefined) delete process.env.KARIST_MPV_WINDOWED;
    else process.env.KARIST_MPV_WINDOWED = prevWin;
  }
}

async function runServerVolumeTest(tmpDir) {
  const port = await getFreePort();
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }

  const mockYtDlp = path.join(tmpDir, "mock-yt-dlp.mjs");
  fs.writeFileSync(
    mockYtDlp,
    `
const args = process.argv.slice(2);
const url = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const id = (url.match(/[?&]v=([A-Za-z0-9_-]{11})/) || [])[1] || "MOCKVOL0001";
if (args.includes("--dump-single-json")) {
  process.stdout.write(JSON.stringify({ id, title: "Mock Vol " + id, duration: 180, thumbnail: "", loudness: -4.5 }) + "\\n");
} else {
  process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + id + ".m3u8\\n");
}
`,
    "utf8",
  );

  const mockFetch = path.join(tmpDir, "mock-fetch.mjs");
  fs.writeFileSync(
    mockFetch,
    `
const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(MOCKVOL\\w{4})/);
  if (m) {
    const id = m[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      playerConfig: { audioConfig: { loudnessDb: -4.5 } },
      videoDetails: {
        videoId: id,
        title: "Mock Loudness " + id,
        lengthSeconds: "180",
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
`,
    "utf8",
  );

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

  const baseUrl = `http://127.0.0.1:${port}`;
  let displayReq = null;
  try {
    await waitFor(async () => {
      try {
        const res = await fetch(`${baseUrl}/api/auth/status`);
        return res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"));
      } catch {
        return false;
      }
    }, 10_000, 100);

    const extractCookie = (res) => {
      const cookies = res.headers.getSetCookie?.() || [];
      return cookies.find((c) => c.startsWith("karist_sid="))?.split(";")[0] || "";
    };

    const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "VolOp" }),
    });
    assert.equal(opLogin.status, 200);
    const opCookie = extractCookie(opLogin);

    const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "VolTV" }),
    });
    assert.equal(dispLogin.status, 200);
    const dispCookie = extractCookie(dispLogin);

    displayReq = http.get(
      { hostname: "127.0.0.1", port, path: "/api/events?role=display", headers: { Cookie: dispCookie } },
      (res) => res.resume(),
    );
    await sleep(150);

    const api = async (method, urlPath, body, cookie = opCookie) => {
      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers: {
          Cookie: cookie,
          ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      return { status: res.status, data: await res.json() };
    };

    await api("POST", "/api/display/status", { blocked: false, displayId: "vol-tv" }, dispCookie);
    await api("POST", "/api/settings", { introMode: "off" });

    // 1. Set 65% audible, then drag to 0% mute, then unmute without volume -> must restore 65%
    const r1 = await api("POST", "/api/play/volume", { volume: 65, muted: false });
    assert.equal(r1.status, 200);
    assert.equal(r1.data.playback.volume, 65);
    assert.equal(r1.data.playback.muted, false);

    const r2 = await api("POST", "/api/play/volume", { volume: 0, muted: true });
    assert.equal(r2.data.playback.volume, 0);
    assert.equal(r2.data.playback.muted, true);

    const r3 = await api("POST", "/api/play/volume", { muted: false });
    assert.equal(r3.data.playback.volume, 65, "Unmute from 0% must restore lastAudibleVolume (65%)");
    assert.equal(r3.data.playback.muted, false);
    console.log("PASS server 1: Unmute from 0% restores lastAudibleVolume=65");

    // 2. Clamping checks
    const c1 = await api("POST", "/api/play/volume", { volume: 150 });
    assert.equal(c1.data.playback.volume, 100);
    const c2 = await api("POST", "/api/play/volume", { volume: -20 });
    assert.equal(c2.data.playback.volume, 0);
    const b1 = await api("POST", "/api/bgm/volume", { volume: 5 });
    assert.equal(b1.data.bgm.volume, 10);
    const b2 = await api("POST", "/api/bgm/volume", { volume: 140 });
    assert.equal(b2.data.bgm.volume, 100);
    console.log("PASS server 2: TV (0..100) and BGM (10..100) volume clamping verified");

    // 3. loudnessDb extraction & propagation into GET /api/state current.loudnessDb
    await api("POST", "/api/play/volume", { volume: 80, muted: false });
    const tk = await api("POST", "/api/tickets", {
      label: "Meja Vol",
      songs: ["https://www.youtube.com/watch?v=MOCKVOL0001"],
    });
    assert.equal(tk.status, 201);
    const current = await waitFor(async () => {
      const st = await api("GET", "/api/state");
      return st.data?.current?.ticketId === tk.data.ticket.id ? st.data.current : null;
    }, 8000, 60);
    assert.equal(current.loudnessDb, -4.5, `Expected loudnessDb=-4.5, got ${current.loudnessDb}`);
    console.log("PASS server 3: YouTube loudnessDb=-4.5 propagated into state.current.loudnessDb");
  } finally {
    displayReq?.destroy();
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await Promise.race([new Promise((resolve) => child.once("exit", resolve)), sleep(3000)]);
      if (child.exitCode === null) child.kill("SIGKILL");
    }
  }
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-vol-"));
  try {
    await runMpvVolumeTest();
    await runServerVolumeTest(tmpDir);
    console.log("\nALL VOLUME SYNC TESTS PASSED.");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
