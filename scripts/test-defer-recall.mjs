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
  const scriptPath = path.join(tmpDir, "dr-yt-dlp.mjs");
  const code = `
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "DFRVID00001";
const isDownload = args.includes("-o");
const isDumpJson = args.includes("--dump-single-json");
const wantsPrint = args.includes("--print");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (isDownload) {
    process.stderr.write("ERROR: Unexpected download in test for " + videoId + "\\n");
    process.exit(1);
  }
  if (isDumpJson) {
    await sleep(30);
    process.stdout.write(JSON.stringify({
      id: videoId,
      title: "Lagu " + videoId,
      duration: 200,
      thumbnail: "https://i.ytimg.com/vi/" + videoId + "/hqdefault.jpg",
    }) + "\\n");
    return;
  }
  await sleep(40);
  const url = "https://mock.googlevideo.test/hls/" + videoId + ".m3u8";
  if (wantsPrint) {
    process.stdout.write("m3u8_native\\t" + url + "\\n");
  } else {
    process.stdout.write(url + "\\n");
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
  const preloadPath = path.join(tmpDir, "dr-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(DFR[A-Za-z0-9_-]{8})/);
  if (m) {
    const id = m[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      playerConfig: { audioConfig: { loudnessDb: 0.5 } },
      videoDetails: {
        videoId: id,
        title: "Judul " + id,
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
`;
  fs.writeFileSync(preloadPath, code, "utf8");
  return preloadPath;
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

