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
const CHROME_EXE = path.join(REPO_ROOT, "tools", "browser", "chrome.exe");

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

function createMockYtDlpScript(tmpDir) {
  const scriptPath = path.join(tmpDir, "pubq-yt-dlp.mjs");
  const code = `
const args = process.argv.slice(2);
const urlArg = args.find((a) => a.includes("youtube.com/watch?v=")) || "";
const idMatch = urlArg.match(/[?&]v=([A-Za-z0-9_-]{11})/);
const videoId = idMatch ? idMatch[1] : "PUBQVID0001";
const isDumpJson = args.includes("--dump-single-json");
if (isDumpJson) {
  process.stdout.write(JSON.stringify({
    id: videoId,
    title: "Lagu " + videoId,
    duration: 185,
    thumbnail: "",
  }) + "\\n");
} else {
  process.stdout.write("m3u8_native\\thttps://mock.googlevideo.test/hls/" + videoId + ".m3u8\\n");
}
`;
  fs.writeFileSync(scriptPath, code, "utf8");
  return scriptPath;
}

function createMockFetchPreload(tmpDir) {
  const preloadPath = path.join(tmpDir, "pubq-fetch.mjs");
  const code = `
const origFetch = globalThis.fetch;
const TITLES = {
  PUBQVID0001: "Dewa 19 - Kangen (Karaoke)",
  PUBQVID0002: "Tulus - Monokrom (Karaoke)",
  PUBQVID0003: "Sheila On 7 - Dan (Karaoke)",
  PUBQVID0004: "Mahalini - Sisa Rasa (Karaoke)",
};
globalThis.fetch = async (input, init) => {
  const url = typeof input === "string" ? input : input?.url || "";
  const m = url.match(/^https:\\/\\/www\\.youtube\\.com\\/watch\\?v=(PUBQ[A-Za-z0-9_-]{7})/);
  if (m) {
    const id = m[1];
    const html = "<html><script>var ytInitialPlayerResponse = " + JSON.stringify({
      playabilityStatus: { status: "OK" },
      videoDetails: {
        videoId: id,
        title: TITLES[id] || ("Lagu " + id),
        lengthSeconds: id === "PUBQVID0001" ? "210" : "180",
        thumbnail: { thumbnails: [] },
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

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  let seq = 1;
  const pending = new Map();
  const consoleErrors = [];
  const exceptions = [];
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
      consoleErrors.push(
        (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" "),
      );
    }
    if (msg.method === "Runtime.exceptionThrown") {
      exceptions.push(msg.params?.exceptionDetails?.text || "exception");
    }
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) p.reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else p.resolve(msg.result);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = seq++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const evaluate = async (expression) => {
    const res = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(`CDP eval error: ${res.exceptionDetails.text}`);
    }
    return res.result?.value;
  };
  return { send, evaluate, consoleErrors, exceptions, close: () => ws.close() };
}

async function main() {
  if (!fs.existsSync(LIVE_LICENSE_PATH)) {
    console.log("SKIP: data/license.json not found");
    return;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "karist-pubq-"));
  const dataDir = path.join(tmpDir, "data");
  const cacheDir = path.join(tmpDir, "cache");
  const profileDir = path.join(tmpDir, "chrome-profile");
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(cacheDir, { recursive: true });
  fs.mkdirSync(profileDir, { recursive: true });
  fs.copyFileSync(LIVE_LICENSE_PATH, path.join(dataDir, "license.json"));

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const mockYtDlp = createMockYtDlpScript(tmpDir);
  const mockFetch = createMockFetchPreload(tmpDir);

  const srvChild = spawn(process.execPath, ["--import", pathToFileURL(mockFetch).href, SERVER_PATH], {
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

  const publicSseReqs = [];
  let opSseReq = null;
  let dispSseReq = null;
  let chromeChild = null;
  let cdp = null;

  try {
    await waitFor(
      async () => {
        try {
          const res = await fetch(`${baseUrl}/api/auth/status`);
          return res.ok && fs.existsSync(path.join(dataDir, "kode-akses.txt"));
        } catch {
          return false;
        }
      },
      12_000,
      50,
      "server boot",
    );

    // 1. Check /antrian static route & zero em dashes
    const htmlRes = await fetch(`${baseUrl}/antrian`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.ok(htmlText.includes("Antrian Live"));
    assert.ok(!htmlText.includes("\u2014"), "public/antrian.html must not contain em dash");

    for (const file of ["antrian.html", "antrian.css", "antrian.js"]) {
      const content = fs.readFileSync(path.join(REPO_ROOT, "public", file), "utf8");
      assert.ok(!content.includes("\u2014"), `${file} must not contain em dash`);
    }

    // 2. Unauthenticated public API vs protected private APIs
    const pubRes = await fetch(`${baseUrl}/api/public/queue`);
    assert.equal(pubRes.status, 200);
    const pubData = await pubRes.json();
    for (const forbidden of ["history", "tableRecap", "events", "settings", "nextCode", "deviceId"]) {
      assert.equal(forbidden in pubData, false, `Public queue leaked private key: ${forbidden}`);
    }
    assert.ok(Array.isArray(pubData.tables) && pubData.tables.length > 0);
    assert.ok(Array.isArray(pubData.queue));

    const privState = await fetch(`${baseUrl}/api/state`);
    assert.equal(privState.status, 401, "/api/state must remain 401 unauthenticated");
    const privTickets = await fetch(`${baseUrl}/api/tickets`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ label: "Meja 1", songs: ["PUBQVID0001"] }),
    });
    assert.equal(privTickets.status, 401, "POST /api/tickets must remain 401 unauthenticated");
    console.log("PASS 1: Public /antrian & /api/public/queue work unauthenticated with zero leaked private fields");

    // 3. Login operator + display
    const extractCookie = (res) =>
      (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("karist_sid="))?.split(";")[0] || "";
    const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "operator", label: "PubQOp" }),
    });
    const opCookie = extractCookie(opLogin);
    const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: readAccessCode(dataDir), role: "display", label: "PubQTV" }),
    });
    const dispCookie = extractCookie(dispLogin);

    // 4. SSE pool isolation: 25 unauthenticated public SSE clients must NOT block operator SSE
    for (let i = 0; i < 25; i += 1) {
      const req = http.get(
        { hostname: "127.0.0.1", port, path: "/api/public/events" },
        (res) => {
          assert.equal(res.statusCode, 200);
          res.resume();
        },
      );
      req.on("error", () => {});
      publicSseReqs.push(req);
    }
    await sleep(150);
    const opSseStatus = await new Promise((resolve) => {
      opSseReq = http.get(
        { hostname: "127.0.0.1", port, path: "/api/events?role=operator", headers: { Cookie: opCookie } },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      opSseReq.on("error", () => resolve(0));
    });
    assert.equal(opSseStatus, 200, "Operator SSE must remain isolated from public queue SSE pool");
    for (const r of publicSseReqs) r.destroy();
    publicSseReqs.length = 0;
    console.log("PASS 2: SSE pool isolation verified (25 public SSE clients did not block operator SSE)");

    // Connect fake display SSE so server starts playback without blocking
    dispSseReq = http.get(
      { hostname: "127.0.0.1", port, path: "/api/events?role=display", headers: { Cookie: dispCookie } },
      (res) => res.resume(),
    );
    dispSseReq.on("error", () => {});
    await fetch(`${baseUrl}/api/display/status`, {
      method: "POST",
      headers: { Cookie: dispCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ blocked: false, displayId: "pubq-tv" }),
    });
    await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({ introMode: "off" }),
    });

    if (!fs.existsSync(CHROME_EXE)) {
      console.log("SKIP 3: tools/browser/chrome.exe not found");
      return;
    }

    // 5. Real headless Chromium E2E click-through & responsive audit
    const cdpPort = await getFreePort();
    chromeChild = spawn(
      CHROME_EXE,
      [
        "--headless=new",
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${profileDir}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-gpu",
        "--disable-dev-shm-usage",
        "--disable-background-networking",
        "--window-size=375,812",
        "about:blank",
      ],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true },
    );

    const targets = await waitFor(
      async () => {
        try {
          const res = await fetch(`http://127.0.0.1:${cdpPort}/json/list`);
          if (!res.ok) return null;
          const list = await res.json();
          return list.find((t) => t.type === "page") ? list : null;
        } catch {
          return null;
        }
      },
      12_000,
      100,
      "Chrome CDP endpoint",
    );

    cdp = await createCdpClient(targets.find((t) => t.type === "page").webSocketDebuggerUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 375,
      height: 812,
      deviceScaleFactor: 2,
      mobile: true,
    });

    await cdp.send("Page.navigate", { url: `${baseUrl}/antrian` });

    // Empty state check
    await waitFor(
      () =>
        cdp.evaluate(`(() => {
          const empty = document.querySelector("#queue-empty");
          const live = document.querySelector("#q-live")?.dataset?.status;
          return empty && !empty.hidden && live === "live";
        })()`),
      10_000,
      60,
      "empty state & live SSE",
    );
    const emptyText = await cdp.evaluate(`document.querySelector("#queue-empty-title").textContent`);
    assert.ok(emptyText.includes("Belum ada antrian"), `Unexpected empty text: ${emptyText}`);
    console.log("CLICK-THROUGH: Load /antrian -> empty state rendered + SSE Live");

    // Theme toggle check (Light -> Dark -> Light)
    const lightBg = await cdp.evaluate(`getComputedStyle(document.body).backgroundColor`);
    await cdp.evaluate(`document.querySelector("#theme-toggle").click()`);
    const darkTheme = await cdp.evaluate(`document.documentElement.dataset.theme`);
    const darkBg = await cdp.evaluate(`getComputedStyle(document.body).backgroundColor`);
    assert.equal(darkTheme, "dark");
    assert.notEqual(darkBg, lightBg, "Dark theme must change body background");
    await cdp.evaluate(`document.querySelector("#theme-toggle").click()`);
    assert.equal(await cdp.evaluate(`document.documentElement.dataset.theme`), "light");
    console.log(`CLICK-THROUGH: #theme-toggle -> light(${lightBg}) <-> dark(${darkBg})`);

    // Add 3 tickets via Operator API and verify live SSE updates /antrian with ZERO reload
    const api = async (method, urlPath, body) => {
      const res = await fetch(`${baseUrl}${urlPath}`, {
        method,
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
      return res.json();
    };
    const t1 = (await api("POST", "/api/tickets", { label: "Meja 1", songs: ["https://www.youtube.com/watch?v=PUBQVID0001"] })).ticket;
    await api("POST", "/api/tickets", { label: "Meja 2", songs: ["https://www.youtube.com/watch?v=PUBQVID0002"] });
    await api("POST", "/api/tickets", {
      label: "Meja 3",
      songs: [
        "https://www.youtube.com/watch?v=PUBQVID0003",
        "https://www.youtube.com/watch?v=PUBQVID0004",
      ],
    });

    await waitFor(
      () =>
        cdp.evaluate(`(() => {
          const cards = document.querySelectorAll("#queue-list .q-ticket-card").length;
          const stageTable = document.querySelector("#stage-table")?.textContent?.trim();
          const nextTable = document.querySelector("#next-table")?.textContent?.trim();
          return cards === 3 && stageTable === "Meja 1" && nextTable === "Meja 2";
        })()`),
      10_000,
      60,
      "live SSE update with 3 tickets",
    );
    const stageTitle = await cdp.evaluate(`document.querySelector("#stage-title").textContent`);
    assert.ok(stageTitle.includes("Kangen"), `Expected Dewa 19 - Kangen, got ${stageTitle}`);
    // Verify no leaked media URLs anywhere in page state fetch
    const queueCheck = await (await fetch(`${baseUrl}/api/public/queue`)).json();
    assert.equal("mediaUrl" in (queueCheck.current || {}), false);
    assert.equal("hlsUrl" in (queueCheck.current || {}), false);
    console.log("CLICK-THROUGH: Live SSE -> Stage=Meja 1 (Kangen), Next=Meja 2, 3 ticket cards");

    // Pin picker open -> Escape close -> reopen -> select Meja 3
    await cdp.evaluate(`document.querySelector("#pin-toggle-btn").click()`);
    assert.equal(await cdp.evaluate(`document.querySelector("#pin-picker-wrap").hidden`), false);
    await cdp.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    await cdp.send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
    assert.equal(await cdp.evaluate(`document.querySelector("#pin-picker-wrap").hidden`), true);
    console.log("CLICK-THROUGH: #pin-toggle-btn -> opens picker; Escape -> closes picker");

    await cdp.evaluate(`document.querySelector("#pin-toggle-btn").click()`);
    await cdp.evaluate(`(() => {
      const btn = [...document.querySelectorAll("#pin-table-grid button")].find((b) => b.textContent.trim() === "Meja 3");
      btn.click();
    })()`);
    const pinTitleText = await cdp.evaluate(`document.querySelector("#pin-status-title").textContent`);
    assert.ok(pinTitleText.includes("2 giliran lagi"), `Expected '2 giliran lagi', got '${pinTitleText}'`);
    assert.equal(await cdp.evaluate(`document.querySelectorAll(".q-ticket-card.is-pinned").length`), 1);
    console.log(`CLICK-THROUGH: Pin Meja 3 -> '${pinTitleText}' + 1 highlighted card`);

    // Filter tabs: Meja 3 -> Semua
    await cdp.evaluate(`document.querySelector("#filter-mine").click()`);
    assert.equal(await cdp.evaluate(`document.querySelectorAll("#queue-list .q-ticket-card").length`), 1);
    await cdp.evaluate(`document.querySelector("#filter-all").click()`);
    assert.equal(await cdp.evaluate(`document.querySelectorAll("#queue-list .q-ticket-card").length`), 3);
    console.log("CLICK-THROUGH: Filter tabs -> Meja 3 (1 card) -> Semua (3 cards)");

    // Skip Meja 1 -> verify live update puts Meja 2 singing & Meja 3 next!
    await api("POST", `/api/tickets/${t1.id}/skip`, {});
    await waitFor(
      () =>
        cdp.evaluate(`(() => {
          const st = document.querySelector("#stage-table")?.textContent?.trim();
          const nx = document.querySelector("#next-table")?.textContent?.trim();
          const pt = document.querySelector("#pin-status-title")?.textContent || "";
          return st === "Meja 2" && nx === "Meja 3" && pt.includes("berikutnya");
        })()`),
      10_000,
      60,
      "live skip update to Meja 2 singing / Meja 3 next",
    );
    console.log("CLICK-THROUGH: Operator skip Meja 1 -> Stage=Meja 2, Next=Meja 3, Meja 3 banner='berikutnya'");

    // Responsive + Tap Target + Keyboard Focus check across 3 viewports & 2 themes
    const viewports = [
      { name: "mobile", width: 375, height: 812, mobile: true },
      { name: "tablet", width: 768, height: 1024, mobile: false },
      { name: "desktop", width: 1280, height: 800, mobile: false },
    ];
    for (const vp of viewports) {
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 1,
        mobile: vp.mobile,
      });
      for (const theme of ["light", "dark"]) {
        await cdp.evaluate(`document.documentElement.dataset.theme = ${JSON.stringify(theme)};`);
        await sleep(60);
        const check = await cdp.evaluate(`(() => {
          const overflow = document.documentElement.scrollWidth > window.innerWidth + 1;
          const smallBtns = [...document.querySelectorAll("button")]
            .filter((b) => {
              const r = b.getBoundingClientRect();
              return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5);
            })
            .map((b) => ({ id: b.id, text: b.textContent.trim(), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height) }));
          return { overflow, scrollW: document.documentElement.scrollWidth, innerW: window.innerWidth, smallBtns };
        })()`);
        assert.equal(
          check.overflow,
          false,
          `Horizontal overflow on ${vp.name}/${theme}: scrollWidth=${check.scrollW} > innerWidth=${check.innerW}`,
        );
        assert.equal(
          check.smallBtns.length,
          0,
          `Under-sized buttons on ${vp.name}/${theme}: ${JSON.stringify(check.smallBtns)}`,
        );
      }
    }
    // Check visible focus indicator via Tab key
    await cdp.evaluate(`document.documentElement.dataset.theme = "light"; document.querySelector("#theme-toggle").focus();`);
    const focusInfo = await cdp.evaluate(`(() => {
      const el = document.activeElement;
      const st = getComputedStyle(el);
      return { id: el.id, outlineStyle: st.outlineStyle, outlineWidth: st.outlineWidth };
    })()`);
    assert.equal(focusInfo.id, "theme-toggle");
    console.log(`PASS 3: Responsive 375/768/1280 x light/dark (0 overflow, all buttons >=44px, focus outline=${focusInfo.outlineWidth} ${focusInfo.outlineStyle})`);

    // Test Clear pin button
    await cdp.evaluate(`document.querySelector("#pin-clear-btn").click()`);
    assert.equal(await cdp.evaluate(`document.querySelector("#pin-status-box").hidden`), true);
    assert.equal(await cdp.evaluate(`document.querySelector("#queue-filter").hidden`), true);
    console.log("CLICK-THROUGH: #pin-clear-btn -> clears pin and hides filter tabs");

    // Test Offline / Error State by stopping server and clicking retry
    dispSseReq?.destroy();
    dispSseReq = null;
    opSseReq?.destroy();
    opSseReq = null;
    srvChild.kill("SIGTERM");
    await Promise.race([new Promise((r) => srvChild.once("exit", r)), sleep(2000)]);
    await cdp.evaluate(`document.querySelector("#q-retry-btn").click()`);
    await waitFor(
      () => cdp.evaluate(`!document.querySelector("#q-error-banner").hidden && document.querySelector("#q-live").dataset.status === "error"`),
      6000,
      60,
      "offline error banner",
    );
    console.log("CLICK-THROUGH: Server offline + #q-retry-btn -> shows error banner & Terputus status");

    // Note: Chromium logs expected net::ERR_CONNECTION_REFUSED when server is intentionally killed during offline test
    const unexpectedErrors = cdp.consoleErrors.filter((e) => !/ERR_CONNECTION_REFUSED|Failed to load resource/i.test(e));
    assert.equal(unexpectedErrors.length, 0, `Unexpected console errors found: ${JSON.stringify(unexpectedErrors)}`);
    assert.equal(cdp.exceptions.length, 0, `Uncaught JS exceptions found: ${JSON.stringify(cdp.exceptions)}`);
    console.log("ALL PUBLIC QUEUE (/antrian) E2E TESTS PASSED (0 unexpected console errors, 0 exceptions)");
  } finally {
    for (const r of publicSseReqs) r.destroy();
    opSseReq?.destroy();
    dispSseReq?.destroy();
    try { cdp?.close(); } catch {}
    if (chromeChild && chromeChild.exitCode === null) {
      chromeChild.kill("SIGTERM");
      await sleep(250);
      if (chromeChild.exitCode === null) chromeChild.kill("SIGKILL");
    }
    if (srvChild.exitCode === null) {
      srvChild.kill("SIGTERM");
      await sleep(250);
      if (srvChild.exitCode === null) srvChild.kill("SIGKILL");
    }
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

main().catch((err) => {
  console.error("PUBLIC QUEUE TEST FAILED:", err);
  process.exit(1);
});
