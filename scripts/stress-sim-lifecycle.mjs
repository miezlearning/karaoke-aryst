import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { findMpvBinary } from "../native-player.js";
import { buildDockOverlay } from "../native-osd.js";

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

function createMockYtDlpScript(tmpDir) {
  const scriptPath = path.join(tmpDir, "sim-yt-dlp.mjs");
  const code = `
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "SIMVID00001";
const isDownload = args.includes("-o");
const isDumpJson = args.includes("--dump-single-json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (isDownload) {
    process.stderr.write("ERROR: Unexpected download in sim for " + videoId + "\\n");
    process.exit(1);
  }
  if (isDumpJson) {
    await sleep(60);
    process.stdout.write(JSON.stringify({
      id: videoId,
      title: "Judul Lagu " + videoId,
      duration: 210,
      thumbnail: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    }) + "\\n");
    return;
  }
  if (videoId.startsWith("SIMSLW")) {
    await sleep(2500);
    process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    return;
  }
  if (videoId.startsWith("SIMSKP")) {
    await sleep(1800);
    process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    return;
  }
  if (videoId.startsWith("SIMFL1")) {
    await sleep(200);
    process.stderr.write("ERROR: [youtube] " + videoId + ": Video unavailable\\n");
    process.exit(1);
  }
  if (videoId.startsWith("SIMMPV")) {
    await sleep(videoId === "SIMMPV00003" ? 2200 : 120);
    process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
    return;
  }
  await sleep(80 + (videoId.charCodeAt(videoId.length - 1) % 4) * 35);
  process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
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
  const preloadPath = path.join(tmpDir, "sim-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(SIM[A-Za-z0-9_-]{8})/);
  if (m) {
    const id = m[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      playerConfig: { audioConfig: { loudnessDb: 1.5 } },
      videoDetails: {
        videoId: id,
        title: "Judul " + id,
        lengthSeconds: "195",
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

function computeNextUpFromState(state) {
  const current = state?.current;
  if (!current) return null;
  const tickets = [...(state.queue || [])].sort(
    (a, b) =>
      (Number(a.queueOrder ?? a.number) || 0) - (Number(b.queueOrder ?? b.number) || 0) ||
      a.number - b.number,
  );
  const isPlayable = (s) => ["ready", "preparing"].includes(s.status) || Boolean(s.pending);
  const curTicket = tickets.find((t) => t.id === current.ticketId);
  if (curTicket) {
    const ownSlot = [...(curTicket.slots || [])]
      .sort((a, b) => a.slotNo - b.slotNo)
      .find((s) => s.slotNo !== current.slotNo && isPlayable(s));
    if (ownSlot) {
      return {
        ticketId: curTicket.id,
        slotNo: ownSlot.slotNo,
        number: curTicket.number,
        label: curTicket.label,
        title:
          (ownSlot.pending?.title && ownSlot.pending.title !== "Menyiapkan..." && ownSlot.pending.title) ||
          (ownSlot.title && ownSlot.title !== "Menyiapkan..." && ownSlot.title) ||
          "",
        sameTicket: true,
      };
    }
  }
  for (const ticket of tickets) {
    if (ticket.id === current.ticketId) continue;
    const slot = [...(ticket.slots || [])].sort((a, b) => a.slotNo - b.slotNo).find(isPlayable);
    if (slot) {
      return {
        ticketId: ticket.id,
        slotNo: slot.slotNo,
        number: ticket.number,
        label: ticket.label,
        title:
          (slot.pending?.title && slot.pending.title !== "Menyiapkan..." && slot.pending.title) ||
          (slot.title && slot.title !== "Menyiapkan..." && slot.title) ||
          "",
        sameTicket: false,
      };
    }
  }
  return null;
}

function assertNoDanglingTicker(assText, context) {
  assert.ok(!/·\s*\{\\1c[^}]*\}\s*$/m.test(assText), `Dangling bullet without title (${context}): ${assText}`);
  assert.ok(!/Menyiapkan\.\.\./.test(assText), `Raw placeholder 'Menyiapkan...' leaked into dock (${context})`);
}

async function waitFor(fn, timeoutMs = 12_000, intervalMs = 40) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

async function startSimServer({ tmpDir, playerMode = "browser", seedState = null, extraEnv = {} }) {
  const port = await getFreePort();
  const dataDir = path.join(tmpDir, `data-${port}`);
  const cacheDir = path.join(tmpDir, `cache-${port}`);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }
  if (seedState) {
    fs.writeFileSync(path.join(dataDir, "state.json"), JSON.stringify(seedState, null, 2), "utf8");
  }

  const mockYtDlp = createMockYtDlpScript(tmpDir);
  const mockFetch = createMockFetchPreload(tmpDir);
  const stdoutChunks = [];
  const stderrChunks = [];

  const env = {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    KARIST_DATA_DIR: dataDir,
    KARIST_CACHE_DIR: cacheDir,
    KARIST_LOW_MEM: "1",
    KARIST_PLAYER: playerMode,
    YTDLP_PATH: mockYtDlp,
    ...extraEnv,
  };
  if (playerMode === "mpv") {
    env.KARIST_MPV_EXTRA_ARGS = "--ao=null --vo=null";
    env.KARIST_MPV_WINDOWED = "1";
  }

  const child = spawn(process.execPath, ["--import", pathToFileURL(mockFetch).href, SERVER_PATH], {
    cwd: REPO_ROOT,
    env,
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
  });
  child.stdout.on("data", (d) => stdoutChunks.push(d.toString("utf8")));
  child.stderr.on("data", (d) => stderrChunks.push(d.toString("utf8")));

  const baseUrl = `http://127.0.0.1:${port}`;
  await waitFor(async () => {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early (${child.exitCode}): ${stderrChunks.join("")}\n${stdoutChunks.join("")}`);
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
    body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "SimOp" }),
  });
  assert.equal(opLogin.status, 200);
  const opCookie = extractCookie(opLogin);

  const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "SimTV" }),
  });
  assert.equal(dispLogin.status, 200);
  const dispCookie = extractCookie(dispLogin);

  const sseReqs = [];
  const connectSse = (role, cookie, onState) => {
    let buf = "";
    const req = http.get(
      {
        hostname: "127.0.0.1",
        port,
        path: `/api/events?role=${encodeURIComponent(role)}`,
        headers: { Cookie: cookie },
      },
      (res) => {
        if (!onState) {
          res.resume();
          return;
        }
        res.on("data", (chunk) => {
          buf += chunk.toString("utf8");
          let sep;
          while ((sep = buf.indexOf("\n\n")) !== -1) {
            const block = buf.slice(0, sep);
            buf = buf.slice(sep + 2);
            const lines = block.split(/\r?\n/);
            const isNamedEvent = lines.some((l) => l.startsWith("event:"));
            if (isNamedEvent) continue;
            const dataLine = lines.find((l) => l.startsWith("data:"));
            if (!dataLine) continue;
            try {
              onState(JSON.parse(dataLine.slice(5).trim()));
            } catch {
              // Ignore malformed partial JSON frame
            }
          }
        });
      },
    );
    req.on("error", () => {});
    sseReqs.push(req);
    return req;
  };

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
    let json = text;
    try {
      json = JSON.parse(text);
    } catch {
      // Plain text fallback
    }
    return { status: res.status, data: json };
  };

  if (playerMode === "browser") {
    connectSse("display", dispCookie);
    await sleep(120);
    await api("POST", "/api/display/status", { blocked: false, displayId: "sim-tv-1" }, dispCookie);
  } else {
    await waitFor(async () => {
      const s = await api("GET", "/api/state");
      return s.data?.playback?.displayConnected ? true : null;
    }, 10_000, 100);
  }

  const stop = async () => {
    for (const r of sseReqs) r.destroy();
    if (child.exitCode === null) {
      child.kill("SIGTERM");
      await Promise.race([new Promise((resolve) => child.once("exit", resolve)), sleep(3000)]);
      if (child.exitCode === null) {
        child.kill("SIGKILL");
        await Promise.race([new Promise((resolve) => child.once("exit", resolve)), sleep(2000)]);
      }
    }
  };

  return {
    baseUrl,
    opCookie,
    dispCookie,
    api,
    connectSse,
    getStderr: () => stderrChunks.join(""),
    getStdout: () => stdoutChunks.join(""),
    stop,
  };
}

async function runLifecycleSuite(tmpDir) {
  const srv = await startSimServer({ tmpDir, playerMode: "browser" });
  const results = [];

  try {
    await srv.api("POST", "/api/settings", { introMode: "custom", introTableSec: 1, introSongSec: 1 });

    // Scenario 1: Exact user repro (Ticket 1 [2 songs] -> Song 2 while Ticket 2 is deferred/slow 2500ms)
    {
      const tk1 = await srv.api("POST", "/api/tickets", {
        label: "Meja Satu",
        songs: [
          "https://www.youtube.com/watch?v=SIMT1A00001",
          "https://www.youtube.com/watch?v=SIMT1B00002",
        ],
      });
      assert.equal(tk1.status, 201);
      const id1 = tk1.data.ticket.id;

      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.ticketId === id1 && s.data.current.slotNo === 1 ? s.data : null;
      }, 8000, 40);

      // Add Ticket 2 whose stream takes 2500ms to resolve
      const tk2 = await srv.api("POST", "/api/tickets", {
        label: "Meja Dua",
        songs: ["https://www.youtube.com/watch?v=SIMSLW00001"],
      });
      assert.equal(tk2.status, 201);
      const id2 = tk2.data.ticket.id;

      // Verify Ticket 1 Song 2 is next with sameTicket=true and real title
      const stBefore = await srv.api("GET", "/api/state");
      const nextBefore = computeNextUpFromState(stBefore.data);
      assert.equal(nextBefore?.sameTicket, true);
      assert.equal(nextBefore?.title, "Judul SIMT1B00002");
      const dockBefore = buildDockOverlay({
        current: stBefore.data.current,
        playback: stBefore.data.playback,
        nextUp: nextBefore,
      });
      assert.ok(dockBefore.includes("Lagu Berikutnya"), "Expected same-ticket kicker");
      assert.ok(dockBefore.includes("Judul SIMT1B00002"));
      assertNoDanglingTicker(dockBefore, "scenario1-song1");

      // End Song 1 -> Song 2 intro -> Song 2 playing
      const ended = await srv.api("POST", "/api/play/ended", { ticketId: id1, slotNo: 1 });
      assert.equal(ended.status, 200);

      const stSong2 = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.ticketId === id1 && s.data.current.slotNo === 2 ? s.data : null;
      }, 8000, 30);

      const tk2Slot1 = stSong2.queue.find((t) => t.id === id2)?.slots.find((sl) => sl.slotNo === 1);
      assert.equal(tk2Slot1?.title, "Judul SIMSLW00001", "Ticket 2 Slot 1 must already have real title immediately on Song 2 start");
      const nextOnSong2 = computeNextUpFromState(stSong2);
      assert.equal(nextOnSong2?.sameTicket, false);
      assert.equal(nextOnSong2?.title, "Judul SIMSLW00001");
      const dockSong2 = buildDockOverlay({
        current: stSong2.current,
        playback: stSong2.playback,
        nextUp: nextOnSong2,
      });
      assert.ok(dockSong2.includes("Berikutnya"));
      assert.ok(dockSong2.includes("Judul SIMSLW00001"));
      assertNoDanglingTicker(dockSong2, "scenario1-song2");

      // Wait for Ticket 2 Slot 1 to finish loading seamlessly
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const sl = s.data?.queue.find((t) => t.id === id2)?.slots.find((x) => x.slotNo === 1);
        return sl?.status === "ready" ? sl : null;
      }, 8000, 60);

      await srv.api("POST", `/api/tickets/${id1}/void`);
      await srv.api("POST", `/api/tickets/${id2}/void`);
      results.push({ scenario: "1. Multi-song Ticket 1 -> Song 2 ticker title while Ticket 2 loading", ok: true });
    }

    // Scenario 2: Skip during preparing intro (resurrection guard)
    {
      const tk = await srv.api("POST", "/api/tickets", {
        label: "Skip Guard",
        songs: [
          "https://www.youtube.com/watch?v=SIMSKP00001",
          "https://www.youtube.com/watch?v=SIMSKP00002",
        ],
      });
      assert.equal(tk.status, 201);
      const tid = tk.data.ticket.id;

      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.intro?.ticketId === tid && s.data.intro.slotNo === 1 ? s.data : null;
      }, 3000, 20);

      const skipped = await srv.api("POST", `/api/tickets/${tid}/skip`);
      assert.equal(skipped.status, 200);

      // Wait past SIMSKP00001's 1800ms mock resolve
      await sleep(2300);
      const stAfter = await srv.api("GET", "/api/state");
      const allTickets = [...(stAfter.data.queue || []), ...(stAfter.data.history || [])];
      const found = allTickets.find((t) => t.id === tid);
      const slot1 = found?.slots.find((s) => s.slotNo === 1);
      assert.equal(slot1?.status, "skipped", `Slot 1 must stay skipped, got ${slot1?.status}`);

      // Ticket must advance cleanly to Slot 2
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.ticketId === tid && s.data.current.slotNo === 2 ? s.data : null;
      }, 8000, 50);

      await srv.api("POST", `/api/tickets/${tid}/void`);
      results.push({ scenario: "2. Skip mid-intro resurrection guard", ok: true });
    }

    // Scenario 3: Live song replacement (upcoming & currently playing)
    {
      const tk = await srv.api("POST", "/api/tickets", {
        label: "Replace Live",
        songs: [
          "https://www.youtube.com/watch?v=SIMRPL00001",
          "https://www.youtube.com/watch?v=SIMRPL00002",
        ],
      });
      const tid = tk.data.ticket.id;
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.ticketId === tid && s.data.current.slotNo === 1 ? s.data : null;
      }, 8000, 40);

      // Replace upcoming slot 2
      const rep2 = await srv.api("POST", `/api/tickets/${tid}/slots/2/replace`, {
        url: "https://www.youtube.com/watch?v=SIMRPL00003",
      });
      assert.equal(rep2.status, 200);
      const stRep2 = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const sl2 = s.data.queue.find((t) => t.id === tid)?.slots.find((x) => x.slotNo === 2);
        return sl2?.title === "Judul SIMRPL00003" && !sl2.pending ? s.data : null;
      }, 8000, 40);
      const dockRep2 = buildDockOverlay({
        current: stRep2.current,
        playback: stRep2.playback,
        nextUp: computeNextUpFromState(stRep2),
      });
      assert.ok(dockRep2.includes("Judul SIMRPL00003"));
      assertNoDanglingTicker(dockRep2, "scenario3-upcoming");

      // Replace currently playing slot 1
      const rep1 = await srv.api("POST", `/api/tickets/${tid}/slots/1/replace`, {
        url: "https://www.youtube.com/watch?v=SIMRPL00004",
      });
      assert.equal(rep1.status, 200);
      const stRep1 = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.title === "Judul SIMRPL00004" ? s.data : null;
      }, 8000, 40);
      const dockRep1 = buildDockOverlay({
        current: stRep1.current,
        playback: stRep1.playback,
        nextUp: computeNextUpFromState(stRep1),
      });
      assert.ok(dockRep1.includes("Judul SIMRPL00004"));
      assertNoDanglingTicker(dockRep1, "scenario3-current");

      await srv.api("POST", `/api/tickets/${tid}/void`);
      results.push({ scenario: "3. Live song replacement (upcoming & current)", ok: true });
    }

    // Scenario 4: Failed Slot 1 replaced while Slot 2 is playing -> Slot 1 becomes next up
    {
      const tk = await srv.api("POST", "/api/tickets", {
        label: "Retry Slot 1",
        songs: [
          "https://www.youtube.com/watch?v=SIMFL100001",
          "https://www.youtube.com/watch?v=SIMOK200002",
        ],
      });
      const tid = tk.data.ticket.id;

      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.ticketId === tid && s.data.current.slotNo === 2 ? s.data : null;
      }, 8000, 50);

      // Replace failed slot 1 with a working song while slot 2 plays
      const rep = await srv.api("POST", `/api/tickets/${tid}/slots/1/replace`, {
        url: "https://www.youtube.com/watch?v=SIMOK100001",
      });
      assert.equal(rep.status, 200);

      const stNext = await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        const next = computeNextUpFromState(s.data);
        return next?.ticketId === tid && next.slotNo === 1 && next.title === "Judul SIMOK100001" ? s.data : null;
      }, 8000, 40);
      assert.ok(stNext);

      await srv.api("POST", `/api/play/ended`, { ticketId: tid, slotNo: 2 });
      await waitFor(async () => {
        const s = await srv.api("GET", "/api/state");
        return s.data?.current?.ticketId === tid && s.data.current.slotNo === 1 ? s.data : null;
      }, 8000, 40);

      await srv.api("POST", `/api/tickets/${tid}/void`);
      results.push({ scenario: "4. Failed Slot 1 replaced while Slot 2 playing -> plays next", ok: true });
    }

    // Scenario 5: Full Cafe Night Stress Simulation (15 multi-song tickets / 30 slots + continuous SSE invariants)
    {
      const invariantErrors = [];
      const terminalSlots = new Set();
      let sseFramesChecked = 0;

      const checkInvariants = (st) => {
        if (!st) return;
        sseFramesChecked += 1;
        if (st.current && st.intro) {
          invariantErrors.push("Both current and intro active simultaneously");
        }
        if (st.current && (!st.current.title || st.current.title === "Menyiapkan...")) {
          invariantErrors.push(`Current song missing real title: ${JSON.stringify(st.current)}`);
        }
        if (st.current) {
          const next = computeNextUpFromState(st);
          const dock = buildDockOverlay({ current: st.current, playback: st.playback, nextUp: next });
          if (/·\s*\{\\1c[^}]*\}\s*$/m.test(dock)) {
            invariantErrors.push(`Dangling bullet in dock overlay: ${dock}`);
          }
        }
        for (const tk of [...(st.queue || []), ...(st.history || [])]) {
          for (const sl of tk.slots || []) {
            const key = `${tk.id}:${sl.slotNo}`;
            if (sl.status === "skipped" || sl.status === "removed") {
              terminalSlots.add(key);
            } else if (terminalSlots.has(key) && (sl.status === "ready" || sl.status === "playing")) {
              invariantErrors.push(`Terminal slot resurrected: ${key} -> ${sl.status}`);
            }
          }
        }
      };

      const opSse = srv.connectSse("operator", srv.opCookie, checkInvariants);
      const dispSse = srv.connectSse("display", srv.dispCookie, checkInvariants);
      await sleep(100);

      await srv.api("POST", "/api/settings", { introMode: "off" });
      await srv.api("POST", "/api/bgm/tracks", { url: "https://www.youtube.com/watch?v=SIMBGM00001" });

      const ticketIds = [];
      const http500s = [];
      for (let i = 0; i < 15; i += 1) {
        const s1 = `SIMCN${String(i).padStart(2, "0")}A001`;
        const s2 = `SIMCN${String(i).padStart(2, "0")}B002`;
        const r = await srv.api("POST", "/api/tickets", {
          label: `Meja Cafe ${i + 1}`,
          songs: [
            `https://www.youtube.com/watch?v=${s1}`,
            `https://www.youtube.com/watch?v=${s2}`,
          ],
        });
        if (r.status >= 500) http500s.push({ path: "/api/tickets", status: r.status });
        assert.equal(r.status, 201);
        ticketIds.push(r.data.ticket.id);
        if (i === 4 || i === 9) {
          await srv.api("POST", `/api/tickets/${r.data.ticket.id}/move`, { direction: "up" });
        }
        if (i === 6) {
          await srv.api("POST", `/api/tickets/${r.data.ticket.id}/no-show`);
        }
        if (i === 11) {
          await srv.api("POST", `/api/tickets/${r.data.ticket.id}/void`);
        }
        if (i === 3) {
          await srv.api("POST", `/api/tickets/${r.data.ticket.id}/slots/2/replace`, {
            url: "https://www.youtube.com/watch?v=SIMCNR00003",
          });
        }
        if (i === 7) {
          await srv.api("POST", "/api/play/volume", { volume: 68, muted: false });
        }
      }

      // Drive every remaining song to completion until queue drains cleanly to idle
      const drainStart = Date.now();
      let maxStateLatency = 0;
      let actions = 0;
      while (Date.now() - drainStart < 25_000) {
        const t0 = Date.now();
        const st = await srv.api("GET", "/api/state");
        const lat = Date.now() - t0;
        if (lat > maxStateLatency) maxStateLatency = lat;
        checkInvariants(st.data);

        if (!st.data.current && !st.data.intro && (st.data.queue || []).length === 0) {
          break;
        }
        if (st.data.current) {
          actions += 1;
          const cur = st.data.current;
          const r =
            actions % 4 === 0
              ? await srv.api("POST", `/api/tickets/${cur.ticketId}/skip`)
              : await srv.api("POST", "/api/play/ended", {
                  ticketId: cur.ticketId,
                  slotNo: cur.slotNo,
                });
          if (r.status >= 500) http500s.push({ path: "drain", status: r.status });
        }
        await sleep(60);
      }

      const finalState = await srv.api("GET", "/api/state");
      opSse.destroy();
      dispSse.destroy();

      assert.equal(http500s.length, 0, `HTTP 500s: ${JSON.stringify(http500s)}`);
      assert.equal(invariantErrors.length, 0, `SSE Invariants violated: ${invariantErrors.slice(0, 5).join(" | ")}`);
      assert.equal(finalState.data.current, null, "Expected idle current=null after drain");
      assert.equal(finalState.data.intro, null, "Expected idle intro=null after drain");
      assert.equal((finalState.data.queue || []).length, 0, "Expected empty queue after drain");
      assert.ok(maxStateLatency < 100, `Expected /api/state < 100ms, got ${maxStateLatency}ms`);

      const stderr = srv.getStderr();
      assert.ok(!/uncaughtException|unhandledRejection/i.test(stderr), `Server fatal stderr:\n${stderr}`);

      results.push({
        scenario: "5. Full Cafe Night Stress Sim (15 tickets / 30 slots)",
        ok: true,
        sseFramesChecked,
        drainActions: actions,
        maxStateLatency,
        http500s: 0,
      });
    }
  } finally {
    await srv.stop();
  }

  return results;
}