async function startTestServer(tmpDir) {
  const port = await getFreePort();
  const dataDir = path.join(tmpDir, `data-${port}`);
  const cacheDir = path.join(tmpDir, `cache-${port}`);
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  if (fs.existsSync(LIVE_LICENSE_PATH)) {
    fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));
  }

  const mockYtDlp = createMockYtDlpScript(tmpDir);
  const mockFetch = createMockFetchPreload(tmpDir);
  const stdoutChunks = [];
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
    body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "TestOp" }),
  });
  assert.equal(opLogin.status, 200);
  const opCookie = extractCookie(opLogin);

  const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "TestTV" }),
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

  const opReq = async (method, urlPath, body) => {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        Cookie: opCookie,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  const dispReq = async (method, urlPath, body) => {
    const res = await fetch(`${baseUrl}${urlPath}`, {
      method,
      headers: {
        Cookie: dispCookie,
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data };
  };

  // Mark display ready (unblocked)
  await dispReq("POST", "/api/display/status", { blocked: false, displayId: "test-tv" });
  const getState = async () => (await opReq("GET", "/api/state")).data;
  const createTicket = async (label, song1, song2 = "") => {
    const r = await opReq("POST", "/api/tickets", {
      label,
      songs: song2 ? [song1, song2] : [song1],
    });
    assert.equal(r.status, 201, `Create ticket ${label} failed: ${JSON.stringify(r)}`);
    return r.data.ticket;
  };
  const endCurrent = async (state) => {
    const cur = state.current;
    assert.ok(cur, "Expected active current song to end");
    const r = await dispReq("POST", "/api/play/ended", {
      ticketId: cur.ticketId,
      slotNo: cur.slotNo,
      startedAt: cur.startedAt,
    });
    assert.equal(r.status, 200);
    assert.ok(!r.data.ignored, `play/ended was ignored: ${JSON.stringify(r.data)}`);
  };

  const close = async () => {
    try { sseReq.destroy(); } catch {}
    if (child.exitCode === null) {
      child.kill();
      await new Promise((r) => child.once("exit", r));
    }
  };

  return { opReq, dispReq, getState, createTicket, endCurrent, close };
}

function queueIds(state) {
  return state.queue.map((t) => t.id);
}

function assertSequentialOrders(state, label) {
  const orders = state.queue.map((t) => t.queueOrder);
  const unique = new Set(orders);
  assert.equal(unique.size, orders.length, `Duplicate queueOrder (${label}): ${JSON.stringify(orders)}`);
  for (let i = 1; i < orders.length; i += 1) {
    assert.ok(orders[i] > orders[i - 1], `Non-increasing queueOrder (${label}): ${JSON.stringify(orders)}`);
  }
}

async function runTests() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-defer-recall-"));
  const srv = await startTestServer(tmpDir);
  let passed = 0;

  try {
    // Configure predictable intro mode so intro countdown stays active during assertions
    const settingsRes = await srv.opReq("POST", "/api/settings", {
      introMode: "custom",
      introTableSec: 12,
      introSongSec: 6,
    });
    assert.equal(settingsRes.status, 200, `Failed to update settings: ${JSON.stringify(settingsRes)}`);

    // Test 5 (early, clean single-ticket queue): defer when no replacement exists -> 409
    const solo = await srv.createTicket("Meja Solo", "https://www.youtube.com/watch?v=DFRVID00001");
    await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === solo.id && s.queue[0]?.slots[0]?.status === "ready";
    });
    const soloDefer = await srv.opReq("POST", `/api/tickets/${solo.id}/defer`, {});
    assert.equal(soloDefer.status, 409, `Expected 409 when solo ticket deferred, got ${soloDefer.status}`);
    let st = await srv.getState();
    assert.equal(st.queue[0].id, solo.id);
    assert.equal(st.queue[0].deferredCount, 0);
    passed += 1;
    console.log("[PASS] 1. Defer without replacement returns 409 and leaves ticket intact");

    // Clean solo ticket to prepare T1, T2, T3
    await srv.opReq("POST", `/api/tickets/${solo.id}/void`, {});
    await waitFor(async () => (await srv.getState()).queue.length === 0);

    // Create T1, T2, T3
    const t1 = await srv.createTicket("Meja 1", "https://www.youtube.com/watch?v=DFRVID00011");
    const t2 = await srv.createTicket("Meja 2", "https://www.youtube.com/watch?v=DFRVID00012");
    const t3 = await srv.createTicket("Meja 3", "https://www.youtube.com/watch?v=DFRVID00013");

    await waitFor(async () => {
      const s = await srv.getState();
      const rt1 = s.queue.find((t) => t.id === t1.id);
      const rt2 = s.queue.find((t) => t.id === t2.id);
      return (
        s.intro?.ticketId === t1.id &&
        s.queue.length === 3 &&
        rt1?.slots[0]?.status === "ready" &&
        rt2?.slots[0]?.status === "ready"
      );
    });

    // Test 2: Defer during intro -> [T2, T1, T3], T1 slot stays ready
    const deferIntro = await srv.opReq("POST", `/api/tickets/${t1.id}/defer`, {});
    assert.equal(deferIntro.status, 200, JSON.stringify(deferIntro));
    assert.equal(deferIntro.data.replacementNumber, t2.number);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === t2.id ? s : null;
    });
    assert.deepEqual(queueIds(st), [t2.id, t1.id, t3.id]);
    assertSequentialOrders(st, "defer-intro");
    const t1AfterDefer = st.queue.find((t) => t.id === t1.id);
    assert.equal(t1AfterDefer.status, "waiting");
    assert.equal(t1AfterDefer.slots[0].status, "ready");
    assert.equal(t1AfterDefer.deferredCount, 1);
    assert.equal(t1AfterDefer.deferredBehindTicketId, t2.id);
    assert.equal(t1AfterDefer.deferredBehindNumber, t2.number);
    passed += 1;
    console.log("[PASS] 2. Defer during intro moves T1 right below T2 without losing song");

    // Test 3: Recall during T2's intro -> instant safe undo, [T1, T2, T3]
    const recallIntro = await srv.opReq("POST", `/api/tickets/${t1.id}/recall`, { forceInterrupt: false });
    assert.equal(recallIntro.status, 200, JSON.stringify(recallIntro));
    assert.equal(recallIntro.data.mode, "stage");
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === t1.id ? s : null;
    });
    assert.deepEqual(queueIds(st), [t1.id, t2.id, t3.id]);
    assertSequentialOrders(st, "recall-intro");
    const t2AfterUndo = st.queue.find((t) => t.id === t2.id);
    assert.equal(t2AfterUndo.status, "waiting");
    assert.equal(t2AfterUndo.slots[0].status, "ready");
    const t1AfterUndo = st.queue.find((t) => t.id === t1.id);
    assert.equal(t1AfterUndo.deferredBehindTicketId, null);
    passed += 1;
    console.log("[PASS] 3. Recall during replacement intro cleanly swaps T1 back to stage");

    // Test 4: Defer during active playing (state.current)
    const startRes = await srv.opReq("POST", "/api/play/start-now", {});
    assert.equal(startRes.status, 200);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.current?.ticketId === t1.id ? s : null;
    });
    const deferPlaying = await srv.opReq("POST", `/api/tickets/${t1.id}/defer`, {});
    assert.equal(deferPlaying.status, 200, JSON.stringify(deferPlaying));
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === t2.id ? s : null;
    });
    assert.deepEqual(queueIds(st), [t2.id, t1.id, t3.id]);
    const t1Parked = st.queue.find((t) => t.id === t1.id);
    assert.equal(t1Parked.status, "waiting");
    assert.equal(t1Parked.slots[0].status, "ready");
    assert.equal(t1Parked.slots[0].error, null);
    assert.equal(t1Parked.deferredCount, 2);
    passed += 1;
    console.log("[PASS] 4. Defer during active playing parks T1 song back to ready without loss");

    // Start T2 singing, move T1 behind T3 to test recall forceInterrupt=false & forceInterrupt=true
    await srv.opReq("POST", "/api/play/start-now", {});
    await waitFor(async () => (await srv.getState()).current?.ticketId === t2.id);
    await srv.opReq("POST", `/api/tickets/${t1.id}/move`, { direction: "down" });
    st = await srv.getState();
    assert.deepEqual(queueIds(st), [t2.id, t3.id, t1.id]);

    // Test 5: Recall during active playing with forceInterrupt: false -> [T2, T1, T3]
    const recallNext = await srv.opReq("POST", `/api/tickets/${t1.id}/recall`, { forceInterrupt: false });
    assert.equal(recallNext.status, 200, JSON.stringify(recallNext));
    assert.equal(recallNext.data.mode, "next");
    st = await srv.getState();
    assert.equal(st.current.ticketId, t2.id);
    assert.deepEqual(queueIds(st), [t2.id, t1.id, t3.id]);
    assertSequentialOrders(st, "recall-next");

    // Now forceInterrupt: true -> parks T2 back to ready, puts T1 on stage, [T1, T2, T3]
    const recallForce = await srv.opReq("POST", `/api/tickets/${t1.id}/recall`, { forceInterrupt: true });
    assert.equal(recallForce.status, 200, JSON.stringify(recallForce));
    assert.equal(recallForce.data.mode, "stage");
    assert.equal(recallForce.data.parkedNumber, t2.number);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === t1.id ? s : null;
    });
    assert.deepEqual(queueIds(st), [t1.id, t2.id, t3.id]);
    assertSequentialOrders(st, "recall-force");
    assert.equal(st.queue.find((t) => t.id === t2.id).slots[0].status, "ready");
    // Finish T1 and verify T2 plays completely intact!
    await srv.opReq("POST", "/api/play/start-now", {});
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.current?.ticketId === t1.id ? s : null;
    });
    await srv.endCurrent(st);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === t2.id ? s : null;
    });
    assert.equal(st.queue.find((t) => t.id === t2.id).slots[0].status, "ready");
    passed += 1;
    console.log("[PASS] 5. Recall during playing supports next-up & forceInterrupt with zero song loss");

    // Test 6: Repeated defer across distinct tickets keeps clean sequential queueOrder
    const deferT2 = await srv.opReq("POST", `/api/tickets/${t2.id}/defer`, {});
    assert.equal(deferT2.status, 200);
    assert.equal(deferT2.data.replacementNumber, t3.number);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === t3.id ? s : null;
    });
    assert.deepEqual(queueIds(st), [t3.id, t2.id]);
    assertSequentialOrders(st, "repeated-defer");
    await srv.opReq("POST", "/api/play/start-now", {});
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.current?.ticketId === t3.id ? s : null;
    });
    await srv.endCurrent(st);
    await waitFor(async () => (await srv.getState()).intro?.ticketId === t2.id);
    await srv.opReq("POST", `/api/tickets/${t2.id}/void`, {});
    await waitFor(async () => (await srv.getState()).queue.length === 0);
    passed += 1;
    console.log("[PASS] 6. Repeated defer maintains sequential queueOrder with zero collisions");

    // Test 7: Multi-song ticket defer (Song 1 already played, Song 2 on stage)
    const multi = await srv.createTicket(
      "Meja Multi",
      "https://www.youtube.com/watch?v=DFRVID00021",
      "https://www.youtube.com/watch?v=DFRVID00022",
    );
    const bystander = await srv.createTicket("Meja B", "https://www.youtube.com/watch?v=DFRVID00023");
    await waitFor(async () => {
      const s = await srv.getState();
      const m = s.queue.find((t) => t.id === multi.id);
      return (
        s.intro?.ticketId === multi.id &&
        s.queue.length === 2 &&
        m?.slots[0]?.status === "ready"
      );
    });
    await srv.opReq("POST", "/api/play/start-now", {});
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.current?.ticketId === multi.id && s.current?.slotNo === 1 ? s : null;
    });
    await srv.endCurrent(st);
    st = await waitFor(async () => {
      const s = await srv.getState();
      const m = s.queue.find((t) => t.id === multi.id);
      return (
        s.intro?.ticketId === multi.id &&
        s.intro?.slotNo === 2 &&
        m?.slots[1]?.status === "ready"
          ? s
          : null
      );
    });
    const deferMulti = await srv.opReq("POST", `/api/tickets/${multi.id}/defer`, {});
    assert.equal(deferMulti.status, 200);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === bystander.id ? s : null;
    });
    const multiView = st.queue.find((t) => t.id === multi.id);
    assert.equal(multiView.slots[0].status, "played", "Song 1 must remain played");
    assert.equal(multiView.slots[1].status, "ready", "Song 2 must stay ready");
    // Recall multi and verify Song 2 (NOT Song 1) goes to intro
    await srv.opReq("POST", `/api/tickets/${multi.id}/recall`, { forceInterrupt: false });
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === multi.id ? s : null;
    });
    assert.equal(st.intro.slotNo, 2, "Expected Song 2 to play after deferring Song 2");
    await srv.opReq("POST", `/api/tickets/${multi.id}/void`, {});
    await srv.opReq("POST", `/api/tickets/${bystander.id}/void`, {});
    await waitFor(async () => (await srv.getState()).queue.length === 0);
    passed += 1;
    console.log("[PASS] 7. Multi-song defer preserves Song 1 as played and replays Song 2");

    // Test 8: Accidental skip & no-show restore
    // 8A. Accidental skip on 1-song ticket -> restore brings it back to stage
    const skip1 = await srv.createTicket("Meja Skip1", "https://www.youtube.com/watch?v=DFRVID00031");
    await waitFor(async () => (await srv.getState()).intro?.ticketId === skip1.id);
    const skipRes = await srv.opReq("POST", `/api/tickets/${skip1.id}/skip`, {});
    assert.equal(skipRes.status, 200);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.history.find((t) => t.id === skip1.id) ? s : null;
    });
    assert.equal(st.history.find((t) => t.id === skip1.id).status, "done");
    assert.equal(st.history.find((t) => t.id === skip1.id).slots[0].status, "skipped");
    const restoreSkip1 = await srv.opReq("POST", `/api/tickets/${skip1.id}/restore`, {});
    assert.equal(restoreSkip1.status, 200, JSON.stringify(restoreSkip1));
    assert.equal(restoreSkip1.data.mode, "stage");
    st = await waitFor(async () => {
      const s = await srv.getState();
      const rt = s.queue.find((t) => t.id === skip1.id);
      return s.intro?.ticketId === skip1.id && rt?.slots[0]?.status === "ready" ? s : null;
    });
    const restoredSkip1 = st.queue.find((t) => t.id === skip1.id);
    assert.equal(restoredSkip1.finishedAt, null);
    assert.equal(restoredSkip1.slots[0].status, "ready");
    await srv.opReq("POST", `/api/tickets/${skip1.id}/void`, {});
    await waitFor(async () => (await srv.getState()).queue.length === 0);

    // 8B. Accidental no-show on 2-song ticket -> restores BOTH skipped slots cleanly
    const ns = await srv.createTicket(
      "Meja NoShow",
      "https://www.youtube.com/watch?v=DFRVID00032",
      "https://www.youtube.com/watch?v=DFRVID00033",
    );
    await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === ns.id && s.queue[0]?.slots.every((sl) => sl.status === "ready");
    });
    const nsRes = await srv.opReq("POST", `/api/tickets/${ns.id}/no-show`, {});
    assert.equal(nsRes.status, 200);
    st = await srv.getState();
    assert.equal(st.history.find((t) => t.id === ns.id).status, "no_show");
    const restoreNs = await srv.opReq("POST", `/api/tickets/${ns.id}/restore`, {});
    assert.equal(restoreNs.status, 200, JSON.stringify(restoreNs));
    assert.deepEqual(restoreNs.data.restoredSlots, [1, 2]);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === ns.id ? s : null;
    });
    const restoredNs = st.queue.find((t) => t.id === ns.id);
    assert.equal(restoredNs.number, ns.number, "Ticket number must be preserved on restore");
    assert.equal(restoredNs.slots[0].status, "ready");
    assert.ok(["ready", "preparing"].includes(restoredNs.slots[1].status));

    // 8C. Partial skip (skip Song 1 while Song 2 stays active), restore only slot 1
    const skipSlot1 = await srv.opReq("POST", `/api/tickets/${ns.id}/skip`, {});
    assert.equal(skipSlot1.status, 200);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === ns.id && s.intro?.slotNo === 2 ? s : null;
    });
    assert.equal(st.queue.find((t) => t.id === ns.id).slots[0].status, "skipped");
    const restoreSlot1 = await srv.opReq("POST", `/api/tickets/${ns.id}/restore`, { slotNo: 1 });
    assert.equal(restoreSlot1.status, 200, JSON.stringify(restoreSlot1));
    assert.deepEqual(restoreSlot1.data.restoredSlots, [1]);
    st = await waitFor(async () => {
      const s = await srv.getState();
      return s.intro?.ticketId === ns.id && s.intro?.slotNo === 1 ? s : null;
    });
    const afterPartial = st.queue.find((t) => t.id === ns.id);
    assert.equal(afterPartial.slots[0].status, "ready");
    assert.ok(["ready", "preparing"].includes(afterPartial.slots[1].status));

    passed += 1;
    console.log("[PASS] 8. Restore recovers accidental skip, no-show (both slots), and partial slot skip");

    console.log(`\nALL DEFER/RECALL/RESTORE TESTS PASSED (${passed}/8)`);
  } finally {
    await srv.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error("[FAIL]", err);
  process.exit(1);
});
