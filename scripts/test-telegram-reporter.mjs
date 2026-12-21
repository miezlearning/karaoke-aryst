import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createTelegramReporter } from "../telegram-reporter.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REPORTER_PATH = path.join(ROOT, "telegram-reporter.js");

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });
}

async function startMockServer() {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const body = await readBody(req);
    requests.push({
      method: req.method,
      url: req.url,
      headers: req.headers,
      body,
    });
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, result: {} }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address();
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    requests,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

function runNode(args, env = {}) {
  return spawnSync(process.execPath, args, {
    cwd: ROOT,
    env: { ...process.env, ...env },
    encoding: "utf8",
    timeout: 20_000,
  });
}

function runNodeAsync(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, args, {
      cwd: ROOT,
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`Timed out running ${args.join(" ")}`));
    }, 20_000);
    child.stdout.on("data", (d) => { stdout += d.toString("utf8"); });
    child.stderr.on("data", (d) => { stderr += d.toString("utf8"); });
    child.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    child.once("exit", (code) => {
      clearTimeout(timer);
      resolve({ status: code, stdout, stderr });
    });
  });
}

async function runTests() {
  const mock = await startMockServer();
  const tempRoot = makeTempDir("karist-tg-test-");
  const prevEnv = {
    KARIST_DATA_DIR: process.env.KARIST_DATA_DIR,
    KARIST_TELEGRAM_BOT_TOKEN: process.env.KARIST_TELEGRAM_BOT_TOKEN,
    KARIST_TELEGRAM_CHAT_ID: process.env.KARIST_TELEGRAM_CHAT_ID,
    KARIST_TELEGRAM_RELAY_URL: process.env.KARIST_TELEGRAM_RELAY_URL,
    KARIST_TELEGRAM_RELAY_SECRET: process.env.KARIST_TELEGRAM_RELAY_SECRET,
    KARIST_TELEGRAM_API_BASE: process.env.KARIST_TELEGRAM_API_BASE,
  };

  try {
    // 1. Real V8 Heap OOM end-to-end test
    {
      const dataDir = path.join(tempRoot, "oom");
      const crashDir = path.join(dataDir, "crash-reports");
      const logsDir = path.join(dataDir, "logs");
      fs.mkdirSync(crashDir, { recursive: true });
      fs.mkdirSync(logsDir, { recursive: true });

      fs.writeFileSync(
        path.join(logsDir, "session.json"),
        JSON.stringify({ pid: 99999, startedAt: new Date().toISOString(), cleanExit: false, outlet: "Ruang VIP" }),
      );
      fs.writeFileSync(
        path.join(logsDir, "heartbeat.json"),
        JSON.stringify({
          at: new Date().toISOString(),
          heapUsedMB: 29.5,
          heapLimitMB: 32,
          heapPct: 92,
          freeMB: 220,
          snapshot: { hlsCacheMB: 18.2, sseClients: 3, activeYtDlpProcs: 1, playerMode: "mpv" },
        }),
      );
      fs.writeFileSync(
        path.join(logsDir, "karist.log"),
        "2026-12-21T10:00:00.000Z [event] queue.add\n2026-12-21T10:00:05.000Z [pre-oom] heap tinggi\n",
      );

      const oomScript = path.join(dataDir, "oom-child.js");
      fs.writeFileSync(
        oomScript,
        "const a = []; while (true) { a.push(new Array(100000).fill(1)); }",
      );
      const oomRun = runNode([
        "--max-old-space-size=32",
        "--report-on-fatalerror",
        `--report-directory=${crashDir}`,
        oomScript,
      ]);
      assert.equal(oomRun.status, 134, `Expected exit 134 on OOM, got ${oomRun.status}`);

      mock.requests.length = 0;
      const post = await runNodeAsync([REPORTER_PATH, "--post-crash", "134"], {
        KARIST_DATA_DIR: dataDir,
        KARIST_TELEGRAM_BOT_TOKEN: "123456:TESTTOKEN_SECRET_XYZ",
        KARIST_TELEGRAM_CHAT_ID: "987654",
        KARIST_TELEGRAM_API_BASE: mock.baseUrl,
        KARIST_TELEGRAM_RELAY_URL: "",
      });
      assert.equal(post.status, 0, `--post-crash failed: ${post.stderr}`);

      const msgReq = mock.requests.find((r) => r.url.endsWith("/sendMessage"));
      const docReq = mock.requests.find((r) => r.url.endsWith("/sendDocument"));
      assert.ok(msgReq, "Expected sendMessage request");
      assert.ok(docReq, "Expected sendDocument request");
      const msgJson = JSON.parse(msgReq.body);
      assert.equal(msgJson.chat_id, "987654");
      assert.match(msgJson.text, /OOM/);
      assert.match(msgJson.text, /Heap:/);
      assert.match(msgJson.text, /heap tinggi/);
      assert.ok(!msgJson.text.includes("TESTTOKEN_SECRET_XYZ"), "Bot token leaked in sendMessage");

      const remaining = fs.readdirSync(crashDir).filter((f) => f.endsWith(".json"));
      const archived = fs.readdirSync(path.join(crashDir, "archive")).filter((f) => f.endsWith(".json"));
      assert.equal(remaining.length, 0, "Crash report should be moved out of root");
      assert.equal(archived.length, 1, "Crash report should be archived");
      console.log("PASS 1: Real V8 OOM -> sendMessage + sendDocument + archive");
    }

    // 2. No false positive on normal / Ctrl+C exits
    {
      const dataDir = path.join(tempRoot, "clean");
      fs.mkdirSync(path.join(dataDir, "crash-reports"), { recursive: true });
      fs.mkdirSync(path.join(dataDir, "logs"), { recursive: true });
      fs.writeFileSync(
        path.join(dataDir, "logs", "session.json"),
        JSON.stringify({ cleanExit: true }),
      );

      mock.requests.length = 0;
      for (const code of ["0", "3221225786"]) {
        const res = await runNodeAsync([REPORTER_PATH, "--post-crash", code], {
          KARIST_DATA_DIR: dataDir,
          KARIST_TELEGRAM_BOT_TOKEN: "123456:TESTTOKEN_CLEAN",
          KARIST_TELEGRAM_CHAT_ID: "987654",
          KARIST_TELEGRAM_API_BASE: mock.baseUrl,
          KARIST_TELEGRAM_RELAY_URL: "",
        });
        assert.equal(res.status, 0);
      }
      assert.equal(mock.requests.length, 0, "Clean/Ctrl+C exit must not trigger Telegram alert");
      console.log("PASS 2: Clean & Ctrl+C exit -> 0 alerts");
    }

    // 3. Offline queue, hard file cap, and replay on next startup
    {
      const dataDir = path.join(tempRoot, "offline");
      const deadServer = http.createServer();
      await new Promise((resolve) => deadServer.listen(0, "127.0.0.1", resolve));
      const deadPort = deadServer.address().port;
      await new Promise((resolve) => deadServer.close(resolve));

      process.env.KARIST_DATA_DIR = dataDir;
      process.env.KARIST_TELEGRAM_BOT_TOKEN = "123456:OFFLINETOKEN";
      process.env.KARIST_TELEGRAM_CHAT_ID = "111222";
      process.env.KARIST_TELEGRAM_RELAY_URL = "";
      process.env.KARIST_TELEGRAM_API_BASE = `http://127.0.0.1:${deadPort}`;

      const offlineReporter = createTelegramReporter({ dataDir });
      for (let i = 0; i < 12; i += 1) {
        offlineReporter.reportError("offline.err", new Error(`Offline unique error alpha-${i}`));
      }
      // Wait briefly for queue attempts to fail into pending/
      await new Promise((resolve) => setTimeout(resolve, 600));
      offlineReporter.stop();

      const pendingDir = path.join(dataDir, "logs", "pending");
      const pendingFiles = fs.existsSync(pendingDir)
        ? fs.readdirSync(pendingDir).filter((f) => f.endsWith(".json"))
        : [];
      assert.ok(pendingFiles.length > 0, "Expected offline errors queued to pending/");
      assert.ok(pendingFiles.length <= 10, `Expected <= 10 pending files, got ${pendingFiles.length}`);

      // Replay pending files against live mock server
      mock.requests.length = 0;
      process.env.KARIST_TELEGRAM_API_BASE = mock.baseUrl;
      const onlineReporter = createTelegramReporter({ dataDir });
      await onlineReporter.flushStartupPending();
      onlineReporter.stop();

      const remainingPending = fs.readdirSync(pendingDir).filter((f) => f.endsWith(".json"));
      assert.equal(remainingPending.length, 0, "All pending alerts should be flushed and deleted");
      assert.equal(mock.requests.length, pendingFiles.length, "Every pending alert should be delivered");
      console.log(`PASS 3: Offline queue capped (${pendingFiles.length} <= 10) & replayed cleanly`);
    }

    // 4. Memory-leak & disk-cap & secret scrubbing stress test
    {
      const dataDir = path.join(tempRoot, "stress");
      const fakeBotToken = "999888:SUPER_SECRET_BOT_TOKEN_ABC";
      const fakeNativeToken = "NATIVE_INTERNAL_TOKEN_ZZZ";
      process.env.KARIST_DATA_DIR = dataDir;
      process.env.KARIST_TELEGRAM_BOT_TOKEN = fakeBotToken;
      process.env.KARIST_TELEGRAM_CHAT_ID = "555666";
      process.env.KARIST_TELEGRAM_RELAY_URL = "";
      process.env.KARIST_TELEGRAM_API_BASE = mock.baseUrl;
      mock.requests.length = 0;

      const stressReporter = createTelegramReporter({
        dataDir,
        secretScrubs: () => [fakeNativeToken],
      });

      for (let i = 0; i < 5000; i += 1) {
        stressReporter.appendLog(
          "stress",
          `row=${i} bot${fakeBotToken} karist_sid=secret123 ${fakeNativeToken} ${"x".repeat(200)}`,
        );
        stressReporter.reportError(
          "stress.err",
          new Error(`Unique failure bucket-${i % 1000} sid karist_sid=secret123 ${fakeNativeToken} ${fakeBotToken}`),
        );
      }

      const stats = stressReporter.getDebugStats();
      assert.ok(stats.fingerprints <= 32, `Expected fingerprints <= 32, got ${stats.fingerprints}`);
      assert.ok(stats.queueLength <= 5, `Expected queueLength <= 5, got ${stats.queueLength}`);

      // Wait for in-flight mock requests to settle
      await new Promise((resolve) => setTimeout(resolve, 400));
      stressReporter.stop();

      const logsDir = path.join(dataDir, "logs");
      let totalLogBytes = 0;
      for (const name of ["karist.log", "karist.prev.log"]) {
        const p = path.join(logsDir, name);
        if (fs.existsSync(p)) {
          totalLogBytes += fs.statSync(p).size;
          const content = fs.readFileSync(p, "utf8");
          assert.ok(!content.includes(fakeBotToken), "botToken leaked in log file");
          assert.ok(!content.includes(fakeNativeToken), "native token leaked in log file");
          assert.ok(!content.includes("secret123"), "karist_sid leaked in log file");
        }
      }
      assert.ok(totalLogBytes <= 600 * 1024, `Total log size exceeded cap: ${totalLogBytes}`);
      assert.ok(mock.requests.length > 0, "Expected at least one alert sent");
      for (const req of mock.requests) {
        assert.ok(!req.body.includes(fakeBotToken), "botToken leaked in HTTP body");
        assert.ok(!req.body.includes(fakeNativeToken), "native token leaked in HTTP body");
        assert.ok(!req.body.includes("secret123"), "karist_sid leaked in HTTP body");
      }
      console.log(
        `PASS 4: Stress test bounded (fingerprints=${stats.fingerprints}, queue=${stats.queueLength}, logBytes=${totalLogBytes}, secrets scrubbed)`,
      );
    }

    // 5. Relay URL mode test
    {
      const dataDir = path.join(tempRoot, "relay");
      fs.mkdirSync(path.join(dataDir, "logs"), { recursive: true });
      mock.requests.length = 0;
      const relayUrl = `${mock.baseUrl}/relay-hook`;
      const res = await runNodeAsync([REPORTER_PATH, "--test"], {
        KARIST_DATA_DIR: dataDir,
        KARIST_TELEGRAM_BOT_TOKEN: "",
        KARIST_TELEGRAM_CHAT_ID: "",
        KARIST_TELEGRAM_RELAY_URL: relayUrl,
        KARIST_TELEGRAM_RELAY_SECRET: "relay-top-secret",
        KARIST_TELEGRAM_LABEL: "Outlet Uji",
      });
      assert.equal(res.status, 0, `Relay --test failed: ${res.stderr}`);
      assert.equal(mock.requests.length, 1);
      const req = mock.requests[0];
      assert.equal(req.url, "/relay-hook");
      assert.equal(req.headers["x-karist-secret"], "relay-top-secret");
      const payload = JSON.parse(req.body);
      assert.equal(payload.source, "karist");
      assert.equal(payload.kind, "test");
      assert.equal(payload.label, "Outlet Uji");
      assert.match(payload.text, /Uji Notifikasi Telegram Berhasil/);
      console.log("PASS 5: Relay URL mode + X-Karist-Secret header verified");
    }

    console.log("\nALL TESTS PASSED");
  } finally {
    for (const [k, v] of Object.entries(prevEnv)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    await mock.close();
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
