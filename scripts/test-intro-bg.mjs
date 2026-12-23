import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { buildIntroOverlay, buildIdleOverlay } from "../native-osd.js";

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

async function waitFor(fn, timeoutMs = 10_000, intervalMs = 50) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for condition`);
}

function testIntroOverlayUnit() {
  const baseIntro = {
    ticketId: "tk_test",
    slotNo: 1,
    number: 4,
    label: "Meja 3",
    title: "Tulus - Monokrom",
    totalSec: 8,
    endsAt: Date.now() + 8000,
  };

  const plain = buildIntroOverlay(baseIntro);
  assert.ok(plain.includes("\\1a&H00&"), "Default intro overlay must be opaque");
  assert.ok(!plain.includes("\u2014"), "No em dash allowed in intro overlay");

  const expectedAlphas = {
    light: "6B",
    medium: "47",
    dark: "29",
  };
  for (const [dim, alpha] of Object.entries(expectedAlphas)) {
    const newTicket = buildIntroOverlay(baseIntro, { hasBg: true, dim });
    assert.ok(
      newTicket.includes(`\\1a&H${alpha}&`),
      `New-ticket intro overlay dim=${dim} expected alpha ${alpha}`,
    );
    assert.ok(!newTicket.includes("\u2014"), "No em dash allowed");

    const sameTicket = buildIntroOverlay(
      { ...baseIntro, sameTicket: true },
      { hasBg: true, dim },
    );
    assert.ok(
      sameTicket.includes(`\\1a&H${alpha}&`),
      `Same-ticket intro overlay dim=${dim} expected alpha ${alpha}`,
    );
    assert.ok(!sameTicket.includes("\u2014"), "No em dash allowed");
  }

  // Exact numeric opacity overrides (50..88%)
  const opacityCases = [
    [50, "80"],
    [58, "6B"],
    [72, "47"],
    [84, "29"],
    [88, "1F"],
  ];
  for (const [opacity, expectedHex] of opacityCases) {
    const ass = buildIntroOverlay(baseIntro, { hasBg: true, opacity });
    assert.ok(
      ass.includes(`\\1a&H${expectedHex}&`),
      `Intro overlay opacity=${opacity} expected alpha ${expectedHex}`,
    );
  }

  console.log("[PASS] 1. buildIntroOverlay() unit checks (dim + numeric opacity)");
}

function testIdleOverlayUnit() {
  const plain = buildIdleOverlay({ queueCount: 0 });
  assert.ok(plain.includes("\\1a&H00&"), "Default idle overlay without bg must be opaque");
  assert.ok(!plain.includes("\u2014"), "No em dash allowed in idle overlay");

  const expectedAlphas = { light: "6B", medium: "47", dark: "29" };
  for (const [dim, alpha] of Object.entries(expectedAlphas)) {
    const ass = buildIdleOverlay({ queueCount: 2, hasBg: true, dim });
    assert.ok(ass.includes(`\\1a&H${alpha}&`), `Idle overlay dim=${dim} expected alpha ${alpha}`);
    assert.ok(!ass.includes("\u2014"), "No em dash allowed in idle overlay");
  }

  for (const [opacity, expectedHex] of [[50, "80"], [88, "1F"]]) {
    const ass = buildIdleOverlay({ queueCount: 1, hasBg: true, opacity });
    assert.ok(ass.includes(`\\1a&H${expectedHex}&`), `Idle overlay opacity=${opacity} expected alpha ${expectedHex}`);
  }
  console.log("[PASS] 1b. buildIdleOverlay() unit checks (dim + numeric opacity)");
}

function makeMinimalPng() {
  // Valid 1x1 PNG
  return Buffer.from(
    "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c63f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082",
    "hex",
  );
}

function makeMinimalMp4Header() {
  // Minimal MP4 ftyp header (32 bytes)
  const buf = Buffer.alloc(32, 0);
  buf.writeUInt32BE(24, 0);
  buf.write("ftypisom", 4, "ascii");
  buf.writeUInt32BE(0x200, 12);
  buf.write("isomiso2", 16, "ascii");
  buf.writeUInt32BE(8, 24);
  buf.write("free", 28, "ascii");
  return buf;
}

function extractCookie(response) {
  const raw = response.headers.get("set-cookie") || "";
  const match = raw.match(/karist_sid=[^;]+/);
  return match ? match[0] : "";
}

async function runHttpTests() {
  if (!fs.existsSync(LIVE_LICENSE_PATH)) {
    console.log("[SKIP] data/license.json not present, skipping HTTP integration checks");
    return;
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "karist-intro-bg-"));
  const tmpData = path.join(tmpRoot, "data");
  const tmpCache = path.join(tmpRoot, "cache");
  fs.mkdirSync(tmpData, { recursive: true });
  fs.mkdirSync(tmpCache, { recursive: true });
  fs.copyFileSync(LIVE_LICENSE_PATH, path.join(tmpData, "license.json"));

  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  const proc = spawn(process.execPath, [SERVER_PATH], {
    cwd: REPO_ROOT,
    env: {
      ...process.env,
      PORT: String(port),
      KARIST_DATA_DIR: tmpData,
      KARIST_CACHE_DIR: tmpCache,
      KARIST_PLAYER: "browser",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  let stderrBuf = "";
  proc.stderr.on("data", (d) => {
    stderrBuf += d.toString();
  });

  try {
    await waitFor(async () => {
      try {
        const res = await fetch(`${baseUrl}/api/auth/status`);
        return res.ok;
      } catch {
        return false;
      }
    });

    // Unauthenticated requests must be rejected
    const unauthGet = await fetch(`${baseUrl}/media/intro-bg`);
    assert.equal(unauthGet.status, 401, "Unauthenticated GET /media/intro-bg must return 401");

    const unauthPost = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      body: makeMinimalPng(),
    });
    assert.equal(unauthPost.status, 401, "Unauthenticated POST /api/settings/intro-bg must return 401");
    console.log("[PASS] 2. Unauthenticated intro-bg endpoints return 401");

    // Operator login
    const opCode = readAccessCode(tmpData);
    const opLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: opCode, role: "operator" }),
    });
    assert.equal(opLogin.status, 200, `Operator login failed: ${opLogin.status}`);
    const opCookie = extractCookie(opLogin);
    assert.ok(opCookie, "Operator cookie missing");

    // Display login using rotated code
    const dispCode = readAccessCode(tmpData);
    const dispLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: dispCode, role: "display" }),
    });
    assert.equal(dispLogin.status, 200, `Display login failed: ${dispLogin.status}`);
    const dispCookie = extractCookie(dispLogin);
    assert.ok(dispCookie, "Display cookie missing");

    // Empty body rejected
    const emptyRes = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "image/png" },
      body: Buffer.alloc(0),
    });
    assert.equal(emptyRes.status, 400, "Empty upload must return 400");

    // Fake .jpg containing SVG rejected
    const fakeSvgRes = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      headers: {
        Cookie: opCookie,
        "Content-Type": "image/jpeg",
        "X-File-Name": encodeURIComponent("evil.jpg"),
      },
      body: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"),
    });
    assert.equal(fakeSvgRes.status, 400, "SVG disguised as JPG must return 400");
    console.log("[PASS] 3. Empty and disguised SVG uploads rejected with 400");

    // Valid PNG upload
    const pngBuf = makeMinimalPng();
    const pngRes = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      headers: {
        Cookie: opCookie,
        "Content-Type": "image/png",
        "X-File-Name": encodeURIComponent("latar-panggung.png"),
      },
      body: pngBuf,
    });
    assert.equal(pngRes.status, 200, `PNG upload failed: ${pngRes.status}`);
    const pngJson = await pngRes.json();
    assert.equal(pngJson.settings.introBgMode, "custom");
    assert.equal(pngJson.settings.introBgCustom.kind, "image");
    assert.equal(pngJson.settings.introBgCustom.name, "latar-panggung.png");

    // Served cleanly to both operator and display with nosniff
    for (const [role, cookie] of [["operator", opCookie], ["display", dispCookie]]) {
      const mediaRes = await fetch(`${baseUrl}/media/intro-bg`, { headers: { Cookie: cookie } });
      assert.equal(mediaRes.status, 200, `${role} GET /media/intro-bg failed`);
      assert.equal(mediaRes.headers.get("content-type"), "image/png");
      assert.equal(mediaRes.headers.get("x-content-type-options"), "nosniff");
      const bytes = Buffer.from(await mediaRes.arrayBuffer());
      assert.deepEqual(bytes, pngBuf, `${role} received corrupted PNG bytes`);
    }
    const afterPngFiles = fs.readdirSync(tmpData).filter((n) => n.startsWith("intro-bg-"));
    assert.equal(afterPngFiles.length, 1, "Expected exactly 1 intro-bg file after PNG upload");
    console.log("[PASS] 4. PNG upload stored and served with nosniff to operator & display");

    // Wait briefly so timestamp filename differs
    await sleep(20);

    // Replace with valid MP4 header
    const mp4Buf = makeMinimalMp4Header();
    const mp4Res = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      headers: {
        Cookie: opCookie,
        "Content-Type": "video/mp4",
        "X-File-Name": encodeURIComponent("loop.mp4"),
      },
      body: mp4Buf,
    });
    assert.equal(mp4Res.status, 200, `MP4 upload failed: ${mp4Res.status}`);
    const mp4Json = await mp4Res.json();
    assert.equal(mp4Json.settings.introBgCustom.kind, "video");

    // Old PNG file must be cleaned up
    const afterMp4Files = fs.readdirSync(tmpData).filter((n) => n.startsWith("intro-bg-"));
    assert.equal(afterMp4Files.length, 1, `Expected old PNG cleaned up, got: ${afterMp4Files.join(", ")}`);
    assert.ok(afterMp4Files[0].endsWith(".mp4"), "Remaining file should be .mp4");

    // Range request returns 206 video/mp4
    const rangeRes = await fetch(`${baseUrl}/media/intro-bg`, {
      headers: { Cookie: dispCookie, Range: "bytes=0-15" },
    });
    assert.equal(rangeRes.status, 206, "Video range request must return 206");
    assert.equal(rangeRes.headers.get("content-type"), "video/mp4");
    assert.equal(rangeRes.headers.get("x-content-type-options"), "nosniff");
    const rangeBytes = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(rangeBytes.length, 16);
    console.log("[PASS] 5. MP4 replacement cleans old file and supports Range 206");

    // Switch modes and scrim levels via POST /api/settings
    for (const mode of ["stage", "thumbnail", "default", "custom"]) {
      const sRes = await fetch(`${baseUrl}/api/settings`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ introBgMode: mode }),
      });
      assert.equal(sRes.status, 200);
      const sJson = await sRes.json();
      assert.equal(sJson.settings.introBgMode, mode);
    }
    for (const dim of ["light", "medium", "dark"]) {
      const dRes = await fetch(`${baseUrl}/api/settings`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ introBgDim: dim }),
      });
      assert.equal(dRes.status, 200);
      const dJson = await dRes.json();
      assert.equal(dJson.settings.introBgDim, dim);
    }
    const expectedOp = { light: 58, medium: 72, dark: 84 };
    for (const [dim, op] of Object.entries(expectedOp)) {
      const dRes = await fetch(`${baseUrl}/api/settings`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ introBgDim: dim }),
      });
      const dJson = await dRes.json();
      assert.equal(dJson.settings.introBgOpacity, op, `dim=${dim} should sync opacity=${op}`);
    }
    console.log("[PASS] 6. POST /api/settings updates introBgMode and introBgDim");

    // Framing & effect clamping
    const clampLowRes = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        introBgFit: "contain",
        introBgZoom: 0.5,
        introBgPanX: -250,
        introBgPanY: -180,
        introBgBlur: -5,
        introBgOpacity: 20,
      }),
    });
    assert.equal(clampLowRes.status, 200);
    const clampLow = (await clampLowRes.json()).settings;
    assert.equal(clampLow.introBgFit, "contain");
    assert.equal(clampLow.introBgZoom, 1);
    assert.equal(clampLow.introBgPanX, -100);
    assert.equal(clampLow.introBgPanY, -100);
    assert.equal(clampLow.introBgBlur, 0);
    assert.equal(clampLow.introBgOpacity, 50);
    assert.equal(clampLow.introBgDim, "light");

    const clampHighRes = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        introBgFit: "invalid-fit",
        introBgZoom: 5,
        introBgPanX: 300,
        introBgPanY: 145.67,
        introBgBlur: 99,
        introBgOpacity: 95,
      }),
    });
    assert.equal(clampHighRes.status, 200);
    const clampHigh = (await clampHighRes.json()).settings;
    assert.equal(clampHigh.introBgFit, "contain", "Invalid fit must be ignored");
    assert.equal(clampHigh.introBgZoom, 2.5);
    assert.equal(clampHigh.introBgPanX, 100);
    assert.equal(clampHigh.introBgPanY, 100);
    assert.equal(clampHigh.introBgBlur, 20);
    assert.equal(clampHigh.introBgOpacity, 88);
    assert.equal(clampHigh.introBgDim, "dark");

    // Normal framing values
    const frameRes = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        introBgFit: "cover",
        introBgZoom: 1.45,
        introBgPanX: 12.34,
        introBgPanY: -8.76,
        introBgBlur: 6,
        introBgOpacity: 72,
      }),
    });
    const framed = (await frameRes.json()).settings;
    assert.equal(framed.introBgZoom, 1.45);
    assert.equal(framed.introBgPanX, 12.3);
    assert.equal(framed.introBgPanY, -8.8);
    assert.equal(framed.introBgBlur, 6);
    assert.equal(framed.introBgDim, "medium");

    // Re-upload resets framing defaults cleanly
    await sleep(20);
    const reupRes = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      headers: {
        Cookie: opCookie,
        "Content-Type": "image/png",
        "X-File-Name": encodeURIComponent("baru.png"),
      },
      body: makeMinimalPng(),
    });
    assert.equal(reupRes.status, 200);
    const reup = (await reupRes.json()).settings;
    assert.equal(reup.introBgFit, "cover");
    assert.equal(reup.introBgZoom, 1);
    assert.equal(reup.introBgPanX, 0);
    assert.equal(reup.introBgPanY, 0);
    assert.equal(reup.introBgBlur, 0);
    console.log("[PASS] 6b. Framing/effect clamping and re-upload reset verified");

    // Delete custom background
    const delRes = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "DELETE",
      headers: { Cookie: opCookie },
    });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.settings.introBgCustom, null);
    assert.equal(delJson.settings.introBgMode, "default");
    const afterDelFiles = fs.readdirSync(tmpData).filter((n) => n.startsWith("intro-bg-"));
    assert.equal(afterDelFiles.length, 0, "Expected custom file removed on DELETE");

    const goneRes = await fetch(`${baseUrl}/media/intro-bg`, { headers: { Cookie: opCookie } });
    assert.equal(goneRes.status, 404, "GET /media/intro-bg must return 404 after DELETE");
    console.log("[PASS] 7. DELETE /api/settings/intro-bg clears file, resets mode, returns 404");

    // --- Idle Background tests & isolation from intro-bg ---
    // Unauth 401 checks
    const idleUnauthPost = await fetch(`${baseUrl}/api/settings/idle-bg`, { method: "POST", body: makeMinimalPng() });
    assert.equal(idleUnauthPost.status, 401);
    const idleUnauthDel = await fetch(`${baseUrl}/api/settings/idle-bg`, { method: "DELETE" });
    assert.equal(idleUnauthDel.status, 401);
    const idleUnauthGet = await fetch(`${baseUrl}/media/idle-bg`);
    assert.equal(idleUnauthGet.status, 401);

    // Invalid SVG disguised as jpg -> 400
    const idleSvgRes = await fetch(`${baseUrl}/api/settings/idle-bg`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "image/jpeg", "X-File-Name": "fake.jpg" },
      body: Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'></svg>"),
    });
    assert.equal(idleSvgRes.status, 400);

    // Upload an intro-bg PNG first so we can verify idle-bg upload/delete never touches it
    const introKeepRes = await fetch(`${baseUrl}/api/settings/intro-bg`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "image/png", "X-File-Name": "keep-intro.png" },
      body: makeMinimalPng(),
    });
    assert.equal(introKeepRes.status, 200);
    const introBefore = fs.readdirSync(tmpData).filter((n) => n.startsWith("intro-bg-"));
    assert.equal(introBefore.length, 1);

    // Upload idle-bg PNG and verify nosniff
    const idlePngRes = await fetch(`${baseUrl}/api/settings/idle-bg`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "image/png", "X-File-Name": "siaga.png" },
      body: makeMinimalPng(),
    });
    assert.equal(idlePngRes.status, 200);
    const idlePngJson = await idlePngRes.json();
    assert.equal(idlePngJson.settings.idleBgMode, "custom");
    assert.equal(idlePngJson.settings.idleBgCustom.kind, "image");

    const idleServeOp = await fetch(`${baseUrl}/media/idle-bg`, { headers: { Cookie: opCookie } });
    assert.equal(idleServeOp.status, 200);
    assert.equal(idleServeOp.headers.get("x-content-type-options"), "nosniff");
    const idleServeDisp = await fetch(`${baseUrl}/media/idle-bg`, { headers: { Cookie: dispCookie } });
    assert.equal(idleServeDisp.status, 200);

    // Replace with MP4 -> old idle PNG deleted, Range 206 supported, intro-bg untouched
    await sleep(20);
    const idleMp4Res = await fetch(`${baseUrl}/api/settings/idle-bg`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "video/mp4", "X-File-Name": "siaga.mp4" },
      body: makeMinimalMp4Header(),
    });
    assert.equal(idleMp4Res.status, 200);
    const idleFilesAfterMp4 = fs.readdirSync(tmpData).filter((n) => n.startsWith("idle-bg-"));
    assert.equal(idleFilesAfterMp4.length, 1);
    assert.ok(idleFilesAfterMp4[0].endsWith(".mp4"));
    const idleRangeRes = await fetch(`${baseUrl}/media/idle-bg`, {
      headers: { Cookie: dispCookie, Range: "bytes=0-15" },
    });
    assert.equal(idleRangeRes.status, 206);
    assert.deepEqual(fs.readdirSync(tmpData).filter((n) => n.startsWith("intro-bg-")), introBefore);

    // Test all 4 idleBgMode values + clamping + dim/opacity sync
    for (const mode of ["default", "plain", "same", "custom"]) {
      const mRes = await fetch(`${baseUrl}/api/settings`, {
        method: "POST",
        headers: { Cookie: opCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ idleBgMode: mode }),
      });
      assert.equal(mRes.status, 200);
      assert.equal((await mRes.json()).settings.idleBgMode, mode);
    }
    const idleClampRes = await fetch(`${baseUrl}/api/settings`, {
      method: "POST",
      headers: { Cookie: opCookie, "Content-Type": "application/json" },
      body: JSON.stringify({
        idleBgFit: "contain",
        idleBgZoom: 9,
        idleBgPanX: -200,
        idleBgPanY: 180,
        idleBgBlur: 42,
        idleBgOpacity: 60,
      }),
    });
    assert.equal(idleClampRes.status, 200);
    const ic = (await idleClampRes.json()).settings;
    assert.equal(ic.idleBgFit, "contain");
    assert.equal(ic.idleBgZoom, 2.5);
    assert.equal(ic.idleBgPanX, -100);
    assert.equal(ic.idleBgPanY, 100);
    assert.equal(ic.idleBgBlur, 20);
    assert.equal(ic.idleBgOpacity, 60);
    assert.equal(ic.idleBgDim, "light");

    // Delete idle-bg -> resets to default, returns 404, intro-bg STILL untouched!
    const idleDelRes = await fetch(`${baseUrl}/api/settings/idle-bg`, {
      method: "DELETE",
      headers: { Cookie: opCookie },
    });
    assert.equal(idleDelRes.status, 200);
    const idl = (await idleDelRes.json()).settings;
    assert.equal(idl.idleBgCustom, null);
    assert.equal(idl.idleBgMode, "default");
    assert.equal(fs.readdirSync(tmpData).filter((n) => n.startsWith("idle-bg-")).length, 0);
    assert.deepEqual(fs.readdirSync(tmpData).filter((n) => n.startsWith("intro-bg-")), introBefore);
    const idleGone = await fetch(`${baseUrl}/media/idle-bg`, { headers: { Cookie: opCookie } });
    assert.equal(idleGone.status, 404);
    console.log("[PASS] 8. idle-bg upload, Range 206, mode/clamp/opacity, isolation, and DELETE verified");
  } finally {
    proc.kill();
    await new Promise((resolve) => proc.once("exit", resolve));
    fs.rmSync(tmpRoot, { recursive: true, force: true });
    if (stderrBuf.trim()) {
      console.error("Server stderr:", stderrBuf.trim());
    }
  }
}

testIntroOverlayUnit();
testIdleOverlayUnit();
await runHttpTests();
console.log("ALL INTRO & IDLE BG TESTS PASSED");