async function runRestartHydrationScenario(tmpDir) {
  const seedState = {
    session: { id: "sim_restart", startedAt: new Date().toISOString(), nextNumber: 2, archivedDone: 0 },
    settings: { introMode: "off", volume: 80, muted: false },
    bgm: { enabled: false, volume: 35, activeIndex: 0, position: 0, seekId: 0, transitionSeq: 0, tracks: [] },
    tableCycles: {},
    tickets: [
      {
        id: "tk_restart1",
        number: 1,
        queueOrder: 1,
        label: "Meja Restart",
        recapCycle: 1,
        status: "waiting",
        createdAt: new Date().toISOString(),
        slots: [
          {
            id: "sl_restart1",
            slotNo: 1,
            videoId: "SIMRST00001",
            url: "https://www.youtube.com/watch?v=SIMRST00001",
            title: "Menyiapkan...",
            duration: 0,
            thumbnail: "",
            file: null,
            status: "preparing",
            streamDeferred: true,
            error: null,
            pending: null,
          },
        ],
      },
    ],
    events: [],
    current: null,
    intro: null,
  };

  const srv = await startSimServer({ tmpDir, playerMode: "browser", seedState });
  try {
    const hydrated = await waitFor(async () => {
      const s = await srv.api("GET", "/api/state");
      const tk = s.data?.queue?.find((t) => t.id === "tk_restart1");
      const sl = tk?.slots?.find((x) => x.slotNo === 1);
      return sl?.title === "Judul SIMRST00001" ? sl : null;
    }, 5000, 60);
    assert.equal(hydrated.title, "Judul SIMRST00001");
    return { scenario: "6. Server restart hydration of 'Menyiapkan...' slot", ok: true };
  } finally {
    await srv.stop();
  }
}

async function runRealMpvScenario(tmpDir) {
  const found = findMpvBinary(path.join(REPO_ROOT, "tools"), path.join(REPO_ROOT, "data"));
  if (!found?.exe) {
    return { scenario: "7. Real mpv.exe multi-song transition", ok: true, skipped: "mpv not found" };
  }
  const srv = await startSimServer({ tmpDir, playerMode: "mpv" });
  try {
    await srv.api("POST", "/api/settings", { introMode: "custom", introTableSec: 1, introSongSec: 1 });
    const tk1 = await srv.api("POST", "/api/tickets", {
      label: "MPV Meja 1",
      songs: [
        "https://www.youtube.com/watch?v=SIMMPV00001",
        "https://www.youtube.com/watch?v=SIMMPV00002",
      ],
    });
    const tk2 = await srv.api("POST", "/api/tickets", {
      label: "MPV Meja 2",
      songs: ["https://www.youtube.com/watch?v=SIMMPV00003"],
    });
    const id1 = tk1.data.ticket.id;
    const id2 = tk2.data.ticket.id;

    await waitFor(async () => {
      const s = await srv.api("GET", "/api/state");
      return s.data?.current?.ticketId === id1 && s.data.current.slotNo === 1 ? s.data : null;
    }, 8000, 50);

    // Trigger Song 1 -> Song 2 transition inside real mpv mode
    const endRes = await srv.api("POST", "/api/play/ended", { ticketId: id1, slotNo: 1 });
    if (endRes.data?.ignored) {
      await srv.api("POST", `/api/tickets/${id1}/skip`);
    }
    const st2 = await waitFor(async () => {
      const s = await srv.api("GET", "/api/state");
      return s.data?.current?.ticketId === id1 && s.data.current.slotNo === 2 ? s.data : null;
    }, 8000, 50);

    const next = computeNextUpFromState(st2);
    assert.equal(next?.ticketId, id2);
    assert.equal(next?.title, "Judul SIMMPV00003", "Expected real title for Ticket 2 immediately on Song 2 in mpv mode");

    await srv.api("POST", `/api/tickets/${id1}/void`);
    await srv.api("POST", `/api/tickets/${id2}/void`);

    const stderr = srv.getStderr();
    assert.ok(!/uncaughtException|unhandledRejection/i.test(stderr), `mpv server fatal stderr:\n${stderr}`);
    return { scenario: "7. Real mpv.exe multi-song transition", ok: true };
  } finally {
    await srv.stop();
  }
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-sim-"));
  try {
    const res1 = await runLifecycleSuite(tmpDir);
    const res2 = await runRestartHydrationScenario(tmpDir);
    const res3 = await runRealMpvScenario(tmpDir);
    const all = [...res1, res2, res3];
    for (const r of all) {
      console.log(`PASS ${r.scenario} :: ${JSON.stringify(r)}`);
    }
    console.log(`\nALL ${all.length} LIFECYCLE STRESS SIMULATIONS PASSED.`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error("FAIL:", err);
  process.exit(1);
});
